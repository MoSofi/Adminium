# @adminium/add-on-contracts

## 0.4.34

### Patch Changes

- @adminium/site@0.4.34

## 0.4.33

### Patch Changes

- 81cf7c2: A credit note on a part of an invoice can have one original, as the invoice has: made once, with its own number, for whom the invoice was issued to, and kept as long. It waits for the invoice's original. The credit note can list the invoice's lines (`of` in a document's `collection`), and say which tax rate it takes back (`rate` in a shape's `books.credits`), so the books take it from the sales of that rate. Where the credit note's own mapping names nobody, it names the customer of its invoice; if it can't, it is not drawn, and says which detail to map. Add-ons that make no such original draw credit notes as before.
- 28e7316: An e-invoice's XML is a file of its own. An add-on that draws invoices can hand it over beside the PDF of an original: it is kept as long, can be downloaded on the record and by the customer it was issued to, and goes with the email, alone or beside the PDF, as the add-on says for each customer. Originals made before this version have no XML and get none later. A drawn file far larger than any document (25 MB for a PDF or a page, 10 MB for an XML) is refused with its size, and nothing of it is kept.
- 3ed086f: Add-ons that keep stock: a ledger's read can ask for only the columns its code needs, and one save can read more rows. A column can be kept for the ledger's own code, so nobody changes it by hand (`ledgerOnly`). Three new reasons for a refused save: a number that is in stock already, one that is not in stock, and goods that belong to somebody else.
- 939b221: An invoice or a credit note is not issued before its document can be made. If the invoice add-on asks for it (`askFirst` in `originals()`), issuing is refused with the list of what is missing, and an invoice stays a draft that can be put right. A number without gaps that this save would have given is not used. For one that was issued before and is held back, the empty fields it waits for can be filled in on the locked record (`fill`), and then it is made. Two originals can never get the same number, not even on two servers at the same moment. A copy of a credit note names whom the credit note was issued to, also when its invoice went to another customer since. The check before issuing also answers `hints`: what holds nothing back and is worth a look, such as a customer's name that the PDF would print as question marks.
- @adminium/site@0.4.33

## 0.4.32

### Patch Changes

- @adminium/site@0.4.32

## 0.4.31

### Patch Changes

- Updated dependencies [fba2eb4]
  - @adminium/site@0.4.31

## 0.4.30

### Patch Changes

- @adminium/site@0.4.30

## 0.4.29

### Patch Changes

- 508db9a: Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.
- @adminium/site@0.4.29

## 0.4.28

### Patch Changes

- @adminium/site@0.4.28

## 0.4.27

### Patch Changes

- Updated dependencies [4824ffb]
- Updated dependencies [0e4d957]
- Updated dependencies [e864f78]
  - @adminium/site@0.4.27

## 0.4.26

### Patch Changes

- Updated dependencies [565c0db]
  - @adminium/site@0.4.26

## 0.4.25

### Patch Changes

- 86818eb: An action of an add-on's ledger can take a row that may be left empty (`rowRef?`): material taken for a job, or for none. And an add-on that keeps stock can say that something is blocked, as a reason to refuse a save and as a note; the dashboard says it in the reader's language.
- @adminium/site@0.4.25

## 0.4.24

### Patch Changes

- 9b2fffd: Accounting: an invoice or a credit note whose customer was removed before it went to the books no longer goes under the name "Erased person". It waits for a person, says why, and can be sent to a collective contact or be entered by hand and left out. What was sent before the removal stays as it is. An add-on for a bookkeeping service is told when a look follows a create that was never answered (`find` with `afterPut`), also when a later create was refused or this is a restored server: only then may it finish what belongs to that create.
- Updated dependencies [e4750bd]
- Updated dependencies [1a41893]
  - @adminium/site@0.4.24

## 0.4.23

### Patch Changes

- @adminium/site@0.4.23

## 0.4.22

### Patch Changes

- 91a7f25: An add-on can write a month of the books as a file for an adviser (`accounting-file`), with no sign-in and no network. A file stays as it was made; it can be made again until somebody says that the adviser has it, and what comes later goes into the next one. It is told of a customer only what its format names, field by field, and the owner agrees to that list first.
- cd5ea96: Disconnecting an account for the books now ends the access at the bookkeeping service too: the service is told which app is asking, as it requires. If it doesn't confirm, whoever manages the server is told to remove the app there by hand, and where. Calendars are disconnected as before.
  
  If a setting in the bookkeeping service has to be changed first, sending waits, says so once, and goes on by itself when it is right.
- 6ef548c: After connecting an account for the books, the page leads back to the add-on. If the service refuses the stored client ID or secret, it says so and leads to the guide, instead of asking the owner to ask themselves. A business without a name is no longer called "localhost" there.
  
  An entry that a bookkeeping service refused goes as a new request once somebody has put something right and sent it again, so the service does not repeat its old answer. While no answer came, the request stays the same, so nothing is made twice. If the subscription allows no more invoices for now, the entry says that, and what to do.
- da8c8ef: An entry for the books says more of itself: the app it comes from, both sides whatever state it is in, what it waits for, what happened when, each of its orders by number, its page in the bookkeeping service, and whose invoice it is, for people who may read that customer. What was open before the first day can be looked at before anything is switched on, and is not counted as left out when nothing was. A change made in the bookkeeping service can be marked as seen, and shows again only when something else is changed there. A file says how many entries it holds and what they come to.
  
  The start page can show what the last month's comparison came to without comparing again, with its time. A shop with a year of trade behind it no longer stands still for seconds while what was open before the first day is worked out.
- 771432e: What waited for an account, an answer or a setting of the add-on that writes the files goes on as soon as somebody has filled it in, and not an hour later. Nothing goes that a switch holds back. Whoever may see the books reads whether the adviser has looked at the accounts, who said so and when. An add-on that writes the files is told which line an amount belongs to, and can say something about a file as a whole.
  
  The menu no longer says that no pages are shared with a role above the pages of an add-on that it does have.
- @adminium/site@0.4.22

## 0.4.21

### Patch Changes

- @adminium/site@0.4.21

## 0.4.20

### Patch Changes

- @adminium/site@0.4.20

## 0.4.19

### Patch Changes

- @adminium/site@0.4.19

## 0.4.18

### Patch Changes

- @adminium/site@0.4.18

## 0.4.17

