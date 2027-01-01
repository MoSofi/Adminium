# @adminium/public-client

## 0.4.34

No changes in this release.

## 0.4.33

### Patch Changes

- 28e7316: An e-invoice's XML is a file of its own. An add-on that draws invoices can hand it over beside the PDF of an original: it is kept as long, can be downloaded on the record and by the customer it was issued to, and goes with the email, alone or beside the PDF, as the add-on says for each customer. Originals made before this version have no XML and get none later. A drawn file far larger than any document (25 MB for a PDF or a page, 10 MB for an XML) is refused with its size, and nothing of it is kept.

## 0.4.32

No changes in this release.

## 0.4.31

No changes in this release.

## 0.4.30

No changes in this release.

## 0.4.29

### Patch Changes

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

No changes in this release.

## 0.4.17

### Patch Changes

- 286ba04: A busy computer no longer makes a save fail that goes through an add-on. Adminium gives an add-on's code a limited time to answer; it now counts the time the code computes and not the time the computer makes it wait. Where the add-on says a row may be saved without its answer (a stock item that may go below zero), a row staff save is now also kept when the add-on fails to answer, not only when it is switched off. Adminium asks again for such rows by itself, in order and each once, also after a restart and with several servers. A guest's order that the add-on fails to answer is refused as before, and an order too large to be judged is refused with a sentence that says so; neither takes the add-on away from anybody else, nor does a payment or an automation that moves such an order on. What was taken can always be given back. Where the shop's settings say that staff may not hold more than there is, an order nobody could judge is refused for staff too. A stock count has the waiting rows worked out first, or says that they still wait; a row that gets no answer holds it up for 15 minutes at most. Studio → Add-ons shows which rows wait and why, tells Super Admins at once when an add-on is switched off for an app whose rows wait, and lets them have a row worked out or close it.

## 0.4.16

No changes in this release.

## 0.4.15

### Patch Changes

- 584a225: "Delete my details" now waits while you keep a person's records on hold, as erasing them from Studio already did. Nothing is changed, and the person reads that it can't be done right now and that their request has reached the team (`409` `PUBLIC_FORGET_LATER`), never why. The request stands under **Record keeping → Holds**, with the day they asked. Whoever may open that page gets a notification, and another once the hold is lifted and the deletion is due.
- d5f413e: An app no longer says "look in your mail" when no sign-in link can be sent. Where an app has no public address yet, asking for a link was answered as if one had gone. It now answers `503` `PUBLIC_CODE_UNAVAILABLE`, as it did with no mail service set up, and the same for every address, so it says nothing of who has an account. Super Admins get a notification that says what is missing, at most once a day for each app.

## 0.4.14

### Patch Changes

- 6886ef4: "Delete my details" can ask what becomes of what the person made. `forget.choices` on the entry people sign in with names two to four answers, each saying per table which columns are emptied, what is set and whether the link to the person goes; the config lists the names as `claim.forgetChoices`, and `forgetMe({ choice })` sends the one they picked. A delete without an answer is refused (`PUBLIC_FORGET_CHOICE`) and changes nothing. It happens in the transaction that empties the person's own row, totals and copies are right the moment it answers, and pictures are deleted with it. An app saved from an install now keeps `forget.copies` too. The person is signed out everywhere the moment the delete stands, what another browser of theirs wrote until then is chosen about too, and files are let go of even if the server stops right after. Memberships somebody else pays for them end only once nothing refuses the delete.
- c9f90e4: A signed-in member can filter, search, sort and count the lists they read: the posts of the spaces their plan covers, their own orders, the lines of those orders. An app says so on the entry with the words a catalogue already uses (`filterable`, `searchable`, `orderable`, `count`), at level "verified". What a member asks is added to what they may read, so a filter, a search or a count says nothing of a row or a column they may not see, and an ended membership is refused before the question is read. In the public client, `list()` now answers the `count` of a list that has one; it used to hand the whole reply back as one row.
- 6886ef4: Pictures only signed-in people see. An entry read at level `verified` may name its picture columns in `pictures`, a `json` column of several pictures too, and `client.pictureLinks(ref, column, ids)` gives an address for each picture of a page of rows, whole and in a small size for lists. An address is asked again each time it is used: once a membership ends, a post is hidden or the person signs out, it shows nothing, and it opens neither in a tab nor on another website. A small picture that took the server too long is tried again later. Asking for a picture or a film counts as opening what was paid for, as reading the list does.
- 6886ef4: A membership can be left with a month's notice once its first term is over. An app maps `"noticeMonths"` on its plans: a cancel then ends the membership that many months after it arrived, or with what is paid when that is sooner. Nothing more is charged, access ends on that day, and what was paid for the days after it goes back by itself; where the payment service refuses, the payment is marked "Refund owed" and the payment managers are told. The member's page, the cancel page's receipt and a recorded letter name the day and the sum. `"endsAt"` on the member row holds the day a cancelled membership ends. A plan without the column ends as before. What staff refunded earlier for another reason does not count against that sum, up to what the payment still holds; if they refund between the cancel and the day, the member and the payment managers are told the new sum. A charge in dispute waits until the bank has decided.
- 6886ef4: An app that decides who may join can ask for its own answer before anybody pays: `"startRequires": { "table": "admissions", "by": "person_id", "where": [{ "column": "let_in_at", "empty": false }] }` on its memberships. Until such a row names the person (the child, where a guardian joins for one), joining, a free trial, a change of plan, resuming, taking a cancel back and accepting a new price are refused with the reason `not-admitted`, before anything is made or sent to a payment service. A pay link asks again each time its page opens. A first payment made on a payment service's page left open by somebody who was put out meanwhile opens nothing: the membership ends, the money goes back by itself and the payment managers are told. Cancelling, withdrawing and paying a period already owed never ask. `available()` answers `admitted`, so a page can show the join button only to people who may use it.
- 59c8013: A member may withdraw until the 14 days are over, also when the membership has ended meanwhile, by staff or by the member's own cancel. The member's page offers it on the ended membership, where something was paid for it.
  
  - The withdrawal gives what it gives by the day the membership ended, less every refund made since that day, and never more than was paid. A refund staff gave with the end and still owe becomes a part of it.
  - `memberships.withdraw` answers `refund`, what still comes back (null: nothing more does), and `pending`, a payment still on its way at the bank. The notice under the UK rules says the same.
  - What was paid at the desk goes back by hand: the payment managers are told the sum, and by when.

