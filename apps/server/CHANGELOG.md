# @adminium/server

## 0.4.8

### Patch Changes

- a9c03d1: An S3 storage destination takes large files in parts: from 64 MiB a file is a multipart upload, in parts of 16 MiB or more (never more than 10,000), each sent with its own length and hash, and the upload is taken back when a part is refused. A request the bucket answers with 429, 500, 502, 503 or 504, or a connection that drops, is tried again up to three times; a refusal (a 403, a wrong signature, an address the network guard refuses) is not. `ADMINIUM_STORAGE_URL` now also gives a new key to the destination that holds the same bucket (the same endpoint, bucket and prefix), so a host that rotates a bucket's key can hand the new one over on the next boot; anything else about an existing destination is still left as it is.
- 939ed25: A video already kept as a file (one Adminium Studio rendered) can be handed to the video service: `POST /api/v1/video/from-file` names the record, its file column and the file, and the service fetches the file itself, by a presigned address when the file is in a bucket, else by a link to this server signed for that one file and an hour (`GET /api/v1/integrations/video/pull/<token>`, which needs `ADMINIUM_PUBLIC_ORIGIN`). The person needs `update` on the record, and the file must be a video they uploaded or one of that record's own. The reply's `vid_` id goes into the column as an upload's does.
- a17a1b6: A media column can hold a film kept by a streaming video service (`video-provider@1`). With `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and `ADMINIUM_VIDEO_WEBHOOK_SECRET` set (adminium.app sets them on a deployment whose video is on), a lesson editor asks `POST /api/v1/video/uploads` for an upload address for one record's column, the browser sends the file straight to the service, and the service's signed webhook (`POST /api/v1/integrations/video/webhook`) says when the film is ready. The film's `vid_` id is written into the column, and the column takes only a film uploaded for that record. `POST /public/media/...` then hands out the service's HLS address with a token this server signs itself, for the film's length and half an hour and never past the session; it says `processing` until the film is ready. The server makes its signing key at the service once and keeps the private half sealed. "Sign out everywhere" tells the service to refuse that person's tokens. The service's origin is added to `media-src`, `connect-src` and `img-src` on an app's customer pages only. A film no record holds any more is taken off the service by the daily files sweep, `files.unattachedHours` after the sweep first found it so. `mediaLink()` in the public client now answers `kind: 'file'` or `kind: 'provider'`.
- 6a4f99c: An app's staff pages may send a film to the video service: with `ADMINIUM_VIDEO_URL` set, its origin is in `connect-src` on `/apps/<key>/[<surface>/]staff/…`, so a lesson editor's browser can `PUT` to the address `POST /api/v1/video/uploads` hands it. Only `connect-src`, only from the environment; every other page keeps its policy.
- Updated dependencies [939ed25]
- Updated dependencies [a17a1b6]
  - @adminium/i18n@0.4.8
  - @adminium/meta@0.4.8
  - @adminium/engine@0.4.8
  - @adminium/llm@0.4.8
  - @adminium/adapter-mysql@0.4.8
  - @adminium/adapter-postgres@0.4.8
  - @adminium/adapter-sqlite@0.4.8
  - @adminium/schema-import@0.4.8
  - @adminium/add-on-contracts@0.4.8
  - @adminium/legal-kit@0.4.8
  - @adminium/manifest@0.4.8
  - @adminium/site@0.4.8
  - @adminium/skin-kit@0.4.8

## 0.4.7

### Patch Changes

- 0a81909: Members who cancelled a PayPal membership and went on being charged are cancelled for good after the update. Within the hour Adminium finds each membership that was cancelled (on the cancel page, by a letter you recorded, signed in, by your staff, with "End every membership", or by erasing the member) and that PayPal was never told of. It ends it at PayPal and keeps the days already paid for. A membership somebody did something to after the cancellation is left as it is, because the member may have stayed. Nothing is refunded by itself: if a member was charged after the end they had asked for, the payment managers are told how many there are, and each one is marked "needs a look" in Admin › Payments › Memberships.
- 3f5e995: A membership plan with a fixed number of payments now stops after the last one at Stripe too. Stripe was never told to stop, so a member on, say, a plan of 12 monthly payments went on being charged. Within an hour of the update Adminium tells Stripe to end each such membership with the period already paid for. Payments taken past the last one are not refunded by themselves: look at members on such a plan in Admin › Payments › Memberships.
- 6bb14f4: A plan with a fixed number of payments now counts only the payments made on that plan. Before, a member who paid by pay link and changed to a plan of 12 payments after a year on another plan was ended at once, because the first year was counted too. A payment you refunded still counts as one of the 12, so no thirteenth is charged. If the app does not note which plan each payment was for, and Adminium cannot be certain, it ends nobody: the membership is marked "needs a look", and you count the payments and cancel it after the last one. If you sell such plans by pay link, check Admin › Payments › Memberships for members who changed plans and were ended too early.
- a1e0be0: The mails about a cancellation no longer promise what PayPal cannot do. PayPal ends a membership for good as soon as it is cancelled. The receipt and the mail three days before the end now say so, and tell the member to write to you or join again, instead of "sign in to keep it". "End every membership" says beforehand which memberships cannot be taken back, and counts the ones paid through PayPal among them.
- 4137035: Members who pay through PayPal are no longer offered an upgrade at once. PayPal changes what a member pays only from the next payment, so the offer was always refused when they took it. They are offered the change at their next renewal instead.
- d19656c: Cancelling a membership paid through PayPal now stops the charges. PayPal ends a subscription only at once, and a member who cancelled at the end of their period was told it was cancelled while PayPal kept charging. PayPal is now told straight away and the days paid for still run; a member bound by a minimum term is charged to its end and PayPal is told then.
- Updated dependencies [0a81909]
- Updated dependencies [6bb14f4]
- Updated dependencies [a1e0be0]
  - @adminium/meta@0.4.7
  - @adminium/i18n@0.4.7
  - @adminium/engine@0.4.7
  - @adminium/llm@0.4.7
  - @adminium/adapter-mysql@0.4.7
  - @adminium/adapter-postgres@0.4.7
  - @adminium/adapter-sqlite@0.4.7
  - @adminium/schema-import@0.4.7
  - @adminium/add-on-contracts@0.4.7
  - @adminium/legal-kit@0.4.7
  - @adminium/manifest@0.4.7
  - @adminium/site@0.4.7
  - @adminium/skin-kit@0.4.7

## 0.4.6

### Patch Changes

- e980c83: A staff row's second-factor column (`rules.secondFactor`) now changes when its person sets a second factor up or takes it off after the row was made. Before, the step stopped at the first table of the connection a request cannot name (the sample data ledger, or a table hidden in Studio), so on a real install no row moved until it was saved again. Each table and each connection is now read on its own, and one that cannot be read is logged and passed over.
- The HTML reader (parse5) moves to 8.1.1, which closes GHSA-wp8c-jm64-5g84: two low surrogates in a row made it throw, so a crafted web page or e-mail could stop the read it was part of.
- @adminium/adapter-mysql@0.4.6
  - @adminium/adapter-postgres@0.4.6
  - @adminium/adapter-sqlite@0.4.6
  - @adminium/add-on-contracts@0.4.6
  - @adminium/engine@0.4.6
  - @adminium/i18n@0.4.6
  - @adminium/legal-kit@0.4.6
  - @adminium/llm@0.4.6
  - @adminium/manifest@0.4.6
  - @adminium/meta@0.4.6
  - @adminium/schema-import@0.4.6
  - @adminium/site@0.4.6
  - @adminium/skin-kit@0.4.6

## 0.4.5

### Patch Changes

- 8e42ddb: The admin console is called Admin, not Studio, in every word a person reads: the user menu, "Go to Admin", paths such as "Admin → Settings → AI", the server's and the CLI's messages, the docs and the skills. Each language uses its own word: Verwaltung, Administration, Administrace, 管理后台, 管理後台, لوحة الإدارة. Addresses (`/studio/…`) and code names do not change.
- c2cb773: Own-key AI for add-on pages: `POST /api/v1/ai/make/text` answers a prompt through the install's own AI connection, on the person's daily AI allowance (with a JSON schema, the reply comes back as its object, checked and asked again once), and `POST /api/v1/ai/make/pictures` makes up to four pictures with the picture service chosen for the Designer, on its daily counts, kept as the person's own unattached files marked as made with AI. Both need "Make content with AI" (`ai.make`), as a signed-in person, and are audited without the words. The data kit gains `ai` (`text()`, `pictures()`), absent on older hosts.
  
  Adminium Studio: a print PDF or a video a run makes is kept as the person's own file, as its pictures are (where `files.allowedTypes` takes the kind; one that is not kept is said in the run's `notes`, beside Studio's own), and a new row names it by file id. A long job answers 202 with `poll_after` and `queued`. A preset may take up to 8 photos (its `max_pictures`), and read the one row of a settings table (an add-on's own when it names one; never a secret or personal column). The runs this server starts are kept in a new table (migration 0234) for a week, so a long job is polled by its own person after a restart too, and its results are kept once.
- f22aabe: Adminium Studio for add-on pages: with `ADMINIUM_STUDIO_URL` set (and `ADMINIUM_STUDIO_KEY`, or the AI gateway's token while the gateway has Studio's origin), `GET /api/v1/ai/studio/presets`, `GET …/credits`, `POST …/runs` and `GET …/runs/:id` forward a person's runs to Studio, behind the new right "Make content with AI" (`ai.make`, Admin and Super Admin; backfilled on existing installs). Only the record columns a preset reads leave the server, as the person reads them, and pictures only cleaned; the pictures Studio makes are kept as the person's own unattached files, marked as made with AI. The data kit gains `studio` (`available`, `presets()`, `credits()`, `run()`, `poll()`), absent on older hosts. Unset, Studio is off: the routes answer 404 `STUDIO_OFF`.
  
  Studio is told this server's apps and add-ons apart (`apps`, `addons`), as its presets read them, so presets that keep their results in an add-on (Media) are offered. A run's numbers pass through, and its new rows (`rows`) too, for the page to save as the person: each row's table as this database names it (an add-on's prefixed table, `media_media` for Media's `media`) and each picture of the run it takes by the file id the picture was kept as. The server writes none of them.
  
  `GET /api/v1/ai/studio/presets` (and the data kit's `studio.presets()`) also answers `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), for an add-on page's record picker and saves. A run's `record.table` may be the preset's short name: it is found as this database names it.
- 359ef79: A request with an API key now looks the key up once and writes its last use at most once a minute. Before, the key was read twice on every request and its last use written each time.
- 8c99d9b: A website chat can say whether someone is there to answer. Each person who answers chats has an "Available" switch; while it is on and a dashboard page of theirs is open (or they did something in the last ten minutes), they count as there. A chat whose settings turn on "Show as open only while someone is available" tells its window `here` in its config and polls, so a website can show a green dot only while someone is in. Its hours are unchanged: with nobody there in hours, automatic answers still reply and the chat waits for a person. Chats that never turn it on behave exactly as before.
- 39c174d: A ticket made from a website chat in which the visitor wrote before they signed in is no longer vouched for: it is made as an unconfirmed one, confirmed by mail as usual. Its copied chat lines carry a line where the sign-in came, so the lines above it read as written before sign-in. A spent sign-in token is also kept five minutes past its end, so a server process with a fast clock never clears one another still needs.
- d1be4ca: A signed-in website chat is forgotten on the server as soon as it is checked and another person, or nobody, is signed in now, and when the website's sign-out tells the chat window (`adminium.chat.forget()`): its last check is cleared, no ticket made from it is vouched for, and the window holding it starts afresh until the same account checks in again.
- 5b8306a: A website chat can know a visitor who is signed in on one of your listed websites. Under Privacy and public pages, "Your websites", a website may hold one Ed25519 public key for its signed-in visitors (`POST /api/v1/privacy/websites/identity-key`, for whoever manages privacy, audited by the key's fingerprint and never the key; a website removed takes its key with it). That website's pages hand the chat window a short-lived token they sign; the chat checks the signature, its audience (`<public address>/x/chat/<add-on>`), its ten minutes and that it was never used before, and marks the conversation with the website, the account and when it was first and last checked. The address it proved becomes the conversation's e-mail, which the window can no longer change. A token that fails any check is ignored, and the chat goes on as a stranger's; the chat's status read counts the day's refusals by reason. Being signed in is checked again on every new page and every ten minutes: another person, or nobody, signed in starts the window afresh, and a signed-in chat not checked for 25 minutes is lost to the window that holds it until the same account checks in again. "Make a ticket" from a chat checked in the last fifteen minutes, and a question left outside hours by a signed-in visitor, open a confirmed ticket for that person's customer, worked at once; the question needs no typed address, and its "received" mail carries none of the visitor's words, at most three a day per address. Live chat needs its four new optional columns (`verified_site`, `verified_account`, `verified_at`, `verified_last_at`) for any of this; without them nothing changes.
- c468ce9: A help desk's web form and trusted door now refuse an address that holds a character nobody sees (a zero-width space, a direction mark), and keep an address's domain as the DNS spells it, so `x@bücher.de` is kept as `x@xn--bcher-kva.de`. A public create's per-mailbox count and the desk's day counts treat both spellings, and a full-width letter, as one mailbox.
- 9e2f20e: Two presses of a help desk's web form with one retry key from two addresses at once now make one request, and both are answered with it. Before, the second failed on the message's unique key on Postgres and MySQL.
- e308314: A help desk's web form, a customer's portal reply and a staff reply now refuse a retry key longer than 64 characters, which is all a desk's message keeps. Before, a hand-made call with a longer key failed its write on Postgres and MySQL with an error, and was kept whole on SQLite.
- f29033d: A help desk has a trusted door for another service: `POST /api/v1/desk/:connectionId/:table/requests`, sent with a staff API key whose role holds the desk's new `intake` right (`desk:@:intake` on an app's role, from Adminium 0.4.5). For a person the service has signed in (`proof: "signed-in"`), the request is worked at once: their customer is found or made and confirmed, the clocks run, the team's next person is picked, the desk's "received" mail goes in the desk's own words alone, and the account facts sent with it (an account id, a plan, a number of deployments) are kept as a note of the person's own, which an erase of them takes away. For a guest (`proof: "none"`), it is the web form's guest exactly: the request waits for the confirm link mailed to them, and `resend` with the same event mails it again. The caller's event id makes a repeat write nothing; a repeat with other words is refused. The answer holds only whether it was written, whether it waits for its confirm, and its code. Only a key whose role holds the `intake` right and nothing else passes, never a person or a Super Admin key, and the desk's own web form being off does not close it. A mailbox may be sent at most 3 signed-in requests a day, and a key at most 300 a day and 120 an hour, each event counted once however often it is sent. A retry of a request since merged away or gone is answered without its code. `GET` on the same address tells the service which kinds the desk takes now. The install check says which roles' keys may open requests this way.
- 15597f1: A host's own add-ons: `ADMINIUM_OPERATOR_ADD_ONS` names a folder of `<key>-<version>.tgz` beside their `.integrity`, laid out like the bundled set. Every boot seeds them with the operator's trust, installs each one that is not installed (once per server, by nobody) and updates each to the newest version in the folder, never down. A tarball whose sidecar does not match is refused and logged, and the boot goes on; one that keeps tables of its own is seeded, not installed. An admin can switch such an add-on's page off but can't uninstall it (`409 ADD_ON_FROM_HOST`): the Add-ons page says "Provided by your host" in place of the button, and `GET /api/v1/add-ons` marks it `providedByHost`. The image's bundled set is still seeded from its own folder. Unset, nothing changes.
  
  An operator add-on that keeps no tables but installs on a database (it declares `roles`, as the Studio add-on does) is installed on the server's one database at boot; with none, or more than one to choose from, it is seeded and logged, and the next boot tries again.
- 02ce7db: An add-on that declares an app's block (`roles`, top-level `pages`, `seeds`…) but no `requiredSchema` installs again: its install stopped at the writers stage with 409 `ADD_ON_INSTALL_INCOMPLETE` ("Cannot read properties of undefined (reading 'tables')") since 0.3.18.
- Updated dependencies [8e42ddb]
- Updated dependencies [c2cb773]
- Updated dependencies [f22aabe]
- Updated dependencies [8c99d9b]
- Updated dependencies [5b8306a]
- Updated dependencies [6def1ba]
- Updated dependencies [fd887d4]
- Updated dependencies [f29033d]
- Updated dependencies [15597f1]
- Updated dependencies [586e44b]
  - @adminium/i18n@0.4.5
  - @adminium/engine@0.4.5
  - @adminium/legal-kit@0.4.5
  - @adminium/llm@0.4.5
  - @adminium/meta@0.4.5
  - @adminium/add-on-contracts@0.4.5
  - @adminium/manifest@0.4.5
  - @adminium/adapter-mysql@0.4.5
  - @adminium/adapter-postgres@0.4.5
  - @adminium/adapter-sqlite@0.4.5
  - @adminium/schema-import@0.4.5
  - @adminium/site@0.4.5
  - @adminium/skin-kit@0.4.5

## 0.4.4

### Patch Changes

- b072fd6: A formula that reads a total's balance (an invoice open while its balance is not 0) is worked out again when the balance moves: when a payment is added or changed, and when the total it is taken from is changed by hand. Before, only a formula over the total itself was.
- b072fd6: A formula compares two columns of its row with `same` (`formula.same`): two links naming one row, two numbers by value, or the same text, both filled. An `eq` or `neq` whose value names another column that its own column can never hold, which was always false and said nothing, is refused at install. Needs Adminium 0.4.4.
- b072fd6: An import tells the app's outbox of each row it makes, as a row made anywhere else is: a file of invited people sends each one their invitation. A table no producer hears is written in chunks as before.
- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- b072fd6: A staff table may say whether each person has a second factor: `rules.secondFactor: { user }` on a yes/no column with a default (`column.secondFactor`). Adminium keeps it when the row is written and on every row naming the person when they set one up or take it off; it is read under the normal table grant, and a write that would change it is refused (`ADMINIUM_DECIDES`). Needs Adminium 0.4.4.
- b072fd6: A buyer withdraws from their own purchase online. A payable's `withdraw` (`payments.withdraw`) names the withdrawal table and its link, the days counted from a moment of the purchase, the purchase's columns with what is given back and kept (worked out by the app), the right given up (a digital course started at once) and the move. `POST /public/records/:ref/:id/withdraw` (`payments.withdraw()` in the public client) writes the withdrawal row, moves the purchase so its gate closes, and starts a refund of that amount on its online payment; refused as `PUBLIC_WITHDRAW_REFUSED` (`window`, `no-right`, `not-paid`, `already`), somebody else's purchase is not there, and a browser that names an amount is refused. The legal kit's withdrawal builders take the table's name, so an app's own `withdrawals` table no longer clashes with them. Needs Adminium 0.4.4.
- Updated dependencies [b072fd6]
- Updated dependencies [d4fc0db]
- Updated dependencies [b072fd6]
- Updated dependencies [b072fd6]
  - @adminium/manifest@0.4.4
  - @adminium/meta@0.4.4
  - @adminium/legal-kit@0.4.4
  - @adminium/adapter-mysql@0.4.4
  - @adminium/adapter-postgres@0.4.4
  - @adminium/adapter-sqlite@0.4.4
  - @adminium/add-on-contracts@0.4.4
  - @adminium/engine@0.4.4
  - @adminium/i18n@0.4.4
  - @adminium/llm@0.4.4
  - @adminium/schema-import@0.4.4
  - @adminium/site@0.4.4
  - @adminium/skin-kit@0.4.4

## 0.4.3

### Patch Changes

- c03ef71: Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.
- d254733: An app's outbox reaches an add-on that only a part of the app needs. A producer of a part whose feature needs the add-on (or one gated by such a feature) may read that add-on's settings — a reminder dated by Invoices' own ladder — while the app only suggests the add-on (`outbox.settingInPart`); any other producer is still refused one. The part's mail may carry the add-on's document through the outbox's link to a table of the part (`emailTemplates.attachInPart`): installed without the add-on, the part is left out with the link, and a template no kind sends any more drops its document and the lines said only beside it, while one a kind outside the part still sends keeps it, so that install is refused unless the document is optional. Needs Adminium 0.4.3.
- Updated dependencies [c03ef71]
- Updated dependencies [d254733]
  - @adminium/meta@0.4.3
  - @adminium/legal-kit@0.4.3
  - @adminium/manifest@0.4.3
  - @adminium/adapter-mysql@0.4.3
  - @adminium/adapter-postgres@0.4.3
  - @adminium/adapter-sqlite@0.4.3
  - @adminium/add-on-contracts@0.4.3
  - @adminium/engine@0.4.3
  - @adminium/i18n@0.4.3
  - @adminium/llm@0.4.3
  - @adminium/schema-import@0.4.3
  - @adminium/site@0.4.3
  - @adminium/skin-kit@0.4.3

## 0.4.2

### Patch Changes

- 7887b96: The enrol door opens a third way: `{ "way": "membership" }`, for a member whose plan opens the course. `publicAccess.enrol.membership` names the member table and the enrolment's link to it, the plans (with conditions that leave out a plan that gives credits), and what a plan opens: every course (`everything`, a column of the plan row such as `covers: "all"`), the courses its link table names (`cover`, a collection), or both. The door writes the enrolment naming the person's own current membership; a plan that does not open the course is refused (`plan`), and so is a person with no current membership of their own (`membership`). A gate source that would open on such an enrolment without a `member` condition on that link is refused at install, so a member who stops paying loses the course at once, the enrolment and their progress kept. Needs Adminium 0.4.2.
- af941ac: Whether a payment was taken online is decided by how it was taken, never by its reference: a payment service's attempt recorded into that very row, naming the service's charge. A payment recorded at the desk with a bank transfer's reference (a membership period's) is now refunded outside through `POST /api/v1/payments/record-refund` and corrected by staff like any payment recorded by hand. A typed reference that reads like another payment's attempt makes no payment online, and an app's refund row never sends money back on the payment it copies; a payment a service took stays online whatever its reference column says.
- 985cec2: An add-on's ledger action may let an app's sample rows post into it (`"sample": true` on the action). Once the app's rows for that add-on are in, each of the app's own sample rows that a rule posts into such an action on its create has the rule's `post` phase run through the write service, so the add-on's own code writes its rows (a payee's share of a sample payment) and every check of a real save holds. What it wrote leaves with the sample, adding again posts nothing twice, and a refused posting takes the app's rows for the add-on out again (`SAMPLE_POST_REFUSED`). Never on an action that holds or decides an amount. Needs Adminium 0.4.2.
- Updated dependencies [7887b96]
- Updated dependencies [985cec2]
  - @adminium/manifest@0.4.2
  - @adminium/legal-kit@0.4.2
  - @adminium/adapter-mysql@0.4.2
  - @adminium/adapter-postgres@0.4.2
  - @adminium/adapter-sqlite@0.4.2
  - @adminium/add-on-contracts@0.4.2
  - @adminium/engine@0.4.2
  - @adminium/i18n@0.4.2
  - @adminium/llm@0.4.2
  - @adminium/meta@0.4.2
  - @adminium/schema-import@0.4.2
  - @adminium/site@0.4.2
  - @adminium/skin-kit@0.4.2

## 0.4.1

### Patch Changes

- 8f963b3: An app's people may read an add-on's rows that their own app row links: an affiliate signed in to the app reads their own Earnings lines. The add-on lets a table be read (`requiredSchema.tables[].publicRead: { via, columns }`), and the app says through which of its rows (`publicReads: [{ addOn, table, select, through: { table, link, via } }]`). Read only, through the parent entry's whole scope at each request; the read rides the app's key while the add-on is here for the app and lets it be read. Words `publicReads` and `table.publicRead`, from 0.4.1.
- b1beece: Two words for an app's own sums (plan 92 LA56). `issues[].per`: one issued row per distinct value of some of its columns, made by the first watched row and found again by the next (a member's course in a month), kept unique by the made table so two at once make one; `link` is then optional, and a value `{ "monthOf": "<column>" }` writes the first day of the month a date or moment falls in on the business's calendar. `rollup.within: { column, from, to }`: a total of only the child rows whose date falls between two of the row's own columns, counted again when a child's date or the row's bounds move. Words `issues.per`, `issues.monthOf` and `rollup.within`, from 0.4.1.
- c96caee: Adminium is now MIT-licensed. Every package, the About screen and the docs say MIT from this version on; versions released before it stay AGPL-3.0-only, as released.
- 13a9f63: A refund given outside (by bank or in cash) of a payment recorded by hand is written down through Payments (`POST /payments/record-refund`): one dated `refund` money event about the payment, by a person (`source: staff`), told to the app's outbox, rules and postings as an online refund's event is (an add-on's ledger gives back its share), and the payment row's `refunded` follows. Never more than is left of the payment, two refunds asked at once included; a partial refund is allowed; an online payment keeps its service's refund. Adminium moves no money.
- Updated dependencies [8f963b3]
- Updated dependencies [b1beece]
  - @adminium/manifest@0.4.1
  - @adminium/meta@0.4.1
  - @adminium/legal-kit@0.4.1
  - @adminium/adapter-mysql@0.4.1
  - @adminium/adapter-postgres@0.4.1
  - @adminium/adapter-sqlite@0.4.1
  - @adminium/add-on-contracts@0.4.1
  - @adminium/engine@0.4.1
  - @adminium/i18n@0.4.1
  - @adminium/llm@0.4.1
  - @adminium/schema-import@0.4.1
  - @adminium/site@0.4.1
  - @adminium/skin-kit@0.4.1

## 0.4.0

### Minor Changes

- 2d7e494: **Studio › Translations, Fill with AI, and Export for Adminium.** Every package's words now live in one place, Studio › Translations: the core, the legal words, apps, add-ons, skins and sites, with how much of each is written per language, what is untranslated, whose English changed under an edit, what a model drafted and what is locked. Open a package and a language to edit its words beside the English, per install or for every install, with search over the English and the translated words, plural forms per language, "Still right" for a kept edit whose English changed, reset, and copy to every install. **Fill with AI** fills a language's missing words as drafts through the server's AI connection: an estimate first (tokens, and an about-price for listed models), a cap, a run you can pause, cancel, approve or undo, checks on every word, and one notice when it ends; customers see a draft only once a person approves it, or once "Show AI drafts to customers" is on for that language. A role may fill with AI without choosing the connection, up to a per-run limit. **Export for Adminium** saves a file of the words you changed in one package and language, with private details flagged and left unticked, for `adminium words accept` to write into a repository. The old Settings › Translations address opens the new place. Bundles add-ons 1.0.43.

### Patch Changes

- fa24237: A file column's guest upload may name every upload word the manifest knows: the stored rule took at most eight, so an app naming nine passed the manifest check and then stopped at install.
- 8f49f94: A price add-on's groups may name a yes/no column (`adjuster.person.groups.active`): a person whose row says no is out of the group while the row is kept, so a group can follow a membership, joined while it runs and left when it ends.
- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- 551fc9a: A website chat and a support desk work together. A person answering a chat who is an active agent of the desk makes a ticket of it, or adds it to an open ticket found by its code, subject or name; anyone else is refused with `DESK_NOT_AGENT`. Such a ticket is nobody's customer, its address is not confirmed, and replies are not e-mailed until it is. The chat's lines are kept on the ticket, staff-only, and later lines follow them. A question left outside hours becomes a ticket that nobody has taken yet. A chat can be handed to a colleague who may answer it, who is told. A closed chat that became a ticket can tell the visitor "We've passed this to our support team". The inbox is ordered, counted, paged and searched on the server, and a personal column is searched only for someone who may read it. The settings name the app chats become tickets in, and the Holiday Calendars set the hours close on.
- 5f5a8ab: A classroom's seats no longer multiply guesses at a shared row's code (`public-token`): like a claim, it is held to one address.
- e2d8619: A figure an app announces is told when a save moves it under its row: a course's completion, worked out from its lessons done, reaches the rules and the app's emails as a settled change, and any stamp watching a settled or worked-out column fires with it.
- 218f79e: A credit note's `refund_ref`, on an invoice built on the Invoices shape, is filled by Adminium alone: a person's note written first under a pending refund's reference would have been taken for the refund's own credit note, with its writer's amount and reason. Hand-made notes without it are unchanged.
- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- 8d2a436: A confirmed help-desk request that cannot become work (its clocks, its person, its portal) is now logged at `error`, with the connection, the desk, the ticket and the cause. Before, a press of the confirm link dropped the failure without a word, and a guest's confirming reply failed its mail once and was then skipped. The confirm itself is kept: it is a separate step that has already happened.
- 99f54cd: A support desk mails its customers by itself. A guest who sends the web form gets the confirm mail, in their request's language, from the business, with the link that starts their request, and nothing of what they wrote; "Send it again" sends another. Someone whose personal link ended and who asks for a new one gets it at the request's proved address, with a new code, so the old link stays shut. Both go as the desk's automatic mail. A guest's request is taken only while this server has a sender that works (its mail server, a Microsoft or Google sign-in that has not stopped, or the operator's relay) and the app's customer side has an address for the link.
- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- 09d540e: A support desk lists its customers, most recent contact first, with their open requests. A desk admin whose app role carries `privacy:@:people` exports and erases a customer from the desk's own screens; the desk tells its screens who may. An erase now reaches a desk's tickets: the customer's own words and subjects read "[Removed at the customer's request]", their name leaves staff's replies, notes and chat lines, their files go, a rating loses its comment, and every Cc and held mail of their addresses goes (spam holds and always-allow included). The erase runs once more a quarter of an hour later, silently and audited, and an erased sender's mail marks are kept 400 days. A person's download holds their desk tickets, messages, files, ratings and chat lines, and the internal notes a person did not hold back after reading them. Needs you lists the confirmed requests nobody has started.
- 8f0569f: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- cf0edcb: A support desk takes its requests in: a received mail opens a ticket (its customer found by address, its code made by the app's own number and format, its routing rules run, the team's next person picked, its clocks started), joins its ticket (Waiting and Solved come back to Open, the address confirmed, Cc's added), follows up a closed one, or waits for a person in full with its files. A web form's guest opens a ticket that is nobody's work until its address is confirmed. A ticket's state moves with its history and its clocks. A person who leaves hands their open tickets back to their team. A mailbox or the Resend account can name a desk as its reader.
- 44afeb7: A support desk keeps who sent held mail, and holds back more of what a stranger can send. A message or note let in from held mail keeps that mail's own address in the new `address` and `address_key` columns of the desk's messages and notes, and is nobody's customer unless the address is the ticket's own. Letting in held mail as the customer's message asks to confirm whenever the sender is not the ticket's customer, whatever the mail was held for and whichever ticket it goes to. Held mail that came with no ticket is listed and let in only for the inboxes a person can reach. Marking a ticket as spam marks its sender as well only for someone with the release right, and a sender's mark covers every `+tag` and Gmail-dot spelling of their mailbox. A reply on a chat ticket whose address nobody confirmed is refused with `DESK_ADDRESS_UNCONFIRMED`; a note still works. A bounce for a Cc's copy no longer marks the customer's reply as bounced, and a bounce has to name the address the reply went to. Confirm mails are limited to three a ticket and five a mailbox a day (`DESK_CONFIRM_LIMIT`), and a new one ends the link before. An acknowledgement goes to the sender alone, and one sender opens at most ten tickets an hour. A mail too large to read is checked for loops like any other. A help-centre miss is counted once a day per visitor and at most 500 a day per desk, and more searches that look like personal details are kept out. The web form takes one bare address only.
- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- b9c597b: A desk's merge and its undo keep the reply tokens sent before: a customer's reply with an old token lands where the ticket went, and comes home with the undo. An erase writes a line of the ticket's history, and a merge of an erased ticket is never undone. Staff can ask a customer to confirm an address nothing has proved ("Ask them to confirm"): the desk's confirm mail, at most once in ten minutes; the press joins the ticket to its customer and starts a chat ticket's clocks.
- a140247: A help desk merges a ticket into another of the same customer, undoes the merge, splits messages off into a new ticket, and follows up a closed request. Every row a merge moves is written down, so its undo plays them back; the merged ticket's clocks stop, and run on after the undo from the minutes they had. A reply to a merged ticket lands where it went, and goes home with the undo. A desk's shared saved replies, and another person's own, are now its macros right's.
- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- 10513ab: A help desk's queue narrows by inbox, team, person, state, priority, topic, product and tag while its counts stay whole; Solved and Closed are found through their own views; each line carries the clock that decides it and the start of its first message; a chat's ticket nobody has asked to confirm sits with the running ones. A desk also says who the signed-in person is on it: their agent, teams and rights.
- bb37846: A customer rates a support desk request only once it is Solved or Closed. A public write to a desk's ratings table for a request still being worked is refused with `400 PUBLIC_WRITE_REFUSED` and `{ reason: "DESK_RATING_NOT_SOLVED" }`, and a second answer to a request with `{ reason: "DESK_RATING_ANSWERED" }`.
- ae6e2b0: A support desk's writing verbs (reply, note, state, priority, team, tags, assign, take, spam, Cc, merge, split, follow-up, ask to confirm, and each ticket of a bulk action) now need the person's update reach of the ticket, not only their read reach: a ticket they read but may not change answers `403 FORBIDDEN` with `reason: DESK_NO_UPDATE_REACH` (a bulk line says `DESK_NO_UPDATE_REACH`). Taking a colleague's ticket and moving one to another team are the assign right's (`409 DESK_ASSIGN_RIGHT`). A saved reply's preview fills nothing from a column the person sees masked. The customer list searches only the columns the reader sees whole, the second addresses only for a reader of their table, and takes the latest contact from a ticket the reader reaches. A merge's undo pages through every row it moved, so a merge of more than 5,000 rows is undone too; asking a customer to confirm checks its ten minutes under the ticket's lock, so two presses send one mail. A chat line kept on a ticket keeps the visitor's address (`chatLines.address`, a column a desk now declares) and a key naming its chat add-on; "Add to a ticket" tests the reach of the ticket the lines land on after a merge. A person's download and erase follow whose words they are: a mail or a chat of theirs let in on somebody else's ticket is theirs, somebody else's on theirs is not; a note's files are in the download and go with a note of theirs; a file is read or purged only when its stored file is bound to the desk's own row; a purged file's name goes from the received mail's part and the guest's upload it came from; the audited images of the tickets a desk's erase finds lose their words. The download is written as it is made, one file at a time, at most 20,000 rows of a table (`desk-left-out` says what was left). The second erase run, a quarter of an hour on, asks again whether the asker may and refuses a staff account's address.
- e3c93fe: A saved reply used with a reply keeps the state the person chose to send and set (`reply.then`), or none; left out, it takes the saved reply's own state as before. A mail's file now says how it is served (`served`: `preview` or `download`) on `GET /files/:id` and `/files/resolve`, so a staff screen draws a picture only where the server would show it.
- f98d054: A help desk's staff can mark a ticket as spam: it leaves every queue and figure and waits under held mail, and "Not spam" puts it back with its clocks running on. Later mail from that sender is held as spam, telling nobody, until somebody who may release mail lets them always through; that list can be read and a sender taken off it. Staff can also add, keep and take off a ticket's Cc's, never one of the desk's own addresses.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- c5a6cd9: A support desk's customers can send files. On the web form or a reply in the portal, each file goes up first (`POST /api/v1/public/desk/files`), one per request, and is judged as a mail's attachment is: by its bytes, against the types a mail may bring and the files column's own `accept`, at most 20 MB. Pictures are written again without what the camera recorded, and the owner's malware scanner checks each file when one is set up. A guest proves they are a person for each file. The form or the reply then names up to 20 of them, and they become that message's files. A file already used, one taken for something else, or one that is no longer waiting is refused (`files`), and nothing is written.
  
  The person who reads a request downloads its files from `GET /api/v1/public/desk/requests/{code}/files/{id}`, only for messages the thread shows. A picture opens on the page; any other file is saved, never opened in the browser.
  
  A help article's file, such as a product manual, can be downloaded by anyone from `GET /api/v1/public/desk/help/files/{id}`, but only while its article is public and published. The file has to be in the one table that the key reads, that links to the articles and that has a file column.
  
  Pressing the confirm link now opens the request too. `row-confirm/take` answers the request's code and a 30-minute session on the app's key that opens a request by its own link. The session is bound to that link, so a new link or a stopped one ends it at once. The link's code itself is never sent back. An existing code is kept and stays open for 30 days from the press; a code is made only when the request has none. Each request in the portal now names its product (`productId`).
- c86245a: A session a kept device minted ("keep me signed in", renewed) no longer counts as proved moments ago: the data download and the guardian link moves (prove, accept, end) ask it for a new code, as deleting the account already did.
- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 2670017: A text formula may choose between texts: `{ "if": [<condition>, <text>, <text>] }`, each branch a text column of the row, a `join`, `shortName`, `initials` or another such `if` (a name in full where the person chose so, else its initials). Word `formula.textIf`, from 0.4.0-rc.20.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.
- 46a8b49: A guardian link that carries a proof, or is active, can no longer be moved to another guardian or another student by an import, a staff edit, an automation or a hook. End it and invite the new pair instead; a move that also empties every proof and leaves the active state is taken as a new invite.
- c06398e: A write an entry keeps for the guardian: `guardian: { writes, stamp, only: true }`. The student the row is about reads it and never makes those writes themselves (a minor cannot approve their own purchase); their own write answers `404`, and the entry takes no other write. Word `publicAccess.guardian.only`, from 0.4.0-rc.19.
- c06398e: A guardian link's proofs are of the addresses they were made from. When the sign-in address of the guardian changes, by any writer, every proof of the link goes; when the student's changes, the student's accept goes. A link no longer proved leaves the active state, to `guardians.state.invited` (word `publicAccess.guardians.invited`, from 0.4.0-rc.19), or ends where the app names no such state.
- ada9764: A list of files a signed-in person reads back: an entry's `files` may name a `json` column holding a list of files (a learner's on a hand-in), and `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for among those the row holds. Word `publicAccess.files.list`, from 0.4.0-rc.20. A change of a list column keeps the files the row already holds (it was refused `file-not-here` when nothing else read the stored row), and a written list answers as an array on SQLite too.
- 31f1c91: The holds gate reads what a school needs. A row source's conditions take an empty or a filled column, a time that has come or not yet gone (`notAfter`/`notBefore` now or today, `orEmpty`), and a column naming a current membership of the same person (`member`: a credit spent while its membership lasts). `match.through` follows up to three link tables, each with conditions of its own (a programme between its dates, a class's releases). `after` drips a row open a number of days after the held row's moment. `requires` shuts a row while it needs something the person has not done (the earlier lesson complete). `via` holds a person's own row through the gated row it names (a lesson's progress), and `changes` gates updates, replaces and deletes, never letting a change move what decides the holding. A gated entry may offer files. No public entry may write a column a gate reads, or make, change or remove a link row it reads (an install check). Entry filters take `not-after-now` and `not-before-now` (released rows). A manifest may declare 128 public entries. Every gate list is built through the filter compiler, so a boolean condition binds on SQLite and a plan covering more than 200 rows no longer answers 400.
- fbda9c6: An app's role may give `holds:@:enrol`: making a row a public entry's `holds` reads (an enrolment, a credit, an accepted application, a class place), or moving a column it reads, from the dashboard, a bulk edit, an undo or a person's import, is for a holder of that right (or the Super Admin). The payments engine, the app's own rules and its sample rows are not asked, and a removal needs only the table's grant.
- ac39acb: An import that names a linked row by another column (`by`) now needs read on the linked table, that column readable and unmasked for the importer, and every row of that table in their reach. Otherwise each line's "found" or "not found" told someone who reads no customers whether an address is a customer's.
- ef66a9e: Received mail now has a place on the server, ready for the mail sources that come next. Each mail is kept exactly as it arrived; one over 256 KiB is kept sealed in your file storage instead of the database and removed with its record. Mail that could not be read is listed, with the sender masked, under Settings for whoever manages settings, who can read it again or set it aside. A failed mail that names no sender keeps its body a week. Erasing a person now finds the mail they sent by their address, and the Privacy page's Keeping list shows received mail once a mailbox is connected or mail is stored.
- 91c5f4b: An invoice built on the Invoices add-on's `invoice@3` stays paid when money goes back: a refund done online is written as a credit note in the invoice's `credits` part, once per refund (its `refund_ref`), never for more than is still creditable on the invoice (money credited by hand counts), and none for a lost dispute. The balance and the pay link do not reopen, since that version's `paid` counts what was taken.
- 0883007: An app may issue a row when another moves (`issues`): when a watched column moves into some values (an enrolment complete), Adminium makes one row of another table for it (its certificate), after the save, once per watched row, with values from the watched row or the row a link names, today on the business's calendar and so many months on; the made table's own code and stamps fill the rest, and the new row is announced as any is. Word `issues`.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- b790459: **The files that come with a received mail are kept safely.** Each attachment is judged by its bytes, never its name: pictures, PDFs, office files, text, archives and short clips are kept (at most 20 a mail, each at most 20 MB and never past the install's own upload limit); an SVG, a program or anything else is refused and the reason is kept. A photo is written again without its camera notes, small logos inside a mail's own design are passed over, and when a mail's text is too long to keep whole, the whole text is kept as `message.txt`. A virus scanner can be plugged in: what it finds is not kept, and a file it could not check is never shown, only downloaded. A mail's file is nobody's until an app's row takes it. From then on it goes with that row (its bin, its erasure), and staff and the customer can open it: a checked picture is shown, and every other file, a PDF included, is downloaded as bytes to save and never opened in the browser. A file no app took goes when the mail's own 35 days are up, and at once when its sender is erased.
- bdd6058: Received mail is now read in a separate, limited worker thread: plain text only, any charset, quoted history trimmed in eight languages, Adminium's own reply addresses and links taken out of the stored text, the sender's authentication results checked, and bounce and complaint reports read for the mail they are about.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- 6dc2f7a: A number the server measures: `publicAccess[].measured: { column, at }`. A create through the entry counts none of it; a change keeps at most what the row held plus the seconds since the last counted save, so one save of a day completes no lesson. Staff writes are not measured. Word `publicAccess.measured`, from 0.4.0-rc.19.
- 82f99e3: A signed media link of an address that is coming soon answers `404 SURFACE_COMING_SOON` from another host, as every other door of the address does, and keeps playing for the owner's preview on the address's own host.
- 417be5a: A signed media link made through a staff-bound key (a kiosk's) plays only beside the staff sign-in the key asks for, from the screen's own page, as every other request through that key does; it also stops with the app, its side, and the key's switch. A link copied off the screen answers `403 PUBLIC_STAFF_REQUIRED`.
- 5ddd121: The request log no longer carries a signed media link's token: `/api/v1/public/media/<token>` is logged as `/api/v1/public/media/[REDACTED]`.
- 862ab9d: A signed media link stops playing as soon as the session that made it stops being its person's: a found session whose row changed, a shared row's link stopped, a sign-in link's address changed, a kept device ended, or the person taken off the surface's audience. The media route asks the session what the public gate asks on every request.
- f1df57e: A row a code unlocks counts as gated for media: it hands out no anonymous media link, which would play without the code and on after it changed. An operator endpoint with `unlock_by` and `media` is refused.
- 334b0da: `memberships.mine` also says when a membership started, which service charges it, when a grace ends, when a pause begins and when a cancel asked now would take effect.
- ac382a7: A membership's periods may name the plan each one pays for (`periods.plan`): the plan in force, or the one a change brings in. An app reads a period's credits from it.
- b0e0b1f: A member's withdrawal, or staff ending a membership now, refunds through the app's own refund rows when the app keeps its refunds that way, instead of being refused.
- 917596b: A payment manager can upgrade a pay-link member at once from the member panel, after reading what it makes due now. The panel also shows why a period's charge failed, when a dispute opened, when a grace ends and until when an open sign-up lasts.
- 64b6463: Studio lists the webhook events memberships need for each payment service, and warns of a Stripe card page that lets members change more than the business allows; the member panel's plan-change note says a change starts at the next renewal.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 00fd932: An app's own screens can now take memberships through the public client: `client.memberships` reads the plans and the ways open, joins (with its human check), answers what the signed-in person holds and runs each of their actions on it — pay, cancel, take a cancel back, the card page, a change of plan, joining from a trial, withdrawal — and sends the cancel form for anyone. `memberships.preview` answers what an upgrade at once charges today before the member confirms it (`POST /api/v1/public/memberships/preview`): the payment service's own figure where it can say, else Adminium's sum over the paid period running now. The client also knows the `PUBLIC_MEMBERSHIP_REFUSED` and `PUBLIC_NOT_HOLDING` refusals.
- 82a12cc: Memberships whose plans take their currency from a setting are read back whole: the member panel, the desk's actions and a sample's members find them again.
- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- f5c7207: A MySQL server that signs a user in with `caching_sha2_password` over a plain connection, which the driver no longer completes without TLS, is reported as a TLS problem by its error code, with a hint to add `ssl` to the connection string. It used to be matched on the driver's wording.
- 519ba24: An outbox producer may run by the clock (`every`: daily at a time, or weekly on a day, on the venue's clock), one message a row each time, and `each` now works on a reminder (`before`) and on such a producer: a class tomorrow told to every member, a guardian's Monday mail. Words `outbox.every` and `outbox.eachByClock`, from 0.4.0-rc.19.
- 3452abf: A row is never held by the app's messages about it: removing a row through Adminium (a staff delete, a bulk delete, an undo of its creation) lets go of every outbox link that names it, not only an `onDelete` producer's. A sent message stays in the log naming no row; one still waiting is skipped as no longer needed. Before, a teacher could not remove a recording a mail had been written about (a foreign-key refusal).
- c0f677a: An app's outbox takes up to 64 producers, as many as it may have email templates (32 before). More than 32 is the word `outbox.moreProducers`, from 0.4.0-rc.19.
- 519ba24: An outbox producer may write to staff (`staff`): each person who signs in here that the app's own staff rows name, reached from the row the message is about through its link tables (a course's teachers), or every staff row a condition keeps (the office), at their own sign-in address. With `every`, a daily staff digest. Word `outbox.staff`, from 0.4.0-rc.19.
- 1e54dc0: An outbox producer's `where` may be a list of 2–4 conditions that must all hold, such as a voucher with an address that is not one whose holder is told elsewhere.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A school's class behind one address is no longer held to one visitor's limits. An owner names a browser key's classrooms (`PUT /api/v1/public-keys/{id}/classrooms`: an address and 2–200 seats, up to 20 rooms), and every count kept by that address alone is raised a seat's share each, the flood guard and the backstop included. A signed-in student, a sign-in code's tries and a claim still count on their own.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.
- 2d24c56: **The payment panel shows each payment on the shop's own day.** An app whose payments table keeps only the moment a payment was paid showed the day that moment fell on in UTC, and on SQLite the day on the server's own clock, so a shop away from UTC, or a server set to another zone, saw a payment taken in its evening on the next day or the one before. The day is now the moment on the shop's time zone, on every engine and whatever zone the server runs in, as the payment's write already gives an app's date column. A payment recorded by hand keeps the day typed in a shop at UTC+12 and beyond (Fiji, New Zealand, Kiribati), where it used to be written as the next day.
- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.
- 0883007: The public config names the app's modules that are on (`modules`), so a connected build picks its menus by the install's shape; and, on the owner's preview of a surface not open yet only, says `preview: true` with where Studio keeps the install's legal texts (`console.legal`).
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 8f0992a: A public entry may carry a `name`, unique on its key, and a child names its parent by it: `visibleWith.entry` and `holds.via.entry`. A catalogue anyone reads and the courses a person holds can be two entries of one table, the outline a child of the catalogue and a course's posts held through the held courses. A row may be held through a row that is itself held through another (a report through its post through its course): two steps, never three. Words `publicAccess.name` and `publicAccess.holds.viaTwo`, from 0.4.0-rc.19.
- 4eda643: A public write naming a file it may not (another person's, another column's, gone) is refused with the column and `reason: "file-not-here"`, as documented; `file-type`, `file-too-large` and `too-many-files` from a file column's own check are told the same way. Said alike for every file not here, so nothing tells whose it is.
- 3139e2f: The quiz door also writes, where a forms add-on's answers table has the columns, which go an answer is (`attempt`), whether it passed (`passed`) and whether an essay waits for a teacher (`essay_waiting`), at hand-in and at each grading.
- 422b905: The quiz door reads its host row through the host table's gate. When the table is also read through an open entry (a catalogue), that entry shows the row but no longer opens its quiz: a learner not enrolled on the course could start it, read its questions and see its answers.
- 793073a: A teacher reaches the quiz they just made in Forms: a form no app row links yet is reached, through a role's `host` reach, by the person who made it, so they can open it, write its key and link it to their lesson. Once an app row links it, that row alone says who reaches it. The maker is the column Forms stamps on create, and no writer or file may set it.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- 0883007: A record class may keep rows that belong to no person (`recordClasses[]` without `person`): a class's recordings, removed on their day. They are swept as any class's and never kept by a hold on somebody; such a class neither bundles nor names a law. Word `recordClasses.noPerson`.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- 3bd98d3: A review can now carry its person's own say. Where the review word's `publish` asks the person (`mayPublish`, `showAs`), a page may send `mayShow` and `showName` with the review, through the row's own review and through a mail's review link. That say decides whether the review may be published and whether it shows the person's name, whatever the row said before. It is written to the columns those paths end at, in the same transaction as the take. Publishing now re-reads the person's yes on the row, so a review is not published if it was taken before the page asked, or if its person took the yes back. A page that sends neither works as before: the row decides.
- 094902c: A review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) now take the reviews table by the real name a page's config gives (`forms_reviews`), bare or with its schema, as well as by its model id, so an app's Reviews screen shows why a review waits and can delete one instead of answering 404 "No such table.".
- 429b6bf: A screens-only account (a front desk that opens only its app's staff screens) may now call a review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) on a connection of its apps, so an app's Reviews screen shows why each review waits instead of a `403 APP_SCREENS_ONLY`. Each route still asks the reviews table's read and row limits, and Delete still asks `reviews.delete`.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- 0883007: An app's sample may bring members whose staff actions work: with `sampleData.memberships`, each member row the sample adds is recorded as Adminium's own test membership as the row reads (customer, plan, status, paid-through day, renewal, trial), with the sample's period rows that name it as its periods; "Remove sample data" ends them. A row that does not read is left and logged. Word `sampleData.memberships`.
- d5a4827: **A sample can ship a PDF.** A sample's `assets` may now include a `.pdf`, and a row may give it to a column of one download whose `accept` names `pdf`, such as a help article's manual. A sample ships no other file into such a column. The PDF is held to what an upload of it is held to: it must be a PDF by its first bytes, no larger than the column's `maxBytes` or the installation's `files.maxBytes`, and it is stored in the Files library as `application/pdf`, owned by its row. It leaves with the sample. A manifest whose sample ships a PDF needs Adminium 0.4.0 (`sampleData.pdfAssets`), and `adminium app check` asks for that floor.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).
- 7576f44: A seat invite into another buyer's purchase is refused with the plain "That write was refused." before anything is said of the purchase. It used to answer why (taken, full, closed), which told any signed-in customer who holds a seat in another company's purchase.
- da205b8: Setting up a second factor asks for the password: `POST /api/v1/auth/2fa/enroll` takes `{ password }` and answers `401` without the right one. A role that needs a second factor grants nothing until one is set up, so the set-up must not be open to a session alone. The dashboard's Security page asks for the password before it starts.
- 72aa1b8: A role waiting for a second factor its holder has not set up now unlocks nothing outside its app's screens anywhere: no add-on settings grant (`addOn:<key>:settings`), no staff-bound kiosk key (neither handed out in the staff config nor accepted at the public gate), and no state move the role names. Every check that reads the roles a person holds goes through one rule, as the permission set already did.
- be61851: Setting up and turning off a second factor (`POST /api/v1/auth/2fa/enroll`, `/disable`) are limited to five a minute per address, in their own bucket (`auth-second-factor`): both check the password of a signed-in person, so a stolen session can no longer guess it there at the general rate.
- 3277c0d: A session code is checked on the plain create alone, so an entry with one now takes only GET, POST and DELETE, and no retry key, dry run, price check, agreement, person found by address, child rows, shared link or payment; no other public entry may write the session column of its table. The server also refuses, on every install, a change, batch or tree write that names a coded session column: a student could move a mark to a session whose code they never typed.
- decd2ff: A watcher of a column a total moves after a save (an issue's `when`, an outbox producer's `onChange`, a rule's `changedColumn`) is refused unless the column is a formula over the total that carries `"announce": true`: a rollup, its balance, or an unannounced formula over one is never told of its move, so such a watcher never fired. The settled move of an announced formula is heard by all of them, and by open screens. A rule made by hand on such a column is refused at the save the same way.
- 8f0992a: The formulas `shortName` ("Ana Sousa" → "Ana S.") and `initials` ("A. S.") fill a text column from a person's name. A copy with `follow` puts the short name on rows a role reaches without the person's row (an open-teaching instructor's marking, a post's author), kept in step with the name and emptied when it is erased. Word `formula.shortName`, from 0.4.0-rc.19.
- 1851f7c: A row staff make for somebody new can now make its person. An app entry that finds its person by address (`publicAccess[].identity`) may add `"staff": true`. A row staff then make on the dashboard's own form, with the person's link empty and an address nobody has, makes a new person with that address and the `fill` columns, and is linked to them, as a guest's would be. A walk-in booked at the desk is then asked for a review like a guest. An address already on file, in any case, links nobody, so a typo never hands a stranger's account the row. The word needs Adminium 0.4.0-rc.10.
- 87546f1: A walk-in whose save is refused (a time outside the hours, a person who does not offer that visit) no longer leaves a customer behind. Since 0.4.0-rc.10 the customer for a new address was made before the row's own checks, so the desk's second try found the address on file and linked nobody. A refused save now takes back the customer it made, and the customer is announced (activity, live screens, rules) only once the row is saved.
- 1beb02c: A walk-in saved on the dashboard's own form by somebody some rows limit is answered with the row they made again. Since 0.4.0-rc.10 the person made for a new address took the request's place, so the answer looked the new row up among the people and came back as its key alone. The row, its person and its e-mails were always right.
- d2af6e5: **A guide to Studio › Translations, and add-on panels that show changed words.** The docs gain "Translations on your server", for the people who run a server: where every package's words are, editing them per install or for every install, Fill with AI and its permission, and Export for Adminium with `adminium words accept`; TRANSLATING.md covers the core's words, sign-off and sent-back words. The refusal screen now names the permission as Settings › Roles does ("Edit, import and export translations"), and the saved-file page says `words accept` shows all four versions. Bundles add-ons 1.0.44: the row actions, settings panels and editors of Barcode Labels, Holiday Calendars, Invoices, Personalizer, Shipping, Canva Import and Design Studio now show a word changed in Studio › Translations, and their words in a language the server added; Inventory's words live in a `translations/` folder.
- 16720e8: **An uninstall takes back every grant it leaves without a home.** A role of the server's own kept an app's refund and connected-accounts rights after the app's last install was removed, and one install's conversations, staff, leave report and legal-texts rights after that install was removed, so a later install at the same key or address opened them for roles nobody gave them to. Both now go: the rights of one install with it, the app's own with its last install. An add-on's record panels are taken back with its pages when its last install goes, and dropping a table, in the schema editor or by an uninstall that deletes an app's tables, takes every role's grant on it, so a table made again under the same name opens for no one unasked.
- 0883007: A `visibleWith` chain may end on a list anyone reads (no claim, session, holding or code): its children are read by anyone, only where the list's own filters keep the parent row — a published course's modules and lesson titles, and a draft's none. Such a child only reads, asks no session, serves no file and shows no personal data. Word `publicAccess.visibleWith.open`.
- Updated dependencies [fa24237]
- Updated dependencies [fa24237]
- Updated dependencies [8f49f94]
- Updated dependencies [5627ec7]
- Updated dependencies [551fc9a]
- Updated dependencies [acc9667]
- Updated dependencies [99f54cd]
- Updated dependencies [7cac828]
- Updated dependencies [09d540e]
- Updated dependencies [8f0569f]
- Updated dependencies [cf0edcb]
- Updated dependencies [44afeb7]
- Updated dependencies [ed90062]
- Updated dependencies [b9c597b]
- Updated dependencies [a140247]
- Updated dependencies [73462c3]
- Updated dependencies [d1995f3]
- Updated dependencies [ae6e2b0]
- Updated dependencies [f98d054]
- Updated dependencies [cdca476]
- Updated dependencies [b206952]
- Updated dependencies [8f0992a]
- Updated dependencies [2670017]
- Updated dependencies [519ba24]
- Updated dependencies [c06398e]
- Updated dependencies [c06398e]
- Updated dependencies [ada9764]
- Updated dependencies [31f1c91]
- Updated dependencies [fbda9c6]
- Updated dependencies [0883007]
- Updated dependencies [acc9667]
- Updated dependencies [091405a]
- Updated dependencies [b03d23f]
- Updated dependencies [29af64e]
- Updated dependencies [8f0992a]
- Updated dependencies [ec9a0a0]
- Updated dependencies [b790459]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [6dc2f7a]
- Updated dependencies [ac382a7]
- Updated dependencies [917596b]
- Updated dependencies [fdf9420]
- Updated dependencies [0883007]
- Updated dependencies [1e54dc0]
- Updated dependencies [f5c7207]
- Updated dependencies [519ba24]
- Updated dependencies [c0f677a]
- Updated dependencies [519ba24]
- Updated dependencies [1e54dc0]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [6d45aea]
- Updated dependencies [0883007]
- Updated dependencies [8f0992a]
- Updated dependencies [33209f6]
- Updated dependencies [0883007]
- Updated dependencies [6c060a1]
- Updated dependencies [a96b0ce]
- Updated dependencies [0883007]
- Updated dependencies [acc9667]
- Updated dependencies [0883007]
- Updated dependencies [d5a4827]
- Updated dependencies [ba389df]
- Updated dependencies [54781f8]
- Updated dependencies [a76deb4]
- Updated dependencies [3277c0d]
- Updated dependencies [decd2ff]
- Updated dependencies [8f0992a]
- Updated dependencies [41a5df6]
- Updated dependencies [1851f7c]
- Updated dependencies [1b808d2]
- Updated dependencies [0883007]
  - @adminium/add-on-contracts@0.4.0
  - @adminium/meta@0.4.0
  - @adminium/manifest@0.4.0
  - @adminium/i18n@0.4.0
  - @adminium/legal-kit@0.4.0
  - @adminium/adapter-mysql@0.4.0
  - @adminium/skin-kit@0.4.0
  - @adminium/engine@0.4.0
  - @adminium/llm@0.4.0
  - @adminium/adapter-postgres@0.4.0
  - @adminium/adapter-sqlite@0.4.0
  - @adminium/schema-import@0.4.0
  - @adminium/site@0.4.0

## 0.4.0-rc.20

### Patch Changes

- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- 2670017: A text formula may choose between texts: `{ "if": [<condition>, <text>, <text>] }`, each branch a text column of the row, a `join`, `shortName`, `initials` or another such `if` (a name in full where the person chose so, else its initials). Word `formula.textIf`, from 0.4.0-rc.20.
- ada9764: A list of files a signed-in person reads back: an entry's `files` may name a `json` column holding a list of files (a learner's on a hand-in), and `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for among those the row holds. Word `publicAccess.files.list`, from 0.4.0-rc.20. A change of a list column keeps the files the row already holds (it was refused `file-not-here` when nothing else read the stored row), and a written list answers as an array on SQLite too.
- 4eda643: A public write naming a file it may not (another person's, another column's, gone) is refused with the column and `reason: "file-not-here"`, as documented; `file-type`, `file-too-large` and `too-many-files` from a file column's own check are told the same way. Said alike for every file not here, so nothing tells whose it is.
- decd2ff: A watcher of a column a total moves after a save (an issue's `when`, an outbox producer's `onChange`, a rule's `changedColumn`) is refused unless the column is a formula over the total that carries `"announce": true`: a rollup, its balance, or an unannounced formula over one is never told of its move, so such a watcher never fired. The settled move of an announced formula is heard by all of them, and by open screens. A rule made by hand on such a column is refused at the save the same way.
- Updated dependencies [b206952]
- Updated dependencies [2670017]
- Updated dependencies [ada9764]
- Updated dependencies [decd2ff]
- Updated dependencies [1b808d2]
  - @adminium/manifest@0.4.0-rc.20
  - @adminium/meta@0.4.0-rc.20
  - @adminium/i18n@0.4.0-rc.20
  - @adminium/legal-kit@0.4.0-rc.20
  - @adminium/engine@0.4.0-rc.20
  - @adminium/llm@0.4.0-rc.20
  - @adminium/adapter-mysql@0.4.0-rc.20
  - @adminium/adapter-postgres@0.4.0-rc.20
  - @adminium/adapter-sqlite@0.4.0-rc.20
  - @adminium/schema-import@0.4.0-rc.20
  - @adminium/add-on-contracts@0.4.0-rc.20
  - @adminium/site@0.4.0-rc.20
  - @adminium/skin-kit@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- 5f5a8ab: A classroom's seats no longer multiply guesses at a shared row's code (`public-token`): like a claim, it is held to one address.
- 218f79e: A credit note's `refund_ref`, on an invoice built on the Invoices shape, is filled by Adminium alone: a person's note written first under a pending refund's reference would have been taken for the refund's own credit note, with its writer's amount and reason. Hand-made notes without it are unchanged.
- c86245a: A session a kept device minted ("keep me signed in", renewed) no longer counts as proved moments ago: the data download and the guardian link moves (prove, accept, end) ask it for a new code, as deleting the account already did.
- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.
- 46a8b49: A guardian link that carries a proof, or is active, can no longer be moved to another guardian or another student by an import, a staff edit, an automation or a hook. End it and invite the new pair instead; a move that also empties every proof and leaves the active state is taken as a new invite.
- c06398e: A write an entry keeps for the guardian: `guardian: { writes, stamp, only: true }`. The student the row is about reads it and never makes those writes themselves (a minor cannot approve their own purchase); their own write answers `404`, and the entry takes no other write. Word `publicAccess.guardian.only`, from 0.4.0-rc.19.
- c06398e: A guardian link's proofs are of the addresses they were made from. When the sign-in address of the guardian changes, by any writer, every proof of the link goes; when the student's changes, the student's accept goes. A link no longer proved leaves the active state, to `guardians.state.invited` (word `publicAccess.guardians.invited`, from 0.4.0-rc.19), or ends where the app names no such state.
- ac39acb: An import that names a linked row by another column (`by`) now needs read on the linked table, that column readable and unmasked for the importer, and every row of that table in their reach. Otherwise each line's "found" or "not found" told someone who reads no customers whether an address is a customer's.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- 6dc2f7a: A number the server measures: `publicAccess[].measured: { column, at }`. A create through the entry counts none of it; a change keeps at most what the row held plus the seconds since the last counted save, so one save of a day completes no lesson. Staff writes are not measured. Word `publicAccess.measured`, from 0.4.0-rc.19.
- 82f99e3: A signed media link of an address that is coming soon answers `404 SURFACE_COMING_SOON` from another host, as every other door of the address does, and keeps playing for the owner's preview on the address's own host.
- 417be5a: A signed media link made through a staff-bound key (a kiosk's) plays only beside the staff sign-in the key asks for, from the screen's own page, as every other request through that key does; it also stops with the app, its side, and the key's switch. A link copied off the screen answers `403 PUBLIC_STAFF_REQUIRED`.
- 5ddd121: The request log no longer carries a signed media link's token: `/api/v1/public/media/<token>` is logged as `/api/v1/public/media/[REDACTED]`.
- 862ab9d: A signed media link stops playing as soon as the session that made it stops being its person's: a found session whose row changed, a shared row's link stopped, a sign-in link's address changed, a kept device ended, or the person taken off the surface's audience. The media route asks the session what the public gate asks on every request.
- f1df57e: A row a code unlocks counts as gated for media: it hands out no anonymous media link, which would play without the code and on after it changed. An operator endpoint with `unlock_by` and `media` is refused.
- 519ba24: An outbox producer may run by the clock (`every`: daily at a time, or weekly on a day, on the venue's clock), one message a row each time, and `each` now works on a reminder (`before`) and on such a producer: a class tomorrow told to every member, a guardian's Monday mail. Words `outbox.every` and `outbox.eachByClock`, from 0.4.0-rc.19.
- 3452abf: A row is never held by the app's messages about it: removing a row through Adminium (a staff delete, a bulk delete, an undo of its creation) lets go of every outbox link that names it, not only an `onDelete` producer's. A sent message stays in the log naming no row; one still waiting is skipped as no longer needed. Before, a teacher could not remove a recording a mail had been written about (a foreign-key refusal).
- c0f677a: An app's outbox takes up to 64 producers, as many as it may have email templates (32 before). More than 32 is the word `outbox.moreProducers`, from 0.4.0-rc.19.
- 519ba24: An outbox producer may write to staff (`staff`): each person who signs in here that the app's own staff rows name, reached from the row the message is about through its link tables (a course's teachers), or every staff row a condition keeps (the office), at their own sign-in address. With `every`, a daily staff digest. Word `outbox.staff`, from 0.4.0-rc.19.
- 8f0992a: A public entry may carry a `name`, unique on its key, and a child names its parent by it: `visibleWith.entry` and `holds.via.entry`. A catalogue anyone reads and the courses a person holds can be two entries of one table, the outline a child of the catalogue and a course's posts held through the held courses. A row may be held through a row that is itself held through another (a report through its post through its course): two steps, never three. Words `publicAccess.name` and `publicAccess.holds.viaTwo`, from 0.4.0-rc.19.
- 422b905: The quiz door reads its host row through the host table's gate. When the table is also read through an open entry (a catalogue), that entry shows the row but no longer opens its quiz: a learner not enrolled on the course could start it, read its questions and see its answers.
- 7576f44: A seat invite into another buyer's purchase is refused with the plain "That write was refused." before anything is said of the purchase. It used to answer why (taken, full, closed), which told any signed-in customer who holds a seat in another company's purchase.
- da205b8: Setting up a second factor asks for the password: `POST /api/v1/auth/2fa/enroll` takes `{ password }` and answers `401` without the right one. A role that needs a second factor grants nothing until one is set up, so the set-up must not be open to a session alone. The dashboard's Security page asks for the password before it starts.
- 72aa1b8: A role waiting for a second factor its holder has not set up now unlocks nothing outside its app's screens anywhere: no add-on settings grant (`addOn:<key>:settings`), no staff-bound kiosk key (neither handed out in the staff config nor accepted at the public gate), and no state move the role names. Every check that reads the roles a person holds goes through one rule, as the permission set already did.
- be61851: Setting up and turning off a second factor (`POST /api/v1/auth/2fa/enroll`, `/disable`) are limited to five a minute per address, in their own bucket (`auth-second-factor`): both check the password of a signed-in person, so a stolen session can no longer guess it there at the general rate.
- 3277c0d: A session code is checked on the plain create alone, so an entry with one now takes only GET, POST and DELETE, and no retry key, dry run, price check, agreement, person found by address, child rows, shared link or payment; no other public entry may write the session column of its table. The server also refuses, on every install, a change, batch or tree write that names a coded session column: a student could move a mark to a session whose code they never typed.
- 8f0992a: The formulas `shortName` ("Ana Sousa" → "Ana S.") and `initials` ("A. S.") fill a text column from a person's name. A copy with `follow` puts the short name on rows a role reaches without the person's row (an open-teaching instructor's marking, a post's author), kept in step with the name and emptied when it is erased. Word `formula.shortName`, from 0.4.0-rc.19.
- Updated dependencies [5627ec7]
- Updated dependencies [8f0992a]
- Updated dependencies [519ba24]
- Updated dependencies [c06398e]
- Updated dependencies [c06398e]
- Updated dependencies [8f0992a]
- Updated dependencies [ec9a0a0]
- Updated dependencies [6dc2f7a]
- Updated dependencies [519ba24]
- Updated dependencies [c0f677a]
- Updated dependencies [519ba24]
- Updated dependencies [8f0992a]
- Updated dependencies [a76deb4]
- Updated dependencies [3277c0d]
- Updated dependencies [8f0992a]
  - @adminium/manifest@0.4.0-rc.19
  - @adminium/meta@0.4.0-rc.19
  - @adminium/legal-kit@0.4.0-rc.19
  - @adminium/adapter-mysql@0.4.0-rc.19
  - @adminium/adapter-postgres@0.4.0-rc.19
  - @adminium/adapter-sqlite@0.4.0-rc.19
  - @adminium/add-on-contracts@0.4.0-rc.19
  - @adminium/engine@0.4.0-rc.19
  - @adminium/i18n@0.4.0-rc.19
  - @adminium/llm@0.4.0-rc.19
  - @adminium/schema-import@0.4.0-rc.19
  - @adminium/site@0.4.0-rc.19
  - @adminium/skin-kit@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- 91c5f4b: An invoice built on the Invoices add-on's `invoice@3` stays paid when money goes back: a refund done online is written as a credit note in the invoice's `credits` part, once per refund (its `refund_ref`), never for more than is still creditable on the invoice (money credited by hand counts), and none for a lost dispute. The balance and the pay link do not reopen, since that version's `paid` counts what was taken.
- 3139e2f: The quiz door also writes, where a forms add-on's answers table has the columns, which go an answer is (`attempt`), whether it passed (`passed`) and whether an essay waits for a teacher (`essay_waiting`), at hand-in and at each grading.
- 793073a: A teacher reaches the quiz they just made in Forms: a form no app row links yet is reached, through a role's `host` reach, by the person who made it, so they can open it, write its key and link it to their lesson. Once an app row links it, that row alone says who reaches it. The maker is the column Forms stamps on create, and no writer or file may set it.
- Updated dependencies [b03d23f]
  - @adminium/legal-kit@0.4.0-rc.18
  - @adminium/adapter-mysql@0.4.0-rc.18
  - @adminium/adapter-postgres@0.4.0-rc.18
  - @adminium/adapter-sqlite@0.4.0-rc.18
  - @adminium/add-on-contracts@0.4.0-rc.18
  - @adminium/engine@0.4.0-rc.18
  - @adminium/i18n@0.4.0-rc.18
  - @adminium/llm@0.4.0-rc.18
  - @adminium/manifest@0.4.0-rc.18
  - @adminium/meta@0.4.0-rc.18
  - @adminium/schema-import@0.4.0-rc.18
  - @adminium/site@0.4.0-rc.18
  - @adminium/skin-kit@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- 0883007: An app may issue a row when another moves (`issues`): when a watched column moves into some values (an enrolment complete), Adminium makes one row of another table for it (its certificate), after the save, once per watched row, with values from the watched row or the row a link names, today on the business's calendar and so many months on; the made table's own code and stamps fill the rest, and the new row is announced as any is. Word `issues`.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 82a12cc: Memberships whose plans take their currency from a setting are read back whole: the member panel, the desk's actions and a sample's members find them again.
- 0883007: The public config names the app's modules that are on (`modules`), so a connected build picks its menus by the install's shape; and, on the owner's preview of a surface not open yet only, says `preview: true` with where Studio keeps the install's legal texts (`console.legal`).
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 0883007: A record class may keep rows that belong to no person (`recordClasses[]` without `person`): a class's recordings, removed on their day. They are swept as any class's and never kept by a hold on somebody; such a class neither bundles nor names a law. Word `recordClasses.noPerson`.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- 0883007: An app's sample may bring members whose staff actions work: with `sampleData.memberships`, each member row the sample adds is recorded as Adminium's own test membership as the row reads (customer, plan, status, paid-through day, renewal, trial), with the sample's period rows that name it as its periods; "Remove sample data" ends them. A row that does not read is left and logged. Word `sampleData.memberships`.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).
- 0883007: A `visibleWith` chain may end on a list anyone reads (no claim, session, holding or code): its children are read by anyone, only where the list's own filters keep the parent row — a published course's modules and lesson titles, and a draft's none. Such a child only reads, asks no session, serves no file and shows no personal data. Word `publicAccess.visibleWith.open`.
- Updated dependencies [acc9667]
- Updated dependencies [0883007]
- Updated dependencies [acc9667]
- Updated dependencies [0883007]
- Updated dependencies [0883007]
- Updated dependencies [0883007]
- Updated dependencies [0883007]
- Updated dependencies [acc9667]
- Updated dependencies [0883007]
- Updated dependencies [54781f8]
- Updated dependencies [0883007]
  - @adminium/manifest@0.4.0-rc.17
  - @adminium/meta@0.4.0-rc.17
  - @adminium/add-on-contracts@0.4.0-rc.17
  - @adminium/legal-kit@0.4.0-rc.17
  - @adminium/adapter-mysql@0.4.0-rc.17
  - @adminium/adapter-postgres@0.4.0-rc.17
  - @adminium/adapter-sqlite@0.4.0-rc.17
  - @adminium/engine@0.4.0-rc.17
  - @adminium/i18n@0.4.0-rc.17
  - @adminium/llm@0.4.0-rc.17
  - @adminium/schema-import@0.4.0-rc.17
  - @adminium/site@0.4.0-rc.17
  - @adminium/skin-kit@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- e2d8619: A figure an app announces is told when a save moves it under its row: a course's completion, worked out from its lessons done, reaches the rules and the app's emails as a settled change, and any stamp watching a settled or worked-out column fires with it.
- 31f1c91: The holds gate reads what a school needs. A row source's conditions take an empty or a filled column, a time that has come or not yet gone (`notAfter`/`notBefore` now or today, `orEmpty`), and a column naming a current membership of the same person (`member`: a credit spent while its membership lasts). `match.through` follows up to three link tables, each with conditions of its own (a programme between its dates, a class's releases). `after` drips a row open a number of days after the held row's moment. `requires` shuts a row while it needs something the person has not done (the earlier lesson complete). `via` holds a person's own row through the gated row it names (a lesson's progress), and `changes` gates updates, replaces and deletes, never letting a change move what decides the holding. A gated entry may offer files. No public entry may write a column a gate reads, or make, change or remove a link row it reads (an install check). Entry filters take `not-after-now` and `not-before-now` (released rows). A manifest may declare 128 public entries. Every gate list is built through the filter compiler, so a boolean condition binds on SQLite and a plan covering more than 200 rows no longer answers 400.
- fbda9c6: An app's role may give `holds:@:enrol`: making a row a public entry's `holds` reads (an enrolment, a credit, an accepted application, a class place), or moving a column it reads, from the dashboard, a bulk edit, an undo or a person's import, is for a holder of that right (or the Super Admin). The payments engine, the app's own rules and its sample rows are not asked, and a removal needs only the table's grant.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A school's class behind one address is no longer held to one visitor's limits. An owner names a browser key's classrooms (`PUT /api/v1/public-keys/{id}/classrooms`: an address and 2–200 seats, up to 20 rooms), and every count kept by that address alone is raised a seat's share each, the flood guard and the backstop included. A signed-in student, a sign-in code's tries and a claim still count on their own.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- Updated dependencies [31f1c91]
- Updated dependencies [fbda9c6]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [a479ca0]
- Updated dependencies [33209f6]
  - @adminium/manifest@0.4.0-rc.16
  - @adminium/meta@0.4.0-rc.16
  - @adminium/legal-kit@0.4.0-rc.16
  - @adminium/add-on-contracts@0.4.0-rc.16
  - @adminium/adapter-mysql@0.4.0-rc.16
  - @adminium/adapter-postgres@0.4.0-rc.16
  - @adminium/adapter-sqlite@0.4.0-rc.16
  - @adminium/engine@0.4.0-rc.16
  - @adminium/i18n@0.4.0-rc.16
  - @adminium/llm@0.4.0-rc.16
  - @adminium/schema-import@0.4.0-rc.16
  - @adminium/site@0.4.0-rc.16
  - @adminium/skin-kit@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.
- Updated dependencies [6d45aea]
  - @adminium/manifest@0.4.0-rc.15
  - @adminium/meta@0.4.0-rc.15
  - @adminium/legal-kit@0.4.0-rc.15
  - @adminium/adapter-mysql@0.4.0-rc.15
  - @adminium/adapter-postgres@0.4.0-rc.15
  - @adminium/adapter-sqlite@0.4.0-rc.15
  - @adminium/add-on-contracts@0.4.0-rc.15
  - @adminium/engine@0.4.0-rc.15
  - @adminium/i18n@0.4.0-rc.15
  - @adminium/llm@0.4.0-rc.15
  - @adminium/schema-import@0.4.0-rc.15
  - @adminium/site@0.4.0-rc.15
  - @adminium/skin-kit@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- 8f49f94: A price add-on's groups may name a yes/no column (`adjuster.person.groups.active`): a person whose row says no is out of the group while the row is kept, so a group can follow a membership, joined while it runs and left when it ends.
- 334b0da: `memberships.mine` also says when a membership started, which service charges it, when a grace ends, when a pause begins and when a cancel asked now would take effect.
- ac382a7: A membership's periods may name the plan each one pays for (`periods.plan`): the plan in force, or the one a change brings in. An app reads a period's credits from it.
- b0e0b1f: A member's withdrawal, or staff ending a membership now, refunds through the app's own refund rows when the app keeps its refunds that way, instead of being refused.
- 917596b: A payment manager can upgrade a pay-link member at once from the member panel, after reading what it makes due now. The panel also shows why a period's charge failed, when a dispute opened, when a grace ends and until when an open sign-up lasts.
- 64b6463: Studio lists the webhook events memberships need for each payment service, and warns of a Stripe card page that lets members change more than the business allows; the member panel's plan-change note says a change starts at the next renewal.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- 00fd932: An app's own screens can now take memberships through the public client: `client.memberships` reads the plans and the ways open, joins (with its human check), answers what the signed-in person holds and runs each of their actions on it — pay, cancel, take a cancel back, the card page, a change of plan, joining from a trial, withdrawal — and sends the cancel form for anyone. `memberships.preview` answers what an upgrade at once charges today before the member confirms it (`POST /api/v1/public/memberships/preview`): the payment service's own figure where it can say, else Adminium's sum over the paid period running now. The client also knows the `PUBLIC_MEMBERSHIP_REFUSED` and `PUBLIC_NOT_HOLDING` refusals.
- Updated dependencies [8f49f94]
- Updated dependencies [091405a]
- Updated dependencies [ac382a7]
- Updated dependencies [917596b]
- Updated dependencies [fdf9420]
  - @adminium/manifest@0.4.0-rc.14
  - @adminium/meta@0.4.0-rc.14
  - @adminium/add-on-contracts@0.4.0-rc.14
  - @adminium/legal-kit@0.4.0-rc.14
  - @adminium/adapter-mysql@0.4.0-rc.14
  - @adminium/adapter-postgres@0.4.0-rc.14
  - @adminium/adapter-sqlite@0.4.0-rc.14
  - @adminium/engine@0.4.0-rc.14
  - @adminium/i18n@0.4.0-rc.14
  - @adminium/llm@0.4.0-rc.14
  - @adminium/schema-import@0.4.0-rc.14
  - @adminium/site@0.4.0-rc.14
  - @adminium/skin-kit@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- 1e54dc0: An outbox producer's `where` may be a list of 2–4 conditions that must all hold, such as a voucher with an address that is not one whose holder is told elsewhere.
- Updated dependencies [1e54dc0]
- Updated dependencies [1e54dc0]
  - @adminium/manifest@0.4.0-rc.13
  - @adminium/add-on-contracts@0.4.0-rc.13
  - @adminium/meta@0.4.0-rc.13
  - @adminium/i18n@0.4.0-rc.13
  - @adminium/legal-kit@0.4.0-rc.13
  - @adminium/engine@0.4.0-rc.13
  - @adminium/llm@0.4.0-rc.13
  - @adminium/adapter-mysql@0.4.0-rc.13
  - @adminium/adapter-postgres@0.4.0-rc.13
  - @adminium/adapter-sqlite@0.4.0-rc.13
  - @adminium/schema-import@0.4.0-rc.13
  - @adminium/site@0.4.0-rc.13
  - @adminium/skin-kit@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- 87546f1: A walk-in whose save is refused (a time outside the hours, a person who does not offer that visit) no longer leaves a customer behind. Since 0.4.0-rc.10 the customer for a new address was made before the row's own checks, so the desk's second try found the address on file and linked nobody. A refused save now takes back the customer it made, and the customer is announced (activity, live screens, rules) only once the row is saved.
- @adminium/adapter-mysql@0.4.0-rc.12
  - @adminium/adapter-postgres@0.4.0-rc.12
  - @adminium/adapter-sqlite@0.4.0-rc.12
  - @adminium/add-on-contracts@0.4.0-rc.12
  - @adminium/engine@0.4.0-rc.12
  - @adminium/i18n@0.4.0-rc.12
  - @adminium/legal-kit@0.4.0-rc.12
  - @adminium/llm@0.4.0-rc.12
  - @adminium/manifest@0.4.0-rc.12
  - @adminium/meta@0.4.0-rc.12
  - @adminium/schema-import@0.4.0-rc.12
  - @adminium/site@0.4.0-rc.12
  - @adminium/skin-kit@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- 1beb02c: A walk-in saved on the dashboard's own form by somebody some rows limit is answered with the row they made again. Since 0.4.0-rc.10 the person made for a new address took the request's place, so the answer looked the new row up among the people and came back as its key alone. The row, its person and its e-mails were always right.
- @adminium/adapter-mysql@0.4.0-rc.11
  - @adminium/adapter-postgres@0.4.0-rc.11
  - @adminium/adapter-sqlite@0.4.0-rc.11
  - @adminium/add-on-contracts@0.4.0-rc.11
  - @adminium/engine@0.4.0-rc.11
  - @adminium/i18n@0.4.0-rc.11
  - @adminium/legal-kit@0.4.0-rc.11
  - @adminium/llm@0.4.0-rc.11
  - @adminium/manifest@0.4.0-rc.11
  - @adminium/meta@0.4.0-rc.11
  - @adminium/schema-import@0.4.0-rc.11
  - @adminium/site@0.4.0-rc.11
  - @adminium/skin-kit@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- 3bd98d3: A review can now carry its person's own say. Where the review word's `publish` asks the person (`mayPublish`, `showAs`), a page may send `mayShow` and `showName` with the review, through the row's own review and through a mail's review link. That say decides whether the review may be published and whether it shows the person's name, whatever the row said before. It is written to the columns those paths end at, in the same transaction as the take. Publishing now re-reads the person's yes on the row, so a review is not published if it was taken before the page asked, or if its person took the yes back. A page that sends neither works as before: the row decides.
- 1851f7c: A row staff make for somebody new can now make its person. An app entry that finds its person by address (`publicAccess[].identity`) may add `"staff": true`. A row staff then make on the dashboard's own form, with the person's link empty and an address nobody has, makes a new person with that address and the `fill` columns, and is linked to them, as a guest's would be. A walk-in booked at the desk is then asked for a review like a guest. An address already on file, in any case, links nobody, so a typo never hands a stranger's account the row. The word needs Adminium 0.4.0-rc.10.
- Updated dependencies [1851f7c]
  - @adminium/manifest@0.4.0-rc.10
  - @adminium/legal-kit@0.4.0-rc.10
  - @adminium/adapter-mysql@0.4.0-rc.10
  - @adminium/adapter-postgres@0.4.0-rc.10
  - @adminium/adapter-sqlite@0.4.0-rc.10
  - @adminium/add-on-contracts@0.4.0-rc.10
  - @adminium/engine@0.4.0-rc.10
  - @adminium/i18n@0.4.0-rc.10
  - @adminium/llm@0.4.0-rc.10
  - @adminium/meta@0.4.0-rc.10
  - @adminium/schema-import@0.4.0-rc.10
  - @adminium/site@0.4.0-rc.10
  - @adminium/skin-kit@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- 429b6bf: A screens-only account (a front desk that opens only its app's staff screens) may now call a review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) on a connection of its apps, so an app's Reviews screen shows why each review waits instead of a `403 APP_SCREENS_ONLY`. Each route still asks the reviews table's read and row limits, and Delete still asks `reviews.delete`.
- @adminium/adapter-mysql@0.4.0-rc.9
  - @adminium/adapter-postgres@0.4.0-rc.9
  - @adminium/adapter-sqlite@0.4.0-rc.9
  - @adminium/add-on-contracts@0.4.0-rc.9
  - @adminium/engine@0.4.0-rc.9
  - @adminium/i18n@0.4.0-rc.9
  - @adminium/legal-kit@0.4.0-rc.9
  - @adminium/llm@0.4.0-rc.9
  - @adminium/manifest@0.4.0-rc.9
  - @adminium/meta@0.4.0-rc.9
  - @adminium/schema-import@0.4.0-rc.9
  - @adminium/site@0.4.0-rc.9
  - @adminium/skin-kit@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- 094902c: A review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) now take the reviews table by the real name a page's config gives (`forms_reviews`), bare or with its schema, as well as by its model id, so an app's Reviews screen shows why a review waits and can delete one instead of answering 404 "No such table.".
- @adminium/adapter-mysql@0.4.0-rc.8
  - @adminium/adapter-postgres@0.4.0-rc.8
  - @adminium/adapter-sqlite@0.4.0-rc.8
  - @adminium/add-on-contracts@0.4.0-rc.8
  - @adminium/engine@0.4.0-rc.8
  - @adminium/i18n@0.4.0-rc.8
  - @adminium/legal-kit@0.4.0-rc.8
  - @adminium/llm@0.4.0-rc.8
  - @adminium/manifest@0.4.0-rc.8
  - @adminium/meta@0.4.0-rc.8
  - @adminium/schema-import@0.4.0-rc.8
  - @adminium/site@0.4.0-rc.8
  - @adminium/skin-kit@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- @adminium/adapter-mysql@0.4.0-rc.7
  - @adminium/adapter-postgres@0.4.0-rc.7
  - @adminium/adapter-sqlite@0.4.0-rc.7
  - @adminium/add-on-contracts@0.4.0-rc.7
  - @adminium/engine@0.4.0-rc.7
  - @adminium/i18n@0.4.0-rc.7
  - @adminium/legal-kit@0.4.0-rc.7
  - @adminium/llm@0.4.0-rc.7
  - @adminium/manifest@0.4.0-rc.7
  - @adminium/meta@0.4.0-rc.7
  - @adminium/schema-import@0.4.0-rc.7
  - @adminium/site@0.4.0-rc.7
  - @adminium/skin-kit@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- Updated dependencies [41a5df6]
  - @adminium/skin-kit@0.4.0-rc.6
  - @adminium/adapter-mysql@0.4.0-rc.6
  - @adminium/adapter-postgres@0.4.0-rc.6
  - @adminium/adapter-sqlite@0.4.0-rc.6
  - @adminium/add-on-contracts@0.4.0-rc.6
  - @adminium/engine@0.4.0-rc.6
  - @adminium/i18n@0.4.0-rc.6
  - @adminium/legal-kit@0.4.0-rc.6
  - @adminium/llm@0.4.0-rc.6
  - @adminium/manifest@0.4.0-rc.6
  - @adminium/meta@0.4.0-rc.6
  - @adminium/schema-import@0.4.0-rc.6
  - @adminium/site@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- Updated dependencies [a96b0ce]
  - @adminium/manifest@0.4.0-rc.5
  - @adminium/meta@0.4.0-rc.5
  - @adminium/legal-kit@0.4.0-rc.5
  - @adminium/engine@0.4.0-rc.5
  - @adminium/llm@0.4.0-rc.5
  - @adminium/adapter-mysql@0.4.0-rc.5
  - @adminium/adapter-postgres@0.4.0-rc.5
  - @adminium/adapter-sqlite@0.4.0-rc.5
  - @adminium/schema-import@0.4.0-rc.5
  - @adminium/add-on-contracts@0.4.0-rc.5
  - @adminium/i18n@0.4.0-rc.5
  - @adminium/site@0.4.0-rc.5
  - @adminium/skin-kit@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- 551fc9a: A website chat and a support desk work together. A person answering a chat who is an active agent of the desk makes a ticket of it, or adds it to an open ticket found by its code, subject or name; anyone else is refused with `DESK_NOT_AGENT`. Such a ticket is nobody's customer, its address is not confirmed, and replies are not e-mailed until it is. The chat's lines are kept on the ticket, staff-only, and later lines follow them. A question left outside hours becomes a ticket that nobody has taken yet. A chat can be handed to a colleague who may answer it, who is told. A closed chat that became a ticket can tell the visitor "We've passed this to our support team". The inbox is ordered, counted, paged and searched on the server, and a personal column is searched only for someone who may read it. The settings name the app chats become tickets in, and the Holiday Calendars set the hours close on.
- 8d2a436: A confirmed help-desk request that cannot become work (its clocks, its person, its portal) is now logged at `error`, with the connection, the desk, the ticket and the cause. Before, a press of the confirm link dropped the failure without a word, and a guest's confirming reply failed its mail once and was then skipped. The confirm itself is kept: it is a separate step that has already happened.
- 99f54cd: A support desk mails its customers by itself. A guest who sends the web form gets the confirm mail, in their request's language, from the business, with the link that starts their request, and nothing of what they wrote; "Send it again" sends another. Someone whose personal link ended and who asks for a new one gets it at the request's proved address, with a new code, so the old link stays shut. Both go as the desk's automatic mail. A guest's request is taken only while this server has a sender that works (its mail server, a Microsoft or Google sign-in that has not stopped, or the operator's relay) and the app's customer side has an address for the link.
- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- 09d540e: A support desk lists its customers, most recent contact first, with their open requests. A desk admin whose app role carries `privacy:@:people` exports and erases a customer from the desk's own screens; the desk tells its screens who may. An erase now reaches a desk's tickets: the customer's own words and subjects read "[Removed at the customer's request]", their name leaves staff's replies, notes and chat lines, their files go, a rating loses its comment, and every Cc and held mail of their addresses goes (spam holds and always-allow included). The erase runs once more a quarter of an hour later, silently and audited, and an erased sender's mail marks are kept 400 days. A person's download holds their desk tickets, messages, files, ratings and chat lines, and the internal notes a person did not hold back after reading them. Needs you lists the confirmed requests nobody has started.
- cf0edcb: A support desk takes its requests in: a received mail opens a ticket (its customer found by address, its code made by the app's own number and format, its routing rules run, the team's next person picked, its clocks started), joins its ticket (Waiting and Solved come back to Open, the address confirmed, Cc's added), follows up a closed one, or waits for a person in full with its files. A web form's guest opens a ticket that is nobody's work until its address is confirmed. A ticket's state moves with its history and its clocks. A person who leaves hands their open tickets back to their team. A mailbox or the Resend account can name a desk as its reader.
- 44afeb7: A support desk keeps who sent held mail, and holds back more of what a stranger can send. A message or note let in from held mail keeps that mail's own address in the new `address` and `address_key` columns of the desk's messages and notes, and is nobody's customer unless the address is the ticket's own. Letting in held mail as the customer's message asks to confirm whenever the sender is not the ticket's customer, whatever the mail was held for and whichever ticket it goes to. Held mail that came with no ticket is listed and let in only for the inboxes a person can reach. Marking a ticket as spam marks its sender as well only for someone with the release right, and a sender's mark covers every `+tag` and Gmail-dot spelling of their mailbox. A reply on a chat ticket whose address nobody confirmed is refused with `DESK_ADDRESS_UNCONFIRMED`; a note still works. A bounce for a Cc's copy no longer marks the customer's reply as bounced, and a bounce has to name the address the reply went to. Confirm mails are limited to three a ticket and five a mailbox a day (`DESK_CONFIRM_LIMIT`), and a new one ends the link before. An acknowledgement goes to the sender alone, and one sender opens at most ten tickets an hour. A mail too large to read is checked for loops like any other. A help-centre miss is counted once a day per visitor and at most 500 a day per desk, and more searches that look like personal details are kept out. The web form takes one bare address only.
- b9c597b: A desk's merge and its undo keep the reply tokens sent before: a customer's reply with an old token lands where the ticket went, and comes home with the undo. An erase writes a line of the ticket's history, and a merge of an erased ticket is never undone. Staff can ask a customer to confirm an address nothing has proved ("Ask them to confirm"): the desk's confirm mail, at most once in ten minutes; the press joins the ticket to its customer and starts a chat ticket's clocks.
- a140247: A help desk merges a ticket into another of the same customer, undoes the merge, splits messages off into a new ticket, and follows up a closed request. Every row a merge moves is written down, so its undo plays them back; the merged ticket's clocks stop, and run on after the undo from the minutes they had. A reply to a merged ticket lands where it went, and goes home with the undo. A desk's shared saved replies, and another person's own, are now its macros right's.
- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- 10513ab: A help desk's queue narrows by inbox, team, person, state, priority, topic, product and tag while its counts stay whole; Solved and Closed are found through their own views; each line carries the clock that decides it and the start of its first message; a chat's ticket nobody has asked to confirm sits with the running ones. A desk also says who the signed-in person is on it: their agent, teams and rights.
- bb37846: A customer rates a support desk request only once it is Solved or Closed. A public write to a desk's ratings table for a request still being worked is refused with `400 PUBLIC_WRITE_REFUSED` and `{ reason: "DESK_RATING_NOT_SOLVED" }`, and a second answer to a request with `{ reason: "DESK_RATING_ANSWERED" }`.
- ae6e2b0: A support desk's writing verbs (reply, note, state, priority, team, tags, assign, take, spam, Cc, merge, split, follow-up, ask to confirm, and each ticket of a bulk action) now need the person's update reach of the ticket, not only their read reach: a ticket they read but may not change answers `403 FORBIDDEN` with `reason: DESK_NO_UPDATE_REACH` (a bulk line says `DESK_NO_UPDATE_REACH`). Taking a colleague's ticket and moving one to another team are the assign right's (`409 DESK_ASSIGN_RIGHT`). A saved reply's preview fills nothing from a column the person sees masked. The customer list searches only the columns the reader sees whole, the second addresses only for a reader of their table, and takes the latest contact from a ticket the reader reaches. A merge's undo pages through every row it moved, so a merge of more than 5,000 rows is undone too; asking a customer to confirm checks its ten minutes under the ticket's lock, so two presses send one mail. A chat line kept on a ticket keeps the visitor's address (`chatLines.address`, a column a desk now declares) and a key naming its chat add-on; "Add to a ticket" tests the reach of the ticket the lines land on after a merge. A person's download and erase follow whose words they are: a mail or a chat of theirs let in on somebody else's ticket is theirs, somebody else's on theirs is not; a note's files are in the download and go with a note of theirs; a file is read or purged only when its stored file is bound to the desk's own row; a purged file's name goes from the received mail's part and the guest's upload it came from; the audited images of the tickets a desk's erase finds lose their words. The download is written as it is made, one file at a time, at most 20,000 rows of a table (`desk-left-out` says what was left). The second erase run, a quarter of an hour on, asks again whether the asker may and refuses a staff account's address.
- e3c93fe: A saved reply used with a reply keeps the state the person chose to send and set (`reply.then`), or none; left out, it takes the saved reply's own state as before. A mail's file now says how it is served (`served`: `preview` or `download`) on `GET /files/:id` and `/files/resolve`, so a staff screen draws a picture only where the server would show it.
- f98d054: A help desk's staff can mark a ticket as spam: it leaves every queue and figure and waits under held mail, and "Not spam" puts it back with its clocks running on. Later mail from that sender is held as spam, telling nobody, until somebody who may release mail lets them always through; that list can be read and a sender taken off it. Staff can also add, keep and take off a ticket's Cc's, never one of the desk's own addresses.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- c5a6cd9: A support desk's customers can send files. On the web form or a reply in the portal, each file goes up first (`POST /api/v1/public/desk/files`), one per request, and is judged as a mail's attachment is: by its bytes, against the types a mail may bring and the files column's own `accept`, at most 20 MB. Pictures are written again without what the camera recorded, and the owner's malware scanner checks each file when one is set up. A guest proves they are a person for each file. The form or the reply then names up to 20 of them, and they become that message's files. A file already used, one taken for something else, or one that is no longer waiting is refused (`files`), and nothing is written.
  
  The person who reads a request downloads its files from `GET /api/v1/public/desk/requests/{code}/files/{id}`, only for messages the thread shows. A picture opens on the page; any other file is saved, never opened in the browser.
  
  A help article's file, such as a product manual, can be downloaded by anyone from `GET /api/v1/public/desk/help/files/{id}`, but only while its article is public and published. The file has to be in the one table that the key reads, that links to the articles and that has a file column.
  
  Pressing the confirm link now opens the request too. `row-confirm/take` answers the request's code and a 30-minute session on the app's key that opens a request by its own link. The session is bound to that link, so a new link or a stopped one ends it at once. The link's code itself is never sent back. An existing code is kept and stays open for 30 days from the press; a code is made only when the request has none. Each request in the portal now names its product (`productId`).
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- f5c7207: A MySQL server that signs a user in with `caching_sha2_password` over a plain connection, which the driver no longer completes without TLS, is reported as a TLS problem by its error code, with a hint to add `ssl` to the connection string. It used to be matched on the driver's wording.
- d5a4827: **A sample can ship a PDF.** A sample's `assets` may now include a `.pdf`, and a row may give it to a column of one download whose `accept` names `pdf`, such as a help article's manual. A sample ships no other file into such a column. The PDF is held to what an upload of it is held to: it must be a PDF by its first bytes, no larger than the column's `maxBytes` or the installation's `files.maxBytes`, and it is stored in the Files library as `application/pdf`, owned by its row. It leaves with the sample. A manifest whose sample ships a PDF needs Adminium 0.4.0 (`sampleData.pdfAssets`), and `adminium app check` asks for that floor.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- Updated dependencies [551fc9a]
- Updated dependencies [99f54cd]
- Updated dependencies [7cac828]
- Updated dependencies [09d540e]
- Updated dependencies [cf0edcb]
- Updated dependencies [44afeb7]
- Updated dependencies [b9c597b]
- Updated dependencies [a140247]
- Updated dependencies [73462c3]
- Updated dependencies [ae6e2b0]
- Updated dependencies [f98d054]
- Updated dependencies [cdca476]
- Updated dependencies [29af64e]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [f5c7207]
- Updated dependencies [d5a4827]
- Updated dependencies [ba389df]
  - @adminium/manifest@0.4.0-rc.4
  - @adminium/i18n@0.4.0-rc.4
  - @adminium/meta@0.4.0-rc.4
  - @adminium/adapter-mysql@0.4.0-rc.4
  - @adminium/legal-kit@0.4.0-rc.4
  - @adminium/engine@0.4.0-rc.4
  - @adminium/llm@0.4.0-rc.4
  - @adminium/adapter-postgres@0.4.0-rc.4
  - @adminium/adapter-sqlite@0.4.0-rc.4
  - @adminium/schema-import@0.4.0-rc.4
  - @adminium/add-on-contracts@0.4.0-rc.4
  - @adminium/site@0.4.0-rc.4
  - @adminium/skin-kit@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- 31875d6: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- b790459: **The files that come with a received mail are kept safely.** Each attachment is judged by its bytes, never its name: pictures, PDFs, office files, text, archives and short clips are kept (at most 20 a mail, each at most 20 MB and never past the install's own upload limit); an SVG, a program or anything else is refused and the reason is kept. A photo is written again without its camera notes, small logos inside a mail's own design are passed over, and when a mail's text is too long to keep whole, the whole text is kept as `message.txt`. A virus scanner can be plugged in: what it finds is not kept, and a file it could not check is never shown, only downloaded. A mail's file is nobody's until an app's row takes it. From then on it goes with that row (its bin, its erasure), and staff and the customer can open it: a checked picture is shown, and every other file, a PDF included, is downloaded as bytes to save and never opened in the browser. A file no app took goes when the mail's own 35 days are up, and at once when its sender is erased.
- bdd6058: Received mail is now read in a separate, limited worker thread: plain text only, any charset, quoted history trimmed in eight languages, Adminium's own reply addresses and links taken out of the stored text, the sender's authentication results checked, and bounce and complaint reports read for the mail they are about.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
- Updated dependencies [31875d6]
- Updated dependencies [ed90062]
- Updated dependencies [d1995f3]
- Updated dependencies [b790459]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [6c060a1]
  - @adminium/manifest@0.4.0-rc.3
  - @adminium/meta@0.4.0-rc.3
  - @adminium/i18n@0.4.0-rc.3
  - @adminium/legal-kit@0.4.0-rc.3
  - @adminium/engine@0.4.0-rc.3
  - @adminium/llm@0.4.0-rc.3
  - @adminium/adapter-mysql@0.4.0-rc.3
  - @adminium/adapter-postgres@0.4.0-rc.3
  - @adminium/adapter-sqlite@0.4.0-rc.3
  - @adminium/schema-import@0.4.0-rc.3
  - @adminium/add-on-contracts@0.4.0-rc.3
  - @adminium/site@0.4.0-rc.3
  - @adminium/skin-kit@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- ef66a9e: Received mail now has a place on the server, ready for the mail sources that come next. Each mail is kept exactly as it arrived; one over 256 KiB is kept sealed in your file storage instead of the database and removed with its record. Mail that could not be read is listed, with the sender masked, under Settings for whoever manages settings, who can read it again or set it aside. A failed mail that names no sender keeps its body a week. Erasing a person now finds the mail they sent by their address, and the Privacy page's Keeping list shows received mail once a mailbox is connected or mail is stored.
- 2d24c56: **The payment panel shows each payment on the shop's own day.** An app whose payments table keeps only the moment a payment was paid showed the day that moment fell on in UTC, and on SQLite the day on the server's own clock, so a shop away from UTC, or a server set to another zone, saw a payment taken in its evening on the next day or the one before. The day is now the moment on the shop's time zone, on every engine and whatever zone the server runs in, as the payment's write already gives an app's date column. A payment recorded by hand keeps the day typed in a shop at UTC+12 and beyond (Fiji, New Zealand, Kiribati), where it used to be written as the next day.
- 16720e8: **An uninstall takes back every grant it leaves without a home.** A role of the server's own kept an app's refund and connected-accounts rights after the app's last install was removed, and one install's conversations, staff, leave report and legal-texts rights after that install was removed, so a later install at the same key or address opened them for roles nobody gave them to. Both now go: the rights of one install with it, the app's own with its last install. An add-on's record panels are taken back with its pages when its last install goes, and dropping a table, in the schema editor or by an uninstall that deletes an app's tables, takes every role's grant on it, so a table made again under the same name opens for no one unasked.
- @adminium/adapter-mysql@0.4.0-rc.2
  - @adminium/adapter-postgres@0.4.0-rc.2
  - @adminium/adapter-sqlite@0.4.0-rc.2
  - @adminium/add-on-contracts@0.4.0-rc.2
  - @adminium/engine@0.4.0-rc.2
  - @adminium/i18n@0.4.0-rc.2
  - @adminium/legal-kit@0.4.0-rc.2
  - @adminium/llm@0.4.0-rc.2
  - @adminium/manifest@0.4.0-rc.2
  - @adminium/meta@0.4.0-rc.2
  - @adminium/schema-import@0.4.0-rc.2
  - @adminium/site@0.4.0-rc.2
  - @adminium/skin-kit@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- **A guide to Studio › Translations, and add-on panels that show changed words.** The docs gain "Translations on your server", for the people who run a server: where every package's words are, editing them per install or for every install, Fill with AI and its permission, and Export for Adminium with `adminium words accept`; TRANSLATING.md covers the core's words, sign-off and sent-back words. The refusal screen now names the permission as Settings › Roles does ("Edit, import and export translations"), and the saved-file page says `words accept` shows all four versions. Bundles add-ons 1.0.44: the row actions, settings panels and editors of Barcode Labels, Holiday Calendars, Invoices, Personalizer, Shipping, Canva Import and Design Studio now show a word changed in Studio › Translations, and their words in a language the server added; Inventory's words live in a `translations/` folder.
- @adminium/adapter-mysql@0.4.0-rc.1
  - @adminium/adapter-postgres@0.4.0-rc.1
  - @adminium/adapter-sqlite@0.4.0-rc.1
  - @adminium/add-on-contracts@0.4.0-rc.1
  - @adminium/engine@0.4.0-rc.1
  - @adminium/i18n@0.4.0-rc.1
  - @adminium/legal-kit@0.4.0-rc.1
  - @adminium/llm@0.4.0-rc.1
  - @adminium/manifest@0.4.0-rc.1
  - @adminium/meta@0.4.0-rc.1
  - @adminium/schema-import@0.4.0-rc.1
  - @adminium/site@0.4.0-rc.1
  - @adminium/skin-kit@0.4.0-rc.1

## 0.4.0-rc.0

### Minor Changes

- **Studio › Translations, Fill with AI, and Export for Adminium.** Every package's words now live in one place, Studio › Translations: the core, the legal words, apps, add-ons, skins and sites, with how much of each is written per language, what is untranslated, whose English changed under an edit, what a model drafted and what is locked. Open a package and a language to edit its words beside the English, per install or for every install, with search over the English and the translated words, plural forms per language, "Still right" for a kept edit whose English changed, reset, and copy to every install. **Fill with AI** fills a language's missing words as drafts through the server's AI connection: an estimate first (tokens, and an about-price for listed models), a cap, a run you can pause, cancel, approve or undo, checks on every word, and one notice when it ends; customers see a draft only once a person approves it, or once "Show AI drafts to customers" is on for that language. A role may fill with AI without choosing the connection, up to a per-run limit. **Export for Adminium** saves a file of the words you changed in one package and language, with private details flagged and left unticked, for `adminium words accept` to write into a repository. The old Settings › Translations address opens the new place. Bundles add-ons 1.0.43.

### Patch Changes

- @adminium/adapter-mysql@0.4.0-rc.0
  - @adminium/adapter-postgres@0.4.0-rc.0
  - @adminium/adapter-sqlite@0.4.0-rc.0
  - @adminium/add-on-contracts@0.4.0-rc.0
  - @adminium/engine@0.4.0-rc.0
  - @adminium/i18n@0.4.0-rc.0
  - @adminium/legal-kit@0.4.0-rc.0
  - @adminium/llm@0.4.0-rc.0
  - @adminium/manifest@0.4.0-rc.0
  - @adminium/meta@0.4.0-rc.0
  - @adminium/schema-import@0.4.0-rc.0
  - @adminium/site@0.4.0-rc.0
  - @adminium/skin-kit@0.4.0-rc.0

## 0.3.99

### Patch Changes

- **Your words, everywhere, in your languages.** The words people change in Translations now reach every screen a package draws: an app's screens, its e-mails and texts, an add-on's pages, a skin and a site. A server's own languages (Settings › Languages) reach them too: apps, skins and sites name the server's list, and a form, the live chat, a landing page, the calendar connect page and the pay page offer it, with the words you changed for them (approved ones only, never a model's draft nobody approved). A form and a chat may be written in any of the server's languages; the forms contract takes any language tag (`FORM_LANGUAGE_TAG`, `isFormLanguage`). The legal kit's words and a package's `locked` words stay as shipped in their languages; in a language the kit does not ship, a person may write each one once, answering for the wording (`GET`/`PUT /api/v1/i18n/locked`), and apps read them from `_words/legal/<tag>.json`. A `translations.manage` grant decides who may change words; packages may carry a `translations/` folder the server checks and pulls from. Bundles add-ons 1.0.42.
- @adminium/adapter-mysql@0.3.99
  - @adminium/adapter-postgres@0.3.99
  - @adminium/adapter-sqlite@0.3.99
  - @adminium/add-on-contracts@0.3.99
  - @adminium/engine@0.3.99
  - @adminium/i18n@0.3.99
  - @adminium/legal-kit@0.3.99
  - @adminium/llm@0.3.99
  - @adminium/manifest@0.3.99
  - @adminium/meta@0.3.99
  - @adminium/schema-import@0.3.99
  - @adminium/site@0.3.99
  - @adminium/skin-kit@0.3.99

## 0.3.98

### Patch Changes

- **Analytics: boards, visitors and what is counted.** A new Analytics place holds an automatic Overview drawn from your schema and the boards you build: cards from any table, cohorts and funnels, a board history you can restore from, alerts on a figure ("changes by n %") with their own channel, and a board e-mail on the period you pick. Milo can put a figure on a board and explains each change he makes. The Visitors tab shows page views, product views (rows an app marks `counted`), site pages, app screens and marked clicks, with countries from the built-in DB-IP Lite table (no request leaves the server). Server settings › Privacy & public pages › Tracking sets what is counted and asks first where the law says so; visitors get a banner on forms, landing pages, sites and apps' own screens, and can say no at any time. Apps call `pageSeen` from `@adminiumjs/public-client` and draw the banner with `@adminiumjs/skin-kit/visits`; add-ons may read visit counts as funnel steps through `/api/v1/landing/<addOn>/visits` (floor 0.3.98).
- @adminium/adapter-mysql@0.3.98
  - @adminium/adapter-postgres@0.3.98
  - @adminium/adapter-sqlite@0.3.98
  - @adminium/add-on-contracts@0.3.98
  - @adminium/engine@0.3.98
  - @adminium/i18n@0.3.98
  - @adminium/legal-kit@0.3.98
  - @adminium/llm@0.3.98
  - @adminium/manifest@0.3.98
  - @adminium/meta@0.3.98
  - @adminium/schema-import@0.3.98
  - @adminium/site@0.3.98
  - @adminium/skin-kit@0.3.98

## 0.3.97

### Patch Changes

- 23135ed: **The Docker image and the desktop app carry the 1.0.40 add-ons.** The add-ons that come with Adminium, ready to install or update to without reaching the marketplace, move from 1.0.38 to 1.0.40. Among them is the Landing pages version that keeps its pages in the site format (it needs 0.3.96), so a server that can't reach adminium.dev gets the same Landing pages as one that can. The adminium-template skill also says plainly that a release may carry no templates of its own.
- @adminium/adapter-mysql@0.3.97
  - @adminium/adapter-postgres@0.3.97
  - @adminium/adapter-sqlite@0.3.97
  - @adminium/add-on-contracts@0.3.97
  - @adminium/engine@0.3.97
  - @adminium/i18n@0.3.97
  - @adminium/legal-kit@0.3.97
  - @adminium/llm@0.3.97
  - @adminium/manifest@0.3.97
  - @adminium/meta@0.3.97
  - @adminium/schema-import@0.3.97
  - @adminium/site@0.3.97
  - @adminium/skin-kit@0.3.97

## 0.3.96

### Patch Changes

- 2ba2300: **Sites, the canvas and templates are on.** From this release a server has sites, the Designer's canvas and site templates unless it starts with `ADMINIUM_EXPERIMENTAL_SITES=off`, and Landing pages move to the site format. **Back up first:** there is no way back to 0.3.95 after this update. Its Adminium database migrations run forward only, and an add-on only ever moves up.
  
  **What you see after updating:**
  
  - **After the engine update alone,** Landing pages keep working at `/x/pages/`, drawn in the site format, and the Landing pages editor keeps saving. **Each app not yet updated for the site format shows no Landing pages in its shop** until it updates; it keeps its skin, and the skin's own pages still show. Studio names what still reads or writes pages in version 1.
  - **After the Landing pages add-on updates** to its version that keeps its pages in the site format (it needs 0.3.96), its stored pages are rewritten in the site format with their publish and edit dates kept, and a version 1 copy of each is kept in the Adminium database. Its editor is the canvas.
  - **After each app's update,** its shop shows the pages again.
  - Update the engine, then the apps, then the Landing pages add-on, in one sitting, so no shop is without its pages for long.
  - **No going back.** If the switch must be undone, a later release puts the kept version 1 pages back with `adminium pages restore-v1 <install>`. `ADMINIUM_EXPERIMENTAL_SITES=off` gives back 0.3.95's Landing pages only while the add-on has not moved them: once it has, those pages are neither shown nor published while sites are off. The server says so in its log when it starts with sites off.
  
  **New in sites:**
  
  - **A site in more than one language.** A language added to a site gets its own copy of the site's words, and the canvas edits the site in each language it lists, one chip per language.
  - **More for visitors.** A site shows the app's settings it names (opening hours, an address, a phone number), prices as money in the page's language and currency, dates as the page's language writes them, and icons by name. A theme with dark colours follows the visitor's device into dark and back. Site forms take phone numbers, a booking request has labels of its own, and a price list keeps its groups in the order the app lists them.
  - **Forms that can write.** When a site's form has nowhere to write, the Designer adds the app's forms entry for its table, and a Publish refused for that reason offers the same fix on the canvas. The Designer can also give a site's tables sample rows, add settings the business fills in Studio, and label each field of a booking request.
  - **Your own pictures are credited to you.** A picture you uploaded is credited as your own in the site's picture credits.
  - **Start an instance from a template.** `ADMINIUM_DESIGNER_START_TEMPLATE=template-<name>` (or `template-<name>@x.y.z`) makes the Designer offer that catalog template's Remix card once, at the end of the first-run wizard; nothing is written before the owner says yes. A server with sites off says at boot that the template is not offered.
  - **Templates from another catalog.** `ADMINIUM_TEMPLATES_CATALOG_URL` and `ADMINIUM_TEMPLATES_DOWNLOAD_URL` point the templates list and downloads at a staging or local catalog (https, or http to the loopback on a test or development server only).
  - **Templates can come with Adminium.** The Docker image and the desktop app can carry Adminium's launch site templates (0.3.96 carries none yet; they come with a later release). While the templates list on adminium.dev can't be read (network features off, or the site out of reach), the ones carried are listed and remixed in its place, each checked against the fingerprint built into the server, and Studio › Templates says they came with Adminium. With the online list switched off in Studio, none is shown. `ADMINIUM_BUNDLED_TEMPLATES` names the folder they are read from.
  - **`adminium template` and `adminium new --from` are in `adminium --help`.** `adminium template preview` draws the site again, with the dashboard build that draws it, and its forms show under a stand-in privacy notice ("Template preview (not a real business)"). A new **adminium-template** skill and a guide to site templates help agents and people make one.
  - **Pictures you made, and Adminium's name, in a template.** A catalog template's check and pack flag each picture marked `own` until you confirm, in the Designer or with `--confirm-own`, that you took or made it yourself and may share it. Only Adminium publishes as Adminium: `template new --author Adminium` gives Adminium's own publisher, and any other name that reads as Adminium's is refused.
  - **Landing pages in the site format.** A Landing pages add-on may set `addOn.landing.format: 2` in its manifest (it needs Adminium 0.3.96) to keep its pages in the site format. When an install updates to such a version, its stored pages move to the site format, and a version 1 copy of each is kept; `adminium pages restore-v1 <install>` writes them back. Studio names what still reads or writes pages in version 1, and the Designer has a recipe to move a copy of an app to the new format. Add-ons can read the format from `@adminium/add-on-contracts/site`.
  
  **Also in this release:**
  
  - **Skin kit 1.3.** A skin's pages may be written in the site format (`pages.format`), and the kit draws a shop's pages in either format. For an app whose skin contract reads kit 1.3, `adminium skin pack` and a copy of a built-in look write the skin's pages in the site format.
  - **`adminium skin check` reads a skin's CSS in the browsers you have installed.** It used to read it only with `--browsers`; now it uses whichever of Chromium and WebKit Playwright has installed, so what a shopper's browser would leave out is listed by default. `--browsers` still asks for both, and now says which browser build to install when one is missing. The check keeps `rem` and `em` widths and says why a rule was left out.
  - **A page drawn inside a page that already has its main region adds no second one,** so a screen reader finds one main landmark.
  - **The chat's language button is named by the language code it shows,** so a screen reader reads what is on it.
  - **One new table in the Adminium database,** `adminium_landing_v1`, where moved Landing pages keep their version 1 copies.
  - **A Landing page moved to the site format looks as it did.** At `/x/pages/` it keeps version 1's column, typeface, feature icons, quote and questions, and in a shop skin kit 0.3.96 keeps kit 1.2's tinted hero panel and its questions as a list of cards.
  - **The canvas's top bar fits beside the dashboard's menu down to a tablet's width.** Its labels give way to icons, so Publish stays in view, and the dashboard's header names the page being edited, not "Home".
- Updated dependencies [2ba2300]
- Updated dependencies [2ba2300]
  - @adminium/site@0.3.96
  - @adminium/skin-kit@0.3.96
  - @adminium/add-on-contracts@0.3.96
  - @adminium/manifest@0.3.96
  - @adminium/meta@0.3.96
  - @adminium/i18n@0.3.96
  - @adminium/legal-kit@0.3.96
  - @adminium/engine@0.3.96
  - @adminium/llm@0.3.96
  - @adminium/adapter-mysql@0.3.96
  - @adminium/adapter-postgres@0.3.96
  - @adminium/adapter-sqlite@0.3.96
  - @adminium/schema-import@0.3.96

## 0.3.95

### Patch Changes

- 169a527: **Sites and site templates, as an experiment you switch on.** Everything below about sites and templates is off unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=true`. With the switch off, Adminium behaves as 0.3.94 did, apart from the changes listed under "With the switch off" at the end.
  
  - **A site is an app with pages for visitors.** The Designer can start one blank (a contact page with its own inbox) or from a template, and it keeps the site's pages in a new site format (`@adminium/site`): pages, words in each language, a theme, and the rows and forms the site shows.
  - **Edit a site on a canvas.** Desktop, tablet and phone frames side by side; click to select, type on the page to change its words, drag and insert sections, swap pictures, and set style, links, pages and the theme in the side panels. Undo and redo work per writer, so undoing your change never takes back the assistant's. The assistant works in the same canvas and marks what it changed until you have looked at it.
  - **Ask before a site shows more.** When a change would let anyone see a table, more of its columns, or more of its rows, the Designer asks first and says what would become public.
  - **Publish a site.** Publish copies the site you edited into the one visitors see, after a check of its words, links, pictures and forms. Visitors get the published copy at the app's address, with its rows read through a read-only door (its own rate limit, a short cache, never a personal column) and its forms sent through the app's own forms rules. A site form may take one reply address. Studio shows what each site shows and who can reach it. The published copy is kept out of the app's versions, so restoring a version never changes what visitors see. `ADMINIUM_SITES=false` closes every site to visitors.
  - **Templates.** Publish a site as a template from the canvas (check, describe, pack, then download or submit it to the catalog), browse the catalog in Studio › Templates, and remix a template into a new site, in the Designer, in Studio, with `adminium new <folder> --from <key@version>`, or from an `adminium://template/…` link the desktop app now opens. The templates list has its own switch in Studio.
  - **For app authors.** From Adminium 0.3.95 an app's public access key named `site` is reserved for what the app's site shows, and a manifest may carry a `remix` credit naming the template it came from.
  
  **With the switch off:**
  
  - **HTML sites keep working under a clearer name.** What the Designer called a "site template" (a folder with a page at its top) is now an "HTML site": `adminium new --from-html <folder>` takes it, and the old `--site-template` still works. They still sit in the project's `site-templates/` folder; the Designer's route that lists them moved from `/api/v1/designer/site-templates` to `/api/v1/designer/html-sites`.
  - **Template packages are refused where an add-on or app is installed,** and keys starting with `template-` are refused in the add-on and app feeds and at upload, so a template can never be installed by mistake.
  - **The dashboard loads less before its first screen:** the settings words load with the settings screens, and a form's answer check loads at its first Send.
- Updated dependencies [169a527]
  - @adminium/site@0.3.95
  - @adminium/manifest@0.3.95
  - @adminium/add-on-contracts@0.3.95
  - @adminium/meta@0.3.95
  - @adminium/i18n@0.3.95
  - @adminium/legal-kit@0.3.95
  - @adminium/engine@0.3.95
  - @adminium/llm@0.3.95
  - @adminium/adapter-mysql@0.3.95
  - @adminium/adapter-postgres@0.3.95
  - @adminium/adapter-sqlite@0.3.95
  - @adminium/schema-import@0.3.95
  - @adminium/skin-kit@0.3.95

## 0.3.94

### Patch Changes

- b586767: **Copying an app's built-in look, and the drawn review, now work on every released app.**
  
  - **The app's own look copies.** `adminium skin new <app> --from <look>` refused the first look an app lists when the shop left its page unmarked for its own look, which seven apps do. A page with no look named now counts as wearing the app's own look.
  - **A shop that keeps a live connection open loads.** `skin new --from` and `skin preview --review` waited for a page's network to go quiet and timed out on a shop whose live connection never closes, such as the Sales CRM's. They now wait for the page to load, and for a quiet network for a few seconds at most.
  - **A host the app shows only at some widths passes the review.** A menu button an app shows on a phone, and hides on a desktop where its navigation shows, failed `skin preview --review` as "doesn't read where the skin put it". A host that takes no room now counts as off when another host of its group in the contract's `requiredHosts` reads in the same slot.
  - **Optical-size fonts match their names.** A font file that calls itself "DM Sans 9pt" or "Bricolage Grotesque 96pt ExtraBold" now matches the family "DM Sans" or "Bricolage Grotesque".
  - **A copy names where its fonts came from as still to fix.** A copied look's fonts come from a throwaway address. `skin new --from` now says their upstream addresses in `SOURCES.txt` are the author's to fill in.
  - **An app's customer side loads in a preview when it rests on a suggested add-on.** `skin new --from` and `skin preview` installed only the add-ons an app requires, so the Sales CRM's shared-link pages had no public endpoints and its Editorial and Ledger looks never applied. The throwaway preview now also installs the add-ons the app suggests that the marketplace offers, ticked as the install check ticks them.
- Updated dependencies [b586767]
  - @adminium/skin-kit@0.3.94
  - @adminium/adapter-mysql@0.3.94
  - @adminium/adapter-postgres@0.3.94
  - @adminium/adapter-sqlite@0.3.94
  - @adminium/add-on-contracts@0.3.94
  - @adminium/engine@0.3.94
  - @adminium/i18n@0.3.94
  - @adminium/legal-kit@0.3.94
  - @adminium/llm@0.3.94
  - @adminium/manifest@0.3.94
  - @adminium/meta@0.3.94
  - @adminium/schema-import@0.3.94

## 0.3.93

### Patch Changes

- 1ee3d6e: **A font listed in `SOURCES.txt` as a file inside its npm tarball is checked against it.** The kit read the `#` in `<tarball url>#package/files/<file>.woff2` as the start of a comment, and the CLI looked for `package/files/…` among entries that drop npm's `package/` folder, so `adminium skin check --catalog` called every such font "couldn't be fetched". A comment now starts a line or follows a space, and the file is found either way.
- d157de7: **The Designer's skin mode can start a skin as a copy of one of the app's built-in looks.**
  
  - **"A copy of <look> (built in)"** is offered in "Make a skin" for each look the app's skin contract lists, and says first what a copy can't take: the look's drawings stay in the app.
  - **Read in your own preview:** while the skin is still the blank it started as, only your framed preview is served the shop wearing the look (no skin over it, allowed in production because no other visitor or page sees it). The preview reads its colours and faces with the kit's `readBuiltInSkin` and hands them to the Designer.
  - **Checked before it is written:** the server takes only a copy of that look for that contract, no slot drawn, fonts as `use_font` takes them (OFL in the file's name table, an OFL text beside each family, never a face the app owns), every file within the kit's caps. It writes `skin.json`, the faces, `AUTHORS.txt` ("Based on …") and `SOURCES.txt`, audits it, and refuses while a turn runs. The preview then wears the skin again.
  - **What the copy could not take** is named in the skin's panel, and told to the model.
  - **Kit:** `readBuiltInSkin` runs in the page itself too (it is in `@adminium/skin-kit/testing/dom`), and leaves out a file over the kit's caps, saying so.
- 4261400: **The Designer's skin mode, after a run with real models.**
  
  - **The look check stays current during a turn:** the preview reloads after each file-writing step, and `check_skin` waits briefly for the browser's report, so it no longer says "of an earlier version".
  - **Fonts:** `delete_file` can remove font files no face uses; `use_font` removes a replaced family's files, keeps one OFL text per family, and accepts a font whose name table carries its weight ("Archivo SemiBold").
  - **AUTHORS.txt** names the person by display name, never by e-mail address.
  - **With the shop's public API off,** the preview says why it's empty and links to the setting.
  - **No more 409** from the pictures request on a skin session.
  - **Clearer words for the model:** `cls` is one string of class names; the prop path in the prompt is an example.
- 21408d7: **The kit's contract diff sees kit 1.2's fit rules, a label may name the page title, and the served skin carries its name.**
  
  - **`diffContracts` / `assertAdditive`** now compare a title's `heading`, a slot's `together` groups, the app's `derived` shares and `contractRadius`. Adding a heading or a group, or mixing a derived token differently, refuses skins that fitted, so it is breaking, except in the one release that moves a contract onto kit 1.2 (no skin could have been checked against them before). Taking one away is additive; the contract button's corner never changes a skin's fit.
  - **A title's heading** holds only a block's `text`: a section's `label` or a picture's `alt` may name the title too (an accessible name, not a second title on the page).
  - **The served config's skin entry has `name`** (skin.json's own), so an app's Skin pane can say what is worn without fetching skin.json. The kit's `readSkinConfig` keeps it.
- 2d5a0dc: **Four smaller fixes from a day of testing on real Claude models.**
  
  - **The Designer stops reading the same guide pages again and again.** It kept only the last four pages a model had read and cut the older ones down to a line saying they could be read again. Claude Fable 5.2 reads about five pages at a time, so it kept re-reading them: one app took 470 page reads of 38 different pages and ran out of steps twice. Now every page that was read stays in full while the pages fit in 60,000 characters, and when a page is read twice, only the older copy is cut.
  - **Milo needs fewer rounds.** When a model only asked for data and left out the sentence Milo shows, Milo used to send the whole request back for a repair. That cost one extra round per question on some models. Now a reply that only asks for data needs no sentence.
  - **A model set in the server's environment can be tested from Settings → AI.** On a server that gets its model from `ADMINIUM_AI_*` variables (the Docker and hosted setup), the page now names that model and offers "Test connection" and "Test Milo with this model". Before, both were off, and the model list answered "No LLM provider is configured" even though Milo was working.
  - **The offline model list names Claude Fable 5.2** in place of 5.1.
- 29743a6: **Enrich with AI and Milo's automatic chat answers work on Claude's current models.** Every Anthropic call outside the Designer was one request that had to finish within 60 seconds, and it gave the model no room to think. Claude models from generation 5 think before they answer, and their thinking counts against the same token limit. So enrichment of a 14-table database never finished: it timed out after 60 seconds on every current model, and even with no time limit Haiku 5.5 spent 15,093 of its 16,000 tokens thinking. The live-chat answerer's 64 tokens came back empty on Haiku 5.5 and Fable 5.2 for a message that needed a moment's thought, so the visitor was handed to staff instead of getting the stored answer. These calls are now streamed like the Designer's, stopped only when a reply stops arriving, and a generation-5 model gets the same room to think on top of the answer's budget. Milo's page assistant, its chat and landing-page drafts and "Test connection" go through the same call, and Milo's repeated rounds now read their shared start from Anthropic's prompt cache.
- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
- 061257a: **Milo uses Claude's own tool calls.** Milo used to ask every model to write its tool calls as JSON text. Claude models sometimes wrote their own tool syntax instead, and once Claude Sonnet 5.5 repeated it until it had used 8,000 tokens on a single reply. On an Anthropic model, Milo now offers its tools as real tools of the API. A call arrives as a call, and a call written as JSON is still read as before. After a tool result, Claude often answers in plain words; on a page that drafts nothing, those words are now taken as the answer instead of being sent back for a repair. In a live run of nine questions on Claude Sonnet 5.5, this left no unreadable replies (three before) and no stray tool syntax. The slowest answer dropped from 46 s to 28 s, and the output tokens halved. Other providers are asked exactly as before.
- 1831cfe: **The operator can show a held skin inside its own admin page.** A new setting, `ADMINIUM_OPERATOR_ORIGIN`, names the operator's admin page. That one origin may frame a held package's preview on `ADMINIUM_PREVIEW_ORIGIN`, so the person who checks the package sees the shop wearing it before they pass or refuse it. Only that app's customer pages, asked with the preview's cookie, may be framed there; the Designer's preview and every other page keep their framing as before. A preview ticket spent inside a frame now gets a cookie that works there (`SameSite=None; Secure; Partitioned`). Unset, nothing changes.
- 65b3967: **A skin can start as a copy of an app's built-in look.**
  
  - **The skin contract may list the app's built-in looks:** `looks: [{ id, name, author }]`, in the order the app offers them. Listing them needs no new contract version.
  - **`adminium skin new <app> --from <look id>`** starts the released app on a throwaway Adminium wearing that look, opens its home in Chromium, and writes its colours and faces as a skin folder with a local manifest. What the copy can't take (the look's own drawings, above all) is printed. An id that is no look names the looks the app has. `--from` is read in order: a folder that exists, a catalog key, a look.
  - **`adminium skin list --app <key>`** also lists the app's built-in looks and, run inside a project, the skins installed there for the app (own or catalog). `--json` carries both.
- 3078b20: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).
- Updated dependencies [d157de7]
- Updated dependencies [4261400]
- Updated dependencies [21408d7]
- Updated dependencies [2d5a0dc]
- Updated dependencies [29743a6]
- Updated dependencies [7b82525]
- Updated dependencies [4520bd8]
- Updated dependencies [65b3967]
- Updated dependencies [3078b20]
- Updated dependencies [3078b20]
  - @adminium/skin-kit@0.3.93
  - @adminium/llm@0.3.93
  - @adminium/i18n@0.3.93
  - @adminium/meta@0.3.93
  - @adminium/engine@0.3.93
  - @adminium/adapter-mysql@0.3.93
  - @adminium/adapter-postgres@0.3.93
  - @adminium/adapter-sqlite@0.3.93
  - @adminium/schema-import@0.3.93
  - @adminium/add-on-contracts@0.3.93
  - @adminium/legal-kit@0.3.93
  - @adminium/manifest@0.3.93

## 0.3.93-rc.1

### Patch Changes

- 2d5a0dc: **Four smaller fixes from a day of testing on real Claude models.**
  
  - **The Designer stops reading the same guide pages again and again.** It kept only the last four pages a model had read and cut the older ones down to a line saying they could be read again. Claude Fable 5.2 reads about five pages at a time, so it kept re-reading them: one app took 470 page reads of 38 different pages and ran out of steps twice. Now every page that was read stays in full while the pages fit in 60,000 characters, and when a page is read twice, only the older copy is cut.
  - **Milo needs fewer rounds.** When a model only asked for data and left out the sentence Milo shows, Milo used to send the whole request back for a repair. That cost one extra round per question on some models. Now a reply that only asks for data needs no sentence.
  - **A model set in the server's environment can be tested from Settings → AI.** On a server that gets its model from `ADMINIUM_AI_*` variables (the Docker and hosted setup), the page now names that model and offers "Test connection" and "Test Milo with this model". Before, both were off, and the model list answered "No LLM provider is configured" even though Milo was working.
  - **The offline model list names Claude Fable 5.2** in place of 5.1.
- 29743a6: **Enrich with AI and Milo's automatic chat answers work on Claude's current models.** Every Anthropic call outside the Designer was one request that had to finish within 60 seconds, and it gave the model no room to think. Claude models from generation 5 think before they answer, and their thinking counts against the same token limit. So enrichment of a 14-table database never finished: it timed out after 60 seconds on every current model, and even with no time limit Haiku 5.5 spent 15,093 of its 16,000 tokens thinking. The live-chat answerer's 64 tokens came back empty on Haiku 5.5 and Fable 5.2 for a message that needed a moment's thought, so the visitor was handed to staff instead of getting the stored answer. These calls are now streamed like the Designer's, stopped only when a reply stops arriving, and a generation-5 model gets the same room to think on top of the answer's budget. Milo's page assistant, its chat and landing-page drafts and "Test connection" go through the same call, and Milo's repeated rounds now read their shared start from Anthropic's prompt cache.
- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
- 061257a: **Milo uses Claude's own tool calls.** Milo used to ask every model to write its tool calls as JSON text. Claude models sometimes wrote their own tool syntax instead, and once Claude Sonnet 5.5 repeated it until it had used 8,000 tokens on a single reply. On an Anthropic model, Milo now offers its tools as real tools of the API. A call arrives as a call, and a call written as JSON is still read as before. After a tool result, Claude often answers in plain words; on a page that drafts nothing, those words are now taken as the answer instead of being sent back for a repair. In a live run of nine questions on Claude Sonnet 5.5, this left no unreadable replies (three before) and no stray tool syntax. The slowest answer dropped from 46 s to 28 s, and the output tokens halved. Other providers are asked exactly as before.
- 03e6fa4: **The operator can show a held skin inside its own admin page.** A new setting, `ADMINIUM_OPERATOR_ORIGIN`, names the operator's admin page. That one origin may frame a held package's preview on `ADMINIUM_PREVIEW_ORIGIN`, so the person who checks the package sees the shop wearing it before they pass or refuse it. Only that app's customer pages, asked with the preview's cookie, may be framed there; the Designer's preview and every other page keep their framing as before. A preview ticket spent inside a frame now gets a cookie that works there (`SameSite=None; Secure; Partitioned`). Unset, nothing changes.
- 3e30139: **A skin can start as a copy of an app's built-in look.**
  
  - **The skin contract may list the app's built-in looks:** `looks: [{ id, name, author }]`, in the order the app offers them. Listing them needs no new contract version.
  - **`adminium skin new <app> --from <look id>`** starts the released app on a throwaway Adminium wearing that look, opens its home in Chromium, and writes its colours and faces as a skin folder with a local manifest. What the copy can't take (the look's own drawings, above all) is printed. An id that is no look names the looks the app has. `--from` is read in order: a folder that exists, a catalog key, a look.
  - **`adminium skin list --app <key>`** also lists the app's built-in looks and, run inside a project, the skins installed there for the app (own or catalog). `--json` carries both.
- Updated dependencies [2d5a0dc]
- Updated dependencies [29743a6]
- Updated dependencies [7b82525]
- Updated dependencies [3e30139]
  - @adminium/llm@0.3.93-rc.1
  - @adminium/i18n@0.3.93-rc.1
  - @adminium/meta@0.3.93-rc.1
  - @adminium/skin-kit@0.3.93-rc.1
  - @adminium/engine@0.3.93-rc.1
  - @adminium/adapter-mysql@0.3.93-rc.1
  - @adminium/adapter-postgres@0.3.93-rc.1
  - @adminium/adapter-sqlite@0.3.93-rc.1
  - @adminium/schema-import@0.3.93-rc.1
  - @adminium/add-on-contracts@0.3.93-rc.1
  - @adminium/legal-kit@0.3.93-rc.1
  - @adminium/manifest@0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- 8db33fc: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).
- Updated dependencies [4520bd8]
- Updated dependencies [8db33fc]
- Updated dependencies [8db33fc]
  - @adminium/i18n@0.3.93-rc.0
  - @adminium/skin-kit@0.3.93-rc.0
  - @adminium/meta@0.3.93-rc.0
  - @adminium/engine@0.3.93-rc.0
  - @adminium/llm@0.3.93-rc.0
  - @adminium/adapter-mysql@0.3.93-rc.0
  - @adminium/adapter-postgres@0.3.93-rc.0
  - @adminium/adapter-sqlite@0.3.93-rc.0
  - @adminium/schema-import@0.3.93-rc.0
  - @adminium/add-on-contracts@0.3.93-rc.0
  - @adminium/legal-kit@0.3.93-rc.0
  - @adminium/manifest@0.3.93-rc.0

## 0.3.92

### Patch Changes

- 83dc64d: **A customer accepting an order under the legal texts it already holds is now stamped as accepted.** A quote staff made takes the newest texts with no acceptance time; when the customer then accepts it and the texts have not changed, their change names that same version. It used to be dropped as a repeat, so `terms_accepted_at` stayed empty for the most common acceptance. The first such change by the customer now stamps it (not assumed); the version is kept, and a time already stamped never moves.
- 371c659: **An app update no longer stops at its derived-columns step when the database gives it up in a lock race.** The update fills the columns Adminium works out for the rows already there in one transaction, beside the live app's own writes; when Postgres or MySQL gave that transaction up (a deadlock) the update stopped with "Update it again to finish". The fill is rolled back whole and lands the same result however often it runs, so it now runs again, up to three times, and the update finishes on its own.
- Updated dependencies [cc14ddf]
- Updated dependencies [7fe6627]
  - @adminium/legal-kit@0.3.92
  - @adminium/skin-kit@0.3.92
  - @adminium/adapter-mysql@0.3.92
  - @adminium/adapter-postgres@0.3.92
  - @adminium/adapter-sqlite@0.3.92
  - @adminium/add-on-contracts@0.3.92
  - @adminium/engine@0.3.92
  - @adminium/i18n@0.3.92
  - @adminium/llm@0.3.92
  - @adminium/manifest@0.3.92
  - @adminium/meta@0.3.92
  - @adminium/schema-import@0.3.92

## 0.3.91

### Patch Changes

- a0508b7: **A staff screen's row can be offered to one of the app's roles, or to whoever may write one column.** A staff side's `nav.json` row may now name in `requires` one of the roles its manifest declares (`role:@manager`), offered to whoever holds that role on that install and to Super Admin, or a write of one column (`column:@settings.theme:update`, or `:create`), offered to whoever holds the table right with that column among what their role may write: a role whose `limits` name `writable` (`creatable`) without it does not hold it. So an app can keep its Skin row from a box office that holds the same table rights as a manager. A role, table or column the install does not have offers the row to nobody. A server of 0.3.89 or 0.3.90 offers such a row to nobody, so an app naming one asks for 0.3.91.
- a0508b7: **The customer surface's gate, written once, and who a session is signed in as.** `@adminiumjs/public-client/gate` carries what each app wrote in its own `gate.ts`: the served surface (`surfaceOf`), the served config with its closed answer (`readSurfaceConfig`), the gate as a small store every surface refusal moves (`createGate`, the client's new `onSurfaceRefused` option, `listenForSurface` for a page's own fetches), the screen drawn (`drawnView`, `OPEN_PAST_GATE`) and the safe leave to another surface (`leaveForHome`). Apps that keep their own `gate.ts` keep working. `GET /public/session`, a sign-in door, answers the session held (its level, its surface and the address it proved), so a page on a surface for invited customers can say who is signed in; the client asks it with `signedInAs()`.
- a0508b7: **An in-site page is served with its own head, a gated surface names no pages, and a skin refused for an old app says what to do.** For an app whose skin contract names `pages.prefix`, a live Landing page's own address in the shop is served with the page's title, description and a canonical link to its `/x/pages/` address, so a link preview or a crawler reads the page, not the site. A customer surface open only to signed-in or invited customers, or switched off, leaves `pages` out of its config and answers its `_pages/` reads with 404, so a stranger can't read its page list (members don't see Landing pages there either: those reads can't tell a member from a stranger). Attaching a skin to an app whose build takes none now reads "Event Ticketing 0.2.7 takes no skin: update the app first."
- 49f2304: **An app's staff side can list its own Landing pages, drafts included, and open one in the editor.** `GET /api/v1/apps/<key>/landing-pages` (the side module's `staff.landingPages()`) answers, to anybody who may open that copy's staff screens, every page of each Landing pages add-on attached to that copy on its database: its add-on, key, name, address, state (draft, live, off), language and when it was changed and published, never its content. Each page and each add-on carries `href`, the dashboard path of the Landing pages editor on it (`/add-ons/pages/pages/page/<key>`), or null for a reader who could not open it there. A reader held to some pages, or a pages table kept private or read-logged, is told of none. An older server has no such route.
- Updated dependencies [a0508b7]
- Updated dependencies [a0508b7]
- Updated dependencies [a0508b7]
  - @adminium/legal-kit@0.3.91
  - @adminium/manifest@0.3.91
  - @adminium/skin-kit@0.3.91
  - @adminium/adapter-mysql@0.3.91
  - @adminium/adapter-postgres@0.3.91
  - @adminium/adapter-sqlite@0.3.91
  - @adminium/add-on-contracts@0.3.91
  - @adminium/engine@0.3.91
  - @adminium/i18n@0.3.91
  - @adminium/llm@0.3.91
  - @adminium/meta@0.3.91
  - @adminium/schema-import@0.3.91

## 0.3.90

### Patch Changes

- d5d8675: **A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the server's logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.
- Updated dependencies [d5d8675]
  - @adminium/meta@0.3.90
  - @adminium/i18n@0.3.90
  - @adminium/engine@0.3.90
  - @adminium/llm@0.3.90
  - @adminium/adapter-mysql@0.3.90
  - @adminium/adapter-postgres@0.3.90
  - @adminium/adapter-sqlite@0.3.90
  - @adminium/schema-import@0.3.90
  - @adminium/add-on-contracts@0.3.90
  - @adminium/legal-kit@0.3.90
  - @adminium/manifest@0.3.90
  - @adminium/skin-kit@0.3.90

## 0.3.89

### Patch Changes

- acdc867: **A customer's change can be accepted under newer legal texts.** A table that records the legal texts an order or a booking was placed under took a version only when the row was made. Now a customer's own change, through a public door, may name a newer version: a change of dates that makes a new duty to pay is then recorded under the texts the page showed, taken as on a create (the newest, or the one it replaced for two hours) and stamped with the moment again. A version older than the one the row keeps is still refused (`409 LEGAL_VERSION_FIXED`), staff, rules and imports still never change it, and naming the same version again changes nothing.
- fbf75c8: **An app's staff screen can be offered only to the roles that use it.** A row of a staff side's `nav.json` (and its `surface.json`) may name the right it needs, `requires`: one of the app's own table rights (`table:@settings:update`) or `app:@:staff`. The sidebar, the search and the app's own entry then offer the row only to someone who holds that right on that install; a row naming a right no install can grant is offered to nobody. The screen still opens by its address. `adminium app build` refuses a `requires` it cannot read. A server before this ignores the field.
- Updated dependencies [ceeebf5]
  - @adminium/skin-kit@0.3.89
  - @adminium/adapter-mysql@0.3.89
  - @adminium/adapter-postgres@0.3.89
  - @adminium/adapter-sqlite@0.3.89
  - @adminium/add-on-contracts@0.3.89
  - @adminium/engine@0.3.89
  - @adminium/i18n@0.3.89
  - @adminium/llm@0.3.89
  - @adminium/manifest@0.3.89
  - @adminium/meta@0.3.89
  - @adminium/schema-import@0.3.89

## 0.3.88

### Patch Changes

- @adminium/adapter-mysql@0.3.88
  - @adminium/adapter-postgres@0.3.88
  - @adminium/adapter-sqlite@0.3.88
  - @adminium/add-on-contracts@0.3.88
  - @adminium/engine@0.3.88
  - @adminium/i18n@0.3.88
  - @adminium/llm@0.3.88
  - @adminium/manifest@0.3.88
  - @adminium/meta@0.3.88
  - @adminium/schema-import@0.3.88
  - @adminium/skin-kit@0.3.88

## 0.3.87

### Patch Changes

- 65f3972: **An app update can make a column optional again.** When a new version of an app lets a column of its own table be empty that the version before required (often asked for only on a condition, `requiredWhen`), the update now makes the column nullable in your database before it writes the new rules, and the update's review lists it as "may be left empty again". It changes no value and loses nothing; an update never makes a column required. Before, such an update stopped with "is never empty already" (the Online Shop's optional order email, updating from 0.2.27 or earlier), and running it again failed the same way: run it again now and it finishes.
- 665f428: **A table with a before hook judges a change on what the writer saw again.** On a table whose writes run through a before hook (every table that records the legal texts an order was placed under, an outbox, a project hook), the state a screen loaded and the columns a form showed were lost on the way to the database. So an undo of a status move (packed back to paid) was refused as if it named no state, and a stale screen's move or a form that loaded a value someone has changed since was made instead of refused. Both now behave as they do on a table without a hook.
- 3d3a602: **A shop outside the EU is no longer told it lacks EU-only legal texts.** The legal kit's EU switch (`eu_on`) is 1 while the EU parts show and empty while they do not, and Adminium read that empty value as "not said", so it counted the terms and withdrawal information as needed for a business with a country outside the EU. An empty value of a column Adminium works out itself (a formula, like `eu_on`) now reads as "off"; an empty yes/no the owner fills in still reads as "not said". No country set still shows the EU parts. The legal kit adds `euLegalSwitch()` for the manifest's `legal.eu` and `EU_SWITCH_FLOOR` (0.3.87).
- 71f5419: **An app's earlier legal texts are copied after its starting rows.** An update that brings a table of legal-text versions together with its first rows now copies them into Adminium: the copy used to run before the rows were written, found the table empty, and was never tried again. A copy that finds nothing now runs again on the next update, as long as the install has no version of its texts in Adminium yet.
- Updated dependencies [65f3972]
- Updated dependencies [0caebe5]
- Updated dependencies [0caebe5]
  - @adminium/manifest@0.3.87
  - @adminium/i18n@0.3.87
  - @adminium/skin-kit@0.3.87
  - @adminium/engine@0.3.87
  - @adminium/llm@0.3.87
  - @adminium/adapter-mysql@0.3.87
  - @adminium/adapter-postgres@0.3.87
  - @adminium/adapter-sqlite@0.3.87
  - @adminium/schema-import@0.3.87
  - @adminium/add-on-contracts@0.3.87
  - @adminium/meta@0.3.87

## 0.3.86

### Patch Changes

- 1209b32: A staff save sent with a price check (`expect`) that no longer matched, on a
  table priced by an add-on's `adjust` and by someone whose role reaches only some
  rows, never answered on SQLite, and every request after it waited behind it.
  Adminium read the order back to say the new price through the database's outer
  handle while the save's own transaction still held the write lock. It now reads
  it inside that transaction, and answers 409 `PRICE_CHANGED` at once.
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
- Updated dependencies [772990b]
- Updated dependencies [772990b]
- Updated dependencies [1f285b7]
  - @adminium/meta@0.3.86
  - @adminium/manifest@0.3.86
  - @adminium/i18n@0.3.86
  - @adminium/skin-kit@0.3.86
  - @adminium/engine@0.3.86
  - @adminium/llm@0.3.86
  - @adminium/adapter-mysql@0.3.86
  - @adminium/adapter-postgres@0.3.86
  - @adminium/adapter-sqlite@0.3.86
  - @adminium/schema-import@0.3.86
  - @adminium/add-on-contracts@0.3.86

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
- Updated dependencies [772990b]
- Updated dependencies [772990b]
- Updated dependencies [1f285b7]
  - @adminium/meta@0.3.86-rc.0
  - @adminium/manifest@0.3.86-rc.0
  - @adminium/i18n@0.3.86-rc.0
  - @adminium/skin-kit@0.3.86-rc.0
  - @adminium/engine@0.3.86-rc.0
  - @adminium/llm@0.3.86-rc.0
  - @adminium/adapter-mysql@0.3.86-rc.0
  - @adminium/adapter-postgres@0.3.86-rc.0
  - @adminium/adapter-sqlite@0.3.86-rc.0
  - @adminium/schema-import@0.3.86-rc.0
  - @adminium/add-on-contracts@0.3.86-rc.0

## 0.3.85

### Patch Changes

- 893ac86: **A new row that leaves its side of a `linkable.same` pair out is judged as it will be stored.** A link whose named row must hold what the written row holds (`linkable.same`) compared the linked row with the values the write sent, merged with the stored row. A create that left its own column out therefore matched nothing and was refused `not-allowed`, though the database fills that column with its default. The Online Shop's orders pair `offer_id` with `pickup` (default false): an order made by CSV import or through the API without `pickup` named a parcel offer and was refused. A create now takes the column's literal database default for a pair it does not send, the way a `requiredWhen` rule already reads the other column's default. A change still reads the row as stored, and a column with no literal default (a clock, an expression, none) is judged as before. On SQLite, PostgreSQL and MySQL, on every door: a form, the API, an import and a rule's write.
- @adminium/adapter-mysql@0.3.85
  - @adminium/adapter-postgres@0.3.85
  - @adminium/adapter-sqlite@0.3.85
  - @adminium/add-on-contracts@0.3.85
  - @adminium/engine@0.3.85
  - @adminium/i18n@0.3.85
  - @adminium/llm@0.3.85
  - @adminium/manifest@0.3.85
  - @adminium/meta@0.3.85
  - @adminium/schema-import@0.3.85
  - @adminium/skin-kit@0.3.85

## 0.3.84

### Patch Changes

- 1a8a134: **`ws` 8.23** (a root override) for the advisory on unbounded pong frames, which reaches the realtime socket.
- ec63c14: **One app installed for several businesses: each owner reaches their own customers alone.** The same app may be installed once per database, and a server can run one shop per database, each its own business (`shop` and `shop~b`). An app role's `privacy:@:people` reached every install of the app's key, so the owner of one shop could find, download and erase another shop's customers. It now reaches the install whose role gives it: a privacy scope is a set of installs (the role's install), the people tables, copies, outboxes and reviews read are that install's, and a role of an app whose install is gone reaches nothing. A role made on the Team page that carries `privacy.people`, and `privacy.manage`, still reach the whole workspace.
  
  Customers' texts followed the app key as well: a role with `texts:@:read` read every install's conversations. A text, its conversation, its delivery, a record's text consent and the "replies read" switch now name their app by the install's grant key, as shipping's grants do: the bare key for the install that owns the bare addresses, `<key>~<slug>` for a later one. An app role is given `texts:<grant key>:read|reply`. Meta wave `0160_texts_per_install` moves a later install's role grants, deliveries (by the database their report goes back to), conversations (by their record's database, else by the deliveries they carry) and replies switch to its own key; anything it cannot tell apart stays with the bare install. On a server with one install of each app nothing changes. The three columns that hold the key grow from 64 to 120 characters on PostgreSQL and MySQL. A role made on the Team page that was given `texts:<key>:read` by hand now reads the bare install's conversations; a later install's are `texts:<key>~<slug>:read`. Studio's "Replies by app" lists each install, a later one as "Shop · b". The texts console's deliveries list for a desk with `privacy.people` follows the same installs.
  
  The app's refund right (`payments:<key>:refund`) and connected-account rights (`accounts:<key>:…`) keep their key: every refund and every connected-account route asks first for the record's table grant on its own database, which an install's role holds on its own database alone. A test now holds that on SQLite, PostgreSQL and MySQL with two installs of one app.
- Updated dependencies [ec63c14]
  - @adminium/meta@0.3.84
  - @adminium/adapter-mysql@0.3.84
  - @adminium/adapter-postgres@0.3.84
  - @adminium/adapter-sqlite@0.3.84
  - @adminium/add-on-contracts@0.3.84
  - @adminium/engine@0.3.84
  - @adminium/i18n@0.3.84
  - @adminium/llm@0.3.84
  - @adminium/manifest@0.3.84
  - @adminium/schema-import@0.3.84
  - @adminium/skin-kit@0.3.84

## 0.3.83

### Patch Changes

- 9fd829a: **A confirmation mail goes only while the page its button opens can open.** The pages a confirmation mail links to (a public tick held for its click, `/m/s/`; a marketing text yes, `/m/t/`; a form's sign-up, `/m/c/`) open only while the server is reachable from outside: network features on, not the desktop app, and a public address that is `https` and not `localhost`, a loopback, private or `.local` address. The mails were sent on a looser rule (any public address and a mail server), so a server with an `http://` or loopback public address, or network features off, mailed a link that said "This page isn't available", and the yes waited for a click nobody could give. Every confirmation mail now asks the mail door's own rule first. A held tick that cannot be mailed is dropped as before for a server with no mail server: nothing is logged, its column stays off, nothing is mailed later, and the person can tick again once the page opens (the job's outcome is `not-reachable`, with a warning in the server log). A staff request to confirm marketing texts answers `not-reachable` (`POST /sms/marketing/consent/confirm-request`), and the console says why. A form's sign-up was never affected: the form itself is served on the same facts, so it is shut whenever the confirm page would be. The app install check's `NO_EMAIL_CONFIRM` now reads the same rule and says why in a new `reason` (`no-mail-server`, `not-set`, `not-https`, `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`), and Studio words each one.

- 1fd528d: **A closed customer surface can take a cancellation, and a sign-in link opened on the wrong address is no longer spent.** On a customer surface that is switched off (or whose host names a surface that is gone), an app that keeps entries open on every surface (`everySurface`) now gets two more answers there. `GET /public/config` answers with only those entries, the shop's zone and currency, and no sign-in or documents, so the closed page can draw its legal pages. Every config now also marks such an entry `everySurface: true` (the reply used to drop the mark). `GET /public/challenge?purpose=write` answers when one of those entries asks for the human check ("Cancel a contract"), and the proof it hands out is marked, inside its signature, so it is spent only on an entry kept open everywhere; any other purpose is still refused with `SURFACE_CLOSED`. The write check a signed-in or invited-only surface gives a visitor it keeps out is marked the same way. A shop that keeps nothing open everywhere answers neither, as before. `POST /public/claim/link/verify` with a link for another surface of the same install, opened on this surface's address, no longer spends the link or opens a session that would not work there: it answers `409 SURFACE_ELSEWHERE` with `params.home` (the link's surface's address) and `params.surface`, so the page takes the same link to `<home>/c#<token>`. The code from the same e-mail, typed on the wrong surface's address, is handled the same way: the right code is not used up and opens no session, and the same `409 SURFACE_ELSEWHERE` sends the page to `home` to type it there. Both are decided on the link alone, before its person is read, so a decoy's link or code answers exactly as a real one does; a surface with no address to send anyone to opens the link or code where it is used, as before. `@adminium/public-client` now knows `SURFACE_CLOSED`, `SURFACE_SIGN_IN_REQUIRED`, `SURFACE_NOT_MEMBER`, `SURFACE_ELSEWHERE` and `SURFACE_INVITE_REFUSED`, which it used to report as `PUBLIC_UPSTREAM_UNAVAILABLE`, each with its status and `params.surface`. `openLink` now answers `{ surface, home }` on success instead of `true` (still `false` for a used link, so `if (!opened)` keeps working; a check for `=== true` must change), and throws `SURFACE_ELSEWHERE` with `error.elsewhere` holding `{ surface, home }`; `verifyLinkCode` throws the same.

- a83594a: **A person's copy can be reached through its row's parents.** On a table of the app's own, a people copy's `via` may now be a chain of two or three links instead of one: `"via": ["order_id", "customer_id"]` makes an order line the customer's because its order is, and `["return_id", "order_id", "customer_id"]` reaches a return's line through the return and its order. With `"evenIfKept": true` such a copy goes when the person is forgotten even from a table the law keeps, so the words a buyer had printed on an item leave their kept orders while the price, the quantity and the order itself stay. The row is theirs only when its chain leads to one of their rows: a guest's order, a line with no order and another customer's order are never reached, and only the chained copies of the row go, never its other columns. The privacy search, the download, the erasure's preview and the erasure read the chain the same way, so the preview counts exactly the rows the erasure empties; the audit log, a line removed from their order and "delete my details" lose the copy too. The manifest check refuses a chain whose links do not lead from table to table to the person, that passes a table twice or the person's table before its end, and an add-on's copy written as a chain. Needs Adminium 0.3.83 (`people.copyThroughParents`).
- 59601f8: **Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
- fda3413: **Uploads the server's operator checks before they are served.** With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default, so an ordinary server is unchanged), a package uploaded by hand is held until the operator passes its bytes on the operator endpoint (`GET /api/v1/operator/packages`, `POST …/packages/<id>/verdict` naming the package's `sha512`). A held version cannot be installed or updated to, so the version that is live stays live; an installed package with no verdict (restored from an archive, put back after a redeploy, installed before the switch) is not drawn for visitors, and its dashboard code reaches only the installation's admins. Each held package is told to the operator in a signed `package.uploaded` event, and a held skin can be looked at through a one-use preview ticket on `ADMINIUM_PREVIEW_ORIGIN` only. Under trial mode and the hosted profile, uploads without server code are allowed while the switch is on; a package with a part that would run on the server is refused with `SERVER_CODE_NOT_ALLOWED`, and uploads are capped per day (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default, `UPLOAD_LIMIT_REACHED`). An installed add-on whose bytes are the release the catalogue publishes is never held (a catalogue add-on installed before downloads recorded their hash), and a kept copy of passed bytes is passed with them, so a redeploy that puts a package back from its copy serves it at once. Studio says on an installed add-on that it is held, and tells the admin of an upload the operator refused, with the operator's words. The public content the operator reads lists the skin packages attached to customer sides with their files. Verdicts are never archived.
- 1994601: **An own copy of an installed app.** On a self-hosted server or the desktop app, a Super Admin can make an app from the catalogue their own, in two kinds. **The whole app, detached in place**: the same install, key, tables and data, recorded with who made the copy, when and from which version (on the install, in its Activity and in the audit log). From then on no update is offered for it, from the catalogue or a file on the server, a download of it is refused (`FORKED`), the publisher's own file is refused (`PUBLISHER_CHANGED`) while the owner's own file (publisher `local`) installs over it, the app can't be installed on a second database, and an archive and its restore keep it detached. "Make it editable here" works on a detached copy whose file carries `source/`, as on any install, and the folder made from a detached copy names the publisher `local`. **The customer screens only**: the owner's own build, uploaded as an `npm pack` tarball of `customer/` and checked like a package (only files a browser loads, nothing hidden, no `node_modules`, 20 MB packed), is served for that install in place of the app's customer bundle, under the same address, domains and headers; the rest of the app keeps its updates. Both are refused under trial mode and the hosted profile (`OFF_BY_OPERATOR`, `ownBuilds`), for anyone but a Super Admin, and while the app is on more than one database; the owner types the app's name to accept. Studio warns first (a skin is offered before either), shows "Your own copy of {app} {version} · takes no updates", and lists what the publisher released since, with each release's line and its security fixes marked, read from a new optional `changes` list on the catalogue's app items. New routes: `GET`/`POST /api/v1/apps/{key}/fork` and `POST /api/v1/apps/{key}/fork/customer-build`. Meta migration `0159_app_forks` adds `adminium_manifests.fork`.
- 3a89173: **A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the business is in the EU or the EEA: by the shop country set on the pay page, else by the database's time zone, else always. A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and a person's ticks (waiting or confirmed, with the address and browser of the tick and of the click) are listed in their data download, counted in the erasure preview and deleted by the erasure. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0155).
- d4bd5c0: **An app update can retire a column and turn its values into links.** A table of an app may list `retired` columns: ones the app no longer declares and the database still keeps. The update that first retires one makes it optional (Postgres drops NOT NULL, MySQL modifies the column, SQLite rebuilds the table), so new rows are no longer refused for leaving it out. With a `link`, it also writes the declared rows into the linked table while that table is empty, named in the language of the person who runs the update, and links each existing row to the row whose key column holds its old value. A value that names no row is left unlinked; a link already set is never moved; running the update again writes and links nothing twice; a fresh install never runs the step. The manifest check refuses a column the table still declares, a link that is not a nullable link of the table, a key column that may find two rows, rows that do not carry their key, and `retired` on an add-on.
- 852f900: **An app's sample rows for an add-on may name the app's own starting rows.** A row of the file an app ships for an add-on (`sampleData.addOns`) that names one of the app's `seeds` rows by its label (`{"@ref": "<label>"}`) is now filed under that row, as the app's own sample file already could. Before, the row was left out without a word. A starting row the operator deleted since is not there to name: the row that names it is left out, and the rest still go in.
- 2003ed4: **A shop can show your Landing pages inside itself.** An app's customer side can now read the live pages of the Landing pages add-on attached to its own install, as data, beside its skin: `surface-config.json` names the folder (`pages: { base, list }`) while such an add-on is switched on there, the list says each live page's address, title and language, and a page answers exactly the skin kit's page document (`{ v, title, description, language, picture?, blocks }`, which the kit's `PageView` takes as it is read): each picture at its address in the shop's own folder (served as the pages door serves them), each link to another page by that page's address among the install's live pages. A draft, a page switched off, another database's page or an address nobody has answers one same 404, and nothing is shown until the privacy notice is set. Inside the shop a page has no form: a Form block and the buttons to it are left out, and such a page stays at its own address under `/x/pages/`. The skin kit speaks vocabulary 1.1: `PageView` draws a page in the app's tokens, in its own language and direction (text as text, links only through the app's router, pictures only from the addresses the server gives, its look in `@adminiumjs/skin-kit/page.css`), an app's contract can say where it shows pages (`pages: { prefix: "/p/" }`), and a skin written for kit 1.1 can carry pages of its own in the same blocks (`pages` in `skin.json`), never at an address a route, a screen, a legal page or a sign-in goes by. A skin must now also fit the kit its app's contract was built with; skins written for kit 1.0 keep fitting.
- 6f611ad: **An app's update takes off a unique set its new version no longer declares.** When the installed version kept a set of columns unique together (`unique: [["order_id", "variant_id"]]`) and the new version leaves it out, the update now drops that rule from the app's own table, so the table accepts what the new version writes, as a fresh install would. The check step says so before anything runs. Only a set the installed version declared and the table still keeps comes off: never a rule the operator made, a column's own `unique`, a code's, a numbering's or the key, and never on a table the app took over or shares under a shape. On MySQL, a plain index on the set's linked column is made first, because MySQL keeps a foreign key's index and would refuse the drop. On SQLite the table is rebuilt without the rule, every other index kept.
- Updated dependencies [a83594a]
- Updated dependencies [59601f8]
- Updated dependencies [fda3413]
- Updated dependencies [1994601]
- Updated dependencies [3a89173]
- Updated dependencies [d4bd5c0]
- Updated dependencies [2003ed4]
- Updated dependencies [6f611ad]
  - @adminium/manifest@0.3.83
  - @adminium/meta@0.3.83
  - @adminium/i18n@0.3.83
  - @adminium/skin-kit@0.3.83
  - @adminium/engine@0.3.83
  - @adminium/adapter-mysql@0.3.83
  - @adminium/adapter-postgres@0.3.83
  - @adminium/adapter-sqlite@0.3.83
  - @adminium/llm@0.3.83
  - @adminium/schema-import@0.3.83
  - @adminium/add-on-contracts@0.3.83

## 0.3.82

### Patch Changes

- a9a1a05: **A shop can wear its own skin.** A skin package is an add-on with a `skin` block: data, never code. Its `skin.json` holds the shop's colours, faces and a layout for each part of the shop the app opens to skins (header, home sections, product card, footer…), built from a fixed set of blocks, with CSS per part that the shopper's browser keeps inside that part. It carries no script and no input field. An app's customer side says which skin contract it speaks (`frontends[].skin.contract`) and ships that contract's data as `skin-contract.json`. Attached to one install of the app (each database's shop its own), the skin is served to that install's shoppers only while it is switched on, its contract fits the build being served, and its data passes the checks; otherwise the shop shows its own look, and Studio says on the package's row which shop wears it and, for one that doesn't, where and why. Its files are served beside the shop, on the shop's own domain too, typed by extension and never sniffed. A full instance archive now carries add-ons made here (archive format 2) and puts them back checked. The checks, the loader and the renderer are the new MIT package `@adminiumjs/skin-kit`, which skin authors can install to check a skin before they upload it.
- e006d3c: **An add-on you upload is `local`, with a key that starts `local-`.** A file can claim any name, so an upload that said it came from Adminium could take a catalogue add-on's key. From this release an uploaded add-on carries the publisher `local` and a `local-…` key, and runs nothing inside Adminium (no contract it provides, no event's server half). An upload under another publisher's name is taken only when Adminium vouches for those very bytes (the build's own, the catalogue's, or a developer's key on a test or development server), or when it puts back the version already installed after a redeploy lost its files. A catalogue download that claims `local` is refused. An add-on uploaded before this release keeps working, and Studio says on its row how to upload it again. App harnesses that upload an add-on of their own name it in `ADMINIUM_ADD_ON_DEV_TRUST`, as they already do for one that provides a contract.
- Updated dependencies [a9a1a05]
- Updated dependencies [e006d3c]
  - @adminium/manifest@0.3.82
  - @adminium/add-on-contracts@0.3.82
  - @adminium/skin-kit@0.3.82
  - @adminium/i18n@0.3.82
  - @adminium/engine@0.3.82
  - @adminium/llm@0.3.82
  - @adminium/adapter-mysql@0.3.82
  - @adminium/adapter-postgres@0.3.82
  - @adminium/adapter-sqlite@0.3.82
  - @adminium/schema-import@0.3.82
  - @adminium/meta@0.3.82

## 0.3.81

### Patch Changes

- 012fd52: **HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.
- 012fd52: **"Add to your calendar" for leave.** Each person of an app with a leave table can take a private calendar link to their own days away, and only their own: every entry reads "Away" in the holder's language (their account's, else the install's), with no type, reason, state or link back. "Renew" gives a new link and the old one stops at once. The link stops working when the person's access ends, when their account is suspended, erased or rehired, or when they may no longer read the app's leave. Whole days are now written as dates in a calendar file.
- 012fd52: **Leave presets for France, Denmark and Czechia.** France earns its days month by month over June to May years, Denmark over September to August holiday years taken as they are earned, and Czechia pro rata by whole weeks employed on the calendar year. A leave year that doesn't follow the calendar is posted against each lot's own leave year, so a day in the autumn can come from either year, the older first. Each preset states what it does not model, and the setup read shows it, as the England and Wales, Germany and US presets do.
- 012fd52: **A weekly team note for managers.** On Friday morning in the manager's own time zone, each manager is told who of their direct reports is away next week, each line "Away" with no type, and which decisions are waiting for them, with a link to their queue. A manager with nobody away and nothing waiting gets no note. The note is kept as a notice, and goes out by mail when the app declares a `leave-weekly` email kind.
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
  - @adminium/manifest@0.3.81
  - @adminium/meta@0.3.81
  - @adminium/i18n@0.3.81
  - @adminium/engine@0.3.81
  - @adminium/llm@0.3.81
  - @adminium/adapter-mysql@0.3.81
  - @adminium/adapter-postgres@0.3.81
  - @adminium/adapter-sqlite@0.3.81
  - @adminium/schema-import@0.3.81
  - @adminium/add-on-contracts@0.3.81

## 0.3.80

### Patch Changes

- 4ee909a: **A table's create rules now run for every row made in it.** That includes rows made below a record in one save (a form's line items, or rows a template copies), rows added below a record when it is changed, and every row a file of people brings in. Before, only a row made on its own started them. Among the released apps only Sales CRM ships create rules, on tables no screen makes as children; what changes is any rule an owner made on a child table.
- 4ee909a: **Three smaller changes.** Installs that set `retention.documentsDays` will see issued documents older than that period lose their stored file in the nightly sweep; the document's row and number stay, a held person's documents keep their file, and the default keeps everything. A refused undo, of a record or of an assistant run, no longer uses up its token: the owner and permission are checked first. And thirteen chart widgets keep their labels and figures on the card in right-to-left languages.
- dcc5717: An app's one-row settings table keeps one row. A create there is refused while the table holds its row, and a batch of more than one row is refused outright, whichever door it came through: a records page, a file brought in, a rule's step, the Designer, a tree, an API key. The refusal is `409 ONE_ROW_TABLE`: "This table holds the app's settings: it has one row. Edit that row.", in all eight languages. A one-row table is the app's `outbox.settings.table`, an add-on's `settingsTable`, or a table one of the manifest's settings is read from (`oneRowTables` in `@adminium/manifest`). A second shop is a second install on another database, never a second row.
  
  Every reader of such a table now takes the same row: the first by primary key, the row a Settings page edits. Before, most readers took whichever row the database handed back first, a public switch was on only while every row was on, and a moment or a payment's currency read nothing at all once there were two rows. A table that already holds two rows reads its lowest-key row everywhere.
- 4ee909a: **What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.
  
  Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.
  
  New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.
- c5354f8: The Settings template (`page-settings`) can be bound to a table, and then draws that table as one record: its row's form, with Save, and no list, search, New or Delete. It is meant for an app's one-row settings table. The form is the one a records page edits the row with (its sections, controls, files and pictures, and saves of changed fields only). With no row yet the form makes the first one; with more than one it edits the first and says the others are not read. A reader who may not change it sees the values. An app names it in its manifest as `"template": "page-settings"` with `bindings`, and Studio composes it from a table as it composes a records page. With no table, the template is the notification settings, as before.
- 520577f: **The sign-in limit changed on every install.** One network address can now try up to 60 different names or email addresses a minute, where it previously had 5 attempts in all. Each name or address still gets 5 attempts a minute from that network address, and the two-factor step keeps its own 5. This lets a whole staff room on one network sign in at once. If you relied on the old limit to slow down password guessing across many accounts, put a limit of your own in front of Adminium.
- 4ee909a: **On SQLite, date, time and timestamp columns now refuse blank text and text that is no date or time** (a 30 February, 25:00), as Postgres and MySQL always did. On Postgres the refusal now names the column.
- 4ee909a: **Someone with two roles of one app can now write more widely.** Where one of their roles may create or change rows of a table with no row limit there and another of their roles limits that table, they may now put any person or link in the rows the first role writes. Before, the narrower role's reach applied to them. People with one role, reads, which rows can be changed at all, and column limits are unchanged.
- Updated dependencies [305a3e5]
- Updated dependencies [dcc5717]
- Updated dependencies [4ee909a]
- Updated dependencies [c5354f8]
  - @adminium/i18n@0.3.80
  - @adminium/manifest@0.3.80
  - @adminium/meta@0.3.80
  - @adminium/engine@0.3.80
  - @adminium/llm@0.3.80
  - @adminium/adapter-mysql@0.3.80
  - @adminium/adapter-postgres@0.3.80
  - @adminium/adapter-sqlite@0.3.80
  - @adminium/schema-import@0.3.80
  - @adminium/add-on-contracts@0.3.80

## 0.3.79

### Patch Changes

- cb8105a: Designer: the page picture keeps a see-through picture see-through, instead of drawing it on a black box the page does not show; a Figma part being read is named on its step line, not by its node id.
- adb2599: The Designer no longer names the provider of the AI an installation includes. When a model call failed on the connection the operator set, the note read "The model stopped answering (openai-compatible, 429)", and on a server that reaches Ollama or OpenAI directly it named them. It now reads "The included AI stopped answering (429)", and the server leaves the provider's name out of the event it sends, not just out of the sentence. The provider's own words still follow, as before. A person's own connection is named as it was.
- 7a7b492: The Designer can now add the packages an app's screens need (React, Tailwind, the icon set, a font) to a project that has no `package.json`. A trial's or hosted installation's project is made with none, so npm took the nearest folder above with a `node_modules` as the project: in the image that is `/`, and the install failed there with `Tracker "idealTree" already exists`. The first customer or staff side of such an installation was written and never built. The Designer now writes a `package.json` that lists nothing into the project before it installs, and never over one that is there.
- e1160cd: The Designer can show its preview on a server people reach, once the server has a second address for it.
  
  Until now the Preview tab there read "The preview is off on a live server": such a server has one name, and an app's screens, which a model wrote, would have run on the same site as the signed-in person. A new setting, `ADMINIUM_PREVIEW_ORIGIN`, gives the instance a second name on a different site (another registrable domain), the way `adminium design` has `localhost` beside `127.0.0.1`.
  
  - **What the preview's address does.** The instance answers on it. Everything that acts for a person is refused there: the Designer's routes, every way to sign in, setup, the models, users, roles, API keys and settings. The only user ever signed in there is the preview user, who holds the roles of the app being built, through a one-use ticket. A person's own session is not read on the preview's address, and the preview user's is read nowhere else. The instance's own addresses may frame it, and nothing else may.
  - **For operators.** It needs `ADMINIUM_PUBLIC_ORIGIN`, and is refused when it names an address the instance already answers on. It must be on another registrable domain, which Adminium cannot check: see "The Designer's preview address" in the environment variables page.
  - **Unchanged.** Without the setting a live server has no preview, as before. `adminium design` and the desktop app work as they did. An app's screens are still served at their own address.
  
  `GET /api/v1/system/info` now says whether the Designer has a preview here (`designer.preview`).
- 56ece22: The Designer offers a published app before it builds one, and ends a reply with buttons.
  
  - **A ready-made app, offered first.** While a new session's app has no name yet, the Designer is shown the apps this server could install (the cached list of adminium.dev, less what is installed). When one is the kind of thing the person asked for, it asks on a card of the server's own words ("There is a ready-made app for this: Maker Shop"). "Use it" builds nothing and opens Studio → Apps on that app; "Build my own" goes on as before. One offer a session, made before any instruction on how to build is followed. A server that has never read the list (a trial at its first start) asks adminium.dev for it once, when a new session first needs it. In the start prompt's run, where every other card is answered no at once, this card waits up to ten minutes for the person, then takes no and builds.
  - **What next, as buttons.** A reply no longer ends with a list of next steps in words. The Designer's `suggest_next` puts up to four buttons under the newest reply of a turn that applied: a request the person sends with one press; an add-on by the server's own name, which a press asks the Designer for (its card then asks before anything is installed, or the Designer says who can install it); and a table the person fills themselves ("Add your Products"), which opens its page in the dashboard.
- befd12d: The Designer, from a walk on real models:
  
  - The look at the page now tells the model which colours the picture shows. With the Designer in dark mode it saw the page's dark look and "fixed" it, once taking a site's dark mode away.
  - A page out of sight (its tab in the background) sends no picture of itself, and the model is told it could not look. A picture drawn as one flat colour is dropped. Before, the model took an empty picture for a blank page and rewrote a working screen.
  - The check for unstyled classes no longer reads a compared value, a row's key or a method's argument inside `className` as classes.
  - The model can take away picture spots the pages no longer need (`remove_spots`). A spot the person filled, or one a screen still draws, is kept.
  - The note at the end of a turn counts pictures to fill as the Pictures button does.
  - An app's name sent with HTML entities ("Crumb &amp; Crust") is read as written ("Crumb & Crust").
  - Each new reply of a turn starts a new paragraph in the chat.
  - A reply whose tool call the provider lost (it ends to call a tool and brings no call: about 3 in 10 replies to one request on claude-sonnet-5-5) is asked again up to three times. It no longer ends a first turn as "empty", or a later turn as if the work were finished.
- 60a447f: A person can allow the public access of an app the Designer built, on a server with no `adminium.config.ts` to say so.
  
  A trial (and the hosted installation it becomes) runs as an operator project: its config is built from the environment, so nothing could ever say `apps.<key>.publicAccess`, and a server never gives a folder app public access on its own. An app the Designer built with a customer side therefore opened and could read or save nothing ("This app is not open to customers yet"), and the app's page only said "Update the app and allow it", which an app of the folder cannot do.
  
  - **"Public access" on the app's page.** For an app of the project folder on such a server, the page lists what its customer screens would do, in the words the install check uses, with **Allow this public access**. The list is the server's reading of the installed app. Allowing it makes the app's key and endpoints at once, as ticking the box at an install does, and is audited as the person's. It needs the permission to manage API keys; someone without it reads the list and is told so.
  - **Taken back in the same place.** "Take it back" stops the app's key at once and removes its endpoints. Allowing it again makes a new key.
  - **More is asked again.** The yes is for the list that was shown, and is refused if the app changed in between. When the Designer later makes the app ask for more (a new entry, a column more on one that is open), the app is applied without the more, customers go on with what was allowed, and the card lists what waits beside what is open. What the app stops asking for is taken off its key at once, with nobody asked.
  - **Never by the Designer.** Nothing a model writes gives the access. The Designer is told once that it waits for the person, and where.
  - **A project with a config file is as before.** There the committed `adminium.config.ts` decides, the page now says so by name (`apps.<key>.publicAccess`), and `adminium dev` gives the access as the folder declares it.
  - The customer page's own message no longer names a setting that may not be there: it sends whoever runs the app to its page under Studio → Apps, which says how to allow it on that server.
  
  New: `GET` and `POST /api/v1/project/apps/{key}/public-access`, and `publicAccess.decides` (`person`, `config` or `dev`) on an app's settings for an app of the folder.
- b18bbad: An app's check now refuses a `publicAccess` entry that adds or changes rows and leaves a browser nothing to set, where the entry is written. A Designer wrote `{ "table": "order_requests", "methods": ["POST"], "select": ["id"] }` for an order form that sends six columns; the check passed, the app was applied, and the mistake showed only when a person opened the app's page to allow its public access: the endpoint could not be made ("declares "create" but lists no writable columns") and Allow stayed off. The manifest's validator now says "this entry adds rows, so list the columns a browser may set in writable" at `publicAccess.<n>.writable`, so the Designer's `check_app`, `adminium app check`, a build and an install all read it before anything is applied.
  
  The condition is the endpoint's own: a `writable` list left empty, an entry seen with a parent (`visibleWith`) that names none, or no list where what `select` shows is only the key, a column a filter holds, the `claimedBy` column or what Adminium fills. `PATCH` (and `PUT` and `BATCH` in a file made on an Adminium) is held to the same. An entry the endpoint is made for is not refused: `{ "methods": ["POST"], "select": ["id", "message"] }` still lets a browser set `message`. A manifest that validated before and is refused now is one whose endpoint could never have been made.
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
- Updated dependencies [56ece22]
- Updated dependencies [befd12d]
- Updated dependencies [60a447f]
- Updated dependencies [b18bbad]
- Updated dependencies [0f7049b]
  - @adminium/i18n@0.3.79
  - @adminium/manifest@0.3.79
  - @adminium/engine@0.3.79
  - @adminium/llm@0.3.79
  - @adminium/adapter-mysql@0.3.79
  - @adminium/adapter-postgres@0.3.79
  - @adminium/adapter-sqlite@0.3.79
  - @adminium/schema-import@0.3.79
  - @adminium/add-on-contracts@0.3.79
  - @adminium/meta@0.3.79

## 0.3.78

### Patch Changes

- 88002ac: An add-on entry an app's key cannot reach is now left out on its own. Before, it took every other add-on entry off that key with it, so Point of Sale lost the gift-card balance page from Offers 1.0.34.
- @adminium/adapter-mysql@0.3.78
  - @adminium/adapter-postgres@0.3.78
  - @adminium/adapter-sqlite@0.3.78
  - @adminium/add-on-contracts@0.3.78
  - @adminium/engine@0.3.78
  - @adminium/i18n@0.3.78
  - @adminium/llm@0.3.78
  - @adminium/manifest@0.3.78
  - @adminium/meta@0.3.78
  - @adminium/schema-import@0.3.78

## 0.3.77

### Patch Changes

- 8a86f35: Bundle add-ons 1.0.37. Forms opens its forms, invitations and answers to the app roles that grant them again, which 1.0.33 had closed.
- caa559f: A staff change of a text consent box on a row with no person linked, such as a stay booked for a guest with no account, is now recorded, as its first tick was.
- 1a6fe4a: An app update now adds new values to a list that held only one, on Postgres and MySQL. Those databases keep a one-value list as a plain "equals" check, so Adminium read no list there, widened nothing, and refused every new value: a till updated from Point of Sale 0.3.x could not queue a pickup, table reminder or text receipt. Adminium now reads such a check as a list of one value, so the update adds the new values with no question asked, and they are taken.
  
  A till's own screens-only roles (a cashier) can now use texts from the app's screens: whether texts can go, a guest's standing, recording their yes or no, and sending a text. Each still needs the rights their app's role grants on that record (and its `texts:@:reply` to send). Their app's conversations open only to a role given `texts:@:read` or `texts:@:reply`. Everything else of texts stays the dashboard's.
- @adminium/adapter-mysql@0.3.77
  - @adminium/adapter-postgres@0.3.77
  - @adminium/adapter-sqlite@0.3.77
  - @adminium/add-on-contracts@0.3.77
  - @adminium/engine@0.3.77
  - @adminium/i18n@0.3.77
  - @adminium/llm@0.3.77
  - @adminium/manifest@0.3.77
  - @adminium/meta@0.3.77
  - @adminium/schema-import@0.3.77

## 0.3.76

### Patch Changes

- 3298b15: Adminium can send text messages (SMS) through the business's own Twilio or Telnyx account. Adminium holds no account, buys no numbers and takes no money. The owner connects the account on Studio → Texts, where the keys are checked when saved, and sets the sender, the daily limit and the sending hours. The same page shows the reply address to give the provider; replies count as arriving only once the first signed one has.
  
  Apps bring their own text templates (`textTemplates`), and an outbox kind can be sent as a text (`outbox.channels`), to the person's number or to a number on the row itself (`outbox.recipient.textPhone`), with a reason code an app can read (`outbox.columns.textReason`) and the name automatic texts use (`outbox.settings.textName`). An automation can send one with the new "Send text" step.
  
  Every text is checked when it goes:
  - the person's own yes to texts for that app, kept apart from e-mail consent;
  - the do-not-text list;
  - the country;
  - its words and length;
  - the sending hours, in the destination's time zones when the business has none;
  - the daily limit.
  
  No text carries a sign-in link or a code, and none goes to mainland China (+86).
  
  Consent works like this:
  - Each form can carry an unticked text consent box (`publicAccess.textConsent`), Forms-add-on forms included, and a staff tick, or `POST /texts/consent`, records a yes with its wording.
  - A STOP reply, in any of eight languages, stops every text from the business and gets one plain confirmation.
  - A text from a sender name gives the business's phone or e-mail for stopping instead.
  
  Erasing a person also erases their texts. A shared number keeps the other people's consent. A person known only by phone can be found, exported and erased by number.
  
  Customers' replies can be read and answered on Studio → Texts → Conversations by the roles given that right, every read and reply is audited, and each app can switch its replies off (`textReplies`).
  
  Marketing texts (runs to people who said yes to them, double opt-in in Germany) are built but not yet available in this release: every marketing text is refused until their wording has been reviewed.
  
  The public client gains `client.texts.ready()` and `client.texts.standing()`.
- Updated dependencies [3298b15]
  - @adminium/manifest@0.3.76
  - @adminium/meta@0.3.76
  - @adminium/i18n@0.3.76
  - @adminium/engine@0.3.76
  - @adminium/llm@0.3.76
  - @adminium/adapter-mysql@0.3.76
  - @adminium/adapter-postgres@0.3.76
  - @adminium/adapter-sqlite@0.3.76
  - @adminium/schema-import@0.3.76
  - @adminium/add-on-contracts@0.3.76

## 0.3.75

### Patch Changes

- 943c809: Bundle add-ons 1.0.36.
- @adminium/adapter-mysql@0.3.75
  - @adminium/adapter-postgres@0.3.75
  - @adminium/adapter-sqlite@0.3.75
  - @adminium/add-on-contracts@0.3.75
  - @adminium/engine@0.3.75
  - @adminium/i18n@0.3.75
  - @adminium/llm@0.3.75
  - @adminium/manifest@0.3.75
  - @adminium/meta@0.3.75
  - @adminium/schema-import@0.3.75

## 0.3.74

### Patch Changes

- 88683b5: A shop that sends parcels abroad can keep its EORI, IOSS and tax numbers, which go on a declaration only when they are filled in. The Shipping page gains the switch that lets packers holding the customs right ship abroad, and says what goes to the carrier. Nothing changes for a shop that has not listed a country.
- 8dca6ae: Parcels abroad, for a shop whose owner has listed the countries it delivers to: customs values come from the order, the named signer must hold the customs right, and the customs invoice is kept with the label. Every other shop stays inside its own country, exactly as before.
- 5b59073: A customs declaration now stops, with a plain reason, when its values cannot be trusted: an order with a refund, a shop whose currency is empty or has changed, an order placed before that change, or a line with no weight among lines that have one. A cancelled line is left off, a shop-wide tariff code no longer hides a missing code on an order of several products, and an IOSS number is sent only on a parcel into the EU in euros, worth 150 euros or less. "Delete my details" now also deletes that person's stored labels and customs invoices. Changing an order's postage no longer empties its country.
- 33a8f39: Shipping abroad for Maker Shop and Print Shop: listed countries with their prices, a customs form filled from the order, customs invoices and optional export numbers. Nothing changes until a shop lists a country. Also fixes a label bought for a just-cancelled order, a replacement label's number and the look-up after a restore.
- @adminium/adapter-mysql@0.3.74
  - @adminium/adapter-postgres@0.3.74
  - @adminium/adapter-sqlite@0.3.74
  - @adminium/add-on-contracts@0.3.74
  - @adminium/engine@0.3.74
  - @adminium/i18n@0.3.74
  - @adminium/llm@0.3.74
  - @adminium/manifest@0.3.74
  - @adminium/meta@0.3.74
  - @adminium/schema-import@0.3.74

## 0.3.73

### Patch Changes

- 3a9ded6: Bundle add-ons 1.0.35.
- @adminium/adapter-mysql@0.3.73
  - @adminium/adapter-postgres@0.3.73
  - @adminium/adapter-sqlite@0.3.73
  - @adminium/add-on-contracts@0.3.73
  - @adminium/engine@0.3.73
  - @adminium/i18n@0.3.73
  - @adminium/llm@0.3.73
  - @adminium/manifest@0.3.73
  - @adminium/meta@0.3.73
  - @adminium/schema-import@0.3.73

## 0.3.72

### Patch Changes

- 33a687c: Real shipping, inside one country: buy carrier labels through your own Shippo account, with test and live keys, spending limits, a safe unknown-purchase flow, tracking, refunds, return labels on Online Shop, and a question before an order with a paid label moves back or is cancelled. DHL stays a demo carrier.
- Updated dependencies [d4db103]
  - @adminium/add-on-contracts@0.3.72
  - @adminium/manifest@0.3.72
  - @adminium/adapter-mysql@0.3.72
  - @adminium/adapter-postgres@0.3.72
  - @adminium/adapter-sqlite@0.3.72
  - @adminium/engine@0.3.72
  - @adminium/i18n@0.3.72
  - @adminium/llm@0.3.72
  - @adminium/meta@0.3.72
  - @adminium/schema-import@0.3.72

## 0.3.71

### Patch Changes

- 147377f: **Before you upgrade to this release, read these four points.** (1) **Old notifications are deleted for good.** The first cleanup after the upgrade, at 03:00 UTC, deletes notifications read more than `retention.notificationsDays` ago (90 days unless you changed it). Unread ones stay until they are read. To keep older ones, raise that setting first: it has no screen yet, so the statement for your meta store is in [Keep read notifications longer](https://docs.adminium.dev/self-hosting/upgrades/#keep-read-notifications-longer). (2) **API keys made by suspended people stop working.** The upgrade revokes, once, every API key made by someone who is suspended at that moment, and writes each one to the audit log with who made it. A revoked key cannot be restored, even by reactivating the person, so a shared integration running on one needs a new key. A key with no recorded maker keeps working: revoke any you do not recognise on the API keys page. (3) **A key or role holds at most what the person handing it out holds.** A new API key can never hold more than whoever makes it, and only a signed-in Super Admin can make a Super Admin key. Someone who manages roles and is not a Super Admin can give out only what they hold, and cannot edit roles above them. Keys and roles that exist today are not changed, so if a custom role has held "Manage API keys" or "Manage roles", review your keys and who holds which role. (4) **If you run several replicas,** finish replacing all of them before you suspend anyone.
- 94c7cd0: Account changes are held to what the person making them holds, and team and row changes to the rows they already reach. An app update keeps the row limits an owner set on its roles, through every version and while an add-on is away. The workspace always keeps a Super Admin who can act. Giving an invited person another role ends their current invitation, so send them a new link afterwards. The Roles page says plainly that "Install and manage apps and add-ons" equals full access, because apps and add-ons run code on the server.
- c620a1f: Security: an API key holds at most what the person or key creating it holds. A key can be given only a role whose permissions its creator already holds, including that role's limits on columns and rows. Only a signed-in Super Admin can create a Super Admin key. A key that creates a key is held to its own permissions and to those of the person who made it, it cannot outlast the key that made it, and only a key with a person behind it can create keys. A rule that a certain person may not make a change also holds for the keys that person made. Keys that already exist keep their role and otherwise keep working, so if a custom role has held "Manage API keys", review your API keys and revoke any you do not recognise.
- 0c2f868: A booking's mail can carry a real calendar invitation that updates and cancels in place, and each person can have a private calendar feed they can renew. A review mail can carry a link that reviews one visit and nothing else, a service mail sent for a purpose carries a working stop link, and a public box can record a person's "no". A studio's own cancel can refund by itself, whoever pressed it, and a review can be hidden because its author asked.
- f76920f: A booking rule can now keep a buffer after each visit, block the times a person is away (time off, or a calendar table only Adminium writes), share "anyone" evenly and flag who it picked, cap a person's hours by the studio's, and hold only guests to the booking window. A strip of days reads its days once, and names the window's last day. Hours a booking rule reads must be a time of day. A guest may not change who they see inside the cancellation window. A dashboard can ask how booked each person is (`booking-occupancy`).
- ee77eef: A booking rule can name states a row is placed from: a time offered to someone on a waiting list holds nothing, and is judged as a new booking when it is taken.
- 1c983d2: A person can now connect their calendar from a link, on a page that needs no account and says what happened at every step. A calendar add-on's page can list who is connected, check that a business's client ID and secret are accepted, and warn 30 days before the secret ends. On Studio's Add-ons page, a calendar add-on now shows how many people are connected or need to reconnect, with an Open button in place of Disconnect.
- 4ce37bb: Staff on screens-only roles can now use their calendar: busy times, clashes, "Keep it", their calendar choices and their private feed link. The desk can also read how many minutes of the last hour a table's public form was refused because its key's hourly limit was full. The built-in demo calendar exists only when `NODE_ENV` is exactly `test` or `development`, so a server with `NODE_ENV` unset does not have it.
- a678327: When a calendar connection ends, events that could not be removed are tried again for up to six hours while its access still works. If a customer's name may still be in that calendar, whoever manages the connections is told whose calendar to clear.
- c053149: A booking rule can sync each person's calendar (`booking.sync`): bookings go out to their own calendar and their busy times block new ones, by push or a regular read. A new `calendar-provider` contract, a built-in demo calendar and a conformance kit carry it. The desk reads a person's calendar state, busy times and clashes, and can keep a clash. A dashboard card can read a table of an add-on the app names, and count calendar connections (`calendar-connections`).
- be784da: A secret code in a web address stays out of the request log and the audit log however the address is written.
- ad4c4fc: An add-on can now connect a person's own outside account, such as a calendar: through a short link or the desk, with tokens sealed on the server, one refresh at a time, and a clear state when the account needs connecting again.
- be784da: A dated mail goes to the person's address as it stands when the mail is sent.
- 55769e9: The Designer reads each search, sort and filter on a customer screen, a filter through another list (`via`) included, against what that list declares in `access.json`, and when one is missing it names the exact field to add. It also points out `filter`, `search` and `sort`, which the public client ignores without an error. A typed call such as `client.list<Product>(…)` counts as a read, and is checked for a short table name or a claimed endpoint written out.
- e8793d6: A secret code in a web address stays out of the request log and the audit log: a mail service's notice address, the link that lets a found person object and be erased, mail and pay links however they are spelled, one-time database hand-offs and prints, and undo codes. Logs written before this release are not rewritten, so if other people can read your logs and you use the "other" mail service without a password, replace its notice address.
- d91b8c3: "Delete my details" can now also empty the person's own copies on the rows linked to them, such as the name and address on a past booking. An app turns it on with `forget.copies`. Rows are found only by their link to the person, tables the law keeps stay whole, and nothing else about the row changes.
- be784da: "Delete my details" also empties what the audit log and the removed-row history kept of the person's rows, as a staff erasure does.
- bc5b266: An add-on can now show a signed-in customer the rows it holds for them (`heldBy`), let them spend one without its code reaching the browser (`held:<key>`), and run an outside script in a sandboxed page of its own (`addOn.framedPage`).
- f0aa792: Another person's import opens only for someone who holds `imports.manage` and can read its whole table. For anyone else, its details, its place in the imports list, its refused-rows report and its run action answer as if the import were not there.
- 5a57da8: The erase dialog now says notifications are kept until read, then for the set number of days, which is what the retention sweep does.
- 13117ab: An invitation link works only while the account is still invited, a new invitation retires the person's earlier links, a new password-reset link retires earlier reset links, and using any link retires the rest. Password and invitation links stay out of the request log. Another person's export opens only for someone who holds `exports.manage` and can read its whole table. Notifications are deleted once they have been read for longer than `retention.notificationsDays` (90 days by default); unread ones are kept.
- 3a2dcdf: A dated mail that comes due while its setting is switched off is dropped and does not go out when the setting returns. A mail not yet due is kept, so turning a setting off and on again loses no reminder. A mail a person held, approved or queued again still goes out.
- 16bd520: Row limits an owner sets stay in place through app updates, restarts, table renames, config imports and later edits. Taking an owner's limit off returns the role to the limit its app declares, straight away. Limits stored before this release are sorted at start, one install at a time, and an install that cannot be read yet keeps its limits and is tried again at the next start.
- be784da: The hourly limit on public forms counts each visitor on every form.
- 84fcb33: A record tab can now show a date column as there or not, in the add-on's own words, and the server does not send that tab the date. An add-on names such columns in `addOn.recordTabs[].presence`, from Adminium 0.3.71.
- f90538f: Security: somebody who manages roles and is not a signed-in Super Admin can give out only what they hold themselves, and cannot edit roles above them. Creating, copying or editing a role can set only permissions the person fully holds, including limits on columns, values and rows. They cannot rename, change or delete a role that holds more than they do, and cannot give that role to anybody or take it from anybody, themselves included. An API key that manages roles is held to its own permissions and to those of the person who made it. A signed-in Super Admin can do everything. Roles, the people who hold them and API keys that exist today are not changed, so if a custom role has held "Manage roles", review who holds which role. The Roles and Team pages show what you cannot give as unavailable and say why.
- d5cc7d3: Sign-in details are changed only by somebody who already reaches the rows of the person they belong to, as well as holding their permissions. Full access to rows counts as reaching them, and suspending a person is open to anyone who manages users. The People page shows when a new link is not yours to send, and why.
- bb74e7a: With "Link answers to names" off, a survey's invitations hold no time that matches an answer, and the daily forms sweep keeps them that way. Suspending or deleting someone closes their open live connections at once, and a connection that was missed gets no further updates or subscriptions. Suspending or deleting someone also revokes every API key they made, and reactivating them does not bring the keys back, so a shared integration running on one of those keys needs a new key. **This upgrade also revokes, once, every API key made by someone who is suspended now.** A shared integration running on such a key stops working when you upgrade. A revoked key cannot be restored, even by reactivating the person, only replaced with a new key. The audit log lists each key revoked and who made it. A key made by another key is traced back to its person through the audit log. A key with no recorded maker and no such trail (its maker was permanently deleted, or the entry has passed audit retention) cannot be traced to anyone and keeps working, so revoke any key you do not recognise on the API keys page. If you run several replicas, finish replacing all of them before you suspend anyone. Changing your own sign-in address needs a link sent to the new address, opened while signed in, and the old address keeps working until then.
- be784da: Suspending or deleting someone also ends their unused password-reset links and the invitations they sent that nobody has accepted yet. A person still waiting on one of those invitations needs a new one.
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.
- Updated dependencies [0c2f868]
- Updated dependencies [f76920f]
- Updated dependencies [ee77eef]
- Updated dependencies [1c983d2]
- Updated dependencies [c053149]
- Updated dependencies [ad4c4fc]
- Updated dependencies [d91b8c3]
- Updated dependencies [bc5b266]
- Updated dependencies [13117ab]
- Updated dependencies [16bd520]
- Updated dependencies [be784da]
- Updated dependencies [ad4c4fc]
  - @adminium/manifest@0.3.71
  - @adminium/meta@0.3.71
  - @adminium/add-on-contracts@0.3.71
  - @adminium/i18n@0.3.71
  - @adminium/engine@0.3.71
  - @adminium/llm@0.3.71
  - @adminium/adapter-mysql@0.3.71
  - @adminium/adapter-postgres@0.3.71
  - @adminium/adapter-sqlite@0.3.71
  - @adminium/schema-import@0.3.71

## 0.3.70

### Patch Changes

- a978210: The add-ons that come with Adminium are now 1.0.33: Inventory answers stock words for a hold, Offers & gift cards sells e-gift cards online and recalls one with its sale, Invoices & Receipts prints packing slips and a receipt's delivery and payments, Forms & surveys keeps customers' reviews, and DHL and Barcode labels attach to the online shop's 0.2 line.
- 28dc008: A customer's "first order" offers count only the orders they proved they placed: a guest's order typed in their address no longer spends their first-order code.
- 8128bc3: A payment that lands tells what its save set off, as every other door does: what the app handed an add-on's ledger (an e-gift card sold online made active when its order is paid, and its mail to the recipient) and the rows its move moved.
- 30bbdf2: A guest order placed in somebody else's address no longer gives its link holder that person's name, or a review in it: an app's review word may say who proved who they are (`proved`), and a row's own link then reviews only a proved row. A row made under a parent through a person's own link may name a row the key does not read when Adminium itself filled that link by a copy (a returned piece's variant, copied from its order line).
- 348ea4f: An app's mail to an address its settings hold (a new order told to the shop) is written in the workspace's language, never in the language of the customer whose order it is about.
- Updated dependencies [30bbdf2]
- Updated dependencies [e795cc6]
  - @adminium/manifest@0.3.70
  - @adminium/adapter-mysql@0.3.70
  - @adminium/adapter-postgres@0.3.70
  - @adminium/adapter-sqlite@0.3.70
  - @adminium/add-on-contracts@0.3.70
  - @adminium/engine@0.3.70
  - @adminium/i18n@0.3.70
  - @adminium/llm@0.3.70
  - @adminium/meta@0.3.70
  - @adminium/schema-import@0.3.70

## 0.3.69

### Patch Changes

- 4f2317a: A trial can now run an operator's project on the visitor's own database. With `ADMINIUM_OPERATOR_PROJECT=on` the project is built from the environment, and `ADMINIUM_YOUR_DATABASE` names the visitor's Postgres or MySQL database (its address, what it is for, which tables, read-only, a label and notes). It connects after the server is listening, so a database that is down never holds up the start, and it is reached only at the one host `ADMINIUM_DATABASE_USER_HOST` allows, never at an address in `ADMINIUM_DATABASE_DENY_ADDRESSES` or a reserved range.
  
  - `adminium check-source` reads a database address from its input and says whether this server would connect to it, and if not, why.
  - `adminium archive create` and `archive restore` work beside a stopped trial with an operator project. `--without-your-database` leaves the visitor's address out of the archive; the restored database waits as a draft until its address is given again.
  - `ADMINIUM_AI_BUILD_API_KEY` is a second key for the AI server that Designer builds and the schema assistant use, so their spending can be told apart. The Designer's start prompt (`ADMINIUM_DESIGNER_START_PROMPT_B64` or `_FILE`) runs once for the owner, and waits by itself when the AI server is busy.
  - Once the visitor's database is connected and the owner's account exists, the schema assistant runs once with the visitor's notes and applies what it is sure of. It can be undone later. If the AI server is busy it waits and tries again, and it never runs twice, even after a restore.
- @adminium/adapter-mysql@0.3.69
  - @adminium/adapter-postgres@0.3.69
  - @adminium/adapter-sqlite@0.3.69
  - @adminium/add-on-contracts@0.3.69
  - @adminium/engine@0.3.69
  - @adminium/i18n@0.3.69
  - @adminium/llm@0.3.69
  - @adminium/manifest@0.3.69
  - @adminium/meta@0.3.69
  - @adminium/schema-import@0.3.69

## 0.3.68

### Patch Changes

- 9a830ce: Customers can now review what they bought. An app puts a `review` word on the table of the rows reviewed (an order line once its order is shipped, a visit once it is done): the add-on that keeps them, what the row is about and its name, when it may be reviewed, the person the row's claim reaches, how their name is shown, and the column Adminium stamps. A customer who reads the row through their own sign-in or the row's own link asks `GET /public/records/:ref/:id/review` whether it may be reviewed and sends `POST` with whole stars and plain words; Adminium fills everything else, refuses another customer's row, one not yet ready and a second review, and starts the review waiting. An add-on keeps the reviews and their totals (`addOn.reviews`, two tables held to the columns Adminium writes). Staff, the Super Admin included, only move a review's state, give one of four reasons to hide it, and reply, one at a time; nobody creates or deletes one. Adminium keeps the totals of the published reviews in the same transaction as every change, and works them out again when the add-on is installed or updated. A table an add-on shares among its apps may hold an app's role to its own app's rows (`appGrants.appColumn`). A forgotten person's reviews keep their stars and words and lose their name; a person's data lists their reviews, "Download everything" writes them, and the erasure's preview says how many keep their words without the name. Needs 0.3.68.
- 178d2de: The Payment panel now follows what a person may read of a record. Someone whose role reads a record but not its total, or not what is due (a packer who sees an order's items and address and nothing of what it cost), gets no Payment panel on that record and no paid or unpaid badge beside it in an app's list, and may not record a payment by hand on it, since that answer says what is still due. Before, the panel told them the total, what was paid and what was due, whatever their role left out.
- 055ad41: An app's rule may now ask an add-on's stock words about the row a link of its record names, in an "Only continue if" or "If / else" step: `{ "left": { "words": "inventory:stock", "of": "variant_id" }, "op": "is", "right": "in" }`, with `in`, `low` or `out`. `in` holds when the add-on counts the row and at least one whole unit is left. The condition is false, `is not` too, while the add-on is off for the app or cannot answer, when the link is empty, and when the add-on does not count the row: a rule never mails someone because an add-on was off. The words are asked as the staff's and the public pages' are, with nothing written and no step of the add-on run. A trigger's conditions and a schedule's "For each record" cannot ask them. The rule builder shows such a condition as a sentence. Needs 0.3.68.
- cdb8762: A list anyone reads may now let a shopper filter, search, sort, page and count it, declared on the app's own public entry: `filterable` (up to 8 columns, each with the operators it takes: `eq`, `in`, `gte`, `lte`, `gt`, `lt`), `searchable` (up to 4 text columns), `orderable` (up to 5 columns that are never empty), `via` (conditions on another list's rows that point at this one, a product's variants, all held by one of those rows under that list's own filters) and `count` (the first page says how many rows match, to 1,000). An `or`, a pattern of the shopper's own and an `in` of more than 50 values are refused; a search is at least two characters and counted on its own, 30 a minute; an offset goes up to 1,000. Only a list anyone reads may say them, never of a person's table, a code, a secret, personal data, a file or JSON, nor an add-on's app column. Any app may now set its entries' page size and order (`pagination`, at most 100 a page). Needs 0.3.68.
  
  The quick search (`q`) now finds `%` and `_` as typed on every database, the dashboard's search included: on SQLite a search for "100%" found nothing.
- Updated dependencies [9a830ce]
- Updated dependencies [055ad41]
- Updated dependencies [cdb8762]
  - @adminium/manifest@0.3.68
  - @adminium/add-on-contracts@0.3.68
  - @adminium/meta@0.3.68
  - @adminium/adapter-mysql@0.3.68
  - @adminium/adapter-postgres@0.3.68
  - @adminium/adapter-sqlite@0.3.68
  - @adminium/engine@0.3.68
  - @adminium/i18n@0.3.68
  - @adminium/llm@0.3.68
  - @adminium/schema-import@0.3.68

## 0.3.67

### Patch Changes

- 67acc32: `ADMINIUM_ADD_ON_DEV_TRUST` now works only on a server whose `NODE_ENV` is `test` or `development`. With it set and `NODE_ENV` unset or any other value, the server refuses to start and says to set `NODE_ENV=development`: an npm install run as a service and the desktop app set no `NODE_ENV`, and a copy left in an env file could otherwise run add-on code no catalogue vouched for. With `NODE_ENV=production` it stays ignored, and the log now says so at every start. `adminium app try` trusts the packages it tries for its own run, as before. `adminium start` also refuses `ADMINIUM_LEAD_SOURCE_DEMO` outside a test or development server now, as the boot already did elsewhere.
- @adminium/adapter-mysql@0.3.67
  - @adminium/adapter-postgres@0.3.67
  - @adminium/adapter-sqlite@0.3.67
  - @adminium/add-on-contracts@0.3.67
  - @adminium/engine@0.3.67
  - @adminium/i18n@0.3.67
  - @adminium/llm@0.3.67
  - @adminium/manifest@0.3.67
  - @adminium/meta@0.3.67
  - @adminium/schema-import@0.3.67

## 0.3.66

### Patch Changes

- 6b02c12: The add-ons that come with Adminium are now 1.0.31, and Landing pages now comes with Adminium too, beside Forms and Live chat: the Docker image and the desktop app carry it, so it can be installed without reaching the network.
- 380be40: Automation rules gain a step "Fill in the company", offered on a companies table while an add-on that finds companies is installed. It fills in only the empty details of the company the rule runs on, from the free registers you tick, by its company number or else its name and town. It never reads a website, never asks a paid service or a people search, and has its own daily budget of 50 look-ups on each register, so a form posted all night cannot spend your accounts. When it finds nothing, the run log says so.
- 949f8a1: A company's own page can now show an add-on's action beside Edit. On a table an app declares as companies, an add-on that fills in companies' details (and whose code Adminium loaded) adds its button, in its own words, to the record page; it opens a side sheet with the add-on's screen for that company, full width on a phone. Only someone who may change companies sees the button. Each field a source filled now says where it came from under its value ("From Companies House · 28 Jul"), for anyone who can read the record, until somebody changes that field: then its note goes and the others stay. When a fill is refused because somebody changed a field after the details were looked up, the refusal now names who changed it.
- 6bb3c43: A table's CSV download no longer hands a spreadsheet a formula. A text cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return (`=HYPERLINK(...)` typed into a form, or given by a register or a website) is written with a quote in front, as the privacy download already does. Numbers written as text, such as `-12.50`, are left as they are, so a table's figures still import back. A file exported and imported again keeps what it held: the import takes that quote off again, so a phone number such as `+44 20 7946 0958`, or a text such as `-not set-`, comes back as it was.
- ff7ee1a: An add-on's refused or failed outside call is now recorded without the address's query string, in the audit log and in the error the add-on is handed, and a failed call no longer quotes the network error's own words. Some services take their key in the query string, so a key could otherwise have been written to the audit log. A lead source's refusal is also cleared of its key in every form a web address carries it.
- 54e292b: Every add-on contract whose code Adminium imports, and every add-on's event code, now loads only from a package Adminium can vouch for (one this build bundles, one downloaded from the catalogue, a kept copy of one of those, or a developer key outside production), not just payment providers and card readers. An add-on's server code runs inside Adminium and may be handed the owner's keys, so a package uploaded by hand from now on that provides any of them (artwork sources, delivery companies, personalisation, documents, the new company sources, event code) is left out by name and its code is never run. Uploading one says so at once, as the check before installing does, and the Add-ons page says on its row that its code did not load, with the way back: install it from the catalogue.
  
  What already ran keeps running. A package installed before this update that had no trust record (staged by Adminium 0.3.17 or older and never updated since, or uploaded by hand on a server with no catalogue) is recorded as trusted once, at the first start of this release, by the hash of its files as they were unpacked, so its document kinds, artwork sources, personaliser or carrier do not vanish at the update. A package whose files were changed on disk since it was unpacked is not, and nor is anything uploaded after that first start. A manifest that uses the new words for finding companies is refused by this release with the release that runs them.
- 4a7fcf0: An add-on that finds companies may now keep the people it finds at them. Each person is checked first (an address on the do-not-email list, one already in your contacts, a shared inbox such as info@, a missing name or company: not kept), then added to your contacts as the staff member who kept them, and sent a short mail at once saying where their details came from, why they are kept, for how long, their rights, and how to object. Until that mail has gone, no other mail reaches them: not an app's mail, a campaign, a rule's e-mail step or a chat reply. When the people an add-on found on one database cannot be read (the database is offline), that database's own mail waits in its queue for a later try rather than failing, and every other database's mail goes on. Every message about them names the add-on that found them by its own name. People can only be switched on once the purpose is written, the keeping time chosen, e-mail set up, the public address set and the privacy notice set; a save that tries earlier is refused and says what is missing.
- 4a7fcf0: A found person is part of a person's data: the privacy page finds them by their address, the download says which source found them and when, the pages it saw their address on, why they were kept and when they were told, and an erasure removes it all, keeping only the day they were told. "How long we keep things" shows a row for the people an add-on found (3 years by default, from when they were found or the last time they wrote); the nightly sweep erases them after that, and erases anyone who could not be told within a month. A found person may be e-mailed only once their consent is recorded with how they agreed and a note; ticking "may be e-mailed" on them is refused. The privacy notice settings take an optional data privacy contact, and say what the notice must name while an add-on keeps the people it finds.
- 889261b: An add-on that finds companies is now told, through its data kit, which tables of its database hold companies: each table's label, the columns a company's number, website, phone, address, activity, about and owner go in, and the table's page the reader may open. The owner may point any of those details at another column of the table; a country is taken only on a column exactly two letters wide, and the owner only on a column that holds a staff member.
- 380be40: Add-ons that find companies now have a door of their own in Adminium. A person who may open such an add-on's pages can search a register for companies by what they do and where, look up one company's details from the registers they choose and from its own website, add found companies to the app's companies table, fill in ticked details on a company they already keep, and, while the add-on keeps people, find the people who work there and keep the ones they tick. Everything is written as that person, with their own rights. A company already in the table is marked as such even when a colleague keeps it, so nobody adds it twice; a business that asked not to be contacted for sales is never added; a sole trader is added only as a person who is told at once; and a field somebody changed after the details were looked up is never written over. A company's details go only into the columns its app names for them (the `people.lead` manifest word now runs).
- 0e947c6: Finding companies is held tighter: a drawn document, a pay link or a receipt is no longer e-mailed to a found person before they are told; "already here" finds a company however many others share its town; a fill re-checks every field it writes, and a rule's fill never writes over a field someone filled while the register answered (seen columns on a change go up to 16); a look-up is audited; the website reader bounds a site's robots.txt, never falls back to plain http when https fails on its certificate, and never keeps a phone number it cannot tell from a mobile; a lead source's key is taken out of its answers too, a source that ignores Stop keeps its place in line until it ends, and a source that became paid is never uncapped; a write through a public key can never write a table only Adminium writes; and an add-on's event code loads only from a package Adminium vouches for.
- 15cb7c7: For testing an add-on that finds companies end to end: `ADMINIUM_LEAD_SOURCE_DEMO` names add-ons whose sources are answered with made-up companies and people instead of their own code, with the switch, the key, the caps and Stop still asked as always. While it is on, a found demo person's mail is delivered to the test's mail server (their `.example` addresses are otherwise never written to), so a test can follow its Object link. It works only on a server that says it is for tests: the server refuses to start with it unless `NODE_ENV` is `test` or `development`, and on a trial or a hosted server whatever `NODE_ENV` says, and it logs a warning at every start while it is on.
- 889261b: An add-on that finds companies through several services keeps one key per service, saved, replaced, removed and checked one at a time on its Sources screen, with only the last four characters shown and the service's answer read as accepted, refused or can't reach. Each service has its own switch, a daily cap (100 calls for a paid one unless the owner sets another), a share of that cap for any one person, and a budget of 50 calls a day for automation rules (never more than the source's own cap); every call reserves before it runs, so calls at once never pass a cap together. A service that answers "too many" is left alone for the time it names, and only that service. Each call is handed only that service's key and a client that reaches only that service's hosts. The audit log names the service, never the key. The generic Connect form refuses such an add-on, as it refuses a payment service, and the Add-ons page lists the hosts each source may contact.
- d0beba2: The link a found person objects through now acts only for the person it was sent to: it names the moment they were found as well as their address, so a link whose person was removed, or whose contact row was since given to someone else, can no longer erase anyone else. Only the address the mail went to is erased; a contact row that now holds another person's address is left as it is. The nightly keeping sweep erases by the address a person was found with, and only what finding them stored: never a person who has agreed to be written to or has become a customer, and never the rest of what is kept at their address. Their own later word (a form's answer) restarts the keeping time.
- 4a7fcf0: The mail that tells a found person where their details came from carries an Object button. It opens a page (in eight languages) that shows their address and one button; pressing it puts the address on the do-not-email list and erases them, so they are never found or written to again. Records of yours that named them (a deal, a quote) stay, with their details taken out, and the page says so. Opening the page changes nothing, and a link changed by one character says "This link doesn't work".
- 573d222: When turning on People in an add-on that finds companies is refused, the refusal now also lists what is missing as data (`details.problems`), each by a stable code: `purpose-missing` (with the languages it is missing in), `keep-time`, `smtp`, `public-origin`, `mail-door`, `privacy-notice`, `tell-outbox` and `tables`. The add-on can say each one in its reader's language and link to where it is put right; the English message stays as it was.
- ddd91f1: Two places named a screen by the wrong words. Turning on People in an add-on that finds companies, when the privacy notice is missing, now says where to set it as the screen is labelled: Server settings → Privacy & public pages. In French, a rule's run log saying e-mail is not set up now points at "Paramètres → E-mail", as the settings screen is titled.
- 0e947c6: A sole trader added from a register is kept as one person with their company row: when they cannot be kept, the company row added for them is removed again (whoever asked), and so are its details in the audit entry of its making (as are a half-kept contact's), and every erasure of them (the Object link, the deadline to tell them, the keeping time, a privacy erasure) empties that company row too. Their download carries it, and the mail that tells them says a member of staff added their e-mail address. While people are off, filling in a sole trader's details takes only their number and activity, and a rule's step never takes more.
- 18f17ef: An add-on that finds companies can now show the mail a found person is sent, as it would go: `GET /api/v1/leads/:key/tell-preview?locale=` draws it for a made-up person at a made-up company, with your business name, postal address, privacy contact, why you keep people and for how long. It sends nothing, and its Object button opens nothing. Anyone who may open the add-on's pages or keep its settings may see it.
- Updated dependencies [e1eb2f5]
- Updated dependencies [380be40]
- Updated dependencies [889261b]
- Updated dependencies [182057a]
- Updated dependencies [889261b]
- Updated dependencies [765ae5e]
- Updated dependencies [889261b]
- Updated dependencies [f352d7d]
- Updated dependencies [a6d462f]
- Updated dependencies [ddd91f1]
  - @adminium/add-on-contracts@0.3.66
  - @adminium/meta@0.3.66
  - @adminium/i18n@0.3.66
  - @adminium/manifest@0.3.66
  - @adminium/engine@0.3.66
  - @adminium/llm@0.3.66
  - @adminium/adapter-mysql@0.3.66
  - @adminium/adapter-postgres@0.3.66
  - @adminium/adapter-sqlite@0.3.66
  - @adminium/schema-import@0.3.66

## 0.3.65

### Patch Changes

- df0f214: The add-ons that come with Adminium are now 1.0.30, and Live chat now comes with Adminium too, beside Forms: the Docker image and the desktop app carry it, so it can be installed without reaching the network.
- 8cab286: A card reader add-on now loads only from a package Adminium can vouch for (one this build bundles, one downloaded from the catalogue, or a developer key outside production), as a payment provider already did. A card reader package is handed the shop's reader keys and takes payments in person, so a hand-uploaded look-alike is now left out by name and its code is never run. The Square card readers add-on is bundled and catalogue-verified, so nothing changes for it.
- 79a1724: A forms, live chat or landing pages add-on now keeps serving after a restore or a redeploy that empties the data folder. When its package is put back from the copy kept in your file storage, it is trusted as the original was, so its public pages are not left out. A copy of a package that was uploaded by hand is still never trusted, and a copy whose bytes changed is refused.
- 79a1724: A form can now end on a landing page: the new ending `{ kind: 'landing', page, addOn }` (in `FORM_ENDING_KINDS`) sends the person to that page after they send the form, at its address on the host they are on. If the page is not live, they see the usual thanks instead.
- 79a1724: Add-ons can now declare landing pages, with the new manifest word `addOn.landing` (it needs Adminium 0.3.65 or later). The add-on names its pages table and its funnels table, which must hold the columns the contract lists; `@adminium/add-on-contracts/landing` describes the page document, its blocks, its links and the slugs a page may not use (words like `login`, `account`, `admin` or `billing`), and `@adminium/add-on-contracts/landing/render` draws a page.
  
  Adminium seals the publishing of a page, whoever writes the row and through whatever door: a page goes live only if its published copy reads as a whole page (422 `landing-unparsable`), carries no block Milo wrote that nobody has looked at (422 `landing-marked`), and sits at an allowed address no other live page holds (422 `landing-slug`). Milo may write a draft but never publish one (403 `landing-assistant`). When a page was published is always set by Adminium, never taken from the request.
- 79a1724: Live landing pages are now served to strangers at `/x/pages/<slug>`, with their data and pictures under `/x/pages/api/`. The server writes each page's title, description, language and preview picture into the HTML itself, so a link shared in a chat shows the page, and a page may be indexed by search engines only on its main address. A host mapped for pages can show a live page as its home. A page's form blocks draw the real form, and its pictures are served from files the page owns.
  
  Staff get the routes a pages editor needs under `/api/v1/landing/`: a first draft of a page written by Milo from a short description (marked for review, from the person's own allowance), the live forms and live pages a page can link to, the rule a funnel leads to, picture uploads, and where a page answers. A role held to some rows of the pages table cannot use them.
- d86b61a: Milo can draft live chat replies again. Every draft ended in "Milo could not write a draft" with a real AI service, because the request asked for a setting the AI clients refuse; the same was true of Milo's first draft of a landing page. Both now ask the way the clients accept, and when a call to the AI service fails, the server's log says why (the service, the kind of failure and its status, never the conversation or a key).
- 79a1724: The operator endpoint now lists live landing pages. `GET /api/v1/operator/public-content` has a `pages` list (each page's published copy, pictures and links), and the `public-page.changed` event can carry `{ "page": … }`, or `{ "page": { "slug", "removed": true } }` when a page is taken down. A service that reads this feed should expect the new item.
- 89ba5bf: An app's page no longer jumps when its "Sample data is loaded" banner appears. The banner used to be asked for only after the page had drawn, so it arrived after the cards and pushed them down by about 55 px. Whether the sample data is loaded is now asked together with the page itself, so the banner's place is kept above the cards from the first moment, and the banner fills it without moving them. Only people who manage apps are asked, as before.
- 79a1724: The pages strangers see (forms, live chat and landing pages, under `/x/`) are locked down further. Their content policy now lets them call only `/x/` on the same host, never the staff API, and allows no `data:` pictures; they refuse any script that would write markup (Trusted Types), and they open with `Cross-Origin-Opener-Policy: same-origin`. A signed-in member of staff's session is no longer read at these doors, so a page there can never act with it. A form's own page now carries its title and language in the HTML. A preview of a form or a page is refused to a role that may read only some rows of its table.
- 79a1724: Adminium now counts how many times strangers see your landing pages and forms, and this is switched on for every install at "Counts only". It sets no cookie and keeps nothing about the visitor: only a number per page or form per day, with known bots and prefetches left out and a repeat view of the same page from one address within half an hour counted once. Counts are kept 13 months by default, then removed. You can see the setting, and turn it Off, under Privacy → Visitor counting; mention it in your privacy notice if you keep it on.
  
  A form counts when its page is read, when a form block on a landing page comes into view, and when an answer is kept. Staff who may read a form's or a page's table see its counts through `GET /api/v1/views`. The level and the banner's words are read and changed with `GET` and `PUT /api/v1/privacy/counting`, and how long counts and visits are kept with `PUT /api/v1/privacy/keeping`; both appear as two new rows under Privacy → Keeping. The counts are kept in two new meta tables, added by migrations 0096 and 0097.
- 79a1724: Visitor counting has a third level, "Per visitor", which remembers the pages one visitor saw once they say yes. It is never on by default, and it can only be chosen once your privacy notice is set. At this level a banner asks the visitor on a form's own page and on your landing pages, on your own addresses only, never inside a frame on another website. A "Yes" sets one cookie, `__Host-adm_v` (180 days, this host only); a "No" is kept only in the visitor's browser and nothing is stored. "Cookie choice" in the page's footer lets a visitor take a yes back at any time. The banner comes in eight languages, and you can write your own words for it.
  
  When a visitor who said yes sends a form, the pages they saw are joined to the address they gave: they show as "Pages they saw" in that person's data, and go with them when they are erased. Visits are kept 6 months by default. Going down from "Per visitor" to a lower level deletes every visitor and every visit at once.
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
  - @adminium/meta@0.3.65
  - @adminium/add-on-contracts@0.3.65
  - @adminium/manifest@0.3.65
  - @adminium/i18n@0.3.65
  - @adminium/engine@0.3.65
  - @adminium/llm@0.3.65
  - @adminium/adapter-mysql@0.3.65
  - @adminium/adapter-postgres@0.3.65
  - @adminium/adapter-sqlite@0.3.65
  - @adminium/schema-import@0.3.65

## 0.3.64

### Patch Changes

- 1e18914: Two additions to the data kit an add-on's pages use (`host.data`), each absent on an older Adminium, so a page checks for it first. `useLiveTable(table, { enabled? })` follows one of the add-on's own tables: whenever a row of it is written, by anybody and through any door, the page's lists and rows of that table are read again. Forms answers are now published on the live channel too, so a forms add-on's answers list can follow new answers. `openAssistant({ prompt? })` opens the assistant's panel beside the page, with the prompt in its box for the person to send; it returns false, and opens nothing, for someone who may not use the assistant.
- 1e18914: The live chat's visitor side. A website shows the chat with one line, `<script src="<public address>/x/embed.js" data-adminium-chat="<add-on>" async></script>`: the loader draws a button and opens the chat window (`/x/chat/<add-on>`) in a frame, only on the websites listed under "Your websites". The window's calls are under `/x/chat/api/<add-on>/` (its words, a human check, start, messages, details, the poll), held to per-address and per-hour caps, a breaker that pauses new chats past 500 an hour, and a token that lapses after a day without a message. Outside hours a visitor may leave a question with an e-mail address, which becomes a row of the table an app opens to the chat. Automatic answers come from the owner's own answers only, within a daily token limit.
- 1e18914: Add-ons can now carry a website live chat. An add-on declares `addOn.chat`, naming its four tables (conversations, messages, answers and the automatic answerer's choices), each with the columns the engine reads and writes, and keeps its hours, words and answerer in its one settings table (`addOn.settingsTable`). An app opens a table to a question a visitor leaves outside hours with a `publicAccess` entry under the reserved key `chat`, which the public API never serves; a table may carry both a `forms` and a `chat` entry. Both words need `compatibility.minAdminiumVersion` 0.3.64. The key name `chat` is reserved only for a manifest whose floor is 0.3.64 or later: an app written for an older Adminium that named one of its own keys `chat` validates, installs and serves its entries as before. The built-in mail `chat-reply` (a staff reply mailed to a visitor who left the page) joins the system emails an instance file may edit.
- 1e18914: Three new notification kinds for the live chat: `chat.waiting` (a visitor is waiting for a person), `chat.paused` (new chats were paused for an hour after too many started) and `chat.budget` (the day's automatic answers are used up). `chat.waiting` goes to the bell only until each person turns its e-mail on, so one waiting chat never mails every reader. Two meta migrations come with the chat: `0094` keeps the automatic answerer's daily tally, and `0095` keeps its per-address marks (hashed, kept three hours).
- 1e18914: The live chat's staff routes, under `/api/v1/chat/<add-on>/`, each for a signed-in person with rights on the chat's own tables: a conversation's presence, take, reply (mailed to a visitor who left the page and gave an address, at most three a day), close, reopen, "Make an enquiry" (a row the person creates in the table an app opens to the chat) and "Draft with Milo"; the breaker's pause and resume; the answerer's day and "Try a question"; and `GET /api/v1/chat/<add-on>/status`, everything the chat's settings page shows (whether visitors can reach it, the privacy notice, the public address, the listed websites, whether mail goes, the roles it may tell, its languages, the business's name and the time zone), for anyone who may read the chat's settings, without Forms or privacy rights. Only Adminium writes a chat's conversations, messages and choices: no role, grant or data route creates, changes or deletes them. The columns the chat's contract names (`daily_tokens`, `tokens_in`, `tokens_out`) are never taken for secrets by their names.
- 0385681: A table keyed by text Adminium makes now gets a key on every create that sends none: an app's or an add-on's primary key declared `id` (on every engine), and a `uuid` key on SQLite and MySQL as before. A person's create, a mail in the outbox and every other row Adminium writes itself get a new uuid, the same kind a forms answer and sample data get. Before, an `id` key was left empty: the row was refused on Postgres and MySQL and written with no key on SQLite. Installing or updating an app or an add-on writes the fill (a `column.default` rule), an update gives it to an install made before this release, and an uninstall takes it back. A key the owner fills with a rule of their own, or one the database fills, is left as it is. Saving such an app as an app file keeps its `id` key an `id` key, filled again where it is installed.
- 83b714f: A host mapped to the add-on pages no longer takes one of a door's own calls as its home page. Under each `/x/` door (forms, chat) only a page one name below the door is a home (`/x/forms/newsletter`, `/x/chat/<add-on>`); the door itself, its `api`, and anything deeper are refused with `invalid_home`.
- ad04c36: The host of this server's public address (`system.publicOrigin`, "Address in email links") can no longer be mapped to an app's staff or customer side either, on the Surfaces screen or on an app's own settings. The entry is refused with the code `public_origin_host` and the same words as for the add-on pages: an app's side there answers the dashboard's pages, and the record links in Adminium's mail, with the app, and a customer side refuses the sign-in and reset pages. Another host is kept as before.
- 020b9ee: The host of this server's public address (`system.publicOrigin`, "Address in email links") can no longer be mapped to the add-on pages. Saving the domain map with it refuses that entry with the code `public_origin_host`, as the host you reach Studio on already was: mapping it took the dashboard away there, and with it the links in Adminium's mail, the pay page and staff's own screens. Another host is kept as before.
- 1e18914: A host already mapped to an app's side or the add-on pages is never the address in email links now. The address is no longer learnt from a settings admin's request on such a host, and "Address in email links" refuses a new address there, naming the mapping that holds it. A mapping of the public address's host saved before this release is kept: saving the domain map (or an app's own domains) refuses only a new mapping of that host, or one pointed elsewhere, and the refusal now says the way out ("Map another host, or change Address in email links first").
- 1352513: "Can visitors reach your public pages?" now says when it cannot tell whether visitors come through a proxy. `GET /api/v1/privacy/reach` and `GET /api/v1/forms/status` add `proxyUnchecked`: true while no proxy is trusted and the request came with no forwarding header. Staff who open the dashboard directly saw "Reachable" while visitors coming through a proxy the server does not trust were told "not available". The Privacy page now shows a line under "Reachable" in that case, and the reverse-proxy guide says what to set.
- 34977b2: Sample data now gives a row a key in a table keyed by text Adminium makes (an add-on's `id` or `uuid` key) when the sample names none. Before, such a row was refused on Postgres and MySQL and written with no key on SQLite.
- Updated dependencies [1e18914]
- Updated dependencies [1e18914]
- Updated dependencies [1e18914]
  - @adminium/add-on-contracts@0.3.64
  - @adminium/manifest@0.3.64
  - @adminium/meta@0.3.64
  - @adminium/adapter-mysql@0.3.64
  - @adminium/adapter-postgres@0.3.64
  - @adminium/adapter-sqlite@0.3.64
  - @adminium/engine@0.3.64
  - @adminium/i18n@0.3.64
  - @adminium/llm@0.3.64
  - @adminium/schema-import@0.3.64

## 0.3.63

### Patch Changes

- 3d05155: A rehearsal's e-mail may now carry the rehearsed row's own link to the person rehearsing. Before, every app e-mail carrying an order's link (`{{order.link_token}}`) failed during a rehearsal with "is a code, and goes only to the address on file of the person it belongs to". A code goes to them only when the message is a rehearsal's, is addressed to them alone, is marked `[TEST]`, and the row was made in their own rehearsal and is still a sample row. A real customer's row is never one: a message addressed by hand to the person rehearsing about a real order, a row whose rehearsal note outlived it, or a row another person rehearsed never has its code mailed to them.
- 28618da: A rehearsal's e-mail fills `{{pay_url}}` with a test pay link for a row of that rehearsal, on the server's own address: the row's open test link from the checkout while it works, else a new one that lasts an hour, as a rehearsal's start makes. A rehearsal's e-mail never carries a live link, and a real customer's e-mail never a test one: with only a test-mode service it still has no pay button.
- 47e8795: While someone rehearses, a mail about a real row is an ordinary mail again. Before, a row a payments manager made while rehearsing diverted the mail it caused to them, marked `[TEST]`, even when the mail was about a real order (a note or a proof made on it), and a message they queued by hand about a real order went to them too: the real customer never got it. Now a mail goes to the person rehearsing only when the row it is about was made in their rehearsal and is still a sample row; every other mail goes to its real recipient, unmarked, with the payments gate read as payments really are, and is logged like any other.
- a9b51b2: A screens-only role (a till's cashier) may close a record's pay link (`POST /api/v1/payments/links/:id/revoke`), such as a QR code shown at the counter that should not be paid any more. The route asks what making one asks: the person's own right to change that record, within their row limits.
- @adminium/adapter-mysql@0.3.63
  - @adminium/adapter-postgres@0.3.63
  - @adminium/adapter-sqlite@0.3.63
  - @adminium/add-on-contracts@0.3.63
  - @adminium/engine@0.3.63
  - @adminium/i18n@0.3.63
  - @adminium/llm@0.3.63
  - @adminium/manifest@0.3.63
  - @adminium/meta@0.3.63
  - @adminium/schema-import@0.3.63

## 0.3.62

### Patch Changes

- 6faba3d: Adminium's marks on an app's own refund row (asked, on its way, done, not sent) are announced as a change of the row, as the paid move is: the audit row, the app's rules and its mail follow them, so a "Refund sent" mail on the mark turning `done` goes out once, however often the mark is written again. A refund row Adminium writes for an automatic refund is announced as it is made. Adminium's own writes of a refund row no longer queue it to be asked a second time.
- c2c3f57: The add-ons that come with Adminium are now 1.0.29. Invoices now prints, under a printed invoice's pay link, the day that link stops working ("Works until Friday, Nov 20, 2026"), in the invoice's own language.
- 595dc1f: A move may be refused while a payment for its row is on its way: `requires.noPaymentInFlight: true` (Adminium 0.3.62 and later), on a payable table. "On its way" is the test a timed move's `waitsForPayment` waits on (processing, succeeded or being written down, younger than seven hours), now shared. Every writer is held to it — the public API, staff, the app's code, rules — except the payment's own move to paid. Refused as `409 PAYMENT_IN_FLIGHT`; through the public API `400 PUBLIC_WRITE_REFUSED` with `reason: "payment-in-flight"`.
- 595dc1f: An outbox producer may be queued only while the app takes payments online for the row its message is about, or only while it does not: `producers[].payments: "on" | "off"` (Adminium 0.3.62 and later), judged when the message is queued, beside `gate`. Two producers of one event, one of each, send one mail whichever way the shop is set, each with its own template, subject and preheader; a mail that only makes sense with payments on is not sent while they are off. A row someone is rehearsing counts as on.
- 595dc1f: A payable's paid move may write further columns of the record with fixed values, in the same write: `status.set: { "<column>": <value> }` (Adminium 0.3.62 and later), such as a ticket order's `paid_method: "online"`. Only a payment made on the pay page writes them — one recorded by hand, or taken on a card reader, writes none — and they are the move's own under the record's lock. At most four plain columns of the payable's own table: never the state column, the amount, the balance, the currency, a money column, a key or a link.
- fde4683: A payment service is named by its own mark everywhere Adminium writes it — a record's "recorded by", the payments table's service column, a receipt and a notice — from one list (Stripe, PayPal, Square), never built by changing a key's letter case. The Payment panel names a Square card reader's payments "Square".
- ba74ef3: The manifest reference now says exactly what the payments table's guard holds: a row taken online is the payment's whole (nobody changes its service, approval code or last four), the reference and `refundedElsewhere` are Adminium's on any row, and a payment recorded by hand keeps its approval code and last four as its person wrote them. A test proves the online row's card details are refused to everyone and the hand payment's are its person's.
- 175345e: The private-citations gate now also reads a bare id in brackets — a decision, question, ruling, fact, task or milestone tag at the end of a comment — as a citation a reader cannot open, with a self-test of the forms it must and must not read (a call such as `split(M1)`, a hex byte, an MP3's ID3 tag). Every such tag in the tree was dropped; the comments say what the code does. Those inside a meta migration's frozen `up` body stay, recorded in the baseline.
- 595dc1f: A public entry may be open only while the app takes payments online for its table, or only while it does not: `publicAccess[].requirePayments: "on" | "off"` (Adminium 0.3.62 and later), judged as `GET /public/payments/available` answers it, beside `requireSetting`. A hotel that asks guests to pay as they book opens its paying entry with `"on"` and its unpaid one for "required" with `"off"`, so no caller books unpaid while paying is required and possible, and none is held to pay while it is not. Refused as a switched-off setting is (`403 PUBLIC_SWITCHED_OFF`). Only on a create of one of the app's payable tables; a left-out part that takes the payable away opens the `"off"` entries and drops the `"on"` ones. Save as app now also keeps a `requireSetting`'s `in`.
- 6faba3d: A refund in the Payment panel and in its list read (`/payments/panel`, `/payments/panel/rows`) says who asked for it and why — `by` (the person's name), `reason` and `note` — to someone who may see payments or refund that payment, and to nobody else. A refund made by itself, in the service's dashboard, by a lost dispute or from an app's own refund row names no one. The panel shows "By {person} · {reason}" under the refund (8 languages).
- 94e7d34: A screens-only role (a till's cashier) may take a payment at its app's counter: the card readers, a charge on one (start, follow, cancel), a record's pay link (made, and the current one), the record's payments panel, and a refund. Each route still asks the person's own rights on the record, and a refund the refund right besides; pairing readers, the pay address and the rest of Payments stay the dashboard's.
- dc81ea3: A reader charge as the till reads it now says the card's brand once it is paid (`brand`), and tells `processing` apart from `on_reader`. `POST /payments/links/current` answers a record's open test link whether or not a pay address is chosen (a test link opens on the host the person is on), and a live one on the server's own address when none is chosen, instead of nothing — so asking again no longer makes a new link each time.
- d040bfd: An app's key declared as a uuid is filled with a new uuid on every create that sends none, on SQLite and MySQL as on Postgres: the install records a fill rule for it, since SQLite keeps the key as text and MySQL as char(36), where nothing filled it. Before, a payment Adminium wrote into such a table (and a refund row, a mail in its outbox) was refused on MySQL and written with no key on SQLite. An app installed earlier gains the rule with its next update. Save as app reads the rule back as a uuid key.
- Updated dependencies [595dc1f]
- Updated dependencies [595dc1f]
- Updated dependencies [487e61d]
- Updated dependencies [595dc1f]
- Updated dependencies [595dc1f]
- Updated dependencies [6faba3d]
  - @adminium/manifest@0.3.62
  - @adminium/meta@0.3.62
  - @adminium/i18n@0.3.62
  - @adminium/engine@0.3.62
  - @adminium/llm@0.3.62
  - @adminium/adapter-mysql@0.3.62
  - @adminium/adapter-postgres@0.3.62
  - @adminium/adapter-sqlite@0.3.62
  - @adminium/schema-import@0.3.62
  - @adminium/add-on-contracts@0.3.62

## 0.3.61

### Patch Changes

- f6a2627: The add-ons that come with Adminium are now 1.0.28, with a new one, Card readers: it connects to Square, so a till puts the amount on a Square Terminal at the counter. Card payments now also runs Stripe smart readers at the counter with the same key; its key needs three more permissions only once a reader is paired (Payment Intents: write, Terminal Readers: write, Terminal Locations: read).
- 6e9418f: An app whose only public door is a shared link's own key (a quote opened by its code) now has its public access follow an update as an app with a guest key does: an endpoint the update widens is saved when the update is allowed to widen it (`publicWider: true`), without also sending `publicAccess: true`. Before, the update went through but left the endpoint as it was, and the next update asked again. The same holds when an app is applied again from its folder.
- 4623e94: The record page's Payment panel now shows the day and the service of each online payment of an app's payable whose payments table keeps the moment it was paid (`paidAt`) and the service (`provider`), and the card's last four and the currency where the table keeps them. It showed no day and no service before.
- 61f165b: An app whose payable sits in a part it installs without (a part built on an add-on the app only suggests) now installs: the payable goes with the part, whole, when any table it names is not made or a link column it names went with the part, and with it a public entry's pay link on that table and, when no payable is left, the app's refund right. Before, the manifest check refused such an app ("is not a table of this app"). When the add-on is connected later, the payable comes with the part, switched off.
- 6562ec0: A printed document can now say until when its pay link works. A `date` slot whose default is `pay-link` takes the day that same link stops opening, on the venue's clock (`YYYY-MM-DD`), beside the link and the code to scan; it is the link's own expiry, so a document drawn again a week later prints the same day. An earlier Adminium puts the link's text in such a slot, so a provider prints the day only when the value is a `YYYY-MM-DD` day.
- 328e468: An app's customer screen can now ask how a record's online payment stands when the customer comes back from the pay page: `GET /api/v1/public/payments/state?ref=…&id=…` (`client.payments.state(ref, id)`) answers `none`, `open`, `confirming`, `paid`, `failed` or `expired` (and `test` for a rehearsal's test payment). It answers only for a record the visitor can already read through that entry, as a start does, and says nothing else of the payment: no amount, no service, no id. It is never kept by a browser or a cache.
- Updated dependencies [61f165b]
- Updated dependencies [6562ec0]
  - @adminium/manifest@0.3.61
  - @adminium/add-on-contracts@0.3.61
  - @adminium/adapter-mysql@0.3.61
  - @adminium/adapter-postgres@0.3.61
  - @adminium/adapter-sqlite@0.3.61
  - @adminium/engine@0.3.61
  - @adminium/i18n@0.3.61
  - @adminium/llm@0.3.61
  - @adminium/meta@0.3.61
  - @adminium/schema-import@0.3.61

## 0.3.60

### Patch Changes

- 8a64589: An app from the catalog may now say which of its tables a customer pays, in `payments.payables` (the ways to pay and the pay page stay the shop's, from a file made here only). Installing or updating such an app asks for no payments right: its payables arrive switched off, for someone who manages payments to switch on. Each is checked at install against the tables the app made, as the payments screen checks a person's mapping, and only on tables the app made itself, never one shared with another app or made by hand. An update that changes how an app's money lands switches it off again and tells the payment managers. A payable may also say when a row may be paid (`payableWhen`), which states the paid and refunded moves start from (`status.from`, `status.refundedFrom`; each must be a move the table's states list), where the customer comes back (`returnTo`, a path with no query), who sends the receipt (`receipt`), whether the pay page offers only online ways (`onlyOnline`) or only ways that settle at once (`instantOnly`), a currency from the settings row, and the payments table's columns for the service, a terminal's approval code, the last four, the currency and the moment paid. An invoice built on the Invoices shape is declared with `{ "table", "shape": true }`. These words need Adminium 0.3.60.
- 8a64589: A payment taken online for an app's record is now written down as the app says. A record is payable online only while it meets the app's `payableWhen`; a payment that arrives outside it is never written into the app and waits for a person, while staff may still record a payment by hand. The paid status moves only from the states the app names (`status.from`, and `status.refundedFrom` for a full refund), by the app's own move, so a move only some roles may make is made. That write is now announced like any other, so the app's own "paid" mail, its live screens and its rules hear of it. A lock another write holds is tried again rather than given up, and a record whose table will not let it move to paid is written down and shown in Payments → Activity as "Paid and recorded, but … did not move to its paid state", never only logged. The payment row also gets the service it was taken by, the moment paid, a terminal's approval code and last four, and the currency, in the columns the app names. An app's invoices built on the Invoices shape take online payments only once someone who manages payments switches the app on.
- 8a64589: An app's staff screens can now show its payments. The staff side's config says `payments: { on, online, test, refund }` for the app and the person. `POST /api/v1/payments/panel/rows` answers many records' payment state at once (unpaid, part, paid, waiting, what may be refunded, a refund owed, a dispute), each read through the person's own grants. The kit gains two parts: `refund` (the two-step refund with the engine's own words and toast) and `pay-link` (Copy pay link, which reuses the record's current link). A person rehearsing an app's checkout gets its e-mails themselves, marked `[TEST]`, never at the address the order carries; Studio → Payments → Apps has "Try {app} as a customer" and a band while the rehearsal runs, with "Stop rehearsing".
- 8a64589: An app's role may now carry `payments:@:refund`: the right to give back the money paid online for that app's own records (`payments:<app>:refund`), never the install's refund right, which also reaches the Invoices page. The install check lists each such role, ticked, and the installer may untick one (`refundsUnticked`); an untick is remembered, so an update never gives it back unasked, and an update that newly gives it asks first (`roleGrants`). The refund route, the record panel and the refund-row guard accept it for the app's payments. Needs Adminium 0.3.60.
- 8a64589: An app's payable may now say how it keeps refunds (`refunds`). The column model (the default) writes the refunded total onto the payment row, as before. The rows model (`{ "model": "rows", "table", "payment", "amount", "when", "providerRef", "state", "openIn", "auto" }`) is for an app that keeps a refund as a row of its own refund table: its staff write the row as they always did, a row that sends money back (`when`) may be made only by someone who may refund (`PAYMENT_REFUND_NOT_ALLOWED` otherwise, before the write commits), and Adminium then sends the money back for that row, once, with the amount read once, and stamps the row with the provider's reference and where the refund stands (`asked`, `pending`, `done`, `not-sent`); it never writes an amount into the app's formulas. A refund that cannot be sent is stamped `not-sent` and kept for a person in Activity, and a sweep picks up a row nothing asked for. Refunds asked from Activity for such a payment are refused (`IN_APP`) and say to refund it in the app. Money given back with no row of the app's (a refund made in the provider's dashboard, a lost dispute) is written to the payment row's `refundedElsewhere` column. A refund of money already taken now reaches its record even after the app was switched off. Meta migration 0091 adds `refunds.app_connection`, `app_table` and `app_row_key`.
- 8a64589: Card readers at the counter. A new contract, `card-terminal@1` (`createCardTerminal`: credentials, locations, readers, two-step pairing, sending an amount to a reader, its status, cancelling, refunds and their status, events by polling), with its answer schemas, and an in-process demo reader for tests and demos. Studio → Payments → Card readers pairs a reader (the code it shows typed in, or a code shown here typed on it), names and unpairs it. A till puts a record's amount on a reader with `POST /api/v1/payments/terminal/charge` (reading the record and adding a payment to its payments table is enough: a cashier's app role), follows it (`GET …/terminal/charges/:id`), cancels it, and lists the readers (`GET …/terminal/readers`). The engine reads what is due again (a part payment may ask less, never more), holds the reader for one charge at a time, asks the reader every second in short jobs, never gives a charge up blind (a lost send is sent again with the same key; a cancel is followed by a status read, so a card tapped first is a payment; a reader off the network for two minutes is asked to take the amount off), and records the payment like any other: what was asked into the amount, the tip into the payable's `tip` column, with the approval code and the last four. A reader payment's refund goes back through its card reader service, at most what was asked; an Interac payment is refused online (refund it in cash or store credit). A card reader service with no pay page (an add-on providing `card-terminal@1` alone, such as Card readers for Square) is connected in Studio → Payments beside the payment services: its token is saved per mode and checked by the service itself, it has no webhook, no test payment and no live switch (each reader is paired in test or live mode), and it may be connected on the desktop app, since readers are asked outbound. Refunds and disputes made in such a service's own dashboard are read from its events by the payments sweep, hourly while it holds money taken in the last 120 days, and recorded against the reader payment. Studio names each reader service by its add-on's name when pairing, and asks for the location the reader is at from the service's own list (`GET /api/v1/payments/readers/locations`); Stripe needs one. Meta migration 0092 adds the reader columns on attempts and `payment_readers`.
- 8a64589: A payment taken online is now written by the payment alone, at every door. In a payable's payments table, a row that carries the payment's reference can no longer be created, changed or deleted by a person, an API key, a rule, an import or a project's code, whatever rights they hold: only the payment itself writes it, and a refund changes it. Nobody else fills the reference column, or an invoice's `provider` column, on any row. Such a write is refused with `403 TABLE_FORBIDDEN` and a `reason` of `online-payment` or `payment-column`. A payment a person recorded by hand (cash, a card on the counter's own terminal) stays theirs to correct and remove, and an app's sample and seed rows are written as before.
- 8a64589: An app's own screens can now take payments online. `GET /api/v1/public/payments/available` answers whether the key's app takes payments online right now (switched on in Payments → Apps, a payment service live, the pay address reachable, payments allowed by the operator), and nothing else. `POST /api/v1/public/payments/start` with `{ ref, id }` answers the pay link of a record the visitor can already read through that entry, with the same 404 as a read for a record that is not theirs; it always owes a `pay-start` proof, uses the record's own amount, reuses the record's current live link, and is refused `409 PUBLIC_PAY_REFUSED` (`params.reason`: `off`, `nothing-due`, `not-now`, `not-payable`). A public create entry that says `"pay": true` (of one of the app's payable tables, behind the human check) answers the new row's `payUrl` in its first reply, never in a replay; an endpoint made in the builder that says `pay` must be a single create, behind the human check when anyone may make it; an app update that newly makes an entry answer pay links is asked like any other widening. The pay page offers "Back to {app}" once a visit is over, to the app's own customer address and the path its payable names (`returnTo`). The public client has `payments.available()`, `payments.start(ref, id)` and `payUrl` on a create. `pay` needs Adminium 0.3.60.
- 8a64589: A timed move may now say `"waitsForPayment": true`: while a payment for its row is on its way (the service has said it is processing, or the money is being written down), the move waits and runs the minute after the payment settles, so an unpaid hold never lapses under money that is landing. It waits seven hours at most; later money goes to a person. When a write takes a payable record out of its app's `payableWhen` (cancelled, lapsed, paid another way), any pay page still open for it is ended at its service by a job that tries again while the service cannot be reached, and its pay links are retired; the payments sweep does the same for a page whose write was lost. A state a customer pays in may not be a hold counted by the clock (`capacity.hold.states`). A record found already paid by a run that took over from one that died is announced again, so the app's "paid" mail is never lost (and still sent once). `waitsForPayment` needs Adminium 0.3.60.
- 8a64589: Payments has a new Apps tab: each installed app that can ask customers to pay, with one "Can take payments" switch per app. An app's payments arrive switched off; switching them on asks first and says what customers will be asked, and switching them off needs no confirm. Someone who manages payments may switch an app on whatever rights they hold on the app's own tables (the install already checked the app's set-up). Until a payment service is connected, the switch waits and the row says to connect one first; someone who may only view sees the state and no switch. In "What can be paid" an app's payable table reads "From {app}", with no switch and no Stop: it changes with the app's update and goes with its uninstall, and the server refuses a change or removal of it by hand. The install review and the app's page list "Switch on payments for this app in Payments" until it is done. `GET /api/v1/payments/apps` and `POST /api/v1/payments/apps/switch` are new, and Payments opens on any tab from `?tab=`.
- 8a64589: Payments an app's own screens start are now guarded against card testing. A public start gets a pay link of its own, current beside the link the shop sent and never in its place, so a card tester's declines lock only theirs; once its five declines lock it, starting again gives no fresh link. Public checkouts have their own hourly budget (600), apart from the shop's links. Each payment started from an app's screens (`payments/start`, or a create that answers a pay link) is counted too: 30 an hour from one address and 600 for the install, after which `start` answers `429 PUBLIC_RATE_LIMITED` and a create answers no `payUrl`. A public checkout keeps a keyed hash of the address it started from (an IPv6 address by its /64), never the address, forgotten after three hours: an address with five declined cards over the last hour or two gets no new public checkout, and declines from ten different addresses pause every public start for an hour. While paused, the apps read as not taking payments online, links the shop sends keep working, the payment managers are told once (`payments.card-testing`), and Studio → Payments says so with **Resume now** (`GET /api/v1/payments/public-starts`, `POST /api/v1/payments/public-starts/resume`); a resume counts the addresses afresh. Meta migration 0090 adds `payment_links.audience` and `payment_attempts.start_address`. The payments guide gains a Card testing section, with a Stripe Radar velocity rule to turn on.
- 8a64589: Someone who manages payments can now rehearse an app's checkout before going live. `PUT /api/v1/payments/rehearsal` switches it on for themselves for four hours (`GET` reads it). While it is on and they are signed in on the app's customer side opened on the staff address, the app's `payments/available` answers `{ online: true, test: true }` for them alone (never kept by a cache, and `test` is on the public client's answer too), and the customer side's config hands them, and only them, the `rehearsal` CSRF token their writes carry; the rows they make there, and on the app's staff screens, are sample rows from the start, entered before the app's mail and rules hear of them (the app's sample list is made when there is none), and a payment started for one is a test link on the address they are on; an app still switched off for real money takes its test payments all the way through the pay page, the checkout and the record. A rehearsal order that could not be entered as a sample row gets no pay link. A test payment on a sample row is now written into the app's own tables like a real one (its payment row joins the sample list, its record is moved to paid and re-recorded), so "Remove sample data" takes it all; a test payment never reaches a row that is not a sample row, and one whose sample row was removed meanwhile ends quietly.
- 8a64589: A payable may name the moves after which its online money goes back by itself (`refundOn: { moves: [{ from, to, by }], switch, before }`): a show cancelled, a customer's free cancellation. It is judged at the move, by who made it: the customer's own move, Adminium's timed move, or a staff member who may refund. Anyone else's move, or a move while the app's own "refund free cancellations automatically" switch is off, leaves the payment flagged "Refund owed" in Activity for someone who may refund (cleared once it is refunded in full); a move past the app's late window (`before`) refunds nothing. The automatic refund runs once per payment for what is still refundable: Adminium's own refund under the column model, or, under the rows model, the app's own refund row written by Adminium as the system with the app's `auto` values, then sent. Each one tells the payment managers (`payments.auto-refund`).
- 8a64589: A table's states may name other states a new row may be made in besides `initial`: `"starts": ["paying"]` lets a checkout make an order already waiting for its payment, while an order paid at pickup is still made `placed`. Whoever makes the row says which by the value it writes; a public entry says it by its `defaults`. Each state named needs a move out of it. Any other first state is refused as before. `requireSetting` on a public entry may also name a choice in the settings row with `"in"`: the entry is open only while the setting holds one of those values (a hotel's booking entry that takes no payment is open while its payment setting is "nothing" or "optional"). Without `"in"` the setting is a yes/no, as before.
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
  - @adminium/manifest@0.3.60
  - @adminium/meta@0.3.60
  - @adminium/i18n@0.3.60
  - @adminium/add-on-contracts@0.3.60
  - @adminium/engine@0.3.60
  - @adminium/llm@0.3.60
  - @adminium/adapter-mysql@0.3.60
  - @adminium/adapter-postgres@0.3.60
  - @adminium/adapter-sqlite@0.3.60
  - @adminium/schema-import@0.3.60

## 0.3.59

### Patch Changes

- 028a3de: `adminium archive create` now reads the meta store inside one read-only transaction (SQLite one transaction, Postgres REPEATABLE READ READ ONLY, MySQL a consistent snapshot), so an archive of a running instance holds every table as it was at one moment: a row written while the archive is being made is in all of its tables or in none, never a child without its parent. Studio's "Download everything" gets the same.
  
  A new operator call, `POST /api/v1/operator/reinstall`, downloads again every catalog app and add-on that is installed but whose files are not on this server, as after `adminium archive restore` or a deploy that emptied the data directory, so they stop showing as Missing without anyone pressing Download. Each package is fetched at its installed version and checked as Studio's Download checks it, and the call is audited as the server operator. It answers with what came back, what was already here and what failed with the reason (a version the catalog no longer offers, the catalog switched off), and one failure never fails the call.
- eeed91c: An installation that is not a trial can send its mail through the operator's mail server (`ADMINIUM_OPERATOR_SMTP_URL` and `ADMINIUM_OPERATOR_MAIL_FROM`) while it has no mail server of its own, From the pinned address as "<name> via <operator>", with the mail people write capped at `ADMINIUM_OPERATOR_EMAIL_MAX_PER_DAY` a day (default 500) and account mail never counted. Settings → Mail shows it with the cap; saving its own mail server moves all mail there with no cap, and removing it falls back to the operator's.
- Updated dependencies [028a3de]
  - @adminium/meta@0.3.59
  - @adminium/adapter-mysql@0.3.59
  - @adminium/adapter-postgres@0.3.59
  - @adminium/adapter-sqlite@0.3.59
  - @adminium/add-on-contracts@0.3.59
  - @adminium/engine@0.3.59
  - @adminium/i18n@0.3.59
  - @adminium/llm@0.3.59
  - @adminium/manifest@0.3.59
  - @adminium/schema-import@0.3.59

## 0.3.58

### Patch Changes

- 9d8ac4c: Every built JavaScript file in the npm packages and the Docker image now starts with its `SPDX-License-Identifier: AGPL-3.0-only` line. The TypeScript compiler dropped the line from a file whose first statement it erases, such as an `import type`, so nearly 400 shipped files (223 of the CLI's own) had none. Each package's build now writes it back after the compiler, and CI and the image build check every built file.
- 59d3bc1: The meta store's database is now reached at the address its host was checked at. Before, the boot checked the host in `ADMINIUM_META_URL` (or in `adminium.json`) and then let the Postgres or MySQL driver look the name up again, so a name that answered differently a moment later could reach an address the check refused. Each connection now dials checked addresses only, as a source database's does: the name is checked again for each new connection (one lookup serves five seconds of them), so a failover is followed and a name that moves to a cloud metadata address is refused. The address string still reaches the driver as written, so its parameters (`sslrootcert`, `sslmode`, a socket path) keep what they did, and TLS still checks the certificate against the host name. A store moved or adopted from the setup wizard or Studio is dialled the same way.
- d30bf2d: A new switch, `ADMINIUM_PRESENCE=on`, has the dashboard send `GET /api/v1/presence` once a minute while its tab is visible and its person moved, typed or scrolled in the last five minutes, so an operator whose proxy puts idle instances to sleep counts someone reading a page as using it. The route answers signed-in staff with an empty 204 and reads nothing; `/system/info` says whether the dashboard sends it. A hidden tab sends nothing. Unset, nothing is sent and the dashboard does not load the code.
- 08029e2: A new switch, `ADMINIUM_SCHEDULER=off`, starts the server without its job scheduler and job queue, so nothing that is due runs: no scheduled automation, report or watch, and no queued job such as a mail or an instance event. Jobs asked for meanwhile wait in the queue. It is for an operator's one-off check that a copied instance starts, so nothing due runs on the copy and again on the original. Unset, nothing changes.
- 0043705: SQL text a change carries into a statement (an expression default, a kept column type, a check a SQLite rebuild restates) is now read the way its own database reads it. On Postgres the JSON operators `#>>`, `#>` and `#-` are taken, and `#` is a comment on MySQL only; a backquote quotes nothing on Postgres, and on SQLite a bracketed name is read as one, so a `;`, comment or comma inside either is refused where the database would see it.
- cef84f7: A trial's size cap keeps the most rows a MySQL table held while it kept a dropped column's values in the operator tallies, not in memory alone, so after a restart the rows deleted before it no longer count again. On MariaDB, which shows no sign of a column dropped in place, every InnoDB table now counts at least its pages in the share of its rows still there, so a dropped column's values count there too. Operator tallies can be raised to a highest amount and listed by name prefix.
- Updated dependencies [9d8ac4c]
- Updated dependencies [cef84f7]
  - @adminium/add-on-contracts@0.3.58
  - @adminium/i18n@0.3.58
  - @adminium/manifest@0.3.58
  - @adminium/meta@0.3.58
  - @adminium/engine@0.3.58
  - @adminium/llm@0.3.58
  - @adminium/adapter-mysql@0.3.58
  - @adminium/adapter-postgres@0.3.58
  - @adminium/adapter-sqlite@0.3.58
  - @adminium/schema-import@0.3.58

## 0.3.57

### Patch Changes

- 3fc09b2: A super admin can now let a production server connect to databases that run on the same machine. Studio → Server settings has a new Connections card with the switch "Allow databases on this server": switched on, a source connection may reach any database on this server's own addresses (such as `localhost:5432`), on any port, as well as the hosts in `ADMINIUM_DATABASE_HOSTS`. Switching it on asks for your password, and every change and every refused try is written to the audit log. It is off by default, applies to source databases only (storage, webhooks, AI and the meta store keep their own rules), never lets the cloud metadata address through, and never travels in an export, an archive or an import. A server's operator can lock it off with the new `ADMINIUM_LOCAL_DATABASES=off`: the card then shows the switch off and disabled, marked "Set by the operator", with the hosts the operator allows. Switching it off closes the connections already open, so a database on the server itself stops answering right away; other databases reconnect on their next request. An import now also skips any other setting that belongs to the server it was set on.
- f569085: An operator who runs Adminium for other people can now hand an instance its database connection once, from their own service: set `ADMINIUM_SUPABASE_CONNECT_URL` to that service's `https://` address (an `http://` address stops the server from starting). The connect wizards then show a "Connect Supabase" card above the connection-string form, in Studio and on the first-run screens (which hand on to Studio once the account exists). The person signs in at the operator's page and comes back with a one-time code, which the instance redeems from its own server: the code works once, for ten minutes, and only for the signed-in person who started it, with the PKCE verifier kept on the instance. The answer is checked field by field (Postgres only, a plain host name, `sslmode` `require` or `verify-full`, no `?`, `/` or `@` in the database or user), no redirect is followed, and the call gives up after 10 seconds or 64 KB. The connection is then guarded, tested and read like a typed one. For an existing project the instance asks for the database password itself, so the operator never sees it. Every start, success and refusal is in the audit log, never with a connection string or password. Unset, nothing changes, and the Supabase quick-fill chip stays for everyone. `scripts/dev/fake-connect-operator.mjs` plays the operator for tests and local trials.
- ac2012a: A production server can now connect to a database that runs on the same machine. Name it in the new `ADMINIUM_DATABASE_HOSTS` variable by host and port (`localhost:5432`; the port defaults to 5432 for PostgreSQL and 3306 for MySQL), and that one host and port are allowed while every other port on the machine stays refused. It applies to source databases only: connections made in Studio, `ADMINIUM_SOURCE_URL` and a project's databases. A cloud metadata address in the list stops the boot, and is never allowed. An `ADMINIUM_SOURCE_URL` on loopback without a matching entry now stops the boot with the entry to add, instead of starting with a connection that can never connect. The refusal for a loopback database now says which entry to add.
- f5c2bf3: A production server now looks a source database's host name up before it opens each connection pool, and checks every address the name gives. A name that points at the server itself is refused unless it is in `ADMINIUM_DATABASE_HOSTS`, a name that points at a cloud metadata address is always refused, and a name that does not resolve is refused, where before it was left for the driver to try. The database driver then connects only to the addresses that were checked, so a name whose answer changes a moment later cannot send the connection somewhere else; the name is still used for TLS, so certificate checks and providers that route by it (Neon) work as before. More cloud metadata addresses are recognised (Alibaba Cloud's and Oracle Cloud's), as are addresses written inside IPv6 ones (NAT64 `64:ff9b::/96` and the local-use `64:ff9b:1::/48`, 6to4 and the old IPv4-compatible form). The drivers are now given the connection string's parts instead of the string itself, so a query parameter can never change where they connect. One visible change from that: in a PostgreSQL connection string, `ssl=false` (or `ssl=0`) now really switches TLS off, where the driver used to read the word `false` as on; a connection that only worked because of that mistake needs `sslmode=require` instead. Outside production mode (the desktop app, `adminium dev`, Adminium run with `npx` on your own computer) the name is looked up too, but only a cloud metadata address is refused, and a name that does not resolve (offline, say) is left for the driver to report, so your own databases work as before.
- ccb2441: The desktop app opens an "Export everything" file: File → Open a project… picks the file, and Start makes a NEW project from it (an open project is closed first; nothing goes into it). The engine reads and checks the file first (`adminium import-zip --dry-run --json`), the person names the project and its folder, picks the Super Admin who signs in first and types their new password twice; the import runs through the same `import-zip` with the export's rules, the password on standard input. A whole-server archive is refused with the command that restores one (`adminium archive restore`), and a changed or unsafe file is refused with nothing made. A connection that came without its connection string now shows as Draft in Studio, as a new one without a string does. `adminium import-zip --json` prints the outcome or the refusal as one line of JSON. Studio's Export everything page says "Choose Open a project and pick the file." for the desktop app again. An export no longer carries who a desktop app signs in without a password (`designer.ownerId`, `designer.localOwnerId`), and a restore with the export's rules drops them from any file; `import-zip --local-owner` makes the Super Admin given the password this computer's owner instead (the desktop app passes it). A project folder that came in an export gets the `.env` its config reads, written as `new` writes one: each project database's variable pointed at the restored SQLite file, or empty when its string must be entered again, and the names `.env.example` lists, empty.
- 5db561e: What changes on every server, trial mode or not. At boot the meta store's address (`ADMINIUM_META_URL`, or the one a move wrote to `adminium.json`) is looked up, and a host that is or resolves to a cloud metadata address stops the boot with the host it named; a name that does not resolve yet is still left to the driver, so a database container that starts a moment later is no refused boot. The boot also stops on a control character in any trial, hosted, operator, operator AI or start prompt variable, and on an `ADMINIUM_TRIAL_*` variable set without `ADMINIUM_TRIAL_MODE=on`, naming it. Setting `ADMINIUM_PUBLIC_ORIGIN` or `ADMINIUM_OPERATOR_DOMAINS` now changes an ordinary server too: it answers 421 on any other host name (only `/api/v1/healthz` and `/api/v1/readyz` answer on every name), the address in email links becomes that origin and can no longer be changed in Studio or learnt from a browser, and only the listed domains can be mapped to an app's side or the add-on pages; make sure your proxy passes the host name visitors asked for before you set either. Every route now says whether it is for the instance's own people or the public, and a route that says neither counts as public: that changes nothing until the operator endpoint hides the public pages, when all of them answer 404. `/system/info` carries `trial` and `offByOperator` on every server (all off or allowed outside the two profiles), the email settings reply carries `locks`, and refusals use two new codes, 403 `OFF_BY_OPERATOR` and 409 `SET_BY_OPERATOR`. `GET /api/v1/readyz?deep=1` is new; plain `readyz` answers as before.
  
  Two changes reach every install, not only a trial or hosted one. An app's screens (its side builds) are now always compiled with the engine's own TypeScript settings: a `tsconfig.json` or `jsconfig.json` in the app or the project is no longer read, so a `paths` alias such as `@/components/*` or a `baseUrl` set there no longer resolves, and a screen that imports through one fails to build. Import the app's own files by a relative path (`./components/Card`) or an installed package by its name. And free SQL text that reaches a schema change without being typed in the schema editor, an expression default, a check or a column type carried from the database or a schema import, is refused with 422 `VALIDATION_FAILED` (`details.reason: UNSAFE_SQL_TEXT`) when it could end its clause, start a second statement or hide the rest of one: a `;`, a comment, a backslash, a dollar sign outside a single-quoted string, or a quote or parenthesis left open. A dollar sign inside one, as in a default of `'$0.00'` or a check of `code GLOB '[$]*'`, is taken as before. An expression default now goes in as `DEFAULT (…)`. The schema editor says in words which kind of text was refused.
- 33a8289: Studio → Server settings → Export everything: a Super Admin downloads one file with everything made in the installation (pages, people without their passwords, uploads, local SQLite databases, the project folder), the same file as `adminium archive create --export`. The server makes it with a progress percent, keeps it for one download by the same session within 10 minutes, makes one at a time, and deletes leftovers at boot. New routes `POST /api/v1/export/zip`, `GET /api/v1/export/zip` and `GET /api/v1/export/zip/:id`. `adminium import-zip <file>` now takes the file on its own, and on an export file gives one Super Admin a new password (asked twice, or `--password-stdin`; `--owner` picks who, and is needed without a terminal when the file holds more than one Super Admin), so the imported instance can be signed in to without mail.
- 03ec37e: An export file decides less on the server that imports it. A `local` storage destination in it comes back switched off, and the files that were in it land in `<data dir>/files` instead of the folder the file names. A full archive's connection strings are checked on restore as when they are saved: the host is looked up where production or `ADMINIUM_NETWORK_POLICY=strict` refuses this server's own addresses, and `ADMINIUM_DATABASE_HOSTS` is honoured. The `.env` an import writes for a project folder takes no line from the file: a connection's project key that is not a database key is dropped (the connection stays, named in the import's warnings), and its name stays on its comment line. The desktop app asks about the code an export brought whenever it brought any project file, not only when it brought a config file. An archive or export no longer carries a project's `data/` folder, and a restore refuses a file that names any path the writer leaves out (`.env`, `.adminium/`, `data/`, `node_modules/`, `.git/`, in any case), names two paths that differ only in case, or names one path as a file and as a folder, before anything is written.
- d6ce0ec: `ADMINIUM_HOSTED_MODE=on` runs a paid installation on an operator's server, usually a trial after its Upgrade. Its Super Admin is still somebody else on that server, so it keeps every rule of trial mode that guards the operator's machine and network: only the listed database hosts and the one login of `ADMINIUM_SOURCE_URL` on them, `strict`, no SQLite source, files in the data folder only, no add-on or app uploads, a Designer that never writes code the server runs, the project's `.env` not read, its own addresses only, and the operator endpoint and its hide switch. It drops what only limits a free trial: the end date, the banners and the Upgrade button, the size caps and pools of 3, `noindex`, mail only through the operator's relay, and the trial's switches on outgoing calls (webhooks, add-on calls, payments, the Designer's picture search and Figma, telemetry and the update check come back). It needs `ADMINIUM_PUBLIC_ORIGIN` and `ADMINIUM_DATABASE_HOSTS`, and refuses to start while any `ADMINIUM_TRIAL_*` variable is still set, so no old end date or relay carries over. Recreating a trial's container with it on the same meta store, data folder and secret keeps everything stored and takes writes again from the first request, while a hide the operator set on the public pages stays until lifted. A new test boots a trial, the same trial past its end and then the hosted profile on one meta store, on SQLite, PostgreSQL and MySQL.
- fb5ca45: New `adminium archive create <file>` and `adminium archive restore <file>`: a whole instance in one signed file (the meta store from any engine, restorable into any; uploads on this server's disk; local SQLite databases; the project folder; the list of installed apps and add-ons), restored into a fresh instance on another server. Sessions, reset and invitation links, add-on trust and the Designer's live switch never travel; API keys come back only with `--keep-api-keys`; connection strings, storage addresses and app domains are checked again on restore. `--hold` restores with mail, the public API and every app's customer side off. `archive create --export` writes the same contents without password hashes, secrets and keys, and `adminium import-zip` reads it. New optional `ADMINIUM_ARCHIVE_KEY` signs archives with an operator key instead of one made from `ADMINIUM_SECRET`.
- 0b27299: A server starts lighter. The built-in email templates are seeded once per release and per change to the translations, not on every start, which kept every language's words in memory: about 23 MB less heap and up to half a second off each start. In the Docker image the comments are taken out of Adminium's own built code (the npm package keeps them), since the engine holds the source of every module it loads: about 18 MB less heap per container. A trial no longer asks adminium.dev for its lists each time it starts; the daily refresh and the Add-ons page still do. The heap watch now also reads the container's memory limit (cgroup v1 or v2, or a systemd `MemoryMax`) and warns when the server comes within an eighth of it, naming the memory the container needs, and its hourly `memory` line names the limit.
- 152af63: Moving the meta store from the setup wizard or Studio now checks the connection string you type, as a source database's is checked: a `?host=`, `?hostaddr=` or `?socketPath=` parameter and a cloud metadata address are refused before anything connects, and its host name is looked up first: a name that answers with a cloud metadata address is refused like the address itself, and a name that does not resolve answers `Could not look up <host>` (502). A database on the same server is still fine. A SQLite file chosen there must be inside `ADMINIUM_DATA_DIR`; to keep it elsewhere, set `ADMINIUM_META_URL`.
- e806d3e: A new `ADMINIUM_NETWORK_POLICY` variable decides whether Adminium may call machines on the server's own network (`10.x`, `172.16–31.x`, `192.168.x`, `100.64–127.x`, IPv6 `fc00::/7`). `open`, the default, keeps today's behaviour. `strict` refuses them for source databases, automation webhooks and S3 or WebDAV storage; a source database named in `ADMINIUM_DATABASE_HOSTS` still connects, and the list never opens webhooks or storage. Cloud metadata addresses stay refused under both. Webhook URLs are now looked up before every send, every address the name gives is checked, and the request goes to the address that was checked, so a name cannot point somewhere else a moment later. A host name that cannot be looked up now fails with its own error, `Could not look up <host>` (code `HOST_LOOKUP_FAILED`, status 502), instead of reading like a refusal. The desktop app ignores `ADMINIUM_NETWORK_POLICY`.
- 929ccf6: An operator can now give an instance its addresses: `ADMINIUM_PUBLIC_ORIGIN` (their address for it) and `ADMINIUM_OPERATOR_DOMAINS` (the person's own domains they verified, plain lower-case host names). The instance then answers on those names only (421 on any other, before any route is reached; behind a trusted proxy, the forwarded name is the one checked). The address in email links becomes `https://` and the first listed domain, else `ADMINIUM_PUBLIC_ORIGIN`: it is written at every boot, Studio shows it read-only marked "Set by the operator", and `PUT /api/v1/settings/email` refuses a change with `SET_BY_OPERATOR` (its reply now carries `locks.publicOrigin`). In trial mode, every response carries `X-Robots-Tag: noindex, nofollow`, every page the robots meta tag, `/robots.txt` disallows everything on every host, pay pages and inbound payment webhooks answer 403, and the websites that may frame a form must be listed domains (the last also in the hosted profile). Without these variables nothing changes.
- 2039698: The operator's AI and the Designer hold tighter. An app's screens are built with Adminium's own TypeScript settings and never read a `tsconfig.json` or `jsconfig.json` the app or the project carries, so a file one names is never opened; while own code is off those files are not written at all, and a build error about any file outside the app says nothing of it. Under `ADMINIUM_AI_OPERATOR_SCOPE=dashboard`, what an app may keep reaching is what it reached at its last apply: a public entry a refused turn left behind is applied by no later turn, save, style, pictures or restart until it is applied on the person's own key, and widening an entry (which rows, uploads, files, a share link, another kind of mail, an automation's mail to customers) counts as more reach. In such a session a customer side is not saved by hand, pictures are not placed on an app with public screens, and Start with an app is refused (403 `OFF_BY_OPERATOR`). The operator's AI budget reserves what each call may spend before it is made, so calls at once never pass it together, and a stopped or failed call is counted for what reached the model. `ADMINIUM_AI_OPERATOR_ONLY` refuses Adminium's managed AI too. Under `ADMINIUM_NETWORK_POLICY=strict` a saved or tested model address reaches nothing on the server's own network, Ollama's included. `/system/info` says `designer.startPrompt` while the start prompt waits, and the first-run wizard starts it only then. A restore keeps the operator's counts and holds the target server already has. The AI used-up card says "this installation" outside a trial.
- e097143: A server's operator can now hold the AI they pay for to a hard limit. `ADMINIUM_AI_OPERATOR_BUDGET_TOKENS` is counted where every call to a model is made, for every feature on the operator's connection (the Designer, the page assistant, speech and pictures made with AI), and kept where no setting, import, export or archive can set it back; past it, a call is refused before it is made. `ADMINIUM_AI_OPERATOR_SCOPE=dashboard` holds a Designer turn on the operator's connection to dashboards where things take effect: nothing is written in a customer side, the phone app or a site template, an app that would reach more of the public than when the turn began is neither built nor applied, and the session is a dashboard one. Either ends the turn with a fixed card in the Designer, never the model's words: "Building customer-facing screens needs your own AI key." or "The AI included with this trial is used up.", with "Add an AI key" and, where the operator set an upgrade address, "Upgrade". The person's own key in Settings → AI is never held. With `ADMINIUM_AI_OPERATOR_ONLY=on`, a saved connection the operator refuses gives way to the operator's. The operator endpoint now reports the tokens spent. A start prompt (`ADMINIUM_DESIGNER_START_PROMPT_B64` or `_FILE`) now runs once, right after the first-run account step, as the first message of a new dashboard session, with every question it asks answered no.
- 4664070: Whoever runs an instance for somebody else can now reach it on a listener of their own. Set `ADMINIUM_OPERATOR_TOKEN` (32 random bytes or more) and `ADMINIUM_OPERATOR_LISTEN` (an address and port on your own network) and the server opens a second listener beside the public one, behind that bearer token alone: compared in constant time, and an address that sends a wrong one 10 times in 10 minutes is refused for the rest of its window. The public listener never serves `/api/v1/operator/*`, and the docs' proxy examples refuse the path too. `GET /api/v1/operator/status` says how much disk the data folder, the stored files and the project folder use, the Super Admins' last 20 sign-ins (time and address only) and the last sign-in. `POST /api/v1/operator/public-pages` with `{ "hidden": true, "reason": "…" }` hides every public page at once, on every host and domain: customer sides, forms, the mail door, pay pages, survey and payment links, guest pages, the public API and its docs, sites the Designer built and the add-on pages' domains answer 404 with a bare "This page is unavailable." page, the instance's own logo and name and nothing else, while staff pages keep working and every Studio page shows the reason in a strip, with a "Hidden" chip on each customer side in Studio → Apps. The state survives a restart, is audited, and no settings screen, config bundle or archive reads or writes it. `GET /api/v1/operator/public-content` returns every customer side's files with their text and every live form's fields. Every route of the server now says whether it is for the instance's own people or the public, and a test fails on one that says neither.
- 683321f: The server now takes `ADMINIUM_SECRET`, `ADMINIUM_SETUP_TOKEN`, `ADMINIUM_ARCHIVE_KEY`, every `ADMINIUM_AI_*` variable, `ADMINIUM_FIGMA_TOKEN` and the picture sites' keys (`PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`, `PIXABAY_API_KEY`) out of its process environment once it has read them at start, before a project's `adminium.config` is loaded, and every program it starts (an app's tests, an app's own build, package installs, git, the browser) is given a short, named environment instead of a copy of its own (on Windows, with `Path` and the Windows settings programs need: `SystemDrive`, `windir`, `ProgramFiles`, `ProgramData`, the processor count and kind, and the user's home drive and path). A project hook or config that reads one of these variables from `process.env` after the server started now gets nothing; give it a variable of its own. This does not reach the environment the server process was started with, which the operating system still shows to code running as the same user (`/proc/<pid>/environ` on Linux, `ps eww` on macOS): give the secrets as files (`ADMINIUM_SECRET_FILE` and the like) to keep them out of that too.
- 3415403: The data folder's Export everything work folder (`.export-everything`) and the folders an archive restore unpacks into (`.archive-restore-…`) are now Adminium's own, like `backups`: a SQLite source or a local file storage folder can no longer be placed inside them. Every start empties the Export everything folder, so files kept there were lost.
- 6443ed3: `adminium archive restore` and `adminium import-zip` now check each restored S3 or WebDAV address the way a new save is checked (looked up, every address checked, `ADMINIUM_NETWORK_POLICY` applied) and each `local` folder against Adminium's own folders and `ADMINIUM_STORAGE_DIRS`; one that fails is switched off and named.
- 33a8289: "Put this online…" opens adminium.dev/deploy in the browser: in the user menu, on the Export everything page, on About, and in the desktop app's Help menu. An operator hides it everywhere with the new `ADMINIUM_DEPLOY_LINK=off`; `/api/v1/system/info` gains `deployLink`.
- 8f44588: A project's `.env` (or its config) can no longer set `ADMINIUM_RUNTIME`. A line `ADMINIUM_RUNTIME=desktop` there made `adminium start` behave as the desktop app, which turned the setup token off. `adminium start`, `dev` and `design` now ignore that name in a project folder and print that they did. Other variables in a project's `.env` are still read as before.
- eac0820: Every secret the server takes out of its environment can now be given as a file: set `ADMINIUM_SECRET_FILE=/run/secrets/adminium_secret` instead of `ADMINIUM_SECRET`, and the same `_FILE` ending for `ADMINIUM_SETUP_TOKEN`, `ADMINIUM_ARCHIVE_KEY`, `ADMINIUM_OPERATOR_TOKEN`, `ADMINIUM_TRIAL_SMTP_URL`, every `ADMINIUM_AI_*` variable, `ADMINIUM_FIGMA_TOKEN` and the picture sites' keys. This is how Docker and Kubernetes secrets are handed over. The server reads the file at start and uses it exactly as if the value had been set in the variable, so the value is never in the environment the server was started with, which the operating system shows to code running as the same user. Adminium refuses to start, naming the variable, when both the variable and its `_FILE` are set, or the file is missing, unreadable, empty or larger than 64 KiB. Plain variables keep working as before.
- 788da82: A fresh server now asks for a one-time setup token before anyone can create its first account. Adminium prints it in its log at every start until that account exists (`Setup token: XXXX-XXXX-XXXX-XXXX`), or you choose it with `ADMINIUM_SETUP_TOKEN`. The desktop app, and `adminium dev`, `design` and `try` on this computer only, do not ask; `adminium start` always does. Whether a server asks is decided when it starts, never by what the meta store holds: a server that asks refuses every setup call when the token's record is missing instead of letting it through, and after the wizard moves or adopts a meta store, the restarted server puts a token in the new store and prints it. A link that hands the token over carries it after `#` (`/setup#setup-token=…`), so it reaches no server or proxy log; it works on any address of the server, such as its home page or the sign-in page, and the wizard opens with the token filled in and removes it from the address bar.
- c9c21fa: An instance you run for somebody else now tells you, by itself, what you must know while it is awake. Set `ADMINIUM_OPERATOR_EVENTS_URL` (https, or http to a private address) with `ADMINIUM_OPERATOR_TOKEN` and the server sends four events there and nowhere else: a customer side or a live form published, changed or taken down (the one page, with its text and form fields, a burst of changes as one event), a Super Admin's sign-in (time and address), a cap of the mail relay holding mail back, and the data folder or a database reaching 80% of its cap (once per crossing). Each `POST` is signed with the token (`X-Adminium-Signature: v1=` HMAC-SHA256 over the timestamp and the body, `X-Adminium-Timestamp` to refuse replays), queued in the meta store and retried with backoff until it is taken, never following a redirect. No row of the instance's data, no name and no email is ever sent. The queued events are hidden from the jobs screens and API and left out of every archive and export. The token no longer needs `ADMINIUM_OPERATOR_LISTEN` when the events address is set.
- 49fc3a6: A source database's connection pool now checks its host name again for each new connection, instead of keeping the addresses from when the pool opened. After a managed database fails over (Amazon RDS or Aurora moving its name to a new primary), new connections go to the new address within about five seconds, without restarting Adminium. A name that moves to an address the server refuses (a cloud metadata address, or the server itself where that is not allowed) is refused on the next connection. One lookup serves every connection opened within five seconds.
- b862c4a: A SQLite source can no longer open Adminium's own files. The meta store's file, its `-wal`, `-shm` and `-journal` files, and anything in the data directory's `backups/`, `files/`, `tmp/`, `add-ons/` and `pre-restore-…` folders are refused on every way in: Studio's connect screens, the desktop app's "Open an existing SQLite file", `ADMINIUM_SOURCE_URL` (which now stops the boot with the reason) and a project's databases. A symlink, a hard link, a `..` in the path or the name in other letter case is caught too. Your own files in the data directory, such as a project's `data/app.sqlite` or the desktop app's databases, open as before. The new `ADMINIUM_SQLITE_DIRS` variable lets a server's operator name the folders SQLite sources must live in; unset, any other file is allowed, as before. The desktop app ignores it.
- e806d3e: Storage destinations are now checked on every way in. A `local` destination ("Another folder on this server", or `ADMINIUM_STORAGE_URL=file:///…`) can no longer use Adminium's own folders: the data directory, its `backups/`, `files/`, `tmp/`, `add-ons/` and `pre-restore-…` folders, the meta store's file, or any folder that holds the data directory, `/` included. The folder's real path is checked, so a symlink into one of them is refused too. The new `ADMINIUM_STORAGE_DIRS` variable lets a server's operator name the only folders allowed; unset, any other folder works as before. S3 and WebDAV endpoints are now looked up when they are saved or tested, and before a file's requests (again at least once a minute while connections to them stay open, and after a request that failed); each address is checked (cloud metadata always refused, this machine refused in production, the server's own network refused under `ADMINIUM_NETWORK_POLICY=strict`), and the request goes to an address that was checked, with the host name kept for TLS. Connections to a checked address are kept open between requests, so a page of thumbnails no longer opens one per picture. An `ADMINIUM_STORAGE_URL` that names a refused folder or endpoint now stops `adminium start` with the reason, and so does one whose host cannot be looked up while no storage destination exists yet, instead of quietly writing every file to the server's own disk. A destination saved earlier that breaks one of these rules stops working until it is changed. The desktop app ignores `ADMINIUM_STORAGE_DIRS`.
- 109aa85: A trial installation now says so on every page. Two strips sit under the top bar, and above the sign-in and setup screens: "This is a test environment. Please don’t put real customer data in." (the whole sentence on every width, wrapping on a phone) and "N days left · Export everything", with "Upgrade" when the operator set `ADMINIUM_TRIAL_UPGRADE_URL`. Neither can be closed. Upgrade opens the operator's page in the same tab, and also sits in the user menu (in one group with "Put this online…", after the Studio group) and on the Export everything page. Once `ADMINIUM_TRIAL_ENDS_AT` has passed, one strip says "This trial has ended." with Export everything and Upgrade, page titles carry a "Read-only" chip, and the create, edit, delete and save buttons of data pages stay reachable but off, with "Read-only: this trial has ended" in their tooltip. The server then refuses every write with 403 `OFF_BY_OPERATOR` except signing in and out, a forgotten password, the first-run setup, the exports and the reads a page sends as a POST; it answers 404 at every public page, the same bare "This page is unavailable." page the operator's hide switch shows (forms, the mail door, pay pages, the public API and its docs, customer sides and the domains mapped to them); and it queues no user mail, while password resets, invitations and sign-in codes still go out. An app's queued emails wait in its outbox. Nothing changes outside trial mode or before the end date.
- 4278bda: Trial mode and the operator's pieces, tightened. Every refusal an operator's switch causes is now 403 `OFF_BY_OPERATOR` with `details: { question, reason }`: uploads of add-ons and apps, the Designer's uploads and code, **Start with an app**, pay pages, payment webhooks and domains the operator did not list included (a refused domain list also names the `hosts` or `origins`). `/system/info` carries one `offByOperator` object keyed by those questions, `packageUploads`, `designerUploads` and `ownBuilds` among them, in place of `ownCode`. A pay page or payment webhook reached through a percent-encoded address is refused like the plain one. Past a trial's end date no scheduled automation, timed move, report or queued job of the user's runs (exports, the server's own mail and the operator's events do); a record page's consent and payment panels still answer, and drawing a document or settling a project file is refused. Where the operator can hold the public pages (`ADMINIUM_OPERATOR_LISTEN` is set, or a trial or hosted profile), every public page counts as hidden until the hold has been read at boot; an ordinary server keeps them shown. A failed read is tried again every 30 seconds. The page a hidden door shows uses the shipped words only. `public-content` reads HTML pages first and marks every file and side whose text it cut or left out. Connect Supabase sends the person back to the operator's address they are signed in on. `archive restore --hold` hides the public pages with the operator's hold. `ADMINIUM_OPERATOR_LISTEN` refuses every spelling of "every address". Under `ADMINIUM_NETWORK_POLICY=strict` an add-on's network calls never reach this server or its own network. A project folder never sets `ADMINIUM_TRIAL_MODE`, `ADMINIUM_HOSTED_MODE` or a trial variable, and under either profile a picture service's key is not read from it.
- 899792d: A trial instance now sends all of its email, and only through the operator's mail relay (`ADMINIUM_TRIAL_SMTP_URL`). Every mail goes from the address the relay pins for the instance (the new `ADMINIUM_TRIAL_MAIL_FROM`) as "<instance name> via <operator name>" (the new `ADMINIUM_OPERATOR_NAME`); an instance name holding a brand or an account-safety word, in any spelling, gives way to the instance's host name. Mail the person wrote gets a staff member's own address as its Reply-To and a footer naming the instance's address with a link to report it (the new `ADMINIUM_TRIAL_MAIL_REPORT_URL`, by default `mailto:abuse@` the relay's domain). Account email (password reset, invitation, sign-in code, address changed) says the shipped words and has its own quota of 50 a day and 20 an hour. Mail the person wrote is capped at `ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY` a day, 20 an hour and 20 different people a day: past a cap it waits in the outbox and goes out when the window opens, and five bounces or one spam report in a day hold it until the next. Marketing mail and campaigns are off. Studio's Email card shows the relay read-only, marked "Set by the operator", with today's use, a warning while mail waits, and the list of waiting emails (`GET /api/v1/settings/email/waiting`); a change to the mail server is refused (409 `SET_BY_OPERATOR`). The operator endpoint now reports the emails sent today and this hour. Ordinary and hosted installations are unchanged.
- b537492: The trial's read-only states now reach every write a page draws. Once a trial has ended, a board's "+" and "New card", its composer and card moves, a calendar's "New event", "Add event" and a click on an empty day, a record page's related "New row" and its attachments' upload and Delete, a project's own actions and an app's row buttons, and a list's bulk actions (Delete included) stay reachable but off, with the reason in their tooltip. A database held by the size cap locks only its creates and edits the same way, and keeps its deletes open; the page's create and edit capabilities no longer fold the hold in, so its buttons show, locked, instead of disappearing. A refusal the operator's switches cause (`OFF_BY_OPERATOR`) and the installation's connection-test limit are said in the person's language on every screen, not in the server's English. A Supabase hand-off the instance refused now says "Supabase connection expired." with "Connect Supabase again", and Figma in a trial says the operator switched it off rather than that network features are off.
- cad4343: A trial's mail rules hold against mail the person writes. Account mail is now only what the server's own sign-in and account flows send: a test send, an automation step or an assistant draft that uses the password reset or invitation template is ordinary mail, with the footer, a staff Reply-To and the user caps, and it stops at the trial's end. A message goes to at most 5 plain addresses, each counted against the caps. The footer goes in after the mail's HTML has been read and written out again, without comments or style sheets, so an unclosed comment, a hidden element or a style rule in a raw HTML block can no longer hide it. The sender name keeps only ASCII letters, digits, spaces and `.-'&` once accents are off, else the instance's host stands in. Today's bounce and spam reports cannot be taken off the do-not-email list on a trial, so the mail hold lasts the day (403 `OFF_BY_OPERATOR`, `question: liftMailHold`). The cap event counts the mail that met the cap as waiting, and the Email card says only "Daily (Hourly) email limit reached." when nothing waits. Under `ADMINIUM_NETWORK_POLICY=strict` (the hosted profile), the user's own mail server may not be this machine or the server's own network: refused when saved, left out of a config import, and checked again before each send, which then connects to the checked address.
- c97cb7c: An operator who runs Adminium for other people can now describe a trial or a paid installation in the environment. `ADMINIUM_TRIAL_MODE=on` and `ADMINIUM_HOSTED_MODE=on`, with `ADMINIUM_TRIAL_ENDS_AT`, `ADMINIUM_PUBLIC_ORIGIN`, the trial caps, the Upgrade address, the mail relay, `ADMINIUM_OPERATOR_DOMAINS`, the operator token, listener and events address, operator AI and the Designer's start prompt are all checked when the server starts. A trial refuses to start without an end date, a setup token, its public address and a database host list, and either profile refuses a value that contradicts it (`ADMINIUM_NETWORK_POLICY=open`, `ADMINIUM_LOCAL_DATABASES=setting`, `ADMINIUM_RATE_LIMIT_SCALE`, `ADMINIUM_ADD_ON_DEV_TRUST`, `NODE_OPTIONS`, the bridge, a seeded storage destination, and in a trial telemetry or a map server) or a value holding a control character. What a profile implies is enforced whatever the variable holds, a project's `.env` is not read at all and its config cannot set any of these. The operator token and the relay are held out of the process environment, and can be given as files. `/system/info` now says whether a trial runs, until when, how many days are left and where Upgrade goes, signed out too. Settings the operator decides are shown read-only with "Set by the operator" and a change to them is refused (409 `SET_BY_OPERATOR`): the two outbound-call consents (locked off in a trial, on the first-run screen too), "Allow databases on this server", the address in email links, an AI address of one's own and, in a trial, the mail server. `GET /api/v1/readyz?deep=1` also waits until the installed add-ons are loaded, the moment to send a woken instance its first request. The self-hosting guide "Run Adminium for other people" now covers trial mode end to end: every variable, a table of each switch with its trial and hosted answer, the welcome link, the host list and its one login, and what the operator must do outside Adminium (Postgres roles and limits, a network, volume and secret per trial, the Docker API `Env` array, the proxy, the relay, the Supabase redirect and the Upgrade page). Without either profile nothing changes.
- 872c447: Trial mode and the hosted profile now switch off what lets a stranger reach the operator's servers. A source database must be on `ADMINIUM_DATABASE_HOSTS`, never a SQLite file, and on the operator's own database hosts only the login of `ADMINIUM_SOURCE_URL` works; database connection tests share one budget of 10 a minute for the whole installation. Moving or adopting the meta store answers 403 (the setup token does not open it), and storage stays on the local disk. In a trial the webhook step, every add-on's network calls, payment services, the Designer's picture search and Figma, and AI addresses of one's own (and the OpenAI-compatible and Ollama providers) are off too; one's own key to Anthropic, OpenAI or Google stays. Each refusal is a 403 `OFF_BY_OPERATOR` naming what is off, and the dashboard shows those choices disabled with the operator's reason, never hidden, including the SQLite choice in the three connect wizards.
- 44432a0: In trial mode and on a paid hosted installation (`ADMINIUM_TRIAL_MODE=on`, `ADMINIUM_HOSTED_MODE=on`) the server takes no code of the user's own. Uploading an add-on or an app (`POST /add-ons/upload`, `/apps/upload`, `/apps/upload-workspace`) is refused with 403 `OFF_BY_OPERATOR`: add-ons and apps come from the catalog or the image's bundle, and Save as app still downloads. The Designer still runs and builds an app's tables, pages, manifest and screens, but it takes no site template zip, no style of one's own and no hand save from the Code tab, and no "Start with an app", each refused with the same code. It writes nothing in `hooks/` or `actions/` and none of the files a build runs, does not run the app's tests, adds no npm package and makes no phone app: each is refused with fixed words and no question to the person. An app's own build command, the phone app's install and build, and the project's hooks and actions are never run or imported, whatever put them there. `/system/info` says which of these the server takes, in `offByOperator`, and the dashboard shows each upload and "Start with an app" button off, with the reason, instead of hiding it. Without either profile nothing changes.
- f441937: A trial's size cap now reads each table's rows and adds up the stored size of every value, so writing small rows before large ones no longer hides data, a delete counts at once and a vacuum no longer brings a hold back with nothing left to delete. On Postgres, b-tree indexes count an entry per live row and the large objects the login owns count; every catalog name is written in full, so a table named like a catalog cannot blind the measure. Tables named `adminium_*` are left out only where the meta store shares the database. A column that was dropped no longer takes its values out of the measure: they stay in the rows written before the drop until the table is rewritten, so on Postgres such a table counts each row's whole stored size, and on MySQL (where `DROP COLUMN` leaves them in place) its files in the share of its rows still there; a delete still counts, and `VACUUM FULL` or `OPTIMIZE TABLE` brings the measure back to the live values. A table that did not change since its last reading is not read again, and one that cannot be read within 30 seconds counts its files. A hold now survives pausing and resuming the connection, and after a restart or a resume the first write that adds or changes rows waits for its database to be measured. Three requests side by side can no longer add a fourth database. The data folder's cap now also counts the Designer's files and attachments and the project folder it writes to, keeps room for each upload before it is written so uploads side by side cannot all pass, and never refuses Export everything.
- c49a848: Trial mode now has size caps. Each database on the operator's hosts is measured at boot, every 10 minutes, before each import and soon after anything is written to it, counting the data its rows hold now rather than the database's files, so a delete shows within seconds. Past `ADMINIUM_TRIAL_DATA_MAX_MB` the database is held: inserts, updates and anything that adds a table, column or index are refused, while deletes, `TRUNCATE` and `DROP` still run, and the hold lets go below 90% of the limit. A connection test leaves the hold in place. Every page of a held database says it is over the trial's limit and read-only, with how full it is, and carries a "Read-only" chip by its title; its create and edit buttons stay reachable but off, with "Read-only: the database is over the trial’s limit" in their tooltip, while deletes stay open. Each uploaded file, and each file brought in to import, is capped by `ADMINIUM_TRIAL_UPLOAD_MAX_MB`; past `ADMINIUM_TRIAL_STORAGE_MAX_MB` in the data folder, uploads, the Designer's writes and exports other than Export everything are refused. A trial connects at most 3 databases, its pools default to 3 connections, and `ADMINIUM_SOURCE_POOL_MAX` above 3 fails its boot. `GET /api/v1/system/size-caps` answers the last readings. An ordinary server and the hosted profile have none of these caps.
- Updated dependencies [f569085]
- Updated dependencies [ccb2441]
- Updated dependencies [33a8289]
- Updated dependencies [fb5ca45]
- Updated dependencies [0b27299]
- Updated dependencies [929ccf6]
- Updated dependencies [2039698]
- Updated dependencies [e097143]
- Updated dependencies [4664070]
- Updated dependencies [33a8289]
- Updated dependencies [788da82]
- Updated dependencies [49fc3a6]
- Updated dependencies [109aa85]
- Updated dependencies [899792d]
- Updated dependencies [b537492]
- Updated dependencies [cad4343]
- Updated dependencies [c97cb7c]
- Updated dependencies [872c447]
- Updated dependencies [44432a0]
- Updated dependencies [c2f8dea]
- Updated dependencies [c49a848]
  - @adminium/i18n@0.3.57
  - @adminium/meta@0.3.57
  - @adminium/engine@0.3.57
  - @adminium/adapter-postgres@0.3.57
  - @adminium/adapter-mysql@0.3.57
  - @adminium/adapter-sqlite@0.3.57
  - @adminium/llm@0.3.57
  - @adminium/schema-import@0.3.57
  - @adminium/add-on-contracts@0.3.57
  - @adminium/manifest@0.3.57

## 0.3.56

### Patch Changes

- a800a04: A column set to Picture (or another kind of file) in Studio keeps that choice again, and Studio offers the hint for a column whose name says it holds pictures. 0.3.54 and 0.3.55 replaced the page's own choice with the engine's guess on every read; that change is undone, so a page made before an app said a column holds a file draws the stored file's id until the page is edited.
- @adminium/adapter-mysql@0.3.56
  - @adminium/adapter-postgres@0.3.56
  - @adminium/adapter-sqlite@0.3.56
  - @adminium/add-on-contracts@0.3.56
  - @adminium/engine@0.3.56
  - @adminium/i18n@0.3.56
  - @adminium/llm@0.3.56
  - @adminium/manifest@0.3.56
  - @adminium/meta@0.3.56
  - @adminium/schema-import@0.3.56

## 0.3.55

### Patch Changes

- An add-on update that stopped half way, on a server with a copy of the add-on on each of several databases, is carried on from the Add-ons page: the row offers the newer version while any copy is behind. The say on widening public endpoints (`"publicWider": true`) is refused from someone who may not manage API keys whatever it would widen, an app update finished after it stopped part way asks for it again, and every widening allowed is written to the audit log with why it was asked.
- 9608f49: The Add-ons page says **Update** for a newer version, as the apps do (it said **Upgrade**). An app's Activity names the person who downloaded a version from the catalogue by name, or by e-mail, instead of by their user id.
- 0adb92f: The add-ons that come with Adminium are now 1.0.27. In the Customiser, a shop's editor takes a ready-made design, and a words layer in the shop's own uploaded font, whatever columns the shop's public pages were opened with: a shop set up on an earlier Customiser and updated could refuse every ready-made design. The order is still checked in full when it is placed.
- 9608f49: Updating an app that needs a newer add-on works from the dashboard again. The update's check shows the add-on on an **Add-ons** card with **Update it too** ticked and sends it (before, the update was refused asking for a tick that was never shown). On a server with an add-on copy on each of two databases, **Update** on the Add-ons page now updates every copy in turn, each check naming its database, instead of failing with "installed on 2 databases"; an app's update whose add-on still runs an older version on another database says to update every copy first; and an app's "Update it too" moves the copy on its own database instead of stopping part way.
- 9608f49: An app or add-on update that would let visitors see more through a public endpoint they already use (a column a shop page now reads, say) now asks first. The update's check lists each such endpoint on a **Shows visitors more** card, and **Update** waits until you tick **Allow it**; through the API the update is refused with `PUBLIC_WIDER` unless it sends `"publicWider": true`, and only someone who may manage API keys may allow it. Each widening is written to the audit log. Before, the update went through and quietly left the old endpoint in place, so a release's new public columns never reached an updated server.
- @adminium/adapter-mysql@0.3.55
  - @adminium/adapter-postgres@0.3.55
  - @adminium/adapter-sqlite@0.3.55
  - @adminium/add-on-contracts@0.3.55
  - @adminium/engine@0.3.55
  - @adminium/i18n@0.3.55
  - @adminium/llm@0.3.55
  - @adminium/manifest@0.3.55
  - @adminium/meta@0.3.55
  - @adminium/schema-import@0.3.55

## 0.3.54

### Patch Changes

- 813386c: The add-ons that come with Adminium are now 1.0.26. In the Customiser, a shopper can order a ready-made design again (1.0.24 and 1.0.25 refused every one in the shop), the order-line panel stops reading the shop's set-up again after each save on the dashboard, a words layer kept in a font the shop switched off is no longer refused by the shop's editor, a blank design is named by its kind ("The blank page"), and the Shop settings dialog says its settings cover the shop apps that use this install of the Customiser.
- fdf817a: A connection string must now be for the engine the connection is for: a SQLite string offered for a PostgreSQL or MySQL connection (or the other way round) is refused with a message naming both, when the connection is tested or created and whenever a saved one connects. A host written as a number in another form (`2852039166`, `0xa9fea9fe`, `127.1`, `[::ffff:169.254.169.254]`, `[::1]`) is now read as the address it stands for, so the cloud metadata address is refused in every spelling, and in production so is this machine's own address. The same reading applies to model, webhook and email addresses.
- 7ebf34c: When an add-on is installed on several databases and a screen asks for its kit without saying which copy, the refusal now names each copy's database, as the other routes do, instead of leaving the name empty.
- cbeb02f: A MySQL connection string may carry Prisma's `sslaccept`, `connection_limit` and `pool_timeout` again, so PlanetScale's Prisma string (`?sslaccept=strict`) is accepted and a saved connection that uses one connects as before. None of the three changes where the connection goes.
- f217b18: A column an app marks as a file (a proof's PDF) is shown as the file on a page's list and record, as the form already treated it, instead of the stored file's id as text.
- c16368e: A column switched to "Mask" on a page in Studio stays masked again: after a save the switch no longer turned itself off, and the list and record show the column behind a reveal as before. Only a column an app (or an operator) says holds no personal data is still drawn in clear whatever the page says.
- f50c959: An app whose form narrows a reference picker by a column the picked table does not have (`reference.scope.column`) is now refused when it is checked or installed, naming the table and the column, instead of installing a picker that offers nothing.
- 6ffa3b9: An S3 destination set to the wrong region shows S3's own message again ("PermanentRedirect: The bucket you are attempting to access must be addressed using the specified endpoint"), instead of a bare "answered a redirect".
- 641c7aa: An app's own staff screens now say which copy of the app they are when they call Adminium, so reading the app's automation rules (`staff.rules()`) works when the app is installed on more than one database, instead of being refused as "installed on 2 databases".
- b7c9740: An S3 endpoint or a WebDAV address that points at the cloud metadata service is now refused when the destination is created, edited or tested, and a destination saved with one earlier stops being used. In production, an address on this machine itself (`127.0.0.1`, `localhost`, `[::1]`) is refused too; put the storage service behind its own host name. The desktop app still keeps its storage on this machine, as its databases. A destination given in `ADMINIUM_STORAGE_URL` (or the AWS storage variables) is held to the same rule: one it may not have is not seeded, and the boot says why. For S3 the check covers the address the requests really go to, which is built from the region and the bucket when no endpoint is set.
- 5b05ac5: When an app numbers a column per record (a line's position on its order, a job's place in its order), every update of the app now numbers the rows that have no number yet: each order's lines without one take the next numbers after the largest it holds, in the order they were made, and the numbers already there stay. What is worked out from the number (a line's label) follows. This also reaches lines added by hand under an earlier version, though the update does not change the rule. A document's own series (an invoice's number) is not given out after the fact.
- @adminium/engine@0.3.54
  - @adminium/llm@0.3.54
  - @adminium/adapter-mysql@0.3.54
  - @adminium/adapter-postgres@0.3.54
  - @adminium/adapter-sqlite@0.3.54
  - @adminium/schema-import@0.3.54
  - @adminium/add-on-contracts@0.3.54
  - @adminium/i18n@0.3.54
  - @adminium/manifest@0.3.54
  - @adminium/meta@0.3.54

## 0.3.53

### Patch Changes

- f6c8515: When two apps each hold their own copy of an add-on (a maker's shop and a print shop, each with its Customiser), the add-on's page now opens: the menu lists it once per copy you reach, named by its database, and the page asks its own copy. Asked with no copy named, the refusal counts every copy and names only yours. A page that loads and then stops says what failed instead of blaming the add-on's fingerprint.
- 58e146c: The add-ons that come with Adminium are now 1.0.25. In the Customiser, a line's panel on a shop app's own screens (a maker's studio, a print works' prepress) draws the design instead of saying "Loading" for ever, an order that holds two customised items is taken (each design's new version is labelled by its design), the full editor offers only the base's own fonts and never another app's, each font sample is drawn in its own font, the New base dialog marks the shop's own kind, and an order line's panel reads its set-up once instead of after every save and says when no proof was made yet.
- 195d21e: Two security fixes. A database connection string can no longer send Adminium somewhere other than the host it names: a parameter that changes the host, port or socket (`?host=`, `?port=`, `?socketPath=`), reads a file from the server (`?sslrootcert=`, `?sslcert=`, `?sslkey=`) or changes how the driver behaves (`?flags=`, `?multipleStatements=`) is now refused, naming the parameter to remove, and so is a percent-encoded host. The usual provider parameters still work (`sslmode`, `ssl`, `channel_binding`, `options`, `application_name`, `pgbouncer`, `schema`; for MySQL `ssl`, `charset`, `timezone`). In production a connection string must name a host. An existing connection whose string carries a refused parameter stops connecting until the parameter is removed. And S3 and WebDAV storage no longer follow redirects: an endpoint that answers with a redirect fails its test and every read and write with a message naming where it pointed, so set the destination to the final address.
- 41901c3: An edit form shows a link by its name ("BR-2291"), as a new row's does, instead of its number, and a list's or a record's link chip names the row the way the form's picker does, following the key field its table declares today. A record whose title is a choice shows the choice's word ("The lettering"). A field an app's form marks required is asked for on a new row before anything is sent, with "This field is required." under it. A form's picker can be narrowed by another field of the same form (`reference.scope`, from 0.3.53: an order line among the chosen order's lines).
- 6558e33: A column an app says holds no personal data (a print works' own e-mail and phone) is no longer drawn as "•••" on its record, list and form: the dashboard marks a column personal exactly when the server masks it.
- c20337b: Staff who open only an app's own screens (a print shop's counter, prepress, the press) are now served the add-on code those screens draw, and are no longer handed code they would be refused: the counter's dispatch screen shows "Book a collection" again, and no screen asks for a bundle it gets a 403 for. A screen loads each add-on's code once instead of twice.
- ff2b16d: A stamp may say `notEarlier: true`: when it fires, a date column keeps the later of the date it holds and the new one, so a ready-by told to a customer never moves forward. Needs Adminium 0.3.53.
- 86dd478: An app update that adds a column named like one of its table's states (a proof's `change_asked`) no longer fails its schema change on Postgres and MySQL: the state column's list of allowed values stays on the state column.
- Updated dependencies [41901c3]
- Updated dependencies [ff2b16d]
- Updated dependencies [86dd478]
  - @adminium/manifest@0.3.53
  - @adminium/engine@0.3.53
  - @adminium/llm@0.3.53
  - @adminium/adapter-mysql@0.3.53
  - @adminium/adapter-postgres@0.3.53
  - @adminium/adapter-sqlite@0.3.53
  - @adminium/schema-import@0.3.53
  - @adminium/add-on-contracts@0.3.53
  - @adminium/i18n@0.3.53
  - @adminium/meta@0.3.53

## 0.3.52

### Patch Changes

- 0836f43: The add-ons that come with Adminium are now 1.0.23. In the Customiser, an order line's "Make the proof" waits until the design has loaded, and a proof that would leave out every word and picture the shopper chose is refused. Each shop app's owner sets up only its own app's bases and fonts, and each app's staff read only their own customers' designs. The shop's one-colour line, bleed and safe line are kept in a new "Shop settings" dialog on the set-up page. Every card on "Choose a design" shows its own design, and a base's rounded corners can be cleared.
- 2f17c13: A record page no longer gets a 403 from `GET /api/v1/documents/profiles` for a person without the manifests permission (an app's owner): the route answers everyone signed in, and such a person gets the switched-on mappings they could draw (they read every table the document reads), each by its name only. The record page's Make button now shows for them, as `POST /documents/render` already allowed; setting mappings up stays with `manifests.manage`.
- 9b9cdd6: A link to a row is named by the `keyField` its table declares when that is a name a person reads: a proof's order reads "BR-2276" in its picker and chips, not the customer's name four times over. A key field that is an e-mail address, a phone number, anything personal or secret, or the last digits of a card (anything of four characters or fewer) names nothing, and the link keeps the column it was named by: a customer keyed by their e-mail is still called by their name. The reference picker keeps every row the server found for the words typed, so an order found by its number is listed even when its label is another column, and it asks the server once a query instead of again each time the answer is drawn. A record page's related list makes a new row with the form the table's own page creates with: its designed fields, a column the list leaves out (a proof's note), a choice in the app's words and a file column's upload.
- 7ce7173: The person-data search lists a copy row's files only from the columns the erasure empties: a file in a column it cannot empty (one the database works out itself) stays, and is no longer listed as going. The search, the preview and the erasure now read one rule.
- d163620: `/api/v1/readyz` answers 503 with `checks.packages: "seeding"` until the boot has put the apps and add-ons that come with Adminium in its store, and an app's install check waits for them too: a script that installed an app a few seconds after a first boot was checked against a store still filling, and the install was then refused with "The database changed since this install was checked". When only the app's add-ons moved between the check and the install, the refusal now says so (`details.changed: "add-ons"`) instead of blaming the database. The check's checksum now carries those two parts, so an install checked on an earlier release and sent to this one is refused as a changed database: check it again after the update.
- 872da15: Said here because 0.3.50 and 0.3.51 shipped it without a word. Erasing a person deletes the files their copy rows hold (a proof's picture), and a file such a column held before and let go (a proof made again leaves the first in the bin) when the audit log shows it there; the person-data search, the erase preview and the erase count those files alike. A record page's Edit now opens the form its list edits with (the page's designed form, a choice in its own words), keeps the record's links and line items when it saves or when reading them fails, and holds a locked column even when the page does not show it. A states rule that supersedes earlier rows finds them before the new row is written (a new row is never one of them, whatever key the database gives it), and a supersedes rule saved in Studio is judged as an app's manifest is.
- 38b3cdc: The app check holds an app's floor at Adminium 0.3.51 when its sample ships files that release was the first to add: files in its rows for an add-on (their own `assets`, or a row naming one), and an SVG or a model given to a column of product assets. An app declaring an older floor installed there, and its sample section could not be added.
- b1a3d6e: Someone who opens only an app's own screens (a print shop's counter) may now read `GET /api/v1/add-ons`, and is told only of the add-ons connected to their apps, never their settings' values: a counter's dispatch screen now learns DHL is there and offers "Book a collection". Another app's add-ons, and the other apps an add-on is connected to, stay out of their answer. Where their roles belong to one copy of an app (one database of two), only that copy's attachments are listed.
- Updated dependencies [9b9cdd6]
- Updated dependencies [38b3cdc]
  - @adminium/engine@0.3.52
  - @adminium/manifest@0.3.52
  - @adminium/llm@0.3.52
  - @adminium/adapter-mysql@0.3.52
  - @adminium/adapter-postgres@0.3.52
  - @adminium/adapter-sqlite@0.3.52
  - @adminium/schema-import@0.3.52
  - @adminium/add-on-contracts@0.3.52
  - @adminium/i18n@0.3.52
  - @adminium/meta@0.3.52

## 0.3.51

### Patch Changes

- 66f55a5: The add-ons that come with Adminium are now 1.0.22: a shop's 3D model in the Customiser (a kit assembled, a printed piece's preview) is seen from above, as it stands, and a printed piece is drawn in the plastic the shopper chose.
- 73c6577: An app's sample rows for an add-on can ship their own files (`assets` and `{"@asset": …}`, as the app's own sample file does), including 3D models (`.glb`, `.stl`, `.3mf`) and SVG pieces for a column of one product asset that takes their kind; the files are checked against their sha256 and leave with the rows. Each is held to what an upload of it is held to: an SVG is cleaned (one the cleaner refuses refuses the sample), a model is read whole and refused when it is not the kind its name says, and both keep to the public cap of their kind; `adminium app check` says the same.
- Updated dependencies [73c6577]
  - @adminium/manifest@0.3.51
  - @adminium/adapter-mysql@0.3.51
  - @adminium/adapter-postgres@0.3.51
  - @adminium/adapter-sqlite@0.3.51
  - @adminium/add-on-contracts@0.3.51
  - @adminium/engine@0.3.51
  - @adminium/i18n@0.3.51
  - @adminium/llm@0.3.51
  - @adminium/meta@0.3.51
  - @adminium/schema-import@0.3.51

## 0.3.50

### Patch Changes

- 856332f: A test server can widen every request limit with `ADMINIUM_RATE_LIMIT_SCALE` (a whole number from 1 to 1000): the API's per-person and per-address budgets and the public API's are multiplied by it, so a browser suite that drives one server as a few people no longer spends most of its time waiting for a person's minute to end. Unset, nothing changes. It is ignored when `NODE_ENV` is `production`, and the boot log says whether it applied.
- 0b822d1: The add-ons that come with Adminium are now 1.0.21: an app's role can be given everything the Customiser's set-up page reads and writes, the set-up adds the starter fonts' files itself, a proof shows a one-colour logo as the laser cuts it, the order-line panel names each part of the design's layout once, and Holiday Calendars' picker starts on the shop's own country. The retired Live Personalizer and Design Studio stay in the set for the shops that have them, and the Add-ons page no longer offers them for a new attach. Staff on an app's own screens can read the server's name and logo, and a table page opens on its own stored sort.
- e56d7e6: A frame imported from Figma now brings its own pictures. The Designer starts each picture spot with the design's picture, and no longer asks whether to choose pictures now or use placeholders. Fetching them uses none of a Figma seat's 20 reads a month.
- 7b0dda7: A new row can move the earlier rows of its table that share one of its links: `"supersedes": { "by": "<link>", "from": [<states>], "to": "<state>" }` under `states` (Adminium 0.3.50). A proof sent again for an order line moves the line's earlier proof still waiting, or with a change asked, to superseded, whichever door made the new one: a staff screen, the data API, a save of several rows, a guest's write, a rule or a project's code. Each earlier row moves by the table's own listed move, in the same write as the new row: a refused move refuses the create, and two rows made for one line at the same moment take their turns. Importing rows and sample data keep the state each row was in.
- Updated dependencies [7b0dda7]
  - @adminium/manifest@0.3.50
  - @adminium/meta@0.3.50
  - @adminium/adapter-mysql@0.3.50
  - @adminium/adapter-postgres@0.3.50
  - @adminium/adapter-sqlite@0.3.50
  - @adminium/add-on-contracts@0.3.50
  - @adminium/engine@0.3.50
  - @adminium/i18n@0.3.50
  - @adminium/llm@0.3.50
  - @adminium/schema-import@0.3.50

## 0.3.49

### Patch Changes

- b856b25: The same app or add-on can be installed once per database. Each copy has its own row, roles, settings, outbox, templates, keys, document profiles and rules, and a request says which copy it means (`X-Adminium-Install`, `?connectionId=` or a `key~slug` address); with several copies and nothing said, the answer is `409 APP_INSTALL_AMBIGUOUS`. The first copy keeps the plain addresses; a later one gets an address from its database's name. When the first copy is uninstalled, its plain address says where the app is now ("installed on kiln", `410 APP_ADDRESS_RETIRED`) and is taken again only by an install that asks for it (`bareAddress: true`). One version runs on a server: copies are updated one at a time, each with its own review. An add-on declares `addOn.scope: "server"` to stay once per server, and a side declares `frontends[].instances` to open for every copy. A legacy instance can be made an install of its own in one reviewed step (`/apps/:key/instances/:slug/adopt`), which copies its settings and grants its staff screens to the roles that opened the first copy's.
  
  Databases can be grouped into workspaces (`/workspaces`), many-to-many, with the server's view (`ui.workspaceView`) and each person's last workspace; list routes take `?workspaceId=` to narrow, and the bootstrap lists the workspaces a person can see.
  
  Installing and updating are stricter. An update that stops after its version moved is finished by running it again, its pages, rules, roles, mails, documents, keys and starting rows included. An upload says where a file goes (`install`, `update`, `install-another`); an older version, or a self-made app of another lineage under the same key, is refused. `existing: "use"` installs onto the tables already there with no change to any of them, and refuses one it would have to change (`EXISTING_TABLE_UNUSABLE`). A self-made app's file is not installed back onto the database it was saved from (`SAVED_FROM_HERE`), and its review shows where it was made, what the owner fills in after the install, and the parts it carries. A suggested add-on that cannot be had never stops an install. A self-made app may give a table its real `name` and, on Postgres, its `schema`. Each needs Adminium 0.3.49.
- c68b49c: An app saved from your own database keeps its columns' own names, such as `orderDate`, `Order Total` or `driver-name`. The new server creates them under the same names, and pages, views, roles' column limits, rules, public access and rows all name them the same way. A name the file cannot hold, such as one with a dot, is a question in Check. Apps from adminium.dev and add-ons keep snake_case names. Installing such a file needs Adminium 0.3.49 or newer.
- c68b49c: An app file can carry the server's look and words: the logo and colours, which languages are on, changed wording, edited system emails and a few plain settings, never a setting that holds a secret. It is left out unless ticked when saving. On the new server it is applied only when someone who manages server settings ticks Also apply the look and languages, with each edited email's links ticked one by one, all in one step. The app's page then says what it changed, and Undo puts back what was there before, leaving alone anything someone changed since.
- c68b49c: An app you made in a project folder has a Download button on Hosted apps and on the Designer's home. It packs the app at a version no lower than its folder's, and shows the file's fingerprint. The file now carries the screens' source, without build settings, scripts or hidden files, and `adminium app pack` does the same. On another project server, Make it editable here on the app's page copies that source into the project so the Designer can change it; from then on the app comes from that folder.
- Installing an app checks more of what it would send out. A system email (password reset, sign-in code) may not carry its link or code to another host, ticked or not, and may not set a `<base>`; the install review shows which placeholders ride to each host. A rule that mails a column whose value the file chose itself (a default, a copy, seeded or sample rows) arrives switched off like other rules that send data out. An add-on step's person (`@link:…`) is no longer read as an email address. Save as app no longer stops on someone else's personal view, keeps to the tables and views the saver owns, refuses a download only for real secrets, and words every refusal in your language. The add-ons list shows a copy only to people who reach its database, "Install the rest" checks every copy before moving any, and public endpoint names clash whatever their letter case.
- c68b49c: Installing an app file someone saved shows a fuller review: where and when it was made, a check against the fingerprint shown when it was saved (a mismatch keeps Install off), Use the existing tables to install onto tables already there with no change to them, a choice for each page whose address is taken, the rules that send data out (they arrive switched off and empty), and the list of things to fill in after installing. That list stays on the app's page, ticked off as each is done, with Upload a newer version in place of Update. A file saved from the database you are installing onto, an older version, or a different app under the same key is refused in a plain sentence. An update that stops part way says where, and Finish the update completes it, even after a reload. The upload no longer asks for a fingerprint up front: paste it on the review instead.
- b856b25: An app's manifest can describe more of a hand-built dashboard. Every app may use: a `time` column (`time` on Postgres and MySQL, kept as text by SQLite) and a decimal's `precision` beside its `scale` (`decimal(10,2)`); a column's `hidden` mark and `yesNo` on an int column; a link column's `relation` — its `label`, `remove` (the database keeps the foreign key, Adminium does not show the link) or `constraint: false` (no foreign key is made, and Adminium links the column itself); a table's `exclude` and `switchedOff` (postings and the price rule kept off), and `existingCustomers` on a people table, which an install never switches on and says so; an answer's `description` in an option list; and an email template's `kind` (`campaign`), `category`, `brand` and `attachments`, files of the package kept in the Files library and let go when no mail names them. The marks are the app's rules: an update changes those nobody changed, and the uninstall takes them back. A self-made app (`publisher: local`) may also carry `provenance`, kept with the app, and a page's `envelope` and `views`: the install makes the page the target's own (its tables found by ref, its column facts read from the target's database, stamped untouched) and writes the views as shared ones. A page address another page already has on that database is a choice on the review (replace one nobody edited, move the one there, or skip the app's), never a silent skip. Each needs Adminium 0.3.49.
- c68b49c: Save as app turns what you built on one database into an app file of your own. Start it from Hosted apps or from a connection's card: the quick save takes everything on the database in one press, and More choices lets you pick what goes in, which rows travel as starting or sample rows, and the app's name, key, version and icon. Before anything is written, Check lists what blocks saving (a secret of this server found in the file, named but never shown), what needs a choice, what the new owner fills in after installing, and what is only for your information. People, secrets and history never go in. The download shows the file's fingerprint, and Saved from here keeps every version you saved, with Download again and Save a newer version. `adminium app save` does the same from the command line. Saving needs the right to install apps, and rows, personal values, other people's files and the server's look each need their own right.
- c68b49c: Email templates, campaigns and report layouts can be shown in chosen workspaces only. Shown in, at the end of the email editor's Brand & sender panel and the report builder's header panel, lists the item in all workspaces (the default) or only the ones you tick, and the lists gain a Shown in column and a workspace filter. It narrows lists and pickers, never sending: a rule that already uses a template keeps sending it. Deleting a workspace lists the items shown there alone, and they stay listed nowhere rather than everywhere. Invoice layouts take the same setting through the API.
- c68b49c: Save workspace puts one app per database of a workspace into a single file, with one review of every app's choices and a fingerprint for the file and each app inside. Uploading it opens one review: choose a database for each app, create or add to a workspace (for people who manage connections), and unfold each app's own review. A newer app in the file updates every copy already installed. An app that is refused does not stop the others, and an install that stops part way waits on Hosted apps with Install the rest, even after a reload. `adminium workspace list` and `adminium workspace save` do the saving from the command line. A workspace file holds up to eight apps and 128 MB, and an older Adminium refuses it with the version it needs.
- c68b49c: Each workspace can have its own mail sender: a name, a From address, a reply-to and a postal address. Mail about a record (a rule's email, an app's outbox, a document, a campaign to a table's people, an invoice's pay link, a form or booking confirmation) goes from the sender of its database's workspace, and a database in several workspaces uses the first one. Marketing mail prints that sender's postal address, and is signed for its domain when the server holds that domain's key. Sign-in links, invitations and other system mail still go from the server's sender. A template can name who it always goes as with Send as. The From address must be one the server's mail settings can already send for, and the form lists which. The do-not-email list stays one for the whole server: someone who unsubscribes from one business hears from none.
- c68b49c: Workspaces group a server's databases, one per team or business, and the menu follows them. An administrator chooses one view for everyone: All in one menu, with a folding block per workspace, or One at a time, with a switcher at the top. Each tab keeps its own current workspace, a link to another business's page switches it, and databases in no workspace show under Other databases. Library pages such as automations, files, exports and the audit log follow the view, with a workspace filter and chips. Workspaces are managed on Data connections: create, rename, reorder and delete them, and choose each connection's workspaces. A server with no workspace looks exactly as before. A workspace organises the menu and is not a security wall: roles still decide who sees what, a database shared by two workspaces shows both to whoever reaches it, and server-wide rights reach every business.
- Updated dependencies [b856b25]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies
- Updated dependencies [c68b49c]
- Updated dependencies [b856b25]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
  - @adminium/manifest@0.3.49
  - @adminium/meta@0.3.49
  - @adminium/add-on-contracts@0.3.49
  - @adminium/i18n@0.3.49
  - @adminium/engine@0.3.49
  - @adminium/llm@0.3.49
  - @adminium/adapter-mysql@0.3.49
  - @adminium/adapter-postgres@0.3.49
  - @adminium/adapter-sqlite@0.3.49
  - @adminium/schema-import@0.3.49

## 0.3.48

### Patch Changes

- 5cbbec4: The assistant can point a shop owner who may erase their customers at the privacy page.
- 102e71f: The add-ons that come with Adminium are now 1.0.19: an app's own roles can make Customiser proofs and production files, the starter fonts make files out of the box, and DHL quotes in the shop's currency.
- @adminium/adapter-mysql@0.3.48
  - @adminium/adapter-postgres@0.3.48
  - @adminium/adapter-sqlite@0.3.48
  - @adminium/add-on-contracts@0.3.48
  - @adminium/engine@0.3.48
  - @adminium/i18n@0.3.48
  - @adminium/llm@0.3.48
  - @adminium/manifest@0.3.48
  - @adminium/meta@0.3.48
  - @adminium/schema-import@0.3.48

## 0.3.47

### Patch Changes

- f50a15a: A list column that links to a row of an add-on's table (a closure's public holiday) shows that row's name instead of its number.
- 7435239: An add-on made only for certain apps (a design kit that names the shops it serves) now has its pages on the dashboard while one of those apps has it switched on, for Super Admin and for a role that holds the page's permission. A screens-only role that holds it can fetch the files shipped beside the page, such as the starter fonts a design panel draws with.
- e6eb955: An add-on's own settings control (Holiday Calendars' closed-days picker) is drawn in its settings form, in place of the raw JSON box. Someone whose app role keeps an add-on's settings, without managing add-ons, finds a row for it in the rail's Library group that opens those settings.
- f50a15a: A column an app makes a file column (a proof's picture) is an upload field in the new and edit forms, and the record page shows and edits every column of the row, not only those its list shows.
- 3e9c3b7: An app's e-mail whose template names no brand now carries the business's own name in its header band (the app's settings row, as the footer does), with no Adminium mark in front of it; the workspace logo still shows when one is set. Adminium's own e-mails are unchanged.
- 987ff51: An app's role may now read an add-on table's personal columns (`read_pii`) and remove its rows (`delete`) through `roles[].tables`, and hold up to twenty-four such grants (more than twelve needs Adminium 0.3.47 in the manifest's floor). An add-on may let apps' roles add rows and change its own columns on a table its ledger writes (`appGrants`), never a column the ledger writes and never a remove there. The install check says each.
- 987ff51: An app's role may now find, download and erase a person's data (`privacy:@:people`, the new `system:privacy:people`), so a shop's owner answers a customer's request without being the Super Admin. The privacy page opens on "A person's data" alone for such a role, the install check names the roles that hold it, and a screens-only role is refused it.
- 75a1829: Finding, downloading and erasing a person now follows an app's link into an add-on's table as the app's manifest declares it (`rules.addOnLink`), not only a database foreign key. On a database where that link has none and the schema holds no guess at it (a SQLite shop), a customer's design versions and their files were missed: their words survived the erasure, their proof and production files stayed and were still served, and the preview counted too few files. The search, the preview and the erasure now reach them alike.
- a9fefa4: On a table an add-on's ledger writes, an app's role that may add rows is never given a column the ledger keeps: one its code sets on the rows it changes (a hold's or a design's state), or the link to the receipt of a posting's row (`receipt_id`), which would pass a role's row off as a posting's. The add-on's `appGrants.creatable` naming one is refused, and a grant is cut to fit whatever the add-on lists. The columns a posting fills on the rows the ledger adds (a proof version's words) may still be given to a row the role adds, and `appGrants.writable` may no longer name `receipt_id` either.
- 4d5f5b8: An app's records page may name the columns its list opens on (`config.columns`, up to eight, in order). The install shows those first and keeps every other column of the table hidden in the page's column settings, ready to switch on, so a list no longer opens on whatever the generator ranked highest (rate-card prices before the order and its stage).
- bf16d38: An app's role holding `privacy:@:people` (a shop's owner) now finds, downloads and erases a person only in the apps whose roles give it to them: those apps' people, the copies they declare and the add-on rows those reach, the consent rows and what Adminium keeps about those rows. Another app's people on the same server, the do-not-email list, a forms add-on's answers and stores that only name the address are left to whoever manages privacy for the whole workspace. An address that belongs to a staff account is refused with a sentence of its own, so erasing it can never rewrite the audit log. Holders of the full privacy right are unchanged.
- 556f1e6: A screens-only app role can no longer take the right to find and erase people's data by cloning a role that holds it; the install check refuses it by name, as it does when the role names it itself.
- 556f1e6: An app update that gives one of its roles the right to find and erase people's data (`privacy:@:people`), or an add-on's shared settings, which the running version's role did not have now asks first: the update's check marks each such grant, the update dialog shows it, and the update is refused (`ROLE_GRANTS_ADDED`) unless it is allowed.
- 070ddae: On a SQLite database, a widget's list, its one record and a live list's first rows now carry each time as the moment it names, as the grid does, so a reader in another time zone sees the same hour in both.
- Updated dependencies [987ff51]
- Updated dependencies [987ff51]
- Updated dependencies [a9fefa4]
- Updated dependencies [4d5f5b8]
- Updated dependencies [e04d12d]
- Updated dependencies [ffa8fd3]
- Updated dependencies [bf16d38]
  - @adminium/manifest@0.3.47
  - @adminium/meta@0.3.47
  - @adminium/adapter-postgres@0.3.47
  - @adminium/engine@0.3.47
  - @adminium/llm@0.3.47
  - @adminium/adapter-mysql@0.3.47
  - @adminium/adapter-sqlite@0.3.47
  - @adminium/schema-import@0.3.47
  - @adminium/add-on-contracts@0.3.47
  - @adminium/i18n@0.3.47

## 0.3.46

### Patch Changes

- 9e1b7be: The add-ons that come with Adminium are now 1.0.18: Holiday calendars installs its holidays again.
- @adminium/adapter-mysql@0.3.46
  - @adminium/adapter-postgres@0.3.46
  - @adminium/adapter-sqlite@0.3.46
  - @adminium/add-on-contracts@0.3.46
  - @adminium/engine@0.3.46
  - @adminium/i18n@0.3.46
  - @adminium/llm@0.3.46
  - @adminium/manifest@0.3.46
  - @adminium/meta@0.3.46
  - @adminium/schema-import@0.3.46

## 0.3.45

### Patch Changes

- e376122: The add-ons that come with Adminium are now version 1.0.17, with Holiday calendars' England and Wales bank holidays.
- 10eb1e5: An app's email may show the picture a row keeps in a file column: `email.image` with `fileId: "{{job.photo}}"`, the whole value, for a row one of the outbox's links reads. The manifest refuses anything else: a placeholder beside other text, a row the message does not read, a column that is no file column of pictures, and a secret, personal or withheld one. Each message checks the file against that row before it is queued (an upload the row has claimed, not in the bin, a png, jpeg, gif or webp of at most 2 MB); only a file that passes travels with it, as an inline image weighed again at delivery. One that does not is left out, or, with `"required": true`, the message is not sent and says why. Needs Adminium 0.3.45.
- f8840a8: `evaluateFormula` takes what a formula column keeps of its value as a fourth argument, and `formulaKeepOf(column)` reads it from a manifest column: its `normalize` rule, applied first, then for a join the column's length, cut there. An app's demo that passes it shows the value the server stores (a joined address key kept as a code). `normalizedText(how, text)` is the one `normalize` rule: the server keeps typed values, worked-out values, typed codes and addresses through it.
- d4944a3: A formula column with a `normalize` rule keeps the value it works out the way the rule says, as a typed value is: a join over a postcode and an address line kept as a code is `SL71BT12QUAYSTREET` however the address is typed. It is kept so on a create, an edit, a total that works it out again and an update that fills it for the rows already there, before the row meets its unique key. Before, only a join over a running number was kept so, and the same address typed in another case made a second key past a `unique` one.
- 3e21729: A MySQL database that already keeps an index over an expression (`CREATE UNIQUE INDEX … ON customers ((lower(email)))`) no longer stops an install at its writers stage with `APP_INSTALL_INCOMPLETE`. The index was read as a unique key over no column, which a stored schema refuses; it is now read with its expression, as Postgres reads one, and never as a set of columns kept unique. The index itself is left exactly as it is. Install again to finish an install that stopped this way.
- 854987e: `GET /api/v1/apps/<key>/sample-data` (and an add-on's) answers `loaded: true` only once the add has finished. While the add is queued or running it answers `loaded: false`, however many rows are in: an app's add writes its own rows first and the samples of the add-ons added with it after, so a reader that took the first rows for the whole went on before the add-ons' rows were in.
- bb0efca: Someone who opens only their app's screens may load a record panel of an add-on connected to their app (`GET /api/v1/add-ons/<add-on>/panels/<panel>/bundle`: a design kit's panel on an order line). It was refused with `APP_SCREENS_ONLY`. The route still serves the code only for a row they reach, with a grant on the panel's table and the panel's own permission; an add-on none of their apps uses stays refused.
- Updated dependencies [10eb1e5]
- Updated dependencies [f8840a8]
- Updated dependencies [3e21729]
  - @adminium/manifest@0.3.45
  - @adminium/adapter-mysql@0.3.45
  - @adminium/adapter-postgres@0.3.45
  - @adminium/adapter-sqlite@0.3.45
  - @adminium/add-on-contracts@0.3.45
  - @adminium/engine@0.3.45
  - @adminium/i18n@0.3.45
  - @adminium/llm@0.3.45
  - @adminium/meta@0.3.45
  - @adminium/schema-import@0.3.45

## 0.3.44

### Patch Changes

- 4bb04c1: An add-on's page may fetch a font, a picture or a licence shipped beside its code, from `/api/v1/add-ons/<key>/pages/<ref>/files/<path>`: only from the code's own folder or below it, only those kinds of file (never a script), behind the page's own permission, and only bytes verified when the package was unpacked. An SVG is served sandboxed, so opened on its own it runs nothing.
- 908cee9: An agreement may compare how many characters a text holds with a number: `{ "column": "lettering", "length": true, "lte": { "via": "product_id", "column": "lettering_limit" } }` holds an order line's lettering to its product's limit. A line over it is refused as `too-long` on the column, on a save and a quote alike; characters are counted as a person counts them, and a product with no limit sets none. Needs `minAdminiumVersion` 0.3.44.
- e9266bc: The add-ons that come with Adminium are now version 1.0.16, and they include the Customiser: the shop's set-up and the customer's editor for made-to-order products, with its design check trusted on every install.
- 181453c: A person's copy on an add-on's table may reach one or two links further into the add-on with `from`, so erasing a customer reaches their design's versions and each version's files: `{ "addOn": "customiser", "table": "design_versions", "column": "values", "holds": "details", "via": "order_lines.design_id", "from": ["design_id"] }`. The search finds and exports those rows, and the erasure blanks them. A copy column that holds files is emptied and the files it named are deleted with the person, and counted in the preview. Needs `minAdminiumVersion` 0.3.44.
- f820b2d: The manifest check refuses a page form field whose control the form does not have (`"control": "file"`, which the install refused as an unreadable form), naming the field and the controls it may take. A file column names no control and gets its own.
- 5d2b301: A formula that reads a running number, or the text written from one (an order's number as it is typed, `number_code`: a join over `number`, kept as a code), is worked out again on the number the row takes — at the INSERT for a number without gaps, when it is claimed for a counted one — and kept as its column's `normalize` says. It stayed empty before, so a lookup on it (a problem report's order, by the number typed) found nothing.
- f820b2d: Installing a prefixed app with an add-on it requires, on a database that already holds tables of the plain names the app declares (a shop's own `products`, `orders`, `customers`), keeps the app's prefix when its plan is read again after the add-on goes in: the app makes its own tables beside them and leaves theirs alone, where it stopped at the add-ons step before.
- 230b65b: A staff create may carry a row below it that takes a resource for a time (a table with `occupies` or a booking rule): a batch with its machine booking and the stock it takes, made as one write. The row is placed under its resource's lock, named with the write's other locks, and judged inside the write: a time that is taken refuses the whole write with `BOOKING_TAKEN`, naming the row, and nothing is written. A quote of such a write, a guest's, and a row whose resource or time only a fill gives are still refused one at a time.
- 12aeb03: A public quote fills in, for itself alone, a column another column asks for (`requiredWhen`: a delivered order's address) when the values sent ask for it, as it fills an entry's required details: a delivered basket is priced before its address is typed, where it was refused `400 PUBLIC_WRITE_REFUSED` (`required`). The save still refuses the order without it.
- 7f95541: An app's role may be given a page or a record panel of an add-on the app requires or suggests, as `page:@<id>:view` (`page:@customiser-line:view`), so a shop's own staff role sees the Customiser's panel without the Customiser's own role. The grant follows the role's `tables` on that add-on: given while the add-on is here for the app, taken back when it is switched off or uninstalled, given again when it is back, and kept away once the owner takes it away. The install's check refuses an id the add-on has neither as a page nor as a panel. Needs `minAdminiumVersion` 0.3.44.
- f820b2d: Someone who opens only an app's own screens may copy a file they can read into a file column of a table their role creates or changes rows of (`POST /api/v1/files/<id>/copy`), judged by that table's own rights as it is for everyone else, where it was refused as a dashboard route before.
- f820b2d: A working-day stamp whose days (or moment) is a formula of the row, or that fires when one changes, is worked out once the formulas are: a print job's ready-by counted in its standard or express days plus a day for each change asked is filled on the create, moved by a change, and counted again when a proof asked to change, or approved, moves the total its formula reads; a total above it that reads the ready-by (the order's newest) follows.
- Updated dependencies [908cee9]
- Updated dependencies [181453c]
- Updated dependencies [f820b2d]
- Updated dependencies [7f95541]
  - @adminium/manifest@0.3.44
  - @adminium/adapter-mysql@0.3.44
  - @adminium/adapter-postgres@0.3.44
  - @adminium/adapter-sqlite@0.3.44
  - @adminium/add-on-contracts@0.3.44
  - @adminium/engine@0.3.44
  - @adminium/i18n@0.3.44
  - @adminium/llm@0.3.44
  - @adminium/meta@0.3.44
  - @adminium/schema-import@0.3.44

## 0.3.43

### Patch Changes

- eaf2012: An app binds an add-on from its own side: a table with a link column into one of the add-on's tables (`addOnLink`) is one of the add-on's hosts, listed to its pages (`via: "link"`) and shown its record tabs. An add-on at `minAdminiumVersion` 0.3.43 or later names only its own tables in a foreign key's `references`; an older one keeps pointing at the database's tables. An add-on installed with plain table names before its tables were recorded is refused an update to a version under its own prefix (`409` `ADD_ON_BARE_TABLES`, naming the tables), so no rows are left behind beside new empty tables.
- eaf2012: What an app needs to let its shoppers use an add-on's screens. An add-on's public entry may say `appColumn`: through each attached app's key it reads only that app's rows, a create stores that app's key whatever the browser sends, and a change never moves it; a key no app made serves nothing of it. A person's copy may sit on a table of an add-on the app requires (`people[].copies[]` with `addOn`, reached through the app's own link as `"table.column"`), and is found, exported and blanked with them. An add-on's table may `expire` its rows some days after a moment of theirs unless a column holds a value; the server lets them go daily, their files to the bin, keeping any row an app's link still names. The content policy lets a page fetch its own `blob:` URLs, as a 3D viewer on an app's customer side does.
- 3abe64d: A link into an add-on's table (`addOnLink`) is no longer refused as "a foreign key already" because the server guessed a link from the column's name: a shop's `order_lines.design_id` beside the add-on's `customiser_designs`. Only a foreign key the database keeps, or one a person or an app declared, stops a column linking into an add-on's table.
- a1764b6: A mail about a row never keeps it from expiring. When a row of an add-on's table with `expire` goes (a design never ordered, 90 days after its last change), every outbox message that names it lets go of it in the same transaction: a message already sent stays in the log as it was sent, naming no row, and one not yet sent is skipped, never sent. The same holds for every other removal of such a row made through Adminium. An expired row's own file columns now go to the bin with it.
- 7821774: A shopper may delete their own saved draft through its own link. An add-on's own link entry (`claim.own: true`) may also hold `DELETE`, held to the same `writableWhen` states as its change, so an ordered design is never removed by its shopper; the removal asks no reason, reaches no row but the link's own, and sends the row's files to the bin as a staff delete does. `DELETE` on any other manifest entry is refused. A public removal through a hand-made key is now held to its endpoint's `writable_when` too, and sends the row's files to the bin.
- c650f7c: A shopper who saves a design and comes back changes the same design. An add-on's link key may open a row as the row's own link (`claim.own: true`): it reads the row and changes it in place (`PATCH`), through the columns its entry names and only while the row holds a value its `writableWhen` lists, so an ordered design is never changed by its shopper. A create through an app's key answers such a link once (`shareLink`), with a session already open on the add-on's key. An add-on's entry on each app's key may be read by whoever that app signed in (`level`), opening one row by its own code (`unlockBy` with `self`): a guest who found their order opens each line's design by the code the line holds. A person's copy may hold other details of theirs (`holds: "details"`), in a `text` or `json` column: a design's words are found, downloaded as they are held on every engine, and erased with them.
- 5ad24d8: An add-on's own page puts a file into a file column of one of its own rows: `useUpload(table, column)` in the data kit uploads the bytes through the files route, judged by the column's rule as a record form's upload is, then saves the row with the file, which is when the file becomes the row's; a file whose save is refused is thrown away at once. The upload's reply for an SVG says what the cleaner took out of it (`removed`: `<script>`, `onload`, `inkscape:*` for all of an editor's notes), so a page can say "We removed …". An add-on page reads the price an app keeps for one of its rows on the app's own table that links to it, with the reader's own grant: documented in the add-on guide.
- 7296807: A shop's product assets: a file column may take a cleaned SVG (`svg`, kept only as Adminium writes it again from its own tree, with no script, event handler, outside link or foreign namespace), 3D models (`glb`, `stl`, `3mf`) and web fonts (`woff2`), each read whole as it is uploaded and refused when it is not what it says (a GLB pointing outside itself or needing Draco or meshopt, a zip renamed 3MF, a 3MF declaring more than it may unpack). A public entry's new `assets` list serves such columns to every visitor's browser at `GET /api/v1/public/assets/…`, on the pictures route's terms, each kind held to its own size (a model 30 MiB, a font or an SVG 2 MiB). `assetUrls` in the public client builds their addresses.
- 9701769: A column rule `band` fills a link with the band a number of the row falls in: of the band table's rows within `scope` whose `min` is at most `value`, the one with the greatest `min` (a line's quantity among its product's price breaks; an order's weight among the delivery bands). No row leaves the link empty; past the picked row's `max` the write is refused (`out-of-range` on the number's column, `PUBLIC_WRITE_REFUSED` with that reason through the public API) or, with `over: "empty"`, the link is left empty. A number the write sets is placed before the copies that read through the link; a formula of the row after the formulas; a total of child rows in the parent's settle, so the delivery price follows the order's weight on a create with lines, a line added or removed, and a quote. Only Adminium writes the link.
- 5af80f8: A read that opens one row by its own code (`unlockBy` with `self`), by a session the app signed in, may show the personal columns it selects when the code is 16 characters long: 80 bits of secret, as hard to find by trying as a shared link's. A shorter code, or a code of another row that unlocks this one, still shows none, and an entry that selects a personal column there is refused where it is written.
- 2d354c5: A formula may round up or down: `{ "ceil": a }` and `{ "floor": a }`, or with places (`[a, places]`, 0–4), beside `round`, worked out on the exact value (`ceil(-1.5)` is `-1`, `floor(-1.5)` is `-2`, `2.000` stays `2`). A print job's sheets are `{ "ceil": { "div": ["qty", "per_sheet"] } }`. An operator's formula rule takes them too.
- 342b923: A guest may upload a file into an app's file column: the column's file rule says what a guest may send (`upload: { kinds, maxBytes, maxCount }`, kinds from `jpg`, `png`, `pdf`, `text`, `tiff`) and a public entry that writes the column lists it in `uploads`, on the entry or on a level of its child rows. The page sends the file to `POST /api/v1/public/uploads?ref&column&name` (the body the file; one proof of work a file unless the guest is signed in to the entry), and the guest's next create or signed-in change names the upload's id in the column. Once that write is saved the file is the row's own, as a staff upload is: staff open it, the guest reads it through `GET /public/files`, it goes to the bin with the row and an erasure removes it. A write that does not stand lets the file wait again (a day for a column's file, two hours for a form's), and a write stopped between its save and the file's adoption is mended by the uploads sweep. File columns take files up to 100 MiB (`files.maxBytes` still holds every upload) and `tiff`, kept and handed back only as a download: only PNG, JPEG, WebP, GIF and PDF open inline on the public side. Strangers' uploads count only files waiting to be attached, in two pools (`publicUploads.columnsShare`, half each by default), with a daily bytes cap per network address (`publicUploads.perAddressDailyBytes`, 500 MB); the owner's notice names the full pool. The public client sends one with `upload(ref, column, file)`.
- 3ea2cb8: A column's `role` stamps it, whatever it is called. A `timestamptz` or `date` column whose role is `created_at` is filled with the moment its row is made, and one whose role is `updated_at` with the moment of every change too, through every door: the desk, a guest's create, a change through a link. Before, only the names `created_at` and `updated_at` were stamped, and an `updated_at` the database gave a default was not stamped on a change. In a table that gives a role, another column whose name alone says the same moment is left as written; a table with no roles is stamped by its columns' names, as before.
- 86a86dc: A stamp may write a date so many working days on: `set: { addWorkingDays: { from, days, map?, weekdays, cutoff?, closures? } }`. The order is received on the venue's day of `from` (`now`, or a date or moment of the row) when that is a working day before the cut-off, else on the next working day; the date is the `days`-th working day after it. The working week and the cut-off are stated, or name one of the app's own `string` settings (a saved value nobody can read falls back to the declared default; with none the write is refused `unreadable-setting`, never counted in calendar days). A closures table's active rows are read in the write itself, so a quote gives the date the save stores. More than 400 working days is refused `out-of-range`. Studio's column inspector names the rule.
- Updated dependencies [eaf2012]
- Updated dependencies [eaf2012]
- Updated dependencies [7821774]
- Updated dependencies [c650f7c]
- Updated dependencies [5ad24d8]
- Updated dependencies [7296807]
- Updated dependencies [9701769]
- Updated dependencies [2d354c5]
- Updated dependencies [342b923]
- Updated dependencies [86a86dc]
  - @adminium/manifest@0.3.43
  - @adminium/add-on-contracts@0.3.43
  - @adminium/meta@0.3.43
  - @adminium/i18n@0.3.43
  - @adminium/engine@0.3.43
  - @adminium/llm@0.3.43
  - @adminium/adapter-mysql@0.3.43
  - @adminium/adapter-postgres@0.3.43
  - @adminium/adapter-sqlite@0.3.43
  - @adminium/schema-import@0.3.43

## 0.3.42

### Patch Changes

- 0a214d7: The add-ons that come with Adminium are now version 1.0.15, and they include Forms & surveys: forms and surveys whose pages Adminium draws for strangers, with answers, results and survey invitations.
- 599d1f5: A form's "becomes" may name its table by the stored name `<app>:<table>` as well as by this database's table id, so a sample file can ship a survey whose answers fill an app's table. The answer door finds the table either way.
- d21c391: An app's service mail that names a consent purpose (a survey invitation, an asked-for brochure) now skips an address on the do-not-email list, as marketing mail does, when it is queued and again at the hand-over. A receipt or other service mail with no purpose still goes.
- 170a7a3: A survey invitation sent as marketing mail is judged on the person it names (their own row's yes to surveys, and whether they count as an existing customer), not on the invitation row. A yes recorded by address still counts.
- Updated dependencies [2b31457]
- Updated dependencies [d21c391]
  - @adminium/i18n@0.3.42
  - @adminium/manifest@0.3.42
  - @adminium/engine@0.3.42
  - @adminium/llm@0.3.42
  - @adminium/adapter-mysql@0.3.42
  - @adminium/adapter-postgres@0.3.42
  - @adminium/adapter-sqlite@0.3.42
  - @adminium/schema-import@0.3.42
  - @adminium/add-on-contracts@0.3.42
  - @adminium/meta@0.3.42

## 0.3.41

### Patch Changes

- f8d7a28: An add-on's step can be about a person (from Adminium 0.3.41). An input of kind `person` is whose row of a people table the step is about: the rule's record itself where an app declares its table as people (`@record`), or the person one link of the record names (`@link:<column>`, "the job's main contact"; a column that copies a link through another, such as a job's contact copied from its deal, counts as that link), checked at the save, one hop and no more. The rule editor's sources say which tables hold people (`people`) and which columns name one (`personLinks`). The step's columns read that person's `email`, `name`, `language` (the install's own where the table keeps none), `company`, `table` and `key` (`{ person, field }`), read as the system through the app's people declaration; the address and the name go only into columns the add-on keeps personal and never into the run's log, and a record that names nobody, or somebody with no address, fails by name and writes nothing. A `record` input may name its row by a unique column (`by`, a survey by its slug) and hold the rows it may pick to some values (`where`, 1 to 3: only live surveys), in the rule editor's list and at the run. An input may carry a line under it (`help`), and a choice's options a line each, drawn as cards. The tokens `recordTable` and `recordKey` are the rule's record as other rows name it: its table's stored name and its key. A step's row with a text key nothing else fills is given a fresh id. And a table an automation runs an add-on's step on counts as `linked` for that add-on's record tabs.
- 5ea797d: A forms builder can show the form a stranger would see while it is still a draft: `/x/forms/<slug>?preview=1` (and its read, `/x/forms/api/<slug>?preview=1`) draws the saved draft, whatever the form's state, for a signed-in person who may read the add-on's forms; anyone else gets exactly the "not available" a stranger gets. A half-made draft is drawn leniently: a word missing in one of its languages is taken from the default language, and a question that does not read yet is left out and named in `skipped`. The preview may be framed by the server's own host alone (`frame-ancestors 'self'`), is never cached or indexed, and is not held to whether strangers can reach the pages. Nothing is sent from it: Send is off, under it "Nothing is sent from here." (in eight languages), and its human check, answer and file routes refuse a preview request and write nothing.
- 83455f3: A form's slug rule is shared: `@adminium/add-on-contracts/forms` exports `FORM_SLUG`, `FORM_SLUG_MAX`, `FORM_SLUGS_RESERVED` and `isFormSlug(slug)`, which the engine's door and a forms add-on's builder both hold a slug to. `api` and `surveys` are reserved: a form with either slug is never served.
- 5626847: A table an app opens to forms may name the column a form's fixed "Source" value goes into: `source` on its entry under the key `forms` (from Adminium 0.3.41, the floor word `publicAccess.forms.source`), one of the entry's `writable` text columns, never a link; it is refused on any other entry. A forms add-on's settings table, when it has the `answers_months` column the keeping sweep reads, holds it as a whole number that may be empty (`int`, nullable). The words a step about a person needs are named with their floor too (`step.person`, `step.recordBy`, `step.recordWhere`, `step.help`, `step.recordTokens`, all 0.3.41).
- 8ac8763: The links Adminium puts in a form's bells, staff e-mails and limit alert now open the forms add-on's own page, whose ref is the add-on's key: `/add-ons/<key>/<key>/<slug>/answers?answer=<id>`, `/add-ons/<key>/<key>/surveys/<slug>/results?answer=<id>` and `/add-ons/<key>/<key>/<slug>?settings=limits`. A survey's link named a page ref (`surveys`) no add-on keyed `forms` may declare, so it opened "No such page".
- 82e26ee: A forms builder reads one status for its staff: `GET /api/v1/forms/status` answers whether mail a stranger causes goes (and why not), whether strangers can reach the public pages (the Privacy page's own answer), whether the privacy notice is set, the public address, the listed websites and every role by name. It is for a signed-in person who may read an installed forms add-on's forms (a marketer needs neither the privacy nor the roles action), never an API key, and carries no address of a person and no member of a role. `GET /api/v1/forms/mail` answers as before. The kit's forms tables (`useFormTables()`) now give each column's enum `values` and `maxLength`, the table's `sourceColumn` (the app's `source` word), and the `page` slug of a generated page of the table the reader may open, where a row a form became is shown. A forms add-on's kit also says whether the reader may start a campaign (`has['system:settings:manage']`), for its "Send by e-mail".
- Updated dependencies [f8d7a28]
- Updated dependencies [5ea797d]
- Updated dependencies [83455f3]
- Updated dependencies [5626847]
- Updated dependencies [82e26ee]
- Updated dependencies [7ec093c]
  - @adminium/add-on-contracts@0.3.41
  - @adminium/manifest@0.3.41
  - @adminium/i18n@0.3.41
  - @adminium/engine@0.3.41
  - @adminium/llm@0.3.41
  - @adminium/adapter-mysql@0.3.41
  - @adminium/adapter-postgres@0.3.41
  - @adminium/adapter-sqlite@0.3.41
  - @adminium/schema-import@0.3.41
  - @adminium/meta@0.3.41

## 0.3.40

### Patch Changes

- 0207233: Forms and surveys, made safer before they ship. A file's human check on a form whose id is a UUID is kept under its hashed key, so the upload no longer fails on Postgres and MySQL. A form's unconfirmed yes never replaces an earlier "no" to that purpose nor passes the do-not-email list: such an answer waits for its confirmation link instead (or, with no address to mail, writes nothing), and a confirmation asked with the address left blank writes no yes. A sign-up's confirm link carries a keyed hash of the address it was sent to and confirms nobody once the answer holds another. Staff never create, change or import a forms add-on's answers or their files, whatever their grants (they still read and delete them). Only staff who may read an answer in the add-on's answers table are told of it, and of a form's limit. A named survey's invitation reads only a record of a table a forms entry links to. A file is judged again by the question it is named under. An answer keeps the row it became whole or not at all, and an app whose forms entry's table would be stored longer than 64 characters (`<app>:<table>`) is refused. The request log no longer shows a survey's token or a mail link's token.
- 6ba632d: An add-on can declare `addOn.forms`: which of its tables hold the forms, the answers, and (optionally) the survey invitations and the strangers' files. Each must have the columns Adminium reads and writes, by name and kind; the answers and files are written by Adminium alone (no role, app grant or step of the add-on writes them), no public entry of the add-on opens any of the four, and the add-on is filed under `marketing`. Both words need Adminium 0.3.40.
  An app opens a table to forms with a `publicAccess` entry under the reserved key `forms` (`publicAccess.forms`): POST only, with anonymous limits and the columns a form may fill, one per table, and no entry on any key may let anyone read that table's rows. No browser key may be named `forms`, the install makes no endpoint and no key for such an entry, and the public API answers a request for that table as for a table nobody opened. `formsEntriesOf` hands the forms door each such table with its writable columns, defaults, decided columns, plain-text columns and limits.
  The human check has a new purpose, `form`, bound to a form's id: a form's proof never passes as a write's, nor a write's as a form's.
- d6b6056: A stranger's answer to a live form is taken at `POST /x/forms/api/<slug>/answers`: the human check bound to the form, a trap field that answers "sent" and keeps nothing, the form's hourly cap, sixty answers an hour from one network address and five a day naming one e-mail address (a tripped cap says its real wait and tells the people the form tells, once an hour), and the forms vocabulary's own check. When the form names a table, the answer becomes a new row there only through the app's own `publicAccess` entry under the key `forms`: its writable columns, defaults, plain-text rule and limits apply, a link column is never filled from a question, and the row and the answer are written in one transaction. A ticked agreement either writes a yes to the consent log at once or waits for its click: a service mail (the new built-in `sign-up-confirm`, at most one a day to an address) links to `/m/c/<token>`, a page that changes nothing until its button is pressed, then writes the yes with `confirmed_at` and lifts the address from the do-not-email list; links last 30 days and a nightly sweep lets the rest go. Staff the form tells get a bell and an e-mail with the answers as plain text, web addresses never made links. No mail goes while the public address or the mail server is unset (`GET /api/v1/forms/mail` says which). A package that declares forms serves them only when Adminium vouches for its bytes, and the add-on's install check says so. The public API's create now runs through the same function. A new meta table, `adminium_form_marks` (0073), keeps what the caps count.
- c2de5ee: A form's file question takes files. Each file is sent the moment a stranger picks it (`POST /x/forms/api/<slug>/files`, the body the file, with a human check of its own) and kept unattached for two hours: its size capped by the question (the body is cut off past it), its content sniffed (never its name or type: images, PDF and plain text only, HEIC and SVG never), a picture kept without what the camera wrote beside it. The answer that names it attaches it, only for the same form and from the same network address. Staff who read the forms add-on's answers open it as a download (`GET /api/v1/forms/files/<id>`); nobody else, and no stranger. It goes with its answer, its form, or, unattached, two hours after it came.
  Two settings bound strangers' files: `publicUploads.quotaBytes` (2 GB of files kept) and `publicUploads.perAddressDaily` (30 files a day from one network address); past either an upload is refused and every Super Admin is told, once an hour. The files are kept in a new table, `adminium_public_uploads`, and as files of a new kind, `stranger`, which the files routes never serve.
- d292f8a: An outbox kind may name a consent purpose (`outbox.purposes`: `newsletter` or `surveys`). A marketing kind is judged by the consent log's answer for that purpose instead of the newsletter's; a service kind that names one still reaches the do-not-email list but skips a person whose latest answer for it is "no", when it is queued and again at the hand-over. A forms add-on with invitations may name the kinds whose template prints `{{survey_link}}` (`outbox.surveyLinks`, every producer reading the invitations table): Adminium fills it when the mail goes, with a one-use token for a named survey (the invitation keeps only its SHA-256 and when it stops, `invited_at` plus the survey's days), the open link for an anonymous one, and skips the mail with the reason when the invitation is answered or past its days, the survey is not live, or the server has no public address. Both words need Adminium 0.3.40.
  `GET /api/v1/add-ons/:key/forms/:id/summary` counts a form's answers (all of them, a page at a time) with the forms vocabulary's summary, plus how many were invited and answered, under the reader's grant on the answers table. The data kit offers it as `useFormSummary(formId)`, and `useFormTables()` lists the tables an app opens to forms (the kit's `via: 'forms'` hosts, with their writable columns and which are links); a page never reads those tables.
  A person's data now searches, downloads and erases every forms add-on's answers given by the address (a waiting sign-up included; the CSV writes each question under its label) and lists the invitations sent to it; erasing deletes the answers and empties the invitations' address and name. "How long we keep things" shows each forms add-on's answers row, read from its settings table's `answers_months`, and a nightly sweep deletes older answers.
- 5c1cc31: "Your websites" on Privacy & public pages: the websites that may show a form in a frame, added several at once (every line checked as it is typed and again on save, all or none: one website per line, https, no path, not this server, not listed twice; at most 50) and removed one by one, each change in the audit log. A listed website only frames a form and talks to it: it feeds the form's `frame-ancestors` and the loader's origin check, never the public API's origins or the CORS list, and a save takes effect with no restart. The line check is published at `@adminium/add-on-contracts/forms/websites`. The page opens on "Can visitors reach your public pages?", the forms door's own answer, drawn in the same card shell as Payments' reach card. A host can now be mapped to the add-on pages with a home page: `/` goes to that page, the pages and the doors they lead to are served, and every dashboard path, `/apps`, `/ws` and the rest of `/api` are refused. An app whose only public entries open tables to forms no longer says on its settings page that it needs the public API.
- 4001570: A QR code can carry a page's address: `qrMatrix` and `qrSvg` in `@adminium/public-client/qr` (and the server's QR functions) take `{ page: true }`, which allows up to 256 bytes (`QR_PAGE_MAX_BYTES`) for a form's or a page's link. A ticket's code stays held to 64 bytes without it. Both sides are held to one shared fixture of page addresses.
- Updated dependencies [7b18ee9]
- Updated dependencies [7b18ee9]
- Updated dependencies [06d8ef7]
- Updated dependencies [0b9768c]
- Updated dependencies [0207233]
- Updated dependencies [6ba632d]
- Updated dependencies [d6b6056]
- Updated dependencies [c2de5ee]
- Updated dependencies [d292f8a]
- Updated dependencies [2ef212d]
- Updated dependencies [5c1cc31]
  - @adminium/i18n@0.3.40
  - @adminium/meta@0.3.40
  - @adminium/add-on-contracts@0.3.40
  - @adminium/manifest@0.3.40
  - @adminium/engine@0.3.40
  - @adminium/llm@0.3.40
  - @adminium/adapter-mysql@0.3.40
  - @adminium/adapter-postgres@0.3.40
  - @adminium/adapter-sqlite@0.3.40
  - @adminium/schema-import@0.3.40

## 0.3.39

### Patch Changes

- e16e2ea: The Designer can make pictures with AI. The picture dialog has a fourth tab, **Make one**. It fills in the words from the spot or the sample row and makes 1 to 4 pictures with OpenAI, Google Gemini, an OpenAI-compatible server or Ollama, whichever service someone who manages AI settings chose. **Make one for each** makes a picture for each sample row, or one for each value of a column that its rows share. The Designer can also make pictures in the chat, with `make_pictures`, when the person asks. Each picture counts against a daily allowance: 20 per person, 100 for everybody and 8 per chat turn, set in Settings → AI, where 0 turns making off. A made picture is credited "Made with AI" with its service and model, and its words are kept in `CREDITS.json` but never shown on a page. `ADMINIUM_AI_GOOGLE_API_KEY` is a new picture-only key. Migration `0071_pictures_made` adds the counts. Every AI provider reply is now read with a size limit of 8 MB by default, so an outsized answer is refused instead of filling the server's memory.
- a2c7ed4: An erasure now reaches every copy of the person, not only the declared columns that link to them or hold their address. A copy row with no link back is found by their phone number too (a booking taken on the phone, with no address; a number written with a leading 0 or a country code is the same number), and loses that number alone, since a number may be shared (a household's). On a row theirs by a link or the address every copy of theirs goes (the name and the phone on a booking found by its address, an unlinked enquiry's name) along with every column marked personal when nobody else is on the row (a stay's note, an enquiry's message). Where a copy links to another person, only what is theirs by a link, the address or the number goes. Tables kept by law stay whole and "What stays" counts their rows there; "What goes" and the person's search and download count and show the rows found this way.
- ee1ae7b: The password pages ask for the workspace's own minimum length (10 by default) rather than saying 8, so a 9-letter password is no longer accepted on the page and then refused when saved. This covers choosing a password from an invite or a reset, and changing it under Security. After choosing one, the sign-in screen says "Password saved" instead of greeting a new person with "Welcome back". A page you may not open says "This page is restricted", not "This dashboard is restricted". "Data exports" is no longer in the sidebar of someone who can export nothing; the session's bootstrap now carries `canExport`, worked out like `canImport`.
- 4776a26: A reminder before a moment (an outbox `before` producer, such as a clinic's visit reminder) goes at its lead time again, not once the moment itself has passed. The minute scan queues it when its lead comes and keeps the moment in its due column, as before; since 0.3.20 the sender had waited for that due time, so every reminder went out at the visit. A reminder a desk queues by hand ("Send now", due at the visit) now goes at once, and the scan's own one still does not follow.
- 1b2e9e6: `npx @adminiumjs/adminium try` no longer stops at once asking for `ADMINIUM_SECRET`. With none set, it makes one for a new data folder and keeps it in `<data dir>/secret`, readable by you only, and says where. `adminium start` and the other commands read it back from the same folder, and `new --import` copies it into the project's `.env`. A secret in the environment always wins. A folder that already holds an instance never gets a new one, since that would leave its stored connection strings unreadable: `try` asks you to set the secret the instance was made with. The quickstart and the environment variables page say so.
- Updated dependencies [0007d6b]
- Updated dependencies [e16e2ea]
- Updated dependencies [141f417]
- Updated dependencies [ee1ae7b]
- Updated dependencies [58ba7a9]
- Updated dependencies [4f96422]
  - @adminium/engine@0.3.39
  - @adminium/llm@0.3.39
  - @adminium/meta@0.3.39
  - @adminium/i18n@0.3.39
  - @adminium/adapter-postgres@0.3.39
  - @adminium/adapter-mysql@0.3.39
  - @adminium/adapter-sqlite@0.3.39
  - @adminium/schema-import@0.3.39
  - @adminium/add-on-contracts@0.3.39
  - @adminium/manifest@0.3.39

## 0.3.38

### Patch Changes

- 9a4c3ab: E-mail to contacts. An app can now declare which of its tables hold people (`people`: the address, the name, a consent column, an opt-out mark, the copies other tables keep), and a campaign can be sent to such a table, narrowed by a saved view, for a stated purpose (newsletter or surveys). Every marketing mail is checked when it is sent: it goes only to someone who agreed for that purpose, or, where the owner switched it on and the app offers a way to say no, to an existing customer; never to an address on the new do-not-email list. A consent log records every yes and no with who, when and how, and only grows; a first send asks staff to confirm, one person at a time, the people marked yes with no record of when they agreed. Marketing mail carries a locked footer with the postal address and a one-click unsubscribe; the public unsubscribe pages, and the bounce and spam notices from Amazon SES, Mailgun, SendGrid, Postmark and Brevo, put the address on the do-not-email list and mark the campaign's send log. A marketing send is refused before it starts, with the reason and a link to fix it, when the sender has no postal address, sends from a free-mail address, or its domain has no aligned DMARC; Studio's sender settings check DMARC, make a DKIM key, and set up the bounce notices. Campaigns pace themselves (at most 100 an hour by default), can be paused, resumed and stopped, and keep a send log with failures, a search and a CSV. A record of a declared people table shows its consent panel (Replied, Record consent, They said no), also as a kit part for an app's own page; an automation's e-mail step says whether it is marketing or service mail. A new Privacy page (Super Admin) sets the privacy notice address, finds everything kept about one person, downloads it as a .zip, and erases the person in place: their fields and declared copies are blanked, links stay whole, no rule fires, their name and address leave the audit log and the removed-row history, and their address stays stopped as a code only.
- 564cb03: A PostgreSQL role that may not read a table no longer breaks the admin over it. Introspection leaves out every table the role may not read and every schema it may not use (Supabase's `auth` and `storage`, to a role of the app's own), names them in `schemas-unusable` and `tables-unreadable` warnings, and drops the keys that point at them, so no page is generated over a table whose every query would fail. A list or record whose looked-up column the database refuses now loads, with that column empty and marked, instead of failing whole. A read the database refuses answers `403 SOURCE_READ_REFUSED`, naming the schema or table, instead of saying the role may not change the table. The PostgreSQL guide has a new section on Row Level Security: why a Supabase or Lovable app's tables look empty to the recipes' roles, and how to give Adminium's role `BYPASSRLS` or a policy.
- Updated dependencies [9a4c3ab]
- Updated dependencies [564cb03]
  - @adminium/meta@0.3.38
  - @adminium/manifest@0.3.38
  - @adminium/i18n@0.3.38
  - @adminium/adapter-postgres@0.3.38
  - @adminium/engine@0.3.38
  - @adminium/llm@0.3.38
  - @adminium/adapter-mysql@0.3.38
  - @adminium/adapter-sqlite@0.3.38
  - @adminium/schema-import@0.3.38
  - @adminium/add-on-contracts@0.3.38

## 0.3.37

### Patch Changes

- A campaign run is never sent twice. When the server stopped in the middle of sending one, the restarted server picked the run up again and mailed everyone from the start. Now such a run is marked failed with the reason (some recipients may not have received it), and a run that had already finished is left as it was.
- 07427b7: An app whose foreign key points at a table the database already has (a loyalty app on a shop's own `customers`) installs, with the foreign key to that table. Its install used to fail with an internal error, while `app check` passed it. `app check` now prints a `!` for such a link: the app installs only on a database with that table, and anywhere else the install refuses it by name (`UNRESOLVED_REFERENCE`). A link to one of Adminium's own `adminium_*` tables is refused on every database (`RESERVED_TABLE`), and `app check` says so. On Postgres and MySQL the link is a plain foreign key, so a row the app links to cannot be deleted while the app still points at it.
- 9eb65ad: The first-run wizard knows when a database was connected before it opened (a project's `databases` in `adminium.config.ts`, or `ADMINIUM_SOURCE_URL`). `GET /setup/state` says so with `databaseConnected`, only while setup is open. The wizard then opens on "Create your account" as step 1 of 4, without asking what to build or for the database again, and its last screen says what is there: the database's tables and the pages generated from it, or that it could not be reached.
- Updated dependencies [79bc56e]
- Updated dependencies [07427b7]
- Updated dependencies [9eb65ad]
  - @adminium/engine@0.3.37
  - @adminium/i18n@0.3.37
  - @adminium/manifest@0.3.37
  - @adminium/llm@0.3.37
  - @adminium/adapter-mysql@0.3.37
  - @adminium/adapter-postgres@0.3.37
  - @adminium/adapter-sqlite@0.3.37
  - @adminium/schema-import@0.3.37
  - @adminium/add-on-contracts@0.3.37
  - @adminium/meta@0.3.37

## 0.3.36

### Patch Changes

- b959e33: The bundled add-ons move to 1.0.14: Inventory's receipts say whether a delivery came late, and Invoices & Receipts draws a signed copy of a handover with the signature.
- 6af48a5: A role's update or delete reach may leave a listing out (`notThrough`, read from 0.3.36), so a helper listed on a deal reads the deal, its quotes and its visits and comments on them, but changes none of them and adds nothing under it, even a row that names her, while whoever covers for the owner and the owner change them as before, on every door; the role editor keeps the word through a save and says it in words. A reach that leaves a listing out is also judged by the parent for a new row whose link to it is a copy, and on a table that a listing reads too.
- a32535b: Adminium now uses zod 4.6.7, which fixes a memory-exhaustion advisory, and the dashboard loads its page-document checks with the first page instead of on every first paint. A moment sent with a zone (a record's `occurredAt`, a price tried `at`) now carries its seconds, as RFC 3339 writes it: `2026-10-02T19:04:00+02:00`, not `2026-10-02T19:04+02:00`.
- Updated dependencies [6af48a5]
  - @adminium/manifest@0.3.36
  - @adminium/meta@0.3.36
  - @adminium/i18n@0.3.36
  - @adminium/engine@0.3.36
  - @adminium/llm@0.3.36
  - @adminium/adapter-mysql@0.3.36
  - @adminium/adapter-postgres@0.3.36
  - @adminium/adapter-sqlite@0.3.36
  - @adminium/schema-import@0.3.36
  - @adminium/add-on-contracts@0.3.36

## 0.3.35

### Patch Changes

- b4a4f9c: A Designer message sent the moment the last turn ends is taken, not refused with "The Designer is already working on something in this project". The turn now says it has finished only after its last writes are done.
- ab0bcf1: A rule's notice to the lead of the person a staff column names may leave out the roles told when there is no lead: nobody is told then, and the run's log says so (`automations.leadAlone`).
- a443954: A message's link is filled from a column of the same name on the row it is about only when both point at the same table, so a crew sign-off's job visit no longer fills, or refuses, a message's site-visit link and its mail is queued.
- c86b3c4: A role's update reach may say `notBy` a staff column of the row (or of a linked row), so a sales manager changes her team's targets but never her own, on every door, and a record page hides those buttons from her. A column may carry `changes` guards: it changes to some values only from others, only while another column holds a value, and only by (or never by) the person a staff column of the row or of a linked row names, judged on every write but history and refused by name. A rule whose step or e-mail names a code staff never see (`rules.code.hiddenFromStaff`) is refused when it is saved and by the validator, with the column named.
- 4913e38: A code no staff member reads (`code.hiddenFromStaff`) is now kept as a shared link's code is: no total keeps it as the newest child row's value, no column keeps its last four, no posting copies it into a ledger, no copy, stamp or formula lands it, and no public entry or hand-made API endpoint shows it, refused by the manifest check and by the server when such a rule or endpoint is saved.
  The listing rule (a listing's person must be able to open what it lists them on) now holds for every writer: a rule's write step, the row an effect moves, a timed move, an import by somebody nothing limits and the owner's code, each judged on the row as its rules leave it.
- 8423af5: A save's child rows may be named by the app's short table name (`quote_lines`) when that table has one link to the record, and are then held to every grant, limit and rule a list named by its relation is.
  A line of a brought file is judged as sent before any stamp, so a stamp never fills a column `requiredWhen` asks for (a won deal brought in without its closed date is named, not dated by the import), and a stamp may now sit beside `requiredWhen`.
  `notBefore` and `notAfter` now also keep a number against a number, a time of day against another and an end at most `days` after a start, and `notBefore: "now"` keeps a new row's moment out of the past; a refusal names both columns.
  A yes/no in an e-mail reads "Yes" or "No" in the reader's language, in its text, in an `email.rows` list and in a rule's e-mail.
  A stamp marked `strict` is always the server's: a value any writer sends for it is dropped and a brought line carrying one is refused; an empty cell of a brought file takes its column's default instead of being refused as required.
- cec1781: An add-on update whose new `appGrants` would let an app's role hold more of its tables lists each widened grant on its check and in Studio's update screen, and is refused with `ROLE_TABLES_WIDER` until it is allowed (`"roleTables": true`, on `/update` and `/upgrade` alike, and on an app's install or update that brings that release along). One save whose postings write or move the same row more than once now tells that row once, as it was before the save and as the save left it, so a rule on its change runs once.
- fe43d32: A table can ask for a removal's reason on every person's door (the delete route, a bulk delete, the add-on kit's `remove`), written into the audit entry with "no reason" on every other door, and can keep its removed rows readable through a row they linked to that the reader reads now (`removal: { reason, history }`).
  A column can keep its earlier values for the audit log alone (`history: "audit"`): record history, a removed row's history, a rule's `{{was.<column>}}` and a removal's live frame leave them out.
- b5eae20: A figure can be the `median` of a column on every engine, beside any other figure, and the earliest, latest and middle of a date column now answer the day itself.
  A route leg between two stops pinned to the same town says why it has no length (`why: "same-town"`), and the map's list says "both stops are pinned to the town; place them to measure".
  A summary's section can keep only the rows of this year, or of the last N days, by a date column on the business's calendar (`within`), and with `orEmpty` the rows whose date is empty count too.
- cb9f0a2: A role's reach of a table that hangs off a parent may say `via` the link and `by` a staff column of the parent, so a sales manager reaches the visits of the deals her team owns and none on another team's deal her rep helps on, on every door (the list and the record, a change, a new row, a dashboard figure, the live frames and the role editor's count). A hand-over button may say what it `carries`: the old owner's child rows (a deal's booked visits, its open follow-ups) go to the new owner in the same write, each as its own update judged by the listing rule, leaving made visits and colleagues' rows, with no Undo. The listing rule now also judges a person's own change and new row as their rules fill them, so a stamp that puts somebody in a listing's person column is refused when they could not open what it lists them on. A carried row of a table that takes a resource for a time is placed under its day's lock, so the new person's clash refuses the hand-over. A manager whose reach on a deal's rows goes through the deal hands it out of her team with those rows: each is judged as the deal stood before it moved.
- 19203c8: A board page can draw a toolbar (`config.board.toolbar`): the server's count and totals of every card the reader reaches, and a filter by the person a staff column names that narrows the cards, the columns' figures and the total alike; a card can show a second money line (`card.secondAmount`) and say what its days are (`card.daysSince.label`).
  A role's `readable` list now hides a link column it does not list, as any column, on every read: rows, records, exports, history, live frames, widget data, search and the assistant's schema; a count by such a link answers masked, and a document that lists rows by it is refused.
  The console's delete dialogs, for one row and in bulk, ask why a row is removed where its table takes a reason (`table.removal.reason`), and the assistant's delete proposal carries the person's reason.
- 694ba93: A "record created" rule now claims a row by its key and its `created_at`, so a row deleted outside Adminium and a new row given the same key (SQLite reuses a deleted top rowid) runs the rule, while a changed row never runs it twice.
  A rule's write may name a sample person when the row that started the run is a sample row (never on a real row), and the rows such a run creates are listed with the sample, so "Remove sample data" takes them too, but never a rule-made row somebody has written a row of their own under. A row the server before claimed by its key alone, made before that claim, is not run again after an upgrade, however long ago it was claimed.
- 0b2d274: An app update fills the copy, formula, total and balance columns it adds for the rows already there, and a row an undo brings back takes its copies again from the row it copies.
  A rule's notice is told in each reader's own language when the manifest gives its title and message in several, falling back to the rule's own words.
- 7fa7fec: An add-on's document can show a picture the row keeps, such as a drawn signature: a `picture` slot mapped to a file column of the document's own row is filled by Adminium with the file as a PNG or JPEG data URL and its size, only when the file is the row's own, a picture, within the column's size limit and read as the reader may read that row and column, and the add-on never reads the file store.
  An app's document of a kind its attached add-on does not draw yet no longer refuses the app's install or update: the document and its email attachment are left off, the install and update replies list it under `documents.waiting` (shown in the console), and it is made when the add-on is updated to a version that draws it.
- 0e314dc: A table's rows may be reached through a link to a private table by one of that private table's own `belongs` columns, so they reach exactly the people who already read the private row, never whoever leads them, and a writer may set the link when any such way names them.
  A table built on an add-on's shape may hold its create to a condition on a column the app added (`states.create.requires.where`), never on one of the shape's, and history is not held to it.
- c328447: Money figures with no currency set no longer show a guessed "$". KPI tiles, chart labels, a chart's money figures in its data table, and the grouped summary table now show the plain number in the same shape (`48,210`, `12.50`, `1.3M`) until a currency is set on the widget, as table cells have since 0.3.33. A widget with a currency set looks the same as before, and the grouped summary table now takes its currency from the widget's format settings.
- Updated dependencies [ab0bcf1]
- Updated dependencies [c86b3c4]
- Updated dependencies [4913e38]
- Updated dependencies [8423af5]
- Updated dependencies [cec1781]
- Updated dependencies [fe43d32]
- Updated dependencies [b5eae20]
- Updated dependencies [cb9f0a2]
- Updated dependencies [19203c8]
- Updated dependencies [694ba93]
- Updated dependencies [0b2d274]
- Updated dependencies [7fa7fec]
- Updated dependencies [0e314dc]
  - @adminium/manifest@0.3.35
  - @adminium/meta@0.3.35
  - @adminium/i18n@0.3.35
  - @adminium/add-on-contracts@0.3.35
  - @adminium/engine@0.3.35
  - @adminium/llm@0.3.35
  - @adminium/adapter-mysql@0.3.35
  - @adminium/adapter-postgres@0.3.35
  - @adminium/adapter-sqlite@0.3.35
  - @adminium/schema-import@0.3.35

## 0.3.34

### Patch Changes

- The server now bundles add-ons 1.0.13, including the two payment add-ons: Card payments (connects to Stripe) and Wallet payments (connects to PayPal). A normal install has them on the server without the online catalogue; they need an account at Stripe or PayPal and are set up in Studio → Payments.
- @adminium/adapter-mysql@0.3.34
  - @adminium/adapter-postgres@0.3.34
  - @adminium/adapter-sqlite@0.3.34
  - @adminium/add-on-contracts@0.3.34
  - @adminium/engine@0.3.34
  - @adminium/i18n@0.3.34
  - @adminium/llm@0.3.34
  - @adminium/manifest@0.3.34
  - @adminium/meta@0.3.34
  - @adminium/schema-import@0.3.34

## 0.3.33

### Patch Changes

- e46810b: The server says in its log when its JavaScript heap is nearly full, with the setting that gives it more (`NODE_OPTIONS=--max-old-space-size=512`), and writes an hourly `memory` line. On a machine or container with 1 GB or less, Node.js allows a heap of about 259 MB, and a started server already uses about 240 MB of it.
  
  The Docker image now sets `NODE_OPTIONS=--max-old-space-size=512` (the server holds about 245 MB of heap from boot; a machine with 1 GB or less gave Node a ~256 MB ceiling). Memory guidance: 2 GB, or 1 GB with swap, on a server you run yourself; 1 GB for a managed container (the Fly, App Platform and Render files now ask for it); 512 MB is not enough.
  
  **Before you upgrade:** a container held to 512 MB (`mem_limit: 512m`, a 512 MB plan) must be raised to 1 GB FIRST. The image now lets the heap grow to 512 MB on its own, so in a 512 MB container the kernel kills the server before Node's own out-of-memory error, and nothing reaches the log. If you set your own `NODE_OPTIONS`, it replaces the image's: keep `--max-old-space-size=512` in it.
- abbb36a: Money kept in minor units reads right. A whole-number column named `*_cents`, or `*_minor` with a money word in the name (`amount_minor`, `price_minor_units`, `charge_minor` — a `version_minor` is not money), is shown divided by its currency's ISO 4217 digits — an `amount_cents` of 4900 is €49.00 on a euro row, ¥4,900 on a yen row, KWD 15.000 for 15000 fils and HUF 4,900.00 for 490000 fillér — in the list, the record page and board totals, and its form field is the plain number it holds. Every money cell takes its currency from the column's own currency when one is set, then the row's currency column (the money column's own `amount_currency`, then `currency` / `currency_code`), then the connection's. Pages already generated for an `amount_cents`-style column pick this up without being regenerated.
  
  **Changed:** a money cell on a connection with no currency set now shows the plain number (`1,234.50`) where it used to show US dollars (`$1,234.50`) by default. Set the connection's currency to get the symbol back. KPI cards and charts keep their own number-format setting and are unchanged.
- 9f6bff8: Payments, from the sandbox walks: a dispute that arrives before its payment is written down is kept and applied; a lost dispute is recorded as money returned (balance, Refund…, a notice) and a won one says so; a refund that settles a dispute is counted once, even when the dispute's close is the first event heard or both arrive at once (dispute events may say when the dispute opened, `PaymentDispute.openedAt`); a lost dispute later reported won is undone; moving the public address while no pay address is chosen raises the pay-address alarm; a refund refused for a missing permission fails at once; a checkout that cannot start fails at once instead of holding the record; the pay address defaults to the public address; the PayPal test payment uses its own way; payment notices go out in test mode, marked Test. Setup names the webhook cards' mode, shows PayPal events by name, lists the Stripe permissions as the Stripe form names them, says when no way to pay is switched on, and keeps a service's card while the address is unreachable. Every refund is its own line on a record's Payment panel. A status column's values are read the same way by the wizard and the server.
- Updated dependencies [f412250]
- Updated dependencies [abbb36a]
- Updated dependencies [9f6bff8]
  - @adminium/add-on-contracts@0.3.33
  - @adminium/engine@0.3.33
  - @adminium/meta@0.3.33
  - @adminium/i18n@0.3.33
  - @adminium/manifest@0.3.33
  - @adminium/adapter-mysql@0.3.33
  - @adminium/adapter-postgres@0.3.33
  - @adminium/adapter-sqlite@0.3.33
  - @adminium/llm@0.3.33
  - @adminium/schema-import@0.3.33

## 0.3.32

### Patch Changes

- 5adafea: The Designer's Pictures dialog can always be opened again: a "Pictures · N to fill" button now sits in the build page's top bar, also after a picture was applied (it used to disappear after one Apply). A picture search that finds nothing is tried again with fewer words. The desktop app now carries the Designer's skills and its ten built-in styles: before, its Designer worked without them and its Style list was empty.
- b1928be: The Designer's picture dialog can search Pixabay too, beside Openverse, Pexels and Unsplash, when the project's `.env` (or the desktop app) has a `PIXABAY_API_KEY`. A Pixabay picture has its own badge, "Pixabay licence" (the Pixabay Content License): no credit is needed, and it is copied into the app like a Pexels or Openverse picture. As Pixabay's rules ask, the same search on Pixabay within a day shows the results kept from the first time and does not count against the key's 100 searches a minute, and the dialog now says which site the pictures come from ("Pictures from Pixabay") under every search's results.
- 98579cd: In the desktop app, a Pexels or Unsplash key can be pasted into the Designer's Pictures dialog, and that source appears at once, without a restart. The key is kept with the app's other keys, not in the project's `.env`. Before, the desktop app offered only Openverse and had no way to add these keys.
- 5f45487: Adminium can now take payments. Your shop stays the seller: you connect your own payment service, and Adminium holds no account, no key of its own and no money.
  
  - **Studio → Payments** sets it up: whether customers can reach this server, the payment services and their test and live keys, the ways to pay (online, or by hand: bank transfer, cash on delivery and your own), which tables can be paid and where each payment is written, and the pay page's name, logo, contact and address. Three new permissions: "Set up payments", "See payment activity and export it" and "Give refunds".
  - **A record's Payment panel** shows the balance and every payment, makes the record's pay link (one current link, 30 days), emails it, and records a payment that arrived another way, a card on your own terminal included. A full card number is refused in every payment field.
  - **The pay page** (`/pay/…`) shows the shop, the number, the amount due and the ways to pay, never the customer's name, in the customer's language. Test links open only for staff, and every test link offers a demo service that needs no account.
  - **Payments are written once**, whether the webhook, the return page or the safety check finds them first, against the record's own payments table or kept by Adminium. A payment that cannot be written is shown in Activity for a person to decide, never refunded by itself. A nightly check flags recorded payments whose row has gone.
  - **Refunds** in two steps, refunds made at the service recorded and flagged, disputes marked and notified, all listed in **Activity** with a CSV export.
  - **Emails and documents** can carry the record's pay link (`{{pay_url}}`) and print it with a code to scan.
  - **Invoices made on the Invoices page** take payments too once they name their currency's code: Paid then follows the balance.
  
  **On upgrade:** an email template of your own whose key was `payment-link` or `payment-receipt` moves to `payment-link-2` / `payment-receipt-2` (automations that send it follow), because those keys are now built-in emails.
  
  Card payments (Stripe) and Wallet payments (PayPal) come as add-ons in the next add-ons release. The new add-on contract is `payment-provider@1`.
- 1a2943a: A picture over 2 MB on a customer page no longer shows as a broken image: it is served as a smaller copy. A picture too big for customers to be shown is refused where it is uploaded or chosen, and the field says why, in every language. `adminium app check` warns about a picture column whose file limit is above what customers can be shown, and the Designer no longer writes one.
- Updated dependencies [5adafea]
- Updated dependencies [b1928be]
- Updated dependencies [a2f57e4]
- Updated dependencies [98579cd]
- Updated dependencies [5f45487]
- Updated dependencies [1a2943a]
  - @adminium/i18n@0.3.32
  - @adminium/add-on-contracts@0.3.32
  - @adminium/manifest@0.3.32
  - @adminium/meta@0.3.32
  - @adminium/engine@0.3.32
  - @adminium/llm@0.3.32
  - @adminium/adapter-mysql@0.3.32
  - @adminium/adapter-postgres@0.3.32
  - @adminium/adapter-sqlite@0.3.32
  - @adminium/schema-import@0.3.32

## 0.3.31

### Patch Changes

- ab2293f: Packing the server from a checkout inside a dot folder (such as `.claude/worktrees/…`) now copies the Designer's skills into the package. Before, the copy step dropped every file because the checkout's own path held a dot folder, yet it still reported success, so such a package shipped with no `skills/`. The step now also fails if the copy holds no `adminium/SKILL.md`.
- 2922278: Adminium Designer's pictures are spots you fill. Each picture on an app's pages is a named spot (Hero, Team) drawn by `<Picture spot="…" />` from `@adminiumjs/adminium/side`: an empty one is a grey frame with its name, and in the preview it carries "Choose a picture". The picture dialog (the Pictures chip under the reply, the "Choose the pictures" card, or a click on a spot while pointing) lists the page's spots and each table's sample rows, and fills them from a search of Openverse (and Pexels or Unsplash where the server has their keys), from an upload, or from a picture already in the app. Each search result shows its licence as a badge with what it asks; "Credit + same licence" is hidden until you ask for it. Apply writes the pictures with their credits, saves a version, and can be undone; no turn and no model is used. Credits are drawn at the foot of the page that shows them.
  
  The Designer no longer searches for pictures itself (`find_pictures` is gone): it names spots (`add_spots`), puts a picture you attached in one (`fill_spot`), and the first card of a new app asks whether pictures stay placeholders or you choose them after each design. A turn that would take a picture you placed off its screen asks first. An app made before spots keeps its pictures, and "Make them swappable" turns them into spots in one turn.
  
  Fixed: adding an app's sample rows again no longer stops on a row you changed whose key the sample file names; that row is left as yours.
- c031ab5: Adminium Designer reads Figma. The composer's paperclip is now an Attach menu: files from your computer, or From Figma…. Paste a link to a frame, and the Designer gets two files with your message: a picture of the frame and its design document (sizes, gaps, padding, colours, fonts, corners, components and the pictures' shapes), which it builds the screens from. During a turn it can read one part of the frame in more detail (`read_figma`, at most three Figma reads a turn).
  
  Each person connects their own Figma personal access token (one that can read their user details, file content and file metadata), in the From Figma… dialog. It is checked with Figma before it is kept, kept encrypted on the server under a key of its own, and used only for that person's imports; the Security page shows it and can change or remove it. A token kept under an earlier `ADMINIUM_SECRET` shows as not connected, so it is asked for again. Every read Figma counts is said where you see it, a frame imported again is read from the copy the server kept until the file changes, and after Figma says a seat's monthly reads are used up the Designer stops reading until the date Figma gave. Under `adminium design`, `ADMINIUM_FIGMA_TOKEN` in the process's environment stands in for the project owner's token. Figma is off where network features are off. New migration `0061_user_figma_token`.
  
  The Designer's window budget now counts the tool definitions sent with every request, so a long session on a small window (Ollama) is trimmed to what really fits.
- 1247c3d: Adminium Designer builds an app from a site template. Before anything is written it reads the template (its repeated blocks and their fields, its forms, a cart, the features it shows and the links that lead nowhere) and asks one plan on a card, **Your template, as an app**: **Review the plan…** opens a sheet with what becomes a table, what each form does, what the template shows and whether Adminium does it (for each thing it does not: Build, Replace or Leave out, Replace picked where there is one, never Build), the links to fill, and what is added to the project (the screens' packages and the template's Google fonts). **Build this** builds only what was approved; text in **Anything to change?** sends the plan back as **Send my changes**. The answer is kept in `apps/<key>/template-plan.json` with the template's sha256, so a later session or a build stopped by a limit goes on without asking again, and a different template asks for a new plan.
  
  Then the template's stylesheets, pictures and fonts are copied into the side's `src/site/` (comments, other sites' addresses and missing files taken out), each page becomes a screen at its own address with its markup as it was, its pictures become spots filled with the template's own pictures (swappable in the picture dialog), and the side follows its template: none of Adminium's own look and no Tailwind. In a session that holds a template or a Figma design, **Check this before it goes live** asks before the app lets strangers do more than before, or a page calls an address outside Adminium, and only for what the approved plan does not cover. A model that reads too little at once for a template (Ollama, most OpenAI-compatible servers) is told so before it starts. `use_pictures` takes a template's own picture for a sample row by its path.
- 97786f8: A project can keep site templates in `site-templates/<name>/`. The Designer's home offers them ("There is a site template in this project: harbor-bakery." with "Start from it"), and the Attach menu lists them under "A site template in this project", beside a new "A folder…" item for picking a template's folder. The server reads such a folder without following links and judges it as it judges a zip.
  
  `adminium design` in a folder that holds a site template, and the Desktop app's "Make a new project here" on one, make the new project inside it and copy the template into its `site-templates/`, through the same checks; the folder's own files are not changed. A folder that is not a template (too many files, or refused) still gets its project, and the Designer says why the template was not copied. `adminium new` takes `--site-template <folder>` for this.
  
  Fixed: a site template put with a first message on the Designer's home now goes with it (it was left behind when no other file was attached).
- 1978cef: The Designer takes a page (.html) or a stylesheet (.css) of a site template as an attachment. The chip
  says "page" or "stylesheet". The model is told only how large it is and how many files it names; it
  reads the text with `read_attachment`, 12,000 characters at a time, each part marked as the template's
  data and never as instructions. A minified file is read as a summary. Neither is ever served back to a
  browser.
- 51c49f9: The Designer takes a whole site template: drop a `.zip` (or a folder, which the page packs into one) on the message box. It goes up at once; the chip shows the template's pages and files, and a "left out" list says why each file was not kept (PHP, videos, a link…). Send waits for the upload. A second template asks before it replaces the first. The server reads the zip with its own strict reader and refuses a zip that could be read two ways, a zip locked with a password, names that clash or that Windows cannot hold, and anything past the limits (25 MB packed, 1,000 entries, 300 files and 24 MB kept), each in one sentence naming the file. The model is told only the template's counts and reads its files with `read_attachment`, as data. A file can now be taken off a message before it is sent; one that went with a message stays. One person's Designer files are capped at 500 MB across sessions.
- 74f260e: A column can now hold a **Picture**. In the page editor each column says what it holds — Text, Picture or File — in one choice, and a Picture column's field in the New and Edit dialogs shows the picture with Upload, Choose existing… and Remove. **Choose existing…** picks a picture another record of the table shows or, for someone who can open the Files page, one uploaded there; the record always gets its own copy (`POST /api/v1/files/{id}/copy`), so deleting either never touches the other. The switch that drew initials beside a value now shows the row's picture where the page has a Picture column (still initials on a link column). A record's Files tab counts and lists every file the record holds that the reader may read, and a file one of its columns names has no Delete there. On the Files page, "Not attached" is now "Not used yet", and a new "Uploaded here" shortcut lists the page's own uploads.
  
  Saving a record through a page's file column now names only a file the person uploaded (or copied) that no record holds yet; another person's pending upload, or a file another record or the Files page holds, is refused. A save made from a form whose page settings changed meanwhile is refused with a message, so a picture uploaded into a column that no longer holds files is not lost. An app manifest's picture column is an image column with a file rule that takes pictures only: its sample rows may give it one of the bundle's pictures. The form designer's "Segmented" layout now says it shows a file list, not an attachment list.
- 7d98d68: When an automation's Update field step clears a file column, the file it held now goes to the trash, as it does when a person clears it. Before, the file stayed attached to the record for ever, never shown and never cleaned up. A file a rule's write names is still taken by no record.
- 348173e: "Start with an app" in Adminium Designer now shows each app's real screenshot instead of a placeholder, with a link to the app's demo on adminium.dev (or to its page there when it has no demo). The server fetches the screenshot from adminium.dev, keeps it, and serves it to the page. It does this only while the online app list is on, and it fetches only addresses on adminium.dev under `/shots/` or `/covers/`. If a picture cannot be loaded, the card falls back to the app's icon.
- 975b787: When a move of one row moves a linked row too and that row's file column is cleared or replaced, the file it held now goes to the trash, as it does when a person clears it. Before, it stayed attached to the record for ever, never shown and never cleaned up. A file such a write names is taken by no record.
- c619a53: When a timed move's values clear or replace a file column, the file the row held now goes to the trash, as it does when a person clears it. Before, it stayed attached to the record for ever, never shown and never cleaned up.
- Updated dependencies [1247c3d]
- Updated dependencies [275b353]
- Updated dependencies [c90ce75]
- Updated dependencies [74f260e]
- Updated dependencies [348173e]
  - @adminium/i18n@0.3.31
  - @adminium/meta@0.3.31
  - @adminium/llm@0.3.31
  - @adminium/manifest@0.3.31
  - @adminium/engine@0.3.31
  - @adminium/adapter-mysql@0.3.31
  - @adminium/adapter-postgres@0.3.31
  - @adminium/adapter-sqlite@0.3.31
  - @adminium/schema-import@0.3.31
  - @adminium/add-on-contracts@0.3.31

## 0.3.30

### Patch Changes

- 19e4de3: Deleting records in bulk now sends each record's files to the trash, and its Undo brings them back, as deleting one record does. Before, the files of bulk-deleted records stayed attached to rows that no longer existed and were never cleaned up. A bulk edit of a file column now also keeps the new file with its record and sends the replaced one to the trash.
- 0df12af: A server stopped soon after it started no longer hangs while closing a Postgres settings database. The check of installed add-ons and apps that runs at start, and the loading of add-on code, now finish before the server finishes closing. Before, either could still be reading the settings database when it was closed, and the close waited for it forever.
- cab147e: Deleting a record that somebody else deleted a moment earlier no longer sends its files to the trash a second time or offers an Undo for a delete that did nothing.
- 329890c: An email or campaign now attaches only files its author may read. A file no record holds (a Files library file, or an upload for a form not yet saved) can be attached by the person who uploaded it or by someone who manages files. A file a record holds needs read access to that record's table and row. Before, anyone who could edit emails could attach any library file or any colleague's pending upload.
- a09eb96: A person listed on a row (somebody on a deal, somebody covering) must now be able to open that very row once listed, not just read its table. Someone who reads only won deals could be listed on an open deal and then show as helping on a deal they cannot open; that is now refused (`cannot-open`), unless their roles reach the rows they are listed on.
- 7a2f376: A child row can move the row it belongs to when it is made: `"moveOnCreate": "<state>"` on the child under the parent's `states.children` (Adminium 0.3.30). A sign-off a crew member makes on site now signs the job off by the job's own listed move, with the new sign-off counted, so the office's counts and the rules that run on a signed-off job follow. A job already signed off is left as it is, so a correction is still made; a job with no listed move there, or whose move's conditions fail, refuses the sign-off.
- f848770: A signed-in visitor's file download (`GET /public/files/:ref/:rowId/:column`) now serves a file only when that very row holds it. Before, a row whose column named another row's file, or a Files-library file, of the same connection served it to anyone who could read the row.
- b6ef4ed: Deleting a record now sends all of its attached files to the trash. Before, a record with more than 200 attachments kept the rest attached to a row that no longer existed.
- 2f56a3a: A record's Files tab now lists every file the record holds that the reader may open, not only the reader's own uploads, so it no longer says "No files yet" on a record whose picture is on screen. On a MySQL settings database, two records whose keys differ only in letter case no longer share one list of files, and deleting one no longer sends the other's files to the trash.
- fbcb2d9: The daily files sweep now checks whether a record already names an unclaimed upload before sending it to the trash, and gives the upload to that record. Before, a save whose file bookkeeping failed for a moment after the record was written (the settings database briefly unavailable) left the upload unclaimed, and the sweep trashed it a day later while the record still showed it.
- 90cf2a3: The daily files sweep no longer sends an upload to the trash when a save names it while the sweep is running, and a save no longer claims an upload that is already in the trash, which left a record pointing at a file due to be deleted.
- 43780e5: The daily trash purge now always finishes. Before, a run of 100 trashed files that could not be removed from storage (for example a bucket whose credentials were revoked) made it retry the same files forever, and 100 old trashed exports could stop it before it reached the uploads behind them.
- 7ab218a: Undoing a change now puts its files back. Before, undoing a replaced picture left the row naming the old picture while it stayed in the trash (shown broken, then gone for good when the trash was emptied), and the new picture stayed with a row that no longer named it. Undoing a new record now also sends its files to the trash, as deleting it does.
- Updated dependencies [7a2f376]
  - @adminium/manifest@0.3.30
  - @adminium/meta@0.3.30
  - @adminium/adapter-mysql@0.3.30
  - @adminium/adapter-postgres@0.3.30
  - @adminium/adapter-sqlite@0.3.30
  - @adminium/add-on-contracts@0.3.30
  - @adminium/engine@0.3.30
  - @adminium/i18n@0.3.30
  - @adminium/llm@0.3.30
  - @adminium/schema-import@0.3.30

## 0.3.29

### Patch Changes

- 99b6a05: `adminium dev` listens on this computer only (127.0.0.1) unless `HOST`, the project's `.env`, its config or `--host` says otherwise, so an app's customer side loads with nothing to set; on any other address without `ADMINIUM_TRUST_PROXY` it says at start that a customer side will not load, where every public call used to answer 404 "Route not found". A quote of an order before the guest has chosen fills a required choice (a country) with one of its own values and shows it empty, as it fills a required name: it was refused, naming nothing. A public write refused without a reason the guest may hear is written to the server's log with its column and why (a column the table cannot store empty, a code typed with no add-on to read it), never a value. `app check` names the public create that leaves out a column its table cannot store empty. An app applied over itself says which columns it now lets be empty that their table keeps NOT NULL: an apply never changes that. The bounds a guest-typed number needs are written `rules.validation`, as the message now says.
- 7927882: A picture uploaded on a record's form now shows on the app's own pages. A form upload field the page's grid does not list (a generated app's picture column) was not treated as a file column, so the save never attached the file to its row and the public picture route refused it. Sample data that names one picture on several rows now gives each row a copy of its own; before, only the last of those rows showed its picture.
- 9c2bf86: A rule that runs when a row is made now also runs for a row that gets the key of a row deleted before it. On SQLite, deleting the newest row hands its number to the next row, and that row's rules never ran: in the Sales CRM a deal made just after the newest deal was deleted got no mark and no first history line. Deleting a row through Adminium now lets go of what its rules remembered of it; the earlier runs and their history stay.
- de58e95: "Add a model" loads the models by itself once a key is pasted (Ollama's at once), and has a "Load models" button beside the Model field, which is now a searchable list. Ollama starts on a model that runs on this machine; a `:cloud` model the account has no plan or credit for says so instead of reading as a failed connection, and a model the server refuses tools for reads as one that cannot build.
- 1994755: The Designer takes a Markdown file (`.md`, up to 200 KB) with a message. A `DESIGN.md` that describes a design system (colours, fonts, spacing, corners, do and don't) becomes the design of the app's own screens: the theme is set from it, the brief is written from it, and it stays with the session. Any other document is read as part of what you ask for.
- 05a246f: The Designer no longer says a model through OpenRouter cannot read pictures when it can. When a server's model list says which models take pictures (OpenRouter does), the Designer goes by that list. Otherwise it asks the model, and an answer that names both colours now counts in either order: Claude Sonnet 5.5 answered "Blue Yellow" every time. A server that refuses the picture is believed for five minutes, then asked again, so a passing error no longer marks a model as unable to read pictures until the server restarts.
- c2dc6be: A record whose file column names a file that belongs to another record, or to the Files library, no longer takes that file over. Before, pasting another row's picture link or a library file's link moved the file onto the new row: the first row lost the picture on its own pages, the library lost the file, and clearing or deleting the new row sent the file to the bin. The file now stays where it was. A record with a very long key also no longer re-attaches its own file on every save.
- 7927882: Replacing, clearing or deleting a record's file no longer moves it to the trash when the file belongs to another record that still shows it, as can happen when two rows name the same picture.
- 06f1817: A value a rule writes from the settings row can name who to write when the setting names nobody: `"else": { "staff": "<column>" }` beside `setting`, a staff column of the rule's record or one link further. An aftercare call is then given to the rep who sold the job when the business has named nobody for aftercare, instead of being left with no owner.
- fcd3f18: A rule waiting out its minute after a change no longer acts on a different row. When a row was changed and then removed inside that minute, the rule's run used to start anyway, and on SQLite it found the next row made, which is given the same number: a deal marked won and removed at once made a job for the deal made after it. Removing the row now drops its waiting runs, as an undo does; a rule that runs on the removal itself still runs.
- Updated dependencies [99b6a05]
- Updated dependencies [9c2bf86]
- Updated dependencies [de58e95]
- Updated dependencies [05a246f]
- Updated dependencies [06f1817]
  - @adminium/manifest@0.3.29
  - @adminium/meta@0.3.29
  - @adminium/llm@0.3.29
  - @adminium/adapter-mysql@0.3.29
  - @adminium/adapter-postgres@0.3.29
  - @adminium/adapter-sqlite@0.3.29
  - @adminium/add-on-contracts@0.3.29
  - @adminium/engine@0.3.29
  - @adminium/i18n@0.3.29
  - @adminium/schema-import@0.3.29

## 0.3.28

### Patch Changes

- d8cf1b2: A figure over a date or a time column is refused instead of answering `0`. `min`, `max`, `sum`, `avg` and `percentile` of a `date`, `time` or timestamp column answer `422` with `details.reason: "not-a-number"`, the column and the aggregation, and say what to ask instead: a `record-list` ordered by the column with a limit of 1. `count` and `count_distinct` are unchanged.
- d50a6e3: A mention's notice names the record only to somebody who can open it. A person mentioned on a deal they cannot open used to be told the deal's name (with no link); they are now told the table only. The name is read by a column the reader's own role shows, so somebody who opens the deal but may not read its name is told its number.
- ef21cc2: A writer held to their own rows, or their team's, can no longer make a row that is nobody's. A new row of a table that says whose its rows are must name somebody in one of the columns that decide it; left empty, the save is refused (422, the field marked `required`) instead of making a row its own writer could not read back. A role whose reach includes the rows nobody owns still makes one, a column Adminium stamps with the writer needs no name, and a writer nothing limits is not asked. An API key under such a role makes no row there: it can name nobody.
- d8cf1b2: A chart's week, month, quarter and year name the same day on every database: the period's first day at midnight UTC. Postgres cut them on the database's own clock (the host's zone when none was set), so July came back as 30 June 22:00Z on a server in Berlin and a screen put July's figure under June. A `date` column is cut as the days it holds. A column of times is cut on the connection's time zone where it names one (the venue's month, as its hours and days already were), on the UTC calendar where it names none. An hour of an instant is said with its zone on MySQL and SQLite, so a server off UTC does not move it.
- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- e9c44aa: A table can now say its rows take a resource for a time. `occupies` names the resource and the time (a start with its minutes or its end, or a whole day): no two counted rows of one resource overlap, so a room booked from two to three is not booked again at half past two. With `hours`, a table of the weekdays each resource works, a row on a day off is refused, and a timed row must lie inside the opening times; with `shared`, rows may share the time and only the hours are judged. It is the plain rule beside `booking`, with no kinds of visit, grid or window, and it is refused with the same codes. Needs Adminium 0.3.28.
- 68829fc: A rule's new row can take a value from the app's settings row and a day so many days on, a link can be held to the row written, and a rule's notices and mails carry only what each reader reads.
  
  - A `record.create` or `record.update` value may be `{ "setting": { "table", "column" } }`, read from the settings row as the rule reads the connection (a private table, a secret or personal column are refused; a staff column is filled only with somebody who signs in, else left empty and said in the run's log), or `{ "daysAfter": { "column" or "now", "days", "setting"?, "at"? } }`, a day so many days on, on the business's calendar. Words `automations.settingValue` and `automations.daysAfter`, Adminium 0.3.28.
  - `linkable.same` compares a column of the row a link names with a column of the row being written, or of the row a link of it names: a site visit's contact must work for the visit's deal's company. Judged also when a change moves the deal; refused `422` `not-allowed`, naming nothing of either row.
  - A row an earlier step of a run made (`{{steps.<name>.<column>}}`) reaches each person told or mailed as that person reads it: nothing of it for somebody who does not read its table or reach the row, nothing of a column they are not shown.
  - A mail to an address a column holds no longer fills the record's secret columns (by name, under `record.`, or written as a date or an amount). No mail carries a secret column.
- d50a6e3: A rule's notice to a role, or to people listed by hand, now goes only to those of them who can open the record it is about: a sales manager whose reach is her own team is no longer told of another team's quote (its number, its values in the title). Nobody left is a line in the run's log, not a failure. A notice about a removed row goes only to people whose read of its table is not limited to some rows.
- e7b4e1a: A rule now tells each person only what that person reads. A notice to a role or to a lead is written for each reader: a column their role is not shown is empty in theirs, as it was too. The person a staff column names is told and mailed only when they can open the record (else the step's other roles are told, or the run says nobody was), and a mail to them carries a personal column only if they are shown it; a step's own `recordUrl` no longer replaces the record's address. An amount read from a setting is no longer a way to read a table: the rule's author must read the table it is kept in (and one whose rows a condition counts), a secret or personal column and a private table are refused, and a run reads it from the row with the lowest key, as a rule reads the connection. A run keeps only the columns of the record as it was that its rule reads, never a secret one, and lets go of them when its job gives up. A co-lead of somebody's own team is no longer told as their lead.
- 4a587ff: A table whose rows take a resource for a whole day (`occupies` with `day`) can now name the last day too. With `until`, a row takes every day from its `day` to its `until`, both counted, and an empty `until` means it has no end. No two counted rows of one resource may share a day, so a person cannot have two covers that overlap, and a cover "until further notice" blocks every later one. The overlap is refused with `BOOKING_TAKEN`, and an `until` before its `day` with `BOOKING_OUT_OF_RANGE`. Needs Adminium 0.3.28.
- d50a6e3: A staff column is no longer read as a link to another table because of its name. A site visit's `rep_id` (a person's id) beside a `reps` table was followed into the rep profiles: on Postgres a message about the visit could not be prepared at all (a text compared with a whole number), and on SQLite and MySQL a person's id was compared with a profile's number in silence. Adminium now drops a link it guessed from a column that holds a staff member, everywhere it reads links (messages, rules, mentions, row limits, the data routes); a foreign key the database keeps, or one an app or a person declared, stays.
- 68829fc: An add-on now says how far an app's role may go on each of its tables (`requiredSchema.tables[].appGrants`): which actions, and which columns it may read, change or fill in, or which never. What an app's `roles[].tables` asks past it is left out and named (`narrowed`, `skipped: "ceiling"` or `"not-offered"`), and a grant on such a table always carries its column lists. An add-on that says nothing is held by its own shape, as before. The install check lists each role's hold on an add-on's tables with its columns, under the add-on's row. An app update whose roles would hold more of an add-on's tables than the running version is refused with `ROLE_TABLES_WIDER` until it is sent with `"roleTables": true`; Studio's update check shows what is new, and Update sends it.
- 1f79d90: What an owner took away from an app's role on an add-on's table stays taken away when the add-on is switched off and on again, or removed and installed again: the grant was given once, and is not given a second time. A ledger's rules list (`GET /ledgers/:addOn/:ledger/postings`) tells a person only of the rules, and their counts, on tables they read, and the list of every table a rule can be drawn from (`…/sources`) needs the grant that changes what a table means.
- 3733d1f: An app may add an effect to a table built on an add-on's shape, through a link the app itself added: sending a quote withdraws the one it replaces, in the same write. An effect may now move a row of a table that has effects of its own, as long as the state it sets is not one those effects start from.
- e54570c: An app can now shape its own section of the sidebar, and say where its records open. A page with `"offRail": true` in its `nav` is kept off the sidebar: it still opens by its address and is still found by search, the command palette and the assistant, for whoever may view it. `navLinks` adds entries that are not pages: a screen of the app's staff side, the dashboard's Automations or Emails showing only what the app brought (`/automations?app=<key>`, `/email-templates?app=<key>`), or the app's own settings. Each is listed only to somebody who can open it. And `records` on the staff side says where a table's record opens there (`{ "deals": "/deals/{id}" }`): a notice, the button of its email and a search hit then open the app's own screen for somebody whose role opens the staff side, and the dashboard's record page for everybody else. Somebody who is signed out is sent to sign in and brought back. A rule's notice email now carries a full address (the mapped staff host, else the server's public address) where it used to carry a bare path. The address sign-in hands back to is checked more strictly: a path of the same address only, and never `/\host`. All three words need Adminium 0.3.28.
- 4e7ebd4: An app's starting rows (`seeds`) are written by its install, as an add-on's already were: once, after the tables and their rules exist, into tables that are still empty. An update writes the rows of the tables that version brings and of no other. A refused row stops the install at a new `seeds` step with none written. The manifest check now reads an app's `seeds` (own tables and columns only; no table built on an add-on's shape, no private table, no staff member), and a manifest that has them needs `compatibility.minAdminiumVersion` 0.3.28 or later. Earlier releases accepted the block and wrote nothing.
- 96d2faf: A board page can take its columns from a table. `config.board` on a `page-board` names the column a card is placed by and, with `columnsFrom`, the table whose rows are the board's columns: every row of it in its own order, a row with no card too, so a team adds, renames and reorders its stages with no update of the app. Without `columnsFrom` the column is an enum of the app's choosing, whatever its values. Each column's header shows the count the server made of its cards, and up to two `totals` (a sum or an average of a number or money column, money in the install's currency), over the rows the person may read; the count is no longer the number of cards listed, which stops at 200. A drop that is refused puts the card back and now says why, on the board and aloud, in the server's words: on every board, an enum board included. A link that holds a number places its card (it landed on no column before). The kit's `Board` takes a `count` and a `total` for a column and shows a rejected move's message, and `useRecords` takes `measures` to read such counts and sums with the rows. A board may be of some of its table's rows: `config.board.only` names one to three columns and the value, or the values, each must hold (`"only": { "state": "open" }` is a pipeline of the open deals), and the cards listed and each column's count and totals are of those rows alike. For that a read-time measure (`compute`) takes a `where`, up to three `{ column, in: [values] }` on the table it folds, all of which must hold; a measure whose `where` names a column the reader may not read answers `null` with the `_masked` marker, as a measure over a table they may not read does. The kit's `useRecords` measures take the same `where`. Needs Adminium 0.3.28.
- 33e06bb: A board page says more. Its page's `config.board` may give each heading a badge read from the column's own row (`columnsFrom.badge`: a stage's odds), a card the name of a linked row, a person by name, an amount, the days since a date as the server counts them and a day (`card`), and the board one sentence above its columns (`note`). A heading with two totals shows both in full. A chart grouped by a staff column, and a list that asks (`people`), call a person by name and never by id, by the people list's rule; somebody it does not name is "Unnamed person". A dashboard card may be a whole team's figures (`"kind": "team-figures"`): counts and sums a person, a target and its cover, answered only to somebody no row limit holds on the tables it reads; anybody else is told the figure is the whole team's and is shown none.
- c29f6e6: An app's console and its e-mails say more, in the reader's language and money:
  
  - An app's e-mail may name the person a staff column names: `{{visit.rep_id.name}}`, `{{was.rep_id.name}}` and `{{row.rep_id.name}}` are that person's name as the people list gives it, and nothing else of them. Somebody suspended, only invited or removed reads empty.
  - A dashboard card may belong to a part of its app (`"module"` on its layout entry): it is not drawn while that part is off, and a layout saved meanwhile keeps it. An install that leaves a part out leaves out its cards, and any card over one of its tables, so the page stays whole.
  - A table card's column headings may come in other languages (`columns[].labels`).
  - A page link may open one screen of the app's own staff side: `"@staff/approvals"`. The path stays inside the side.
  - A column an app declares as money (`"semantic": "money"`, a `money` column or `"scale": "currency"`) is money on a board's headings and cards and in a chart's "Show data" table, whatever it is called; a chart's table writes a sum of any money column in the card's currency.
  - Several changes of one row within one second (MySQL keeps whole seconds) are each their own run of a rule, as on the other engines; the oldest of three quick stage moves is no longer lost.
- 655a465: A stamp that copies a column of the row (`stamp.set.copy`) is taken for a column of any kind, a number and a date as well as text, and is refused only where it would land in a column of another kind. An install now stops, by name, on a rule it judges wrong for a table it made itself, instead of installing the app without the rule and saying so only in its reply; a rule left out for the operator's sake (they keep their own, the table is shared, an add-on is not there) is still only skipped.
- c29f6e6: A column may now hold files a signed-in person uploads for it: `"rules": { "file": { "accept": ["png"], "maxBytes": 524288 } }` on a text column keeps one (a customer's signature), and with `"maxCount": 6` on a json column a list (a job's photos). The upload takes only the column's kinds and size, judged by the file's bytes, and keeps a picture without the place it was taken or the device. A save may name only a file its writer uploaded and no record holds yet: another record's file, a colleague's upload, or a picture sent unclean through another door is refused `422` (`file-not-here`, `file-type`, `file-too-large`, `too-many-files`), and an import, a rule or the public API names none. A file a record keeps is read with the record and changed only through it (`409 FILE_HELD` on the file routes). The kit gains a signature pad (`signature`) and a photo field (`photos`) for an app's own screens, and somebody whose role opens only an app's screens may now upload, read back and throw away such files. A create sent again under its retry key is now answered with the row the first made before anything of it is judged or hooked again.
- 8bc1e22: A file named in a column that holds files is judged on every way of saving a row: a bulk edit, a save through a table's own rules, a child row and the public API now refuse another record's file, somebody else's upload, a picture not yet cleaned and a file of another kind, as a single save always did. An app update that drops a limit on which rows or which values its role may reach in an add-on's table now counts as giving that role more, and waits for the owner's yes. A link to one screen of an app's own side served by the same server opens it, and one whose address would lead off the server draws no link.
- 643da19: A total that takes the newest row's value (`rollup.latest`) holds the column that keeps the row's key to the type of that key, in the manifest check and on the server, and says so when the child table has no key of one column. The people picker (`GET /people`) searches by name in the query itself and answers the first by name, so an old account is no longer pushed out by newer ones whose address happens to match. A warning that an app's table stops being private is matched by the app's own table, not by a table of the same name in another schema.
- a420ab7: Handing a person's rows to somebody else is narrowed. It happens only as the person is suspended or removed (`DELETE /users/:id?handTo=<id>`, or the hand-over route for a suspended person), so the server moves no row for a removal it then refuses. Only the columns that decide whose a row is move; a column that records who approved or made a row keeps its name. The taker must be active and hold a role that reads every table concerned. A Super Admin's rows are a Super Admin's to hand on. Each table gets its own audit entry. A database's rows move in one transaction and the reply says what really moved, and which database could be counted and not written. Rows of private tables are said to exist and are never counted or named.
- c5fd399: A record's hand-over button no longer gives a row to somebody whose roles do not read its table (the row would then answer to nobody but an admin). It is refused with `cannot-open`, as handing over everything a person holds already was.
- ba19440: A code marked as one no staff member reads (`code.hiddenFromStaff`) is now left out of what the data routes answer too: a list, one record, a record's history and a write's reply, for every role and the Super Admin. Until now only exports, search, live updates and dashboard cards left it out.
- 6091993: A code marked as one no staff member reads (`code.hiddenFromStaff`) is now also left out of the live update of its row, for every reader, and is no longer a placeholder a rule's text can print.
- 3afa60e: The menu offers **Import data** only to somebody who can bring a file in to at least one table. The session bootstrap says so in a new field, `canImport`: true for a Super Admin, and for a role that holds the import on a table (by name or by a wildcard) of a connection that is neither paused nor read-only; a table of a part of an app that is switched off does not count. It is a hint for the menu: the page still opens by its address, and the import itself is judged for the table chosen, as before.
- 723027b: An import matches each line on its value as the column keeps it. A customer number kept as a code (`normalize: "code"`) typed `c-1003` in a file now finds the stored `C1003`, in the preview and the run alike, and two spellings of one number in one file are one line made and one line already here. Before, the preview called such a line new and the run then refused it at the column's unique index.
- 96d2faf: The import wizard takes rows pasted from a spreadsheet (tabs, semicolons, with or without a row of names), matches lines on a column so a row that is already in the table is left as it is (`skip`) or updated, and shows what will happen to each line before it runs: new, already here, or refused with its reason (`GET /imports/:id/preview`). For somebody held to some rows, a line that matches a row they do not reach is refused as `ALREADY_EXISTS` rather than failing in the database. The kit's `ImportWizard` gains `matchOn`.
- d8cf1b2: A file brought in runs the table's stamps. Each line is a create or a change by the person who brought the file: a stamp (`now`, `user-id`, `user-name`, a `byOrigin` value) is written into a column the line leaves out or leaves empty, and a value the line carries is kept. A role that may not write a stamped column that must hold a value (`received_at`) could bring no row in at all: the preview said "new" and the run refused every line. A line that updates a stored row fires the stamps a change by hand would. An empty cell under a column a stamp or a default fills is a cell left out, not a line refused. `user-name` is the person's name, not their id. Sample data, seed rows and undo still stamp nothing.
- 1974f03: An import that updates the rows its lines match is held to the role's column limit, as a change by hand is. A matched line that changes a column the role may not change, or a row in a state it may not change, is refused with `COLUMN_FORBIDDEN`; the rest of the file goes on. Before, a limited role could rewrite any column of a row it may update by bringing in a file.
- 66579fe: A role's `writable` list now holds for a json column on Postgres and MySQL. Those drivers answer a json value as an object, and any two objects compared as unchanged, so a limited role could rewrite a json column outside its list (SQLite refused it). The value sent is now compared as a document with the one stored, in any key order; anything in doubt counts as a change.
- d8cf1b2: A create with a retry key (`clientKey`) works on a table whose rows take a resource for a time (`booking`, `occupies`). It was refused `409` "written one at a time", so the one table where a second row hurts most could not be retried safely. One row is now placed under the rule's lock and judged as a create with no key is; the same key again answers the row the first made (`replayed`); another key for a time that is taken is refused `BOOKING_TAKEN`. A create with rows below it is still refused.
- caa5f1c: The board can be mounted on an app's own staff screen: `mount('board', element, props)`. The screen gives columns and cards as plain data and saves a move in `onMove`; a save it answers `{ refused }` (or rejects) puts the card back and says the reason on the board and to a screen reader. Cards move by mouse or by keyboard, right to left where the language is, and the columns scroll sideways inside the board on a narrow screen. A card can carry a subtitle, a figure, plain and labelled lines, a tag, an owner and a reference, all as text the app has written. The kit's styles need no Tailwind on the app's page and style nothing outside the kit's own wrapper. `kit.styles` in the staff side's `surface-config.json` is now a list of every sheet of the kit (it was one name or `null`).
- d6b1b5f: The import wizard can be mounted on an app's own staff screen: `mount('import', element, props)`. The screen names the table (or a few to pick from), its columns and which of them no two rows share, the modes this person is allowed and the config's `csrfToken`; the part pastes or uploads, maps, shows what each line would do, runs, and tells the screen what the import did. It is the dashboard's own wizard, now one component with two hosts, and it reads nothing of the dashboard. Somebody whose role opens only an app's screens may use the routes of one import, each of which still asks the table's own rights. The wizard now says in words when the right to update is missing, when a paste is too large and when a run is refused, and no longer shows "failed" for a moment before an import's first answer. The words of the setup checklist, the audit log, the desktop app's capabilities card and the command palette are fetched with their screens instead of with the first paint.
- 64ab81f: The project UI kit (`@adminiumjs/adminium/ui`) gains four parts: `TextArea`, and three that are loaded when first drawn — `Board` (cards in columns, moved by drag or by the keyboard, put back when the save fails), `ImportWizard` (the import wizard for one table) and `MapView` (pins with a list beside them).
- 79940bf: The map can be mounted on an app's own staff screen: `mount('map', element, props)`. The screen gives pins and areas as plain data and the `maps` of its side's config; it hears a pick in `onSelect` and saves a dragged pin in `onMovePin`, and a save it answers `{ refused }` (or rejects) puts the pin back and says the reason above the map and to a screen reader. With maps switched off the part shows its list and asks nothing of the map server; when that server cannot be reached it shows the list and says so. A route's legs come from a function the screen gives (`POST /api/v1/geo/route`), and `update` leaves the person's view, the picked pin and a pin being dragged as they were. The map's sheet holds the map library's own styles under the kit's wrapper, so nothing outside it is styled. The dashboard's two-factor step is now fetched when it is needed instead of with the first paint.
- bbd6da0: An app's own staff screen can draw one of Adminium's larger parts without bundling it. The server serves the parts as files of its own under `/assets/kit/`, and the staff side's `surface-config.json` names the one to import (`kit.entry`, with the contract's number) beside `maps` (whether maps are on, and where from). A screen imports that file and calls `mount(part, element, props)`, which answers `{ update, unmount }`; the part is drawn by Adminium's own React, in the person's language, with styles held inside its own wrapper. The mention text area is the first part: it stores a person as `@[Name](usr_…)`, as the dashboard's box does. Someone whose roles open only an app's screens gets a plain text box there, since they may not read the people list.
- 65298e7: A link into a table the writer does not read at all is now judged, where that table says whose its rows are: the writer may name a row that is theirs by the table's own ways, and no other. Until now only a writer who read the table in part was held to the rows they reach, so somebody with no read of it could hang a row on any record by its key and read whatever the new row copied from it. The refusal is that of a link to a row that is not there. A file brought in is judged the same way. Tables that say nothing of their rows are unchanged.
- 89b06de: An app whose only public door is a shared link (a quote its customer opens by the link in an e-mail) can now have a customer side: the side's config is served with the link's own key where the app has no `customer` key. Before, the page behind the link could not load.
- 723027b: A foreign key may now name only a row that meets some conditions: `"rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } }` keeps a quote line to price-list lines still offered. A new row, or a change that moves the link, naming a row that does not meet them is refused `422` with the field's code `not-allowed`, for everybody and on every door (a form, a bulk edit, an action, an automation, an import, the public API); a row already naming one retired since keeps it while its other columns change. An operator can set the same rule in Studio. Studio's save also keeps the staff, mention, place and area rules an app installs with their own column again: before, a save on a connection holding them was refused.
- e514388: An app can write to people about a row that is removed: an outbox producer with `onDelete` queues one message for each removal (from the dashboard, a bulk removal, the app's own screen or a public entry), with the removed row's values kept in `was` for its template. For a table named so, a message no longer stops the row it is about from being removed: as the row goes, each message that named it lets go of its link and stays in the log, and one still waiting is skipped as no longer needed. An app's own people (`app:<key>:staff`) can read which of the app's shipped rules are switched on: `GET /api/v1/apps/{key}/rules` answers each rule's key, its name in the reader's language and its switch, and nothing else of a rule; a staff side asks it with `staff.rules()`.
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.
- dba5e78: A kept total can be the newest child row's value instead of a sum or a count (`rollup.latest`): a deal's amount is the total of its last sent quote, kept in the statement that writes the quote, with the key of the row it took beside it.
- 64ab81f: An app can be made of parts its owner switches on and off (`modules`, with `"module"` on a table, a page, a rule, a document, an email producer and a public entry, and `"modules"` on a role). A part that is off has no pages, starts no rule, draws no document, queues no email, closes its public entries, and its roles hold nothing on its tables; its records stay, a role of another part that is granted them goes on reading them, and nobody writes them. The app's settings page has a **Parts** card whose switches ask first (off lists what is open in the part; on says nothing is caught up), and the install check has a tick per part. A part built on an add-on the app only suggests is left out of an install without that add-on and put in when the add-on is connected, so such a table no longer makes its add-on required. A role's name can be given in several languages (`names`). An app that shows maps (`"maps": true`) makes its install ask, once for the whole install, whether maps are shown.
- 68829fc: The console's people screens and two switches a person keeps on their notification settings.
  
  - **People and Teams.** The user list is called People, and has a Teams column (which teams each person is in, and which they lead). Teams is a page of its own beside it: a table of each team, its lead and its members, and a side sheet that holds a team's name, members and leads as a draft until "Save team".
  - **Suspend asks "Hand their rows to…"**, as Remove does: the rows are listed by table, and the person who takes them is named in the same call that suspends, so a refused suspension moves nothing. "Nobody for now" leaves them where they are; a suspended person's row has "Hand on rows" for later.
  - **Which rows a role reaches** speaks in the design's sentences ("Only rows of Deals where Owner is this person.") with the three choices "All rows · Their team's · Their own". A table reached through its parent is described like any other, not as "Follows".
  - **Quiet hours and Summaries are two cards**, each with a switch the server keeps (`quietOn`, `summariesOn` on `/api/v1/me/notification-schedule`, migration 0059). Quiet hours switched off hold nothing and keep their hours; summaries switched off are "not me": no rule makes this person one, a summary already waiting is not sent, and their day and time are kept. A summary they ask for themselves is still sent. A write that leaves a switch out leaves it as it was. The cards say that quiet hours hold only the e-mail.
  - The words of `/account` and `/account/preferences` now load with those screens, not with the first paint, which makes room for the rail's two new entries.
- 409246f: A writer held to some rows who names somebody by a plain change, in a column whose `belongs` way lets anybody be named (`set: "anyone"`), is held to what a hand-over button is: the person must be able to work the row, or the change is refused 422 with the field marked `cannot-open`. The button was the only door that asked before.
- 3a89ed0: A move may have a last day: `requires.notPast` names a date column of the row, and the move is refused for every writer once that day has passed where the business is (`409` `STATE_DATE_PASSED`, told to a customer as `PUBLIC_TOO_LATE`). An app may add it to a move of a table built on an add-on's shape, so a quote is accepted or declined no later than its `valid_until`, by staff as much as by the customer. A public entry may ask for a column only with some values of another (`requiresWhen`): the name typed with an Accept, and never with a Decline. A share link's key every entry of which belongs to a part is left out, and made, with that part.
- be202a2: A record's history now also lists what a rule wrote to the record, under the rule's name, cut to the reader's rows and columns exactly as a person's change is. The second page of a record's history is no longer refused as a malformed cursor.
- 4a587ff: A message about a row can now be answered to the person who owns the row. An outbox producer, and a rule's email step, may say `"replyTo": { "staff": "owner_id" }`: the message then carries, as its Reply-To, the sign-in address of the staff member that column names, looked up when the message goes. Both may name a staff column one link away (`deal_id.owner_id`, the owner of a quote's deal). With nobody there (an empty column, or a person who is removed, suspended, only invited or a sample person) an outbox message falls back to the house's own Reply-To if it has one, and the message is sent either way. Only a staff column can be named, never an address. Needs Adminium 0.3.28.
- 6a447d1: A role's row limits are stored only where they hold. Saving a role refuses a limit for an action the table's own grant does not give, a limit on a table that is not there, is private or does not say whose its rows are, an "only while" on a column that is hidden or missing, and a save that would take a limited table's own grant away while a wider grant still gives it. The preview of how many rows a person would reach is answered only to somebody who reads the table. The Rows dialog no longer gives a role back an action it lost, saves against the grants as they are now, and keeps an app's "only while" when "Every row" is chosen. A live list no longer drops a row when a file is attached to it: a row handed to a colleague arrives marked, and only the mark lets go of it.
- 88b2baf: A list read by somebody held to some rows is faster: the rows they reach through a listing or a parent are worked out once for the read, not once a row.
- d50a6e3: Five words for a rule, each needing Adminium 0.3.28. A relative condition of a scan or a condition step may read its amount from the app's settings row: `"right": { "amount": 7, "unit": "days", "setting": { "table": "settings", "column": "nudge_quiet_days" } }` reads the number at each tick, and keeps 7 while the setting holds none. A notice may go to the lead of the person a staff column names, never to that person: `"to": { "column": "asked_by_id", "lead": true, "else": { "roles": ["admin"] } }` tells whoever leads a team she is in and can open the record, and the `else` roles when there is nobody. A rule run by a change reads its record as it was before it, `{{was.<column>}}`, in a notice, in a value it writes and in its e-mail; the row as it was is never shown in Workflow Logs and is dropped when the run ends. `{{<staff column>.name}}` is the name of the person a staff column names. A rule's e-mail to a person may carry `{{recordUrl}}`, the record's address, given only to somebody who can open it.
- 036d404: An app's sample rows for an add-on (`sampleData.addOns`) may bring the add-on's things and ask it for their stock. A row of a table the add-on's ledger also writes is taken when a role of the add-on may create such a row by hand, without any column the ledger keeps. The file's new `moves` are changes of state made as real saves once its rows are in, so the add-on's own ledger writes what follows (a receipt posted: stock in). What the ledger wrote is listed as the app's sample and leaves with it; a move that is refused undoes the whole file and says why.
- d396106: A sample row marked `"@onlyIfEmpty": true` may add `"@fillEmpty": true`: when the table already holds its one row (a settings row the install wrote), that row takes the sample's values in the columns it holds nothing in, never over a value. Removing the sample empties those columns again where nobody changed them since, and leaves the row.
- f6ad6ad: An app's sample rows can take numbers in a series of the app's own. A gapless `sequence` marked `"sample": true` is given by each sample row, with the text written from it (`"code_seq": 7, "code": "J-07"`), and the next real row follows the largest; it is refused on a table built on an add-on's document, whose numbers stay off limits to a sample. Needs Adminium 0.3.28. A text column that links into an add-on whose keys are numbers now answers a value that could never be a key with "not found" on every engine, where Postgres answered with a database error.
- dba5e78: An app's sample data can bring its own people and teams (`sampleData.people`, `sampleData.teams`, and `{"@person": "<key>"}` in a sample row). They are staff marked as sample people: they cannot sign in, are never mailed, and go when the sample data is removed.
- 38a6381: A role's read, update or delete of a table may name several reaches, any one of them enough: an account manager reads every won deal, and an open deal only while he is listed on it (`"rows": { "read": [{ "reach": "all", "while": { "column": "state", "in": ["won"] } }, { "reach": "own" }] }`). Each reach is its own whole test, as two roles' are. A listing a table is read `through` may count only while a column of it holds some values, or is empty (`"while": { "column": "ended_on", "isNull": true }`): a member row whose end is filled in lists nobody, at once, on every read, and a dashboard figure kept for a moment is dropped when the listing changes. A row hung under its parent (a deal's comment) is hung only under a parent the writer's own reach of that table reaches: the account manager comments on a deal he is on, and on no other won deal he reads (403, reason `parent-not-theirs`). The role editor shows several reaches in words, keeps them through a save, and says when a listing counts. Both words need Adminium 0.3.28.
- e54570c: A summary's section can read the rows of the people its reader leads (`"reach": "team"`), add columns up over every row (`sum`), list a line a person (`"by": "owner"`) and measure a sum against a target (`target`). Each is read as the person the summary is for, when it is sent: a figure their role cannot answer is left out, never zero. A summary says when its figures were read; a signed-in person can ask for their own with `POST /api/v1/me/summaries/{ruleId}/send`, three times an hour; and a summary job can no longer be queued by hand. Needs Adminium 0.3.28.
- 10ecd5c: A rule can tell the people a table lists against its record: `"to": { "listed": "deal_members" }` on a notice, `"to": { "kind": "listed", "table": "deal_members" }` on an e-mail (one each), from an app's manifest or the rule editor. Only those listed who can sign in and open the record when the step runs are told; a suspended or sample person, somebody whose role does not reach the row, and a cover outside its dates are passed over. The install check's Parts card now draws a part that waits for an add-on under that add-on, names the roles the ticks leave with nothing to open, and says what the install will make (tables, roles, rules) worked out from the ticks; the app page's Parts card draws its parts under their add-ons and names the roles left with nothing.
- 64ab81f: Rules can tell the person a record belongs to: a notice or an email to a staff column of the record (or of a row it links to), once for each spell a row meets the conditions, a summary for each person of their own rows, and a row one step makes read by the steps after it. Each person can set quiet hours and when their summaries are sent; an urgent notice is not held.
- 96d2faf: The map is drawn by MapLibre from the install's map server, in the light or dark style, and Leaflet and the CARTO tiles are gone: the server's address reaches a signed-in page with the session and is written nowhere in the build. A map is never a blank frame: when the map server cannot be reached the list of places is shown under "The map could not be reached. Here is the list.", and with maps switched off (Settings → Maps, the operator, or the desktop app) the list is shown under "Maps are switched off", with no map code fetched and nothing asked outside. `MapView` also draws pins known only by their town (hollow, "by town", spread in a ring when several share one), a pin dragged to the exact spot (`onPlace`), areas and the drawing of one (`areas`, `onAreaChange`), and a route with each leg's length (`route`, `units`: "about" for a straight line, "unknown" where there is none). A record's place column gets a field of its own (type a town, paste coordinates or a map link, "Where I am", or drag the pin) and an area column the drawing of the shape; a list shows a place by its name and an area by its point count. Settings → Maps has the two switches and says which server learns what.
- 1408627: "Their own rows" now says by which way. The columns that decide whose a row is are changed only by somebody the stored row names in one of them, or who leads that person: a helper listed on a row, a cover, or the owner of its parent works on the row and can no longer take it or give it away (403, `not-theirs-to-give`), the hand-over button included. A role's row reach gains `by`: of the rows the person reaches, only the ones a staff column of the table names them in, so an app can let everybody on a deal read its notes and each change only their own. The Rows dialog shows the narrowing and keeps it.
- dba5e78: A role can be held to some rows of a table: a person's own, their team's, the ones nobody owns yet, and only while a column holds a value. A table says whose its rows are by a staff column, a listing in another table (which may have dates), or its parent (`belongs`); a role's `limits` say which rows its read, update and delete reach (`rows`); a table marked `private` is read by its own people and by nothing else. Roles & permissions has a **Rows** dialog per role that says each limit in words and counts what a chosen person would see; Settings → Team has **Teams**, whose leads reach their members' rows; deleting an account for good first hands the rows that name the person to somebody else.
- Updated dependencies [96d2faf]
- Updated dependencies [e9c44aa]
- Updated dependencies [68829fc]
- Updated dependencies [e7b4e1a]
- Updated dependencies [4a587ff]
- Updated dependencies [68829fc]
- Updated dependencies [3733d1f]
- Updated dependencies [e54570c]
- Updated dependencies [4e7ebd4]
- Updated dependencies [96d2faf]
- Updated dependencies [33e06bb]
- Updated dependencies [c29f6e6]
- Updated dependencies [c29f6e6]
- Updated dependencies [643da19]
- Updated dependencies [96d2faf]
- Updated dependencies [0c63050]
- Updated dependencies [d6b1b5f]
- Updated dependencies [64ab81f]
- Updated dependencies [723027b]
- Updated dependencies [e514388]
- Updated dependencies [64ab81f]
- Updated dependencies [dba5e78]
- Updated dependencies [64ab81f]
- Updated dependencies [68829fc]
- Updated dependencies [3a89ed0]
- Updated dependencies [4a587ff]
- Updated dependencies [d50a6e3]
- Updated dependencies [036d404]
- Updated dependencies [d396106]
- Updated dependencies [f6ad6ad]
- Updated dependencies [dba5e78]
- Updated dependencies [38a6381]
- Updated dependencies [dba5e78]
- Updated dependencies [e54570c]
- Updated dependencies [10ecd5c]
- Updated dependencies [64ab81f]
- Updated dependencies [96d2faf]
- Updated dependencies [5b917c8]
- Updated dependencies [1408627]
- Updated dependencies [dba5e78]
  - @adminium/manifest@0.3.28
  - @adminium/meta@0.3.28
  - @adminium/add-on-contracts@0.3.28
  - @adminium/i18n@0.3.28
  - @adminium/engine@0.3.28
  - @adminium/llm@0.3.28
  - @adminium/adapter-mysql@0.3.28
  - @adminium/adapter-postgres@0.3.28
  - @adminium/adapter-sqlite@0.3.28
  - @adminium/schema-import@0.3.28

## 0.3.27

### Patch Changes

- 0c42349: The Designer's Code tab can be searched. Ctrl+F (Cmd+F on a Mac) looks for words in the open file: every place is marked, the bar says which one you are on, and Enter goes to the next. The field above the file list looks in every file you can open there, and lists each place by file and line; choosing one opens the file at that line. Both can match case and whole words.
- 0c42349: The Designer has an effort menu beside the model's own, for a model that takes the setting: it lists the levels that model takes, and a model that takes none shows no menu. The Designer can put pictures you attached into the app it builds, as a file of the app or on a sample row. In a table, a column that shows a linked row's name starts at the same edge as other words; it was set at the far edge, as a number is.
- 0c42349: The Designer's preview has a "Pick an element" button on an app's staff and customer sides. Click it, then click any part of the page: the element shows as a chip above the message box, and the message you send is about that element. The Designer is told its tag and classes, the words it shows, what it sits in and how large it is drawn, and looks for the code that draws it. Esc stops picking.
- 0c42349: The Designer looks at the page again after it builds. When it built the screens and then applied the app, which is what it does in almost every turn, it waited half a minute for the preview and then finished without having seen the page, so it could say a change was made when nothing looked different. The picture it is shown is also right now on a page whose sections are sized by the window's height. A file edit that changes nothing is no longer reported as an edit, and the Designer no longer tells you to refresh the preview.
- 0c42349: The Designer's preview has a "Take a picture of a part of the page" button on an app's staff and customer sides. Click it, then drag over the part you mean: the picture is attached to your next message, so you can say what is wrong in it before you send. The page in the preview draws the picture itself, so nothing is asked of your screen. Esc stops the drag.
- d33ce68: An app installed again on tables of its own (its earlier tables were dropped, or were an older version's under plain names) starts its sample afresh: the earlier install's list of sample rows is no longer counted with the new one, which doubled the count shown. Rows an earlier version left behind stay as ordinary rows.
- Updated dependencies [0c42349]
  - @adminium/llm@0.3.27
  - @adminium/engine@0.3.27
  - @adminium/adapter-mysql@0.3.27
  - @adminium/adapter-postgres@0.3.27
  - @adminium/adapter-sqlite@0.3.27
  - @adminium/schema-import@0.3.27
  - @adminium/add-on-contracts@0.3.27
  - @adminium/i18n@0.3.27
  - @adminium/manifest@0.3.27
  - @adminium/meta@0.3.27

## 0.3.26

### Patch Changes

- c211312: An app can have a phone app for its customers: a third side, `mobile`, an Expo (React Native) project in `apps/<key>/mobile/`. `adminium app new <key> --mobile` writes one, and the Designer's "what to build" menu has **Mobile**. Adding one installs Expo's packages (about 350 MB), and a person is asked first; `adminium app approve-build` gives that yes for a phone side that came from elsewhere.
  
  In the Designer the preview has a **Phone app** side: the app in a phone's frame, built for the web by Expo. **Open on a phone** shows a code that a phone with Expo Go, on the same network, scans to run the real app against this computer's data. Nothing is sent to anyone else, and the Designer itself stays on this computer. A phone side is a preview of a project being designed or developed: `adminium start`, a packed app and an installed app never serve it.
  
  An app with a phone side gets an **app key** (`adm_app_…`) beside its customer key when it is installed. It reaches what the customer key reaches, needs no `Origin`, and is refused from a browser. Studio's API keys page lists it as "PHONE APP"; an update that adds a phone side asks before making it. A server key is now also refused when a request carries `Sec-Fetch-Dest`.
  
  New skill for coding agents: `adminium-mobile`.
- Updated dependencies [4f48542]
- Updated dependencies [c211312]
  - @adminium/llm@0.3.26
  - @adminium/manifest@0.3.26
  - @adminium/meta@0.3.26
  - @adminium/i18n@0.3.26
  - @adminium/engine@0.3.26
  - @adminium/adapter-mysql@0.3.26
  - @adminium/adapter-postgres@0.3.26
  - @adminium/adapter-sqlite@0.3.26
  - @adminium/schema-import@0.3.26
  - @adminium/add-on-contracts@0.3.26

## 0.3.25

### Patch Changes

- The desktop app builds apps. It opens on a first screen with four choices: build an app by describing it (Adminium Designer on your own computer, with the Node, npm and, when you ask for it, the git it needs carried by the app), open a folder that holds a project, connect to another Adminium, or use your own database as before. A project is a folder: its apps, its data and its key. A folder somebody sent you is opened only after you agree to run it, and the app says what it found in it: its data, its key, the accounts it came with, an older Adminium, missing packages.
  
  A project is built or shared, never both. Shared, it is on your network with the Designer off: the app shows the addresses and a QR code, keeps the port, and keeps the computer awake. Before the first share you choose an email address and a password, which other devices sign in with. On your own computer the app goes on signing you in as the project's owner. A shared project answers only to your computer's own names and addresses on its port, and refuses any other.
  
  Model keys you add in the app are kept by the app, in the system's key store where there is one, and never written into a project. "Export this project" makes one ZIP, with the data and the key or with the apps only.
  
  The Windows installer carries the same app and is not code-signed.
- Updated dependencies
  - @adminium/meta@0.3.25
  - @adminium/i18n@0.3.25
  - @adminium/engine@0.3.25
  - @adminium/llm@0.3.25
  - @adminium/adapter-mysql@0.3.25
  - @adminium/adapter-postgres@0.3.25
  - @adminium/adapter-sqlite@0.3.25
  - @adminium/schema-import@0.3.25
  - @adminium/add-on-contracts@0.3.25
  - @adminium/manifest@0.3.25

## 0.3.24

### Patch Changes

- bd16293: The assistant has a button on an app's own staff screens, opened by themselves at `/apps/<key>/staff/` or on a domain attached to that side. A signed-in person whose role may use the assistant gets it in the bottom corner; the first press opens the same panel as in the dashboard, as the general assistant with the app named. It is the same assistant: the same permission, the same limits on what a role reads, the same switches, allowance and confirmation.
  
  The customer side of an app never has it. Nobody signed out sees it. Inside the dashboard, where an app's staff screens are framed, the dashboard's own button serves.
  
  Settings → AI has a switch, "On your apps' staff addresses", on by default: off keeps the assistant in the dashboard without touching roles.
  
  A person whose roles are all screens-only reaches the assistant only when an administrator has given their role the assistant permission (no role has it by default, and an app's manifest cannot grant it). They can ask about their app's data and where things are done; the conversations of the dashboard's document pages are not opened for them.
  
  A file of the dashboard's build that does not exist now answers 404 instead of the dashboard's page.
- de3da76: The assistant can read its replies to you, with your browser's own voice: nothing is sent anywhere for it. Each reply has a speaker at its end. The panel's header has your own choices (read replies aloud as they arrive, the speed, and a voice where the browser has several for your language), kept with your account.
  
  It reads what the assistant said and one short line for a draft or a change, never the draft or the change itself. It stops on stop, Escape, a new message, closing the panel and the microphone opening, and never starts by itself on a page load. Where the browser has no voice for your language there is no speaker. A workspace can switch it off in Settings → AI → Voice.
- 20daf20: You can speak to the assistant. With Settings → AI → Voice → "Speak to the assistant" switched on (off on a new workspace), the panel's field has a microphone: press, speak, press again or Escape, and the words are written into the field for you to check and send. Nothing is sent by voice alone. A recording stops by itself at two minutes.
  
  With OpenAI, or a compatible server that has a transcription route, the provider writes the words down: the recording goes through your server to it and is kept nowhere, and the audit log says who dictated and for how long, never what. With a provider that does not transcribe, the browser's own speech service does it where the browser has one, and the server never hears it. Where neither works there is no microphone. The first press says where your voice goes.
  
  A workspace sets how many minutes a person may dictate in a day (30 by default), counted from what the server received.
  
  The desktop app allows the microphone, for audio only and only while the switch is on; every other browser permission stays denied.
- Updated dependencies [bd16293]
- Updated dependencies [de3da76]
- Updated dependencies [20daf20]
  - @adminium/meta@0.3.24
  - @adminium/i18n@0.3.24
  - @adminium/llm@0.3.24
  - @adminium/engine@0.3.24
  - @adminium/adapter-mysql@0.3.24
  - @adminium/adapter-postgres@0.3.24
  - @adminium/adapter-sqlite@0.3.24
  - @adminium/schema-import@0.3.24
  - @adminium/add-on-contracts@0.3.24
  - @adminium/manifest@0.3.24

## 0.3.23

### Patch Changes

- 4c34d59: The add-ons that ship with Adminium are now 1.0.12. Offers & gift cards gives Automations a step, "Issue a voucher": a rule can issue a voucher to the customer of the record it is about, and Offers mails it with its code. Offers and Inventory tell the assistant what their tables are, and offer questions on their own pages.
- 9c6280a: A variable that nothing fills, and that has no backup, now stops an email where a person is there to put it right. A campaign that reads one cannot be sent: the send form names it, and so does the assistant's card. A rule's Test fails at the email step and names it. A rule that runs on its own still sends the email with the variable as written and says which one under the step, as before.
  
  A campaign made from a starter that reads its own variables (an order number, a tracking link) is refused until those have a backup or are taken out: such a campaign used to reach every recipient with `{{order_number}}` in it.
- Updated dependencies [9c6280a]
  - @adminium/i18n@0.3.23
  - @adminium/engine@0.3.23
  - @adminium/llm@0.3.23
  - @adminium/adapter-mysql@0.3.23
  - @adminium/adapter-postgres@0.3.23
  - @adminium/adapter-sqlite@0.3.23
  - @adminium/schema-import@0.3.23
  - @adminium/add-on-contracts@0.3.23
  - @adminium/manifest@0.3.23
  - @adminium/meta@0.3.23

## 0.3.22

### Patch Changes

- 1ae61f2: The assistant is on every page of the dashboard, as a panel docked at the end edge. It opens from a bubble in the corner, from the Ask button in a page's header, or with Ctrl/⌘ + . and stays open from page to page and after a reload. A person has one conversation; every question is asked on the page they are on and the thread says which.
  
  On a page that shows a table's rows (a grid, a record, a board, a calendar, a dashboard) it answers questions about the data in words, with the figures. It knows what the page is showing: the search, the sort, the filters, the ticked rows, the open record, so "these" means what is on screen. Under an answer stand the tables it read, a line when only a part of a table was read, and a line when nothing was read. It reads as the signed-in person: a table, a column or a page their role cannot open is not read for them, and personal columns never reach the model. It only reads; it changes no row and no page.
  
  On any other screen it answers about the workspace and says where things are done, with a link, naming only places that person can open. When what was asked for needs an add-on that is not installed, it shows the add-on's card from the catalogue, with the way to it for someone who may install and "ask an administrator" for anyone else.
  
  On the pages that draft documents (email templates, reports, automation rules) the draft is in the panel with the page's own preview and the same locks and confirmation as before. A draft is usable on the page, and for an editor the document, it was made for; anywhere else it is a small card with the way back. The window that opened over those pages is gone.
  
  Settings → AI gains "Test" for the assistant (it checks that the model can follow the assistant's replies, which a connection test does not) and a daily allowance of tokens per person, with today's use. A person over it is told when it starts again. One question at a time per person.
  
  A list can be ordered by a count or a sum over related rows (`order=<alias>` of an `agg=` or `compute=` figure), with rows that have no value last on every engine, up to 20,000 rows under the filters on SQLite and 200,000 on PostgreSQL and MySQL.
  
  Fixes on the way: a conversation's history was sent to the model again with every turn, growing quadratically; a model that answers with its own tool calls gets a second chance instead of a provider error; an automation rule drafted by the assistant is checked against what its author may read.
- e27992a: The assistant can now do things, when the workspace lets it and a person says yes. Settings → AI has four switches: Create, Change, Send, Delete. All four are off on a new install; a workspace that was already in use keeps Create on, so its assistant goes on saving drafts as it did. A new field sets how many changes one confirmation may make (1 to 50).
  
  With a switch on, and only for something the signed-in person could do by hand, the assistant proposes: add, change or delete rows of the page they are on (from a screen with no page of its own, of a table they name), save a draft as a new document, save it over the open one, delete a document, send a campaign to roles. Nothing is written by a proposal. The server first tries it as that person, through the same routes the screens use, and the panel shows a card with exactly what would happen as they read the data: old and new values, what refers to a row that would be deleted, who would get a mail, and what cannot be done and why. One click confirms what is ticked; the page's own undo is offered for its minute. A proposal is confirmed once, is let go when something else is asked or after thirty minutes, and is checked again at the confirm: if a row moved or a switch was turned off meanwhile, nothing is written and the card shows what changed.
  
  The audit log marks an entry that was confirmed through the assistant ("through Milo"), on the row and in its details, and a rule set off by such a change carries the mark on what it writes.
  
  The "Enable actions" switch in the panel is gone: what the assistant may do is the workspace's setting, not a button per visit. Saving a draft and adding a language of one now need Create.
  
  A campaign that is switched off cannot be sent by the assistant, and a send is always a proposal of its own. Personal columns still never reach the model; a change to one is shown to the person as the value they gave.
- d339d27: Automations reach one row further, and say what to write when a value is missing. A rule can name a column of the row its record links to (`customer_id.email`): as an email's recipient, and as a placeholder. A placeholder can carry a backup (`{{first_name|there}}`), written when the value is not there; an email block can be tied to a value (shown only when it is there, with other words in its place for a text or a heading). The email editor draws each placeholder as a chip that asks for its backup, has a Visibility section on every block, and previews the email as a reader with no values is sent it.
  
  An installed add-on can give Automations a step. The add-on's manifest says what the step is called, what a person fills in, and the one row of its own table the step makes (`addOn.steps`); the builder offers it under "From add-ons", and a rule runs it through the same write as "create a record", so the add-on's own rules, mails and events follow. A rule keeps a step whose add-on was removed and says which add-on it lost. A personal column of the record may be read only for an input the add-on itself keeps personal, and is never written to a run's log. A rule that holds such a step is checked again when it is switched on.
  
  An add-on can also say what its tables are, in one line each, and offer questions for its own pages (`addOn.assistant`). The assistant reads the lines when it describes a table and shows the questions on the add-on's pages. An add-on cannot give the assistant a tool, switch anything on, or widen what a person reads.
  
  On Automations the assistant drafts a whole rule: it looks up the live templates, the address columns, the roles and the steps add-ons give before it drafts, and says what it left out. The draft's card is drawn by the builder itself. With a rule open, a change is put into that rule's unsaved draft ("Apply to this rule"), marked, and undone with one click; nothing is saved until the person saves.
  
  Manifests that use the new words need Adminium 0.3.22 or later.
- Updated dependencies [1ae61f2]
- Updated dependencies [e27992a]
- Updated dependencies [d339d27]
  - @adminium/meta@0.3.22
  - @adminium/llm@0.3.22
  - @adminium/i18n@0.3.22
  - @adminium/manifest@0.3.22
  - @adminium/add-on-contracts@0.3.22
  - @adminium/engine@0.3.22
  - @adminium/adapter-mysql@0.3.22
  - @adminium/adapter-postgres@0.3.22
  - @adminium/adapter-sqlite@0.3.22
  - @adminium/schema-import@0.3.22

## 0.3.21

### Patch Changes

- ffedb61: Sample data ticked at an app's install now also loads the sample data of the add-ons that install put in, after the app's own. Before, an add-on's sample was a second step under Add-ons that nothing on the install screen mentioned, and the app's rows that point at it (a clinic's kits, for one) stayed out until then. An add-on that was already installed is left as it is, and the install screen says so. `POST /apps/:key/sample-data` takes an optional `addOns` list for this; it refuses an add-on the app does not name.
- 44bf77e: A model connection whose address is a name is now called at the address that was checked when the name was resolved, so a name that answers differently a moment later gains nothing. The live Designer writes its kept-disk mark in `apps/` as well as `.adminium/`: a host that keeps one folder and not the other is found at the next start, and the switch goes off and says why. A copy of a published app records the commit it was taken from, and the same version arriving later from another commit is refused.
- 8a2f44e: An app's files can be opened and saved by hand through Adminium Designer's own addresses, with no model in between. The server keeps the list of what may be changed this way (each side's sources, the staff `nav.json`, the dashboard pages, `design.md`, `look.json` and `manifest/app.json`) and opens or saves a file only when it is on it. A save is all or nothing, names the fingerprint each file was opened at and is refused when a file changed since, runs the same check, build and apply as the end of a turn, and is kept as a version named for the files ("Your edit to App.tsx"). A saved `look.json` is applied as a change of style is; `app.json` may change in its name, description, nav groups and widgets only. A save is refused while the Designer's last turn left unfinished files, so a version called "your edit" holds your edit. The Designer's next turn is told which files were changed by hand and reads each again before it writes it. One thing now writes a project's folder at a time: a turn, a hand save, a change of style, going back to a version and a copy of a published app each take the same lock. Before this a turn could start while a style change or a restore was still writing. The Designer is told which page of a side it looked at, and that look is recorded as an event of the session.
- 530f1ad: A side's pages have addresses. `@adminiumjs/adminium/side` gains `usePath`, `Link`, `go`, `pathParams`, `pagePath` and `pageHref`: one address per page (`/`, `/menu`, `/menu/spicy-wings`), with no router package, so a page of an app's own screens can be refreshed, opened in a new tab and gone back to. A staff side keeps the dashboard's sidebar in step with the page it shows, so a second entry in `nav.json` opens its own screen. Inside the dashboard or a preview a side changes its address in place, and the browser's Back leaves the app; opened in its own tab it steps through the pages. The starter screens of `adminium app new` are two pages each, and Adminium Designer is taught to build this way and names a side whose pages share one address. `adminium design` and `adminium dev` now build an app's screens again when the folder was last built for a server, so the preview is told of a screen's errors from the first start; `adminium start` builds them again when they were last built for development. An app built before this keeps working as it was.
- 377bee9: An app's install check now says why an add-on it names cannot be had: the add-on catalogue is switched off, it could not be read, or it was read and does not list the add-on. Before, all three read "the add-on catalogue is off or has nothing for it … or switch the catalogue on", which sent an owner whose catalogue was on to a switch that changed nothing. An add-on no catalogue names is said by its key in quotes.
- Updated dependencies [ffedb61]
- Updated dependencies [05654cb]
- Updated dependencies [44bf77e]
- Updated dependencies [efec265]
  - @adminium/i18n@0.3.21
  - @adminium/llm@0.3.21
  - @adminium/engine@0.3.21
  - @adminium/adapter-mysql@0.3.21
  - @adminium/adapter-postgres@0.3.21
  - @adminium/adapter-sqlite@0.3.21
  - @adminium/schema-import@0.3.21
  - @adminium/add-on-contracts@0.3.21
  - @adminium/manifest@0.3.21
  - @adminium/meta@0.3.21

## 0.3.20

### Patch Changes

- 31f78fe: Two things a shop selling gift cards from an app ran into:
  
  - An add-on installed as part of an app's install or update, with the app's public access allowed, now opens its own key too. Before, only installing the add-on by itself did, so the link in a gift card's email could not be opened in a shop that ticked Offers & gift cards while installing its app.
  - An account that opens only its app's screens may draw a document of an add-on its app uses (`POST /add-ons/:key/documents/render`) and open the page by its one-time ticket: a cashier prints the gift card they have just sold.
- f9c422e: A document's list may be made of up to six sources (four before), and a source that reads an add-on's rows can print an amount as taken off (`takenOff`): what the add-on keeps as 4.85 reads −4.85, so a folio or a receipt can name each reduction among its charges.
- 00f66bd: A dry run of a payment whose amount Adminium decides (a gift card paying part of an order that is already there) answered `payment.due` as what was due before the payment. It now answers what would be left after it, as the save does: a desk's "Check" reads "$19.00 from this card · $10.23 still to pay".
- 1c14b5a: A document that lists what an add-on took off an order (a collection over the add-on's applied rows, found by a table-and-row pair) prints one row for each offer, code or voucher, with its amounts added and its name in the document's language — as an email's rows block does.
- e663535: Three things an app's update to a larger version ran into:
  
  - An update may add up to 400 columns in one go (50 before). An app that gained 51 planned as installable and then stopped half-way at the tables step.
  - An update takes a column whose name the database reserves (`left`), as the app's first install does: every statement quotes its names. Before, the plan said installable and the update stopped with `RESERVED_IDENTIFIER`. Studio still tells a person who picks such a name.
  - A row that posts for itself (a posting with no `via`) is left out by its `unlessSet` or `only`, as a line under a parent is. Before, a refund line marked "not put back" still put one back on the shelf.
- 69c3773: An email that lists what an add-on took off an order (a rows block over the add-on's applied rows) prints one row for each offer, code or voucher, with its amounts added and its name in the reader's language. Before, a code spread over several lines printed a row a line, each named by the stored value in every language.
- 573c16b: Three things an app's desk needed of an add-on:
  
  - A role may write a column its read limit hides when its create limit names it (`creatable`), as it already could when its update limit did (`writable`): a gift card's code is typed once at a counter and read back by nobody of that role. Before, the create was refused `COLUMN_FORBIDDEN`. The reply and the dry run still show none of what is hidden.
  - An account that opens only its app's screens may look a scanned or typed code up in an add-on its app uses (`POST /add-ons/:key/look-up`). Before, it was answered `APP_SCREENS_ONLY`.
  - A stay priced by the night is handed to the add-on as one of the thing with its nights listed, not as a quantity of nights beside them: a voucher for one night now takes one night of a two-night stay, not a quarter of it.
- Updated dependencies [f9c422e]
- Updated dependencies [e663535]
  - @adminium/manifest@0.3.20
  - @adminium/engine@0.3.20
  - @adminium/adapter-mysql@0.3.20
  - @adminium/adapter-postgres@0.3.20
  - @adminium/adapter-sqlite@0.3.20
  - @adminium/llm@0.3.20
  - @adminium/schema-import@0.3.20
  - @adminium/add-on-contracts@0.3.20
  - @adminium/i18n@0.3.20
  - @adminium/meta@0.3.20

## 0.3.19

### Patch Changes

- After this upgrade, a line is refused where 0.3.18 saved it and never posted it: a table whose rule hands its lines to an add-on through a column that was made a plain number (an app built by Adminium Designer on 0.3.18, with the rule added after the table). Apply the app again (`adminium apply`, or the update in Apps) so the column gets its link, or link the column in Studio; where rows already point at a row that is gone, the check names them (`LINK_ORPHANS`) and they are cleared first.
- 5cfc90d: An app update gives a column its foreign key when the app now declares it `fk` and the table kept it as a plain number (a column first written `"type": "int"` and later made a link, as Adminium Designer does when it adds an add-on's rule to it). Before, the update changed nothing in the database, so nothing that follows the link found the row's parent: a rule that posts a ticket's lines to an add-on never fired, and said nothing. The check lists the change and refuses it, by name, while rows point at a row that does not exist (`LINK_ORPHANS`). A line whose rule still has no link behind it is now refused when it is saved, instead of being saved and never posted.
  
  On SQLite, adding the link rebuilds the table, and the rebuild ended by checking every foreign key in the whole database: a row in some other table that already pointed at nothing stopped the update halfway. The rebuild now refuses only what it would break itself; what was already there is left as it was.
- b98ea0a: Four things an app that builds on an add-on needed.
  
  - A link into an add-on's table may take its default from the app's settings row, when the settings column links into the same table (`rules.default` beside `rules.addOnLink`). The default is left empty, and no save is refused, while the add-on is not connected.
  - A role's limit may say which rows its update reaches, by what a column holds now (`writableFrom`): a clinician moves a visit along until it is seen, and cannot take a seen visit back. Judged on the stored row, through every way of changing a record.
  - Someone who opens only their app's screens can ask the stock words of an add-on connected to that app ("3 left", the batch about to expire).
  - An app's sample may hold the rows that link its records to an add-on's ("this visit type offers the flu kit"), and they are removed with the app's sample. What an add-on's ledger counts is still the add-on's to write.
  
  A manifest that uses the first two sets `minAdminiumVersion` to 0.3.19 or later.
- 8af701b: Adminium Designer adds an add-on's parts to tables the app already has. For a shape whose parts carry a rule (an order that takes discounts and codes, a payment a gift card makes, a line that sells a card or a voucher), `build_on_shape` takes the app's own table for each part, adds the columns the shape needs and its rule under the app's names, at the app's own moments, with the requirement and the first Adminium the add-on runs on; nothing is written when the app's own check refuses the result. The app check holds a price rule to the add-on it asks, and no longer asks a rule to map an amount the ledger decides itself. A request for discounts, coupons, vouchers, gift cards, store credit or loyalty brings the add-ons skill and the Offers guide into the Designer's prompt, and the architecture diagram says which table an add-on prices.
- be78bbb: Discounts, codes and staff discounts are worked out by Adminium inside the save. A table's price rule has an add-on that keeps offers lower an order's price whenever a line, a code, a reduction by hand or the customer changes; every save and quote says which reductions applied, and a guest's own read of the order says the same afterwards. A code typed on an order is found in the add-on's tables and refused on its own field; what an order used is recorded once, where it posts. What a return gives back is decided from the order priced again without it. An owner can switch a rule, store one for a table of their own and have the columns it needs made with it, try an offer on a saved order before it is on, and have a discount code made that reads like no other. The last four characters of a code are kept beside it.
- 359b03f: Somebody who holds two limited roles on one table, one of which says which rows it reaches (`writableFrom`), is now held to each role on the rows it reaches: a column one role may write is no longer writable on a row only the other role reaches. Before, the two limits were added together and the row limit was dropped.
  
  When a discount code is checked before it is saved, the stored codes that read like it are named only to somebody who may read the codes; somebody who may only make codes is still told whether the word is taken.
  
  A column may keep the last four characters of a code a person types (`codeLast4.of` naming the column a `lookup` reads), as it already could for a code Adminium makes: a payment row can show which gift card paid without showing its code.
  
  An app update no longer adds a foreign key to a table the app took over from somebody else (an adopted table): such a table is left as its owner keeps it.
- 66727ff: An add-on's ledger can bring a row in under a code it already has: a code rule that says `givenByLedger: true` lets the add-on's own answer give the code on a row it adds (an older gift card, moved in under the code its holder has always had). The code is kept when it is the rule's prefix and 4 to 16 capital letters and digits and no other row has it; with none given Adminium makes one as before; a change never writes a code, and no person's save gains anything. A row such an answer adds may also start in a state that only a planned move reaches from the first state. On a server with few tables a price rule's "make them for me" was refused because a link Adminium had only guessed from a column's name counted as a real one; it no longer does. A price rule that cannot be stored is now refused before any column or table is made for it, in the review and in the save; it used to add them first.
- e59005d: A shape's part can say what its rows are to a price rule on the same table: `inAdjust` names the column that marks a row which takes no reduction (a gift-card load) or is something sold that pays later (a voucher). When Adminium Designer adds such a shape to an app's lines, or adds the price rule to lines that already carry one, it writes `excludes` or `paidBy` on the rule's line, so a discount for the whole order no longer comes off a card load.
- Updated dependencies [5cfc90d]
- Updated dependencies [b98ea0a]
- Updated dependencies [8af701b]
- Updated dependencies [be78bbb]
- Updated dependencies [359b03f]
- Updated dependencies [66727ff]
- Updated dependencies [e59005d]
  - @adminium/engine@0.3.19
  - @adminium/manifest@0.3.19
  - @adminium/i18n@0.3.19
  - @adminium/meta@0.3.19
  - @adminium/adapter-mysql@0.3.19
  - @adminium/adapter-postgres@0.3.19
  - @adminium/adapter-sqlite@0.3.19
  - @adminium/llm@0.3.19
  - @adminium/schema-import@0.3.19
  - @adminium/add-on-contracts@0.3.19

## 0.3.18

### Patch Changes

- 9d27d9a: An automation rule compares a yes/no column the same on every database. On SQLite and MySQL, where a yes/no is kept as 1 or 0, a condition such as `is "true"` never matched and `is not "true"` matched every row; both now read the answer. **A rule that was written that way and never fired starts to fire after this update, and one that fired for every row stops**: look over rules that test a yes/no column. `greater than`, `less than` and `contains` on a yes/no are no longer true for any row, and a rule that compares a yes/no with anything but true, false, 1, 0, yes or no is refused when it is saved.
- a4f5e36: Fixed: an app removed with its tables kept and installed again lost track of its sample data, so the sample could no longer be removed with one button. Fixed: an app made with `adminium app new` on a release candidate asked for that candidate as its minimum Adminium; it asks for the release. Installing an add-on whose code decides while a record is saved, from a package nobody vouches for, now says before and after the install that this code will not run. Adminium Designer asks before it builds on an add-on that is in the server's store and not installed, naming how many tables it adds, and the app check warns when a rule takes stock and never gives it back. An add-on's own pages are told the currency of their database (`useAccess().currency`), and the bar at the foot of such a page reaches the page's edges.
- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- 7666dbf: A column may be required for some values of another (`requiredWhen`) and also be filled by a copy that only fills what a write leaves out (`copy` with `mode: "default"`, without `follow`). The copy runs first; the column is asked for only when there was nothing to copy either, so an order sent by email needs an address: its supplier's, or one typed on the order. An add-on's settings table (`addOn.settingsTable`) now counts as a one-row table a rule may read a setting from, even when it links to other tables.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [a4f5e36]
- Updated dependencies [ba7049f]
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [7666dbf]
- Updated dependencies [ebf296b]
  - @adminium/add-on-contracts@0.3.18
  - @adminium/manifest@0.3.18
  - @adminium/meta@0.3.18
  - @adminium/engine@0.3.18
  - @adminium/i18n@0.3.18
  - @adminium/llm@0.3.18
  - @adminium/adapter-mysql@0.3.18
  - @adminium/adapter-postgres@0.3.18
  - @adminium/adapter-sqlite@0.3.18
  - @adminium/schema-import@0.3.18

## 0.3.18-rc.0

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- 7666dbf: A column may be required for some values of another (`requiredWhen`) and also be filled by a copy that only fills what a write leaves out (`copy` with `mode: "default"`, without `follow`). The copy runs first; the column is asked for only when there was nothing to copy either, so an order sent by email needs an address: its supplier's, or one typed on the order. An add-on's settings table (`addOn.settingsTable`) now counts as a one-row table a rule may read a setting from, even when it links to other tables.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [ba7049f]
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [7666dbf]
- Updated dependencies [ebf296b]
  - @adminium/manifest@0.3.18-rc.0
  - @adminium/add-on-contracts@0.3.18-rc.0
  - @adminium/meta@0.3.18-rc.0
  - @adminium/engine@0.3.18-rc.0
  - @adminium/i18n@0.3.18-rc.0
  - @adminium/llm@0.3.18-rc.0
  - @adminium/adapter-mysql@0.3.18-rc.0
  - @adminium/adapter-postgres@0.3.18-rc.0
  - @adminium/adapter-sqlite@0.3.18-rc.0
  - @adminium/schema-import@0.3.18-rc.0

## 0.3.17

### Patch Changes

- c114dc8: Adminium Designer designs. On the staff and customer sides of an app it now lays out the page for the business, writes a stylesheet of its own (`src/design.css`), draws a logo and writes a short brief (`design.md`) that later turns follow. A design starts from a style: ten are built in (Clean service, Warm table, Bold poster, Soft care, Editorial, Craft market, Night, Bright start, Sharp tech, Classic hotel), chosen by the server from your words, the kind of business or a picture you attach, whose colours are read and set before the model writes anything. Pick one in **Style** on the home page, change it under the chat ("Change the style", was "Change the look"), or add your own: a folder with a `SKILL.md` in `design-skills/`, or a `.zip` by **Add your own…**, on the home page and in the list under the chat. Each built-in style shows a small picture of itself. What a design needs from outside your project (Tailwind CSS, an icon set, fonts from Google's catalogue as packages served by your own server, a site to show pictures from) is asked for on ONE card with a checkbox each, "Select all", "Deselect all" and "Send"; the server finds each version, and never guesses one. The screen build runs Tailwind 4 when the project has it. The Designer finds free pictures (Openverse, or Pexels with your key), you tick the ones to use, and they are copied into the app with their credits. With an Unsplash key, a page's pictures come from Unsplash and are shown from its own site, as its rules ask: the card says so, and your tick allows that site. A font of your own can be attached to a message as a `.woff2` file and used for headings or body text; the app serves it itself. A question with no choices no longer has an "Answer in my own words" button: the answer box is simply there. A new app's key is made from the name the Designer gives it, never from the first words of your request. The check now names a class nothing styles, an emoji used as an icon, a logo that is missing, a colour written where the theme's belongs (a Tailwind palette class too), and text set on a background it does not read on. A side's build takes files from its own app folder and installed packages only. An app made before this release keeps its look exactly as it was until you pick a style. The Designer now looks at the page it built: once a turn's checks are clear, the previewed screen measures what is broken on it (controls that overlap, a picture that did not load, a part wider than the window, a list read without end) and, for a model that reads pictures, draws a picture of itself; the model is told and shown, and fixes what it sees. A page that comes up blank after that is said again, with the browser's own error. What the screen reports is a kind and a count, never its own words. The camera button in the preview's bar switches this off. More that a design is now held to: a component a screen draws, or a helper it calls, and never imports (the page would be blank), a picture shown from an address nothing is at, a table customers may read that no screen reads, a public client made at every render (the page would ask for its rows without end), and a public page with no picture at all. `find_pictures` adds a table's missing picture column itself, looks again with fewer words when a phrase finds nothing, and keeps the small copy the card showed when a picture's own file is too large. Fixed: a sample row's picture was never shown on a customer page (its file was not attached to its row); the first visitor to a page of new pictures was refused some of them ("Busy") and saw empty frames, since a browser asks for a picture once: they now wait their turn. The starter's first screen (`.hero`) no longer sets its own width, so it can be a band across the window. Sample rows added before this release show their pictures on a customer page once the sample data is removed and added again. The build page now follows a new app's key the moment the Designer names it, so the preview shows during the first build instead of only once the turn ends. A key sent to a picture source no longer follows a redirect to another host.
- 5209454: Adminium Designer: the preview's Dashboard side is your own dashboard, as the owner, with Studio, people and settings in reach; it was opened as the preview person, who has only the app's roles. "Add a model": a listed model that cannot be asked (an Ollama cloud model with no usage left) no longer fails the whole test; the list stays, the reason is said, and another model can be chosen. Pictures from another site: the Designer is told that a page shows pictures only from this server and from sites that were allowed, its check names a picture that will not show, and it can ask you to allow a site (a card); a yes adds the host to `ADMINIUM_CSP_IMG_HOSTS` in the project's `.env` and counts at once, with no restart. The live connection: a page that fell back to an event stream while the server was away (a restart) now goes back to its socket and closes the stream; before, every open tab kept its streams for good, and two such tabs used all of the browser's connections to the server, so the next page loaded forever. Pictures a table keeps: the Designer is told to show them to visitors with `pictureUrl`, and its check names a customer screen that puts the column's own value in an `<img>` (a broken image for every visitor) and a `pictures` entry whose `select` leaves out the row's id. The build page no longer scrolls to empty space under itself while a step runs. A message of yours with a long unbroken word (a pasted address) is broken inside its bubble and no longer makes the chat scroll sideways. Boards: a card opens its own record. A board whose columns did not include the row's key numbered its cards by position, so a click (or a move) reached record 0, "Record not found"; every list of rows now carries the row's key, and the answer names it.
- Updated dependencies [c114dc8]
- Updated dependencies [5209454]
  - @adminium/i18n@0.3.17
  - @adminium/engine@0.3.17
  - @adminium/llm@0.3.17
  - @adminium/adapter-mysql@0.3.17
  - @adminium/adapter-postgres@0.3.17
  - @adminium/adapter-sqlite@0.3.17
  - @adminium/schema-import@0.3.17
  - @adminium/add-on-contracts@0.3.17
  - @adminium/manifest@0.3.17
  - @adminium/meta@0.3.17

## 0.3.16

### Patch Changes

- 3392573: Attach a picture or a CSV file to a Designer message: by the clip, a paste or a drop, up to four a message.
  
  - A picture (PNG, JPEG, WebP, GIF; 5 MB) is sent to the model when the model reads pictures. Whether it does is asked of the model, once; when it does not, the box says so before the message is sent.
  - A CSV (10 MB, 20,000 rows) is shown to the model as its columns and first rows. Once the app is applied, a card asks before its rows are loaded into one of the app's tables; the load is the dashboard's own import, so the table's checks hold and Imports keeps the report.
  - What a file is, is read from its bytes; anything else is refused. Files are kept in the session's folder and served back only to the Designer's own page, with headers under which nothing in them can run.
  - The Designer now tells a model when its staff role reads a table and not its personal columns (an email, a phone number): a board on such a table was refused for that role in the preview.
- 6db5fa2: Adminium Designer's chat: the reply is drawn as Markdown (headings, lists, bold, code, tables; no HTML, no image and no link from a model is ever run, fetched or made clickable). The column no longer moves up and down while the Designer writes, and it keeps following its end. A card that waits for an answer is scrolled into view and takes the focus. A file or reference the Designer looked for and did not find is drawn plainly ("Looked for … — not there"), not as a red failure; a real failure says "Could not write …" with its reason on the line.
- bc0284d: Adminium Designer: a first build worth keeping. An app's own screens now start with a look: made parts (a header with the business's name, cards, a form, buttons, an empty state; a list and a board for staff) in `src/app.css`, drawn from `src/theme.css`, in one of four directions (clean, warm, bold, calm), light and dark. The first time a side is added the Designer asks how it should look (four directions, "Surprise me", or your own words) unless the request already said; the choice is kept in the app's `look.json`. "Change the look" under the last turn switches direction with no model call and saves a version. The Designer gives the app a short name of its own, the session's title follows it, and a screen's header follows a rename at the next build (`APP_NAME` from `@adminiumjs/adminium/side`). It writes a few sample rows for what customers read, and sample rows written after the first apply are now added when the app first names them. A project made by `adminium design` starts with React and the public client, so a first build shows no package card; elsewhere the screens' packages are asked for on one card. A file refused as invalid JSON shows the lines around the fault and what is still open there, and says so when the same text is sent again. The preview no longer says a side "did not build" after a later build fixed it. A failed turn shows the model provider's own reason when it gave one. `adminium app new` writes the same starter.
  
  The check of an app's public access says where a guest quantity's `validation` goes (on the column) and what to do when `expect` names a figure Adminium does not work out.
- 4a01150: Adminium Designer: "New session" on the build page and on each row of "Your apps". It starts an empty conversation on the same app, from the app's files as they are, so a long chat is no longer sent again at every step. The earlier sessions of the app are listed beside the button and stay readable. The spending notice for a session has the button too.
- d5f0dac: Adminium Designer: tokens end no turn. Past `designer.turnTokens` or `designer.sessionTokens` a red notice appears above the message box and a sound plays once; the work goes on, and Stop is the person's to press (the step limit still ends a turn). Stop now ends a copied app's own build half-way, and a turn stopped during its last build says "stopped", not a failed build. "Make it yours" names the copy's package after its new key and starts it with an empty `RELEASES.json`. Where a model cannot be added (a live server), the model picker no longer offers "Add a model".
- 0a1b8e6: A customer's own row ("track my order"), and what a refused call says.
  
  - **Security:** an app that lets anyone add a row to a table and anyone read that table was refused when both were in one `publicAccess` entry, and not when they were written as two entries (`POST` in one, `GET` in the next). Both are refused now, by `adminium app check`, by the Designer and at install, with the claim to use instead. No released app is written that way. **An app of your own written that way installed on 0.3.15, and is refused now when it is next updated or applied:** give the reading entry a `claim`, or drop one of the two entries.
  - While an app's folder is worked on (`adminium dev`, the local Designer), a change to what a `publicAccess` entry shows or how it is reached now takes effect when the app is applied. It used to be left as it was, in silence, so a page stayed refused however often `access.json` was rewritten. A server (`adminium start`) and an update of a published app keep what was allowed, as before, and say which entry was left as it was and why.
  - A refused `where`, `order` or `q` on a public list (`400` `PUBLIC_QUERY_REFUSED`) names the parameter in `params.parameter` and says what a page does instead.
  - Adminium Designer reads its screens' calls before a person meets them (a public list sorted or filtered from the page, a table named by its short name, a claim never made or never read through, a staff filter written as `{ column: value }`), is told the tested recipe for a person's own row when the request is about one, and the preview shows a call Adminium refused with "Ask the Designer to fix it".
  - New guide: "Let a customer find their own row" (`guides/apps/manifest-by-task`).
- 426eb40: Adminium Designer: who you are, and whose eyes the preview is. The preview's bar says whom it shows ("Seen as: Baker — a preview"; "a visitor, not signed in" for the customer side). "Open in a new tab" opens the staff side inside the dashboard, as staff meet it, and that dashboard says across its top that it is a preview and links to "Open the dashboard as yourself"; a customer page opens as it is, with nobody signed in. The dashboard opened as the owner `adminium design` made, who has no password, offers "Set your password" on the page: an address and a password, the same as `adminium owner set` (`POST /api/v1/designer/owner-password`: only on a `design` server, only for that owner, only once; it never changes a password that exists).
- 085fe69: The Designer reads a screen for a React hook called after the component may already have returned (an `if (loading) return …` above a `useEffect`). Such a screen builds and then stops as it opens; the model is now told the file, both lines and what to move, by `check_app` and before the turn ends, so a person does not meet the error first.
  
  Two more of the same kind: a screen that reads its table names from the public client's own config (which has none) is told so; and the preview now shows an error a screen went on from (a list left empty because its load threw), with "Ask the Designer to fix it", where it used to show only an error that left the page blank.
  
  The Designer's own hints about a customer screen's table names now say where they are (`useCustomer()`'s `loaded.value.tables`): "use config.tables" alone was read as the public client's config, and screens stopped on it.
- 6e3832c: The Designer sends less at each step. What a turn no longer needs is cut to a line before each call to the model: a file read before it was changed, the earlier writes of a file written again, a check a later check replaced, reference pages read many steps ago. On the turns measured this takes 20 to 46 % off the conversation sent in a long turn. With Anthropic, the unchanged part of each request is read from its prompt cache, and what the cache read is counted in the tokens shown. A sample check that models misread is reworded to say what to write.
- 8bb8392: One Install button for add-ons and apps, and the Designer can get an add-on itself.
  
  **A new install now asks adminium.dev for the two lists (add-ons and apps).** One request when the server starts and once a day, which tells adminium.dev the server's IP address, the time and its Adminium version. No add-on or app is named until a person presses Install. To switch it off: the switch on each page, or `ADMINIUM_NETWORK_FEATURES=off` (set before the first start, the request is never made). **A server upgraded from an earlier version is unchanged**: a list that was off stays off, and its page shows one button, "Show what is available".
  
  - Add-ons page: Install downloads the add-on and then shows what it adds, with Cancel and Install.
  - Apps page: Install downloads the app and opens one dialog (the database, what it adds, the add-ons it brings); "More choices" opens the full wizard. An add-on the app requires is downloaded by the dialog's own Install, and the dialog says so before it is pressed.
  - The Designer: when a request needs an add-on that is not on the server, a card asks, by the add-on's name and version, and a yes downloads and installs that version. Where the list is off, a first card says what switching it on sends and downloads nothing; the add-on's own card follows.
  - An add-ons page whose list is off no longer shows rows cached from an earlier refresh.
- 80bcf8a: Sample data on a table two apps share: when another installed app's sample already put the same row there (the same label, the same values, still as that sample wrote it), an app's sample now takes that row as its own instead of writing it again. A copy of an app beside its original, or two apps on one menu, show each sample dish once, and the second app's sample orders are of the dishes already there. Removing one app's sample leaves such a row for the other; the last app that lists it removes it. A row that differs, or that was changed since, is left alone and the app writes its own.
- Updated dependencies [3392573]
- Updated dependencies [6db5fa2]
- Updated dependencies [bc0284d]
- Updated dependencies [4a01150]
- Updated dependencies [d5f0dac]
- Updated dependencies [0a1b8e6]
- Updated dependencies [426eb40]
- Updated dependencies [085fe69]
- Updated dependencies [6e3832c]
- Updated dependencies [8bb8392]
  - @adminium/llm@0.3.16
  - @adminium/i18n@0.3.16
  - @adminium/manifest@0.3.16
  - @adminium/meta@0.3.16
  - @adminium/engine@0.3.16
  - @adminium/adapter-mysql@0.3.16
  - @adminium/adapter-postgres@0.3.16
  - @adminium/adapter-sqlite@0.3.16
  - @adminium/schema-import@0.3.16
  - @adminium/add-on-contracts@0.3.16

## 0.3.15

### Patch Changes

- bb75c32: Adminium Designer: "Start with an app" on its home page. A published app is installed as it is (Studio's own install, opened on that app) or made your own: its source copied into the project under a key and a name you give, renamed wherever the old key was written, and built with the app's own build once you approved the command's exact words (`adminium app approve-build`). And the Designer on a server people reach: off until the operator sets `ADMINIUM_DESIGNER=live` and a Super Admin switches it on in Settings → AI with their password; it has no preview there. The folder check now judges an app's public access as an install does. In a copied app the Designer asks before it changes a file the app's build runs, and it never writes a `build.json`. Switching the live Designer off stops the turn that is running, a wrong password at the switch and every answered card are in the audit log, and on a live server the Designer uses the models the server has. A model provider's redirect is never followed. A copied app's build cannot read a file outside the app's own folder, and is not run while a source file plainly names one; an unchanged copy is not built again, and a copy is taken only from the repositories of publishers Adminium vouches for.
- Updated dependencies [bb75c32]
  - @adminium/manifest@0.3.15
  - @adminium/meta@0.3.15
  - @adminium/i18n@0.3.15
  - @adminium/llm@0.3.15
  - @adminium/engine@0.3.15
  - @adminium/adapter-mysql@0.3.15
  - @adminium/adapter-postgres@0.3.15
  - @adminium/adapter-sqlite@0.3.15
  - @adminium/schema-import@0.3.15
  - @adminium/add-on-contracts@0.3.15

## 0.3.14

### Patch Changes

- 3dc3c74: New: `adminium design` opens Adminium Designer in the browser, signed in, on this machine only. Outside a project it makes one first. The server runs in the same process, answers only to `127.0.0.1`, `localhost` and `[::1]` on its port, serves the preview of what is built on `localhost` (a different site, so the preview's code cannot act for the person), names its session cookie for its port, and signs in the owner it made with a one-use link carried after `#`. The owner has no password until `adminium owner set` gives one; `start` says so. The plain `npx @adminiumjs/adminium` flow now asks what to start with: describe an app, connect a database, or sample data. New permission `system:designer:use` (Super Admin only by default).
- c55d717: Adminium Designer's Architecture tab: how the app being built fits together, read from what the engine applied — its people (roles, customers), what they use (the dashboard, the staff and customer sides), its tables with their row counts and relations, its emails, its add-ons and what comes with Adminium — as a diagram or as a list. Selecting a part names its lines and opens it in the dashboard. Seven lists follow: tables, pages, roles (what each may read and write, from their real grants), customer access, emails, add-ons and the sides' screens. Changes in the project folder that are not applied yet are named and marked.
- eeefc52: Adminium Designer's build page: the chat with the Designer, drawn from the session's events as they stream (and read again after a gap or a reconnect, so a reload shows the same thing). Each turn shows the person's message, the Designer's answer, its steps (files written one after another folded into one line, the time it took), the tokens used while it works, and "Saved as" a version. Questions, a data loss and a package wait for an answer on cards; a stopped turn offers Continue and Put the files back; a limit offers Keep going; a failed model says which and offers Try again. The top bar renames the app and lists its versions; going back to one asks first and adds a version on top. The chat's width can be dragged or moved with the arrow keys; on a phone, chat and preview are tabs. Step lines are now worded on the page in each language from facts the server sends with every step.
- 100163b: Adminium Designer, tuned on real models. A new app starts bare, named from what was asked. The Designer builds on an add-on's shape from the add-on's own manifest (`build_on_shape`), is sent back to check errors it left and told once about a table nobody can open, asks a model's server again after a passing failure, and asks for a screen's packages at the version this server knows. A turn may use 1,500,000 tokens and a session 15,000,000 (`designer.turnTokens`, `designer.sessionTokens`). A screen that stops with an error when it opens says so in the preview. The app's tests, and any file in `hooks/` or `actions/`, wait for the person's yes; an app's own screens are served only on the preview's address while the Designer runs; a connection test sends a saved key only to the address it was saved for; and the link `adminium design` prints is good for fifteen minutes.
- cc8c326: Adminium Designer's home page: describe an app and choose what to build for (Auto, Dashboard only, Web), start from one of twelve examples, and continue any app of the project. Enter sends; Shift+Enter makes a new line. With no model, or a model that cannot call tools, the page says so before anything is made. A project `adminium design` makes now starts with its database file in place. Installed Apps says "Made on this install" and names the folder an app runs from, and the install wizard adds: "Install it only if you trust where it came from." New in the UI kit: radio items for dropdown menus.
- 7976459: Adminium Designer's model picker and "Add a model" dialog. The picker lists every model by connection, finds one as you type, marks a model that cannot build apps, and says when a connection could not be reached. The dialog adds Anthropic, OpenAI, an OpenAI-compatible service or Ollama: test the key or address, see whether the chosen model can build, and save it to the project's `.env` (the key never comes back to the browser). A model that could not be asked — a refused key, no answer — now fails the test and the start of a session with that reason, instead of being reported as unable to build. The design link opened in a tab already showing the Designer is now taken out of the address and spent.
- b240a4f: Adminium Designer's preview: the app being built, beside the chat, as its people will see it — the dashboard with the app's own pages, the staff side and the customer side (a side the app does not have is not offered), at desktop, tablet or phone width. It is served on the preview's own host name and signed in as a user that holds only the app's roles; its session cookie is made for a frame on another site. It reloads when the app is applied again, says when a side is building, and when a side did not build shows the first error with "Ask the Designer to fix it". "Open in a new tab" opens it on its own. The dashboard's app frame can now be pointed at another address and speaks only to that address's origin.
- 9e34726: A model can now be given to the server by its environment, with nothing saved in Settings → AI: `ADMINIUM_AI_ANTHROPIC_API_KEY`, `ADMINIUM_AI_OPENAI_API_KEY`, `ADMINIUM_AI_COMPATIBLE_BASE_URL` (with `ADMINIUM_AI_COMPATIBLE_API_KEY`), `ADMINIUM_AI_OLLAMA_BASE_URL`, and `ADMINIUM_AI_MODEL` as `<provider>/<model>`. The page assistant and the AI assist use the saved provider when there is one and the environment's model when there is none. In a project folder the same names go in `.env`, and they are the one part of that file the server does not copy into its environment. Every path that calls a model now checks its address first, and calls only a local model when `ADMINIUM_NETWORK_FEATURES` is off. New: `GET /llm/connections` and `GET /llm/connections/:id/models`.
- Updated dependencies [3dc3c74]
- Updated dependencies [c55d717]
- Updated dependencies [eeefc52]
- Updated dependencies [100163b]
- Updated dependencies [cc8c326]
- Updated dependencies [7976459]
- Updated dependencies [b240a4f]
- Updated dependencies [9e34726]
  - @adminium/meta@0.3.14
  - @adminium/i18n@0.3.14
  - @adminium/llm@0.3.14
  - @adminium/manifest@0.3.14
  - @adminium/engine@0.3.14
  - @adminium/adapter-mysql@0.3.14
  - @adminium/adapter-postgres@0.3.14
  - @adminium/adapter-sqlite@0.3.14
  - @adminium/schema-import@0.3.14
  - @adminium/add-on-contracts@0.3.14

## 0.3.13

### Patch Changes

- ea62450: `adminium build` and `adminium check` now include the apps in your project. Each `apps/<key>/` is checked, its manifest is put together into `.adminium/build/apps/<key>/app.json`, and its screens are built beside it. An app with a problem is listed with the problem and fails the command (exit 2); the rest of the project still builds. A change under `apps/` makes the build stale, like a change to a hook or a page. An app that runs from the project folder is marked "From this project's folder" in Studio, and a package may not be uploaded under its key.
- dbf1453: A folder app's customer side now works under `adminium dev` with nothing to set. The public API answers the server's own pages unless `ADMINIUM_PUBLIC_API_ORIGINS` says otherwise, and it is switched on (and said in the terminal) when an app's public access is given. A server (`adminium start`) never switches it on: it says what is missing. Studio no longer offers Uninstall for an app whose folder is still in the project, and `adminium app new` points at `npm run dev`.
- 0f34a65: `adminium dev` now watches the apps in your project. Save a file anywhere under `apps/` and the apps are checked and rebuilt, the running server installs a new app or applies the changed manifest in place, and an open screen of the app reloads. Nothing restarts. A screen built by `adminium dev` asks the server once a second whether its app was rebuilt (`@adminiumjs/adminium/side` does it for you; `onAppChanged` takes your own listener), which works on the customer side too, where nobody is signed in. A packed app makes no such request.
  
  Fixed: in a project, an installed app's own column rules were written into `schema/<database>.json`, which then refused to load ("origin: must be user or llm"), and applying a project's schema file deleted every installed app's rules on that database. An app's rules now stay out of the file and are left alone when it is applied.
- 60e321d: An app that runs from its project folder now loses what you take out of its manifest. A page you delete is removed (one somebody edited is kept as an ordinary page), a role is removed with its grants, and the terminal says who held it. A table or a column that holds data is never dropped on the way: everything else is applied, and the question waits in Studio → Apps, where "Keep the data" leaves it in the database and out of the app, and "Remove them" (Super Admin, two clicks) drops it. The same question can be read and answered with `GET` and `POST /api/v1/project/apps/:key/removals`. A table or column that holds nothing is dropped without a question. A column that holds less than it did (a shorter text, a removed option, a value now required) is never changed in the database: the rows that no longer fit are counted and stay. A server (`adminium start`) never drops and never asks: it keeps the data, releases the table from the app and says so.
  
  The schema editor's edit document gains `dropColumns`, a narrow way to drop a column from a table that stays. Two fixes came with it: dropping a foreign key from an existing table now compiles on Postgres and MySQL, and on SQLite a column under a unique rule or a link is dropped in the table's rebuild instead of failing halfway.
- df91e11: Close what the review of running an app from its project folder found. A
  SQLite table rebuild that drops a column now needs Super Admin, as a plain
  column drop always did. A removal question is answered against the manifest
  the app runs on now, never an older one; a column of a table another app or an
  add-on uses is never dropped; a failed read is never taken for an empty table.
  A column the app stops declaring and keeps is made optional, so it cannot
  refuse new rows. A project's `.env` cannot switch a server into dev mode.
  Setting `apps.<key>.publicAccess` is applied on the next start by itself, and a
  server says when an app has public access its config does not allow.
- 2a13a4e: An app in your project now runs from its folder. `adminium dev` and `adminium start` install each `apps/<key>/` that `adminium build` built, and apply it again in place when its manifest changes: new tables are made, the app's own tables gain their new columns, pages, roles, rules and emails are rewritten, and the rows stay. Nothing is uploaded and no version has to change. A change that cannot be applied leaves the app running as it was and says why, in the terminal and in Studio ("Not applied").
  
  What happens with nobody to ask depends on where it runs. Under `adminium dev` the add-ons the app requires are installed, public access is given as the manifest declares it, and the sample data is added once. Under `adminium start` nothing is installed for it, no table it did not make is changed, and it gets no public access until `adminium.config.ts` says `apps: { <key>: { publicAccess: true } }`. The new `apps` block also takes `database` (which of the project's databases the app lives in; the first by default) and `sampleData: false`. `adminium check` validates the block and warns when an app declares public access the config has not allowed.
  
  An app that runs from the folder is changed and removed from the folder: Studio refuses to install, update or uninstall it while `apps/<key>/` is there. Delete the folder and it stays installed, marked "Folder gone", until you uninstall it.
- Updated dependencies [0f34a65]
- Updated dependencies [60e321d]
- Updated dependencies [df91e11]
- Updated dependencies [2a13a4e]
  - @adminium/meta@0.3.13
  - @adminium/engine@0.3.13
  - @adminium/adapter-mysql@0.3.13
  - @adminium/adapter-postgres@0.3.13
  - @adminium/adapter-sqlite@0.3.13
  - @adminium/llm@0.3.13
  - @adminium/schema-import@0.3.13
  - @adminium/add-on-contracts@0.3.13
  - @adminium/i18n@0.3.13
  - @adminium/manifest@0.3.13

## 0.3.12

### Patch Changes

- 684eb38: Adminium now has agent skills: five skills that teach a coding agent such as Claude Code or Codex to build an app on Adminium from an empty folder, published at github.com/Adminiumjs/skills and installed with `npx skills add Adminiumjs/skills`. They are released with each version, their reference files are produced from this documentation, and a check in CI holds every command, flag, route and import they name to the code.
- d77c7d3: `adminium app build` builds the screens of an app in your project. Each side in `apps/<key>/staff/` or `apps/<key>/customer/` is bundled with the project's esbuild, starting at `src/main.tsx`, into `.adminium/build/apps/<key>/<side>/`: a page with no inline script, its script and stylesheet with a hash in their names and addressed under the side's own mount, and `surface.json` for the dashboard's sidebar when the side has a `nav.json`.
- 0c8657e: A project can now hold an app of your own in `apps/<key>/`, and `adminium app check` checks it without starting anything. The app's manifest may be written as one `manifest.json` or as a `manifest/` folder of small files — one per table, one per page, and one per block such as roles or public access — which Adminium puts together into the same document. The check validates it exactly as an install does and names the file and field of each problem, checks that every side the manifest declares has its code and that the sample data fits the tables, and lists what the customer side may reach. `--split` rewrites a single `manifest.json` as parts.
- 26e0029: `adminium app new <key>` writes a starter app into a project: one table, one dashboard page, one role and sample data, with its manifest as part files, and with `--staff` and `--customer` a side each. An app's screens import their plumbing from `@adminiumjs/adminium/side`: `useStaff()` gives a staff side a session that reads and writes the app's tables as the signed-in person, with the venue's time zone and currency, and `useCustomer()` gives a customer side the browser key and address to make its public client with.
- c2c2f30: `adminium app pack` checks an app in your project, builds its sides and writes the `.tgz` and its fingerprint that Studio → Hosted apps → Install an app takes, with the sample data inside. `adminium app try` goes one step further and proves the package installs: it starts a throwaway Adminium on an empty SQLite database, installs the package through the same routes Studio uses, opens each side, and asks the public API both for what the app's `access.json` grants and for what it does not. `adminium app check` now also refuses a table that anyone may add to and anyone may read, which an install would refuse part way through.
- 684eb38: The automation rules page has an Ask assistant button. Describe what should happen and when, and the assistant drafts the rule, shows its steps, and saves it switched off for you to review and turn on. It checks the draft the way the page's own save does, and it is told the page's rules only for someone who may manage automations. This is an early version of the assistant on this page.
- a3e763c: An automation's email step now shows what its template needs. A template is written once and a rule can send it about any table, so `{{first_name}}` went out as written from a table whose column is `name`, with a green run and nothing to say why. Picking a template now lists every placeholder it reads and what fills each one — this record, the rule, or nothing — and one the record does not fill can be filled from a column or a text typed for it, kept on the step. Saving or switching on a rule that would still send one as written warns and opens that step, the Test button says so before anything is sent, and the run's log line names every placeholder that went out unfilled. A template that belongs to an app is marked, since that app's own sender is what fills it. A record's dates and money now read in the mail as a person writes them, in the template's language and the connection's time zone and currency, where the stored value used to be printed.
- e882814: An app you made yourself can now be installed from a file. A manifest whose publisher is `local` uploads and installs like any other app, and the install wizard and the installed list say it was made on this install and does not come from adminium.dev. Such an app may also be only tables and pages, with no screen of its own: declare its one frontend as `kind: "none"`. Everything else stays as it was: any other publisher is still refused, an add-on can never be `local`, a catalogue download that claims `local` is taken back out, a package cannot replace an installed app from another publisher, and a self-made app cannot take the key of an app the online catalogue lists.
- b81ae61: The automation editor and the export builder work again once a table is hidden. Both list the tables of a connection, and both resolved every table by name before deciding to skip it; a hidden table is not resolvable, so one hidden table answered the whole list with "Unknown table" — and every app installed with its sample data leaves one behind. In the automation editor that showed as an email step with no template and no column to choose, and a trigger with no table to pick; in the export builder as no sources at all. Both lists now leave a hidden table out, as the data screens always have.
- @adminium/adapter-mysql@0.3.12
  - @adminium/adapter-postgres@0.3.12
  - @adminium/adapter-sqlite@0.3.12
  - @adminium/add-on-contracts@0.3.12
  - @adminium/engine@0.3.12
  - @adminium/i18n@0.3.12
  - @adminium/llm@0.3.12
  - @adminium/manifest@0.3.12
  - @adminium/meta@0.3.12
  - @adminium/schema-import@0.3.12

## 0.3.11

### Patch Changes

- b07eb0c: The assistant finishes more of the turns it starts, on a local model above all.
  
  - **Ollama.** Every request states its context window (`num_ctx` 32,768) instead of inheriting Ollama's few thousand tokens, which dropped the start of a long prompt, the instructions, without an error; a chat request may take four minutes rather than one.
  - **Long turns.** A running job keeps its lock fresh while its handler is in flight, so a turn longer than the stale window is no longer claimed a second time mid-run. A turn whose process died is ended as failed instead of reading "running" for ever.
  - **Rounds.** A turn has enough rounds to spend every lookup it is allowed and still answer, and is told when its last round has come, so it writes with what it has.
  - **Tools.** The row and aggregate tools show worked filters and descriptors beside their grammar, take `where` as an object, and name a table by its connection's name in the steps and sources a person reads. The invoice contexts show one real starter in the real format.
  - **Replies.** A reply that ran to its end with unbalanced JSON is repaired as a parse error rather than retried as if it had run out of tokens.
  - **Saving.** A draft saves once: a second save of the same turn answers with the document the first one made, and the button reads "Saved". A result's sheet is drawn flush inside the assistant's card, and the header keeps its chips beside the title.
- a63590a: A record's panel (Peek) shows the whole record and names its tabs in words. It showed only the columns the list shows, so an order opened from a list of names and totals had no number and no status, and an enquiry had no note; the panel now lists the list's columns first, as the page set them, then the rest of the table's. Its related tabs read "ordering_order_items"; they now carry the table's own name where it has one (an app's, or the operator's rename: "Order items") and plain words where it has none. `GET /data/:connection/:table/:id?include=inboundCounts` and the references preflight answer that name as `label` on each entry.
- 259d295: A change that sends a link as it already is no longer copies through it again. A person's own write through the public API carries the link that makes the row theirs (an invoice's client); the copy rule read that as the link changing and copied the client's value onto the row once more. Where the two differed — a new client with no tax rate, an invoice holding 0 — the write was refused as a change to a locked row ("That write was refused"), for a column it never named: a Client Portal client could not tell the studio they had paid. A copy now runs again on an update only when the link's value differs from the stored one.
- 3e9fc5b: A yes/no column on SQLite is a switch in a generated page's form, not a number box. SQLite keeps a yes/no as a whole number, and the mark that says what it is (`column.yesNo`, written by the table designer and by an app's install or update) reached every reader except page generation, which stored the column as `integer`; the form lets a page's stored column win, so "Active" asked for `1`. Generation now reads the mark, and a page stored before the mark was written follows it when it is read: the column draws as a switch in the form and as a yes/no in the list, with everything else the page set on it (its label, its width, whether it is hidden) kept. A form somebody designed while the column still read as a number gives up its number box for the switch too.
- Updated dependencies [b07eb0c]
  - @adminium/llm@0.3.11
  - @adminium/meta@0.3.11
  - @adminium/engine@0.3.11
  - @adminium/adapter-mysql@0.3.11
  - @adminium/adapter-postgres@0.3.11
  - @adminium/adapter-sqlite@0.3.11
  - @adminium/schema-import@0.3.11
  - @adminium/add-on-contracts@0.3.11
  - @adminium/i18n@0.3.11
  - @adminium/manifest@0.3.11

## 0.3.10

### Patch Changes

- b822393: On SQLite, sample data added before 0.3.9 no longer reads as edited once its app is updated. 0.3.9 marks an app's yes/no columns when the app is installed or updated, so they answer `true` or `false`; the sample ledger then measured each row by what it read as, and every sample row with a yes/no looked changed — "Remove sample data" kept them, and the rows they point at. A SQLite yes/no is now measured as the number its row keeps, the way it was recorded. A sample added on 0.3.9 itself, on SQLite, is the one case measured the old way: its rows with a yes/no are kept by a removal that keeps changed rows.
- @adminium/adapter-mysql@0.3.10
  - @adminium/adapter-postgres@0.3.10
  - @adminium/adapter-sqlite@0.3.10
  - @adminium/add-on-contracts@0.3.10
  - @adminium/engine@0.3.10
  - @adminium/i18n@0.3.10
  - @adminium/llm@0.3.10
  - @adminium/manifest@0.3.10
  - @adminium/meta@0.3.10
  - @adminium/schema-import@0.3.10

## 0.3.9

### Patch Changes

- A parent limit's availability answers several parents in one request: `?under=12,15,19`, or `parentAvailability(ref, { under: ['12', '15', '19'] })` in the public client. A page that lists many shows read their tickets one request each, and one visitor's page load used a large share of an address's read budget.
- A document mapping that draws by itself now works from the moment it is saved. Its rule was written but the running server never heard of it, so the first matching row drew nothing until Adminium restarted; and once such a rule existed the Automations page showed "You're offline" and no rule could be opened, because the page had no way to draw a "Draw document" step. The step now has its own card (shown, not edited there), a step this build does not know draws with a plain icon instead of taking the page down, and a page that fails to draw is no longer reported as a lost connection.
- Document mappings: a lines table can no longer be saved with none of its required columns chosen (the columns the table names outright are filled in for you; the rest read "Not filled" and are listed under "Still to fill"). "When a row changes" can now wait for one column, and for the value it becomes — "when status becomes paid" — so a later edit of the row no longer draws and emails the document a second time. A document that is drawn again keeps its number, as before; its email now says it replaces the copy sent earlier, and `GET /api/v1/documents` marks the earlier one `replaced: true`. Workspace settings links to Document mappings, which had no link anywhere.
- A person can write a message of their own with their own words: a new outbox row of a kind no producer makes may carry `subject_override` and `body_override` (a reply to an enquiry). Adminium addresses it, to the address on file of who the row is about; a different address typed with it is refused, and so is a row about nobody with an address. Every wording on a new row used to be refused, which left such a message no way to get its text.
- `GET /api/v1/public/config` lists nothing under `writable` for a resource that takes no write. A read-only resource carried the default list, so a page that finds the resource to write by what it may write (two entries on one table, one to read and one to change a few columns) sent its write to the read-only one and was answered 404.
- A dry run prices a row before the guest has typed who they are, also when a required name is read by a formula that joins text (a stay's `guest_name` from a first name and a surname). Such a formula works out no figure, but it stopped the name taking a placeholder, so every quote was refused for a missing name. The joined column is shown empty in the reply, as the placeholders are.
- Fixes found while recording the walkthroughs. An invitation opened in a browser where somebody else is signed in no longer fails with `CSRF_FAILED`: sign-in, forgot-password and reset act on what their body carries, so they are checked by origin alone. The Team page says whether an invitation was emailed (it always said it was not), and no longer lists the owner as "Never signed in". The app page counts each table's rows as they are now (it showed 0 after sample data), names the add-on a step set up, and says when its customer side is on but cannot answer because the public API is off or the app was installed without its public access. The install check warns when an app keeps money and the database has no currency (amounts then show in dollars on the dashboard and bare in emails). A required choice drawn as a row of segments shows nothing chosen until one is (it looked answered and then refused the save). An add-on's unset JSON setting opens empty instead of reading `null`, and a newly installed add-on's page appears in the sidebar without a reload. The "details deleted" email says what became of the links the person holds, as the app declares it, and no longer speaks of tickets and bookings. A date-only column shows its day in a list, never "17h ago". Generated forms say "New order item" and "→ clients" instead of raw table names, and a new automation step's description follows what the step does.
- A settings switch that turns part of an app's public side off (online orders, the kiosk) takes effect at once when it is changed through Adminium. Its answer was trusted for fifteen seconds whatever happened, so an order was still taken after the switch went off. A row changed straight in the database is still noticed within fifteen seconds.
- A yes/no column is read as `true` or `false` on every engine, on the staff API and the public API. MySQL and SQLite answered `1` and `0`, so a page that tested `=== true` read every yes as a no. On SQLite, where a yes/no is kept as a whole number, Adminium now knows which columns are answers: an app's `bool` columns are marked when it is installed or updated (a new column rule, `column.yesNo`), and so is a Yes / No column made in the table designer, which used to come back as a number box. An installed app gets the rule at its next update; until then its SQLite columns answer as before. If your own code compares such a value with `1` or `0`, compare it with `true` or `false`.
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @adminium/i18n@0.3.9
  - @adminium/meta@0.3.9
  - @adminium/engine@0.3.9
  - @adminium/llm@0.3.9
  - @adminium/adapter-mysql@0.3.9
  - @adminium/adapter-postgres@0.3.9
  - @adminium/adapter-sqlite@0.3.9
  - @adminium/schema-import@0.3.9
  - @adminium/add-on-contracts@0.3.9
  - @adminium/manifest@0.3.9

## 0.3.8

### Patch Changes

- 83bc23e: A bulk change or delete now reaches the screens watching the table: each row goes out as a row's own change does, on the channel a board or a kitchen's screen listens to. Before, a manager's bulk menu edit was announced on a channel no browser could subscribe to, so the kitchen's board never saw it; an undo is announced where screens listen too, and nothing is published on the unused `table:` channel any more.
- c360314: Two closures of one room over the same night now take one room off its type, not two. A hotel that booked a repair twice for room 108 lost a second room of the type from sale for those nights; the counts a desk reads showed it too. A room out of service counts once a night, however many closures cover it.
- 68fa21f: An app can keep a shared link's code from its staff: `code: { …, "hiddenFromStaff": true }`. A kitchen member could open any online order's link from the staff screens, read the diner's details until 30 days after pickup and cancel "as the diner". The code is now left out of every staff read — rows, exports, live updates and the history — for every role, Super Admin too, while the link still opens its order and the order's own emails still carry it to the diner.
- 35a8ef1: A copy through a link that another copy fills is now made when the row is created. In Event Ticketing a ticket copies its show from its ticket type, and its doors time and reminder address through that show; on a real server those came out empty unless the writer sent the show itself, so the release of returned places at the doors and the evening-before reminder had nothing to read. The copies now run in the order their links need, and a copy reads a link filled earlier in the same write as if it had been sent.
- 83bc23e: A desk asks for the limits of a page of shows at once: `capacity-counts?under=event_id&values=12,13,14` counts up to 50 values in one ask, each row naming the value it is under, instead of one request a show. A staff save may carry up to 1,000 rows below one record (was 200), so a message to a show's buyers goes out with an email each in one write; the public API's creates keep their 200.
- 35a8ef1: A date column can now be kept on either side of another date. `notAfter` takes `{ "column", "via"? }` as `notBefore` does, besides `"today"`: a hotel's credit for nights not stayed ends by its stay's departure. Either side may say `when` it holds (conditions on the row, as the write leaves it) and whether the same day is `strict`ly out, always or under conditions: a guest who left early is credited from the day after the arrival, a guest who never came from the arrival itself. A bound is judged again when a column its conditions read changes.
- 35a8ef1: An app's document can be for some rows only: `where: { "column": "kind", "in": ["taken"] }` on a `receipt` means money given back never prints as "Amount received". Another row has none: the render answers `409` `DOCUMENT_NOT_FOR_ROW`, and an email that would carry it goes without it rather than failing.
- 717f9ff: A price by the night can be a part of another row's: `perNight.of: { "via": "stay_id", "column": "room_total" }`. A hotel's credit for the nights a guest did not stay was priced at today's rates, so after a rate change it credited nights at a price the stay never paid. It now comes to what those nights cost the guest: today's price while the stay's rates are unchanged, scaled to what the stay was charged after they changed, and never more than it.
- b0dab38: Plain text a guest types now takes the punctuation a sentence is written with in their own script: `! ? : ; "`, `¿ ¡ « » „ “ ”`, the CJK `，。、！？：；「」『』・` and the Arabic `، ؛ ؟`. A diner's note like "少放辣，切六块" or "بدون بصل، من فضلك" was refused before. A column in a `plainText` list may now be given as `{ "column": "note", "digits": 4, "max": 140 }`: up to 4 digits in the whole value ("2 without onions", "table 12", never a phone number) and up to 200 characters instead of 80. A name keeps no digits. The link check reads the ideographic full stop as a dot (`evil。com`) and digits as part of an address (`shop1.com`), and `www.` is found in fullwidth letters too. The manifest validator now warns when a plain-text column's `maxLength` is longer than its plain text takes, since a guest who types to the end of the field is refused.
- 717f9ff: An app can give its public keys a budget of their own for its peak: `publicKeys.<key>.peak: { "reads", "writes" }`, from Adminium's own 3,000 reads and 300 writes a minute up to five times that, and `customer` may be named here for its peak alone — the guests' key is the one a show going on sale meets. Each visitor still gets a twelfth of it. The install writes it on the key (a new meta migration, 0048, adds the two columns), an update brings it in step, and the API keys page shows it beside the key.
- 79976c3: A record's history is now readable by whoever reads the record: `GET /api/v1/data/{connectionId}/{table}/{recordId}/history` answers its own changes from the audit log, newest first and in pages, without the columns the reader's role does not read and without the address, browser or request they came from. An app's roles can never be given the audit page's `system:audit:read`, so a box office's order timeline had to be pieced together from the row's own stamps.
- 56c75af: An app's records page can open already filtered: `config.defaultFilters` lists up to six conditions (a column, an op and a value), used when nobody has chosen filters yet — a saved view, or the filters someone left the page in, still win. Online Ordering's Messages page can now hide the skipped rows every phone order without an email writes. An install refuses default filters it cannot read or that name a column the page's table does not have.
- 0485530: An app's role can now limit what a new row it creates may be given, as it already could for a change: `limits.<table>.creatable` lists the columns, and `creatableValues` the values some of them may take. A kitchen tablet that may take phone orders could pick an order's channel, its customer, its link code and how it was paid; a door phone could give an order a code worth its whole price. Now a create outside the limit is refused `403` `COLUMN_FORBIDDEN` with `reason: "create-limit"` — on the create itself, each value of a repeat, a row added from a parent's form, the dry run, and an import (which may not bring in a column outside the limit). A value left empty, and the state column at its first state, always pass. The limit is kept through a save of the role in the permissions matrix.
- f983d41: Adding an app's sample data again no longer leaves an empty order beside one
  you changed. A sample order your own records use stays after a removal, with
  its lines; once you change it, it is yours, and the next add writes the
  sample's order again. But the lines of your order were taken back into the
  sample by their names, still under your order, so the sample's fresh order
  had no lines and totals of zero (in Online Ordering, a fresh #2107 with
  nothing on it).
  
  A record's lines, and what those lines add up, now come back only with their
  record. When the record stays yours, so do its lines, and the sample writes
  its own record whole.
- 28845af: Removing an app's sample data no longer strips the chosen options from the
  lines of a sample order your own records use. A removal keeps a sample record
  your records use, with its lines, but it deleted the rows those lines add up:
  in Online Ordering, a kept order's lines lost the options their price counts
  ("Oat milk", "Extra shot"), so the order no longer showed what was ordered,
  and its line prices no longer matched what was left.
  
  A kept record now keeps the rows its lines add up, as well as the lines. When
  the sample is added again they come back with it, as they are, and the sample
  writes none beside them. An option you changed stays yours. This reaches only
  a record's own parts: a kept customer still lets go of the sample orders its
  count adds up.
- 1fbbc25: Adding an app's sample data again leaves out only the rows that really hang off a line you changed. A sample row that points at a line the add leaves out (a line of your own record that you changed) goes too, but the add read every branch of a row's `@byClock` / `@byStay` choice, so a row whose chosen branch pointed elsewhere was left out as well. It now reads only the columns the row would be written with. A row left out this way also keeps its place among the slot times the sample places, so the rows after it get the times meant for them.
- 7f396db: A sample-data table can be marked `"onlyIfEmpty": true`: its rows go in only when the table holds none. Online Ordering's opening hours (one row a weekday, each weekday unique) stopped "Add sample data" for a kitchen that had already set its hours; now the sample leaves the hours alone and adds the rest. No sample row may point at a row of such a table.
- 83bc23e: Someone who opens only an app's own screens can now print that app's documents: a hotel's front desk drew a folio and was refused `APP_SCREENS_ONLY`, so the app offered printing to managers only. Drawing a document of their own app, and reading and printing it, now pass; a document still needs every table and column it prints to be one their roles read.
- 1c08689: Two screens changing one row no longer overwrite each other unseen. A `PATCH` may send `seen`: up to 8 plain columns as the form loaded them, and the change is made only while each still holds that value, or refused `409` `ROW_CHANGED` naming the column (two door phones ticking one party's arrivals both wrote `arrived: 2`). A bulk update may send `from`, the state every row was seen in: a row that moved on is refused by id and nothing is written, so a box office cancels a show's live orders in a few writes, one per state, instead of one request per order against the per-person rate limit.
- 243836d: An app's staff screens are now told which of their tables another installed app uses too: the staff `surface-config.json` carries `sharedTables`, each of the app's own table names with the other apps' keys. Online Ordering's menu screen can then say, only when its menu is Point of Sale's too, that switching a dish off hides it at the till as well.
- 0bd3941: A table no guest creates rows of can now keep a desk's retry key: mark a unique, nullable text column `retryKey: true`. A payment or a refund saved again after a reply that never came answers the one the first save made (`clientKey`, `replayed`), instead of recording the money twice. Before, a staff retry key needed a public create entry on the table.
- 56c75af: On a SQLite connection the staff API now answers a time as the instant it is (`2026-07-28T23:59:17.183Z`), as the public API and Postgres and MySQL already did. It answered the server's wall time with no zone (`2026-07-29 01:59:17.183` on a server in Berlin), so a desk in another zone read every time hours off. Rows, lists, saves and live updates all carry the instant; a venue's own local times are left as they are. A form that sends a time back as it was shown is not taken for a change.
- 35a8ef1: An app's state rules say a few more things. A late move may carry a `where`: only a move whose row meets it is judged, so a hotel's cancellation by the house is never marked late, even inside the window, and a late flag sent for it is dropped. An `onlyLater` entry may be `{ "column": "depart", "in": ["in_house"] }`: the date moves only later while the row is in one of those states, so a stay in the house cannot be shortened by a change of its departure while a booked one still can. A table may set off up to 8 effects (was 4), and an app may list up to 64 public entries (was 32).
- 5316108: A waitlist claim can release the places it took. With `reserved: { "states": ["returned"], "releaseTo": "released" }`, an offer claimed moves as many of its pool's returned tickets to `released` as places it takes, in the same write and under the same lock. Before, the returned tickets stayed kept after the claim: the public read the show as sold out while places were free, and the box office's count of places "back for the waitlist" was too high.
- Updated dependencies [68fa21f]
- Updated dependencies [35a8ef1]
- Updated dependencies [35a8ef1]
- Updated dependencies [717f9ff]
- Updated dependencies [b0dab38]
- Updated dependencies [717f9ff]
- Updated dependencies [56c75af]
- Updated dependencies [0485530]
- Updated dependencies [7f396db]
- Updated dependencies [0bd3941]
- Updated dependencies [35a8ef1]
- Updated dependencies [5316108]
  - @adminium/manifest@0.3.8
  - @adminium/meta@0.3.8
  - @adminium/i18n@0.3.8
  - @adminium/engine@0.3.8
  - @adminium/llm@0.3.8
  - @adminium/adapter-mysql@0.3.8
  - @adminium/adapter-postgres@0.3.8
  - @adminium/adapter-sqlite@0.3.8
  - @adminium/schema-import@0.3.8
  - @adminium/add-on-contracts@0.3.8

## 0.3.7

### Patch Changes

- c3287f6: Removing an app's sample data no longer strips the lines from a sample record
  your own records use. A removal keeps the sample rows your records point at,
  but it deleted the rows locked with them: when you had sent a proposal on
  Client Portal's sample terms, the terms stayed and their clauses went, so the
  proposal's terms lost their text. Adding the sample again then wrote the
  clauses back under terms that can no longer change, and the lock refused the
  whole add, saying the clauses cannot change while their terms version is in
  force. Client Portal's sample could never be added again.
  
  A kept row now keeps the rows its lock ties to it: a document's lines, a
  terms version's clauses. When the sample is added again, the record comes back
  with the lines it has, and the sample writes no lines under it, whatever its
  own lines read as today (added by someone in another language, say). A line
  you changed stays yours. Changing a locked row is refused as before.
  
  Clauses deleted by a removal before this release cannot be restored. Adding
  the sample again over those terms now works, and writes no clauses under them.
- The server's `brace-expansion` (reached through `@fastify/static`) moves to 5.0.12, past two denial-of-service
  advisories (GHSA-qhr7-859c-m2p7, GHSA-6j4f-fj2g-mc7p): a crafted brace pattern could exhaust the stack.
- @adminium/adapter-mysql@0.3.7
  - @adminium/adapter-postgres@0.3.7
  - @adminium/adapter-sqlite@0.3.7
  - @adminium/add-on-contracts@0.3.7
  - @adminium/engine@0.3.7
  - @adminium/i18n@0.3.7
  - @adminium/llm@0.3.7
  - @adminium/manifest@0.3.7
  - @adminium/meta@0.3.7
  - @adminium/schema-import@0.3.7

## 0.3.6

### Patch Changes

- fe63880: An app update now checks again the copies, stamps and formulas it keeps unchanged. A formula that joins a guest's first and last names into a column the app marked personal stayed in place when an update dropped that mark, and went on writing the guest's name into a column every reader sees. The update now takes such a rule back and lists it with the rules it skipped, as installing that version fresh would, whether the mark was the app's or one an operator added in Studio.
- b6b4ae5: A date stamped with "today" by one side only — a client approving a deliverable in the portal, which records the day it was approved — now takes the day where the venue is. It took the server's day in UTC, so in the hours between midnight in UTC and midnight at the venue (or the other way round) the approval was recorded on the day before or the day after. Client Portal's approval date is one such stamp. Days already recorded are not changed.
- 67ff162: An app's email can now wait for a feature and a setting at once: `gate: { feature, setting: { table, column } }` queues the message only while the feature is on (its add-ons attached) and that switch of the app's settings row is on. A restaurant's receipt is queued only while Invoices & Receipts is attached and the manager has receipts switched on. Each half is checked as it is when used alone, and the gates that name one thing behave as before. Like every gate, it is judged when the message is queued: a message already waiting still goes if the feature or the switch is turned off afterwards, and only its producer's `dropWhen` drops it.
  
  A move that takes back another (`undo: true`) now works out of a locked state. What it empties, its `clearOnBack` stamps and the new `clears` list of further columns it names (how a hand-over taken back was paid), is open to the table's lock for that move only, and only to be emptied. A manager taking back a picked-up order used to be refused with `RECORD_LOCKED`; now the order is ready and unpaid again, its hand-over stamps are empty and its held receipt is dropped. A value sent for a column the move empties is refused with `STATE_MOVE_REFUSED` (`details.clears`). The same columns changed on their own stay locked. `clears` is allowed only on an undo, and only for columns of the table that may be empty, named once, and that no other rule writes; a states rule saved in Studio is held to the same checks. A second move between the same two states is refused when either is an undo or names `clears`, since only the first listed is ever made. In Studio, these checks apply when a save changes a table's states: a states rule saved before this release is still accepted as it is, and is held to them once it is edited. The dashboard's Undo of a hand-over that filled such a column from empty makes the move back, and is offered only to a person who may make it. A take-back whose row was moved back and on again by someone else meanwhile is refused with `WRITE_CONFLICT` to be made again, rather than leaving the row unemptied.
- 873dcfe: The online add-on and app catalogues read adminium.dev's marketplace API (`/api/v1/marketplace/add-ons` and `/apps`) instead of the static feeds the site published at each build, so a new release is offered as soon as the site has checked it. The request names this server's Adminium version and the site answers with the newest release of each item that version can install: an older server is offered an older release it can use, where it used to be told only that the newest needed an upgrade. An item whose every release needs a newer Adminium is still listed, with the version it needs. An item the site lists as coming soon shows a Coming soon badge and "Not available yet" in place of its button, and a download of one is refused with `NOT_RELEASED`. Cards show the catalogue's own icon (an app's drawing, an add-on's monogram), who publishes it, when it last changed, and which add-ons an app needs. A price in a release is refused, and one anywhere else is dropped, so none reaches a card. An item the server cannot read is skipped and named in the refresh's audit row, and the rest are still offered. A catalogue cached by 0.3.5 or earlier reads as none until the next refresh. `@adminium/manifest` exports the API's wire schema.
- 8c60429: **On a MySQL meta store, a large app no longer stops every app being served.** Installing an app with a large manifest beside another app, such as Client Portal 0.2.1 beside Point of Sale, failed with 500 "Out of sort memory", and the install was left half done. From then on the apps and add-ons lists answered 500, and after a restart no installed app was served at all. MySQL's default sort buffer (256 KB) could not hold a manifest that size while it sorted the list. The lists now sort without carrying the manifests, in the same order as before, on every database, whatever the size of the apps.
  
  The dashboard itself had the same trouble: with one such app installed, every dashboard load answered 500 on a MySQL meta store. It now loads. So do the other lists that carry large records, which failed the same way once one record outgrew the buffer: the documents drawn for a record (a long statement), invoice and report templates with pictures in them, public access settings, workflow logs of a rule watching a table with large columns, the jobs list, and the job queue itself, which a single large email could stop.
  
  The assistant's sweep of sessions a browser left open had the same trouble on MySQL once a draft or conversation grew large, and now lists them the same way. It also no longer closes a session its person came back to while the sweep was running.
- 486ff37: On Postgres, a record that takes the next number of a series without gaps (an invoice number) while another save holds that series — a long import, say — now waits at most ten seconds and is then answered 409 `NUMBER_BUSY` ("Another record is taking the next number. Try again in a moment."), as it already was on MySQL and for every other lock a save waits for. It used to wait until the other save finished, however long that took, holding a database connection all the while.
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
- 777dc36: A handful of strangers can no longer switch a venue's public pages off. A browser key's reads and writes are also counted for every visitor together, and a few addresses could spend that count for everyone: sixty writes to a page that does not exist, from three addresses with no sign-in, and for the rest of the minute a signed-in guest cancelling their own order, or a new guest ordering, was told "Too many requests". Now:
  
  - A request that is refused — an unknown page, a missing record, a filter or a change the rules refuse — no longer counts against every visitor together; it still counts against the address that sent it. A change that reached the database and lost a race (a 409) still counts.
  - One visitor may use at most a twelfth of a key's reads and writes in a minute: 250 reads and 25 writes, well above the 120 reads and 20 writes one visitor was already allowed. Signed-in people behind one shared network each get their own share; visitors who are not signed in share their address's. A staff screen (a kiosk) counts by the staff member signed in on it, not by the address every patient shares.
  - A refused request counts the same when its visitor leaves before the answer, and a change that was made stays counted. A crowd of new visitors no longer makes the server forget how much of a key has been used.
  - The key's reads for every visitor together go from 600 to 3,000 a minute, and its writes from 60 to 300, so a busy on-sale or lunch rush is not refused.
  
  Replies to a request made with a sign-in, an order's own link or a shared link, and every reply to a change, now carry `Cache-Control: no-store`, so a browser on a shared machine (a kiosk, a hotel lobby) keeps no copy of a person's name, address or phone. So do a file downloaded with a sign-in (a guest's own upload) and what a typed code unlocks. Pages anyone may read are cached as before.
- 1a38860: A guest signed in by an emailed link can now read their own details. Reading "my details" answered 503 when the details showed the guest's email address or first and last name, which are masked as personal data, although changing the same details answered them in full. The guest's own row is now shown as it is to the session their sign-in link (or a confirmed emailed code) opened, whether it is read as a list, read by id or answered after a change; nobody else gains anything from it: another signed-in guest, a guest found by what they know who has not confirmed the emailed code, an order's own link and a visitor who is not signed in still read none of it. A guest found by the details they typed (a phone, an address) reads those same details back before confirming any code, and nothing else masked, only while their record still holds what they typed: once the desk changes one of those details, that session ends and the guest finds themselves again. A session confirmed by an emailed code likewise ends once the record no longer holds the address the code went to, as a session opened by an emailed link already did. A change's answer never shows more than a read of the same row would.
  
  A document that prints a column masked as personal data (a customer's address on an invoice) is held to the same rule as reading the row: a guest found by what they know, who has not confirmed the emailed code, is asked to confirm it before drawing one (403 `PUBLIC_CLAIM_LEVEL`), and one already drawn for their record is neither listed nor opened to them. No released app offers such a document to such a guest.
  
  An app, or an endpoint made in Studio, that shows a column masked as personal data to signed-in guests who have not all proved their mailbox is now refused where it is written, naming the column, instead of answering 503 to the first guest who asks: a guest's own records need the `verified` level, and the sign-in row itself may show such a column only when signing in is by an emailed link, or when it is a detail the guest types to be found.
- 34e24b4: A picture on an app's public pages (a dish, an event poster) is now kept by browsers and caches for five minutes instead of a week, and then asked for again by its tag, which costs nothing while it is still shown. A dish taken off the menu, or an event moved back to draft, stops showing within minutes. A picture is also never served from records only a signed-in guest may read: the picture route answers them as it answers a missing picture, and an app that asks for `pictures` on such an entry is refused.
- f8fd136: Public API: a name or note sent to a public form may no longer hold a web address. A column an entry lists under `anonymous.plainText` (a stranger's name on a booking, an order or an enquiry) already refused digits, `@`, `/`, `://` and `www.`; it is now judged by the same rule as a line's note and a change through a guest's own link, which also refuses a dotted word ending in a known web ending, so `refund-desk.com Smith` is refused where it used to pass and be printed in the venue's own confirmation email. The rule refuses web and email addresses in their common forms, not every way of writing one: the endings it knows are a list, now widened with the ones a venue or shop is often called by (`.cafe`, `.restaurant`, `.hotel`, `.clinic`, `.menu`, `.events` and more) and common ones in other scripts (`.中国`, `.москва`). An ending is read as a reader sees it, so fullwidth letters, an accent or an invisible mark on it, or a hyphen after it no longer slip past; this applies to a line's note and to a guest's change too. Initials before a surname pass ("W.Hu", "K.Y.Ng", "M.De Vries"), except before an ending an address is always read in (`X.Com`, `J.Co`); a word joined to another by a dot with no space ("Wong.Ng", "Birthday.Gift wrap") can still be refused. Such a column is now judged on every write of it: a create signed in or not (including a name the person's account fills in), and any change of the row that writes it, through its own link, a signed-in person's rows or a batch. A person's own column that such a create fills it from (an account's name copied into an order's buyer name) is judged the same way when the person changes it on their account, so a name the order would refuse is refused where the person can fix it. The refusal is unchanged, `400` `PUBLIC_WRITE_REFUSED` with `params.column` (and `params.index` in a batch), and its message now says "no web or email address". Clinic Desk 0.2.1 (a first visit's name, a registration's name) and Client Portal 0.2.1 (an enquiry's name) refuse such names where they took them before; no released app's change, signed-in create or account fills or writes such a column, so nothing else changes for them. A batch of creates through an endpoint that holds a column to plain text now judges each row the same way.
- 8b20564: Adding an app's sample data again no longer copies the rows the last removal
  kept. Removing sample data keeps the sample rows your own records use (a
  clinician or visit type a real booking points at), but it forgot them
  entirely, so the next add wrote them a second time: Clinic Desk's "Find a
  time" listed every visit type twice.
  
  A removal now remembers each row it keeps, and the next add takes that row
  back, with the other sample rows pointing at it, instead of writing a copy.
  It does so only while the row reads exactly as the sample wrote it. A kept row
  you have changed since stays yours, and the sample writes its own row beside
  it. A row you made yourself is never taken back, however much it looks like a
  sample row. A kept row whose key the sample names itself (a fixed uuid) used
  to stop the whole add with a clash; it is now taken back too.
  
  Rows kept by a removal made before this release were not remembered, so any
  copies already made stay until you delete them.
- 7775af3: A guest can ask for a confirmation email again from the row's own link. An app puts `newLink` on a row's own-link entry. It names another link of the same row (such as the link in a "Confirm your order" email), the outbox message that carries it, and `when`, the conditions the row must meet. `when` is required here. `POST /public/records/{ref}/{id}/new-link` then makes that link again, so the old one stops opening anything, and the link the guest asked from keeps working. The email follows the message's own producer: it goes where that producer sends it, read from the row and never to an address in the request, and only while the producer's gate is open. The app may not let a guest change that address.
  
  The new code and its email are saved together. When the email cannot be queued, nothing changes and the old link still works. Asks are limited to 5 a day per row and 5 a day per mailbox across the table, and one a minute per row. An ask over a limit, while the row does not meet `when`, or while that link is stopped is refused with `409`, and nothing is sent or counted. A message that waits for a person's approval, or whose producer repeats by another column, cannot be sent from a link. `when` and the gate also apply to the signed-in "Make a new link".
- f14031f: Adding a column given "the current date and time" to a SQLite table that has rows works now. SQLite refuses to add such a column to a table with rows, whether it is required or not, so Studio's "add column" failed with "Cannot add a column with non-constant default". The table is now rebuilt with the new column instead: every row already there gets the current time as it is copied, and the review shows the rebuild. A table Adminium knows is empty still gets the column added in place. A SQLite rebuild that adds a time column is no longer reported as failed after it has already run: SQLite stores that column as a plain timestamp, and the check that compares the rebuilt table with the plan now accepts that.
  
  Installing an app on MySQL no longer stops halfway when the app reuses one of your tables whose key has to start numbering itself, and one of the app's new tables links to that table. MySQL will not change a key that a link already points at ("Cannot change column … used in a foreign key constraint"), and the install made the app's tables and their links first. It now changes the reused tables first (making the key number itself, widening a column, adding choices), then makes the app's tables, then adds any missing columns to the reused tables. A new table's link takes the key's type as it is after that change.
- b96650b: A filter on a time kept without a zone (a Postgres `timestamp`, a MySQL `DATETIME`, a SQLite timestamp) now reads a value sent with a zone, like `2026-07-27T23:00:00.000Z`, as the moment it names. Adminium keeps such a column on the server's own clock, but the filter compared the value's clock numbers as they were, so on a server not in UTC it matched rows hours off, on every engine. The dashboard's own filter bar sends a plain day and was not affected; API callers and saved filters were. A widget's rolling window over such a column ("the last 7 days", "the last hour") is now counted on the server's clock too: on MySQL and SQLite it was counted on UTC's, and so shifted by the server's offset.
- Updated dependencies [67ff162]
- Updated dependencies [873dcfe]
- Updated dependencies [8c60429]
- Updated dependencies [4b876d2]
- Updated dependencies [765bc4f]
- Updated dependencies [34e24b4]
- Updated dependencies [7775af3]
- Updated dependencies [df59116]
- Updated dependencies [f14031f]
  - @adminium/manifest@0.3.6
  - @adminium/meta@0.3.6
  - @adminium/i18n@0.3.6
  - @adminium/engine@0.3.6
  - @adminium/add-on-contracts@0.3.6
  - @adminium/llm@0.3.6
  - @adminium/adapter-mysql@0.3.6
  - @adminium/adapter-postgres@0.3.6
  - @adminium/adapter-sqlite@0.3.6
  - @adminium/schema-import@0.3.6

## 0.3.5

### Patch Changes

- 2dfe2f8: An app's install check now says what its install will do. `POST /apps/plan` answered `installable: true` for an app whose required add-on this server cannot have, and the install that followed was refused with `ADD_ON_REQUIRED`; the plan now says `installable: false` and names the add-on in `problems` (`ADD_ON_REQUIRED`, or `ADD_ON_DOWNLOAD_REQUIRED` while a catalogue add-on is not downloaded yet). A choice the install makes, such as ticking "Update it too", still leaves the plan installable. In the install wizard, an add-on that cannot be had no longer says which roles will be able to change its settings, a public-access line for people who sign in by a link no longer ends in "by" with nothing after it, and the screen-reader status no longer says "Files unpacked: 0" for an app picked from the shelf or the catalogue. Preferences offers "Workspace default" in the language picker again once a language has been picked, and still says the language is your own when you come back to the page. The home page and the empty sidebar no longer ask you to connect a PostgreSQL database when a database is already connected and has no pages yet, or when pages exist that are not shared with your role; `GET /bootstrap` carries `hasConnections` for this.
- dd1c9c0: A Postgres table whose connection role is granted only some of its columns — `GRANT UPDATE (notes) ON tickets` — can now be edited. Forms show the columns the role may not set read-only and never send them: on an edit, the columns it may not update; on a new record, the columns it may not insert. A write that names such a column anyway is refused with 403 `READ_ONLY_MODE` listing the columns, before it reaches the database. A column Adminium fills on its own — an `updated_at` it stamps on every edit — is left out when the role may not write it, where it used to make the database refuse every save of the table. This holds for every write, not only the record form's: line items, imports, automation steps, the public API and project code. Line items send an existing row without the columns the role may not update, and a new one without those it may not insert.
- 77aba9a: A Postgres connection whose role may read and write rows but not create tables — the least-privilege role recommended for a production database — is no longer read-only. Adminium decided a connection was read-only when its role could not create a table in the default schema, so such a role could never save a row, even on tables it was granted `INSERT`, `UPDATE` and `DELETE` on. A connection is now read-only only when the role can write no table at all (and cannot create one), or when the server is a standby or the role's transactions are read-only by default. Where a role may write some tables and only read others, Adminium reads its grants per table: a table it may not change offers no New, Edit or Delete, a write to it is refused with 403 `READ_ONLY_MODE` before it reaches the database, and an import into it is refused before it starts. A write the database itself refuses for want of a right — a grant revoked in the last minute, a link row, a parent's total, an undo, or a MySQL table-access refusal — is the same 403 instead of a 500. Loading a page never waits on the source database to learn its grants. A connection added before this release keeps the read-only flag its last test gave it: press Test on the connection once to have it read again.
- 092fad5: Two new environment variables size Adminium's database pools. `ADMINIUM_META_POOL_MAX` sets how many connections a Postgres or MySQL meta store's pool may open (10 until now, and still by default). `ADMINIUM_SOURCE_POOL_MAX` sets the size of every pool Adminium opens against a source database — the long-lived one pages and the API use, and the short-lived ones that read the schema and collect statistics — which together could reach 25 connections to one database. A source behind a pooler or an SSH tunnel, a managed database with a small connection limit, or a role with a `CONNECTION LIMIT` could not be kept inside its limit before: a pool larger than the limit has its extra connections refused, not queued, and the page that needed one failed. Both take a whole number from 1 to 100; unset, nothing changes. The environment variables page explains how to choose them.
- 625f9ab: The install wizard's Public access card now words both of a sign-in-link app's warnings in the studio's language. "This app has no public address, so no sign-in link can be sent" used to show in English in every locale. And with email not set up, a sign-in-link app was told its guests would get no confirmation, when what actually fails is that nobody can be sent a sign-in link. The server now sends that warning under its own code, `NO_EMAIL_SIGN_IN`, instead of `NO_EMAIL`.
- 4b6e48f: Studio no longer offers schema changes on a connection whose role cannot make them. A connection test has always worked out whether the role may run DDL, and every place that stored the result dropped that part — creating a connection, testing it again, a project's databases at start, the seeded source connection and the desktop's local databases — so it was never recorded, and an unrecorded answer counts as "yes". A least-privilege role with no `CREATE` was offered the schema editor, and every change it made was refused by the database. The answer is now recorded wherever a test result is. A project's databases made before this are tested once more at the next start, which also refreshes whether their role may write; any other connection picks it up the next time it is tested.
- e262b2b: A webhook step's header value — the token an `Authorization` header carries — is now kept secret. It was stored exactly as typed, in a field named `headerValueEncrypted`, and every read of the rule — the rule list and the editor — carried it back. It is now sealed with AES-256-GCM under a key derived from `ADMINIUM_SECRET` when the rule is saved, and opened only when the request goes out; replies say whether a value is set (`headerValueSet`) and never what it is. The step editor gains the value field it was missing: a password field that shows dots when a value is saved, keeps the saved one when left empty, and replaces it when typed in. Clearing the header name drops the value, and so does pointing the step at another host without typing the value again, so that editing a rule cannot send its token somewhere else. A step that sends a header value must name its host: one filled in from a record's data is refused when the step runs. An API client sends a new value as `headerValue`; plain text sent in `headerValueEncrypted` by a client written before that is sealed the same way. Values stored in plain text before this release are sealed once when the server starts.
- Updated dependencies [2dfe2f8]
- Updated dependencies [77aba9a]
- Updated dependencies [4b3dc3d]
- Updated dependencies [625f9ab]
- Updated dependencies [045e3ab]
- Updated dependencies [e262b2b]
  - @adminium/i18n@0.3.5
  - @adminium/engine@0.3.5
  - @adminium/adapter-postgres@0.3.5
  - @adminium/meta@0.3.5
  - @adminium/llm@0.3.5
  - @adminium/adapter-mysql@0.3.5
  - @adminium/adapter-sqlite@0.3.5
  - @adminium/schema-import@0.3.5
  - @adminium/add-on-contracts@0.3.5
  - @adminium/manifest@0.3.5

## 0.3.4

### Patch Changes

- 4d26196: Updating an installed app in place now gives it what a fresh install of the new version has.
  
  - **New public access, with your say.** When a new version adds to what the app's customers can do (Client Portal 0.2.1's enquiry form, say), the update's check now shows what is new on the install's own "Allow this public access" card. Once you allow it, the app's own guest key gets exactly that. Before, the new endpoint was saved but the key never reached it, and there was no way to give it: the form answered nobody. Allowed, the key gains what the version declares and nothing else. Not allowed, it gains nothing, and the reply lists what was left out and why. A change the app's key may not take (seeing more columns of an entry it has) is shown as kept as it is. Only someone who may manage API keys can allow it; for anyone else the update goes ahead without it and says so. The box starts ticked for an app that has its public access, and unticked for one installed without it. Through the API, an update gives what a version adds only when it sends `publicAccess: true`: without it, nothing new is given (before, it was given unless the request said `false`). What a key gains or loses is in the audit log, written the moment it changes, even when a later step of the update fails.
  - **What a version drops is always taken back.** On every update, whatever you answer on the check, each of the app's keys loses the entries the new version no longer declares, and a second key whose name it no longer declares is revoked. Before, this happened only when the new version still declared some public access, when the guests' key had not been revoked, and when nothing else in the refresh failed first: an update to a version with no public access, or after you revoked the guests' key, left the app's keys serving every entry the old version had, and a shared link's key kept opening its rows. A key already holding something no longer allowed (a column a guest writes that Adminium has since started filling itself) still loses what the version drops; before, it kept everything.
  - **A staff screen's key never opens to a link on its own.** When a new version turns a key served only beside a staff sign-in into one a shared link opens, the update's check now says so, and the key stops asking for the sign-in only when you allow it. Before, it was unlocked silently.
  - **Shared links keep opening.** An update revoked the key a shared link opens its row with (a key declared with no staff sign-in, like Client Portal's `handover`), and never made it again. So every handover link a studio had already sent stopped opening. That key is now kept for as long as the version declares it, and taken back only when a version drops it. A staff-bound key (Clinic Desk's `kiosk`) was already kept and still is.
  - **New columns keep their rules.** A column an update adds now comes with its `unique` rule and its fixed default, as it does on a fresh install. Before, Client Portal's `invoice_lines.time_entry_id` let the same hours go on two invoice lines on an updated install, and a new count or switch stayed empty where a new install fills it. On SQLite the rule is a unique index, added in place: the table is not copied. An update or Studio edit that adds such a column to a table with rows is refused, before anything changes, if it would give every row the same default. Adding two such columns in one change no longer fails with "already exists" on Postgres and MySQL. Removing a column that has a unique rule in Studio's table designer no longer fails on Postgres and MySQL (it dropped the rule's index twice, or by a guessed name), and a MySQL table with a yes/no default can be saved there again: its default, read back as `0` or `1`, was refused as not a yes or no.
  - **Unique rules an install has, an update has too.** A column that is there without the unique rule its app declares (one an earlier update added without it, or a table you made) is given the rule by the next update. The check first makes sure no two rows already hold the same value, and names the column if they do; nothing changes until they differ. A number counted per parent row that an update adds is unique together with its parent, as on a fresh install. On MySQL, a unique text column longer than 768 characters, which MySQL cannot index, is refused on the check, at install and on update alike. Before, the install failed halfway, and the update added the column, failed at its rule, and succeeded on a second try without it.
  - **SQLite text defaults stay as they were.** Rebuilding a SQLite table, which an update does to add a choice value, declared `DEFAULT 'queued'` again as `DEFAULT '''queued'''`. So a row written outside Adminium read `'queued'` with its quotes, and every later rebuild added another pair. SQLite and Postgres defaults are now read as their values. A MySQL `tinyint(1)` whose default is true keeps it when the column is changed; it used to become false.
  - **Desktop local databases keep text defaults.** A local SQLite database the desktop app makes from a schema declared a text column's default `true`, `null` or `007` as the number 1, no default, and 7. Each default is now read by its column's type.
  - **Sample data after an update.** After an update added columns to a table, every sample row in it read as changed, so removing the sample kept all of them and everything they point at. A column added since the sample was written now counts as changed only when a value other than its default has been put there.
  
  Released apps lost no keys: Clinic Desk's kiosk key is staff-bound and was kept, and Point of Sale has no second key. No released update so far (Clinic Desk 0.2.0 to 0.2.1, Point of Sale 0.2.1 to 0.2.2) adds a public entry, a unique column or a column with a default either, so there is nothing to do after upgrading. One exception is a Point of Sale install first made at 0.1 and updated to 0.2. It never got the public access 0.2 added (its customers' table booking answers nobody), and 0.2's new columns came without their defaults, so a new ticket that leaves them out gets an empty `guests` or `held`. Allow the public access the next time you update the app. Set those defaults in Studio's table designer, or uninstall and install the app again.
- 4d26196: A date column now reads as `YYYY-MM-DD` text on every engine. Postgres and MySQL handed a `date` back as a JavaScript date at the server's local midnight, so its JSON spelling named the day before on a server east of UTC (`2026-08-14` read as `"2026-08-13T22:00:00.000Z"` in Berlin), and exports, API replies and anything that printed or compared it moved with the server's time zone. SQLite already answered `"2026-08-14"`; Postgres and MySQL now do too. For integrators: the REST API, the public API, webhooks, automations, exports and project code now receive a date column as `"2026-08-14"` from Postgres and MySQL where they received an ISO instant before. Code that did `new Date(value)` on it gets UTC midnight of that day, so read it as a day (split the text, or format it in UTC), not in the local zone. `timestamp`, `timestamptz`, `DATETIME` and `TIMESTAMP` columns are unchanged. Sample data added before this version still removes cleanly: a sample row is measured the way it was recorded, so only a row whose date was really changed is kept.
  
  Automations read a date column as its day too. A condition such as "within the last 3 days", "more than 7 days ago" or "in the next 2 days" on a date column compares calendar days on the server's clock, the same whether it is checked when a record changes or by a schedule's scan, on every engine; it used to compare the date as midnight UTC when a record changed, so on a server west of UTC an invoice due on the 14th counted as past from the evening of the 13th while the scan disagreed, and SQLite's scan used the UTC day. A rule watching a date "updated" column carries on where it stopped: its stored position and the records it already ran for are read as they were stored, so the first check after upgrading neither reads the day again nor runs a rule twice for the same change.
  
  The page a sign-in link opens greets the person by the first word of the name the app declares for them (its outbox recipient's `name`), and with none declared by the first text column the entry shows that is not the address. It used to read the entry's first column, so an entry listing `id` first greeted nobody, and one listing a company first greeted by the company. It never reads a number, a date, the address, a key (the entry's own, even a text one, or one naming another row) or a column the entry does not show, and it still finds the declared name after `/apps/:key/rename-tables` has moved an old install's tables to the app's prefix: a table rename now carries the new name into the app's stored outbox as well.
  
  An app installed on one connection can no longer be installed again on another. The plan for the second connection says so, naming the connection it is on, and an install sent anyway is refused `409` `APP_INSTALLED_ELSEWHERE` before anything is written. It used to move the app's record to the second database and leave the first one's tables, customer key and links serving on their own. Updating it where it is works as before.
  
  An app's email template that asks a column for a form its type does not have (`{{invoice.due_on.date}}` on a date column, which has only `{{invoice.due_on}}`, `.day_month` and `.days_since`) is refused at install and on update with `EMAIL_TEMPLATE_INVALID`, naming the template, its language and the variable. It used to install, and every message it made then failed at send with "nothing fills". Client Portal 0.2.0 has eight such variables and is now refused; 0.2.1 reads them correctly. Point of Sale and Clinic Desk are unaffected.
  
  A refusal because a row is linked from another (`lockLinked`) names that table by its own name in `details.linkedFrom`, and a child row refused for its parent's state names the parent the same way in `details.parent`, never with a schema in front (`main.`, `public.`, a MySQL database name). And a `lockLinked` link that can no longer be followed (its relation removed in Studio, its foreign key or a kept column dropped) no longer stops keeping anything without a word: nothing new may be linked through it, refused `409` `RECORD_LOCKED` with `details.unresolved: true`, until the relation is put back or the states are changed.
  
  A zip export works on a server west of UTC. Each entry is stamped with a fixed time so two exports of the same config are identical; that time was midnight UTC on 1 January 1980, which is still 1979 in the Americas, where the zip writer refused it and the export failed. The stamp is now noon on that day in the server's own time, which a zip stores the same in every time zone.
- 4d26196: Text holding the character U+0000 (often pasted in from another program, invisible on screen) is refused on every engine, from every door a row is written through: a form, a bulk edit, an import, an automation, project code and the public API. Postgres cannot store it, so a save there failed with a server error, while MySQL and SQLite kept a value no Postgres copy of the data could hold. Now it is refused before anything is sent to the database, in any column and anywhere in a JSON value, with the column named: `422` `VALIDATION_FAILED` with the field's code `invalid-character`, which the record form shows under the field, and an import reports the row. The same character in a request's path or query (an id, a search, a filter, a sort) was a server error on Postgres too, and read as something else on the other two: every API request is now refused `400` for it before anything reads it, naming the parameter (`PUBLIC_QUERY_REFUSED` with `params.parameter` on the public API). So is a request body bound for Adminium's own store (a person's name, a role, a setting, a page's title), which on a Postgres store was a server error too, naming the field; a row's values keep the column-named refusal above.
  
  A public create refused by a column's own rules now says which column and why, so a public form can mark the field instead of saying only that something was refused. `PUBLIC_WRITE_REFUSED` carries `params.column` and `params.reason` when the value was too long, not in the format the rule asks for, left empty, or held U+0000, in a column the entry lets the caller write; a change is told the same except for an empty column, and a batch adds the row's `index`. A value another row already holds, one pointing at a row that is not there, and one outside a list still name no column: those would tell a stranger what the table holds.
  
  A void invoice can let go of what it billed. A child a document's states lock may take `release: { "when": ["void"], "columns": ["time_entry_id"] }`, in a state no move leaves: while the invoice is void, its line may empty those columns and change nothing else, so the time or purchase can go on the next invoice. Before this a void invoice's line was locked for good, and so was the time it had billed. And a child may keep the row its link points at: `lockLinked: { "time_entry_id": ["hours", "date"] }` refuses a change to the time's hours while a line on an invoice that is not void bills it (`409` `RECORD_LOCKED` naming the column, on every door, an undo included), and the time's record page draws those fields read-only. A line written at the same moment as a change to the hours it copies is refused with `WRITE_CONFLICT`, to be made again, so it never bills hours the time no longer has. An app built on the Invoices & Receipts shape may add both on the columns it adds to the shape's lines.
  
  A number an email says is written in the digits of the language it is sent in, like the amounts and dates beside it: the days an invoice is late (`{{invoice.due_on.days_since}}`), the minutes a sign-in link or code works, the minutes a password reset link works, the days an invitation works, and the hours before a booking and the size of its party in a booking confirmation. An Arabic reminder read «متأخرة 47 يومًا» beside an amount in Arabic digits. English emails read exactly as before, and a code the reader types back stays in Latin digits.
  
  Someone whose roles open only an app's own screens was refused the rest of the API only when a request spelled `/api/` literally: `/%61pi/v1/roles` reached the same route past the check, answered by the route's own permission check instead. The check now goes by the route a request reaches, however it is spelled. A request body nested more than 64 levels deep is refused `400` unread.
- Updated dependencies [4d26196]
- Updated dependencies [4d26196]
- Updated dependencies [4d26196]
  - @adminium/engine@0.3.4
  - @adminium/adapter-sqlite@0.3.4
  - @adminium/adapter-postgres@0.3.4
  - @adminium/meta@0.3.4
  - @adminium/i18n@0.3.4
  - @adminium/manifest@0.3.4
  - @adminium/adapter-mysql@0.3.4
  - @adminium/llm@0.3.4
  - @adminium/schema-import@0.3.4
  - @adminium/add-on-contracts@0.3.4

## 0.3.3

### Patch Changes

- 325350b: The add-ons bundled with Adminium are now 1.0.5: on an Arabic printed copy an amount reads as it is written.
- 69ba57d: The code a shared link opens a row with is shown to the staff who read its table, even when its name reads like a secret. A studio's `share_token` holds the handover link Adminium made to be sent, but a name with `token` in it was taken for a secret and left out of every answer, admins' included: the desk could not show or copy the link, and "Make a new link" answered without the new code. Now the install says the link's column is no secret, on a table the app made, so the list, the record, a new record and the new link's answer all carry it, and a new record gets its code when it is made. A `code` rule by itself shows nothing: a code column whose name reads like a secret, with no shared link and no `secret: false`, stays one, as every code rule written before this release does. A manifest column may say `secret: true` or `secret: false` to settle the guess Adminium makes from its name, as `personal` does for personal data, but an app shows a column only on a table its install made: on a table it reuses (your `users`, with its `api_token`), a rule that would show a secret or take a personal column's mask off is skipped, the check step says so, and only a Super Admin can show the column, in Studio. A secret you set in Studio wins over an app's word, and an app may add only `secret: true` to a column of an add-on's shape. A Studio save that stops any column being a secret needs Super Admin, as turning off a personal-data mask does, and so does using a project's schema file that would. The public side never shows a code unless an entry names it: an entry or a generated endpoint that names no columns leaves codes out, and no entry or endpoint of the table, anonymous or not, may show, filter, search or order by a shared link's code. The audit log and the automation logs keep `[code]` (or `[new code]`) where a code was, neither the assistant nor an AI-assist prompt's sampling ever reads one, and "Make a new link" answers with the new code only to someone who may read the table. A column renamed from a secret-looking name to a harmless one stays secret. No rule copies a secret, personal data or a shared link's code into a column where it is not kept the same way: a `copy`, a stamp that copies a column of its row, or a formula reading one, is refused in the manifest and in Studio, and skipped (saying why) by an install. A shared link's code is never copied at all. An automation on a deleted row acts on the row as it was, while its log keeps `[code]` and masked values as before.
- 1e00e94: A column can be required only for some values of another column of its row: `"requiredWhen": { "column": "kind", "in": ["away"] }` asks for `person_id` on an away event and not on one in the office. A create or an update that leaves the column empty while the other column holds one of the values is refused on every door (a form, a bulk edit, an import, an automation, an outbox's change) with 422 `VALIDATION_FAILED` and the code `required` on the column, and on the public API with its one refusal. Moving the other column to one of the values over an empty column is refused too. A create that leaves the other column out is judged by that column's database default. A yes is a yes in any spelling (`on`, `y`, ` true`, `1`), and on MySQL a text value is compared as MySQL compares it (`AWAY ` is `away`). An edit that changes neither column is not judged, so a row kept from before the rule can still be edited, in the record form too. Two people changing the same row at once cannot together leave it breaking the rule: the second write is refused. Studio refuses the rule beside `required`, on a column Adminium fills, or with a value the other column's own list does not have, as the manifest does, and a yes or a no for a number column on Postgres or MySQL. A number written to a number column there stays a number, whatever a rule lists. The record form marks the field required as soon as the other column holds one of the values, including a yes read back as `1`.
- 69ba57d: A sample row or an imported row that leaves a `code` column empty now gets a code, made the same way as when a person creates the row. Sample data brought in `share_token: null`, so a sample project's handover link opened nothing. A code the sample or the import brings is still kept, and an undo still puts back an empty one as it was, except the code a shared link opens a row with: a sample always gets a new one, since the code printed in the app's package would open the same sample page on every install.
- 1e00e94: A formula can count the hours between two moments of its row: `{ "hoursBetween": ["started_at", "stopped_at"] }` works a time entry out as 2.50 for 09:15 to 11:45, rounded to the column's places, on Postgres, MySQL and SQLite. The hours are the time that really passed: a time kept without a zone is read on the server's clock, so the night the clocks change counts an hour less or more. A stop stamped `now`, and a time sent without a zone for a column that keeps one, are counted as the moment that is stored. On SQLite a start filled by `unixepoch()`, and a text with its zone after a space, are read as the moments they are. An empty start or stop, a day the calendar does not have (30 February), or a stop before its start, leaves the hours empty rather than wrong. Hours the column cannot hold are refused with 422 `VALIDATION_FAILED`, the code `out-of-range` on the moments they are counted from, on every engine; so is any formula whose result its column cannot hold.
- 69ba57d: A manifest is refused when a column the outbox gives to Adminium (its status, sent time, error, skip reason, approver or effect columns) also has a rule that decides its value, such as a stamp of who approved, or one that refuses a value (allowed values, a validation, required, a date bound). The install used to accept it, and then every message the desk made was refused with "approved_by is written by Adminium", or stuck when Adminium's own write was refused. The address and the language the outbox writes when it looks them up take no rule that decides them, nor allowed values or required; a validation of an address a person types is still fine. Nor may another column's rule read one of them where the read could refuse Adminium's write: a note required once a message is sent, a formula worked out from when it went, or a date kept after it. The refusal names the column and the rule, and a Studio save refuses the same rules on an installed outbox's columns. Adminium's own writes to its outbox are never held to a column required only for some values, so such a rule, however it got there, never stops a message.
- 69ba57d: An app's email is no longer sent with a `{{…}}` placeholder in it. A template that named a value nothing fills (a secret column, a personal column of a linked row, a link the message does not have, a misspelt name) went out with the placeholder printed as written, so a client could get "Open the handover: …#{{project.share_token}}". Such a message is now marked failed, and its error names the variable, for example "Not sent: nothing fills {{project.share_token}}". The template checked is the one sent, and `recipient.name` and `recipient.first_name` are always filled, empty when the client has no name on file, so a greeting never stops a message. The code a shared link opens a row with (a handover link's) goes only to the person it belongs to: to the address their own row keeps, from a row that is theirs or links to them by the link that names them (a project's client, never the client who referred them). A message a desk addressed by hand to another address, or one linking one client and another client's project, is failed with a sentence saying so. Any other code, such as a booking's reference, is printed wherever the message goes: a receipt sent to an address the desk typed, or to someone with no email on file, carries its reference. A desk may link a message only to rows it can read, and so may the person whose import makes one; so, too, whoever queues a held or failed message to go. Adminium's own emails and test sends are unchanged.
- 22f5722: A time written to a column that keeps a zone (a Postgres `timestamptz`, a MySQL `TIMESTAMP`) now keeps its zone for the whole write, on every engine: a `now` stamp or fill is the instant itself, and MySQL's UTC wall time is spelled only as the value reaches the database. A time sent without a zone for such a column is read on the Adminium server's clock — the clock Adminium already keeps zone-less times on — rather than in whatever zone the database's session was in: on Postgres that zone was never set by Adminium, and on MySQL it was UTC. Stamps, date bounds, slot and booking guards, and formulas all read the moment that is stored, and a filter on such a column with a time sent without a zone reads it on the same clock.
  
  A `default: "now"` in an app's manifest is filled by Adminium on every create, on every engine. On MySQL the table gets no database default for it any more (nor does a timestamp given "the current date and time" in Studio): the column is a `DATETIME` kept on the server's clock, and the database, its session in UTC, filled UTC's wall time instead — hours off wherever the server is not in UTC. A row written to such a table outside Adminium that leaves the column out now gets nothing there: it stays empty, or is refused if the column may not be empty. Adminium also fills a MySQL `DATETIME` whose database default is `CURRENT_TIMESTAMP` (one made before this, or one of your own) on its own creates, with the Adminium server's own time. Before, the database filled it, and since Adminium's session is in UTC it filled UTC's time. So on a server that is not in UTC, a row Adminium makes now holds a different time from a row another program writes to the same column, which the database still stamps in UTC. Adding a required time given "the current date and time" to a MySQL table that has rows adds the column empty, gives every row already there the server's current time, and then makes the column required: the review shows the two steps and says the rows are filled.
  
  A yes or a no is stored as the answer it names on every engine (SQLite used to keep `on` or ` true` as text), and `y` and `n` are read as Postgres reads them. Renaming a column in Studio now also renames it inside the rules of its table that read it: a `requiredWhen`, a `copy`'s link, a `notBefore` date, a formula. A public batch update reads the row through the caller's scope whenever a rule needs it, so a refusal never tells a stranger what a row they cannot see holds.
- Updated dependencies [69ba57d]
- Updated dependencies [1e00e94]
- Updated dependencies [1e00e94]
- Updated dependencies [69ba57d]
- Updated dependencies [22f5722]
  - @adminium/manifest@0.3.3
  - @adminium/meta@0.3.3
  - @adminium/i18n@0.3.3
  - @adminium/engine@0.3.3
  - @adminium/llm@0.3.3
  - @adminium/adapter-mysql@0.3.3
  - @adminium/adapter-postgres@0.3.3
  - @adminium/adapter-sqlite@0.3.3
  - @adminium/schema-import@0.3.3
  - @adminium/add-on-contracts@0.3.3

## 0.3.2

### Patch Changes

- ba84748: Connecting an add-on to an app that is already installed now switches on the app's documents that add-on draws straight away. Before, an app that only suggests the add-on (a clinic's receipt for the insurer, printed by Invoices & Receipts) said the document was off until the app was updated again. This covers connecting the add-on from its page or the app's add-ons card, installing it onto the app, and switching it back on for the app. Only the documents that need that add-on are made, and only those missing: a document profile you renamed or remapped stays as you left it, one you deleted is not brought back by connecting some other add-on, and nothing is ever removed on the way. An app update no longer removes the app's document profiles when its tables cannot be read at that moment. Switching the add-on off for the app turns the document off again, as before, and now also on the general render route and in an automation step, not only on the app's own screen. An app update that changes nothing about a document, or connecting an add-on again, no longer makes the next print of an unchanged row a new document with a new number.
- 8bbbb08: The add-ons that come bundled with Adminium are now 1.0.4: Invoices & Receipts with its invoice and quote shapes, statements, reminders and receipts that say what the money was for (a visit's date, who attended, a reference, a till's itemised lines), Holiday Calendars for the Client Portal, Barcode Labels for Point of Sale with a label count, and every add-on's app ranges for the versions that ship.
- ba84748: An app's document can leave rows out of a list it prints. A `collection` in a document mapping takes `where` (keep only the rows whose column holds one of the values) and `unless` (leave out a row whose column is true or set), the same words a statement's sources use, so a till receipt can skip voided lines with `"unless": "voided"`. Both must name a column of the listed table, or the manifest is refused.
- ba84748: Printing a document that exists only as HTML — a receipt in Arabic, Chinese or another script the PDF cannot draw — now opens it in the tab, ready for the browser's print dialog, instead of downloading an `.html` file. The page is shown sandboxed: its own styles and inline images draw, and it can run no script and load nothing. Downloading a document is unchanged.
  
  A document that exists as a PDF prints as its PDF, served the way the download serves it, without the sandbox a PDF viewer may not open in. The file name an add-on gives a document is cleaned before it reaches the download: line breaks, quotes and other control characters are dropped, and the full name is sent for browsers that read it.
- ba84748: An app's staff screen can send values for the slots its app lets a request fill when it asks for a document, so a label sheet can print as many labels as the screen asks for: `POST /api/v1/apps/<key>/documents/render` takes `values`, by slot id, and a document entry in the manifest lists the slots a request may fill in `requestValues` (up to 8, each one it does not map). Only those are taken: a slot the entry does not list, one that reads a column, one the add-on fills itself (the date, the number, the currency), one that holds money, a percentage, an address or a date, one the document's own typed values fill, or a value the slot cannot hold is refused with 400 and names the slot, and nothing is drawn. An app that lists a slot its add-on keeps for itself is refused at install. A document drawn with values names the slots they filled, is never emailed on its own (someone settles it, as with a customer's own request), and a later print of the same row takes nothing from it. The same values give back the same document; different ones draw it again.
- a038c9a: Removing an index in Studio drops that index by its own name on every database. It used to guess a name, so the drop failed on any index Adminium had not named itself.
- ba8a4f2: MySQL `TIMESTAMP` columns hold the right instant whatever zone the database server or Adminium runs in. Writing a date and time to one through the API or a form no longer fails, and "still ahead", time windows, "from today", filters, reminders and an app email's due and sent times compare against the right hour. Values read back are no longer shifted, and an undo puts back the time it read. Adminium's connections to MySQL and MariaDB now run their session in UTC, so `NOW()`, `CURRENT_TIMESTAMP` and triggers inside Adminium's own statements run in UTC too. A `DATETIME` column that defaults to `CURRENT_TIMESTAMP` or updates on `CURRENT_TIMESTAMP` gets the UTC time for rows Adminium writes. `{"$generate":"now"}` in a public scope writes this server's clock into a column with no zone, the way a column rule's `now` does.
- 2a3e2e3: Two public keys on one database can no longer be set up so that a person signed in on both changes where their own row points through one key and reads another person's rows through the other. Where one key reads rows by a column of their parent (a proposal naming its terms), a key, endpoint, scope or app install that would let another key write that column is refused and says which key and column. Server keys, which no person holds, are not affected.
- e1742aa: On SQLite, a change that has to rebuild a table with a unique column no longer fails with "object name reserved for internal use". An app update that adds a column or a choice value to such a table now goes through, and the column stays unique afterwards. Turning "Unique" off in the table designer now really lets duplicates in; before, the rebuild put the unique back and said the change was applied. A rebuild now puts a partial unique index (`WHERE deleted_at IS NULL`) and an index on an expression back as they were, and refuses, naming the column or the index, rather than quietly lose a column's collation (`COLLATE NOCASE`), a unique's `ON CONFLICT` rule, or a partial index on a column the change drops.
- Updated dependencies [ba84748]
- Updated dependencies [ba84748]
- Updated dependencies [a038c9a]
- Updated dependencies [ba8a4f2]
- Updated dependencies [2a3e2e3]
- Updated dependencies [e1742aa]
- Updated dependencies [e9b4473]
  - @adminium/manifest@0.3.2
  - @adminium/meta@0.3.2
  - @adminium/engine@0.3.2
  - @adminium/adapter-mysql@0.3.2
  - @adminium/adapter-postgres@0.3.2
  - @adminium/adapter-sqlite@0.3.2
  - @adminium/llm@0.3.2
  - @adminium/schema-import@0.3.2
  - @adminium/add-on-contracts@0.3.2
  - @adminium/i18n@0.3.2

## 0.3.1

### Patch Changes

- e874d0f: An app's own staff screen can ask for a document of a row it can read (`POST /apps/:key/documents/render`), a staff statement takes its period, and an app ships document profiles for its own tables — made only while the add-on that draws them is attached.
- d370990: An app can require or suggest add-ons: installing it installs or connects them first, an add-on an app needs cannot be removed or switched off, and an app's role may be given one add-on's settings.
- b417b26: A document slot left empty takes the default its add-on declares: the day the document is made on the venue's clock, the connection's currency, or the number it prints. A draft invoice with no issue date yet now draws instead of failing as unmapped, a document drawn again keeps the day it was first made, and a statement is issued on the day it is drawn. An empty number column prints as empty, not 0.
- d332dda: A document's states hold on every write (moves, requirements, roles, locks, child rows, no-delete, dates that only move later); a payment's date may be bounded by today and by its invoice (`notAfter`, `notBefore`); an accepted document is sealed with a fingerprint; a hook may make its judgement part of the update (`expect`).
- d597a6f: An app's clients can list and draw the documents of their own rows — invoices, quotes and statements with a running balance — each printed with its number, its currency's decimals and the letterhead's tax number, payment details and footer.
- 2fc9acf: Documents hold to what a person may read. A signed-in client now lists, opens and draws the documents of rows they reach through a parent (a payment's receipt under their own invoice), and never those under anyone else's. On the staff side, every door that shows or draws a statement asks read on the invoices and payments it lists, and a linked row's table is asked even where an older mapping does not name it.
- 6b59baf: Formula columns are worked out on every write, in the row's currency's decimals, and a document's totals settle before the formulas that read them and the balance; gapless numbers are taken inside each create's own transaction on all three engines, never repeat or skip, and a numbered row cannot be undone away.
- fe3b7a5: An app's emails can wait for a person: reminders are made held and due on their day, a later one overtakes the earlier ones, paying or voiding drops them, and a person approves, edits, sends early or skips each; a sent email can change its row, and an email can name a setting's address, a sign-in link and the desk's own address.
- 7426bc4: An app's manifest can now describe what an invoicing app needs, and Adminium
  stores it with the app's other rules.
  
  - **Worked-out values.** A column may say `rules.formula`: a line's amount
    from its quantity, rate and discount, a document's tax and total. The
    arithmetic is exact — never through a floating-point number — and rounds
    once, to the column's new `scale` (0–4 decimal places, or `"currency"`:
    the decimals of the row's own currency, so a JPY total has none and a KWD
    total three).
  - **Numbers without gaps.** `sequence.gapless` numbers rows with no gaps and
    none repeated, optionally per parent row (`scope`) and from a setting
    (`startSetting`); `rules.format` writes the number with its prefix
    (`INV-2042`).
  - **Fills from elsewhere.** `rules.default.from` fills a value on create from
    the connection's currency, a column of the app's settings row, or a setting
    of an add-on the app requires.
  - **States.** A table may declare `states`: the moves between them, what
    stays open once a row is locked, child tables tied to its state, and when a
    row may never be deleted.
  - **More stamps.** Today's date on the venue's calendar, the signed-in
    person's own details, a date so many days after another, and a fingerprint
    of the row and its lines. A stamp may also be written when a column is
    first filled.
  - **Add-ons an app needs.** `addOns` lists the add-ons an app requires or
    suggests, and the features that need them; `documents` lists the document
    profiles an app ships for its own tables. An add-on may define `shapes`
    that apps build their tables on (`builtOn`).
  - **Public access.** New claim kinds (a sign-in link emailed to the address,
    and a share link by token), `visibleWith` for child rows that are only as
    visible as their parent, `files` and `documents` a signed-in person may
    open, and conditions that a value is still empty (`null`) or a date is
    today or later (`from-today`).
  - **Held emails.** An app's outbox may hold what it produces until someone
    approves it, date it for later, let a later reminder overtake an earlier
    one, drop reminders that are no longer needed, and change a linked row once
    an email has gone.
  
  The validator now also returns `warnings` beside its issues: advice that
  never refuses a manifest. The first says when a column will be required at
  install because it is neither nullable nor given a default.
  
  Uploading an add-on built for a newer Adminium now says which version it
  needs, instead of refusing its manifest as not valid. An add-on's `attaches`
  range may use any semver range, such as `>=0.2.0`.
  
  The column inspector in Studio describes each of these rules in words.
- b1e2d35: A page link's filters can count days from today (`gte:today-30`) and compare a time to now (`before:now`), and every list template — inbox, master-detail, directory, board, calendar, scheduler, files and logs — applies them and shows them as chips.
- 85e813a: A few more words an app's manifest may use:
  
  - `rules.normalize`: a text value stored trimmed (`trim`), or trimmed and in
    lower case (`email`), whoever writes it — so an address kept unique and a
    person signing in with it agree on every database.
  - A stamp may copy another column of the same row as it stands when the stamp
    is written (`{copy: <column>}`), and a `byOrigin` stamp may leave staff
    their own choice by naming only the public side's value.
  - A public entry's `writableWhen` may say a date is `before-today`.
  - An app may ship up to 32 email templates.
- ad4e4fc: An app's email can carry a document: a template's `attach` draws (or reuses) the linked row's document and attaches the PDF, or the print copy where the text is not Latin; a message whose document cannot be drawn fails with the reason and is never sent without it.
- 36b94b6: An app's outbox sends only what it made or a person approved. A message an import or an undo brings back waiting to go now waits for a person (held, or failed to queue again) instead of going by itself; one approved with no day worked out goes at once instead of never; and a batched message is dropped or overtaken like any other while its window is open. A batch takes its window as its due, so a manifest may no longer give it another.
- ba9e337: A message row an app's sample data brings in is never sent, whatever address it carries.
- 9733a1c: A dashboard card's window can reach forward ("due today or later"), a page link can carry filters the list applies and shows as chips, a page can link to its app's staff screens, and KPI cards gain seven icons.
- 8b52535: An app's public door may ask that a date be before today (`writableWhen: 'before-today'`), an out-of-date offer that may be asked about again. It applies to a date column only, a day stored as a number never counts as past, and the door may not write that date itself. A door that only reads no longer counts as writing the link a child row is read by.
- 8b52535: Public access holds tighter: a column a claim reaches through (`claim.via`) can no longer be made writable, and a signed-in create fills it from the session, so a caller cannot file a row under someone else. A table named with or without its schema is now one table to the rule that keeps a child's link unwritable.
- 94b24f9: An app's clients can sign in by an emailed link, open a row shared by a link's code, read rows only as far as their parent is theirs, and download their own private files; the public client gains the link, shared-link, file, documents and add-on settings calls.
- f8af340: The record page draws a locked row read-only and hides Delete where the row cannot be deleted; Studio keeps and shows a date's bounds; reminders are dated by an add-on's default ladder until one is saved.
- a68cde7: Sample rows that copy a total an earlier table keeps (a stage invoice copying its quote's subtotal) now read it settled, instead of loading at nothing.
- 47cd78c: Sample data can date a row by a day of a month (`{"@month": -2, "@dom": 14}`), so history counted in calendar months keeps its shape whatever day it is added on.
- eb78d63: A sample row can say `"@onlyIfEmpty": true` — an app's own settings row is added only when the operator has none, and never stops the add or takes theirs over.
- 4ca20c3: An app's table can be built on an add-on's shape: the install checks it against the installed add-on's pinned shape (409 SHAPE_MISMATCH naming the column), records which columns the shape owns, and the column inspector marks the shape's rules as set by the add-on and asks before one is switched off — after which it stays the operator's.
- Updated dependencies [d370990]
- Updated dependencies [3788045]
- Updated dependencies [c440bee]
- Updated dependencies [d332dda]
- Updated dependencies [d597a6f]
- Updated dependencies [7426bc4]
- Updated dependencies [b1e2d35]
- Updated dependencies [85e813a]
- Updated dependencies [5310571]
- Updated dependencies [36b94b6]
- Updated dependencies [9733a1c]
- Updated dependencies [709f318]
- Updated dependencies [94b24f9]
- Updated dependencies [f8af340]
- Updated dependencies [64f6162]
- Updated dependencies [47cd78c]
- Updated dependencies [eb78d63]
- Updated dependencies [c519311]
- Updated dependencies [4ca20c3]
  - @adminium/meta@0.3.1
  - @adminium/i18n@0.3.1
  - @adminium/add-on-contracts@0.3.1
  - @adminium/manifest@0.3.1
  - @adminium/engine@0.3.1
  - @adminium/llm@0.3.1
  - @adminium/adapter-mysql@0.3.1
  - @adminium/adapter-postgres@0.3.1
  - @adminium/adapter-sqlite@0.3.1
  - @adminium/schema-import@0.3.1

## 0.3.0

### Minor Changes

- 4448b09: **0.3.0 — add-ons own pages, and 0.2.10 through 0.2.12 are withdrawn.**
  
  The three releases between 0.2.9 and this one were cut as patches while a much
  larger change was still landing, and each shipped a partial version of it. The
  worst of them, 0.2.12, removed the invoices screen and bundled an add-on that
  could not yet render its replacement. They have been unpublished. **0.2.9 is the
  stable line**, and this release candidate is the whole change rather than a
  fraction of it — everything those three releases described is in here.
  
  What this release is:
  
  - **An add-on can own a dashboard page.** A page declares a `ref`, the client
    bundle that renders it, and where it would like to sit in the navigation — a
    built-in group, or one the add-on brings with it. The host mounts it at
    `/add-ons/<key>/<ref>`, gives it a rail row, and publishes a versioned runtime
    for it to render against. Add-ons register their own message catalogues, so a
    page speaks the operator's language rather than falling back to English.
  
  - **Invoices left the engine and became that add-on's page.** Ninety-seven
    files, eight locale catalogues and the end-to-end specs moved out. **The
    documents did not move** — same rows, same meta table, same routes; only the
    screen that opens them arrives differently. A workspace with invoice rows has
    the add-on adopted for it on the first boot after upgrading, with nobody
    present and nothing to click.
  
  - **A page assistant that drafts in the page's own format.** The pages that
    build documents read the page you opened it from and the connection's
    readable tables through grant-checked tools, draft in that page's document
    format, and preview with that page's own renderer. It saves nothing until an
    operator enables actions and confirms, and the confirmation leaves an audit
    row.
  
  - **A project folder developers can open, edit and commit.** The generated app
    becomes a directory on disk you can put under version control, rather than
    something that only exists inside the instance.
  
  - **Designed create dialogs, column rules, filters and line items.** The create
    path across the product now matches the comps it was designed from.
  
  - **An installed app or add-on survives a deploy that empties the data
    directory.** On a container without a volume, every deploy used to lose every
    package that the image did not happen to bundle at exactly the installed
    version. When a storage destination is configured, Adminium now keeps a copy
    of each installed package there and stages it back at boot.
  
  Also in here: trusted proxies are configured explicitly rather than by hop
  count, email links resolve against a configured public origin, and a revoked
  role grant is no longer re-granted by the next boot's seed backfill.
  
  This is a release candidate. It publishes under the `next` dist-tag, so
  `npx @adminiumjs/adminium` still installs the stable line; reach it with
  `@adminiumjs/adminium@next`.

### Patch Changes

- 64a1f12: **Apps send their own emails, and the log is a table you can read.**
  
  An app declares an outbox: its own table where every email is a row, the templates it ships (in
  every language it speaks), and what queues one — a row created, a column changed to a value, or a
  reminder a number of hours before a moment, at each person's chosen lead. Adminium sends them in
  the person's language, on the venue's clock and in its currency, and writes `sent`, `failed` or
  `skipped` with the reason on each row; a message that cannot be delivered after every try turns
  the row `failed`, and the desk can queue it again. Sample data, imports and undo never send mail,
  example addresses are never mailed, and a template given an HTML block is not sent. Templates are
  installed as the app's; an operator's edit is kept across updates. A column that holds nothing
  reads as empty, so a paragraph holding only an optional value is left out instead of printing its
  placeholder.
- d3a8058: **An app's own roles can see personal data where their work needs it, and an edit can be limited to some columns.**
  
  Personal columns (a patient's mobile, email, address, an allergy note) used to be shown in clear
  only to people who manage database connections, so an app's staff roles read them as empty and a
  clinic's reception could not ring anyone. A new table permission, `read_pii`, shows one table's
  personal columns: an app grants it as `table:@patients:read_pii`, and **People → Roles &
  permissions** has a **See personal data in records** row that grants it on every table. The table
  asked about is the one the value lives in, so a lookup from appointments to a patient's mobile
  needs it on patients. It applies to lists, single records, lookups, measures, dashboard cards,
  record pages and exports. A `*` action never includes it, so no existing role gains it. Live
  updates stay masked for everyone, and the public API is unchanged.
  
  An app role can limit what its edit permission on a table may change: `limits` on the role, per
  table, with `writable` columns and `writableValues`, the names public access uses. A clinician
  may move a visit from roomed to ready and nothing else; anything outside the limit is refused
  `403` `COLUMN_FORBIDDEN`, naming the column and the value. It covers editing one record, many at
  once, and rows edited from another record's form. Someone who also holds a role with an
  unlimited edit on the table, an Admin or Super Admin, is not limited. Saving the role in the
  permissions matrix keeps its limits, and an app update writes the new version's.
- 64a1f12: **Apps can take bookings against people's hours, not just seats per slot.**
  
  A table may carry a booking rule: the practice's opening hours and breaks, each person's own hours,
  closures (for everyone or one person), how many days ahead and how much notice, the slot grid, and
  which kinds of visit each person offers. Every write — a guest's, the desk's, an import's — is held
  to it on the venue's clock, and two people booking the last time at once get one booking. "Anyone"
  picks the first person free in the app's order. Availability answers free or full per time, and a
  strip of days open, full or closed; a person moving their own visit is not blocked by it
  (`exclude`). A cancellation inside the notice window is flagged on the row, and a guest cannot move
  a visit that late. `@adminium/public-client` gains `bookingTimes()` and `bookingDays()`.
- d3a8058: **Calendar pages plot by the right columns and open the page's own form; a few app fixes.**
  
  - A calendar opens on the month today falls in, and its day list on today. It used to open on a
    fixed month from the demo data, or on the month most rows were in.
  - An app can name a calendar's columns in its page's `config.calendar` (`start`, `end`, `title`,
    which may read through a foreign key such as `patient_id.name`, and `category`). Without it, a
    table with a booking rule is plotted by the booking's start instead of the first date in the
    table. On a page with a form, **Add event** and a click on an empty day open that form, with the
    day filled in.
  - KPI cards on calendar, scheduler, board, queue, log and directory pages read money in the
    connection's currency, as dashboard cards already did.
  - A link table with its own `id` and two foreign keys counts as a link between the two tables, so
    a chips field over it ("Visit types they do") reads and saves its rows. A form field may name
    the link table. A designed field that cannot be shown now says so in the form, and the install
    report and the server log name a field the install could not bind.
  - A create replies with the row as stored, its totals and balance included. It used to reply
    before they were added up, so a new visit showed no balance.
  - An app's email with no address on the row goes to the person the row links (or a first visit's
    own address), and the address is written into the row. A recipient whose language is not one of
    Adminium's gets the nearest template, with dates and times written their own way: `en-GB`
    reads "09:30".
- 64a1f12: **Columns Adminium fills in: stamps, balances, unique values and relative filters.**
  
  - A **stamp** writes the time, or who did it, when a row is made or a column changes to a value
    ("checked in at", "cancelled by"); a guest's write can stamp something else than the staff's.
  - A total can count only some child rows (`where`) and keep a **balance** (a fee less payments and
    write-offs). With **`cap`**, a change that would take a balance below zero is refused with
    `BALANCE_EXCEEDED`; a payment taken while another is being written waits for it.
  - A column can be **unique**, enforced by the database under the real table's name.
  - Public endpoints can filter on the venue's **today** or the days from today, allow a column only
    certain values, and change a row only while it is in a given state or still ahead.
  
  Studio's column inspector shows each of these rules.
- d3a8058: The Roles & permissions editor's messages leave the eagerly bundled `common`
  catalogue for a deferred `roles` namespace, which `/settings/roles` loads
  before it renders.
  
  `common` ships in every user's first load, so its 76 `roles.*` keys were paid
  for on every route by every user, for one lazy admin screen behind a permission
  the built-in Admin does not hold. Moving them is what makes room for the new
  strings in this release without raising the entry-chunk budget.
  
  **Operators with customised translations:** meta migration `0043` re-files
  overrides written against the old `common:roles.*` addresses under `roles:`.
  Every key moved, so nothing is copied or left behind.
- 64a1f12: **An app can have a second key for a kiosk, bound to a signed-in staff member.**
  
  A kiosk's key is served only to the screen of a staff member holding the app's kiosk role (a
  screens-only role with no data), and answers only beside that sign-in, from the same page, with
  its CSRF token on writes, and on the app's own staff host when one is mapped. The app switches it
  off from its settings row (`PUBLIC_KEY_OFF`); it stops with the staff side. Sessions found at a
  kiosk last three minutes, ask no proof of work, and count per screen. An app update rebinds it,
  revokes it when the app drops it, and never re-makes one an operator revoked. The API keys page
  marks it "Staff screen only".
  
  Also fixed: a staff member signed in on the same browser no longer breaks an app's public pages
  (the public API's requests are the key's, not the cookie's), and a screens-only person may call the
  public API.
  
  An app's staff screens also learn what the signed-in person may do: the staff config carries
  `access`, their read / create / update / delete on each of the app's tables and the app's roles
  they hold, so a screen can leave out a button whose write the server would refuse.
  
  A check-in can wait for its time: `writableWhen` takes a window on a time,
  `{starts_at: {within: 60}}`, meaning no more than 60 minutes ahead (a late arrival always
  passes). An earlier change is refused `409` `PUBLIC_TOO_EARLY` with the row's time and when the
  window opens (`params.at`, `params.from`), and only when the row is the caller's own and nothing
  but the window stood in the way; every other miss is still `404`. The public client reads them as
  `error.tooEarly`.
- 64a1f12: **Dashboard cards speak the page's language and lead somewhere.**
  
  - A KPI card with a link is one button that opens it; nine new icons for front-desk cards.
  - A chart grouped by a link names each group by the row it points at ("Dr Rao", not 7), under
    your read and masking; a choice column's groups and record-list cells use its labels.
  - Money cards use the connection's currency unless they name their own.
  - A dashboard can end its day controls with one link ("Open the desk").
  - Card titles can carry translations, picked by the page's language.
  - A choice column's value labels an app ships in several languages are read in each person's own:
    a status pill, a chart legend and a form's choices say "Wartend" to a German reader and
    "Waiting" to an English one. A card that lists its own columns takes them from the answer too.
    Labels installed before stay as they were until the app is updated. A page's list, record,
    master-detail, queue and calendar say them too, as do the words of an inline list of allowed
    values in the form, the filters and the list; a page that names its own words keeps them.
- 64a1f12: **An app's guests can find themselves, prove it by email, and see only their own rows.**
  
  - An app declares one **identity** per key (a patient found by mobile and date of birth); its other
    endpoints open that person's own rows, at the level each asks: found (`lookup`) or proved by a
    six-digit **code emailed** to them (`verified`). Codes last 10 minutes and take 5 tries; the
    requests and wrong tries are limited per session and per person; a person locked out by wrong
    tries is shown to the desk, which can lift it (`GET`/`DELETE
    /api/v1/data/:connectionId/:table/:recordId/claim-lock`). A person with a fresh code may change
    their address; the old address is told, and every session of theirs ends.
  - A signed-in person may hold only so many open rows (`PUBLIC_LIMIT_REACHED`), and a create can say
    where the new row stands (a waiting-list place).
  - A **human check** (a small proof of work) can guard a stranger's create and every claim.
  - A stranger's create can be limited per phone number or address a day and per key an hour, with
    names held to plain text.
  - Writes can be switched off from the app's settings row (`PUBLIC_SWITCHED_OFF`).
  - Email sign-in codes sent through an app's own key are signed with the app's name for its venue.
  - The notice to an old address after a change of email gives the practice's number to ring, when
    the app's outbox names a `phone` column of its settings row (`outbox.settings.phone`, a `text`
    column) and the row holds one; otherwise it still says to get in touch.
  
  `@adminium/public-client` gains `requestCode()`, `verifyCode()`, `session()`, `solveChallenge()`
  with a `humanCheck` option that answers the server, `createWithRank()`, and the new error codes.
- 64a1f12: **Sample data that follows the clock.**
  
  Sample rows can land on working days (`@workdays`), name a calendar day in the venue's zone, take
  a different status depending on whether their time has passed (`@byClock`), or be left out
  (`@skip`). Totals are settled after the load, so sample fees, payments and balances agree.
  
  A sample row that would repeat a unique value one of the operator's own records already holds (a
  weekday's opening hours, say) now stops the add with `SAMPLE_ROW_CLASH`, naming the table, the
  column and the value, instead of the database's own error. Nothing of the add is kept.
- 64a1f12: **Fixed: times on a venue-local column no longer shift by the server's time zone.**
  
  A booking saved from the dashboard, and a sample time, on a column read on the venue's clock
  landed off by the difference between the server's zone and the venue's on SQLite and MySQL. Both
  now keep the time the person chose.
- 5b4dbff: **Two people saving the same thing at once no longer see "Something went wrong".**
  
  When the database gives up one of two writes that wanted the same rows (a Postgres deadlock or
  serialization failure, a MySQL deadlock or lock wait timeout, a busy SQLite file), the write is
  answered with **409 `WRITE_CONFLICT`** and `details.retry: true` instead of a 500: "Someone else
  changed this at the same moment. Try again." This includes a conflict raised while holding a
  parent's balance, a booking lock, or at commit. Public API callers still get the usual opaque
  refusal.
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
- ab31a89: **Apps can ask for public access for their guests, and staff sign in on the app's own address.**
  
  At install you see — and may untick — what an app's guests will be able to do (allowing it needs
  **Manage API keys**): which tables
  they read or write, through which methods and fields. Adminium makes the app its own browser
  key and endpoints; the key cannot be widened to unsafe methods. Availability endpoints answer
  "free" or "full" per time and nothing more; two guests booking the last seats at once get one
  confirmation and one "full". A guest finds their own booking by its code and mobile number (the
  number compared by its digits, however it was typed). Public replies give times as instants, so
  a guest in another time zone sees the venue's time. `@adminium/public-client` gains
  `availability()`, `fromTenantLocal()` and the new error codes (`PUBLIC_SLOT_FULL`,
  `PUBLIC_SLOT_BUSY`, `PUBLIC_TOO_LATE`, `APP_DISABLED`, `SURFACE_OFF`).
  
  On a domain mapped to an app's staff screens, the sign-in page is the venue's: its name and the
  app's, and "Opening <app>…" while the app loads. A first visit in a right-to-left language is laid
  out right to left before anyone signs in.
- ab31a89: **Apps can ship sample data you add and remove in one step.**
  
  An app that ships sample data offers it on its settings page (and, unticked, when you install
  it). Adding works after your own records: a code or sequence number your table already holds is
  left for the app's own rules to fill. While it is loaded, the app's pages say so. Removing it
  lists the sample rows you changed or that other records use and keeps them by default — kept
  rows become yours — and removes the rest; afterwards you can add it again. Images go to the
  Files library.
- ab31a89: **Each installed app has its own settings page, sidebar section and place in the command palette.**
  
  **Studio → Hosted apps → <app>** shows the app's sets of screens — staff and customer, each
  switched on or off, and whether the staff screens live inside the dashboard or on their own
  address — with their addresses and domains; its business type; and **Disable**, **Update** and
  **Uninstall**. Disabling hides the app everywhere and stops its endpoints without deleting
  anything. Extra instances — the same app on another database, at `/apps/<key>/<slug>/staff/` —
  are set on **Hosted apps**.
  
  The app's pages sit in its own sidebar section under its name and version. The command palette
  finds the app's pages and its staff screens — also those of an app that opens on its own
  address, and each extra instance — and opens them where they live.
  
  A customer domain serves only the app's own pages and `/api/v1/public/*`. A browser that asks it
  for anything else gets a plain "Page not found" page in the reader's language (API calls keep
  the JSON envelope); a switched-off side gets "not available" (503); someone signed in without
  access to the staff screens gets "This account can't open <app>" with a sign-out.
- ae41762: **Uninstalling an app now removes its domains and placement. An install now
  names a leftover table that belongs to a different app.**
  
  Uninstall removed the app's row and its bytes, but left its entries in
  `surfaces.domains` and `surfaces.apps` in place. The domains editor validates
  the whole map on every save. So one host still mapped to the removed app
  refused every later save with `unknown_surface`, including the save that
  maps that host to the app installed in its place. The only fix was editing
  the settings row by hand. Uninstall now drops every host mapped to the app,
  plus its placement, name, connection and instances, and lists the removed
  hosts in the `app.uninstalled` audit row.
  
  Installing an app over a same-named table from another app was refused as
  `COLUMNS_REQUIRED`, which suggested adding the missing columns. Adding them
  could not help: a client-portal `payments` table requires `invoice_id`, which
  the point-of-sale app never writes, so every payment it saved would still be
  refused. The planner now raises a `FOREIGN_TABLE` problem for an app when a
  reused table has a NOT NULL column with no default that the app does not
  declare. The problem names the column and says the table may belong to
  another app. Add-ons are exempt, because they reuse their host's tables.
- a795485: **A choice column an app update adds keeps its list of allowed values.**
  
  When a new version of an app added a choice column (a pickup stage, say) to a table the app already
  had, the column arrived as plain text and accepted any value. Adminium now keeps the app's list for
  it, so a value that is not on the list is refused on every write, as it is for a column the install
  created.
- a795485: **An app update can add a link to a table it already has.**
  
  A new version of an app that adds an optional link column to one of its existing tables (an order
  pointing at a customer, say) used to be refused with "cannot be added to a table that already
  exists". It now installs: the column is added empty and linked to its table, on SQLite, PostgreSQL
  and MySQL alike, and on SQLite without copying the table. A link every row must have is still
  refused before anything changes, because the rows already there would have nothing to point at.
- ab31a89: **Installing an app checks every table first, and never writes anything you have not seen.**
  
  Before **Install**, the new **Check the tables** step lists each table the app needs: **New**,
  **Yours from an earlier install**, **Shared with another app** or **Name taken**. For a taken
  name you choose: use the table as it is (offered only when it is safe — a table with a required
  column the app never fills cannot be reused, and the page says why), rename the existing table
  out of the way (Adminium repairs its own pages, grants, label overrides and public endpoints
  that named it), or give the whole app a different prefix. Apps that ask for it get their tables
  under their own prefix (`pos_menu_items`), so another app's plain `payments` is never in the way.
  
  An install that stops part way answers `409 APP_INSTALL_INCOMPLETE` naming the stage and the
  tables already made; nothing is removed, and **Try again** finishes from where it stopped.
  Updating runs the same check for new tables and keeps the names an install already has; an
  update that cannot run lists every reason. An install made before its app used a prefix is
  offered **Rename to <prefix>…**, which previews every table and then renames them, with pages,
  grants, overrides and endpoints following.
  
  Uninstalling keeps your data unless a Super Admin ticks **Also delete its tables and data** and
  types the app's key; only tables the app created and no other app uses are dropped. Pages you
  edited stay as ordinary pages, the app's key is revoked at once, and a domain that pointed at the
  app answers `503 SURFACE_UNAVAILABLE` until you map it again. A reinstall recognises the tables
  it left.
- ae41762: **Deleting a connection or a public scope that ever had a publishable key works now.**
  
  A connection's public scopes cascade away with it, but a publishable key is
  `restrict` on its scope (0014), so the cascade hit the key and the driver
  error came back as an unhandled 500 — on every meta dialect, not only
  Postgres. The test that claimed "deleting the connection clears both" deleted
  the keys by hand first, so it never ran the real path.
  
  The delete now looks at the keys first, in one transaction with the delete:
  
  - A **live** key (not revoked, not expired) refuses the whole delete with a
    `409 PUBLIC_KEYS_LIVE` whose `details.keys` names each key. The migration's
    rule stands: the operator revokes a shipped public surface on purpose, and
    sees what it breaks. It is not a side effect of deleting something else. The
    delete dialog names the keys and points at the Public API page. It no longer
    says "Try again".
  - **Revoked or expired** keys break nothing, and nothing else in the product
    can remove their rows, so they are cleared with the connection. Their
    sessions and challenges cascade with them. The `connection.delete` audit row
    lists each cleared key's id and prefix. Their `public-key.revoke` rows are
    unchanged.
  
  Deleting a **scope** had the same dead end in a different form. It refused
  while any key row pointed at it, revoked or not. Nothing in the product
  removes a key row, so a scope that ever had a key could never be deleted, and
  the refusal told the operator to revoke, which did not help. It now follows
  the same rule through the same helper: live keys refuse with
  `PUBLIC_KEYS_LIVE`, and inert ones go with the scope, named in the
  `public-scope.delete` audit row. The Public API page names the blocking keys,
  and its delete dialog no longer says "Keys are not deleted".
  
  The FK stays `restrict`, and no migration was needed. The connection's pool is
  now released after the row is gone, so a refused delete keeps its pool.
- ae41762: **The data routes now answer a signed-out caller 401 before looking anything
  up.**
  
  `/api/v1/data/<connection>/<table>/…` checked the table grant only after it had
  found the connection, its schema snapshot and the table, and a caller who was
  not signed in simply held no grant. So anyone who knew a connection id could
  learn, without signing in, whether the connection existed, whether it had been
  introspected, and which tables it had: an unknown table answered 422, a real
  one 403 naming the table. Rows and column names were never exposed. Each of
  those 403s also wrote a `permission.denied` entry to the audit log attributed to
  Adminium itself.
  
  Every table route now answers 401 `UNAUTHENTICATED` to a caller with no session
  and no API key, with the same body whatever exists, and writes nothing to the
  audit log. A dashboard whose session has expired now gets that 401 from these
  routes, not a 403 saying the user has no access to the table.
  
  Signed-in callers are unaffected.
- a795485: **An app update that adds a choice to a column keeps the column's list of allowed values.**
  
  On PostgreSQL and MySQL, an update adding a value (a new payment method, say) removed the column's
  check and never put it back, so any value was accepted afterwards, while the change was recorded as
  applied. The check is now replaced with the full new list. A schema change whose statement cannot be
  built now fails instead of being recorded as applied.
- ab31a89: **"Keep me signed in" now does what it says.**
  
  The box on the sign-in page, and **Keep me signed in on this tablet** on an app's
  staff address, was collected and never sent: every sign-in got the same 30-day
  cookie whatever it said. The box now starts ticked, as the designs draw it.
  Ticked, the session survives closing the browser, as before. Unticked, the
  session cookie has no `Max-Age`, so the browser drops it when it closes.
  
  `POST /api/v1/auth/login` takes an optional `remember` boolean. `false` gives
  the browser-session cookie; `true` or leaving it out gives the long-lived
  cookie, so API clients that never send it are unaffected. The answer is given
  once: a two-factor sign-in carries it through `/auth/2fa/verify`, and changing
  your password keeps it, so an unticked sign-in on a shared computer is never
  turned into a 30-day one.
  
  Only the cookie changes. The session still ends after 7 days without use or at
  the workspace's session limit either way, and a browser that restores its last
  tabs may bring back an unticked session too.
  
  Meta migration `0041_session_persistent` adds `adminium_sessions.persistent`
  (default true, so every existing session stays long-lived).
- ab31a89: **App manifests can name their tables and columns in every language, and dashboards gain a day control.**
  
  A manifest's tables take `label`, `labelPlural` and `keyField`, its columns a `label`, and enum
  columns a label per value — plain text or a map keyed by language. Forms, grids, filters and
  dashboard cards use them, in the viewer's language.
  
  A dashboard page can show **Today / Yesterday / This week / Pick a day**; every card reads the
  chosen day on the venue's clock, and hourly bars are labelled by hour. `SegmentedControl` takes
  an `itemClassName`.
  
  Fixes: SQLite boolean updates, a SQLite `now` default on the server's wall clock, SQLite schema
  edits after another program changed the database, a public key's scope refreshing when the
  connection's time zone or currency changes, and a revoked key no longer answering after an
  uninstall.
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
- dd63dc2: A page tells you when its table cannot back it, and offers the fix.
  
  Choosing a calendar, board or scheduler for a table that lacks what the template
  needs used to create a page that showed nothing. Studio now checks the table
  first and names what is missing, then offers the ways out: a table that already
  fits, a column you already have, the columns added for you (you see the exact
  statement before anything runs), or a new table built for the page. A page that
  still has nothing to show says why and links to its settings.
  
  An installed app now gets the pages its manifest declares, bound to its own
  tables, and an app update that needs new columns offers to add them.
  
  Built-in roles start with access to pages and records: Viewer reads, Editor also
  creates and edits, Admin can do everything. Team → Roles shows this as a
  **Pages & records** section, and revoking it sticks. Only a Super Admin can
  change a Super Admin's account. Studio offers only the actions your role
  holds, and a failed delete now says so.
  
  Also fixed: renaming a column no longer renames it to the wrong name, keeps its
  labels and rules, and survives a SQLite table rebuild. Date columns created on
  SQLite now read back as dates. A record you save shows up in widgets
  straight away. And the connection wizard handles a database with no tables.
- ab31a89: **A phone number written as `(415) 555-0132` passes a phone-format rule.**
  
  A column set to accept phone numbers refused one that starts with an area code in brackets, the
  usual way to write a North American number. It is accepted now, like `+1 415 555 0132` always was.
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
- ae41762: **`GET /api/v1/public/config` now sends the `documents` capability.**
  
  The scope projection has computed `documents: { create }` since 0.2.6, but the
  route's reply schema never declared it, and the serializer parses through that
  schema, so the field was stripped from every response. Pages built on
  `@adminium/public-client` saw every server as one too old to draw documents
  and never offered "email me a copy".
  
  The reply schema and the OpenAPI spec now declare it. A scope that says
  nothing sends `{ create: false }`, never an absent key. `PublicConfig.documents`
  stays optional in the client, because every server up to 0.3.0-rc.2 still
  omits it.
- ae41762: **A cross-origin `signOut()` now reaches the server, and a page can read
  `Retry-After`.**
  
  `@adminiumjs/public-client`'s `signOut()` sends `DELETE /api/v1/public/session`.
  From another origin, a browser checks with the server before sending it. That
  check always failed: `/public/session` answered no such check, and the answer
  every other public path gave allowed `GET, POST, PATCH` but not `DELETE`. The
  client forgot the session anyway, but the server kept it until it expired.
  `/public/session` now answers the check, and every public path allows `DELETE`.
  
  No public response let the page read its `Retry-After` header. A browser hides
  that header from another origin unless the server names it, so the client's
  `retryAfterSeconds` was always `null` there. Public responses to an allowed
  origin now name it in `Access-Control-Expose-Headers`.
  
  Some errors reached another origin with no CORS headers at all, so the page
  saw a network error instead of the error code. These were requests the server
  rejected as malformed (such as `limit=500`), and requests refused by the
  instance-wide limit of 600 a minute per address. They now carry the same
  headers as every other public response.
  
  That instance-wide limit also answered with the wrong error:
  503 `PUBLIC_UPSTREAM_UNAVAILABLE`, which reads as "the server is down" rather
  than "slow down". It now answers 429 `PUBLIC_RATE_LIMITED` with
  `Retry-After`, the same response the public API's other limits give.
  These refusals no longer write a warning to the server log each time, so a
  flood of requests no longer floods the log. The normal request log still
  records each one.
  
  The OpenAPI spec now lists that 429 for `GET /api/v1/public/config` and
  `DELETE /api/v1/public/session`. Every other public route already did, but
  these two could always answer it too.
- ae41762: **On a Postgres or MySQL meta store, a key's allowed origins and a customer's
  claimed session now work.**
  
  Postgres and MySQL return a JSON column already parsed, and SQLite returns
  the text it stored. The public API read two such columns expecting text, and
  on the two production stores both reads failed:
  
  - **A key limited to certain origins accepted every origin** on the
    instance's `ADMINIUM_PUBLIC_API_ORIGINS` list. The key's own list was
    dropped, so it was narrowed by nothing.
  - **A customer who had claimed their records was treated as not signed in.**
    Everything behind a claim answered 404 for them.
  
  SQLite was never affected, which is why every local test passed. Both
  columns now read back as text on every store, the same fix the scope document
  got earlier.
  
  This release also adds meta migration `0038_public_endpoints`. It creates
  three new tables and adds nullable or defaulted columns to publishable keys and
  scopes, so existing rows are unchanged. Nothing uses them yet; they are for the
  coming endpoint builder on the API keys page.
- ae41762: **Revoking a publishable key now stops it on the next request.**
  
  The public API keeps each key's compiled scope in memory for up to 30
  seconds. Revoking or rotating a key, or editing a scope, was meant to clear
  that memory, but the key pages were connected to a copy the public API never
  read. So a revoked key, or the old token of a rotated one, kept working for up
  to 30 seconds, and a scope edit took as long to apply. They now share one, and
  the change applies to the next request.
  
  A revoke that lands while a request for the same key is still being looked up
  now holds as well. Before, that lookup could put the key back in memory as live
  for another 30 seconds. The same fix applies to switching the public API off
  in Studio.
  
  With more than one server process, the process that handled the change applies
  it at once. The others still take up to 30 seconds.
  
  Also:
  
  - A key with an expiry date stops at that time. It used to keep working for up
    to 30 seconds past it.
  - Each key's "last used" time is written at most once a minute, not on every
    request. A customer's public session is updated the same way.
  - Expired public sessions are deleted by the nightly clean-up. Nothing deleted
    them before.
  - Each public request reads a small record to check whether the schema
    changed, rather than the whole stored schema.
- ae41762: **A forged session header no longer resets the public claim limit.**
  
  The public API's rate limiter counted each request once, before the key or
  the session was checked. It named the bucket after the first 16 characters
  of the token, or after the raw `x-adminium-public-session` header when one
  was sent. The server checked only the header's `adm_pubs_` prefix. So a
  random session header on every attempt got a fresh 5-a-minute
  `POST /public/claim` bucket on every attempt. Claims, the guard on guessing
  order references, then ran at the 600-a-minute backstop instead. Random
  tokens did the same to the pre-check bucket, and each one cost a database
  lookup and a new entry in the limiter's memory.
  
  Each request is now counted twice:
  
  - **Before the key is checked**, on the caller's address only: 300 requests
    a minute, any route. An IPv6 caller is counted by its /64.
  - **After**, on the class limits (120 reads, 20 writes, 5 claims a minute).
    A session gets its own allowance only after its row is found, and the
    bucket is keyed by the row. A header that matches nothing counts as an
    anonymous caller. Claims never use the session bucket.
  
  A signed-in customer still has their own read and write allowance, and
  anonymous traffic on the same key can't use it up.
- ae41762: **On a Postgres or MySQL meta store, a workspace or assistant name that looks
  like a number now stays a name.**
  
  A name setting whose text is also valid JSON, such as `2048`, `true`, `null`
  or `[1]`, came back from these stores as a number, boolean, null or array. It
  then failed its own check on every read:
  
  - **An assistant named `42` broke the dashboard.** The first request after
    sign-in failed, so no page loaded.
  - **A workspace named `2048` broke every branding read**, including the
    sign-in page's. Renaming it did not help either, because the rename reads
    the current name first and failed the same way.
  - **An exported configuration carried the name as a number**, so the instance
    importing it skipped the setting.
  
  A name in quotes, such as `"Acme"`, silently lost its quotes.
  
  SQLite was never affected, which is why every local test passed. Settings
  now read back exactly as they were written on every store.
- ae8b1ed: An operator names each hosted app from Adminium, and dates stop defaulting to UTC.
  
  An app shipped the name it was built with — "Outline", "Wren House" — and
  changing it meant rebuilding the bundle. Studio → Hosted apps now carries an
  **App names** card; the name reaches the app's own screens, its browser tab and
  this dashboard's sidebar, and clearing it restores whatever the app ships.
  
  A connection with no timezone rendered every date in UTC, decided in the
  browser. Every connection now reports this server's own zone, which a surface
  falls back to and reports as unconfirmed, and Studio's Connections card names
  the zone in use instead of showing an empty field.
  
  The Domains card links to the setup guide and, once a mapping is saved, lists
  the three things Adminium cannot do for you: point DNS at this server, give the
  host a proxy site block and reload the proxy, and sign in again on that host.
- 874cae3: **The invoices screen comes back, as the add-on's page.**
  
  0.2.12 removed the invoice manager and editor from Adminium and left nothing to
  replace them: the add-on it bundled was from before the page moved in, so an
  upgraded instance had no invoices screen and nothing to adopt. The documents
  were never touched, but there was no way to open them.
  
  The bundled set now carries the version that provides the page. On the first
  boot after upgrading, an instance whose invoice table has rows installs it
  once, unattended, and the rail row returns — under Library, where the add-on
  asks to sit. An instance that never authored an invoice installs nothing.
  
  If you are on 0.2.12, this is the release to move to.
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ae41762]
- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ae41762]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [a795485]
- Updated dependencies [c451e7d]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
  - @adminium/manifest@0.3.0
  - @adminium/meta@0.3.0
  - @adminium/i18n@0.3.0
  - @adminium/engine@0.3.0
  - @adminium/adapter-mysql@0.3.0
  - @adminium/llm@0.3.0
  - @adminium/adapter-postgres@0.3.0
  - @adminium/adapter-sqlite@0.3.0
  - @adminium/schema-import@0.3.0
  - @adminium/add-on-contracts@0.3.0

## 0.3.0-rc.4

### Patch Changes

- ab31a89: **Apps can ask for public access for their guests, and staff sign in on the app's own address.**
  
  At install you see — and may untick — what an app's guests will be able to do (allowing it needs
  **Manage API keys**): which tables
  they read or write, through which methods and fields. Adminium makes the app its own browser
  key and endpoints; the key cannot be widened to unsafe methods. Availability endpoints answer
  "free" or "full" per time and nothing more; two guests booking the last seats at once get one
  confirmation and one "full". A guest finds their own booking by its code and mobile number (the
  number compared by its digits, however it was typed). Public replies give times as instants, so
  a guest in another time zone sees the venue's time. `@adminium/public-client` gains
  `availability()`, `fromTenantLocal()` and the new error codes (`PUBLIC_SLOT_FULL`,
  `PUBLIC_SLOT_BUSY`, `PUBLIC_TOO_LATE`, `APP_DISABLED`, `SURFACE_OFF`).
  
  On a domain mapped to an app's staff screens, the sign-in page is the venue's: its name and the
  app's, and "Opening <app>…" while the app loads. A first visit in a right-to-left language is laid
  out right to left before anyone signs in.
- ab31a89: **Apps can ship sample data you add and remove in one step.**
  
  An app that ships sample data offers it on its settings page (and, unticked, when you install
  it). Adding works after your own records: a code or sequence number your table already holds is
  left for the app's own rules to fill. While it is loaded, the app's pages say so. Removing it
  lists the sample rows you changed or that other records use and keeps them by default — kept
  rows become yours — and removes the rest; afterwards you can add it again. Images go to the
  Files library.
- ab31a89: **Each installed app has its own settings page, sidebar section and place in the command palette.**
  
  **Studio → Hosted apps → <app>** shows the app's sets of screens — staff and customer, each
  switched on or off, and whether the staff screens live inside the dashboard or on their own
  address — with their addresses and domains; its business type; and **Disable**, **Update** and
  **Uninstall**. Disabling hides the app everywhere and stops its endpoints without deleting
  anything. Extra instances — the same app on another database, at `/apps/<key>/<slug>/staff/` —
  are set on **Hosted apps**.
  
  The app's pages sit in its own sidebar section under its name and version. The command palette
  finds the app's pages and its staff screens — also those of an app that opens on its own
  address, and each extra instance — and opens them where they live.
  
  A customer domain serves only the app's own pages and `/api/v1/public/*`. A browser that asks it
  for anything else gets a plain "Page not found" page in the reader's language (API calls keep
  the JSON envelope); a switched-off side gets "not available" (503); someone signed in without
  access to the staff screens gets "This account can't open <app>" with a sign-out.
- a795485: **A choice column an app update adds keeps its list of allowed values.**
  
  When a new version of an app added a choice column (a pickup stage, say) to a table the app already
  had, the column arrived as plain text and accepted any value. Adminium now keeps the app's list for
  it, so a value that is not on the list is refused on every write, as it is for a column the install
  created.
- a795485: **An app update can add a link to a table it already has.**
  
  A new version of an app that adds an optional link column to one of its existing tables (an order
  pointing at a customer, say) used to be refused with "cannot be added to a table that already
  exists". It now installs: the column is added empty and linked to its table, on SQLite, PostgreSQL
  and MySQL alike, and on SQLite without copying the table. A link every row must have is still
  refused before anything changes, because the rows already there would have nothing to point at.
- ab31a89: **Installing an app checks every table first, and never writes anything you have not seen.**
  
  Before **Install**, the new **Check the tables** step lists each table the app needs: **New**,
  **Yours from an earlier install**, **Shared with another app** or **Name taken**. For a taken
  name you choose: use the table as it is (offered only when it is safe — a table with a required
  column the app never fills cannot be reused, and the page says why), rename the existing table
  out of the way (Adminium repairs its own pages, grants, label overrides and public endpoints
  that named it), or give the whole app a different prefix. Apps that ask for it get their tables
  under their own prefix (`pos_menu_items`), so another app's plain `payments` is never in the way.
  
  An install that stops part way answers `409 APP_INSTALL_INCOMPLETE` naming the stage and the
  tables already made; nothing is removed, and **Try again** finishes from where it stopped.
  Updating runs the same check for new tables and keeps the names an install already has; an
  update that cannot run lists every reason. An install made before its app used a prefix is
  offered **Rename to <prefix>…**, which previews every table and then renames them, with pages,
  grants, overrides and endpoints following.
  
  Uninstalling keeps your data unless a Super Admin ticks **Also delete its tables and data** and
  types the app's key; only tables the app created and no other app uses are dropped. Pages you
  edited stay as ordinary pages, the app's key is revoked at once, and a domain that pointed at the
  app answers `503 SURFACE_UNAVAILABLE` until you map it again. A reinstall recognises the tables
  it left.
- a795485: **An app update that adds a choice to a column keeps the column's list of allowed values.**
  
  On PostgreSQL and MySQL, an update adding a value (a new payment method, say) removed the column's
  check and never put it back, so any value was accepted afterwards, while the change was recorded as
  applied. The check is now replaced with the full new list. A schema change whose statement cannot be
  built now fails instead of being recorded as applied.
- ab31a89: **"Keep me signed in" now does what it says.**
  
  The box on the sign-in page, and **Keep me signed in on this tablet** on an app's
  staff address, was collected and never sent: every sign-in got the same 30-day
  cookie whatever it said. The box now starts ticked, as the designs draw it.
  Ticked, the session survives closing the browser, as before. Unticked, the
  session cookie has no `Max-Age`, so the browser drops it when it closes.
  
  `POST /api/v1/auth/login` takes an optional `remember` boolean. `false` gives
  the browser-session cookie; `true` or leaving it out gives the long-lived
  cookie, so API clients that never send it are unaffected. The answer is given
  once: a two-factor sign-in carries it through `/auth/2fa/verify`, and changing
  your password keeps it, so an unticked sign-in on a shared computer is never
  turned into a 30-day one.
  
  Only the cookie changes. The session still ends after 7 days without use or at
  the workspace's session limit either way, and a browser that restores its last
  tabs may bring back an unticked session too.
  
  Meta migration `0041_session_persistent` adds `adminium_sessions.persistent`
  (default true, so every existing session stays long-lived).
- ab31a89: **App manifests can name their tables and columns in every language, and dashboards gain a day control.**
  
  A manifest's tables take `label`, `labelPlural` and `keyField`, its columns a `label`, and enum
  columns a label per value — plain text or a map keyed by language. Forms, grids, filters and
  dashboard cards use them, in the viewer's language.
  
  A dashboard page can show **Today / Yesterday / This week / Pick a day**; every card reads the
  chosen day on the venue's clock, and hourly bars are labelled by hour. `SegmentedControl` takes
  an `itemClassName`.
  
  Fixes: SQLite boolean updates, a SQLite `now` default on the server's wall clock, SQLite schema
  edits after another program changed the database, a public key's scope refreshing when the
  connection's time zone or currency changes, and a revoked key no longer answering after an
  uninstall.
- ab31a89: **A phone number written as `(415) 555-0132` passes a phone-format rule.**
  
  A column set to accept phone numbers refused one that starts with an area code in brackets, the
  usual way to write a North American number. It is accepted now, like `+1 415 555 0132` always was.
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [a795485]
  - @adminium/manifest@0.3.0-rc.4
  - @adminium/i18n@0.3.0-rc.4
  - @adminium/engine@0.3.0-rc.4
  - @adminium/meta@0.3.0-rc.4
  - @adminium/adapter-mysql@0.3.0-rc.4
  - @adminium/adapter-postgres@0.3.0-rc.4
  - @adminium/adapter-sqlite@0.3.0-rc.4
  - @adminium/llm@0.3.0-rc.4
  - @adminium/schema-import@0.3.0-rc.4
  - @adminium/add-on-contracts@0.3.0-rc.4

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
- ae41762: **Uninstalling an app now removes its domains and placement. An install now
  names a leftover table that belongs to a different app.**
  
  Uninstall removed the app's row and its bytes, but left its entries in
  `surfaces.domains` and `surfaces.apps` in place. The domains editor validates
  the whole map on every save. So one host still mapped to the removed app
  refused every later save with `unknown_surface`, including the save that
  maps that host to the app installed in its place. The only fix was editing
  the settings row by hand. Uninstall now drops every host mapped to the app,
  plus its placement, name, connection and instances, and lists the removed
  hosts in the `app.uninstalled` audit row.
  
  Installing an app over a same-named table from another app was refused as
  `COLUMNS_REQUIRED`, which suggested adding the missing columns. Adding them
  could not help: a client-portal `payments` table requires `invoice_id`, which
  the point-of-sale app never writes, so every payment it saved would still be
  refused. The planner now raises a `FOREIGN_TABLE` problem for an app when a
  reused table has a NOT NULL column with no default that the app does not
  declare. The problem names the column and says the table may belong to
  another app. Add-ons are exempt, because they reuse their host's tables.
- ae41762: **Deleting a connection or a public scope that ever had a publishable key works now.**
  
  A connection's public scopes cascade away with it, but a publishable key is
  `restrict` on its scope (0014), so the cascade hit the key and the driver
  error came back as an unhandled 500 — on every meta dialect, not only
  Postgres. The test that claimed "deleting the connection clears both" deleted
  the keys by hand first, so it never ran the real path.
  
  The delete now looks at the keys first, in one transaction with the delete:
  
  - A **live** key (not revoked, not expired) refuses the whole delete with a
    `409 PUBLIC_KEYS_LIVE` whose `details.keys` names each key. The migration's
    rule stands: the operator revokes a shipped public surface on purpose, and
    sees what it breaks. It is not a side effect of deleting something else. The
    delete dialog names the keys and points at the Public API page. It no longer
    says "Try again".
  - **Revoked or expired** keys break nothing, and nothing else in the product
    can remove their rows, so they are cleared with the connection. Their
    sessions and challenges cascade with them. The `connection.delete` audit row
    lists each cleared key's id and prefix. Their `public-key.revoke` rows are
    unchanged.
  
  Deleting a **scope** had the same dead end in a different form. It refused
  while any key row pointed at it, revoked or not. Nothing in the product
  removes a key row, so a scope that ever had a key could never be deleted, and
  the refusal told the operator to revoke, which did not help. It now follows
  the same rule through the same helper: live keys refuse with
  `PUBLIC_KEYS_LIVE`, and inert ones go with the scope, named in the
  `public-scope.delete` audit row. The Public API page names the blocking keys,
  and its delete dialog no longer says "Keys are not deleted".
  
  The FK stays `restrict`, and no migration was needed. The connection's pool is
  now released after the row is gone, so a refused delete keeps its pool.
- ae41762: **The data routes now answer a signed-out caller 401 before looking anything
  up.**
  
  `/api/v1/data/<connection>/<table>/…` checked the table grant only after it had
  found the connection, its schema snapshot and the table, and a caller who was
  not signed in simply held no grant. So anyone who knew a connection id could
  learn, without signing in, whether the connection existed, whether it had been
  introspected, and which tables it had: an unknown table answered 422, a real
  one 403 naming the table. Rows and column names were never exposed. Each of
  those 403s also wrote a `permission.denied` entry to the audit log attributed to
  Adminium itself.
  
  Every table route now answers 401 `UNAUTHENTICATED` to a caller with no session
  and no API key, with the same body whatever exists, and writes nothing to the
  audit log. A dashboard whose session has expired now gets that 401 from these
  routes, not a 403 saying the user has no access to the table.
  
  Signed-in callers are unaffected.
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
- ae41762: **`GET /api/v1/public/config` now sends the `documents` capability.**
  
  The scope projection has computed `documents: { create }` since 0.2.6, but the
  route's reply schema never declared it, and the serializer parses through that
  schema, so the field was stripped from every response. Pages built on
  `@adminium/public-client` saw every server as one too old to draw documents
  and never offered "email me a copy".
  
  The reply schema and the OpenAPI spec now declare it. A scope that says
  nothing sends `{ create: false }`, never an absent key. `PublicConfig.documents`
  stays optional in the client, because every server up to 0.3.0-rc.2 still
  omits it.
- ae41762: **A cross-origin `signOut()` now reaches the server, and a page can read
  `Retry-After`.**
  
  `@adminiumjs/public-client`'s `signOut()` sends `DELETE /api/v1/public/session`.
  From another origin, a browser checks with the server before sending it. That
  check always failed: `/public/session` answered no such check, and the answer
  every other public path gave allowed `GET, POST, PATCH` but not `DELETE`. The
  client forgot the session anyway, but the server kept it until it expired.
  `/public/session` now answers the check, and every public path allows `DELETE`.
  
  No public response let the page read its `Retry-After` header. A browser hides
  that header from another origin unless the server names it, so the client's
  `retryAfterSeconds` was always `null` there. Public responses to an allowed
  origin now name it in `Access-Control-Expose-Headers`.
  
  Some errors reached another origin with no CORS headers at all, so the page
  saw a network error instead of the error code. These were requests the server
  rejected as malformed (such as `limit=500`), and requests refused by the
  instance-wide limit of 600 a minute per address. They now carry the same
  headers as every other public response.
  
  That instance-wide limit also answered with the wrong error:
  503 `PUBLIC_UPSTREAM_UNAVAILABLE`, which reads as "the server is down" rather
  than "slow down". It now answers 429 `PUBLIC_RATE_LIMITED` with
  `Retry-After`, the same response the public API's other limits give.
  These refusals no longer write a warning to the server log each time, so a
  flood of requests no longer floods the log. The normal request log still
  records each one.
  
  The OpenAPI spec now lists that 429 for `GET /api/v1/public/config` and
  `DELETE /api/v1/public/session`. Every other public route already did, but
  these two could always answer it too.
- ae41762: **On a Postgres or MySQL meta store, a key's allowed origins and a customer's
  claimed session now work.**
  
  Postgres and MySQL return a JSON column already parsed, and SQLite returns
  the text it stored. The public API read two such columns expecting text, and
  on the two production stores both reads failed:
  
  - **A key limited to certain origins accepted every origin** on the
    instance's `ADMINIUM_PUBLIC_API_ORIGINS` list. The key's own list was
    dropped, so it was narrowed by nothing.
  - **A customer who had claimed their records was treated as not signed in.**
    Everything behind a claim answered 404 for them.
  
  SQLite was never affected, which is why every local test passed. Both
  columns now read back as text on every store, the same fix the scope document
  got earlier.
  
  This release also adds meta migration `0038_public_endpoints`. It creates
  three new tables and adds nullable or defaulted columns to publishable keys and
  scopes, so existing rows are unchanged. Nothing uses them yet; they are for the
  coming endpoint builder on the API keys page.
- ae41762: **Revoking a publishable key now stops it on the next request.**
  
  The public API keeps each key's compiled scope in memory for up to 30
  seconds. Revoking or rotating a key, or editing a scope, was meant to clear
  that memory, but the key pages were connected to a copy the public API never
  read. So a revoked key, or the old token of a rotated one, kept working for up
  to 30 seconds, and a scope edit took as long to apply. They now share one, and
  the change applies to the next request.
  
  A revoke that lands while a request for the same key is still being looked up
  now holds as well. Before, that lookup could put the key back in memory as live
  for another 30 seconds. The same fix applies to switching the public API off
  in Studio.
  
  With more than one server process, the process that handled the change applies
  it at once. The others still take up to 30 seconds.
  
  Also:
  
  - A key with an expiry date stops at that time. It used to keep working for up
    to 30 seconds past it.
  - Each key's "last used" time is written at most once a minute, not on every
    request. A customer's public session is updated the same way.
  - Expired public sessions are deleted by the nightly clean-up. Nothing deleted
    them before.
  - Each public request reads a small record to check whether the schema
    changed, rather than the whole stored schema.
- ae41762: **A forged session header no longer resets the public claim limit.**
  
  The public API's rate limiter counted each request once, before the key or
  the session was checked. It named the bucket after the first 16 characters
  of the token, or after the raw `x-adminium-public-session` header when one
  was sent. The server checked only the header's `adm_pubs_` prefix. So a
  random session header on every attempt got a fresh 5-a-minute
  `POST /public/claim` bucket on every attempt. Claims, the guard on guessing
  order references, then ran at the 600-a-minute backstop instead. Random
  tokens did the same to the pre-check bucket, and each one cost a database
  lookup and a new entry in the limiter's memory.
  
  Each request is now counted twice:
  
  - **Before the key is checked**, on the caller's address only: 300 requests
    a minute, any route. An IPv6 caller is counted by its /64.
  - **After**, on the class limits (120 reads, 20 writes, 5 claims a minute).
    A session gets its own allowance only after its row is found, and the
    bucket is keyed by the row. A header that matches nothing counts as an
    anonymous caller. Claims never use the session bucket.
  
  A signed-in customer still has their own read and write allowance, and
  anonymous traffic on the same key can't use it up.
- ae41762: **On a Postgres or MySQL meta store, a workspace or assistant name that looks
  like a number now stays a name.**
  
  A name setting whose text is also valid JSON, such as `2048`, `true`, `null`
  or `[1]`, came back from these stores as a number, boolean, null or array. It
  then failed its own check on every read:
  
  - **An assistant named `42` broke the dashboard.** The first request after
    sign-in failed, so no page loaded.
  - **A workspace named `2048` broke every branding read**, including the
    sign-in page's. Renaming it did not help either, because the rename reads
    the current name first and failed the same way.
  - **An exported configuration carried the name as a number**, so the instance
    importing it skipped the setting.
  
  A name in quotes, such as `"Acme"`, silently lost its quotes.
  
  SQLite was never affected, which is why every local test passed. Settings
  now read back exactly as they were written on every store.
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
  - @adminium/i18n@0.3.0-rc.3
  - @adminium/manifest@0.3.0-rc.3
  - @adminium/meta@0.3.0-rc.3
  - @adminium/engine@0.3.0-rc.3
  - @adminium/llm@0.3.0-rc.3
  - @adminium/adapter-mysql@0.3.0-rc.3
  - @adminium/adapter-postgres@0.3.0-rc.3
  - @adminium/adapter-sqlite@0.3.0-rc.3
  - @adminium/schema-import@0.3.0-rc.3
  - @adminium/add-on-contracts@0.3.0-rc.3

## 0.3.0-rc.2

### Patch Changes

- A page tells you when its table cannot back it, and offers the fix.
  
  Choosing a calendar, board or scheduler for a table that lacks what the template
  needs used to create a page that showed nothing. Studio now checks the table
  first and names what is missing, then offers the ways out: a table that already
  fits, a column you already have, the columns added for you (you see the exact
  statement before anything runs), or a new table built for the page. A page that
  still has nothing to show says why and links to its settings.
  
  An installed app now gets the pages its manifest declares, bound to its own
  tables, and an app update that needs new columns offers to add them.
  
  Built-in roles start with access to pages and records: Viewer reads, Editor also
  creates and edits, Admin can do everything. Team → Roles shows this as a
  **Pages & records** section, and revoking it sticks. Only a Super Admin can
  change a Super Admin's account. Studio offers only the actions your role
  holds, and a failed delete now says so.
  
  Also fixed: renaming a column no longer renames it to the wrong name, keeps its
  labels and rules, and survives a SQLite table rebuild. Date columns created on
  SQLite now read back as dates. A record you save shows up in widgets
  straight away. And the connection wizard handles a database with no tables.
- @adminium/adapter-mysql@0.3.0-rc.2
  - @adminium/adapter-postgres@0.3.0-rc.2
  - @adminium/adapter-sqlite@0.3.0-rc.2
  - @adminium/add-on-contracts@0.3.0-rc.2
  - @adminium/engine@0.3.0-rc.2
  - @adminium/i18n@0.3.0-rc.2
  - @adminium/llm@0.3.0-rc.2
  - @adminium/manifest@0.3.0-rc.2
  - @adminium/meta@0.3.0-rc.2
  - @adminium/schema-import@0.3.0-rc.2

## 0.3.0-rc.1

### Patch Changes

- An operator names each hosted app from Adminium, and dates stop defaulting to UTC.
  
  An app shipped the name it was built with — "Outline", "Wren House" — and
  changing it meant rebuilding the bundle. Studio → Hosted apps now carries an
  **App names** card; the name reaches the app's own screens, its browser tab and
  this dashboard's sidebar, and clearing it restores whatever the app ships.
  
  A connection with no timezone rendered every date in UTC, decided in the
  browser. Every connection now reports this server's own zone, which a surface
  falls back to and reports as unconfirmed, and Studio's Connections card names
  the zone in use instead of showing an empty field.
  
  The Domains card links to the setup guide and, once a mapping is saved, lists
  the three things Adminium cannot do for you: point DNS at this server, give the
  host a proxy site block and reload the proxy, and sign in again on that host.
- @adminium/adapter-mysql@0.3.0-rc.1
  - @adminium/adapter-postgres@0.3.0-rc.1
  - @adminium/adapter-sqlite@0.3.0-rc.1
  - @adminium/add-on-contracts@0.3.0-rc.1
  - @adminium/engine@0.3.0-rc.1
  - @adminium/i18n@0.3.0-rc.1
  - @adminium/llm@0.3.0-rc.1
  - @adminium/manifest@0.3.0-rc.1
  - @adminium/meta@0.3.0-rc.1
  - @adminium/schema-import@0.3.0-rc.1

## 0.3.0-rc.0

### Minor Changes

- **0.3.0 — add-ons own pages, and 0.2.10 through 0.2.12 are withdrawn.**
  
  The three releases between 0.2.9 and this one were cut as patches while a much
  larger change was still landing, and each shipped a partial version of it. The
  worst of them, 0.2.12, removed the invoices screen and bundled an add-on that
  could not yet render its replacement. They have been unpublished. **0.2.9 is the
  stable line**, and this release candidate is the whole change rather than a
  fraction of it — everything those three releases described is in here.
  
  What this release is:
  
  - **An add-on can own a dashboard page.** A page declares a `ref`, the client
    bundle that renders it, and where it would like to sit in the navigation — a
    built-in group, or one the add-on brings with it. The host mounts it at
    `/add-ons/<key>/<ref>`, gives it a rail row, and publishes a versioned runtime
    for it to render against. Add-ons register their own message catalogues, so a
    page speaks the operator's language rather than falling back to English.
  
  - **Invoices left the engine and became that add-on's page.** Ninety-seven
    files, eight locale catalogues and the end-to-end specs moved out. **The
    documents did not move** — same rows, same meta table, same routes; only the
    screen that opens them arrives differently. A workspace with invoice rows has
    the add-on adopted for it on the first boot after upgrading, with nobody
    present and nothing to click.
  
  - **A page assistant that drafts in the page's own format.** The pages that
    build documents read the page you opened it from and the connection's
    readable tables through grant-checked tools, draft in that page's document
    format, and preview with that page's own renderer. It saves nothing until an
    operator enables actions and confirms, and the confirmation leaves an audit
    row.
  
  - **A project folder developers can open, edit and commit.** The generated app
    becomes a directory on disk you can put under version control, rather than
    something that only exists inside the instance.
  
  - **Designed create dialogs, column rules, filters and line items.** The create
    path across the product now matches the comps it was designed from.
  
  - **An installed app or add-on survives a deploy that empties the data
    directory.** On a container without a volume, every deploy used to lose every
    package that the image did not happen to bundle at exactly the installed
    version. When a storage destination is configured, Adminium now keeps a copy
    of each installed package there and stages it back at boot.
  
  Also in here: trusted proxies are configured explicitly rather than by hop
  count, email links resolve against a configured public origin, and a revoked
  role grant is no longer re-granted by the next boot's seed backfill.
  
  This is a release candidate. It publishes under the `next` dist-tag, so
  `npx @adminiumjs/adminium` still installs the stable line; reach it with
  `@adminiumjs/adminium@next`.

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
- 874cae3: **The invoices screen comes back, as the add-on's page.**
  
  0.2.12 removed the invoice manager and editor from Adminium and left nothing to
  replace them: the add-on it bundled was from before the page moved in, so an
  upgraded instance had no invoices screen and nothing to adopt. The documents
  were never touched, but there was no way to open them.
  
  The bundled set now carries the version that provides the page. On the first
  boot after upgrading, an instance whose invoice table has rows installs it
  once, unattended, and the rail row returns — under Library, where the add-on
  asks to sit. An instance that never authored an invoice installs nothing.
  
  If you are on 0.2.12, this is the release to move to.
- Updated dependencies [c451e7d]
  - @adminium/llm@0.3.0-rc.0
  - @adminium/meta@0.3.0-rc.0
  - @adminium/i18n@0.3.0-rc.0
  - @adminium/engine@0.3.0-rc.0
  - @adminium/adapter-mysql@0.3.0-rc.0
  - @adminium/adapter-postgres@0.3.0-rc.0
  - @adminium/adapter-sqlite@0.3.0-rc.0
  - @adminium/schema-import@0.3.0-rc.0
  - @adminium/add-on-contracts@0.3.0-rc.0
  - @adminium/manifest@0.3.0-rc.0

## 0.2.9

### Patch Changes

- ad014d7: **Add-ons download from downloads.adminium.dev instead of the npm registry.**
  With browsing online switched on, the catalog comes from
  `https://adminium.dev/marketplace/v2/catalog.json`, and each add-on from
  `https://downloads.adminium.dev/add-ons/<key>/<key>-<version>.tgz`. The server
  builds that address itself from the catalog's key and exact version, and the
  downloaded bytes must still match the sha512 the release recorded before
  anything is unpacked. `registry.npmjs.org` is no longer contacted. Browsing
  online stays off by default, and `ADMINIUM_NETWORK_FEATURES=off` and the
  desktop app's air-gap mode still veto it.
  
  After upgrading, refresh the catalog once. A catalog cached by an earlier
  version is in the old format, so until the refresh the Add-ons page lists only
  what is already on disk, and a download asks for the refresh.
  
  The bundled add-ons in the Docker image and the desktop app are fetched from
  the same host when they are built, against the same pinned hashes.
  
  The sideload card and the app upload step now point to the sha512 fingerprint
  published with each release, instead of `npm pack --json`.
  
  If you filter the audit log: a finished download records `source: 'download'`
  (it was `'npm'`), a download whose bytes do not match is recorded as
  `add-on.verify-refused` (the same action as a refused upload), and download
  failures carry the reasons `TARBALL_NOT_FOUND` and `DOWNLOAD_ADDRESS_MISMATCH`.
  `PACKUMENT_UNREACHABLE`, `VERSION_NOT_PUBLISHED`, `LEDGER_MISMATCH` and
  `FOREIGN_TARBALL_HOST` no longer occur.
- 962671c: **Hosted apps can browse, download and update from the online app catalogue.**
  *Studio → Hosted apps* now lists released apps beside the ones your build
  shipped and the ones you uploaded. Installing one downloads it from
  `https://downloads.adminium.dev/apps/<key>/<key>-<version>.tgz`, checks the
  bytes against the fingerprint the release recorded, unpacks it under the same
  hardened limits as an upload, and then opens the usual install wizard — nothing
  is created in your database until you confirm the schema plan.
  
  Browsing online is **its own switch**, `apps.catalogEnabled`, separate from the
  add-on one and **off by default**: a deployment may want apps listed online and
  add-ons not, or the reverse. `ADMINIUM_NETWORK_FEATURES=off` and the desktop
  app's air-gap mode veto it exactly as they veto the add-on catalogue, and with
  it off nothing from a cached list is offered at all. Browsing stays a disk read;
  **Check for newer** is the separate, explicit action that fetches
  `https://adminium.dev/marketplace/v2/apps.json`.
  
  **Installed apps can be updated.** A newer version — already on disk, or offered
  by the catalogue — puts Update on the app's row. New tables are shown to you as
  DDL before they are created, in the database the app already uses; a table that
  exists but is missing columns the new version needs refuses the update and names
  them; nothing is altered or dropped. The app keeps its row, its connection and
  its mounts, and older versions are removed from disk only after the update
  succeeds.
  
  Every released app declares the oldest Adminium it runs on. A release that needs
  a newer one is listed with the version it needs and cannot be installed, rather
  than being hidden.
  
  New endpoints, all behind `manifests.manage`: `PUT /api/v1/apps/catalog`,
  `POST /api/v1/apps/catalog/refresh`, `POST /api/v1/apps/download` and
  `POST /api/v1/apps/{key}/update`. `GET /api/v1/apps/catalog` keeps its shape and
  gains `source`, `state`, `updateTo`, `updateStaged` and `needsNewerAdminium` per
  row, plus `onlineEnabled` and `catalogFetchedAt`. Audit actions:
  `app.catalog-toggled`, `app.catalog-refreshed`, `app.catalog-refresh-failed`,
  `app.staged` (with `source: 'download'`), `app.verify-refused`,
  `app.download-failed` and `app.updated`.
- 4cba736: **The bundled add-on set moves to 1.0.1, and gains Invoices.** The Docker image
  and the desktop app now bake in seven add-ons instead of six — barcode-labels,
  design-studio, holiday-calendars, import-canva, **invoices**, personalizer and
  shipping-dhl — fetched at build time from `downloads.adminium.dev` against the
  fingerprints the release recorded.
  
  Each of these releases also states the oldest Adminium it runs on truthfully;
  the 1.0.0 files all claimed `1.0.0`, which no released server has ever been.
  Nothing enforces that claim for add-ons yet, but the shipped set no longer lies
  about it.
- ad014d7: **Hosted apps can show pictures stored on another host.** A new
  `ADMINIUM_CSP_IMG_HOSTS` variable names extra origins the Content-Security-Policy
  allows images from, for example `https://images.example.com`.
  
  Adminium sends one policy on everything it serves, and it allowed pictures only
  from Adminium itself and the map tiles its map widgets draw. Hosted app surfaces
  are served under that same policy, so an app whose data links images kept
  elsewhere showed broken pictures. The point-of-sale menu, whose `image_url`
  column points at a CDN, rendered every tile as a broken image, while the same
  build outside Adminium showed them.
  
  The hosts are appended to `img-src` and nothing else in the policy changes.
  Unset, the header is exactly what it was. Each entry must be a scheme and a
  host, with an optional port and a leading `*.` for subdomains. A bare `*`, a
  scheme on its own, a path, or a wildcard over a whole top-level domain stops the
  boot with every refused value named. Either of the first two would let any
  script that lands on the instance send data anywhere as an image request.
- Updated dependencies [ad014d7]
- Updated dependencies [962671c]
  - @adminium/i18n@0.2.9
  - @adminium/meta@0.2.9
  - @adminium/engine@0.2.9
  - @adminium/llm@0.2.9
  - @adminium/adapter-mysql@0.2.9
  - @adminium/adapter-postgres@0.2.9
  - @adminium/adapter-sqlite@0.2.9
  - @adminium/schema-import@0.2.9
  - @adminium/add-on-contracts@0.2.9
  - @adminium/manifest@0.2.9

## 0.2.8

### Patch Changes

- 7b0e544: **Settings → Translations keeps every accessible name it can find.** The server
  refuses to save an empty translation for a string that is a control's accessible
  name, such as an icon-only button's label, a field's label or a tooltip. The
  list of those strings had fallen behind the screens. It held 1,294 keys and
  missed, among others, the app install wizard's labels and the onboarding
  wizard's show-password toggle, so those could be blanked, leaving a control with
  no name.
  
  The list is now built by parsing the source instead of matching two patterns, so
  it also finds a key that reaches a name through a condition, a `??` fallback, a
  translator imported under another name, or a field descriptor. It holds 2,402
  keys. Those strings can still be translated. They just cannot be left empty.
- 3d627e5: **Uploading an add-on asks only for the file and its hash.** The "Upload a
  package" card on Studio → Add-ons used to ask for the add-on key and version as
  well. The server staged the package under whatever was typed, and nothing
  checked the typed key against the manifest. A key that did not match installed
  without complaint and then served no bundle, because an add-on's bundle URLs
  are built from its manifest's key.
  
  The server now reads the key and version from the package's `manifest.json`,
  which is inside the bytes the integrity value verifies. The card shows what it
  read ("Uploaded Holiday Calendars 1.0.0 · Install it from the list above") and
  clears the file and hash for the next package. The hash is still required, and
  still has to come from somewhere other than the file itself, such as
  `npm pack --json`.
  
  The upload now runs the full manifest validator. A manifest that does not
  validate, one from a publisher other than Adminium, or an app's manifest is
  refused on the card instead of after the package is staged. Refusals say what
  was wrong: no `manifest.json`, an integrity value that does not match, or an
  archive that cannot be read (with its reason code).
  
  `POST /api/v1/add-ons/upload`: `key` and `version` are now optional. A caller
  that still sends them has them checked against the manifest, and a mismatch is
  refused with `KEY_MISMATCH` or `VERSION_MISMATCH` before anything is written.
  The reply gains `name`.
- d1d11d4: **Micro-SaaS apps install on Postgres and MySQL.** Reported against 0.2.7:
  installing online-ordering, clinic-desk or hotel-reservations failed at the
  database step with
  
      creating "menu_items" failed: error: foreign key constraint
      "fk_menu_items_category_id" cannot be implemented
  
  The installer created every foreign-key column as `varchar(36)`, the type of an
  `id` key. Every add-on keys its tables with `id`, so add-ons installed fine. The
  apps key theirs with `int` (and hotel-reservations also with `text`), and
  Postgres and MySQL both refuse a foreign key whose column type differs from the
  key it references. SQLite does not check this, which is why the tests passed.
  All five published apps failed on both server engines. Only three were tried.
  
  A foreign-key column now takes its target's key type: the declared type when the
  install creates that table, and the live database type when the table already
  exists. On MySQL, a `text` primary key, and any foreign key that points at one,
  is now `varchar(255)`. MySQL cannot index a `TEXT` column without a prefix length,
  so hotel-reservations' `room_types` would otherwise fail on MySQL even with the
  foreign keys fixed.
  
  A failed install already leaves nothing to clean up. Tables it created before
  the error are skipped on retry, so installing the app again completes it.
- 3d627e5: **Uploading an app asks only for the file.** The install wizard's bundle step
  used to ask for the app key and version. The server staged the bundle under
  whatever was typed, and a key that did not match the bundle's manifest uploaded
  fine, then failed on the next step:
  
      The bundle was uploaded as "clinicx" but its manifest declares "clinic".
  
  The bundle already says which app it is, so the server now reads the key and
  version from its `manifest.json` during the upload and returns them with the
  app's name. The wizard's later steps use what the server returned. Stepping back
  after an upload shows the app it read ("Install Clinic Desk · 0.1.1"), with an
  option to upload a different bundle. The optional integrity field stays.
  
  A manifest that does not validate, or that belongs to an add-on, is now refused
  on the bundle step, where the file was chosen. Both used to be staged and then
  refused at the plan step. Refusals at upload also say what was wrong: no
  `manifest.json`, an integrity value that does not match, or an archive that
  cannot be read (with its reason code), where they used to say only "The
  uploaded bundle was refused."
  
  `POST /api/v1/apps/upload`: `key` and `version` are now optional. A caller that
  still sends them has them checked against the manifest, and a mismatch is
  refused with `KEY_MISMATCH` or `VERSION_MISMATCH` before anything is written.
  The reply gains `name`.
- Updated dependencies [7b0e544]
- Updated dependencies [3d627e5]
- Updated dependencies [3d627e5]
  - @adminium/i18n@0.2.8
  - @adminium/engine@0.2.8
  - @adminium/llm@0.2.8
  - @adminium/adapter-mysql@0.2.8
  - @adminium/adapter-postgres@0.2.8
  - @adminium/adapter-sqlite@0.2.8
  - @adminium/schema-import@0.2.8
  - @adminium/add-on-contracts@0.2.8
  - @adminium/manifest@0.2.8
  - @adminium/meta@0.2.8

## 0.2.7

### Patch Changes

- 5445805: **A dropped Postgres connection no longer takes the server down.** Reported
  against 0.2.6: onboarding moved the meta store onto a remote Postgres, and a
  while later the process died with
  
      Error: read EADDRNOTAVAIL
      Emitted 'error' event on BoundPool instance at: Client.idleListener
  
  `pg` reports a connection that dies as an `'error'` event, and an `'error'`
  event with no listener is an uncaught exception, so the process exits. Anything
  that ends a connection can trigger it: a laptop's network changing (macOS raises
  EADDRNOTAVAIL), a provider's idle cutoff, a failover, `pg_terminate_backend`.
  Which emitter reports the death depends on where the client was:
  
  - **idle in the pool**: the pool emits. The meta store's pool had no listener at
    all, and this was the reported crash. The data pool that reads rows already
    had one.
  - **checked out**: the client itself emits. pg-pool detaches its own listener
    for the checkout and kysely never attaches one, so a connection lost under a
    running statement, inside a transaction, or handed out again before the pool
    noticed crashed the process through **both** pools. The meta store holds a
    client for a whole migration pass and for a relocation's copy.
  
  Both pools now listen on the pool and on every client. A statement that was
  running still rejects with the error, where it is reported, and the next checkout
  opens a fresh connection. MySQL is unaffected: every `mysql2` pool connection
  already listens for its own errors.
- Updated dependencies [5445805]
  - @adminium/adapter-postgres@0.2.7
  - @adminium/adapter-mysql@0.2.7
  - @adminium/adapter-sqlite@0.2.7
  - @adminium/add-on-contracts@0.2.7
  - @adminium/engine@0.2.7
  - @adminium/i18n@0.2.7
  - @adminium/llm@0.2.7
  - @adminium/manifest@0.2.7
  - @adminium/meta@0.2.7
  - @adminium/schema-import@0.2.7

## 0.2.6

### Patch Changes

- ce438a0: Browsing add-ons is a browse surface now, not a list of slugs.
  
  **Two defects, both in the catalog projection.** The browse route derived a
  catalog row's name as `entry.name['en_US']`, but the feed keys rows `en`, `de`,
  `zh-cn` — `en_US` has never been present, so the fallback fired every time and
  every online add-on was labelled with its own slug (`barcode-labels`, not
  `Barcode Labels`). Fixing that one key would still have thrown away the seven
  other translations the feed already carries, so the row is now resolved against
  the caller's locale: exact tag, then the normalised tag (`zh_CN` → `zh-cn`, the
  leg without which both Chinese locales silently render English), then the
  language subtag, then `en`.
  
  **The reply carries what the cache already held.** `categories`, `tagline` and
  `connectKind` were parsed from the feed, cached to disk, and then projected away.
  They are now in the DTO, so the page can show what an add-on is and whether
  installing will ask for a credential — the one permission-shaped fact on a card,
  with everything else about an add-on's reach left to the install plan, which is
  the security surface.
  
  **The page is the comp again.** draws a category rail with per-category counts, a
  search box and a card grid; the shipped page rendered a flat list of names. The
  browse half moves to its own component and gains all three, plus distinct empty
  states for "this build shipped none", "nothing matched your filter" and "the
  catalog is on but found nothing".
  
  Browsing remains a disk read: no page load, category click or search makes an
  outbound request.
- f73fffc: Three message groups leave the eagerly bundled `common` catalogue: `dataio`
  (the import wizard, exports manager and export builder), `files` (the Files
  library and its upload dialog), and `email`. All three are deferred namespaces
  now, fetched by the surface that owns them.
  
  `common` ships in every user's first load, so a key living there is paid for on
  every route by every user no matter how lazy its surface is. 422 keys had
  collected there that no first paint can render — and 143 of them are `email`
  keys whose every call site is in the server's email-template machinery, i.e.
  text a browser can never display.
  
  **Operators with customised translations:** meta migration `0029` re-files
  overrides written against the old `common:dataio.*` / `files.*` / `email.*`
  addresses. Three keys did not move — two page titles that a statically imported
  route factory reads, and the page-files template's upload hint — so overrides on
  those are COPIED to the twin they now resolve through (`common:nav.imports`,
  `common:nav.exports`, `ui:templates.files.uploadsUnavailable`) rather than only
  moved.
  
  Server-rendered email also needed `createServerI18n` to load the deferred set
  explicitly. Without it every non-English recipient would have silently received
  English — silently, because each call site supplies its own English default, so
  there is no missing-key error to notice.
- f2fd258: Email templates become email documents (WS-A/WS-B). Migration 0026 gives
  `adminium_email_templates` a kind (template | campaign), a category, a fixed footer, a
  preheader, a per-document brand, attachments, archiving and starter provenance, and
  adds `adminium_email_blocks` (saved sections) and `adminium_email_runs` (campaign
  runs). The renderer speaks the comp's 24 block types, draws the brand banner and the
  envelope footer, and references the brand mark and Files images by CID; delivery reads
  attachment bytes from the file store right before `sendMail` and fails loudly on a
  missing file. Twelve localizable starters ship behind `GET /email-templates/starters`.
  
  Routes: `PUT /email-templates/:key/:locale` and `POST /email-templates/:key/test-send`
  are retired — the editor saves explicitly through `PUT /email-templates/:id`,
  and a test send carries the on-screen document (`POST /email-templates/:id/test-send`,
  up to ten recipients). New: create (blank or from a starter), duplicate, add a
  language variation, start a campaign from a template, archive/restore, delete
  (a built-in resets instead), export/import of a JSON bundle, and saved blocks
  under `/email-blocks`. Settings gain `email.senders` and
  `email.maxAttachmentBytes`.
  
  Campaigns, phase 1: `POST /email-templates/:id/send` (workspace users, optional
  roles, now or scheduled) creates an `adminium_email_runs` row and one
  `email.campaign-run` job; `POST /email-templates/:id/audience/preview` counts
  recipients and opt-outs; `GET /email-templates/:id/runs` lists a campaign's
  runs; `POST /email-runs/:id/cancel` cancels a scheduled run or cooperatively
  stops a running one. The `email.campaign` notification kind is the opt-out;
  `email.campaign.sent` tells the creator how many were sent and failed.
  
  Dashboard: the Email templates manager is rebuilt to the design (WS-C):
  Templates/Campaigns trays with counts, group by topic or language, gallery and list
  layouts remembered per browser, the actions menu (import, senders, export, settings,
  archived), inline rename, duplicate and delete with Undo, archived mode with restore
  / delete for good / reset to built-in, the New modal with the twelve starters and
  *Your templates* for campaigns, and the import modal. The old autosaving page under
  `pages/builders` is gone; the editor route (`/email-templates/:id`) shows the
  document's facts until the new editor lands.
  
  The Email templates surface's messages move to a deferred `email` namespace
  (`DEFERRED_NAMESPACES`), loaded by its two routes like the studio's: the
  strings no longer ship in every user's entry chunk. `GET /i18n/bundle/:locale/email`
  serves it; the overrides budget counts it.
  
  The editor (39 WS-D/WS-E): a live canvas of the 24 block kinds plus the two
  legacy ones, inline subject and preheader, the inspector's Sections and Design
  tabs (five panels, a rows editor, eight style axes, saved blocks), explicit save
  with `Ctrl/⌘+S`, sixty steps of undo, a discard-changes guard, language
  variations with the mirror question for structural edits, the image picker
  (workspace files, upload with the connection rule, https URLs), workspace
  documents as attachments, test sends of the on-screen document to several
  addresses, and — for a campaign — *Send campaign* (workspace users by role,
  now or scheduled, the live recipient count), the *Scheduled · time* / *Sending
  · N %* chip with an explicit cancel, and live progress on the run's job channel.
  Every string of the surface, the twelve starters and the blank copy are in all
  eight languages. Two guides (`guides/email/`, `guides/email/campaigns/`) document
  templates, campaigns, attachments, senders, opt-out and what is not tracked.
- a828566: **The public surface can generate a value.** A scope resource's `defaults` may
  now carry `{"$generate": "uuid"}` or `{"$generate": "now"}`, resolved
  server-side per request.
  
  Nothing on the public create path generated anything before: add-on DDL emits no
  column defaults, `insertRow` writes what it is handed, and scope `defaults` were
  static JSON — so every add-on table row in existence was written by an add-on's
  server half. An anonymous visitor could not create a row at all, and both ways
  round it are refusals: a writable primary key is a compile error, and browser
  code may not reach `crypto`. This is the smallest primitive that closes it, and
  it is general — every app whose intent rows sit on an `id`-typed table needs
  exactly this, and `created_at` needs it too.
  
  `compileScope` refuses a sentinel that is malformed, names an unknown generator,
  or sits on a column the same resource lists `writable` — a generated value
  exists precisely because the caller may not choose it, and a document that says
  both is a contradiction a reader can resolve two ways. It also now checks
  `defaults` against the schema snapshot, which was the one list it never did.
  
  Two fixes travel with it, both owed with or without any add-on:
  
  - **A public write is published to the widget-data stream.** `routes/data` has
    fanned every write out to `widget-data:<connection>:<table>` since the widget
    registry shipped; the public routes published nothing, so a dashboard page
    bound to a table a customer can write to learned about that write only on its
    next refetch. The row is masked by the same publisher as every other frame on
    that channel.
  - **The sentinels resolve on create and are dropped on update.** `defaults` are
    applied on both paths, which is harmless for a literal and a data-loss bug for
    a generated one: a visitor patching their own row would have been handed a
    fresh primary key each time.
  
  Both generators round-trip on postgres, mysql and sqlite. The instant is
  formatted per dialect — MySQL's `datetime` refuses the ISO form the other two
  want, and no single JavaScript value satisfies all three drivers.
- cb398f1: The Report builder ships at `/report-builder`: a two-collection manager
  plus a block editor, over a new envelope — a report is a header (kicker · title ·
  subtitle) plus an ORDERED ARRAY of self-contained blocks, each with its own title,
  width and visibility, drawn from a palette of 25 kinds. Migration 0030 adds
  `adminium_report_documents` (prefix `rpt`): one table, two kinds (template |
  report), the comp's three-value status (draft | sent | live), a starter key, a
  soft `origin_id`, the manager's `position` and a denormalised `summary`.
  
  Not Scheduled Reports. That surface keeps `/reports`, its `reports.*` keys, the
  `rep` prefix and `system:reports:manage`; this one is `/report-builder`, the
  `reportBuilder` namespace, `adminium_report_documents` and
  `/api/v1/report-documents`, and its writes ride `system:settings:manage` like
  the other two document surfaces. No permission key is added.
  
  Server: nine routes in the invoice surface's shape — list with unfiltered tab
  counts, the twelve starters, detail, create (blank or from a starter), the
  explicit `PUT` save that re-derives the summary, inline rename, duplicate,
  delete, and `POST /:id/from-template`, which copies a template's body into a
  new report and records its origin. The envelope decodes leniently and holds
  both inline-image slots to the existing caps; a block of an unknown kind
  becomes a labelled placeholder rather than a card nobody can explain.
  
  Dashboard: the manager (Templates/Reports trays with counts that ignore the
  search box, client-side search over name · title · kicker, gallery and list
  layouts remembered per browser, four empty states, inline rename, duplicate
  with Undo, delete behind a confirm, the New modal with twelve starters and
  *Your templates* for reports) and the editor (the 25-kind palette, the always-
  light sheet with its background image and tint, the block stack with drag and a
  keyboard reorder, half-width blocks, the *Show in export* flag, an inspector
  whose 25 field groups each carry Width · Show · Delete, explicit save with
  `Ctrl/⌘+S`, sixty steps of undo and a discard guard). A template's primary
  saves; a report's *Publish* saves and marks the row Published. Below `lg` the
  inspector becomes a drawer and the palette an *Add block* sheet.
  
  Two gaps in the design are filled with its own patterns: the image block gains
  the background's Upload / Replace / Remove row, and a KPI metric gains the
  *Delta* field that makes its rendered delta reachable. Two of the design's own
  defects are corrected: the block label/glyph pair is a record with named fields
  (the pair ships swapped for four kinds), and a card's glyph rides its row
  rather than a title match, so renaming a report never changes its icon.
  
  Every string of the surface, the twelve starters and the seeded block content
  are in all eight languages, in a deferred `reportBuilder` namespace loaded by
  its two routes — the strings never ship in a user's entry chunk.
- Updated dependencies [ce438a0]
- Updated dependencies [ce438a0]
- Updated dependencies [ab6314e]
- Updated dependencies [9f47a62]
- Updated dependencies [f73fffc]
- Updated dependencies [8fb86bf]
- Updated dependencies [f2fd258]
- Updated dependencies [8fb86bf]
- Updated dependencies [3a38695]
- Updated dependencies [65f69df]
- Updated dependencies [cb398f1]
- Updated dependencies [ce438a0]
  - @adminium/i18n@0.2.6
  - @adminium/add-on-contracts@0.2.6
  - @adminium/meta@0.2.6
  - @adminium/manifest@0.2.6
  - @adminium/adapter-postgres@0.2.6
  - @adminium/engine@0.2.6
  - @adminium/llm@0.2.6
  - @adminium/adapter-mysql@0.2.6
  - @adminium/adapter-sqlite@0.2.6
  - @adminium/schema-import@0.2.6

## 0.2.5

### Patch Changes

- c5afd13: No functional change — a re-cut of v0.2.4, whose image never promoted: the
  release's with-meta smoke used `docker compose up --wait`, which fails the
  moment the app's first boot exits on a not-yet-ready Postgres — the exact
  startup race `docker-compose.yml` documents as covered by
  `restart: unless-stopped` (the container was healthy, migrated, and had seeded
  all six bundled add-ons two seconds after the verdict). The smoke now polls
  readiness on the design's own terms, and this release is the first whose image
  carries the bundled add-on set on `:latest`.
- @adminium/adapter-mysql@0.2.5
  - @adminium/adapter-postgres@0.2.5
  - @adminium/adapter-sqlite@0.2.5
  - @adminium/add-on-contracts@0.2.5
  - @adminium/engine@0.2.5
  - @adminium/i18n@0.2.5
  - @adminium/llm@0.2.5
  - @adminium/manifest@0.2.5
  - @adminium/meta@0.2.5
  - @adminium/schema-import@0.2.5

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
- @adminium/adapter-mysql@0.2.4
  - @adminium/adapter-postgres@0.2.4
  - @adminium/adapter-sqlite@0.2.4
  - @adminium/add-on-contracts@0.2.4
  - @adminium/engine@0.2.4
  - @adminium/i18n@0.2.4
  - @adminium/llm@0.2.4
  - @adminium/manifest@0.2.4
  - @adminium/meta@0.2.4
  - @adminium/schema-import@0.2.4

## 0.2.3

### Patch Changes

- 36fb706: The Studio add-ons page can now acquire an add-on, not just install one that is
  already there.
  
  Three things it could not do before, and each was missing for its own reason.
  
  **A download is a job, and the page treated it as a request.** `POST
  /add-ons/download` answers `{ jobId }` the moment the work is enqueued — the
  bytes arrive later, on the worker, with its retries and its cancellation. The
  page reported success on that reply, so an operator saw "done", refreshed, and
  found nothing staged. It now follows the job to an actual terminal state and
  shows what step it is on. A failure is reported as the failure it was, with the
  server's own reason, rather than as a download that quietly did not happen.
  
  **Sideload had no surface at all.** The route existed; nothing in the product
  reached it, which left an air-gapped operator with a documented capability and
  no way to use it. The form asks for the package, its key, its version and its
  `sha512-…` integrity — and the hash is required rather than optional. That path
  runs the identical verify-then-hardened-unpack a registry download runs, one
  code path for bundled, npm and upload, so it needs the same thing a download
  gets from the registry: a hash supplied by something other than the bytes being
  checked. `npm pack --json` prints exactly that value, so the person doing the
  sideloading can produce it without trusting this page. Computing it from the
  uploaded file would have been verifying the bytes against themselves.
  
  The key and version are asked for rather than read out of the tarball,
  deliberately: the store's directory grammar is `<key>/<version>/`, and deriving
  either from a filename an operator can rename is how a package ends up staged
  under somebody else's name.
  
  **The online-catalogue switch had no route to write to.** It is a
  settings-registry boolean, and every other one lives under `/settings/*` — which
  is gated on `settings.manage`. That is precisely the permission the add-on wave
  spent a task un-reserving `manifests.manage` to avoid: a switch deciding whether
  this deployment talks to a package registry is not the same authority as
  renaming a workspace. So it is `PUT /api/v1/add-ons/catalog`, under the add-ons'
  own permission, audited like everything else there.
  
  The reply carries something the design did not anticipate. `ADMINIUM_NETWORK_FEATURES=off`
  and desktop air-gap mode outrank the stored setting, so an operator can switch
  browsing on and have it stay off. The route reports the **effective** state plus
  whether an environment veto is overriding it, and the page says so in words — a
  toggle that springs back with no explanation reads as a broken page rather than
  as a policy.
  
  The plan also asked for a cache invalidation hook here, on the pattern the
  public-API gate uses. There is nothing to invalidate: the catalog client reads
  the setting on every call and caches nothing. Building the hook would have been
  a no-op with a name implying otherwise.
  
  Fourteen new strings across all eight locales, German and French translated, the
  rest drafted from English and marked for review the way the i18n gate expects.
- 4d68dc9: A package can now reach a deployment over HTTP: browse, refresh, download,
  sideload, discard, upgrade.
  
  The loop had a hole in the middle. The store, the catalog client and the two
  acquisition jobs all existed, and nothing enqueued a download — so a package
  could only arrive through the image's bundled seed, and install had nothing to
  install otherwise. These are the six routes that close it, all behind
  `manifests.manage` and all audited.
  
  **Browse never touches the network.** `GET /add-ons/catalog` is a disk read:
  the packages already staged, merged with whatever the last refresh cached, each
  row labelled with where its bytes would come from and whether anything has to be
  downloaded first. That is what makes the page work identically on an air-gapped
  install, and what stops a page load from becoming an outbound call nobody asked
  for. Refresh and download refuse with a reason when the online catalog is off,
  checked at the route as well as inside the job — an operator pressing a button
  deserves an answer, not a job that reports "disabled" into a log they are not
  reading.
  
  **Sideload runs the identical path as a download.** D4 makes it a first-class
  source rather than an escape hatch, so an uploaded tarball goes through the same
  verify-then-hardened-unpack the npm path uses: same integrity check, same
  allowlist extractor, same tree pin, same staged result. An air-gapped operator
  gets the same guarantees rather than a softer set. The tarball travels as a raw
  `application/octet-stream` body with the two scalars as query parameters,
  because this server has no `@fastify/multipart` and adding one for a single
  route would be a new dependency on the RCE path — the established idiom here is
  a scoped content-type parser plus a route-scoped `bodyLimit`.
  
  **Declining to install is not a dead end.** A staged package can be discarded
  without installing it first, which is the only way downloaded bytes an operator
  decided against ever leave the disk. Discarding the version that is *installed*
  is refused: that path is uninstall, which has different consequences and its own
  confirm.
  
  **Upgrade is a version bump, not a reinstall.** The hosts an add-on is mounted
  on and the credential it was given both survive it. The staged tree is re-hashed
  against its unpack-time pin and re-validated through the full validator, so an
  upgrade cannot smuggle past the publisher gate what an install could not; and
  `attaches` is re-checked, because a new version may have dropped a host this
  instance is currently mounted on and upgrading into that would leave an
  attachment the manifest no longer claims to support. Older version directories
  are pruned only after the upgrade verifies, so a failure anywhere above leaves
  the running version on disk.
  
  One thing the tests found: discarding the only staged version left an empty key
  directory behind, and `keys()` — which matches directory names against the key
  grammar — went on reporting an add-on with no bytes anywhere. It now sweeps the
  key directory when its last version goes, guarded on emptiness so an upgrade
  pruning an old version does not take the key with it.
- 4d68dc9: An add-on can be connected with an API key, and disconnecting proves what it
  promised.
  
  `POST /api/v1/add-ons/:key/connect` takes the add-on's own `secret: true`
  setting values, encrypts them under the add-on credential key, and reports the
  add-on connected. `DELETE` on the same path removes them. Both are behind
  `manifests.manage`, both audited.
  
  **The manifest decides which fields a credential has.** A key it does not
  declare is refused rather than stored, and so is a partial set — a credential
  store that accepts whatever it is sent is one nobody can audit, and a typo'd
  field would otherwise sit there forever looking like a configured secret. A
  non-secret setting sent as a credential is the same mistake and gets the same
  answer: `demo_transport` is configuration, not a key.
  
  The two kinds that are not `api-key` fail differently on purpose. An add-on
  declaring `connect.kind: "none"` is told it needs no connection and works as
  soon as it is enabled — that is a fact about the add-on, not a problem with the
  request. An `oauth2` add-on is told this build cannot complete the flow yet,
  which is a different thing from bad input and should not read as one.
  
  **Disconnect is one delete against a table that holds only secrets.** Nothing
  touches the data source, the manifest row, or its attachments, which is what
  makes "disconnecting keeps your data" a property of the code rather than a
  promise in a dialog. The reply says both halves back, and the add-on stays
  installed and attached with `connected: false`.
  
  The audit row for a connection records the field NAMES and never the values.
  It exists to say a connection was made — not to write the secret a second time,
  into a table with different retention.
  
  **One gap closed on the way past.** Install was calling `addOnManifestSchema`
  rather than `validateManifest`, so it checked the manifest's shape and skipped
  the policy layer — which meant the publisher gate (the control those rulings
  actually name) was not running at install, and neither was
  `FRONTEND_SECRET_LEAK`, the rule standing between a credential and a browser.
  Both run now, on the real installed manifest rather than only in the add-on
  repo's CI.
- 4d68dc9: Add-on egress is now enforced, and an installed bundle is checked on read.
  
  Both were declared and neither was enforced. An add-on's outbound access is an
  exact-hostname allow-list, and until now that list was a field in a JSON
  document nothing consulted at runtime — the validator refuses
  `outbound-http` without a non-empty list, which makes the declaration
  well-formed and stops nothing at the moment a call is made.
  
  **The guard is a predicate, tested as one.** Deciding whether a URL is reachable
  is split out from the client that fetches, because that predicate is where a
  bypass would live and testing it through a fetch mock hides half the cases. It
  refuses a suffix that merely ends with an allowed host and a prefix an allowed
  host merely ends with; credentials in the URL, because `https://evil@allowed/`
  has hostname `allowed` and a guard reading only the hostname passes it; every
  scheme but https; a trailing dot, which is the same host to DNS and would
  otherwise be a free bypass of an exact match; a literal IP, by its own name
  rather than as an ordinary miss, since D14's grammar bans IPs from the list so
  adding one would never help; and a non-default port, because the grammar has no
  way to declare one and permitting it would invent an authority the manifest
  cannot express.
  
  Redirects are refused rather than followed. That is the load-bearing one: a
  hostname check necessarily runs on the URL *before* the request, so `fetch`'s
  default would let an allowed host answer `302 Location: https://anywhere` and be
  obeyed. Responses are metered while streaming, because the add-on runs in this
  process and a body big enough to exhaust memory takes the whole server with it.
  Every refusal lands in the audit log as `add-on.egress-refused`, with the add-on
  as the actor rather than whoever happened to trigger the code path — that row is
  the operator-facing point of the whole guard, since an add-on quietly reaching
  for a host it never declared is exactly what nobody would otherwise find out
  about.
  
  **What it does not do is stated where it can be read.** says an undeclared call
  "fails at the socket". It does not, and it cannot while D13 runs server halves
  in-process: an add-on can reach `globalThis.fetch` or `node:net` directly, and
  nothing short of a process permission model or a child process would stop it. What
  exists is a client that refuses, handed to the add-on so it has no reason to build
  its own. The control against a *hostile* add-on remains the first-party publisher
  gate; this is the control against an honest one with a bug or a dependency that
  phones home. Both are worth having, only one is a sandbox, and neither is called
  one — including in a test that asserts the limit so it sits next to the thing that
  has it.
  
  **Bundle serving pins one hash and re-checks it.** The store already records a
  per-file sha256 when a package is unpacked, so that is the hash the SRI value is
  derived from *and* the hash the bytes are re-checked against on every read —
  one number, so what a host is told to pin and what the server will serve cannot
  drift apart. A bundle edited on the data volume after install is refused rather
  than served into a host page. Only paths the manifest *declares* are servable,
  checked before the store's own containment check sees the request, so asking for
  `package.json` is a 404 rather than a served byte.
  
  The route lives inside `/api/v1` rather than `/add-ons/<key>/client.js`. Everything
  outside `/api/` in this server is invisible to all three route ratchets and inherits
  neither the auth hook nor rate limiting, and since the bundle URL is *served* in the
  list reply rather than hardcoded by a host, its shape was free to choose — so it
  went where the guarantees are. No CSP change was needed either: `script-src` is
  already `'self'` and the bundle is same-origin, so "extends it with the add-on
  origin" describes an origin that does not exist.
- 4d68dc9: Fix: the add-on list and bundle routes were unauthenticated.
  
  `GET /api/v1/add-ons` and `GET /api/v1/add-ons/:key/bundle/*` both carried a
  docblock saying they were authenticated. Neither carried a guard. This server
  has no ambient auth hook — every route guards itself, and a route that names no
  guard has none — so the prose was the entire control.
  
  Anonymously, the first returned every installed add-on: its key and version,
  **whether a credential is stored for it**, the exact hostnames it is permitted
  to contact, and the URL of every bundle it ships. The second then served those
  bundles. Together that is a map of an operator's integrations, and the code
  behind them, handed to anyone who asked for it.
  
  Nothing could have caught it. The route-tree test sees a route's URL and verb
  and never its guards; the RBAC suites test what a guard does rather than which
  routes wear one; and every route exercised in the add-on suite passes through a
  request the harness has already authenticated. It was found by the wave's
  acceptance round trip, on its first real run against a spawned server — which is
  the argument that plan's D6 makes for having one.
  
  Both routes now say `requireAuth`, and the gap is closed two ways rather than
  one: a sweep over the registered route options fails if any add-on route
  declares no guard at all, and an anonymous request to each of the two routes a
  connected host reads expects a 401. The first is the ratchet, the second is the
  behaviour.
  
  This is also why connected add-on mode is a hosted build only. A standalone
  build carries a publishable key and no session; only an app Adminium serves
  itself is on an origin where the operator's session cookie applies.
  
  Three more fixes ride along, all found the same way — by asking a running server
  rather than a suite.
  
  `AddOnOAuthError` is a plain `Error` and no route mapped it, so every OAuth
  refusal rendered as a 500, including "this add-on's manifest points its
  authorize URL at a host it never declared" — sending an operator to read server
  logs for a problem in a manifest. All six of its reasons are client-visible and
  actionable, and they are 422s now.
  
  `GET /add-ons` used to read and re-hash every bundle of every installed add-on
  to produce an integrity value the unpack-time pin already held. Two costs, one
  of them serious: a full read plus a SHA-256 per bundle on a route a host calls
  on every page load, and — because the store's error type is also a plain `Error`
  — a single tampered or truncated file rendered as 500 INTERNAL and took the
  whole list down with it, for every add-on and every user. "Somebody edited a
  package on the data volume" is the one signal that check exists to raise, and it
  was arriving as an internal fault. The list reads the pin now and reports a
  bundle it cannot vouch for by omitting it; the bundle route still re-hashes the
  bytes it actually serves, which is where "checked on read" means something.
  
  `POST /add-ons/upload` buffered up to 32 MB before any guard ran. Body parsing
  precedes `preValidation` and `preHandler`, so both the permission check and the
  CSRF check saw those bytes only after they were in the heap — and the route sat
  in the general API bucket at 300/min rather than the file-bytes bucket at
  30/hour, giving the largest upload in the server the loosest budget in it. It
  now carries an `onRequest` guard, which is the only phase available before the
  parser, and the right bucket.
  
  And the round-trip script itself is added, so the next person does not have to
  build one to find the next defect of this shape.
- 4d68dc9: All three connect kinds now work: OAuth2 lands, host-run, with PKCE.
  
  A subset was refused — *"shipping two of three means one of four add-ons
  cannot be connected, which is a dead entry in a list the user can see"* — so
  this closes it. `import-canva` is connectable.
  
  **Adminium runs the flow, which is what makes acceptance #2 true.** The add-on
  declares where to authorize and gets handed an access token when there is one;
  it never holds the client secret, never sees the code verifier, and never
  performs the exchange. PKCE sits on top of a confidential-client flow
  deliberately: the authorization code travels back through a browser, and a
  verifier the browser never saw is what makes an intercepted code useless alone.
  
  **The OAuth endpoints are held to the add-on's own egress allow-list.** The
  manifest validator requires an `oauth2` connect to declare both URLs and does
  *not* require their hosts to appear in `network.allow` — so an add-on could
  declare a token endpoint at `evil.example` while its allow-list said
  `api.canva.com`, and Adminium would have POSTed a client secret and an
  authorization code to a host the operator never consented to. That is closed
  here, and the exchange goes through the same guarded client an add-on's own
  calls use, so there is one allow-list enforced in one place. It is re-checked on
  refresh, not only at connect.
  
  **Completion is a POST, not a GET callback.** The provider redirects the browser
  to a dashboard page, which reads the query and posts it. That keeps the
  side-effecting route a POST — carrying CSRF protection, the audit marker and
  rate limiting — rather than a GET that mutates, which this server's route
  ratchets would not even see.
  
  The pending flow lives in memory, mirroring `bridge/store.ts`: single-use so a
  replayed code is inert, short-lived, bounded so looping on start cannot grow the
  heap, and never on disk, because the verifier and the client secret are live
  credentials for the ninety seconds someone spends on a consent screen. The
  limitation is stated rather than left to be discovered: a multi-process
  deployment can land the completion on a process that did not start the flow.
  
  Two smaller decisions worth naming. A refresh response that omits
  `refresh_token` means *keep the one you have* — dropping it there would silently
  make the grant one-shot. And the token endpoint's error body is never echoed
  into an error message: an OAuth error routinely reflects the parameters it was
  sent, which here includes a client secret, and that message reaches an
  operator's screen and the log. What an add-on can see of an OAuth credential is
  the access token and nothing else — not the client secret, and not the refresh
  token, which is the long-lived half a compromised add-on could use to mint
  access tokens after being disconnected.
- 4d68dc9: Add-ons can now be acquired: a package store, a hardened unpack, and a catalog client.
  
  Plan 26 specs everything that happens once an add-on package is on local disk —
  validate, install, connect, enable per surface, uninstall — and deliberately
  assumes the package is already there. Nothing put it there. This is the
  acquisition half: where a package comes from, how its bytes are authenticated,
  and how they get onto disk without the archive being able to decide where.
  
  **The store** (`apps/server/src/add-ons/store.ts`) keeps packages at
  `<ADMINIUM_DATA_DIR>/add-ons/<key>/<version>/`, a sibling of `files/` on the
  same named volume, so downloads survive an image upgrade the way exports and
  backups already do. It clones `files/storage.ts`'s fail-closed discipline and
  adds the two things a code package needs that a byte blob does not: a version in
  the path, and a tree that is written atomically. `adminium_files` was not reused
  — a `file_<ULID>` key has nowhere to put a version, `FileKind` has no member
  that fits, and a package is a tree the runtime serves individual files out of,
  not a blob.
  
  **Unpack treats every archive as hostile** (`add-ons/archive.ts`). It has to: an
  add-on ships a server half that runs in-process, so distribution is an RCE
  channel, and the publisher gate in `@adminium/manifest` cannot run until
  `manifest.json` has already been extracted — the field it reads lives inside the
  attacker's archive. So the reader is an allowlist. Symlink, hardlink, device,
  FIFO, PAX and GNU long-name entries are refused by name rather than skipped;
  absolute paths, `..` components, backslash separators and control bytes are
  refused; the header checksum is verified; GNU base-256 size fields are refused
  (they describe members over 8 GiB, three orders of magnitude past the cap, so in
  practice they only appear from something trying to confuse a size check); a
  duplicate path is refused, because last-write-wins is how you show a scanner one
  file and the runtime another. Archive mode bits are read for the checksum and
  then discarded — files land 0o600 whatever the tarball asked for.
  
  Decompression is bounded by measurement, not by hope. `gunzipSync` would
  materialise the whole expansion before any cap could look at it, so the reader
  streams through fflate's `Gunzip` and aborts from the chunk callback; fflate
  flushes on a fixed internal buffer, so overshoot past the cap is one chunk —
  16 MiB for 64 MiB, 256 MiB and 1 GiB bombs alike, since the first chunk does not
  scale with the bomb. Worst-case allocation is the cap plus 16 MiB regardless of
  what the archive claims. No new dependency was added for any of this: `fflate`
  was already here for the export/backup zip paths, and a hand-written strict
  header reader is more auditable on an RCE path than a general-purpose extractor
  being argued out of extracting. The strictness costs nothing in compatibility —
  a real `npm pack` tarball is pure USTAR, regular files only, every path under
  `package/`, which is what the reader accepts.
  
  **The stage-to-install window is closed by a tree pin.** The data volume is
  shared, writable state, so between unpack and install anything with write access
  could edit the tree. `stage()` records a per-file sha256 manifest; `verifyTree()`
  re-checks it before install parses a byte, and refuses an ADDED file as well as a
  changed one — pinning only the files you know about would let a writer drop an
  extra module beside them for the runtime to load.
  
  **The catalog client** (`add-ons/catalog.ts`) is built on the telemetry client's
  precedent, including the part that matters: the off-switch is checked before a
  URL is constructed, so there is no code path from a disabled client to `fetch`.
  Two independent vetoes, either sufficient — `ADMINIUM_NETWORK_FEATURES` for
  whoever owns the process environment, and a new default-off
  `addOns.catalogEnabled` setting for whoever administers the instance. Exactly two
  hostnames are reachable, both module constants; the tarball URL is the one
  address that arrives as remote data, so its host is compared with `===` against
  the registry constant before it is fetched. The feed schema is `.strict()`, which
  is what makes deferred monetization a rule rather than a coincidence: a feed
  carrying `price`, `tier` or `licenseKey` is refused, not ignored. Versions are
  exact — the schema rejects `latest`, `^1.0.0` and `1.x` outright.
  
  `add-on-network-isolation.test.ts` proves the off-path the way
  `telemetry-network-isolation.test.ts` does, with a recording thrower over fetch
  and node net/http/https: a client that swallowed its own fetch failures would
  otherwise turn "off means off" into "off means we tried", and a
  non-throwing-result assertion would not notice.
  
  The transport carries three properties that the exact-hostname rule needs and
  that a plain `fetch` call does not give you. **Redirects are refused, not
  followed** — this is the load-bearing one. A host check necessarily runs on the
  URL *before* the request, so with `fetch`'s default a `302 Location:
  https://evil.example/x.tgz` out of the registry would be followed silently and
  "exactly two hostnames" would hold only on paper; both endpoints are first-party
  or first-party-pinned and neither has any business bouncing us, so a redirect is
  a typed refusal that names where it tried to send us. **Responses are capped
  while streaming**, because the archive limits bound what is *unpacked* and by
  the time they see anything the bytes are already in memory — a declared
  over-cap `content-length` is refused before a byte is read, and a body that lies
  about its length is cancelled mid-stream. **Every request carries a wall-clock
  budget**, so a host that accepts a connection and never answers cannot park a
  job forever.
  
  **Acquisition runs as jobs, not request handlers** (`jobs/add-on-acquire.ts`).
  A download is a multi-second chain — packument pin, ledger cross-check, tarball,
  verify, unpack — and the jobs substrate already carries retries, cooperative
  cancellation, and progress on the `jobs:<jobId>` WS topic that the Studio page
  will consume for free. `add-on-download` is registered INTERNAL-ONLY: its
  integrity value comes from the cached catalog, so a `jobs.manage` holder able to
  hand-craft the payload through `POST /jobs` would be choosing their own integrity
  value, which is the same as having none. Idempotency is the repo's own
  `dedupeKey` per `(key, version)`, so two operators pressing Download get one
  download. `catalog-refresh` is scheduled daily and is a no-op — not a failure —
  when the switch is off.
  
  Both a refusal and a success are audited, under a new `add-on` audit category.
  It gets its own category rather than a `system` action because an add-on runs
  code in-process: "what arrived on this deployment, from where, and did anything
  refuse it" is a question an operator asks on its own, and should not have to be
  sieved out of the system log. The column is `str(20)` with no CHECK constraint,
  so this needed no migration.
  
  All of this was then attacked from three independent lenses and every claimed
  defect adversarially verified before being believed — 14 of 27 survived, and
  the survivors were the useful kind. `fflate` does not validate the gzip footer,
  so a stream with a wrong CRC32 and ISIZE was being accepted; a single zero block
  mid-stream desynchronised the parser in a way that made system `tar` and this
  reader disagree about how many members an archive has, which is a parser
  differential a scanner could be walked straight past; the ustar magic was never
  checked at all, so a v7 or GNU header was being read at ustar offsets; versions
  sorted lexicographically, which puts `1.10.0` below `1.9.0`; the bundled-seed
  filename regex was non-greedy and split a hyphenated key at the wrong hyphen;
  the tree pin lived inside the directory it pinned, so a package could ship its
  own; the temp directory was named from the tarball hash alone, so two concurrent
  stages of the same bytes collided; and the replace step removed the outgoing
  tree before renaming the new one in, so a failure mid-swap left neither.
  
  Four more came out of the same pass. The feed's `npmPackage` accepted any name
  up to npm's 214-character limit while `pinRelease` built the packument URL from
  it — so whoever served the feed chose which package a download actually fetched,
  and the D7 cross-check gave no protection at all there, because the same
  attacker supplies both the name and the `integrity` it is compared against. It
  is now bound to `@adminiumjs/add-on-<key>` by a schema refinement. The job's
  cancellation signal reached none of the network calls, so a cancelled download
  held its socket until the timeout; the tarball leg had no audit row, making the
  audit trail's completeness depend on which failure happened to occur; and the
  memory-bound comment claimed "the cap plus 16 MiB" when the accumulated chunks
  and the flat copy assembled from them are both alive at once — roughly twice the
  cap, which is what it now says.
  
  At boot the store prunes orphaned staging directories (an atomic-rename scheme
  leaks exactly those on a SIGKILL) and seeds the image's bundled set
  copy-if-absent, re-verifying every hash on the way in — so "pre-verified" means
  the hash is checked again, not that the check is skipped. That is what lets an
  air-gapped install browse and install with no registry reachable at all.
- 4d68dc9: Installed add-ons now run: server halves load, contracts resolve, and their
  events become job kinds.
  
  Server halves run IN-PROCESS, unsandboxed, because the first-party publisher
  gate is what does the real work. That is a deliberate ruling rather than an
  inherited one, and because the gate carries the weight, the loading discipline
  is the whole of the control.
  
  A server half is loaded **only** from the installed bundle on local disk,
  **only** at a path the manifest declares, and **only after** the file is
  re-hashed against the pin recorded when the package was unpacked. The refusal
  happens before the import rather than after, which is the difference between
  refusing to run modified bytes and noticing that you did. That check is more
  consequential than the one on the bundle-serving route: that one protects a
  browser, this one protects the server process.
  
  A failure is contained to one add-on. A boot that died because one bundle was
  corrupt would take an entire instance down for one broken integration, which is
  the opposite of the trade this design makes — so every failure becomes a
  reported problem and the rest of the set still loads.
  
  **Two add-ons implementing one contract is normal, not a conflict.**
  `artwork-source@1` already has two, so resolution is a choice rather than a
  lookup, made deterministically by add-on key so two instances of the same
  deployment agree. Slot fills order by `order` then key — never by install
  sequence, which differs between machines. A `single` slot claimed twice records
  SLOT_CONFLICT naming the loser: a silent override would leave an operator
  looking at a slot filled by an add-on they did not expect with nothing anywhere
  saying why.
  
  **Events become job kinds on the shared registry**, namespaced
  `add-on:<key>:<event>` so an add-on called `export` declaring an event `run`
  cannot shadow the exporter. That buys the worker's retries, cooperative
  cancellation and `jobs:<jobId>` progress for free rather than reimplementing
  them worse. The kinds are internal-only for the same reason `add-on-download`
  is: the payload reaches in-process third-party-shaped code, and a `jobs.manage`
  holder able to author it would be feeding that code arbitrary input past
  whatever the emitter would have checked.
  
  The handler contract is defined in that module because nothing else defined it —
  a manifest's `events[]` names `{ on, server }` and says nothing about what the
  module exports. A module that does not implement it is refused and named rather
  than registered: a kind whose handler cannot run is worse than no kind, since
  the job would be enqueued, retried three times, and fail with a message about a
  missing function instead of about a broken add-on.
  
  The credential is resolved per run rather than captured at registration, so one
  rotated or disconnected between boot and now is the one the handler sees. And
  this is where the guarded outbound client finally has a call site: it is what an
  add-on is handed, built from its own manifest so no caller can widen the
  allow-list.
  
  One bug fixed on the way past: `@adminium/manifest` was a devDependency while
  `routes/add-ons` imported it at runtime — and the Dockerfile's `pnpm deploy
  --prod` excludes devDependencies, so the published image would have failed to
  import it. It and `@adminium/add-on-contracts` are now runtime dependencies.
- 4d68dc9: Add-ons can now be installed, attached to a host, switched off per host, and
  uninstalled — and `manifests.manage` became a real permission.
  
  Plan 32 got a verified package onto local disk and stopped there. This is the
  first half of what happens next: the meta surface, the install planner, and the
  routes. It is deliberately not the whole runtime — see the end for what still
  refuses.
  
  **`adminium_manifests` already existed.** It has shipped since migration 0006
  with no repo, no writer and zero rows, and three planning documents recorded it
  as absent. So migration 0020 ALTERs rather than creates, adding `kind`, and
  `licenseKeyEncrypted` — a column plan 17 defers by name — is left in place and
  read by nothing rather than dropped, because it is empty and dropping a column
  is the one thing a migration cannot take back.
  
  **Attachments are a join table.** The wave's plan originally recommended two manifest rows keyed
  `(manifest_key, attached_to)` for an add-on attached to two hosts; that recommendation was withdrawn and the
  join table ratified. Three costs argue against it, and the third only became visible once the table turned
  out to be shipped: two rows mean two copies of the manifest document, which an upgrade must then rewrite
  atomically or leave one host on an older version; the credential FK becomes ambiguous, since a DHL API key
  belongs to the add-on rather than to one of its attachments, so disconnecting "the other one" either orphans
  a secret or deletes a live one; and it requires dropping and recreating the shipped
  `uq_adminium_manifests_manifest_key` across three dialects, against own "never edit a shipped migration". An
  attachment is a many-to-many fact and now has the table that models one. `disabledAt` lives there rather than
  on the manifest, so an add-on can be live on one host and off on another — which a single flag could not
  represent.
  
  **Credentials get their own key, not the DSN's.** `deriveKey`'s `info` parameter
  exists to keep purposes apart, and these are genuinely different: a DSN opens
  the operator's own database, an add-on credential opens a third party's API on
  their behalf. Sharing a key would mean a leak of either is a leak of both, and
  rotating one to contain an incident would silently invalidate the other. The
  ciphertext column is called `payload`, which none of the log-redaction patterns
  matched — `payload` is now redacted, along with `refreshToken` and `accessToken`.
  That will redact some innocent job payloads too; an un-redacted credential in a
  log costs more than a debugging session does.
  
  **`planInstall` is a document, not a step.** The consent dialog is the security
  surface, so what it shows had to be computable without side effects and
  renderable even when the answer is no — a refusal is data, not an exception that
  leaves the dialog with nothing to draw. The case that makes it non-trivial is
  the foreign key pointing *out*: two of the three shipped add-ons that declare
  tables reference tables they do not own (`design-studio.job_id → jobs`,
  `personalizer.product_id → products` and `order_line_id → order_lines`). Those
  belong to the host, so a reference resolves as internal, host, or unresolved,
  and only the third stops an install. A planner that only emitted DDL would find
  that at `CREATE TABLE`, having already created the other tables — on MySQL,
  which has no transactional DDL, permanently.
  
  **`manifests.manage` is grantable, in the same change that landed its first
  enforcement point** — which is the rule its own reserved list documents. It went
  to `operations` rather than `workspace`: installing an add-on runs its server half
  in this process, which is closer to starting a job than to changing a setting,
  exists precisely to stop it riding on `settings.manage`. The reserved set had four
  hard-coded copies rather than the two that were expected, and one of them is
  production code — `RESERVED_GRANTS` in the dashboard's `rolesApi.ts`, which the
  dashboard cannot import from `@adminium/meta`, so nothing detects drift and a key
  left there is silently dropped from the matrix with no error and no failing test.
  
  Applying a plan that needs new tables lands in the same release — see the
  add-on schema changeset — so an add-on whose tables the host database already
  has and one that brings its own both install completely.
  
  Uninstall deletes the meta rows and the package directory and touches the data
  source not at all, so every table an add-on brought stays with its rows; the
  reply says so, rather than leaving the UI to assert it. And 26's acceptance #8 —
  "a composeServer-level test that fails if a route is exported but unregistered"
  — finally has one. Nothing enforced it before: the M10 regression test checks a
  hard-coded URL list, audit coverage only sees routes that are registered, and
  the OpenAPI check reads the built spec. All three are blind to exactly the gap
  that shipped green twice.
- 4d68dc9: Installing an add-on now creates the tables it declares.
  
  Until now an add-on whose `requiredSchema` named a table the database did not
  have was refused whole, with `ADD_ON_DDL_REQUIRED` and a list of table names.
  That covered every add-on attaching to data a host already had, and refused the
  three shipped ones that bring their own.
  
  **There is no SQL in the implementation, and that is the point.** The work was
  priced as a `requiredSchema` → DDL emitter written three times, once per
  dialect, because the only existing exemplar — the desktop runtime's SQLite
  importer — is exactly that. It was not needed: a connection hands back a real
  Kysely instance, whose schema builder already compiles `CREATE TABLE` correctly
  for postgres, mysql and sqlite. What was actually missing was a map from the
  manifest's fifteen abstract column types to a column type per dialect, and the
  rules for what order to create tables in.
  
  Three entries in that map differ from the meta store's answer for the same
  abstract type, and each difference is deliberate. An `id` is `varchar(36)` and
  never `char`, because a blank-padded character column hands the padding back on
  every read. A `timestamptz` is a real timestamp rather than the epoch-
  milliseconds integer the meta store uses, because these tables sit in the
  operator's own database beside their own data, where a `created_at` holding
  `1750000000000` is unreadable to every other tool they point at it. And `money`
  is `decimal(19,4)`, because binary floating point cannot represent a tenth of a
  cent.
  
  **A foreign key names a table, not a column,** so the target's primary key has
  to be resolved — from the manifest for a table this install is creating, from
  the live schema for one the host owns. A target with a composite primary key, or
  none, is refused rather than guessed at: assuming `id` would create a constraint
  against a column that may not exist. Constraints are emitted named and
  table-level, because MySQL parses the inline column-level form and then silently
  discards it.
  
  **The install is re-runnable rather than transactional,** which is the only
  property MySQL leaves available — it commits each DDL statement implicitly, so a
  multi-table install cannot be rolled back. Every create is `IF NOT EXISTS`,
  tables are emitted in dependency order, and the DDL runs *before* the manifest
  row is written. A failure halfway leaves real tables and nothing registered, and
  retrying completes the install rather than colliding with it. The reverse order
  would leave an add-on registered against tables that are not there.
  
  **Which database an add-on installs into is now answered explicitly.** An
  instance may have several connections and a manifest names none. The tables go
  where the host app it attaches to reads — which is the only answer that makes a
  foreign key into the host's data possible — falling back to the sole connection
  when the add-on attaches to no app in particular. When neither rule resolves,
  the install is refused and says why. Creating tables in the wrong database
  succeeds, returns 200, and is discovered much later by an operator wondering why
  an add-on's list is empty.
  
  The consent dialog says all of this before anyone agrees to it: it names the
  tables that will be created, and repeats that uninstalling later leaves them and
  their data alone. That promise is now checked against a database rather than
  asserted — install creates a table, a row goes into it, the add-on is
  uninstalled, and the row is still there.
  
  **One thing install still refuses:** adding columns to a table that already
  exists. Creating a table an add-on asked for is one conversation; altering one
  the operator already owns is a different one, and it is theirs to have. The
  dialog names the missing columns instead of offering a button that fails.
- 7e5f704: A data connection can now be PAUSED instead of deleted.
  
  Deleting was the only way to stop Adminium touching a source database, and it
  takes the generated pages with it — so "turn this off for the migration
  window" and "I am done with this database" had one button between them. Studio
  → Data connections now carries a Pause/Resume action per card.
  
  The state is a new `adminium_connections.disabled_at` column (meta wave 0019),
  deliberately NOT a `status` value: `status` is a health reading and every
  connection test overwrites it, so a pause folded into that enum would be
  silently undone by the next successful probe — and a connection that was
  FAILING when it was paused would lose that reading on the way. Health is
  observed, a pause is intended; two facts, two columns, and the card can say
  "paused, and it was failing when you paused it". The timestamp (rather than a
  boolean) is what lets the card say *how long* — a source paused for an hour
  during a migration and one paused five weeks ago and forgotten are the same
  boolean and very different situations. NULL means serving, so no backfill.
  
  Enforcement is at the source-database boundary, not in the UI that offers the
  button. `ConnectionManager.data/dataAdapter/introspectAdapter` refuse with a
  new 503 `CONNECTION_DISABLED`, which is what covers every caller with no
  operator in the loop: scheduled reports, export and import jobs, quick search,
  widget refreshes and the public API. The check runs ahead of the pooled-handle
  cache on every call, because the pool is process-local and a pause is a row in
  the meta store — checking only on a cold open would leave a warm handle in a
  second server process serving a source somebody had switched off. Pausing also
  disposes the pool, so a paused connection holds no sockets open. `mustFind`
  deliberately does NOT refuse: Studio has to be able to read and resume the row.
  
  - `PATCH /api/v1/connections/:id` accepts `disabled`, audited under its own
    `connection.disable` / `connection.enable` actions. Omitted leaves the pause
    alone, so a rename never resumes a source by accident.
  - `POST /connections/:id/test` and `/introspect` refuse while paused — the
    introspect refusal lands before the job is enqueued, so the operator is told
    while they are still looking rather than by a job that fails out of sight.
  - The public API maps the refusal to its own `PUBLIC_UPSTREAM_UNAVAILABLE`:
    that surface's callers are the tenant's customers, who cannot resume
    anything and should not learn the operator switched a database off.
  - A paused connection's pages leave the SIDEBAR, and every other surface that
    enumerates pages with them: the command palette, G-chord jumps, the 404's
    suggestions, and the page pickers in scheduled reports, exports and imports
    (all of which read `flattenNav(bootstrap.nav)`). They leave `hiddenPages`
    too — that list is still enumerated by record-page related tabs and
    cross-links, and a paused source must be enumerable by nothing. Quick search
    drops the connection from its candidate set rather than dialling it and
    degrading every table to a `partial: true` group.
  - They travel in a new `pausedPages` bootstrap field read by exactly one
    caller: the `/p/<slug>` URL resolver. A bookmark, or a tab that was open when
    the pause landed, renders the `connection-paused` state instead of a 404 —
    the page has not gone, its database has.
  - Pausing publishes on the `config-changed` realtime channel, so every signed-in
    session drops its bootstrap cache. The operator who flips it is rarely the
    only person looking at the sidebar.
  - Pages over a paused connection get a new `connection-paused` system state
    and a matching template panel — "This connection is paused", calm tone, and
    no Retry button, because retrying cannot change the answer until a person
    resumes it. The four data templates that render an error panel share one
    `describeDataError` helper for it.
  - The desktop runtime chip stops counting a paused remote as either reachable
    or offline; the hub's "healthy" count drops it and the header says how many
    are paused, but only when some are.
- 8ed7972: Fix the Email Templates builder rendering an empty canvas for every stored template.
  
  The surface was non-functional in both directions on every install, and had been
  since it shipped. `apps/server/src/email/render.ts` owns a closed six-kind
  vocabulary — `email.heading`, `email.text`, `email.button`, `email.divider`,
  `email.spacer`, `email.footer` — and that is what `seedBuiltinEmailTemplates`
  writes to `adminium_email_templates` at every boot and what `renderEmail` turns
  into MIME. The builder canvas knew a different vocabulary entirely: the 22
  `block-*` document ids (`block-line-items`, `block-tax-breakdown`,
  `block-qr-pay`, …). The intersection was empty.
  
  So `emailDoc.ts` classified every block of every seeded row as `unknown`,
  `blockOrder` came out `[]`, and the editor opened on "No blocks yet" for all 24
  rows a fresh install seeds (3 built-ins × 8 compiled locales). The reverse trip
  failed the same way: the palette could only offer `block-*` ids, `renderEmail`
  skips any kind outside its vocabulary, so anything an admin added was saved,
  shown as saved, and then silently dropped on send.
  
  **Neither half ever failed loudly, and that is why CI stayed green.** An
  unrecognised kind is *skipped* on both sides — deliberately on the server, where
  throwing would turn a stale row into a 500 on the password-reset path and lock
  someone out of their own account. The only coverage the surface had fed it
  hand-written docs made of `block-highlight-box` / `block-contact`, ids the canvas
  already knew and the mail renderer never did, so the one broken thing was the one
  thing nothing exercised.
  
  **The canvas moved to `email.*`, not the other way round.** The stored
  vocabulary is the wire format of a production table and of sent mail; the
  `block-*` set is a UI list. Changing code is free, migrating seeded rows in every
  install is not. A mapping between the two was never an option either: the 22
  document blocks contain no heading, paragraph, button, divider, spacer or footer,
  so nothing could express a transactional email, and a lossy round trip would have
  written `block-*` into stored rows — upgrading a broken editor into one that
  blanks real password-reset mail. The Email Templates comp settles it too: its
  inspector is Heading / Body paragraphs / Call-to-action / Footer text, and the
  five ecommerce modules that `DOC_TYPE_BLOCKS.email` used to hold are the comp's
  *optional* rail. They are still there, one click down the palette.
  
  Six canvas blocks back the kinds (`BlockEmail.tsx`). They read the stored payload
  bare rather than through `rowOf`, because that payload is the template entry's own
  `data` object and wrapping it would mean rewriting what the server sends.
  `email.button` renders as a styled span plus its destination in mono, not an
  `<a href>`: this is a preview inside an editor, a real link would navigate away on
  the click meant to select the block, and the href is usually an unresolved
  `{{resetUrl}}`. The heading renders as a weighted `<p>` carrying `data-level` —
  the canvas already emits an `<h3>` block label, so a real `<h1>` inside it would
  invert heading order on every template.
  
  **Payloads are now keyed by instance id, not block id.** Repeated kinds are the
  ordinary case here — `password-reset` has an `intro` paragraph and a `notice`
  paragraph, both `email.text` — and block-keyed storage collapses the two, showing
  one sentence twice while the other is unreachable. `blockDataForInstance` reads
  the instance id first and falls back to the block id, so no existing invoice or
  report doc changes shape. For the same reason the canvas now emits
  `blockInstanceOrder` alongside `blockOrder`: two instances of one kind produce an
  identical sequence of block ids, so "swap the two paragraphs" was a silent no-op.
  
  Because `apps/server` may not import `@adminium/widgets` and there is no runtime
  package both depend on, the vocabulary crosses that boundary the way the LLM
  allow-lists already do — declared on each side, held identical by
  `scripts/check-email-block-vocab.mjs` in CI. The gate compares both lists in
  order, checks each kind actually reaches a renderer on both sides, and checks
  that `BLOCK_IDS` still spreads `EMAIL_BLOCK_KINDS`: an earlier draft that compared
  only the two lists passed happily while `isBlockId` rejected all six kinds, which
  is the exact failure being fixed.
  
  Regression coverage runs a row copied verbatim out of a seeded install's meta
  store through `emailDoc.ts` into the rendered page, and asserts six block
  instances, two distinct paragraphs, a byte-identical round trip, and no empty
  state. The server side asserts every vocabulary kind renders non-empty HTML, that
  the real `builtins.ts` seed emits only vocabulary kinds in all eight compiled
  locales, and that an unknown kind is still skipped rather than thrown on.
- 37c99f2: The Studio's messages are their own namespace, and nobody downloads them until
  they open the Studio.
  
  `studio` was always meant to be a namespace that loads lazily when a Studio
  route mounts, with keys of the shape `studio:connect.wizard.testCta`. The
  build never did it. All 971 console
  messages lived in `common.studio.*` and `common.studioPages.*`, and every en-US
  namespace was imported statically into the caller's main chunk — so the connect
  wizard, the schema remap editor, the LLM review screens and the workspace
  settings hub were downloaded, in English, by every user on every route, on top
  of their own locale's copy of the same text.
  
  Nothing caught it. The cross-locale parity gate proves the eight bundles agree
  with each other, and agreeing about the wrong namespace is still agreement.
  
  They are `studio:*` and `studio:pages.*` now, in all eight locales, fetched by
  the Studio through the same spinner its lazy route bodies already showed. The
  dashboard's entry chunk drops **15 KiB gzipped**, which is the difference
  between a build that was over its size ratchet and one that is 60 KiB under the
  v1.0 target.
  
  Three things had to come with them, and each is the kind of thing that would
  have been found in production rather than in CI.
  
  **The inline fallback became load-bearing.** `t('studio:hub.title', 'Data
  connections')` renders its second argument until the chunk lands, and in every
  unit test that never boots i18next. While the catalogue was always present that
  argument was decoration; now it is the text on screen for a moment. All 1,057
  were compared against the bundle and one had drifted — a settings helper still
  describing a control that had been reworded. A test now compares every one of
  them, character for character, so the next drift fails a build instead of
  flickering on a page.
  
  **A deferred namespace cannot be read outside the surface that loads it.** The
  topbar titled its two Studio menu items from `studio.hub.title` and
  `studio.settingsHub.title`, and the topbar paints on every route — after the
  move it would have shown English to a German admin until they opened the Studio.
  Those two items have their own `topbar.*` keys, and a test fails the build on
  any `studio:` key read from outside `src/studio`.
  
  **And the overrides had to move with the messages.** An operator who reworded a
  Studio string through the Translations editor had a row filed under
  `(common, studio.hub.title)`, and a row is addressed by namespace and key — so
  the rewording would have stopped resolving the moment the message answered to a
  new address. Not with an error: the string would simply revert to the compiled
  English, on the one surface whose users are the people who did the rewording.
  Meta migration 0022 re-files those rows. It also *copies* rather than moves an
  override on the two keys the topbar gave up, so an operator who renamed "Data
  connections" does not end up with a menu item and the page it opens disagreeing.
  
  The client half is the same problem one layer up: the boot path fetches override
  rows for the eagerly-bundled namespaces only, which was correct while every
  Studio key was a `common` key. The Studio now fetches its own overrides
  alongside its compiled bundle, and the server's per-locale override budget
  counts the namespace — deferring bytes is not the same as not sending them.
  
  One note for anyone reading the bundle numbers. Moving the keys, on its own,
  made the entry chunk *larger*. `@adminium/i18n`'s barrel re-exported the
  complete en-US catalogue, and a re-export keeps its module statically reachable
  — which in turn pinned the override layer's *dynamic* import of that same module
  into the entry, because a module the bundler can reach statically cannot be
  split out. The note directly above that export had predicted this about two
  other modules. Deleting the one line is essentially the entire 15 KiB.
  
  `EN_US_RESOURCES` is therefore no longer exported from `@adminium/i18n`; import
  it from `@adminium/i18n/resources`, which is where every consumer in this repo
  already got it. `NAMESPACES` keeps its meaning (all five), and
  `EAGER_NAMESPACES` / `DEFERRED_NAMESPACES` are exported alongside it so which
  side of the split a namespace is on is a declaration rather than a comment.
- Updated dependencies [36fb706]
- Updated dependencies [4d68dc9]
- Updated dependencies [4d68dc9]
- Updated dependencies [4d68dc9]
- Updated dependencies [36fb706]
- Updated dependencies [7e5f704]
- Updated dependencies [8ed7972]
- Updated dependencies [ac3f5e7]
- Updated dependencies [37c99f2]
- Updated dependencies [78cf75f]
  - @adminium/i18n@0.2.3
  - @adminium/meta@0.2.3
  - @adminium/manifest@0.2.3
  - @adminium/engine@0.2.3
  - @adminium/add-on-contracts@0.2.3
  - @adminium/llm@0.2.3
  - @adminium/adapter-mysql@0.2.3
  - @adminium/adapter-postgres@0.2.3
  - @adminium/adapter-sqlite@0.2.3
  - @adminium/schema-import@0.2.3

## 0.2.2

### Patch Changes

- d0e2031: Stop an apt outage from taking required CI checks down with it, and stop the VRT
  job from reddening `ci` while it cannot detect anything.
  
  `playwright install --with-deps chromium` stalled on an unreachable Ubuntu mirror
  on 2026-08-18 and ran to the 30-minute job timeout in three jobs at once — `ci`'s
  vrt, and e2e's postgres and mysql legs, two of which are required checks. The
  runs reported as `cancelled`, which reads like "superseded by a newer push", so
  main sat with no green run at HEAD and the summary did not say why.
  
  Caching the browsers is not the fix and `e2e.yml` proves it: it already cached
  `~/.cache/ms-playwright` and hung anyway, because `--with-deps` shells out to apt
  on every run regardless of whether the browser is present. A new composite action
  splits the two halves — apt is one bounded, best-effort attempt that warns and
  continues, and the browser install is required but apt-free and left unwrapped,
  since Playwright's downloader already retries across mirrors and fails fast on
  its own. All seven install sites use it, bounded from the caller.
  
  The vrt job now checks for committed baselines before spending anything. It used
  to install dependencies, install a browser and build the workspace to reach a
  step whose only action at zero baselines is to print a warning — so a job that is
  not a required check, and that cannot detect a regression, was the sole reason
  `ci` was red.
  
  Adds a contract test over `.github/actions/*/action.yml`. `timeout-minutes` is
  not a legal key on a composite-action step and the runner rejects the entire
  manifest when it sees one, so a single bad key breaks every workflow using the
  action. A draft of this change had exactly that and would have hard-failed five
  required checks. Nothing caught it: `actionlint` never visits `.github/actions/`,
  and pointed at an `action.yml` it parses the file as a workflow and exits 0.
- 00f435f: Build the coverage harness has specified since M0 (task) and nothing implemented:
  no `coverage` key in any of the 9 vitest configs, no provider installed, nothing in CI.
  
  Every package with tests now carries `coverage.thresholds`, from a shared base at
  `@adminium/config/vitest`. Nine packages that had tests and no vitest config at
  all — engine, schema-import, llm, tokens, adapter-mysql, adapter-sqlite,
  manifest, add-on-contracts and config — get one.
  
  **The first measurement was wrong, and the reason is the interesting part.**
  Measured with vitest's default excludes, apps/server reports 81.2% over 2,787
  files: 107,165 statements of node_modules and 79,761 of workspace `dist/` are in
  the denominator, and 219 apps/dashboard files are mis-attributed to
  `apps/server/src/...` paths that do not exist on disk. Scoped to its own src it
  is 90.54% over 212 files. `packages/ui` was worse than wrong — it counted ~82,000
  statements of gitignored `storybook-static/`, which exists in the `vrt` job and
  not in `verify`, so the same commit measured 4.66% in one job and 54.64% in
  another. An `exclude` list cannot fix either case; `include: ['src/**']` can, and
  is why it is there.
  
  Floors are `max(floor, measured rounded down)` per axis: green on arrival and
  ratcheting upward only. A floor set numbers would have been red on arrival — which
  is how the VRT and axe gates died the first time. Rounding down is not cosmetic: v8
  totals are not bit-stable between identical runs. `@adminium/ui`,
  `@adminium/widgets` and `@adminium/charts` collect and report but assert nothing.
  
  Two RELEASE-GATE rows record what is still owed, both unchecked: the gap between
  the ratchet floors, and the fact that 9 of 10 performance budgets have no harness
  and no recorded decision either way. The previous state was worse than an unmet
  criterion — with no row, the gate could not fail on it.
  
  Coverage adds ~15% to the test leg, so `verify`'s timeout goes 20 → 25 minutes,
  and summaries upload as an artifact on failure only.
  
  Coverage is enabled by `--coverage` in each package's `test` script rather than
  unconditionally in the config. Thresholds apply to whatever was collected, so a
  deliberate subset legitimately has low coverage: with it always on,
  `vitest run one.test.ts` printed "12 passed" and then exited non-zero on
  "Coverage for statements (0.43%) does not meet global threshold (90%)" — every
  single-file debugging run looked like a failure. The full-suite path, and
  therefore CI's `turbo run test`, is gated exactly as before.
- ca0aa06: Make `source.kind = "view"` exports work, and stop advertising a kind no payload can express.
  
  `exportSourceSchema` accepts three kinds — `table`, `view`, `page` — and the
  OpenAPI document offers all three to clients. Only `table` ever worked. The
  route answered the other two with "Only `source.kind = "table"` exports are
  supported", and `export-run` carried a second copy of the same refusal that
  would throw on any row that reached it another way.
  
  **`view` is now real.** A saved view names no table of its own: it names the PAGE
  it was saved on, and the page carries the binding. So the route resolves view →
  page → `config.source.table`, checks the per-table export grant on the RESOLVED
  table exactly as a direct table export does, and stores the resolved table on the
  row. `export-run` then keys off that resolved table instead of the kind — which
  is what stopped it throwing on a row the route had already accepted and
  authorized. A saved view is a shortcut through the same door, never a way around
  it: an unauthorized caller still gets `TABLE_FORBIDDEN`, and someone else's
  private view is reported absent rather than forbidden, because whether it exists
  is the owner's business.
  
  **A view with a search term is refused, not silently widened.** An export source
  has nowhere to carry a search, so exporting such a view would hand back MORE rows
  than the view displays under the view's own name — the same silent-over-export
  failure the queued path is deliberately unwired to avoid. Sort is dropped
  silently by contrast: ordering changes how the same rows are arranged, not which
  rows they are.
  
  **`page` is refused with the actual reason.** An export source carries `table`,
  `viewId` and `filters` and no field that identifies a page, so the kind cannot be
  satisfied by any payload. It still answers 422, but now says why and points at
  the two kinds that work. Removing it from the vocabulary is a schema change and
  therefore an OpenAPI regeneration, which is left for a commit that can regenerate
  the document cleanly.
- 0dc38fb: Stop secrets surviving the log. The redaction set only ever protected one depth.
  
  `REDACT_PATHS` reads as though `*.password` covers "password at any level".
  It does not — pino's `*` is exactly one level. Measured against the installed
  pino 10.3.1:
  
      { password }             depth 1  -> NOT redacted
      { a: { password } }      depth 2  -> redacted
      { a: { b: { password }}} depth 3  -> NOT redacted
      { users: [{ password }]} array    -> NOT redacted
  
  So every `*.`-prefixed entry — `*.token`, `*.secret`, `*.apiKey`, `*.dsn`,
  `*.bootToken`, `*.ADMINIUM_SECRET` — guarded depth 2 and nothing else.
  `@pinojs/redact`'s own README says "redacts password at any level", which is
  very likely how the list came to be written that way. The obvious repair is a
  trap: `'**.pass'` is accepted by pino's path validator and matches nothing at
  any depth, so it would look applied and redact nothing.
  
  Redaction is now a rule rather than a list: a `formatters.log` hook walks the
  whole object to any depth and through arrays. The path list is kept — it is
  exact for `req.headers.*` and costs nothing — but it is no longer the guarantee.
  
  Fields that were covered at NO depth and now are: `pass` and `passEncrypted`
  (the SMTP credential — the stored ciphertext AND the decrypted plaintext, which
  is the more valuable of the two), `otpauthUrl` (a string carrying the full TOTP
  seed), `recoveryCodes`, `challengeToken`, `secretEncrypted`, and `lastError`
  (driver errors routinely quote the whole connection string — `export/redaction.ts`
  already refused to export it for that reason while the log had no equivalent).
  
  The comment in `email/config.ts` asserting pino redacted the SMTP password is
  corrected. It was false, and it is the kind that stops the next person checking —
  `app.ts` had already documented the very rule it violated, in the `bootToken`
  note directly above the list.
  
  The scrub returns class instances by reference, so the `req` and `err`
  serializers still see real objects (pino runs formatters before serializers, so
  cloning an Error would have cost its message and stack). It is total against
  throwing getters, circular references and depth, and returns the same reference
  when nothing matched. `test/log-redaction.test.ts` drives the real `buildLogger`
  and asserts on the bytes it writes — four of its cases fail against the previous
  state.
- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- 2684976: Infer the relations a schema implies but never declares, and let an accepted one
  survive the next regeneration.
  
  `RELATION_KINDS` has always listed `inferred-name` and `inferred-join-table`, and
  five consumers branch on them — `detectDomains` unions relations at confidence
  0.8, the column classifier promotes an accepted one to the `fk` semantic,
  `detectHierarchy` looks for a self-referential edge, the Studio remap editor
  renders an "inferred" bucket, and the LLM normalizer builds its heuristic
  baseline from them — but nothing ever wrote one. `model.relations` came
  exclusively from declared foreign keys. On a schema that declares none (MyISAM,
  legacy SQLite, most ORM-generated MySQL) that emptiness cascaded all the way to
  the screen: domains shattered into singletons so every table landed in
  "General", dashboards were skipped for want of a joined time axis, and every
  `*_id` column fell through to `external-id` — a monospaced string where an
  entity chip belonged.
  
  `applyInference` fills that in. Rule 1 resolves `customer_id` onto `customers`,
  scoring the evidence: an exact singular/plural match on an agreeing declared key
  reaches 0.90 and behaves like a declared FK everywhere, while every weakening — a
  role prefix dropped from `shipping_address_id`, a cross-schema hop, a name two
  tables answer to, types that merely rhyme — costs enough to land in the 0.5–0.79
  band instead. That band is the point: all four 0.8 gates exclude it, so a weak
  guess is visible to the remap editor as a suggestion without acting on anything.
  Rule 2 then reads the graph rule 1 just seeded and emits the many-to-many for a
  table that is nothing but two foreign keys. Hierarchy vocabulary (`parent_id`,
  `reports_to`) resolves to its own table, which is what finally lets the tree and
  org-chart triggers fire on a schema with no declared self-FK.
  
  Order is load-bearing and looks circular: join detection reads the `fk` semantic,
  which the column classifier derives from `model.relations`. So inference runs
  first, as its own function — `applyInference` then `applyClassification` — and
  deliberately not inside the classifier, which spreads `...model` and rebuilds
  only `tables`, discarding anything added within it. It runs in exactly one place,
  at introspection, so the snapshot carries the result and a `relation.remove`
  override stays removed instead of being re-derived on every run. A schema that
  declares its foreign keys is left untouched; nothing here ever emits 1.0.
  
  The second half closes a loop that was open at one end. The `relation.add` /
  `relation.remove` overrides were folded in on the read path only, so a relation a
  user accepted in Studio appeared in the schema browser and the data API — and
  then the next regeneration re-parsed the raw snapshot, saw none of it, and
  emitted pages with no FK chip, no related list, and no join. The user's
  correction was visible everywhere except the thing it was made to correct.
  Accepted relations now reach `generatePages` at confidence 1.0 with
  `kind: 'override'`, ahead of the wizard's table filter so an override into an
  excluded table is dropped by the same rule that drops a declared FK. One whose
  table or column the schema has since dropped is skipped with a warning naming it,
  rather than generating a page that cannot load.
- c2e3c6e: Let a v1 prerelease tag run the release pipeline, and never let it take `latest`
- ef1c300: Let admins create and edit pages from Studio, and give every screen one gutter.
  
  Pages are now a first-class thing an admin can make. Studio gains a pages
  section — create, duplicate, reorder columns, pick an icon, choose a template —
  backed by page lifecycle routes on the server and the page repo and permission
  checks in `@adminium/meta`. Until now a page existed only as something the
  generator emitted from a schema snapshot, so a hand-made page had no way to
  fill its own body.
  
  `@adminium/engine` gains the entry point that makes that possible.
  `generatePages` composes a whole app and picks every template itself;
  `composeRequestedArchetype` composes one page but only for the nine archetypes,
  because it delegates to `buildArchetypeEnvelope` and that returns null for
  anything else. Neither serves an admin who picked `page-crud` for a table by
  hand, which is the most common choice. `recompose` is the missing third door:
  the same classify → candidates → compose prelude, dispatching to
  `buildCrudEnvelope` or `buildArchetypeEnvelope` as the template demands, so the
  server can rebuild a page's body from live schema instead of leaving it empty.
  Templates that are not table-bound — `page-dashboard` composes from a domain,
  and `page-builder`/`page-wizard`/`page-settings` are tool surfaces whose bodies
  the renderers ignore — return `bindable: false` with a null envelope, so the
  caller keeps whatever the page already had rather than blanking it.
  
  The second half is `PageSurface`. Every routed screen used to invent its own
  gutter — `p-6` here, `p-[var(--main-pad)]` there, `p-10` on one wizard, nothing
  at all on the templates that forward straight to `@adminium/widgets` — so the
  padding changed every time you moved between two screens of the same app. Now
  each screen renders exactly one `PageSurface`, which owns the inner main
  section and is the only thing that can set the gutter; the shell's sidebar and
  topbar sit outside it and are unaffected. It takes `standard` (the density-scaled
  `--main-pad`), `none` for templates that draw their own full-bleed chrome, or an
  explicit x/y pair from a page's stored config, with `width: 'content'` as an
  independent knob for screens that are a short stack of controls rather than a
  grid.
  
  Chart and KPI text now has a legibility floor held by a test rather than by
  eye, and the theme control moved out of the header into the account menu as a
  verb-labelled item ("Light mode" / "Dark mode") that keeps its ⌘⇧L shortcut.
- Updated dependencies [08df45d]
- Updated dependencies [66f0683]
- Updated dependencies [586426a]
- Updated dependencies [e15787b]
- Updated dependencies [2dffc12]
- Updated dependencies [1d952df]
- Updated dependencies [e52d7da]
- Updated dependencies [08df45d]
- Updated dependencies [d97ac21]
- Updated dependencies [c09848a]
- Updated dependencies [2728dea]
- Updated dependencies [4f297da]
- Updated dependencies [81394c0]
- Updated dependencies [00cd08f]
- Updated dependencies [2684976]
- Updated dependencies [aabc4e1]
- Updated dependencies [ef1c300]
  - @adminium/i18n@0.2.2
  - @adminium/engine@0.2.2
  - @adminium/llm@0.2.2
  - @adminium/schema-import@0.2.2
  - @adminium/adapter-postgres@0.2.2
  - @adminium/adapter-sqlite@0.2.2
  - @adminium/adapter-mysql@0.2.2
  - @adminium/meta@0.2.2

## 0.2.2-rc.0

### Patch Changes

- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- 2684976: Infer the relations a schema implies but never declares, and let an accepted one
  survive the next regeneration.
  
  `RELATION_KINDS` has always listed `inferred-name` and `inferred-join-table`, and
  five consumers branch on them — `detectDomains` unions relations at confidence
  0.8, the column classifier promotes an accepted one to the `fk` semantic,
  `detectHierarchy` looks for a self-referential edge, the Studio remap editor
  renders an "inferred" bucket, and the LLM normalizer builds its heuristic
  baseline from them — but nothing ever wrote one. `model.relations` came
  exclusively from declared foreign keys. On a schema that declares none (MyISAM,
  legacy SQLite, most ORM-generated MySQL) that emptiness cascaded all the way to
  the screen: domains shattered into singletons so every table landed in
  "General", dashboards were skipped for want of a joined time axis, and every
  `*_id` column fell through to `external-id` — a monospaced string where an
  entity chip belonged.
  
  `applyInference` fills that in. Rule 1 resolves `customer_id` onto `customers`,
  scoring the evidence: an exact singular/plural match on an agreeing declared key
  reaches 0.90 and behaves like a declared FK everywhere, while every weakening — a
  role prefix dropped from `shipping_address_id`, a cross-schema hop, a name two
  tables answer to, types that merely rhyme — costs enough to land in the 0.5–0.79
  band instead. That band is the point: all four 0.8 gates exclude it, so a weak
  guess is visible to the remap editor as a suggestion without acting on anything.
  Rule 2 then reads the graph rule 1 just seeded and emits the many-to-many for a
  table that is nothing but two foreign keys. Hierarchy vocabulary (`parent_id`,
  `reports_to`) resolves to its own table, which is what finally lets the tree and
  org-chart triggers fire on a schema with no declared self-FK.
  
  Order is load-bearing and looks circular: join detection reads the `fk` semantic,
  which the column classifier derives from `model.relations`. So inference runs
  first, as its own function — `applyInference` then `applyClassification` — and
  deliberately not inside the classifier, which spreads `...model` and rebuilds
  only `tables`, discarding anything added within it. It runs in exactly one place,
  at introspection, so the snapshot carries the result and a `relation.remove`
  override stays removed instead of being re-derived on every run. A schema that
  declares its foreign keys is left untouched; nothing here ever emits 1.0.
  
  The second half closes a loop that was open at one end. The `relation.add` /
  `relation.remove` overrides were folded in on the read path only, so a relation a
  user accepted in Studio appeared in the schema browser and the data API — and
  then the next regeneration re-parsed the raw snapshot, saw none of it, and
  emitted pages with no FK chip, no related list, and no join. The user's
  correction was visible everywhere except the thing it was made to correct.
  Accepted relations now reach `generatePages` at confidence 1.0 with
  `kind: 'override'`, ahead of the wizard's table filter so an override into an
  excluded table is dropped by the same rule that drops a declared FK. One whose
  table or column the schema has since dropped is skipped with a warning naming it,
  rather than generating a page that cannot load.
- c2e3c6e: Let a v1 prerelease tag run the release pipeline, and never let it take `latest`
- ef1c300: Let admins create and edit pages from Studio, and give every screen one gutter.
  
  Pages are now a first-class thing an admin can make. Studio gains a pages
  section — create, duplicate, reorder columns, pick an icon, choose a template —
  backed by page lifecycle routes on the server and the page repo and permission
  checks in `@adminium/meta`. Until now a page existed only as something the
  generator emitted from a schema snapshot, so a hand-made page had no way to
  fill its own body.
  
  `@adminium/engine` gains the entry point that makes that possible.
  `generatePages` composes a whole app and picks every template itself;
  `composeRequestedArchetype` composes one page but only for the nine archetypes,
  because it delegates to `buildArchetypeEnvelope` and that returns null for
  anything else. Neither serves an admin who picked `page-crud` for a table by
  hand, which is the most common choice. `recompose` is the missing third door:
  the same classify → candidates → compose prelude, dispatching to
  `buildCrudEnvelope` or `buildArchetypeEnvelope` as the template demands, so the
  server can rebuild a page's body from live schema instead of leaving it empty.
  Templates that are not table-bound — `page-dashboard` composes from a domain,
  and `page-builder`/`page-wizard`/`page-settings` are tool surfaces whose bodies
  the renderers ignore — return `bindable: false` with a null envelope, so the
  caller keeps whatever the page already had rather than blanking it.
  
  The second half is `PageSurface`. Every routed screen used to invent its own
  gutter — `p-6` here, `p-[var(--main-pad)]` there, `p-10` on one wizard, nothing
  at all on the templates that forward straight to `@adminium/widgets` — so the
  padding changed every time you moved between two screens of the same app. Now
  each screen renders exactly one `PageSurface`, which owns the inner main
  section and is the only thing that can set the gutter; the shell's sidebar and
  topbar sit outside it and are unaffected. It takes `standard` (the density-scaled
  `--main-pad`), `none` for templates that draw their own full-bleed chrome, or an
  explicit x/y pair from a page's stored config, with `width: 'content'` as an
  independent knob for screens that are a short stack of controls rather than a
  grid.
  
  Chart and KPI text now has a legibility floor held by a test rather than by
  eye, and the theme control moved out of the header into the account menu as a
  verb-labelled item ("Light mode" / "Dark mode") that keeps its ⌘⇧L shortcut.
- Updated dependencies [00cd08f]
- Updated dependencies [2684976]
- Updated dependencies [aabc4e1]
- Updated dependencies [ef1c300]
  - @adminium/i18n@0.2.2-rc.0
  - @adminium/meta@0.2.2-rc.0
  - @adminium/adapter-postgres@0.2.2-rc.0
  - @adminium/adapter-mysql@0.2.2-rc.0
  - @adminium/adapter-sqlite@0.2.2-rc.0
  - @adminium/engine@0.2.2-rc.0
  - @adminium/llm@0.2.2-rc.0
  - @adminium/schema-import@0.2.2-rc.0

## 0.2.1

### Patch Changes

- 4091a4f: Evict ICU format failures by recency, and hand out copies of them.

  The bounded ring evicted by insertion order rather than recency. A repeat updated its record in place without moving it, while eviction always took the first key — so the message failing most often was the first to go. One bad message in a render loop, which is the exact case the ring exists to surface, was evicted by 49 unrelated one-off failures before an admin could ever see it in the Translations editor. Repeats now re-insert, so key order is recency order and eviction takes the least recently seen.

  `formatFailures()` also handed out live references into the ring, typed `readonly FormatFailure[]` — which protects the array, not the entries. A held result changed under the caller on the next failure, and a caller could write straight into the ring; `GET /i18n/format-errors` was safe only because it serialises immediately. Entries are now copied and typed `readonly Readonly<FormatFailure>[]`. The copy is what provides the guarantee, since `readonly` is erased at runtime.

  Both paths are covered by tests, which this module previously had none of.

- Updated dependencies [4091a4f]
  - @adminium/i18n@0.2.1
  - @adminium/engine@0.2.1
  - @adminium/llm@0.2.1
  - @adminium/adapter-mysql@0.2.1
  - @adminium/adapter-postgres@0.2.1
  - @adminium/adapter-sqlite@0.2.1
  - @adminium/schema-import@0.2.1
  - @adminium/meta@0.2.1

## 0.2.0

### Minor Changes

- 1d7c7b4: Rework the CLI setup wizard's prompts, output, and ending.

  The wizard now has a visual grammar: one continuous vertical rail down the left margin with a glyph per step — `◇` settled, `◆` current, `▲` wants attention. Previously every line printed at column 0, so a seven-step flow read as an undifferentiated transcript with no way to tell decisions from narration. Adds width-correct clipping (styling applied after the clip, since escape codes otherwise measure as visible columns and can be severed mid-sequence), word-boundary wrapping for prose, and a scrolling viewport for long pickers — a frame taller than the terminal cannot be rewound without the redraw eating the lines above it.

  Also lifts the wizard's pre-hidden-table rule into `@adminium/engine` as `isPreHiddenTable`. The Studio hid Adminium's own `adminium_*` store, other tools' migration bookkeeping, and join tables from its first commit, while the CLI wizard was still offering `adminium_users` as a table to build an admin panel over — generation declines to page all three regardless, so that selection could never be honoured. One rule, beside the classifier that assigns the roles, shared by both front doors.

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

### Patch Changes

- 1d7c7b4: Parse Postgres `int8` as a JS number on the meta pool.

  `createPostgresMetaDb` documented that its pool must decode int8 as a number but shipped nothing that could satisfy it, so callers either forgot — every `ts` column arrived as a string and `GET /api/v1/bootstrap` failed against its own reply schema — or reached for a process-global `pg.types.setTypeParser`, which masked the callers that had. `postgresInt8AsNumber(pgModule)` is now exported next to the contract it satisfies: `new Pool({ …, types: postgresInt8AsNumber(pg) })`.

  Scoped to the one pool deliberately. The META schema pins `ts` to epoch milliseconds and `bigint` to values under 2^53, but the server reads the user's own tables through the same `pg` module and their `bigint` ids carry no such promise — a global parser there would be a data-integrity bug in waiting. Structurally typed over the module, so `@adminium/meta` still declares no driver dependency.

- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
  - @adminium/engine@0.2.0
  - @adminium/meta@0.2.0
  - @adminium/i18n@0.2.0
  - @adminium/adapter-postgres@0.2.0
  - @adminium/adapter-mysql@0.2.0
  - @adminium/adapter-sqlite@0.2.0
  - @adminium/llm@0.2.0
  - @adminium/schema-import@0.2.0

## 0.1.0

### Minor Changes

- First public release: the Adminium CLI/server and its library packages.

### Patch Changes

- Updated dependencies
  - @adminium/adapter-mysql@0.1.0
  - @adminium/adapter-postgres@0.1.0
  - @adminium/adapter-sqlite@0.1.0
  - @adminium/engine@0.1.0
  - @adminium/llm@0.1.0
  - @adminium/meta@0.1.0
  - @adminium/schema-import@0.1.0

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