### Patch Changes

- 90c2f93: A page of an add-on, or a screen of an app's staff side, can open again on a phone with no signal. Its manifest says `offline`: which tables it may keep rows of, for how many hours (36 at most) and how many rows (500 at most). The page shows since when its rows are, takes saves that go once there is a signal, and says in red when nothing is kept on this phone. The rows go when the person signs out, when somebody else signs in, when a role is taken away, and when their hours are over. Settings has a switch, "Pages that open without a signal", that empties every phone the next time it is online. Pages that do not say `offline` are served as before. When a kept page stood in for a slow line, “Load again” asks the server at once.
- 16e00b4: Emails and pages name the same hour. A new database takes the server's own time zone, which in a container is UTC. While nobody has set it and it is not the time your browser shows, Getting started asks which time your customers read, with your browser's time zone as the suggestion. An add-on's own pages are told the time zone of their database, and whether it is only the server's guess (`useAccess().timeZone` and `timeZoneGuessed`).
- 36ec868: When an add-on worked nothing out for a row, a page of the add-on can now ask for it to be worked out again (`useWorkOutAgain`). The add-on names who may ask, by the right to correct its rows (`again` on the action of its ledger); without that nobody may. A row that already has its result is left alone, so asking twice never counts twice.
- 4afeda0: An add-on's action can say which input proves who a person is (`proof`), such as an address or the last digits of a mobile. Adminium then counts wrong ones: after 10 for a person in a day, or 20 by one user in an hour, it refuses further tries with `too-many-tries` and says how long to wait. A right proof costs nothing, also when the save is refused for something else. Whoever reads all the personal details on that person's row has nothing to guess: their tries are not counted, and they can let the others try again, by the row or by the address. A role that sees only the name, or only some of the rows, is counted like anybody else.
- @adminium/site@0.4.17

## 0.4.16

### Patch Changes

- @adminium/site@0.4.16

## 0.4.15

### Patch Changes

- @adminium/site@0.4.15

## 0.4.14

### Patch Changes

- 43b869f: New contract `accounting-provider@1` for add-ons that reach a bookkeeping service, with a demo company and a conformance suite.
- ba2ca2e: What is still owed back of a payment is worked out in one place: what is due, less every refund made or on its way since then, less what was marked as paid another way, less what the bank took with a dispute. It is asked for again right before money is sent and before anybody is told.
  
  - What a person marks as paid another way stays counted. Should more become owed later, only the rest is asked of the payment service.
  - Before Adminium sends money back by itself, it asks the payment service what it gave back of that payment. Where the service cannot say and the money became owed a while ago, nothing is sent: the payment managers are told the sum, and to look at the payment service first.
  - Every refund since the money became owed counts, whoever made it: also one made by hand while Adminium's own is still on its way, and one made by hand after staff ended a membership with a refund and before that end was on record.
  - Where the payment service names money it gave back that Adminium has not heard of, nothing says what it was for. Nothing is sent by itself then: a person is told what is owed. Once that refund is heard of, or fails, the sum is worked out again.
  - A purchase paid with more than one online payment is never marked "Refund owed" for more than is owed in all.
  - A cancelled order's refund and a pause fee are owed again, and told again, where a lost dispute is won after all or a refund of them fails later.
  - The hourly run also finds what goes back by hand after a withdrawal, the fee of a pause that was dropped, and what is missing of a refund promised for a later day, and tells the payment managers once.
  - A payment service may answer `refundedOf`, what it gave back of a payment so far (`payment-provider@1`, `subscription-provider@1`). It is optional.
- f204fa9: An add-on's console pages can draw a map with a route and pins to move (`MapView`), take a signature (`SignaturePad`) and photos (`PhotoInput`), and send an offline queue's saves (`useQueueSession`). Signing out asks first while such a page still holds saves that were never sent. An add-on whose pages show maps says `"maps": true`, and its install asks whether maps are shown, as an app's does.
- ae8fc77: Staff can change the plan of a member whom a payment service bills: the change is booked at the service for the next renewal, as the member's own change is. Before, it was always refused as if the service were away. Where the member must approve the change at the service (PayPal), nothing is booked and staff are told to ask them. A change taken back leaves the member at the price they pay, not at the plan's price of today, and previewing an upgrade no longer makes a price at the service.
  
  A member moved to a plan's new price is charged it from the day they were told, at a bank-debit service too. A payment add-on may say how many days before a renewal it makes its charge (`priceChangeLeadDays`, 3 to 28, else 3), and the new price reaches it that early, but never so early that a renewal before that day takes it. The member's price on record stays the old one until a period at the new one is paid. If a charge was already made at the old price, the day moves on to the next renewal, and the membership is no longer marked for a person to look at.
- @adminium/site@0.4.14

## 0.4.13

### Patch Changes

- @adminium/site@0.4.13

## 0.4.12

### Patch Changes

- @adminium/site@0.4.12

## 0.4.11

### Patch Changes

- @adminium/site@0.4.11

## 0.4.10

### Patch Changes

- @adminium/site@0.4.10

## 0.4.9

### Patch Changes