## 0.4.13

No changes in this release.

## 0.4.12

No changes in this release.

## 0.4.11

### Patch Changes

- 3e2e69a: The security page no longer asks for a Figma connection where the Designer is off or the person may not use it. A signed-in customer of an app that asks no health questions right now gets an empty answer instead of an error. When the SQLite file of a project or of `ADMINIUM_SOURCE_URL` is missing, the start names the file.

## 0.4.10

### Patch Changes

- b459887: "Delete my details" is refused while the person still pays for a membership, their own or a child's. It used to empty their details and sign them out while the subscription went on charging, with no page left to cancel it on. The answer is `409 PUBLIC_MEMBERSHIP_RUNNING` and says why: cancel it first, wait for the day it ends, or finish the payment left open. An erasure by staff works as before and cancels the membership for them.

## 0.4.9

### Patch Changes

- 2755ba7: Apps can tell a minor by their date of birth, and a minor then buys nothing: no order, no payment, no membership. A person whose age is not known is asked for their date of birth first, once; staff change it afterwards. A guardian can add their own child, give them a sign-in of their own from the age the app sets, and invite a second guardian, whom the office still checks. When a child comes of age, they are asked whether their guardian may go on, and the link ends without their yes. Children's classes can be shown to families alone. Adding a child, inviting somebody and giving a child a sign-in each ask for a fresh code, every guardian is mailed when a sign-in is asked for and can take it back until it is used. A child who types the address on the sign-in page instead of opening the invitation is sent it again rather than given an empty account, every one that waits in one mail with who asks and for which child, and whoever reads that mailbox can make an account of their own instead. Nobody else ends an invitation by inviting its address. One person can have at most five such mails sent to others a day.
- ec72d86: A member can pause their own membership, by the rules of their plan. An app that maps `memberships.plans.memberPause` and `memberships.pauses` gets it: how long, how many in twelve months, the notice, a fee paid before the pause is booked, and whether the pause moves the end of the minimum term. The member reads the dates, the fee and the term before and after (`memberships.previewPause`), and only that is booked (`memberships.pause`). The pause ends by itself: a declined card then makes the membership past due and is tried again on days 1, 3, 7 and 14. Members paid through a service pause only where its add-on says it can bring a pause back (`resumesAtOnce`). A payment add-on that changes prices from the next period only is no longer offered for an upgrade at once: what it said of itself did not reach the server. If the payment service does not give a pause's fee back, the payment is marked as a refund owed and whoever manages payments is told.
- a984614: A guardian can join a membership for a child. An app that maps `memberships.member.payer` gets it: the guardian names the child they follow when they join (`memberships.start({ for })`), the child is the member and books on it, and the guardian pays. The card, the plan, the end and every other action are the guardian's alone; the child reads that they hold it. Two children on one plan hold one each, and each has a free trial of their own. The public cancel page no longer ends a membership for its member when somebody else pays for it.
- 31bf439: A membership can start after the withdrawal period. An app that maps `memberships.member.startsAt` (and a `scheduled` status) gets it: a member who does not ask to start at once is `scheduled` until the fifteenth day. Until then it gives nothing and nothing is charged; the first charge, or the first pay link, falls on that day, the minimum term counts from it, and it can be cancelled or withdrawn from before it begins. A payment add-on is told apart a later start from a free trial (`firstChargeFor`). A joining fee charged with a card's first period no longer marks the membership as needing a look.
- 62cc911: An app can give each booking a pass: a random code its person shows at the door. The desk scans it and is told whether they may come in now, or why not: another location, too early, over, in already, or house rules not signed. Nobody on the staff ever sees the code. A tablet by the door can let people in by itself. It works only at the location its own sign-in is listed at, lets in once per pass, greets by a first name, and names nobody when it says no.
- b29075e: An app can let people book a place in a class by what they hold: a membership, a pack, a single price, or nothing for a free class (`book` on the bookings table, and on the person's own entry). The place, what pays for it and the spot are taken in one save. Cancelling says first whether it is still free and what a late cancel costs. The front desk books through the same rule, and Adminium closes the bookings of a class that is called off and gives back what they took. A full class can keep a waiting list that moves on by itself: the first in line whose holding pays is booked when a place frees, somebody without one is offered the place to buy for a while, and nobody is booked at night who could not say no in the morning. An offer for newcomers is sold once to somebody new; staff can sell it again with a reason. An app's message can wait for the end of the quiet hours (`quiet` on an outbox producer). A posting's give-back can carry inputs of its own (`reverse.map`), and an offer's tag can be a link.
- 442eb59: What the law protects most is kept apart. A table marked `special` is opened one row at a time by the owner, or by staff whose role reaches the row as their own, and every open is written down first: who, whose, when. Its rows and files are in no export, search, widget, summary, rule, mail, bell, document, live update, saved app or sample, reach no API key, assistant or Studio preset, and leave no value in the audit log. Deleted is deleted: no undo, no bin. A manifest that would lead a row anywhere else is refused.
  
  An app can ask its people health questions (`health`), through a forms add-on that keeps the answers in a special table: under a consent of their own, answered by a signed-in person or a child's guardian, or by both from the age of consent to 18. A second yes, and "still right", are to the answers as they were read (`kept.seen`): changed since, they are refused. The answers go when the consent is withdrawn, so many days after the last membership or pack ended, a year after they were last confirmed, and with the person. A person's download says that there are some and holds none.
  
  Thirty days before that year is over, whoever can say that the answers are still right is asked once by e-mail: the person, a child's guardians, or both while both must agree. The mail ("Details to confirm", in eight languages) says what day something is deleted and leads to the app's page (`health.page`), and never what it is about or who.
  
  A role that reads special rows through a listing and may itself set that listing back to a value that counts is refused at install.
  
  A person can hand in one file as proof for a request of theirs; of several sent at once, one is kept. The owner alone opens it, and its bytes are deleted when the request is decided.
  
  A role's listing can count around the day of a moment (`near`): an instructor reaches who is booked into their class from the day before it to the end of its day, on the business's calendar.
  
  No film or title of a special row goes to the video service, no file of one is sent for another row, and a film that was there before is given no address to play at.
  
  A Studio preset and a lead's notes no longer read a row of a read-logged table.

## 0.4.8

### Patch Changes

- b24aa99: A lesson player: `@adminium/public-client/player` plays one media column of one row with Video.js 10 (`@videojs/html`, an optional peer the app bundles). A film kept as a file plays in a `<video>`, a film on a video service in Video.js's own HLS element, with its picture as the poster, small pictures of the film over the time bar and the row's captions columns as tracks. Video.js's default skin gives the quality menu, speed, captions, keyboard keys and screen-reader labels, in the page's language; its accent follows the app's `--accent`. The player says in a live region, in eight languages, when a film is being prepared (and asks again every half minute), could not be prepared, is not available, when the school's video hours are used up (the service's 402) and when the session has ended. It asks for a new link a minute before the old one ends, or when one is refused, and plays on from the second reached. It starts where the person stopped and keeps their place every fifteen seconds and on pause, end and stop.
- a17a1b6: A media column can hold a film kept by a streaming video service (`video-provider@1`). With `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and `ADMINIUM_VIDEO_WEBHOOK_SECRET` set (adminium.app sets them on a deployment whose video is on), a lesson editor asks `POST /api/v1/video/uploads` for an upload address for one record's column, the browser sends the file straight to the service, and the service's signed webhook (`POST /api/v1/integrations/video/webhook`) says when the film is ready. The film's `vid_` id is written into the column, and the column takes only a film uploaded for that record. `POST /public/media/...` then hands out the service's HLS address with a token this server signs itself, for the film's length and half an hour and never past the session; it says `processing` until the film is ready. The server makes its signing key at the service once and keeps the private half sealed. "Sign out everywhere" tells the service to refuse that person's tokens. The service's origin is added to `media-src`, `connect-src` and `img-src` on an app's customer pages only. A film no record holds any more is taken off the service by the daily files sweep, `files.unattachedHours` after the sweep first found it so. `mediaLink()` in the public client now answers `kind: 'file'` or `kind: 'provider'`.

## 0.4.7

No changes in this release.

## 0.4.6

No changes in this release.

## 0.4.5

### Patch Changes

- 8e42ddb: The admin console is called Admin, not Studio, in every word a person reads: the user menu, "Go to Admin", paths such as "Admin → Settings → AI", the server's and the CLI's messages, the docs and the skills. Each language uses its own word: Verwaltung, Administration, Administrace, 管理后台, 管理後台, لوحة الإدارة. Addresses (`/studio/…`) and code names do not change.

## 0.4.4

### Patch Changes

- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- b072fd6: A buyer withdraws from their own purchase online. A payable's `withdraw` (`payments.withdraw`) names the withdrawal table and its link, the days counted from a moment of the purchase, the purchase's columns with what is given back and kept (worked out by the app), the right given up (a digital course started at once) and the move. `POST /public/records/:ref/:id/withdraw` (`payments.withdraw()` in the public client) writes the withdrawal row, moves the purchase so its gate closes, and starts a refund of that amount on its online payment; refused as `PUBLIC_WITHDRAW_REFUSED` (`window`, `no-right`, `not-paid`, `already`), somebody else's purchase is not there, and a browser that names an amount is refused. The legal kit's withdrawal builders take the table's name, so an app's own `withdrawals` table no longer clashes with them. Needs Adminium 0.4.4.

## 0.4.3

### Patch Changes

- c03ef71: Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.

## 0.4.2

### Patch Changes

- 7887b96: The enrol door opens a third way: `{ "way": "membership" }`, for a member whose plan opens the course. `publicAccess.enrol.membership` names the member table and the enrolment's link to it, the plans (with conditions that leave out a plan that gives credits), and what a plan opens: every course (`everything`, a column of the plan row such as `covers: "all"`), the courses its link table names (`cover`, a collection), or both. The door writes the enrolment naming the person's own current membership; a plan that does not open the course is refused (`plan`), and so is a person with no current membership of their own (`membership`). A gate source that would open on such an enrolment without a `member` condition on that link is refused at install, so a member who stops paying loses the course at once, the enrolment and their progress kept. Needs Adminium 0.4.2.

## 0.4.1

No changes in this release.

## 0.4.0

### Patch Changes

- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- 334b0da: `memberships.mine` also says when a membership started, which service charges it, when a grace ends, when a pause begins and when a cancel asked now would take effect.
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 00fd932: An app's own screens can now take memberships through the public client: `client.memberships` reads the plans and the ways open, joins (with its human check), answers what the signed-in person holds and runs each of their actions on it — pay, cancel, take a cancel back, the card page, a change of plan, joining from a trial, withdrawal — and sends the cancel form for anyone. `memberships.preview` answers what an upgrade at once charges today before the member confirms it (`POST /api/v1/public/memberships/preview`): the payment service's own figure where it can say, else Adminium's sum over the paid period running now. The client also knows the `PUBLIC_MEMBERSHIP_REFUSED` and `PUBLIC_NOT_HOLDING` refusals.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- 0debd10: A new entry, `@adminium/public-client/config`, resolves a customer page's server and browser key: the baked pair, else the document a hosted build is served at its own mount, instance or mapped domain included. It reads the tables, keys, add-ons, rehearsal token, skin, surface and the closed answer, and takes the app's own checks for its look and pages.
- ffac299: `client.desk` takes the customer's files and opens a confirmed request:
  
  - `uploadFile(file, { name })` sends one file for the next web form or reply, with the upload proof a guest owes. `send` and `reply` name the ids in `files`, and a form refused for them answers `{ ok: false, reason: 'files' }`.
  - `file(code, id)` and `helpFile(id)` download a thread's file and a public help article's file, as blobs with their names, sent with the key and the session.
  - `confirmAndOpen(token)` is the confirm press that also answers the request it opened: a 30-minute session on the app's key of purpose `key`, which the page hands to that key's client with `adoptSession`. `confirm` still answers true or false.
  - A request line carries `productId` when the app's tickets name a product.
- 3d48ecd: `client.desk`: a support desk's customer side from a page. List the asker's requests and read one's public thread (`null` for one that isn't theirs), reply, mark solved, reopen; send the web form (a guest's human check is solved here, and a refusal the desk names comes back as `{ ok: false, reason }`); ask for the confirm mail again or take the request back; peek at and press a confirm link; ask for a new personal link; search the help centre and read its popular articles.
- 0883007: The public config names the app's modules that are on (`modules`), so a connected build picks its menus by the install's shape; and, on the owner's preview of a surface not open yet only, says `preview: true` with where Studio keeps the install's legal texts (`console.legal`).
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).

## 0.4.0-rc.20

No changes in this release.

## 0.4.0-rc.19

### Patch Changes

- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.

## 0.4.0-rc.18

No changes in this release.

## 0.4.0-rc.17

### Patch Changes

- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 0883007: The public config names the app's modules that are on (`modules`), so a connected build picks its menus by the install's shape; and, on the owner's preview of a surface not open yet only, says `preview: true` with where Studio keeps the install's legal texts (`console.legal`).
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).

## 0.4.0-rc.16

### Patch Changes

- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).

## 0.4.0-rc.15

No changes in this release.

## 0.4.0-rc.14

### Patch Changes

- 334b0da: `memberships.mine` also says when a membership started, which service charges it, when a grace ends, when a pause begins and when a cancel asked now would take effect.
- 00fd932: An app's own screens can now take memberships through the public client: `client.memberships` reads the plans and the ways open, joins (with its human check), answers what the signed-in person holds and runs each of their actions on it — pay, cancel, take a cancel back, the card page, a change of plan, joining from a trial, withdrawal — and sends the cancel form for anyone. `memberships.preview` answers what an upgrade at once charges today before the member confirms it (`POST /api/v1/public/memberships/preview`): the payment service's own figure where it can say, else Adminium's sum over the paid period running now. The client also knows the `PUBLIC_MEMBERSHIP_REFUSED` and `PUBLIC_NOT_HOLDING` refusals.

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

### Patch Changes

- 0debd10: A new entry, `@adminium/public-client/config`, resolves a customer page's server and browser key: the baked pair, else the document a hosted build is served at its own mount, instance or mapped domain included. It reads the tables, keys, add-ons, rehearsal token, skin, surface and the closed answer, and takes the app's own checks for its look and pages.

## 0.4.0-rc.5

No changes in this release.

## 0.4.0-rc.4

### Patch Changes

- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- ffac299: `client.desk` takes the customer's files and opens a confirmed request:
  
  - `uploadFile(file, { name })` sends one file for the next web form or reply, with the upload proof a guest owes. `send` and `reply` name the ids in `files`, and a form refused for them answers `{ ok: false, reason: 'files' }`.
  - `file(code, id)` and `helpFile(id)` download a thread's file and a public help article's file, as blobs with their names, sent with the key and the session.
  - `confirmAndOpen(token)` is the confirm press that also answers the request it opened: a 30-minute session on the app's key of purpose `key`, which the page hands to that key's client with `adoptSession`. `confirm` still answers true or false.
  - A request line carries `productId` when the app's tickets name a product.
- 3d48ecd: `client.desk`: a support desk's customer side from a page. List the asker's requests and read one's public thread (`null` for one that isn't theirs), reply, mark solved, reopen; send the web form (a guest's human check is solved here, and a refusal the desk names comes back as `{ ok: false, reason }`); ask for the confirm mail again or take the request back; peek at and press a confirm link; ask for a new personal link; search the help centre and read its popular articles.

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

## 0.3.93-rc.1

## 0.3.93-rc.0

## 0.3.92

## 0.3.91

### Patch Changes

- a0508b7: **The customer surface's gate, written once, and who a session is signed in as.** `@adminiumjs/public-client/gate` carries what each app wrote in its own `gate.ts`: the served surface (`surfaceOf`), the served config with its closed answer (`readSurfaceConfig`), the gate as a small store every surface refusal moves (`createGate`, the client's new `onSurfaceRefused` option, `listenForSurface` for a page's own fetches), the screen drawn (`drawnView`, `OPEN_PAST_GATE`) and the safe leave to another surface (`leaveForHome`). Apps that keep their own `gate.ts` keep working. `GET /public/session`, a sign-in door, answers the session held (its level, its surface and the address it proved), so a page on a surface for invited customers can say who is signed in; the client asks it with `signedInAs()`.

## 0.3.90

### Patch Changes

- d5d8675: **A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the server's logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.

## 0.3.89

## 0.3.88

## 0.3.87

### Patch Changes

- 0fb19b3: **The public client reads an install's legal texts and knows their refusals.** `client.legal()` reads the newest published version and `client.legal({ version })` one by its number; `config().legal` is typed. An order refused because the legal texts changed while the page was open now arrives as `LEGAL_VERSION_MOVED` (with `error.legalVersionMoved.latest`, the newest number) and a change of an order's version as `LEGAL_VERSION_FIXED`; before, both arrived as `PUBLIC_UPSTREAM_UNAVAILABLE`, which reads as "try again later". The review refusals `PUBLIC_REVIEW_DONE` and `PUBLIC_REVIEW_NOT_YET` are known too.

## 0.3.86

## 0.3.86-rc.0

## 0.3.85

## 0.3.84

## 0.3.83

### Patch Changes

- 1fd528d: **A closed customer surface can take a cancellation, and a sign-in link opened on the wrong address is no longer spent.** On a customer surface that is switched off (or whose host names a surface that is gone), an app that keeps entries open on every surface (`everySurface`) now gets two more answers there. `GET /public/config` answers with only those entries, the shop's zone and currency, and no sign-in or documents, so the closed page can draw its legal pages. Every config now also marks such an entry `everySurface: true` (the reply used to drop the mark). `GET /public/challenge?purpose=write` answers when one of those entries asks for the human check ("Cancel a contract"), and the proof it hands out is marked, inside its signature, so it is spent only on an entry kept open everywhere; any other purpose is still refused with `SURFACE_CLOSED`. The write check a signed-in or invited-only surface gives a visitor it keeps out is marked the same way. A shop that keeps nothing open everywhere answers neither, as before. `POST /public/claim/link/verify` with a link for another surface of the same install, opened on this surface's address, no longer spends the link or opens a session that would not work there: it answers `409 SURFACE_ELSEWHERE` with `params.home` (the link's surface's address) and `params.surface`, so the page takes the same link to `<home>/c#<token>`. The code from the same e-mail, typed on the wrong surface's address, is handled the same way: the right code is not used up and opens no session, and the same `409 SURFACE_ELSEWHERE` sends the page to `home` to type it there. Both are decided on the link alone, before its person is read, so a decoy's link or code answers exactly as a real one does; a surface with no address to send anyone to opens the link or code where it is used, as before. `@adminium/public-client` now knows `SURFACE_CLOSED`, `SURFACE_SIGN_IN_REQUIRED`, `SURFACE_NOT_MEMBER`, `SURFACE_ELSEWHERE` and `SURFACE_INVITE_REFUSED`, which it used to report as `PUBLIC_UPSTREAM_UNAVAILABLE`, each with its status and `params.surface`. `openLink` now answers `{ surface, home }` on success instead of `true` (still `false` for a used link, so `if (!opened)` keeps working; a check for `=== true` must change), and throws `SURFACE_ELSEWHERE` with `error.elsewhere` holding `{ surface, home }`; `verifyLinkCode` throws the same.

## 0.3.82

## 0.3.81

## 0.3.80

## 0.3.79

## 0.3.78

## 0.3.77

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

## 0.3.75

## 0.3.74

## 0.3.73

## 0.3.72

## 0.3.71

### Patch Changes

- f76920f: A booking rule can now keep a buffer after each visit, block the times a person is away (time off, or a calendar table only Adminium writes), share "anyone" evenly and flag who it picked, cap a person's hours by the studio's, and hold only guests to the booking window. A strip of days reads its days once, and names the window's last day. Hours a booking rule reads must be a time of day. A guest may not change who they see inside the cancellation window. A dashboard can ask how booked each person is (`booking-occupancy`).
- 2bf8022: `forgetMe()` now returns what the delete could not reach: `keptBalances` and `giftsNotLinked`.
- 0de09f0: `client.list(ref, { via })` sends its filter, so a shop can filter products through their variants (a colour and a size on one variant). A list that declares no `via` in `manifest/access.json` answers 400 `PUBLIC_QUERY_REFUSED` to such a call.
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.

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

### Patch Changes

- 328e468: An app's customer screen can now ask how a record's online payment stands when the customer comes back from the pay page: `GET /api/v1/public/payments/state?ref=…&id=…` (`client.payments.state(ref, id)`) answers `none`, `open`, `confirming`, `paid`, `failed` or `expired` (and `test` for a rehearsal's test payment). It answers only for a record the visitor can already read through that entry, as a start does, and says nothing else of the payment: no amount, no service, no id. It is never kept by a browser or a cache.

## 0.3.60

### Patch Changes

- 8a64589: An app's own screens can now take payments online. `GET /api/v1/public/payments/available` answers whether the key's app takes payments online right now (switched on in Payments → Apps, a payment service live, the pay address reachable, payments allowed by the operator), and nothing else. `POST /api/v1/public/payments/start` with `{ ref, id }` answers the pay link of a record the visitor can already read through that entry, with the same 404 as a read for a record that is not theirs; it always owes a `pay-start` proof, uses the record's own amount, reuses the record's current live link, and is refused `409 PUBLIC_PAY_REFUSED` (`params.reason`: `off`, `nothing-due`, `not-now`, `not-payable`). A public create entry that says `"pay": true` (of one of the app's payable tables, behind the human check) answers the new row's `payUrl` in its first reply, never in a replay; an endpoint made in the builder that says `pay` must be a single create, behind the human check when anyone may make it; an app update that newly makes an entry answer pay links is asked like any other widening. The pay page offers "Back to {app}" once a visit is over, to the app's own customer address and the path its payable names (`returnTo`). The public client has `payments.available()`, `payments.start(ref, id)` and `payUrl` on a create. `pay` needs Adminium 0.3.60.
- 8a64589: Someone who manages payments can now rehearse an app's checkout before going live. `PUT /api/v1/payments/rehearsal` switches it on for themselves for four hours (`GET` reads it). While it is on and they are signed in on the app's customer side opened on the staff address, the app's `payments/available` answers `{ online: true, test: true }` for them alone (never kept by a cache, and `test` is on the public client's answer too), and the customer side's config hands them, and only them, the `rehearsal` CSRF token their writes carry; the rows they make there, and on the app's staff screens, are sample rows from the start, entered before the app's mail and rules hear of them (the app's sample list is made when there is none), and a payment started for one is a test link on the address they are on; an app still switched off for real money takes its test payments all the way through the pay page, the checkout and the record. A rehearsal order that could not be entered as a sample row gets no pay link. A test payment on a sample row is now written into the app's own tables like a real one (its payment row joins the sample list, its record is moved to paid and re-recorded), so "Remove sample data" takes it all; a test payment never reaches a row that is not a sample row, and one whose sample row was removed meanwhile ends quietly.

## 0.3.59

## 0.3.58

## 0.3.57

## 0.3.56

## 0.3.55

## 0.3.54

## 0.3.53

## 0.3.52

## 0.3.51

## 0.3.50

## 0.3.49

## 0.3.48

## 0.3.47

## 0.3.46

## 0.3.45

## 0.3.44

## 0.3.43

### Patch Changes

- 7296807: A shop's product assets: a file column may take a cleaned SVG (`svg`, kept only as Adminium writes it again from its own tree, with no script, event handler, outside link or foreign namespace), 3D models (`glb`, `stl`, `3mf`) and web fonts (`woff2`), each read whole as it is uploaded and refused when it is not what it says (a GLB pointing outside itself or needing Draco or meshopt, a zip renamed 3MF, a 3MF declaring more than it may unpack). A public entry's new `assets` list serves such columns to every visitor's browser at `GET /api/v1/public/assets/…`, on the pictures route's terms, each kind held to its own size (a model 30 MiB, a font or an SVG 2 MiB). `assetUrls` in the public client builds their addresses.
- 342b923: A guest may upload a file into an app's file column: the column's file rule says what a guest may send (`upload: { kinds, maxBytes, maxCount }`, kinds from `jpg`, `png`, `pdf`, `text`, `tiff`) and a public entry that writes the column lists it in `uploads`, on the entry or on a level of its child rows. The page sends the file to `POST /api/v1/public/uploads?ref&column&name` (the body the file; one proof of work a file unless the guest is signed in to the entry), and the guest's next create or signed-in change names the upload's id in the column. Once that write is saved the file is the row's own, as a staff upload is: staff open it, the guest reads it through `GET /public/files`, it goes to the bin with the row and an erasure removes it. A write that does not stand lets the file wait again (a day for a column's file, two hours for a form's), and a write stopped between its save and the file's adoption is mended by the uploads sweep. File columns take files up to 100 MiB (`files.maxBytes` still holds every upload) and `tiff`, kept and handed back only as a download: only PNG, JPEG, WebP, GIF and PDF open inline on the public side. Strangers' uploads count only files waiting to be attached, in two pools (`publicUploads.columnsShare`, half each by default), with a daily bytes cap per network address (`publicUploads.perAddressDailyBytes`, 500 MB); the owner's notice names the full pool. The public client sends one with `upload(ref, column, file)`.

## 0.3.42

## 0.3.41

## 0.3.40

### Patch Changes

- 4001570: A QR code can carry a page's address: `qrMatrix` and `qrSvg` in `@adminium/public-client/qr` (and the server's QR functions) take `{ page: true }`, which allows up to 256 bytes (`QR_PAGE_MAX_BYTES`) for a form's or a page's link. A ticket's code stays held to 64 bytes without it. Both sides are held to one shared fixture of page addresses.

## 0.3.39

## 0.3.38

## 0.3.37

## 0.3.36

## 0.3.35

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

### Patch Changes

- be78bbb: Discounts, codes and staff discounts are worked out by Adminium inside the save. A table's price rule has an add-on that keeps offers lower an order's price whenever a line, a code, a reduction by hand or the customer changes; every save and quote says which reductions applied, and a guest's own read of the order says the same afterwards. A code typed on an order is found in the add-on's tables and refused on its own field; what an order used is recorded once, where it posts. What a return gives back is decided from the order priced again without it. An owner can switch a rule, store one for a table of their own and have the columns it needs made with it, try an offer on a saved order before it is on, and have a discount code made that reads like no other. The last four characters of a code are kept beside it.

## 0.3.18

### Patch Changes

- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).

## 0.3.18-rc.0

### Patch Changes

- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).

## 0.3.17

## 0.3.16

## 0.3.15

## 0.3.14

## 0.3.13

## 0.3.12

## 0.3.11

## 0.3.10

## 0.3.9

### Patch Changes

- A parent limit's availability answers several parents in one request: `?under=12,15,19`, or `parentAvailability(ref, { under: ['12', '15', '19'] })` in the public client. A page that lists many shows read their tickets one request each, and one visitor's page load used a large share of an address's read budget.

## 0.3.8

## 0.3.7

## 0.3.6

### Patch Changes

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

## 0.3.5

## 0.3.4

## 0.3.3

## 0.3.2

## 0.3.1

### Patch Changes

- 94b24f9: An app's clients can sign in by an emailed link, open a row shared by a link's code, read rows only as far as their parent is theirs, and download their own private files; the public client gains the link, shared-link, file, documents and add-on settings calls.

## 0.3.0

### Patch Changes

- 64a1f12: **Apps can take bookings against people's hours, not just seats per slot.**
  
  A table may carry a booking rule: the practice's opening hours and breaks, each person's own hours,
  closures (for everyone or one person), how many days ahead and how much notice, the slot grid, and
  which kinds of visit each person offers. Every write — a guest's, the desk's, an import's — is held
  to it on the venue's clock, and two people booking the last time at once get one booking. "Anyone"
  picks the first person free in the app's order. Availability answers free or full per time, and a
  strip of days open, full or closed; a person moving their own visit is not blocked by it
  (`exclude`). A cancellation inside the notice window is flagged on the row, and a guest cannot move
  a visit that late. `@adminium/public-client` gains `bookingTimes()` and `bookingDays()`.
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
- ae41762: **The public client can replace, delete and batch-write rows, and `list()` reads every response shape.**
  
  - `replace(ref, id, values)` sends a PUT. Every column the key may write must be included.
  - `remove(ref, id)` deletes one row.
  - `batch(ref, rows)` writes 1 to 500 rows in one transaction and returns `{ count }`.
  
  `list()` returns `{ data, cursor }` whether the endpoint answers wrapped, as a bare array (the
  next cursor comes from `X-Next-Cursor`) or as a single row, and it makes no extra request to
  find out which. `PublicAction` gains `replace`, `delete` and `batch`, and a ref's config may
  carry `response.shape`. These need a server from 0.3.0.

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