- ce5ad92: A payment service that sends several events in one webhook (a day of direct debits) has them all read at once, not at the next hourly check: its add-on exports `webhookBatches`. An add-on may also ask that a bad signature is answered with 498 (`webhookBadSignatureStatus`), which stops the service sending it again; every other service gets 400 as before. A webhook may be up to one megabyte. GoCardless is named as itself on the pay page, in Studio and on receipts.
- ec72d86: A member can pause their own membership, by the rules of their plan. An app that maps `memberships.plans.memberPause` and `memberships.pauses` gets it: how long, how many in twelve months, the notice, a fee paid before the pause is booked, and whether the pause moves the end of the minimum term. The member reads the dates, the fee and the term before and after (`memberships.previewPause`), and only that is booked (`memberships.pause`). The pause ends by itself: a declined card then makes the membership past due and is tried again on days 1, 3, 7 and 14. Members paid through a service pause only where its add-on says it can bring a pause back (`resumesAtOnce`). A payment add-on that changes prices from the next period only is no longer offered for an upgrade at once: what it said of itself did not reach the server. If the payment service does not give a pause's fee back, the payment is marked as a refund owed and whoever manages payments is told.
- 31bf439: A membership can start after the withdrawal period. An app that maps `memberships.member.startsAt` (and a `scheduled` status) gets it: a member who does not ask to start at once is `scheduled` until the fifteenth day. Until then it gives nothing and nothing is charged; the first charge, or the first pay link, falls on that day, the minimum term counts from it, and it can be cancelled or withdrawn from before it begins. A payment add-on is told apart a later start from a free trial (`firstChargeFor`). A joining fee charged with a card's first period no longer marks the membership as needing a look.
- 442eb59: What the law protects most is kept apart. A table marked `special` is opened one row at a time by the owner, or by staff whose role reaches the row as their own, and every open is written down first: who, whose, when. Its rows and files are in no export, search, widget, summary, rule, mail, bell, document, live update, saved app or sample, reach no API key, assistant or Studio preset, and leave no value in the audit log. Deleted is deleted: no undo, no bin. A manifest that would lead a row anywhere else is refused.
  
  An app can ask its people health questions (`health`), through a forms add-on that keeps the answers in a special table: under a consent of their own, answered by a signed-in person or a child's guardian, or by both from the age of consent to 18. A second yes, and "still right", are to the answers as they were read (`kept.seen`): changed since, they are refused. The answers go when the consent is withdrawn, so many days after the last membership or pack ended, a year after they were last confirmed, and with the person. A person's download says that there are some and holds none.
  
  Thirty days before that year is over, whoever can say that the answers are still right is asked once by e-mail: the person, a child's guardians, or both while both must agree. The mail ("Details to confirm", in eight languages) says what day something is deleted and leads to the app's page (`health.page`), and never what it is about or who.
  
  A role that reads special rows through a listing and may itself set that listing back to a value that counts is refused at install.
  
  A person can hand in one file as proof for a request of theirs; of several sent at once, one is kept. The owner alone opens it, and its bytes are deleted when the request is decided.
  
  A role's listing can count around the day of a moment (`near`): an instructor reaches who is booked into their class from the day before it to the end of its day, on the business's calendar.
  
  No film or title of a special row goes to the video service, no file of one is sent for another row, and a film that was there before is given no address to play at.
  
  A Studio preset and a lead's notes no longer read a row of a read-logged table.
- @adminium/site@0.4.9

## 0.4.8

### Patch Changes

- @adminium/site@0.4.8

## 0.4.7

### Patch Changes

- @adminium/site@0.4.7

## 0.4.6

### Patch Changes

- @adminium/site@0.4.6

## 0.4.5

### Patch Changes

- c2cb773: Own-key AI for add-on pages: `POST /api/v1/ai/make/text` answers a prompt through the install's own AI connection, on the person's daily AI allowance (with a JSON schema, the reply comes back as its object, checked and asked again once), and `POST /api/v1/ai/make/pictures` makes up to four pictures with the picture service chosen for the Designer, on its daily counts, kept as the person's own unattached files marked as made with AI. Both need "Make content with AI" (`ai.make`), as a signed-in person, and are audited without the words. The data kit gains `ai` (`text()`, `pictures()`), absent on older hosts.
  
  Adminium Studio: a print PDF or a video a run makes is kept as the person's own file, as its pictures are (where `files.allowedTypes` takes the kind; one that is not kept is said in the run's `notes`, beside Studio's own), and a new row names it by file id. A long job answers 202 with `poll_after` and `queued`. A preset may take up to 8 photos (its `max_pictures`), and read the one row of a settings table (an add-on's own when it names one; never a secret or personal column). The runs this server starts are kept in a new table (migration 0234) for a week, so a long job is polled by its own person after a restart too, and its results are kept once.