## 0.3.0-rc.3

### Patch Changes

- ae41762: **The public client can replace, delete and batch-write rows, and `list()` reads every response shape.**
  
  - `replace(ref, id, values)` sends a PUT. Every column the key may write must be included.
  - `remove(ref, id)` deletes one row.
  - `batch(ref, rows)` writes 1 to 500 rows in one transaction and returns `{ count }`.
  
  `list()` returns `{ data, cursor }` whether the endpoint answers wrapped, as a bare array (the
  next cursor comes from `X-Next-Cursor`) or as a single row, and it makes no extra request to
  find out which. `PublicAction` gains `replace`, `delete` and `batch`, and a ref's config may
  carry `response.shape`. These need a server from 0.3.0.

## 0.3.0-rc.2

## 0.3.0-rc.1

## 0.3.0-rc.0

## 0.2.9

## 0.2.8

## 0.2.7

## 0.2.6

## 0.2.5

## 0.2.4

## 0.2.3

## 0.2.2

### Patch Changes

- a94f776: Add the browser client for the scoped public API: a dependency-free
  `createPublicClient` that returns `null` when its build-time env is absent, so a
  demo build falls back to seed data structurally rather than in a catch, plus the
  tenant-timezone helpers every connected app needs to avoid rendering a
  15:00 London appointment at 16:00 in a Berlin browser.