- f22aabe: Adminium Studio for add-on pages: with `ADMINIUM_STUDIO_URL` set (and `ADMINIUM_STUDIO_KEY`, or the AI gateway's token while the gateway has Studio's origin), `GET /api/v1/ai/studio/presets`, `GET …/credits`, `POST …/runs` and `GET …/runs/:id` forward a person's runs to Studio, behind the new right "Make content with AI" (`ai.make`, Admin and Super Admin; backfilled on existing installs). Only the record columns a preset reads leave the server, as the person reads them, and pictures only cleaned; the pictures Studio makes are kept as the person's own unattached files, marked as made with AI. The data kit gains `studio` (`available`, `presets()`, `credits()`, `run()`, `poll()`), absent on older hosts. Unset, Studio is off: the routes answer 404 `STUDIO_OFF`.
  
  Studio is told this server's apps and add-ons apart (`apps`, `addons`), as its presets read them, so presets that keep their results in an add-on (Media) are offered. A run's numbers pass through, and its new rows (`rows`) too, for the page to save as the person: each row's table as this database names it (an add-on's prefixed table, `media_media` for Media's `media`) and each picture of the run it takes by the file id the picture was kept as. The server writes none of them.
  
  `GET /api/v1/ai/studio/presets` (and the data kit's `studio.presets()`) also answers `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), for an add-on page's record picker and saves. A run's `record.table` may be the preset's short name: it is found as this database names it.
- @adminium/site@0.4.5

## 0.4.4

### Patch Changes

- @adminium/site@0.4.4

## 0.4.3

### Patch Changes

- @adminium/site@0.4.3

## 0.4.2

### Patch Changes

- @adminium/site@0.4.2

## 0.4.1

### Patch Changes

- @adminium/site@0.4.1

## 0.4.0

### Patch Changes

- fa24237: The optional vitest peer takes vitest 3, 4 and 5, so an app on a newer vitest no longer gets a second, older copy installed beneath the manifest package.
- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- @adminium/site@0.4.0

## 0.4.0-rc.20

### Patch Changes

- @adminium/site@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- @adminium/site@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- @adminium/site@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- @adminium/site@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- @adminium/site@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- @adminium/site@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- @adminium/site@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- @adminium/site@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- @adminium/site@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- @adminium/site@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- @adminium/site@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- @adminium/site@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- @adminium/site@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- @adminium/site@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- @adminium/site@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- @adminium/site@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- @adminium/site@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- @adminium/site@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- @adminium/site@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- @adminium/site@0.4.0-rc.1

## 0.4.0-rc.0

### Patch Changes

- @adminium/site@0.4.0-rc.0

## 0.3.99

### Patch Changes

- @adminium/site@0.3.99

## 0.3.98

### Patch Changes

- @adminium/site@0.3.98

## 0.3.97

### Patch Changes

- @adminium/site@0.3.97

## 0.3.96

### Patch Changes

- 2ba2300: **The site format is on npm as `@adminiumjs/site`.** `@adminiumjs/skin-kit` and `@adminiumjs/add-on-contracts` now read pages in the site format and install it with them; you can also install it on its own to read, check or draw a site document. It is MIT, like the skin kit.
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

## 0.3.94

No changes in this release.

## 0.3.93

## 0.3.93-rc.1

## 0.3.93-rc.0

## 0.3.92

## 0.3.91

## 0.3.90

## 0.3.89

## 0.3.88

## 0.3.87

## 0.3.86

## 0.3.86-rc.0

## 0.3.85

## 0.3.84

## 0.3.83

## 0.3.82

### Patch Changes

- a9a1a05: **A shop can wear its own skin.** A skin package is an add-on with a `skin` block: data, never code. Its `skin.json` holds the shop's colours, faces and a layout for each part of the shop the app opens to skins (header, home sections, product card, footer…), built from a fixed set of blocks, with CSS per part that the shopper's browser keeps inside that part. It carries no script and no input field. An app's customer side says which skin contract it speaks (`frontends[].skin.contract`) and ships that contract's data as `skin-contract.json`. Attached to one install of the app (each database's shop its own), the skin is served to that install's shoppers only while it is switched on, its contract fits the build being served, and its data passes the checks; otherwise the shop shows its own look, and Studio says on the package's row which shop wears it and, for one that doesn't, where and why. Its files are served beside the shop, on the shop's own domain too, typed by extension and never sniffed. A full instance archive now carries add-ons made here (archive format 2) and puts them back checked. The checks, the loader and the renderer are the new MIT package `@adminiumjs/skin-kit`, which skin authors can install to check a skin before they upload it.

## 0.3.81

## 0.3.80

## 0.3.79

## 0.3.78

## 0.3.77

## 0.3.76

## 0.3.75

## 0.3.74

## 0.3.73

## 0.3.72

### Patch Changes

- d4db103: `shipping-carrier@1` can now describe a real carrier, with every new member optional: contact details, customs with EU codes, documents, handover, test bookings, refund states, a credential check and a look-up after an unanswered purchase. A carrier may leave out an arrival date, a collection window or a scan's place rather than invent one. `classifyBookFailure` treats a failed purchase as unknown unless the carrier clearly refused it, and the conformance suite accepts a carrier whose every purchase is new.

## 0.3.71

### Patch Changes

- 1c983d2: A person can now connect their calendar from a link, on a page that needs no account and says what happened at every step. A calendar add-on's page can list who is connected, check that a business's client ID and secret are accepted, and warn 30 days before the secret ends. On Studio's Add-ons page, a calendar add-on now shows how many people are connected or need to reconnect, with an Open button in place of Disconnect.
- c053149: A booking rule can sync each person's calendar (`booking.sync`): bookings go out to their own calendar and their busy times block new ones, by push or a regular read. A new `calendar-provider` contract, a built-in demo calendar and a conformance kit carry it. The desk reads a person's calendar state, busy times and clashes, and can keep a clash. A dashboard card can read a table of an add-on the app names, and count calendar connections (`calendar-connections`).
- ad4c4fc: An add-on can now connect a person's own outside account, such as a calendar: through a short link or the desk, with tokens sealed on the server, one refresh at a time, and a clear state when the account needs connecting again.
- bc5b266: An add-on can now show a signed-in customer the rows it holds for them (`heldBy`), let them spend one without its code reaching the browser (`held:<key>`), and run an outside script in a sandboxed page of its own (`addOn.framedPage`).
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.

## 0.3.70

## 0.3.69

## 0.3.68

### Patch Changes

- 9a830ce: Customers can now review what they bought. An app puts a `review` word on the table of the rows reviewed (an order line once its order is shipped, a visit once it is done): the add-on that keeps them, what the row is about and its name, when it may be reviewed, the person the row's claim reaches, how their name is shown, and the column Adminium stamps. A customer who reads the row through their own sign-in or the row's own link asks `GET /public/records/:ref/:id/review` whether it may be reviewed and sends `POST` with whole stars and plain words; Adminium fills everything else, refuses another customer's row, one not yet ready and a second review, and starts the review waiting. An add-on keeps the reviews and their totals (`addOn.reviews`, two tables held to the columns Adminium writes). Staff, the Super Admin included, only move a review's state, give one of four reasons to hide it, and reply, one at a time; nobody creates or deletes one. Adminium keeps the totals of the published reviews in the same transaction as every change, and works them out again when the add-on is installed or updated. A table an add-on shares among its apps may hold an app's role to its own app's rows (`appGrants.appColumn`). A forgotten person's reviews keep their stars and words and lose their name; a person's data lists their reviews, "Download everything" writes them, and the erasure's preview says how many keep their words without the name. Needs 0.3.68.

## 0.3.67

## 0.3.66

### Patch Changes

- e1eb2f5: An add-on page's calls can now be stopped for real. The `api` a page is handed takes a last `{ signal }` argument on every verb; aborting it cancels the request itself, so the server sees it go and stops its own work (a look-up at a register, say), instead of the page only ignoring the answer when it comes.
- 765ae5e: A new contract, `lead-source@1`, for add-ons that find companies and the people at them: check the owner's key, find companies by activity and place, fill in one company by its number or its name and town, pick facts from a page Adminium read, and find the people at a company's domain. Every answer is checked against a fixed shape (every text bounded, every link https, at most 50 companies or people), and anything else is read as the source being unavailable. The add-on block gains `sources`, the places such an add-on reaches (each with its own hosts, inside `network.allow`, and its own secret key), and `leads`, the add-on's two tables for what was found. A demo source with made-up companies and a conformance suite that every adapter runs are at `@adminium/add-on-contracts/testing`.
- a6d462f: An add-on can now name the kind of table its record action is for: a `record.actions` slot fill with `on: "companies"`, a `label` (and `labels` in other languages) and an `icon` is shown by Adminium's own record page on tables declared as companies (the new `addOn.slots.on` word). A source in `addOn.sources` can now carry its name as people read it (`label`, `labels`), used where Adminium says which source filled a field.

## 0.3.65

### Patch Changes

- 79a1724: A form can now end on a landing page: the new ending `{ kind: 'landing', page, addOn }` (in `FORM_ENDING_KINDS`) sends the person to that page after they send the form, at its address on the host they are on. If the page is not live, they see the usual thanks instead.
- 79a1724: Add-ons can now declare landing pages, with the new manifest word `addOn.landing` (it needs Adminium 0.3.65 or later). The add-on names its pages table and its funnels table, which must hold the columns the contract lists; `@adminium/add-on-contracts/landing` describes the page document, its blocks, its links and the slugs a page may not use (words like `login`, `account`, `admin` or `billing`), and `@adminium/add-on-contracts/landing/render` draws a page.
  
  Adminium seals the publishing of a page, whoever writes the row and through whatever door: a page goes live only if its published copy reads as a whole page (422 `landing-unparsable`), carries no block Milo wrote that nobody has looked at (422 `landing-marked`), and sits at an allowed address no other live page holds (422 `landing-slug`). Milo may write a draft but never publish one (403 `landing-assistant`). When a page was published is always set by Adminium, never taken from the request.
- 79a1724: Live landing pages are now served to strangers at `/x/pages/<slug>`, with their data and pictures under `/x/pages/api/`. The server writes each page's title, description, language and preview picture into the HTML itself, so a link shared in a chat shows the page, and a page may be indexed by search engines only on its main address. A host mapped for pages can show a live page as its home. A page's form blocks draw the real form, and its pictures are served from files the page owns.
  
  Staff get the routes a pages editor needs under `/api/v1/landing/`: a first draft of a page written by Milo from a short description (marked for review, from the person's own allowance), the live forms and live pages a page can link to, the rule a funnel leads to, picture uploads, and where a page answers. A role held to some rows of the pages table cannot use them.

## 0.3.64

### Patch Changes

- 1e18914: Two additions to the data kit an add-on's pages use (`host.data`), each absent on an older Adminium, so a page checks for it first. `useLiveTable(table, { enabled? })` follows one of the add-on's own tables: whenever a row of it is written, by anybody and through any door, the page's lists and rows of that table are read again. Forms answers are now published on the live channel too, so a forms add-on's answers list can follow new answers. `openAssistant({ prompt? })` opens the assistant's panel beside the page, with the prompt in its box for the person to send; it returns false, and opens nothing, for someone who may not use the assistant.

## 0.3.63

## 0.3.62

## 0.3.61

### Patch Changes

- 6562ec0: A printed document can now say until when its pay link works. A `date` slot whose default is `pay-link` takes the day that same link stops opening, on the venue's clock (`YYYY-MM-DD`), beside the link and the code to scan; it is the link's own expiry, so a document drawn again a week later prints the same day. An earlier Adminium puts the link's text in such a slot, so a provider prints the day only when the value is a `YYYY-MM-DD` day.

## 0.3.60

### Patch Changes

- 8a64589: Card readers at the counter. A new contract, `card-terminal@1` (`createCardTerminal`: credentials, locations, readers, two-step pairing, sending an amount to a reader, its status, cancelling, refunds and their status, events by polling), with its answer schemas, and an in-process demo reader for tests and demos. Studio → Payments → Card readers pairs a reader (the code it shows typed in, or a code shown here typed on it), names and unpairs it. A till puts a record's amount on a reader with `POST /api/v1/payments/terminal/charge` (reading the record and adding a payment to its payments table is enough: a cashier's app role), follows it (`GET …/terminal/charges/:id`), cancels it, and lists the readers (`GET …/terminal/readers`). The engine reads what is due again (a part payment may ask less, never more), holds the reader for one charge at a time, asks the reader every second in short jobs, never gives a charge up blind (a lost send is sent again with the same key; a cancel is followed by a status read, so a card tapped first is a payment; a reader off the network for two minutes is asked to take the amount off), and records the payment like any other: what was asked into the amount, the tip into the payable's `tip` column, with the approval code and the last four. A reader payment's refund goes back through its card reader service, at most what was asked; an Interac payment is refused online (refund it in cash or store credit). A card reader service with no pay page (an add-on providing `card-terminal@1` alone, such as Card readers for Square) is connected in Studio → Payments beside the payment services: its token is saved per mode and checked by the service itself, it has no webhook, no test payment and no live switch (each reader is paired in test or live mode), and it may be connected on the desktop app, since readers are asked outbound. Refunds and disputes made in such a service's own dashboard are read from its events by the payments sweep, hourly while it holds money taken in the last 120 days, and recorded against the reader payment. Studio names each reader service by its add-on's name when pairing, and asks for the location the reader is at from the service's own list (`GET /api/v1/payments/readers/locations`); Stripe needs one. Meta migration 0092 adds the reader columns on attempts and `payment_readers`.

## 0.3.59

## 0.3.58

### Patch Changes

- 9d8ac4c: Every built JavaScript file in the npm packages and the Docker image now starts with its `SPDX-License-Identifier: AGPL-3.0-only` line. The TypeScript compiler dropped the line from a file whose first statement it erases, such as an `import type`, so nearly 400 shipped files (223 of the CLI's own) had none. Each package's build now writes it back after the compiler, and CI and the image build check every built file.

## 0.3.57

## 0.3.56

## 0.3.55

## 0.3.54

## 0.3.53

## 0.3.52

## 0.3.51

## 0.3.50

## 0.3.49

### Patch Changes

- b856b25: The same app or add-on can be installed once per database. Each copy has its own row, roles, settings, outbox, templates, keys, document profiles and rules, and a request says which copy it means (`X-Adminium-Install`, `?connectionId=` or a `key~slug` address); with several copies and nothing said, the answer is `409 APP_INSTALL_AMBIGUOUS`. The first copy keeps the plain addresses; a later one gets an address from its database's name. When the first copy is uninstalled, its plain address says where the app is now ("installed on kiln", `410 APP_ADDRESS_RETIRED`) and is taken again only by an install that asks for it (`bareAddress: true`). One version runs on a server: copies are updated one at a time, each with its own review. An add-on declares `addOn.scope: "server"` to stay once per server, and a side declares `frontends[].instances` to open for every copy. A legacy instance can be made an install of its own in one reviewed step (`/apps/:key/instances/:slug/adopt`), which copies its settings and grants its staff screens to the roles that opened the first copy's.
  
  Databases can be grouped into workspaces (`/workspaces`), many-to-many, with the server's view (`ui.workspaceView`) and each person's last workspace; list routes take `?workspaceId=` to narrow, and the bootstrap lists the workspaces a person can see.
  
  Installing and updating are stricter. An update that stops after its version moved is finished by running it again, its pages, rules, roles, mails, documents, keys and starting rows included. An upload says where a file goes (`install`, `update`, `install-another`); an older version, or a self-made app of another lineage under the same key, is refused. `existing: "use"` installs onto the tables already there with no change to any of them, and refuses one it would have to change (`EXISTING_TABLE_UNUSABLE`). A self-made app's file is not installed back onto the database it was saved from (`SAVED_FROM_HERE`), and its review shows where it was made, what the owner fills in after the install, and the parts it carries. A suggested add-on that cannot be had never stops an install. A self-made app may give a table its real `name` and, on Postgres, its `schema`. Each needs Adminium 0.3.49.

## 0.3.48

## 0.3.47

## 0.3.46

## 0.3.45

## 0.3.44

## 0.3.43

### Patch Changes

- 5ad24d8: An add-on's own page puts a file into a file column of one of its own rows: `useUpload(table, column)` in the data kit uploads the bytes through the files route, judged by the column's rule as a record form's upload is, then saves the row with the file, which is when the file becomes the row's; a file whose save is refused is thrown away at once. The upload's reply for an SVG says what the cleaner took out of it (`removed`: `<script>`, `onload`, `inkscape:*` for all of an editor's notes), so a page can say "We removed …". An add-on page reads the price an app keeps for one of its rows on the app's own table that links to it, with the reader's own grant: documented in the add-on guide.

## 0.3.42

## 0.3.41

### Patch Changes

- f8d7a28: An add-on's step can be about a person (from Adminium 0.3.41). An input of kind `person` is whose row of a people table the step is about: the rule's record itself where an app declares its table as people (`@record`), or the person one link of the record names (`@link:<column>`, "the job's main contact"; a column that copies a link through another, such as a job's contact copied from its deal, counts as that link), checked at the save, one hop and no more. The rule editor's sources say which tables hold people (`people`) and which columns name one (`personLinks`). The step's columns read that person's `email`, `name`, `language` (the install's own where the table keeps none), `company`, `table` and `key` (`{ person, field }`), read as the system through the app's people declaration; the address and the name go only into columns the add-on keeps personal and never into the run's log, and a record that names nobody, or somebody with no address, fails by name and writes nothing. A `record` input may name its row by a unique column (`by`, a survey by its slug) and hold the rows it may pick to some values (`where`, 1 to 3: only live surveys), in the rule editor's list and at the run. An input may carry a line under it (`help`), and a choice's options a line each, drawn as cards. The tokens `recordTable` and `recordKey` are the rule's record as other rows name it: its table's stored name and its key. A step's row with a text key nothing else fills is given a fresh id. And a table an automation runs an add-on's step on counts as `linked` for that add-on's record tabs.
- 83455f3: A form's slug rule is shared: `@adminium/add-on-contracts/forms` exports `FORM_SLUG`, `FORM_SLUG_MAX`, `FORM_SLUGS_RESERVED` and `isFormSlug(slug)`, which the engine's door and a forms add-on's builder both hold a slug to. `api` and `surveys` are reserved: a form with either slug is never served.
- 82e26ee: A forms builder reads one status for its staff: `GET /api/v1/forms/status` answers whether mail a stranger causes goes (and why not), whether strangers can reach the public pages (the Privacy page's own answer), whether the privacy notice is set, the public address, the listed websites and every role by name. It is for a signed-in person who may read an installed forms add-on's forms (a marketer needs neither the privacy nor the roles action), never an API key, and carries no address of a person and no member of a role. `GET /api/v1/forms/mail` answers as before. The kit's forms tables (`useFormTables()`) now give each column's enum `values` and `maxLength`, the table's `sourceColumn` (the app's `source` word), and the `page` slug of a generated page of the table the reader may open, where a row a form became is shown. A forms add-on's kit also says whether the reader may start a campaign (`has['system:settings:manage']`), for its "Send by e-mail".

## 0.3.40

### Patch Changes

- 06d8ef7: The answer check has its own small entry, `@adminium/add-on-contracts/forms/check`: a page that checks a visitor's answers in the browser imports the check alone, with the few shared limits it needs (the most files a question takes, the score and star ranges), and none of the forms schemas.
- 0b9768c: A form's agreement tick that waits for a confirmation mail (`confirm`, on by default) is refused with `tick-confirm-email` on a form that asks for no e-mail address (a short answer with `check: 'email'`): the mail would have nowhere to go. Turn the confirmation off, or add the e-mail question.
- d292f8a: An outbox kind may name a consent purpose (`outbox.purposes`: `newsletter` or `surveys`). A marketing kind is judged by the consent log's answer for that purpose instead of the newsletter's; a service kind that names one still reaches the do-not-email list but skips a person whose latest answer for it is "no", when it is queued and again at the hand-over. A forms add-on with invitations may name the kinds whose template prints `{{survey_link}}` (`outbox.surveyLinks`, every producer reading the invitations table): Adminium fills it when the mail goes, with a one-use token for a named survey (the invitation keeps only its SHA-256 and when it stops, `invited_at` plus the survey's days), the open link for an anonymous one, and skips the mail with the reason when the invitation is answered or past its days, the survey is not live, or the server has no public address. Both words need Adminium 0.3.40.
  `GET /api/v1/add-ons/:key/forms/:id/summary` counts a form's answers (all of them, a page at a time) with the forms vocabulary's summary, plus how many were invited and answered, under the reader's grant on the answers table. The data kit offers it as `useFormSummary(formId)`, and `useFormTables()` lists the tables an app opens to forms (the kit's `via: 'forms'` hosts, with their writable columns and which are links); a page never reads those tables.
  A person's data now searches, downloads and erases every forms add-on's answers given by the address (a waiting sign-up included; the CSV writes each question under its label) and lists the invitations sent to it; erasing deletes the answers and empties the invitations' address and name. "How long we keep things" shows each forms add-on's answers row, read from its settings table's `answers_months`, and a nightly sweep deletes older answers.
- 2ef212d: A forms vocabulary at `@adminium/add-on-contracts/forms` (and in the package index): a form's definition (eleven question kinds, "show if" on an earlier answer, sections, a version of every text per form language, the agreement tick with its wording's version and purpose, the hidden source field, the ending) and its settings (what an answer becomes, who is told, the hourly cap and a harder check, a survey's named or anonymous mode). `parseForm` reads both and refuses with codes, not sentences; `checkAnswer` holds an answer to its form (only shown questions, each kind's own bounds, a hidden field from the page address alone, text NFC-normalised without control characters); `visibleQuestions` says what a visitor is shown; `summarise` counts results per choice, score and star, with the recommend score and the stars' average, across languages.
  The add-on block takes a `forms` word naming the add-on's tables, checked whole by `@adminium/manifest`, and add-ons have a new category, `marketing`, labelled in the add-on browser in all eight languages.
- 5c1cc31: "Your websites" on Privacy & public pages: the websites that may show a form in a frame, added several at once (every line checked as it is typed and again on save, all or none: one website per line, https, no path, not this server, not listed twice; at most 50) and removed one by one, each change in the audit log. A listed website only frames a form and talks to it: it feeds the form's `frame-ancestors` and the loader's origin check, never the public API's origins or the CORS list, and a save takes effect with no restart. The line check is published at `@adminium/add-on-contracts/forms/websites`. The page opens on "Can visitors reach your public pages?", the forms door's own answer, drawn in the same card shell as Payments' reach card. A host can now be mapped to the add-on pages with a home page: `/` goes to that page, the pages and the doors they lead to are served, and every dashboard path, `/apps`, `/ws` and the rest of `/api` are refused. An app whose only public entries open tables to forms no longer says on its settings page that it needs the public API.

## 0.3.39

## 0.3.38

## 0.3.37

## 0.3.36

## 0.3.35

### Patch Changes

- fe43d32: A table can ask for a removal's reason on every person's door (the delete route, a bulk delete, the add-on kit's `remove`), written into the audit entry with "no reason" on every other door, and can keep its removed rows readable through a row they linked to that the reader reads now (`removal: { reason, history }`).
  A column can keep its earlier values for the audit log alone (`history: "audit"`): record history, a removed row's history, a rule's `{{was.<column>}}` and a removal's live frame leave them out.
- 7fa7fec: An add-on's document can show a picture the row keeps, such as a drawn signature: a `picture` slot mapped to a file column of the document's own row is filled by Adminium with the file as a PNG or JPEG data URL and its size, only when the file is the row's own, a picture, within the column's size limit and read as the reader may read that row and column, and the add-on never reads the file store.
  An app's document of a kind its attached add-on does not draw yet no longer refuses the app's install or update: the document and its email attachment are left off, the install and update replies list it under `documents.waiting` (shown in the console), and it is made when the add-on is updated to a version that draws it.

## 0.3.34

## 0.3.33

### Patch Changes

- f412250: The demo payment service's checkout, payment, refund and event ids are random (`cs_` and 16 characters), so a server restarted after a test payment no longer hands out an id it gave before and refuses the checkout. It also forgets what is long over: a checkout never paid an hour after it expired, a paid one with its refunds after seven days, an event after an hour.
- 9f6bff8: Payments, from the sandbox walks: a dispute that arrives before its payment is written down is kept and applied; a lost dispute is recorded as money returned (balance, Refund…, a notice) and a won one says so; a refund that settles a dispute is counted once, even when the dispute's close is the first event heard or both arrive at once (dispute events may say when the dispute opened, `PaymentDispute.openedAt`); a lost dispute later reported won is undone; moving the public address while no pay address is chosen raises the pay-address alarm; a refund refused for a missing permission fails at once; a checkout that cannot start fails at once instead of holding the record; the pay address defaults to the public address; the PayPal test payment uses its own way; payment notices go out in test mode, marked Test. Setup names the webhook cards' mode, shows PayPal events by name, lists the Stripe permissions as the Stripe form names them, says when no way to pay is switched on, and keeps a service's card while the address is unreachable. Every refund is its own line on a record's Payment panel. A status column's values are read the same way by the wizard and the server.

## 0.3.32

### Patch Changes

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

## 0.3.31

## 0.3.30

## 0.3.29

## 0.3.28

### Patch Changes

- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- 64ab81f: The project UI kit (`@adminiumjs/adminium/ui`) gains four parts: `TextArea`, and three that are loaded when first drawn — `Board` (cards in columns, moved by drag or by the keyboard, put back when the save fails), `ImportWizard` (the import wizard for one table) and `MapView` (pins with a list beside them).
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.

## 0.3.27

## 0.3.26

## 0.3.25

## 0.3.24

## 0.3.23

## 0.3.22

### Patch Changes

- d339d27: Automations reach one row further, and say what to write when a value is missing. A rule can name a column of the row its record links to (`customer_id.email`): as an email's recipient, and as a placeholder. A placeholder can carry a backup (`{{first_name|there}}`), written when the value is not there; an email block can be tied to a value (shown only when it is there, with other words in its place for a text or a heading). The email editor draws each placeholder as a chip that asks for its backup, has a Visibility section on every block, and previews the email as a reader with no values is sent it.
  
  An installed add-on can give Automations a step. The add-on's manifest says what the step is called, what a person fills in, and the one row of its own table the step makes (`addOn.steps`); the builder offers it under "From add-ons", and a rule runs it through the same write as "create a record", so the add-on's own rules, mails and events follow. A rule keeps a step whose add-on was removed and says which add-on it lost. A personal column of the record may be read only for an input the add-on itself keeps personal, and is never written to a run's log. A rule that holds such a step is checked again when it is switched on.
  
  An add-on can also say what its tables are, in one line each, and offer questions for its own pages (`addOn.assistant`). The assistant reads the lines when it describes a table and shows the questions on the add-on's pages. An add-on cannot give the assistant a tool, switch anything on, or widen what a person reads.
  
  On Automations the assistant drafts a whole rule: it looks up the live templates, the address columns, the roles and the steps add-ons give before it drafts, and says what it left out. The draft's card is drawn by the builder itself. With a rule open, a change is put into that rule's unsaved draft ("Apply to this rule"), marked, and undone with one click; nothing is saved until the person saves.
  
  Manifests that use the new words need Adminium 0.3.22 or later.

## 0.3.21

## 0.3.20

## 0.3.19

## 0.3.18

### Patch Changes

- a4f5e36: Fixed: an app removed with its tables kept and installed again lost track of its sample data, so the sample could no longer be removed with one button. Fixed: an app made with `adminium app new` on a release candidate asked for that candidate as its minimum Adminium; it asks for the release. Installing an add-on whose code decides while a record is saved, from a package nobody vouches for, now says before and after the install that this code will not run. Adminium Designer asks before it builds on an add-on that is in the server's store and not installed, naming how many tables it adds, and the app check warns when a rule takes stock and never gives it back. An add-on's own pages are told the currency of their database (`useAccess().currency`), and the bar at the foot of such a page reaches the page's edges.
- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.

## 0.3.18-rc.0

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.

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

- c440bee: A rendered document's letterhead may now carry the business's tax number,
  how to pay it, and a line for the foot of the page, beside its name, address
  lines and logo. All three are optional: an older server never sends them, and
  an add-on draws each only when it is there.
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

## 0.3.0

## 0.3.0-rc.4

## 0.3.0-rc.3

## 0.3.0-rc.2

## 0.3.0-rc.1

## 0.3.0-rc.0

## 0.2.9

## 0.2.8

## 0.2.7

## 0.2.6

### Patch Changes

- ab6314e: `describeShippingCarrier` names the inbound direction: quote is
  direction-symmetric — the same route reversed still quotes — and the refusal is
  end-symmetric, so a carrier that would refuse an address as a recipient refuses it
  as a sender. No interface member changes shape; a return is the same contract with
  the route reversed, and the suite now says so executably.
- 8fb86bf: The contract registry gains a fourth entry: `document-render@1` (bought
  2026-09-02), with two implementations in the same wave — `invoices` and `barcode-labels`
  — which is what gate asks of a new contract.
  
  It is the first contract an add-on uses to hand Adminium **bytes**. Every other
  one describes a conversation with a service: a carrier quotes and books, a
  personalizer prices an option, a transport delivers a message. This one takes a
  `DocumentSubject` — values only, no database handle, no connection, no clock —
  and returns rendered files. The subject is the only door, and it is frozen into
  the register row at render time, so a document stays what it was after the row
  it was drawn from is edited or deleted.
  
  What the conformance suite (`describeDocumentRenderer`) holds an implementer to:
  
  - every kind it names must `describe()`, with `label` and `help` as **records in
    all eight compiled locales** — never a key. There is no add-on bundle in the
    dashboard to resolve one against, so a `{key, fallback}` label would ship its
    English fallback to eight languages.
  - rendering the same subject twice is **byte-identical**. A renderer that stamps
    a clock or a random id fails here rather than on somebody's invoice.
  - money arrives as **integer minor units** and percentages as **basis points**;
    the arithmetic law itself belongs to the implementer, not the contract.
  - HTML output carries no `<script>`; PDF output is `%PDF-1.4` with a byte-exact
    xref table, asserted by parsing it back over a subject containing `é ß ø €` —
    and a kind declaring `coverage: 'ascii'` must REFUSE those glyphs rather than
    drop them silently.
  - a locale the implementer cannot draw refuses with `LATIN_ONLY` and names what
    it `dropped`; a missing required slot refuses `MISSING_SLOT`; an unknown kind
    refuses `UNSUPPORTED_KIND`.
  
  `@adminium/manifest` moves with it: an add-on may now declare
  `provides: [{contract: 'document-render', version: 1}]` and be installed, a
  setting may carry `help` beside its `label`, and `dashboard` joins the reserved
  key set — it is the host an add-on attaching to `*` is mounted under on a
  deployment with no host app, so an app of that name would make the attachment
  ambiguous.
  
  **No new slots.** `document-render@1` is drawn through the two ids that already
  existed, `record.actions` and `settings.add-on.panel`.
- ce438a0: The closed slot registry gains a thirteenth id: `shell.overlay` (bought
  2026-09-01). Surface `customer`, fill `multi`, payload `ShellOverlayPayload`.
  
  It is the first slot on a **customer shell** rather than inside one of its
  flows. Every other customer id in the registry is a place inside something — a
  product being configured, a basket line, a checkout's delivery step, a dispatch
  being read. This one is the layer above the page: a floating affordance a
  visitor can reach from any screen, and the panel it opens.
  
  Its dossier is FOUR exhibits where `record.actions` had seven, and one of the
  four is an absence — ten customer-side apps with no way to reach the operator
  from the shell. The entry says so in those words rather than dressing four up
  as enough. What it has that the twelfth did not is the condition the registry's
  own header sets: it ships **with** its fill, `live-chat`, in the same wave, so
  "a slot nobody fills is a guess" is satisfied on the day the id lands instead of
  being owed to a later one.
  
  No existing id, surface, fill rule or payload changes. A manifest that names
  `shell.overlay` needs this release plus a refreshed lockfile before it
  validates — that ordering is deliberate, and a manifest test going red in
  between is the mechanism working.

## 0.2.5

## 0.2.4

## 0.2.3

### Patch Changes

- 78cf75f: The closed slot registry gains a twelfth id, `record.actions` — one opening on
  the screen where somebody is already looking at ONE record, to do a thing to it.
  `surface: 'both'`, `fill: 'multi'`, payload "what kind of record it is, the
  record, and a way to write back".
  
  **Patch and not minor, deliberately.** The `fixed: [["@adminium/*"]]` group
  forces the highest pending bump onto all twenty workspaces, so a `minor` here
  would promote the whole monorepo for a change that adds one entry to one array.
  Nothing that exists stops working: the registry is additive, `SlotId` widens,
  and every consumer that enumerated eleven ids still enumerates eleven of the
  twelve.
  
  It arrives with **no fill anywhere**, which is worth stating in a changelog
  rather than leaving a reader to discover. The registry has refused an unfilled
  slot before, on the grounds that one nobody fills is a guess about a future
  add-on. This one is not a guess: it carries seven exhibits with a file and a
  line each, gathered by five independent surveys of the fifteen example apps and
  held to an adversarial pass, and the entry itself sets out the difference at
  length. Its first consumer is a paperwork add-on that has not been built yet.
  
  Consumers who mirror the registry — every example app vendors a copy at
  `src/testing/manifest/slots.ts` — pick this up by re-running
  `scripts/sync-manifest-validator.mjs`, not by hand.

## 0.2.2

## 0.2.2-rc.0

## 0.2.1

## 0.2.0

### Minor Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
