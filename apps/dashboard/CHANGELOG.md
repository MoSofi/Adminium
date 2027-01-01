# @adminium/dashboard

## 0.4.34

### Patch Changes

- cd730cf: A payment for a membership is written down after the business has changed its currency. A period is asked for, and its payment compared, in the currency the membership was agreed in; any other payment in the currency it was asked in. Members who pay by a link are asked in the membership's own currency. Payments that were refused for this reason before are listed under Payments with a "Record it" button for the staff who handle payments. Where an app's total would add two currencies up, the payment is recorded and marked for a person to look at. A member agreed in the earlier currency can't be moved to another plan or price, since those are sums in the new one: the page says so, and a change that was booked before is dropped and marked for a person. The member goes on paying their own price. The regional settings now warn that open orders without a currency of their own are asked for in the new one.
- Updated dependencies [cd730cf]
  - @adminium/i18n@0.4.34
  - @adminium/legal-kit@0.4.34
  - @adminium/widgets@0.4.34
  - @adminium/charts@0.4.34
  - @adminium/engine@0.4.34
  - @adminium/add-on-contracts@0.4.34
  - @adminium/app-kit@0.4.34
  - @adminium/site@0.4.34
  - @adminium/tokens@0.4.34
  - @adminium/ui@0.4.34

## 0.4.33

### Patch Changes

- a97e5e1: The add-ons page shows each add-on's own logo instead of its initials, in the list and among the installed ones. An add-on without a logo keeps its initials.
- 28e7316: An e-invoice's XML is a file of its own. An add-on that draws invoices can hand it over beside the PDF of an original: it is kept as long, can be downloaded on the record and by the customer it was issued to, and goes with the email, alone or beside the PDF, as the add-on says for each customer. Originals made before this version have no XML and get none later. A drawn file far larger than any document (25 MB for a PDF or a page, 10 MB for an XML) is refused with its size, and nothing of it is kept.
- bf9f5c9: The page Error reports says that a server you run yourself sends none, instead of "could not be read". It also says more clearly what a report holds of a page's address: no names and no numbers.
- 3ed086f: Add-ons that keep stock: a ledger's read can ask for only the columns its code needs, and one save can read more rows. A column can be kept for the ledger's own code, so nobody changes it by hand (`ledgerOnly`). Three new reasons for a refused save: a number that is in stock already, one that is not in stock, and goods that belong to somebody else.
- 12d3095: Newer versions of three packages other packages bring (seroval, semver, glob), for advisories that Adminium could not be reached by.
- 939b221: An invoice or a credit note is not issued before its document can be made. If the invoice add-on asks for it (`askFirst` in `originals()`), issuing is refused with the list of what is missing, and an invoice stays a draft that can be put right. A number without gaps that this save would have given is not used. For one that was issued before and is held back, the empty fields it waits for can be filled in on the locked record (`fill`), and then it is made. Two originals can never get the same number, not even on two servers at the same moment. A copy of a credit note names whom the credit note was issued to, also when its invoice went to another customer since. The check before issuing also answers `hints`: what holds nothing back and is worth a look, such as a customer's name that the PDF would print as question marks.
- 987e70c: A record with many related tables no longer makes the page wider than the screen: the row of tabs scrolls by itself, on a desk and on a phone, and the arrow keys bring each tab into view.
- 28e7316: A total can add a tax up by its rates: `rollup.percentBy` puts an invoice's lines together by rate and rounds each rate once, so three lines of 33.33 at 19 % come to 19.00 and not 18.99.
- Updated dependencies [81cf7c2]
- Updated dependencies [28e7316]
- Updated dependencies [bf9f5c9]
- Updated dependencies [3ed086f]
- Updated dependencies [939b221]
- Updated dependencies [eb3811c]
- Updated dependencies [987e70c]
- Updated dependencies [96ec58d]
  - @adminium/add-on-contracts@0.4.33
  - @adminium/i18n@0.4.33
  - @adminium/widgets@0.4.33
  - @adminium/legal-kit@0.4.33
  - @adminium/charts@0.4.33
  - @adminium/engine@0.4.33
  - @adminium/app-kit@0.4.33
  - @adminium/site@0.4.33
  - @adminium/tokens@0.4.33
  - @adminium/ui@0.4.33

## 0.4.32

### Patch Changes

- 264a826: For servers somebody operates for others: an instance can send its operator anonymous error reports. They are off until the operator switches them on, hold the kind of error and the place in the code but never its message, and every one that was sent can be read word for word under Settings → Error reports.
- f97aa30: An app's update dialog says what stops for visitors when its public access is not allowed, a booking form for example. When a new version replaces everything visitors use, the box is ticked from the start. Somebody who may not manage API keys can no longer close such a form by updating the app: the dialog asks for a person who may.
- Updated dependencies [264a826]
- Updated dependencies [88ac3ca]
- Updated dependencies [51cdccb]
- Updated dependencies [f97aa30]
  - @adminium/i18n@0.4.32
  - @adminium/app-kit@0.4.32
  - @adminium/charts@0.4.32
  - @adminium/widgets@0.4.32
  - @adminium/engine@0.4.32
  - @adminium/add-on-contracts@0.4.32
  - @adminium/legal-kit@0.4.32
  - @adminium/site@0.4.32
  - @adminium/tokens@0.4.32
  - @adminium/ui@0.4.32

## 0.4.31

### Patch Changes

- fba2eb4: Sites: a site's menu can stand at the top, at either side or at the foot of the window, narrow over the page or as wide as it, and be a line, a list, keys or soft pads. A phone never takes over a menu at a side: without a place of its own it has the menu at the top. A form can be boxes, lines to write on, one sentence or tiles to pick from. A picture or a stack can stay in view while the longer part beside it goes by, a row of parts can move past sideways as the page scrolls, and a thing can drop into its place. In a language written from the right, a section, stack or grid can keep its places beside a picture that can't be turned over (`mirror: false`). A price, a time or a size that is a word of its own never breaks over two lines. The Designer's Style panel has all of it.
- Updated dependencies [fba2eb4]
  - @adminium/site@0.4.31
  - @adminium/i18n@0.4.31
  - @adminium/add-on-contracts@0.4.31
  - @adminium/charts@0.4.31
  - @adminium/widgets@0.4.31
  - @adminium/engine@0.4.31
  - @adminium/legal-kit@0.4.31
  - @adminium/app-kit@0.4.31
  - @adminium/tokens@0.4.31
  - @adminium/ui@0.4.31

## 0.4.30

### Patch Changes

- Updated dependencies
  - @adminium/i18n@0.4.30
  - @adminium/charts@0.4.30
  - @adminium/widgets@0.4.30
  - @adminium/engine@0.4.30
  - @adminium/add-on-contracts@0.4.30
  - @adminium/app-kit@0.4.30
  - @adminium/legal-kit@0.4.30
  - @adminium/site@0.4.30
  - @adminium/tokens@0.4.30
  - @adminium/ui@0.4.30

## 0.4.29

### Patch Changes

- 508db9a: Retention: when the keeping time you set for documents (`retention.documentsDays`) ends, what a document printed (name, address, e-mail and every other text) is deleted from the register with its file. The register keeps its number, kind, day, currency and amounts, the record it was made of, and says when it was deleted. Documents whose file went earlier are cleared at the next nightly sweep.
- 6da7951: Apps: an app can say in which states of a record a customer may open its document, such as an invoice once the order is paid (`documents: [{ "kind": "invoice", "when": { "status": ["paid"] } }]`). Until now a customer could get a document of their own record that the app's pages did not offer yet, by a request made by hand. Asked for in another state, it is not there and nothing is drawn; one the office drew in another state stays with the office; and one the customer had while the record stood right stays theirs, also after a refund or a cancellation. When an app starts to use it, the update's check names the documents, since one a customer could open before may close. The manifest then asks for Adminium 0.4.29. An app that names its documents as before works as before.
- e8ea6fb: An app can say which values a role, or a visitor's page, may give a column of a new row. Such a column that is left out is now judged as if its default had been sent: when the default is not one of the allowed values, the save is refused, and the form says at the field that a choice is needed. Until now the default was taken, although it could not have been sent. A column without a default, and a record's first state, are left out as before. A price can still be asked for before every choice is made: only the save asks for it. Forms you have published go on taking answers: one that has no question for such a column writes the default as before, and the form's page says that a question is missing.
  
  If you built a website of your own on an app's public access, check that it sends these columns. Two apps have one that a page could leave out until now, and is refused without it from this release on: Bookings, where a new booking must say its `channel` (`page` or `embed`), and Clubs & Associations, where somebody who puts their name down for a duty must send `state` (`coming`). The apps' own pages send both already.
  
  An import into a table is refused before it starts when the person's role may not give the default of a column it cannot bring in. And a new app that limits the values of a column Adminium works out itself is refused when it is installed or updated, because that limit would not be kept; apps installed already go on running.
- 508db9a: Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.
- 738c1cb: An amount sent to a card reader whose answer was lost is no longer sent again after more than 20 hours, for example when the server was off for days: the payment service remembers a request for about a day only, so the amount could have appeared on the reader a second time. The charge is then closed as "No answer", never as if nothing had been taken. The reader is free again, and the people who manage payments are asked to look at the payment service first, because the card may have been charged. Until one of them has marked it as checked, no other charge for that record goes to a card reader. If the answer still comes later, a card that was charged is recorded once, and the mark goes; otherwise the amount is taken off the reader. If somebody had marked it as checked by then, a late payment is not recorded by itself, because it may be written down by hand already: it is shown as "not recorded" for a person to look at.
  
  Within the 20 hours the same request is repeated less and less often, up to once a minute, and it keeps its tip setting, also when the server stopped in the middle of the first one. An amount that was cancelled at the till, or that the record no longer asks for because it was paid another way, no longer waits on the reader for the next customer: it is taken off as soon as the payment service answers, and a card charged before that is recorded.
  
  A charge that the payment service refuses for good, for example because of its currency, ends at once and frees the reader. A charge on a reader that never comes back is asked about less and less often, and after a day it is handed to a person in the same way, so it no longer blocks its reader for good. Only the hours the server ran count for that day, so this also works where the server is switched off every night.
  
  A till reads two more things from a charge without an answer (`GET /payments/terminal/charges/:id`): `checked: true` stands beside `unanswered` once somebody has marked it as checked, and a late answer that the amount was taken off the reader comes back as `cancelled`, no longer as `failed`.
- 600547c: A refund whose answer from the payment service was lost is no longer simply sent again when the server comes back after more than 20 hours: payment services remember a request for about a day only, so the money could have gone back twice. Adminium asks the service first what it gave back of the payment. If that says the refund was made, it is recorded; if it clearly was not, it is sent once. In every other case the payment is marked "Refund owed", with the advice to look at the payment service first. The payment's page says "No answer" on such a refund, in the reader's language.
  
  The same limit holds for a refund that could not be sent at all, because the payment add-on was switched off or not loaded yet: nothing goes out by itself more than 20 hours after it was asked for, unless the payment service says that nothing was given back. The payment is then marked too, also while the add-on is still away, and says that nothing was sent yet. Whoever presses Refund while the add-on is away is told so, and nothing is kept to go out later.
  
  Before a refund Adminium sends by itself, it also asks the payment service what was given back already, and waits at most ten seconds for the answer. A service that can say and does not answer now is asked again a little later, and nothing is sent on a guess.
- 1272037: When a member ends up with a second subscription for one membership, Adminium cancels it and refunds what it took. If the payment service refused that refund, the membership still said that the money was refunded. GoCardless, for example, makes no refund in the first days after a debit. Now the membership says that the refund is not confirmed yet, and Adminium asks for it again every day, also for a debit that is still on its way and after days on which the payment service could not be reached. A refund that was made is followed until it has arrived. What is refused for ten days, or comes back, is handed to a person, with a sentence that says so.
  
  People who manage payments can now mark such a membership as checked, under Payments, Memberships. That ends the asking for good, for example because the money was given back by bank transfer, whatever else happens to the membership afterwards. A refund that was on its way by then is still followed: if it comes back, the membership is marked again.
  
  This also works on a membership that has ended. The people who manage payments get a notification when money of such a second subscription is left for them on an ended membership, or when the membership was removed together with its database connection.
- 9e2cac6: Automations: an app may bring up to 64 rules instead of 32 (the manifest then asks for Adminium 0.4.29). On the Automations page the rules of an app that is cut into parts stand under each part's name, in the reader's language, and a part that is switched off says that its rules do not run.
- 8c843bd: Campaigns: the line "Changes you make now apply to the next send, not this one." shows as soon as a send has started. Until now it stayed away when the send started a moment after the page had read the campaign, until the page was opened again.
- Updated dependencies [508db9a]
- Updated dependencies [6da7951]
- Updated dependencies [e8ea6fb]
- Updated dependencies [508db9a]
- Updated dependencies [738c1cb]
- Updated dependencies [600547c]
- Updated dependencies [6969eec]
- Updated dependencies [1272037]
- Updated dependencies [9e2cac6]
  - @adminium/i18n@0.4.29
  - @adminium/widgets@0.4.29
  - @adminium/add-on-contracts@0.4.29
  - @adminium/charts@0.4.29
  - @adminium/legal-kit@0.4.29
  - @adminium/engine@0.4.29
  - @adminium/app-kit@0.4.29
  - @adminium/site@0.4.29
  - @adminium/tokens@0.4.29
  - @adminium/ui@0.4.29

## 0.4.28

### Patch Changes

- @adminium/add-on-contracts@0.4.28
  - @adminium/app-kit@0.4.28
  - @adminium/charts@0.4.28
  - @adminium/engine@0.4.28
  - @adminium/i18n@0.4.28
  - @adminium/legal-kit@0.4.28
  - @adminium/site@0.4.28
  - @adminium/tokens@0.4.28
  - @adminium/ui@0.4.28
  - @adminium/widgets@0.4.28

## 0.4.27

### Patch Changes

- 0e4d957: - Sites: a picture can be a film, its frames in one sheet. It runs under the pointer, with the pointer from side to side, with the page's scroll or by itself, so a product can turn round without a line of code. It glides from frame to frame, and a long one can lie on several sheets. A film that comes with a picture of how its things move turns without a step: the page draws every place between two frames, sharp.
  - Sites: a section can wait in the window for a while as the page scrolls. A film in it runs over that time, and its parts can show one after another in the same place.
- Updated dependencies [4824ffb]
- Updated dependencies [0e4d957]
- Updated dependencies [e864f78]
  - @adminium/site@0.4.27
  - @adminium/i18n@0.4.27
  - @adminium/add-on-contracts@0.4.27
  - @adminium/charts@0.4.27
  - @adminium/widgets@0.4.27
  - @adminium/engine@0.4.27
  - @adminium/legal-kit@0.4.27
  - @adminium/app-kit@0.4.27
  - @adminium/tokens@0.4.27
  - @adminium/ui@0.4.27

## 0.4.26

### Patch Changes

- 565c0db: - Sites can move. A heading comes in word by word, a picture is uncovered, drifts in its frame, grows to its full size or turns as the page scrolls; something can float, breathe, sway or turn slowly at rest, follow the pointer a little, or come up from behind its neighbour under it; and a line of words can run past without end. All of it is in the canvas's Style tab, and none of it runs for someone whose device asks for less motion.
  - Sites: a picture can stand before the words of its section, and a header can lie over the first section of a page.
  - Sites: a picture behind words can turn over in a language written from the right, so its empty side stays under the words.
  - Sites: buttons, links and questions that open answer the pointer. A heading is never drawn thicker than its own typeface.
- Updated dependencies [565c0db]
  - @adminium/site@0.4.26
  - @adminium/i18n@0.4.26
  - @adminium/add-on-contracts@0.4.26
  - @adminium/charts@0.4.26
  - @adminium/widgets@0.4.26
  - @adminium/engine@0.4.26
  - @adminium/legal-kit@0.4.26
  - @adminium/app-kit@0.4.26
  - @adminium/tokens@0.4.26
  - @adminium/ui@0.4.26

## 0.4.25

### Patch Changes

- 56bc53f: A column marked hidden, by its app or in the schema settings, stays off the lists Adminium makes, off lists of related rows, off a record's own page and off forms that were not designed. A page that names the column still shows it, and a form asks for it where a new row needs it. Pages that exist already change with the app's next update.
- 6441b7f: Add-on pages: a number field with a unit beside it is named by its label again. A click on the label reaches the field, and a screen reader hears its name, its hint and its error. Before, all of these stood on the box around the field.
- 25f9b2d: Payments: a refund that really happened is always written on the payment it belongs to. Until now an app's own rule could refuse it for good, for example a limit on how much may go back, or a till that lets nobody change a payment once its ticket is closed: the refund was then shown as "not written yet" and tried again without end. Such refunds are now written by themselves after the update. The same goes for a refund that fails after it was done: the payment counts as paid again, even if its invoice was voided meanwhile or the client paid another way. Two refunds of one payment that are done in the same moment are both counted, and a refund row of an app never goes back from "done" to "pending". Where more went back than the app allows, because money was already given back by hand, the refund is shown under Payments for a person to look at. Adminium now also asks the app's limit before it sends a refund: where nothing is left, nothing is sent, and it says how much was paid, how much went back already and how much still can. An automatic refund that is kept back this way becomes a refund owed, with the same figures. People and apps stay bound by the same rules as before. The message "That is more than the balance." is now shown in the reader's language, with what is left. The check of an app's manifest advises against mapping `refunded` for a payable whose refunds are rows of the app's own: a new app maps `refundedElsewhere`, which does not count them twice, and one already in use keeps `refunded` and never adds the rows Adminium sent to it.
  
  If a refund failed after it was done, and the invoice had been voided or the client had paid again meanwhile, the payment went on saying "refunded". Payments that already stand wrongly are put right by themselves after the update. We found this in Client Portal, Clinic Desk, Hotel Reservations, Online Shop, Online Ordering and Bookings.
  
  **Check after the update:** if you typed in a payment by hand to make up for such a wrong figure, void it, or the money counts twice. Open Payments, look for failed refunds, and check the invoice, appointment, order or stay each one belongs to.
  
  Known limit: in an app that keeps its own list of refunds, a refund may go on saying "pending" there although it is done. This could happen when two things arrived in the same moment, and no longer does; rows that already say so are not changed by this update. Payments shows how the refund really stands.
- 5c10243: An app can refuse a range of numbers in a column and say why in its own words, in every language it speaks (`validation.not`): a tax rate kept in hundredths of a percent refuses 1 to 99. A value a row already holds is not judged again, only a new or a changed one.
- Updated dependencies [dd26cc0]
- Updated dependencies [56bc53f]
- Updated dependencies [86818eb]
- Updated dependencies [25f9b2d]
- Updated dependencies [5c10243]
  - @adminium/i18n@0.4.25
  - @adminium/engine@0.4.25
  - @adminium/widgets@0.4.25
  - @adminium/add-on-contracts@0.4.25
  - @adminium/charts@0.4.25
  - @adminium/legal-kit@0.4.25
  - @adminium/app-kit@0.4.25
  - @adminium/site@0.4.25
  - @adminium/tokens@0.4.25
  - @adminium/ui@0.4.25

## 0.4.24

### Patch Changes

- 748beaa: An add-on that was handed people but didn't say which of its rows hold them, because it was switched off at an old version say, kept the name and address of people removed meanwhile. After its update Adminium looks through its rows once and empties what is certainly theirs. What isn't certain is on the list under Privacy, A person's data, for somebody to decide on. The list under Privacy also no longer ends at 500 rows: once those are decided, the next ones are looked for until none is left. Holds are kept to, and a read-only database is never written to.
- 868d839: Privacy: where two people are on one record (a quote for one that another signs), a person's download now holds only what is surely theirs of it: a document made out to them, with its file, a payment they were asked for, a notification that names only them. Until now such a download could hold the other person's document, file, payment or rule run. What can't be told apart is listed in the search by its number or record, for you to look at, and is in no download. Documents that don't name the person's e-mail address are found by their record now, with the payments recorded on them.
- e4750bd: - Sites: a photograph can stand behind the words of a section or a stack, darkened so they stay readable; a section can run from edge to edge; a grid can have two unequal columns; pictures have new shapes (3:2, 4:5, 21:9, the height of their row) and a part that stays in view; headlines have three larger sizes. All of it is in the canvas's Style tab.
  - Sites: a price list draws a line between its rows, rows and groups keep the columns they were given, a header or footer keeps its own background, and a picture keeps its own corners.
  - Sites: the gap set on a section now spaces its parts; it did nothing before.
  - Sites: a link can be a logo. Pick one of the site’s pictures for it in the Style tab, and another for a dark page; its words stay its name for people who can’t see it.
  - Templates: the check no longer takes some picture file names for a key.
- b76adf9: An app's update that only adds or changes who records a payment (`recordBy`) no longer switches the app's online payments off. Where it lets more people record payments by hand, the check before the update says so, and afterwards those who manage payments get a notice and the audit log an entry. The same goes for memberships where only what the app is told changed: they stay on. An update that changes where money goes, or what is sold, still switches them off until somebody has looked.
- 1a41893: - Sites: a price list, a row and a form’s choices are shown in the visitor’s language. A word named `rows.…` says one of the rows’ texts in the site’s other languages; a row nobody translated is shown as it was written. The Designer writes these words when you ask for a language.
- Updated dependencies [ab8d742]
- Updated dependencies [9b2fffd]
- Updated dependencies [748beaa]
- Updated dependencies [868d839]
- Updated dependencies [e4750bd]
- Updated dependencies [b76adf9]
- Updated dependencies [1a41893]
  - @adminium/i18n@0.4.24
  - @adminium/add-on-contracts@0.4.24
  - @adminium/site@0.4.24
  - @adminium/legal-kit@0.4.24
  - @adminium/widgets@0.4.24
  - @adminium/charts@0.4.24
  - @adminium/engine@0.4.24
  - @adminium/app-kit@0.4.24
  - @adminium/tokens@0.4.24
  - @adminium/ui@0.4.24

## 0.4.23

### Patch Changes

- 9d23292: An add-on that is switched off and can't delete the personal data an app's new version gives it is refused when it is switched on again, until it is updated: on 0.4.19 to 0.4.22 it came on, and kept the details of customers removed after that. The app's update still goes through beside it, and says that the add-on has to be updated before it is switched on again.
- Updated dependencies [9d23292]
- Updated dependencies [6e05a31]
- Updated dependencies [6e05a31]
  - @adminium/i18n@0.4.23
  - @adminium/charts@0.4.23
  - @adminium/widgets@0.4.23
  - @adminium/legal-kit@0.4.23
  - @adminium/engine@0.4.23
  - @adminium/add-on-contracts@0.4.23
  - @adminium/app-kit@0.4.23
  - @adminium/site@0.4.23
  - @adminium/tokens@0.4.23
  - @adminium/ui@0.4.23

## 0.4.22

### Patch Changes

- 5548c28: Checking an app before an install or an update is quicker on a large database: the database is asked for its tables once, not once for the app and again for every add-on it uses. While the check runs, the Apps page says so.
- f9b48ac: A save that MySQL refuses because the server keeps its binary log by statement (`binlog_format=STATEMENT`) now says so in your language: which setting it is, what to set it to and where. It used to end in "Something went wrong". Adminium also says it in the server's log when it starts.
- 631f7a3: - An app's page in Studio leads to the looks the app itself brings: "Change the look", under the skin of a customer surface.
- abb4469: Developers can try "connect your account" (a calendar, the books) on their own computer: with `NODE_ENV=development` or `test` and the public address `http://localhost:…`, the provider's sign-in comes back to a browser on that computer, and the page says so. Every other server still needs a public https address.
- ab2d04c: People who were removed before version 0.4.20: what Adminium had worked out from their details (a short name, an address joined into one line) is worked out again once after the update, wherever a removal left a sure sign on the row, and on the copies of it. The activity log and the removed rows lose the old text too. A row on hold is left as it is, and done by itself once the hold has ended. Rows that only might be a removed person's are not changed: Privacy, "A person's data", lists them, and you decide. Nothing that starts by itself writes to a read-only database any more.
- 2d87853: On a phone, a long table name in the install and update window no longer runs into the number of columns beside it.
- 6ef548c: After connecting an account for the books, the page leads back to the add-on. If the service refuses the stored client ID or secret, it says so and leads to the guide, instead of asking the owner to ask themselves. A business without a name is no longer called "localhost" there.
  
  An entry that a bookkeeping service refused goes as a new request once somebody has put something right and sent it again, so the service does not repeat its old answer. While no answer came, the request stays the same, so nothing is made twice. If the subscription allows no more invoices for now, the entry says that, and what to do.
- 771432e: What waited for an account, an answer or a setting of the add-on that writes the files goes on as soon as somebody has filled it in, and not an hour later. Nothing goes that a switch holds back. Whoever may see the books reads whether the adviser has looked at the accounts, who said so and when. An add-on that writes the files is told which line an amount belongs to, and can say something about a file as a whole.
  
  The menu no longer says that no pages are shared with a role above the pages of an add-on that it does have.
- When a page of an add-on gets a new address, a link to the old one leads on to it, with the rest of the address as it was. The first is the page of Invoices, which moves with its next version.
- Updated dependencies [91a7f25]
- Updated dependencies [5548c28]
- Updated dependencies [f9b48ac]
- Updated dependencies [631f7a3]
- Updated dependencies [82d2e2a]
- Updated dependencies [cd5ea96]
- Updated dependencies [abb4469]
- Updated dependencies [ab2d04c]
- Updated dependencies [6ef548c]
- Updated dependencies [da8c8ef]
- Updated dependencies [771432e]
  - @adminium/add-on-contracts@0.4.22
  - @adminium/i18n@0.4.22
  - @adminium/widgets@0.4.22
  - @adminium/ui@0.4.22
  - @adminium/legal-kit@0.4.22
  - @adminium/charts@0.4.22
  - @adminium/engine@0.4.22
  - @adminium/app-kit@0.4.22
  - @adminium/site@0.4.22
  - @adminium/tokens@0.4.22

## 0.4.21

### Patch Changes

- 8d2847f: - Demo mode: the Demo tab lets a visitor try each look and skin the server has for the app. Only their own browser wears it.
  - Demo mode: one demo can hold several sites. `/x/demo` lists them, and the Demo tab leads from one to the next.
  - Demo mode: sites and forms open, and what a visitor sends is in their own copy when they sign in as staff.
  - `adminium template pack --app` packs a template's site as an app, to upload to an Adminium that already runs.
- Updated dependencies [8d2847f]
  - @adminium/i18n@0.4.21
  - @adminium/charts@0.4.21
  - @adminium/widgets@0.4.21
  - @adminium/engine@0.4.21
  - @adminium/add-on-contracts@0.4.21
  - @adminium/app-kit@0.4.21
  - @adminium/legal-kit@0.4.21
  - @adminium/site@0.4.21
  - @adminium/tokens@0.4.21
  - @adminium/ui@0.4.21

## 0.4.20

### Patch Changes

- 1a94fee: When an app can't be updated yet, the update window says why instead of only greying out its button. An add-on that was downloaded and never connected to the app no longer stops an update. An add-on that has to be updated together with the app is named, and updating both at once now works when the new version also brings new tables.
- 52d0da5: - A site's booking part draws its form, and its requests land in the table it names, as any form of the site does.
  - "Show it at this computer's address" opens: the site answers on this computer before it has a public address, and the canvas links to it.
  - The visual editor shows the site's pictures, lists them under Assets, and "Add a picture" works.
  - "Continue" on a site made from a template file opens the visual editor, not a chat.
  - A skin added from a file has "Use on…" for each shop it can dress, in Studio's Add-ons.
  - The visit counting line at the foot of a site reads on dark colours.
- 5c6b36a: Studio on a phone: the page of your installed apps fits the screen, and its update window is no longer cut off. The document mappings page has margins and its own name in the bar above.
- 1c14869: Before you erase somebody with a running membership, the Privacy page now says truly what happens when: their own record is emptied at once, and only the address on the membership stays until it has ended. Tables and columns are called by the names you know, not by the ones in the database.
- Updated dependencies [1a94fee]
- Updated dependencies [1c14869]
  - @adminium/i18n@0.4.20
  - @adminium/legal-kit@0.4.20
  - @adminium/widgets@0.4.20
  - @adminium/charts@0.4.20
  - @adminium/engine@0.4.20
  - @adminium/add-on-contracts@0.4.20
  - @adminium/app-kit@0.4.20
  - @adminium/site@0.4.20
  - @adminium/tokens@0.4.20
  - @adminium/ui@0.4.20

## 0.4.19

### Patch Changes

- 423170d: The thank-you page after an online payment shows the amount in the currency it was paid in, also when the record itself is no longer shown. Where no currency is known, staff pages show the number alone.
- 63599a9: Before a person is erased, the page says what of theirs still runs, such as a class they are booked on, and what is left at the help desk: open requests, copies in a connected mailbox and internal notes. "What stays" also names the records an app keeps by law that only point at them.
- 643f04e: - An invoice or a receipt is in the currency its record is paid in, as the app says it, and no longer only in the one of a column called `currency`. A receipt takes the currency of the record it is for. Where nothing names one, a payment already made for the record does.
  - **Changed:** where no currency is known at all, a document shows its amounts as plain numbers with two decimals, and no longer in US dollars. If your documents showed `$` only because no currency was set, set the connection's currency once after the update: Data connections, then Regional settings. The record page, the preview of a mapping and the Documents page say so where it is missing. A paper already made stays as it is until somebody asks for it again; then it is made anew under the same number.
  - A document that cannot be made without a currency is not made, and gives that as the reason.
  - An add-on that cannot show an amount without a currency yet, such as Offers with its printed gift cards, goes on showing dollars until its next version. The Documents page says that no currency is set.
- 07a51da: The Privacy and Add-ons pages name an app by its name instead of its key. Rows saved while an add-on was switched off are worked out as soon as it is on again. A visitor who leaves in the middle of a request no longer writes an error to the log.
- 89b5439: Adding the sample data says what was added and what was not when only a part of it could be written, instead of saying nothing was added. Adding it again beside records you kept works. A setting typed while the sample is being added stays as typed.
- Updated dependencies [63599a9]
- Updated dependencies [643f04e]
- Updated dependencies [07a51da]
- Updated dependencies [89b5439]
  - @adminium/i18n@0.4.19
  - @adminium/charts@0.4.19
  - @adminium/widgets@0.4.19
  - @adminium/engine@0.4.19
  - @adminium/add-on-contracts@0.4.19
  - @adminium/app-kit@0.4.19
  - @adminium/legal-kit@0.4.19
  - @adminium/site@0.4.19
  - @adminium/tokens@0.4.19
  - @adminium/ui@0.4.19

## 0.4.18

### Patch Changes

- 7023975: Erasing somebody who has requests at a support desk works from the Privacy page. The page says what goes from the desk in words, in all eight languages, and shows a plain line for anything it does not know instead of failing.
- 7c6949b: A new server is lighter and speaks one language first. The setup wizard asks for the language; the dashboard and the email templates start in it, and **Languages** on the Email templates page adds any of the others. The Docker image carries a ready-made database, so a first start no longer runs every migration. Servers already set up keep every template they have.
  
  After too many tries, setup says to wait a minute instead of asking to check the connection.
- fa3cc1d: A refund that starts by itself is no longer lost when the server stops right after the cancellation. It is written down with the change that starts it, and after a stop the people who manage payments are asked to look at it. In earlier versions such a refund could be missing without a word: if your server ever crashed or was stopped while people were cancelling, compare the cancelled, paid records from around that time with your payment provider.
- Updated dependencies [7c6949b]
- Updated dependencies [fa3cc1d]
  - @adminium/i18n@0.4.18
  - @adminium/charts@0.4.18
  - @adminium/widgets@0.4.18
  - @adminium/engine@0.4.18
  - @adminium/add-on-contracts@0.4.18
  - @adminium/app-kit@0.4.18
  - @adminium/legal-kit@0.4.18
  - @adminium/site@0.4.18
  - @adminium/tokens@0.4.18
  - @adminium/ui@0.4.18

## 0.4.17

### Patch Changes

- 02adc4a: An add-on can keep a table for the roles that name it, as an app can: `"access": "named"` on the table. A role that may use every table then no longer reads it, in lists, search, exports, the activity log or the assistant. When an update adds this to a table you already use, the check first shows which of your roles lose it and what they lose. You say yes to that list and to no other: when a newer version has arrived meanwhile, or somebody was given one of the roles, it is shown anew. A version that opens such a table again is asked about in the same way.
- a397079: The round assistant button no longer covers the last entry of an app's menu at the bottom of a phone. It stands above a bar that is there, on an app's own address and in the dashboard, at every width, in right-to-left languages, and clear of a phone's home line.
- c4d2504: `publicAccess: true` in a project's `adminium.config.ts` is now the yes for what an app asks for when it is first given public access, and not for whatever a later version adds. Nothing that is open today closes. When a deployed app asks for more (a new entry, a column shown or filled in, a check dropped), it is put in with what was allowed going on as it was, and the start log lists what waits. An entry that another one replaces in the same deploy goes on under its old terms until then. One that is taken out closes at once, and so does one whose replacement cannot be told or whose sign-in the new version no longer has. The log and the app's page name each closed entry and say why. Allow it on the app's page under Public access, or put the short code the log prints for exactly that list into `apps.<key>.publicAccessCode` and start again. If your config says `publicAccess: true`, look at the start log after a deploy that changes `access.json`: a form's new field is refused to visitors until you allow it. The start log now also lists what the first install opened.
- 59693a9: An erasure that is cut short always finishes. What is left to do is written down, sealed, before the first row is emptied, so a second try finds everything by whichever address or number it was asked for by, and Adminium goes on by itself within a quarter of an hour. The answer says it is done only when nothing is left, and the Privacy page shows an erasure that is not finished.
- f69c3df: An erasure that is taken up again works through the list it wrote down when it began, row by row. Somebody who came to the same address in the meantime is not touched, and is named in the answer. What was kept, and why, now stands in the answer, in the download and in the activity log, by kind and number and never with the data itself. An erasure that could not be finished stays on the page until it is.
  
  A number of theirs on a row that names somebody else is now left as it is and counted; until now it was blanked there. The activity log also loses the name of a former holder beside their address. A rule's run shows its values by what it read when it ran, not by what the rule reads today.
- 305c220: An update that lets visitors do more through a public endpoint they already use now asks first, whatever the more is. Until now it asked for a column shown, a method added and a looser filter. Now everything in an entry that changed and is not known to be narrower counts, words a later version brings included: a column they could not write before, a value they may set, a check, a limit or a sign-in that is dropped, a file they may open. The running version goes on as it is until somebody who may manage API keys allows it. A value Adminium sets on a new row by itself counts like one a visitor could send. Entries are compared by what they say and not by their place in the file, so a new entry put in before others asks for itself alone. The card says what would be opened in one sentence for each table, such as “In “orders”, visitors could also fill in legal version and set status to paid”.
- 286ba04: A busy computer no longer makes a save fail that goes through an add-on. Adminium gives an add-on's code a limited time to answer; it now counts the time the code computes and not the time the computer makes it wait. Where the add-on says a row may be saved without its answer (a stock item that may go below zero), a row staff save is now also kept when the add-on fails to answer, not only when it is switched off. Adminium asks again for such rows by itself, in order and each once, also after a restart and with several servers. A guest's order that the add-on fails to answer is refused as before, and an order too large to be judged is refused with a sentence that says so; neither takes the add-on away from anybody else, nor does a payment or an automation that moves such an order on. What was taken can always be given back. Where the shop's settings say that staff may not hold more than there is, an order nobody could judge is refused for staff too. A stock count has the waiting rows worked out first, or says that they still wait; a row that gets no answer holds it up for 15 minutes at most. Studio → Add-ons shows which rows wait and why, tells Super Admins at once when an add-on is switched off for an app whose rows wait, and lets them have a row worked out or close it.
- 537056e: A live page of an add-on no longer misses a row written while the page was opening. It reads its table again as soon as the live line is up, not only when the line comes back after a drop.
- 7f2382a: The foot of an email no longer keeps the dots and commas of what is missing. A business that gave no street or no phone number had "Name ·  · Town ·" under every mail; now the part goes with the dot or comma that joined it, in every language, in the page and in the plain text.
- f69c3df: The Privacy page answers a search with one list of people. Type an e-mail address or a phone number; everybody it may mean is listed by name, with their app and what hangs on them, and you tick who is meant. A download or an erasure takes the ticked ones alone. Two rows count as one person only when they are linked, or proved with the same address, and carry the same name. An empty name, or the address written where a name goes, makes nobody of its own. Rows with no name on them are a line of their own, never ticked for you beside a person: it shows how many there are and how their phone numbers end, so you can tell whose they may be. A phone number is compared by its digits, so a number written without its country is found too: it is marked "maybe" and never taken unless you tick it. When nothing is found, the page says which forms of the number it looked for.
  
  For callers of the API: `find`, `what-stays`, `exports`, `erase/preview` and `erase` under `/api/v1/privacy` take `{ "phone" }` as well as `{ "address" }`, and `people` with the ids of the ones you mean. The separate routes under `/api/v1/privacy/phone` and `/api/v1/privacy/child` are gone. A caller that sends the address alone is served as before while one person with a name is there, and the answer's `namelessRows` says how many rows without a name went along; once several are, nothing is done, and the answer (409, `choose-people`) says where to choose and carries the way there in `page`.
- 6cd6ea5: An add-on that is switched off, or cannot be asked for a moment, no longer stops changes to rows it has nothing to do with. Before, an address could not be corrected on any order while the deliveries add-on was off, a parcel for the post included. Now such a change is refused only where the add-on has something of its own on that very row, and the refusal says which add-on it is and what to do. A product Inventory keeps no stock for can also be sold while Inventory is off.
- 90c2f93: A page of an add-on, or a screen of an app's staff side, can open again on a phone with no signal. Its manifest says `offline`: which tables it may keep rows of, for how many hours (36 at most) and how many rows (500 at most). The page shows since when its rows are, takes saves that go once there is a signal, and says in red when nothing is kept on this phone. The rows go when the person signs out, when somebody else signs in, when a role is taken away, and when their hours are over. Settings has a switch, "Pages that open without a signal", that empties every phone the next time it is online. Pages that do not say `offline` are served as before. When a kept page stood in for a slow line, “Load again” asks the server at once.
- 881d2d4: Switching off an add-on that gives discounts, gift cards or packs no longer stops an app from selling. An order that uses nothing of it is saved as if it were not connected. One that has a code or a discount already keeps it and can be paid. Nothing new of the add-on can be put on until it is on again, and a sentence says so.
- 6235301: Erasing a person now reaches what an add-on made of their rows. An app that hands its orders to an add-on says so with one line (`{ "posting": "van" }` among the copies of its people), and the add-on says which of its columns hold the customer (`holdsPeople`): a search finds those rows, a download holds them, and an erasure empties them and deletes the photos that go with them, also while the add-on is switched off. Where the row names somebody else as well, only what is this person's goes, and a copy is found when the order behind it is gone. A record class that deletes the app's rows lets go of what they left at the add-on by the same period; a row two orders are on goes with the last of them, and an erasure takes only the person's own name, address and number off it while the other order is there. While somebody is on hold, such a row goes only when it is certainly somebody else's, and Record keeping says how many stay in doubt. An add-on's action may also be handed a date with its time (`timestamp?`), and rows can be kept because working-time law needs them. "Delete my details" on the app's own pages reaches them too, where the app lets it empty the person's copies.
- 3ca9eca: An add-on can put a shared tablet at the door (`pinDoors`): people without an account touch their name, type a PIN they chose themselves and clock in. A lead connects the tablet with six digits and gives out start codes. A wrong PIN is noted for the lead instead of being lost, a tablet somebody guesses on tells nobody whether a PIN was right, and taps made without a signal, or while the add-on is being updated or doesn't answer in time, arrive later with their own time. When a tablet is ended, what it still held waits for the lead, who can close all of it at once; taps that fit somebody's planned time are marked and stay to be looked at. The tablet's page opens again without a signal, with the names it read last. The table the taps go into may be one that only a role naming it reads (`access: 'named'`).
- 989c9bd: The Privacy page says more plainly what an erasure does. The promise that an address stays on the do-not-email list is made only for somebody whose address goes there. A person's list and app stand beside their name, and cards or passes somebody holds are no longer called copies.
- f29d858: "Remove sample data" takes what Adminium did to a sample by itself with it: a help desk's target told at risk, its closed and handed-back requests and the mails it sent; a quiz handed in when its time ran out; a time that follows another; a place let go; a link a retention run emptied; a column an update filled. Only what a person did keeps a record, and the dialog then lists which records stayed and why. Lines an earlier version wrote on a sample request go with it too.
- e6ab66a: A person can have one address for letters and another to sign in with: `people[].signIn` names the second column. A family can share the letters address while each of them signs in with their own. Only the address somebody signs in with opens anything: what is kept under it is theirs. The address for letters finds the row it stands on and nothing else. When an address stands for several people the Privacy page names each of them with their app, and only the ones you tick are taken. Apps that do not say `signIn` work as before.
- 286a9d0: The search for a person's data, and their download, hold what happened to what they hold on an add-on's tables: the visits on a pass, the money in and out of a card, the points earned and spent. It says nothing of anybody else, and leaves out codes and who on the staff did it.
- 16e00b4: Emails and pages name the same hour. A new database takes the server's own time zone, which in a container is UTC. While nobody has set it and it is not the time your browser shows, Getting started asks which time your customers read, with your browser's time zone as the suggestion. An add-on's own pages are told the time zone of their database, and whether it is only the server's guess (`useAccess().timeZone` and `timeZoneGuessed`).
- 36ec868: When an add-on worked nothing out for a row, a page of the add-on can now ask for it to be worked out again (`useWorkOutAgain`). The add-on names who may ask, by the right to correct its rows (`again` on the action of its ledger); without that nobody may. A row that already has its result is left alone, so asking twice never counts twice.
- 4afeda0: An add-on's action can say which input proves who a person is (`proof`), such as an address or the last digits of a mobile. Adminium then counts wrong ones: after 10 for a person in a day, or 20 by one user in an hour, it refuses further tries with `too-many-tries` and says how long to wait. A right proof costs nothing, also when the save is refused for something else. Whoever reads all the personal details on that person's row has nothing to guess: their tries are not counted, and they can let the others try again, by the row or by the address. A role that sees only the name, or only some of the rows, is counted like anybody else.
- Updated dependencies [02adc4a]
- Updated dependencies [c4d2504]
- Updated dependencies [59693a9]
- Updated dependencies [f69c3df]
- Updated dependencies [305c220]
- Updated dependencies [286ba04]
- Updated dependencies [7e850dd]
- Updated dependencies [824be7c]
- Updated dependencies [f69c3df]
- Updated dependencies [6cd6ea5]
- Updated dependencies [90c2f93]
- Updated dependencies [881d2d4]
- Updated dependencies [6235301]
- Updated dependencies [3ca9eca]
- Updated dependencies [989c9bd]
- Updated dependencies [f29d858]
- Updated dependencies [733e114]
- Updated dependencies [e6ab66a]
- Updated dependencies [0185d22]
- Updated dependencies [286a9d0]
- Updated dependencies [16e00b4]
- Updated dependencies [1b4ce13]
- Updated dependencies [36ec868]
- Updated dependencies [4afeda0]
  - @adminium/i18n@0.4.17
  - @adminium/engine@0.4.17
  - @adminium/add-on-contracts@0.4.17
  - @adminium/app-kit@0.4.17
  - @adminium/ui@0.4.17
  - @adminium/legal-kit@0.4.17
  - @adminium/widgets@0.4.17
  - @adminium/charts@0.4.17
  - @adminium/site@0.4.17
  - @adminium/tokens@0.4.17

## 0.4.16

### Patch Changes

- 7908ebf: A cancelled record can give back a part of its money. An app names the sum with `refundOn.amount`, a column that Adminium works out by a formula; without it, everything goes back as before. The newest online payment gives first, never more than it still holds, and nothing in the column gives nothing back. What was not paid online is marked "Refund owed" with its sum, for a person to give back by hand. Activity and the notice name what is still left to give. A table names a sum or a buyer's withdrawal (`withdraw`), not both.
- ee53f2b: "End every membership" loses nobody. When it was stopped halfway, or one member's rows could not be saved, the memberships it had cancelled were not on its list, so an undo missed them, and a renewal written ahead could stay due. The list is now kept as it goes, one member keeps no other waiting, and the next run finishes what was left. Only one run is at work at a time, and an undo stops it and takes back the whole list. A member who cancels by themselves meanwhile stays cancelled, and the card and a notice say how many still end, and why. A member whose own cancel meets somebody else's save too often now reads "try again". When its tries are used up, the payment managers are told how many memberships are left, and the card offers "Try again", which goes on with the same list; an undo does the same.
- a3a0f62: Record keeping lists the files nothing uses any more, and a Super Admin can delete them. The new tab "Files left behind" says how many there are, how large and how old, with their names, their pictures and the record they belonged to. A file is listed once it is 30 days old, no row, setting, page, waiting message, hold or kept copy names it, and the record it was attached to is gone. Adminium looks once a week, or when asked, and never deletes one by itself; before a deletion each file is checked again. While a database or a table can't be read, nothing is listed, and the page names what is in the way. A listed file that belonged to a record of a read-logged table is written to the read log before it is shown. Erasing a person also leaves a file that somebody else's row names.
- 2947b11: The public pages start a little faster: a landing page, a status page and a chat no longer load what only a form needs, and a form's page loads it beside its first words. When an update moved that part away while the page was open, the page loads itself anew.
- 6ee9b46: Update on the Add-ons page downloads the new package itself. When only the catalog had it, the button answered that no newer version was staged. If the package cannot be downloaded, the page says why and what to do, and nothing is updated.
- Updated dependencies [7d296a6]
- Updated dependencies [7908ebf]
- Updated dependencies [ee53f2b]
- Updated dependencies [a3a0f62]
- Updated dependencies [6ee9b46]
  - @adminium/legal-kit@0.4.16
  - @adminium/i18n@0.4.16
  - @adminium/widgets@0.4.16
  - @adminium/charts@0.4.16
  - @adminium/engine@0.4.16
  - @adminium/add-on-contracts@0.4.16
  - @adminium/site@0.4.16
  - @adminium/tokens@0.4.16
  - @adminium/ui@0.4.16

## 0.4.15

### Patch Changes

- 584a225: "Delete my details" now waits while you keep a person's records on hold, as erasing them from Studio already did. Nothing is changed, and the person reads that it can't be done right now and that their request has reached the team (`409` `PUBLIC_FORGET_LATER`), never why. The request stands under **Record keeping → Holds**, with the day they asked. Whoever may open that page gets a notification, and another once the hold is lifted and the deletion is due.
- f896129: Right after somebody answers on a status page, the page shows where the row stands now. It said "Thank you" while the step below still waited for the answer, because the app's rules that move the row on had not run yet. The page now waits a moment for them, and for the rows an answer issues that its sums are added up from, and reads again by itself where they take longer. It waits for what this answer set off alone, never for another customer's. Whoever answers late, from a page that was open since before, is told what was answered already and sees the same page.
- a8c8c93: "Remove sample data" leaves more of your own work alone after you tried an app's payments out. Since 0.4.11 what you type on an app's staff screens meanwhile is yours, but a record that named the person you had tried it as went with that person: your own entry in the team, a note about them. Now it stays, and the person with it. So does what somebody with a real account wrote on the customer screens in those hours, unless it is part of what was tried out. Both are named before you remove, and this holds for sample data already in your app. The preview also says by name what goes because it was made trying payments out.
- Updated dependencies [3094b5d]
- Updated dependencies [584a225]
- Updated dependencies [d5f413e]
- Updated dependencies [a8c8c93]
  - @adminium/i18n@0.4.15
  - @adminium/legal-kit@0.4.15
  - @adminium/widgets@0.4.15
  - @adminium/charts@0.4.15
  - @adminium/engine@0.4.15
  - @adminium/add-on-contracts@0.4.15
  - @adminium/site@0.4.15
  - @adminium/tokens@0.4.15
  - @adminium/ui@0.4.15

## 0.4.14

### Patch Changes

- 214dc78: An add-on can say whose its rows are: a delivery run is its driver's, a shift its employee's. The add-on's own roles, and an app's roles on its tables, can then be held to the person's own rows or their team's, on every way to a row. While an add-on does not say it, such a role holds none of the table. An update that would show a role more rows asks first. Three answers no longer tell a reader held to some rows about the rest: a stock figure summed over all rows, how many rows hold something under a stock rule, and the stored discount codes that read like a new one.
- 2a15d60: Payments: when a booking or an order is cancelled and its automatic refund is refused by the payment service, staff no longer read "Refunded automatically". That is said once the service has taken the refund. A refund it refuses, at once or days later, or that cannot be asked for, is listed as "Refund owed" with the service's reason, and the payment managers are told once. For a test payment, also one of a membership, they read that it was a test and that no money is owed. For an app that keeps its refunds as rows, a refund asked for a member's or a buyer's withdrawal is no longer asked a second time when its row is brought up to date.
- 5995d84: The books' desk, for add-ons that reach a bookkeeping service: one company, confirmed by its name; accounts and tax codes for each line; switches that stay off until the owner turns them on; and what waits, was sent or needs a person. Two new permissions, "See what goes to the books" and "Match, send and leave out what goes to the books", and a built-in Bookkeeper role that holds both. The account that reaches the books may pass to another person: the managers are told. An entry that holds a row of the sample data, or one a rehearsal made, is stopped and names the row.
- 2d9b6ee: A closed year of somebody's time off is deleted when its time is over, also when a notice or an e-mail was written about one of its requests. Until now that kept the year for good. The notice and the e-mail stay for their own time and no longer name the request. A year that can't be deleted no longer keeps the person's later years, and Record keeping lists it among what failed.
- f07b7d9: The English words of an app or an add-on can be changed in Translations, with the shipped text beside your own, as in every other language. A business that serves in English could not reword a sentence before.
- 2d9b6ee: The files of a row go with it when its time is over: a document or a recording an app keeps for a time was removed from the list, but its file stayed in the file store. It now goes to the bin, as the files of any deleted row do, and is gone for good when the bin is emptied. That holds when the server stops in the middle too: the next night finishes it. Files that earlier versions left behind are counted on Record keeping, and nothing deletes them by itself.
- 6886ef4: A membership can be left with a month's notice once its first term is over. An app maps `"noticeMonths"` on its plans: a cancel then ends the membership that many months after it arrived, or with what is paid when that is sooner. Nothing more is charged, access ends on that day, and what was paid for the days after it goes back by itself; where the payment service refuses, the payment is marked "Refund owed" and the payment managers are told. The member's page, the cancel page's receipt and a recorded letter name the day and the sum. `"endsAt"` on the member row holds the day a cancelled membership ends. A plan without the column ends as before. What staff refunded earlier for another reason does not count against that sum, up to what the payment still holds; if they refund between the cancel and the day, the member and the payment managers are told the new sum. A charge in dispute waits until the bank has decided.
- 60fd337: Payments: a refund that is owed is given once. When two people refund the same payment, at the same moment or one of them from a page opened earlier, one refund goes out and the other person is told that it was given already. The refund dialog starts with the sum that is owed and shows the last refund of the payment, so a second one for another reason stays possible. The payment service's reason for a refund it refused is now kept with what is owed on a purchase too, and staff are told once, not also of a failed refund.
- 3261d01: A refund that is owed while the bank holds a dispute on its payment waits for the bank, and nobody is asked to pay it another way meanwhile. That holds for a withdrawal, a notice, a membership staff end, a cancelled order or booking and a pause fee.
  
  - The payment managers are told once, as it becomes owed: the sum, the day it is due by law where there is one, that the payment is disputed, and the two ways out. They are told again shortly before that day while the dispute is open. The member's mail says that the refund waits for the bank's decision.
  - A dispute that is won sends the refund by itself. One that is lost settles it with what the bank gave back.
  - Payments › Activity shows "Refund owed" beside "Disputed". The two are checked apart: a check on the dispute leaves the refund owed.
  - Where a refund was marked as paid another way and the bank gives the money back as well, the payment managers are told that both were paid.
  
  What staff give back as they end a membership is written down before it ends, and the hourly run finishes an end or a refund that was cut short. The answers and the mails name the sum that was sent or is on its way.
- f204fa9: An add-on's console pages can draw a map with a route and pins to move (`MapView`), take a signature (`SignaturePad`) and photos (`PhotoInput`), and send an offline queue's saves (`useQueueSession`). Signing out asks first while such a page still holds saves that were never sent. An add-on whose pages show maps says `"maps": true`, and its install asks whether maps are shown, as an app's does.
- 4f3118f: **Points to check.** An app or an add-on can name what it decided for everybody and a lawyer or a tax adviser should look at in your country: how a sentence is worded, how long a period is, which tax it leaves out. Admin lists these points per app, those of your own country first, says whom to ask and links the text or the setting. Mark a point as checked with a name and a day; when an update changes it, it is open again and says who checked it before. A better wording can be suggested to the app’s publisher from your own browser; your server sends nothing. An app writes them as `points` in its manifest and needs Adminium 0.4.14.
- 2f65237: A refund the payment service refuses when a membership is ended is owed, and is said to be. "Cancel now", a serious reason accepted and a letter that arrived late used to answer that the money was on its way, and the member's mail said the same. The answer, the mail and Payments › Activity now say that it is owed, and the people who manage payments are told, also when the service refuses it days later. A member who withdrew is told so in their mail too.
  
  "Refund owed" carries the sum and the payment service's own reason, such as the day to try again from. When a service refuses another action on a member, payment managers read its reason in the panel, and the server's log has it without names, addresses, account numbers or keys. The front desk and members are told only that it could not be done.
- 68613ae: The TEST band in Payments says what "Remove sample data" does with the orders of a rehearsal: it takes them away, but keeps those typed on a staff screen and not paid for, unless you choose otherwise there.
- e83f7d9: "Remove sample data" pressed while Adminium is still writing rows of the sample (a round of memberships, a timetable being made) takes all of it. Rows made or moved during the removal used to pass for records of your own, and kept every person and place they named. The removal now waits for the writing to end; when that takes longer than half a minute, the dialog says so and the rest goes by itself.
- 3d6e094: What an app says it keeps for a time is deleted when the time is over, also when something still points at it. Until now the nightly deletion stopped at the first row that an e-mail or another record named, and that row and everything after it in the same record class stayed, every night. Now an e-mail or a record that only names the row lets go of it, in a table you made yourself too, rows that belong together go in the right order, and one row that has to stay no longer keeps the others. A kept record is kept whole: a payment the law keeps, a record that is kept longer, an answer that is not due yet, and whatever belongs to somebody on hold never lose their link. The row they point at stays, and Record keeping shows how many and because of which records. When the other record has a time of its own, the row goes after it; when it has none, the row would stay for ever, and whoever may change the period is told once.
  
  Nothing goes by surprise. What falls due day by day goes the same night. Rows that should have gone before are said a week ahead: the first night after this update, after a period is made shorter, or when old rows are read in. Whoever may change the period reads how many rows of what go on which day, and can keep them longer or place a hold until then. Only the rows that were said go on that day, it never moves, and there is at most one notice a week for each record class. What staff wrote about members who left is said first as well when more than a tenth of it, and more than five rows, would go in one night: a script that ended everybody's membership by mistake looks like that a month later. A record class one night is too short for is gone over in parts, and each night goes on where the last one stopped. A period the law asks for can't be made shorter. A hold counts from the moment it is placed, also during the night. The audit log says how many rows went and how many links were emptied, by table. A total that counted such rows is added up again, except in a record that is kept longer than they are.
  
  An e-mail in an app's own outbox never keeps a row, however long the outbox is kept: it keeps its words and lets go of the link.
  
  The server goes on answering while many rows go: they go a few at a time, for an hour a night at most. The first night makes a missing index on each link to such rows, on the tables Adminium made for an app. On SQLite that takes about a tenth of a second for each hundred thousand rows.
- ae8fc77: Staff can change the plan of a member whom a payment service bills: the change is booked at the service for the next renewal, as the member's own change is. Before, it was always refused as if the service were away. Where the member must approve the change at the service (PayPal), nothing is booked and staff are told to ask them. A change taken back leaves the member at the price they pay, not at the plan's price of today, and previewing an upgrade no longer makes a price at the service.
  
  A member moved to a plan's new price is charged it from the day they were told, at a bank-debit service too. A payment add-on may say how many days before a renewal it makes its charge (`priceChangeLeadDays`, 3 to 28, else 3), and the new price reaches it that early, but never so early that a renewal before that day takes it. The member's price on record stays the old one until a period at the new one is paid. If a charge was already made at the old price, the day moves on to the next renewal, and the membership is no longer marked for a person to look at.
- 3cc3339: A status page can ask for an answer. Whoever holds the link says yes or no to each line of an estimate, a cost plan or a proof, sees what it adds up to, and presses a button with the words a contract needs in their language. Adminium takes the answer only while everything the reader saw still stands, and keeps a record nobody else can write: what was agreed to, which version, when and how. A newer version, a second person or a day that has passed is said plainly. The page can also take a call request or a question, and link to the payment of what is due. Staff with the right note an answer given at the counter, on the phone or in a message.
- 6ab16f0: An app or an add-on can give each repair, order or delivery a status page that its customer opens with a private link and no account. The page shows how far it is, the few values the package lists and the lines under it, in the reader's language and in the words the owner changed. One link can cover several things, such as the bikes of one visit, each with its own steps and price. Mails and texts carry the link, and staff can copy it, renew it or end it on the record. The link is handed out, by mail, text or copy, only while strangers can reach the server, and it goes only to the person the page names. A link ends by itself some days after the row is done, and with the person when they are erased or delete their own details, and personal data is shown only where the package says so and the owner is told at install.
- Updated dependencies [43b869f]
- Updated dependencies [214dc78]
- Updated dependencies [2a15d60]
- Updated dependencies [5995d84]
- Updated dependencies [2d9b6ee]
- Updated dependencies [6886ef4]
- Updated dependencies [60fd337]
- Updated dependencies [ba2ca2e]
- Updated dependencies [3261d01]
- Updated dependencies [f204fa9]
- Updated dependencies [2f65237]
- Updated dependencies [68613ae]
- Updated dependencies [e83f7d9]
- Updated dependencies [3d6e094]
- Updated dependencies [ae8fc77]
- Updated dependencies [3cc3339]
- Updated dependencies [6ab16f0]
- Updated dependencies [a66cf6a]
- Updated dependencies [59c8013]
  - @adminium/add-on-contracts@0.4.14
  - @adminium/i18n@0.4.14
  - @adminium/legal-kit@0.4.14
  - @adminium/widgets@0.4.14
  - @adminium/charts@0.4.14
  - @adminium/engine@0.4.14
  - @adminium/site@0.4.14
  - @adminium/tokens@0.4.14
  - @adminium/ui@0.4.14

## 0.4.13

### Patch Changes

- 0cee976: Editing a record saves only the lists its form shows, and in them only what was changed. It used to send back every row that points at the record: a product with orders could not be saved ("These rows are saved one at a time."), and a changed price did not reach the product's variants.
- Updated dependencies [0cee976]
  - @adminium/widgets@0.4.13
  - @adminium/engine@0.4.13
  - @adminium/add-on-contracts@0.4.13
  - @adminium/charts@0.4.13
  - @adminium/i18n@0.4.13
  - @adminium/legal-kit@0.4.13
  - @adminium/site@0.4.13
  - @adminium/tokens@0.4.13
  - @adminium/ui@0.4.13

## 0.4.12

### Patch Changes

- a2da0a5: A server can be run as a public demo (`ADMINIUM_DEMO_MODE=on`): whoever signs in gets a copy of the prepared database of their own, which is deleted within a day. The setup is locked and records can be changed; no email, text or webhook leaves the server, and what it would have sent is shown in an Outbox. Needs PostgreSQL.
- Updated dependencies [a2da0a5]
  - @adminium/i18n@0.4.12
  - @adminium/charts@0.4.12
  - @adminium/widgets@0.4.12
  - @adminium/engine@0.4.12
  - @adminium/add-on-contracts@0.4.12
  - @adminium/legal-kit@0.4.12
  - @adminium/site@0.4.12
  - @adminium/tokens@0.4.12
  - @adminium/ui@0.4.12

## 0.4.11

### Patch Changes

- def9c72: Switching on the public API no longer says that customers can use an app when this server was started without what it needs. The app's page, the API keys page and Server settings name the exact lines to set (the allowed origins, and a reverse proxy or a server only this computer uses), before the switch is pressed and until the server has them. No default changed.
- 3e2e69a: The security page no longer asks for a Figma connection where the Designer is off or the person may not use it. A signed-in customer of an app that asks no health questions right now gets an empty answer instead of an error. When the SQLite file of a project or of `ADMINIUM_SOURCE_URL` is missing, the start names the file.
- 0e77324: Setting up a second factor shows a QR code to scan, beside the setup key and the link. It is drawn by this server: nothing is sent anywhere, and it is not kept or logged.
- 5261b55: A column that holds a member of staff is filled by picking the person by name, and lists show the name instead of an id. When somebody cannot be listed on records because they have not set up the second factor their role asks for, a person who manages people is told so; anybody else is told what is needed in general.
- 3753841: After paying, the buyer is taken back to the app they came from: the page a payment service returns to never named the way back, for any app that takes payments. The address is the app's own customer address, or, for a test payment, the host the signed-in person is on. The same page now says a receipt is on its way when one is, the app's own included, and says nothing until that is known. Sample memberships are made on the day their row says the person joined, so a member of many months no longer reads as free to withdraw; sample data added before this update keeps its dates until it is removed and added again.
- Updated dependencies [def9c72]
- Updated dependencies [0e77324]
- Updated dependencies [5261b55]
  - @adminium/i18n@0.4.11
  - @adminium/widgets@0.4.11
  - @adminium/legal-kit@0.4.11
  - @adminium/charts@0.4.11
  - @adminium/engine@0.4.11
  - @adminium/add-on-contracts@0.4.11
  - @adminium/site@0.4.11
  - @adminium/tokens@0.4.11
  - @adminium/ui@0.4.11

## 0.4.10

### Patch Changes

- Updated dependencies [0fcf556]
  - @adminium/i18n@0.4.10
  - @adminium/charts@0.4.10
  - @adminium/widgets@0.4.10
  - @adminium/engine@0.4.10
  - @adminium/add-on-contracts@0.4.10
  - @adminium/legal-kit@0.4.10
  - @adminium/site@0.4.10
  - @adminium/tokens@0.4.10
  - @adminium/ui@0.4.10

## 0.4.9

### Patch Changes

- ce5ad92: A payment service that sends several events in one webhook (a day of direct debits) has them all read at once, not at the next hourly check: its add-on exports `webhookBatches`. An add-on may also ask that a bad signature is answered with 498 (`webhookBadSignatureStatus`), which stops the service sending it again; every other service gets 400 as before. A webhook may be up to one megabyte. GoCardless is named as itself on the pay page, in Studio and on receipts.
- bf77b11: You choose which ways staff may record money by hand, in Payments › Ways to pay: bank transfer, till receipt, card terminal, cash, cheque or another way. An installed app can say which ways your business has, for example a studio that records no cash here. The desk payment of a membership, a payment recorded on a record or an invoice, and a refund given outside then take only those. A till receipt needs its number, and one receipt is one payment. If no app says anything, everything works as before.
- e0f7ed1: The Privacy page finds a child who has no e-mail address. Search for the parent or guardian: their children are listed below, and you can download or erase each child's data by itself. Erasing a child ends the links to them, and a membership paid for them ends with the period already paid.
- Updated dependencies [ce5ad92]
- Updated dependencies [2755ba7]
- Updated dependencies [bf77b11]
- Updated dependencies [eb1cb89]
- Updated dependencies [ec72d86]
- Updated dependencies [31bf439]
- Updated dependencies [d544a98]
- Updated dependencies [e0f7ed1]
- Updated dependencies [442eb59]
  - @adminium/add-on-contracts@0.4.9
  - @adminium/i18n@0.4.9
  - @adminium/legal-kit@0.4.9
  - @adminium/widgets@0.4.9
  - @adminium/charts@0.4.9
  - @adminium/engine@0.4.9
  - @adminium/site@0.4.9
  - @adminium/tokens@0.4.9
  - @adminium/ui@0.4.9

## 0.4.8

### Patch Changes

- Updated dependencies [939ed25]
- Updated dependencies [a17a1b6]
  - @adminium/i18n@0.4.8
  - @adminium/charts@0.4.8
  - @adminium/widgets@0.4.8
  - @adminium/engine@0.4.8
  - @adminium/add-on-contracts@0.4.8
  - @adminium/legal-kit@0.4.8
  - @adminium/site@0.4.8
  - @adminium/tokens@0.4.8
  - @adminium/ui@0.4.8

## 0.4.7

### Patch Changes

- Updated dependencies [0a81909]
- Updated dependencies [6bb14f4]
- Updated dependencies [a1e0be0]
  - @adminium/i18n@0.4.7
  - @adminium/charts@0.4.7
  - @adminium/widgets@0.4.7
  - @adminium/engine@0.4.7
  - @adminium/add-on-contracts@0.4.7
  - @adminium/legal-kit@0.4.7
  - @adminium/site@0.4.7
  - @adminium/tokens@0.4.7
  - @adminium/ui@0.4.7

## 0.4.6

### Patch Changes

- @adminium/add-on-contracts@0.4.6
  - @adminium/charts@0.4.6
  - @adminium/engine@0.4.6
  - @adminium/i18n@0.4.6
  - @adminium/legal-kit@0.4.6
  - @adminium/site@0.4.6
  - @adminium/tokens@0.4.6
  - @adminium/ui@0.4.6
  - @adminium/widgets@0.4.6

## 0.4.5

### Patch Changes

- 8e42ddb: The admin console is called Admin, not Studio, in every word a person reads: the user menu, "Go to Admin", paths such as "Admin → Settings → AI", the server's and the CLI's messages, the docs and the skills. Each language uses its own word: Verwaltung, Administration, Administrace, 管理后台, 管理後台, لوحة الإدارة. Addresses (`/studio/…`) and code names do not change.
- c2cb773: Own-key AI for add-on pages: `POST /api/v1/ai/make/text` answers a prompt through the install's own AI connection, on the person's daily AI allowance (with a JSON schema, the reply comes back as its object, checked and asked again once), and `POST /api/v1/ai/make/pictures` makes up to four pictures with the picture service chosen for the Designer, on its daily counts, kept as the person's own unattached files marked as made with AI. Both need "Make content with AI" (`ai.make`), as a signed-in person, and are audited without the words. The data kit gains `ai` (`text()`, `pictures()`), absent on older hosts.
  
  Adminium Studio: a print PDF or a video a run makes is kept as the person's own file, as its pictures are (where `files.allowedTypes` takes the kind; one that is not kept is said in the run's `notes`, beside Studio's own), and a new row names it by file id. A long job answers 202 with `poll_after` and `queued`. A preset may take up to 8 photos (its `max_pictures`), and read the one row of a settings table (an add-on's own when it names one; never a secret or personal column). The runs this server starts are kept in a new table (migration 0234) for a week, so a long job is polled by its own person after a restart too, and its results are kept once.
- f22aabe: Adminium Studio for add-on pages: with `ADMINIUM_STUDIO_URL` set (and `ADMINIUM_STUDIO_KEY`, or the AI gateway's token while the gateway has Studio's origin), `GET /api/v1/ai/studio/presets`, `GET …/credits`, `POST …/runs` and `GET …/runs/:id` forward a person's runs to Studio, behind the new right "Make content with AI" (`ai.make`, Admin and Super Admin; backfilled on existing installs). Only the record columns a preset reads leave the server, as the person reads them, and pictures only cleaned; the pictures Studio makes are kept as the person's own unattached files, marked as made with AI. The data kit gains `studio` (`available`, `presets()`, `credits()`, `run()`, `poll()`), absent on older hosts. Unset, Studio is off: the routes answer 404 `STUDIO_OFF`.
  
  Studio is told this server's apps and add-ons apart (`apps`, `addons`), as its presets read them, so presets that keep their results in an add-on (Media) are offered. A run's numbers pass through, and its new rows (`rows`) too, for the page to save as the person: each row's table as this database names it (an add-on's prefixed table, `media_media` for Media's `media`) and each picture of the run it takes by the file id the picture was kept as. The server writes none of them.
  
  `GET /api/v1/ai/studio/presets` (and the data kit's `studio.presets()`) also answers `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), for an add-on page's record picker and saves. A run's `record.table` may be the preset's short name: it is found as this database names it.
- d1be4ca: A signed-in website chat is forgotten on the server as soon as it is checked and another person, or nobody, is signed in now, and when the website's sign-out tells the chat window (`adminium.chat.forget()`): its last check is cleared, no ticket made from it is vouched for, and the window holding it starts afresh until the same account checks in again.
- 6def1ba: A website chat's window says plainly when nobody is available: in hours, with "Show as open only while someone is available" on and nobody there, the line under the business's name reads "Nobody is available right now. Someone will answer as soon as they're in." in the visitor's language, and the chat can still be started. It goes back to the hours as soon as someone comes in.
- fd887d4: The website loader takes a provider from a site whose visitors sign in: `adminium.chat.identity(provider)`, where the provider fetches a short-lived signed token from the site itself, and `adminium.chat.forget()` on sign-out. The loader asks it only when the chat frame asks, one call at a time and six a minute, posts the token to the chat frame alone, and asks nothing while a form or an app of the same server is drawn on the page. The chat window says "Signed in as" the address the site proved, never asks for one, and drops a kept chat when another person, or nobody, is signed in now. Privacy and public pages shows each website's key by its fingerprint, with Add a key, Replace and Remove key, in all eight languages.
- f29033d: A help desk has a trusted door for another service: `POST /api/v1/desk/:connectionId/:table/requests`, sent with a staff API key whose role holds the desk's new `intake` right (`desk:@:intake` on an app's role, from Adminium 0.4.5). For a person the service has signed in (`proof: "signed-in"`), the request is worked at once: their customer is found or made and confirmed, the clocks run, the team's next person is picked, the desk's "received" mail goes in the desk's own words alone, and the account facts sent with it (an account id, a plan, a number of deployments) are kept as a note of the person's own, which an erase of them takes away. For a guest (`proof: "none"`), it is the web form's guest exactly: the request waits for the confirm link mailed to them, and `resend` with the same event mails it again. The caller's event id makes a repeat write nothing; a repeat with other words is refused. The answer holds only whether it was written, whether it waits for its confirm, and its code. Only a key whose role holds the `intake` right and nothing else passes, never a person or a Super Admin key, and the desk's own web form being off does not close it. A mailbox may be sent at most 3 signed-in requests a day, and a key at most 300 a day and 120 an hour, each event counted once however often it is sent. A retry of a request since merged away or gone is answered without its code. `GET` on the same address tells the service which kinds the desk takes now. The install check says which roles' keys may open requests this way.
- 15597f1: A host's own add-ons: `ADMINIUM_OPERATOR_ADD_ONS` names a folder of `<key>-<version>.tgz` beside their `.integrity`, laid out like the bundled set. Every boot seeds them with the operator's trust, installs each one that is not installed (once per server, by nobody) and updates each to the newest version in the folder, never down. A tarball whose sidecar does not match is refused and logged, and the boot goes on; one that keeps tables of its own is seeded, not installed. An admin can switch such an add-on's page off but can't uninstall it (`409 ADD_ON_FROM_HOST`): the Add-ons page says "Provided by your host" in place of the button, and `GET /api/v1/add-ons` marks it `providedByHost`. The image's bundled set is still seeded from its own folder. Unset, nothing changes.
  
  An operator add-on that keeps no tables but installs on a database (it declares `roles`, as the Studio add-on does) is installed on the server's one database at boot; with none, or more than one to choose from, it is seeded and logged, and the next boot tries again.
- 586e44b: A free trial's strip now says it has no backups, in place of the test-environment warning: "Trials have no backups. Export anything you want to keep.", drawn as calmly as the days strip below it.
- Updated dependencies [8e42ddb]
- Updated dependencies [c2cb773]
- Updated dependencies [f22aabe]
- Updated dependencies [6def1ba]
- Updated dependencies [fd887d4]
- Updated dependencies [15597f1]
- Updated dependencies [586e44b]
  - @adminium/i18n@0.4.5
  - @adminium/engine@0.4.5
  - @adminium/legal-kit@0.4.5
  - @adminium/add-on-contracts@0.4.5
  - @adminium/charts@0.4.5
  - @adminium/widgets@0.4.5
  - @adminium/site@0.4.5
  - @adminium/tokens@0.4.5
  - @adminium/ui@0.4.5

## 0.4.4

### Patch Changes

- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- Updated dependencies [d4fc0db]
- Updated dependencies [b072fd6]
  - @adminium/legal-kit@0.4.4
  - @adminium/widgets@0.4.4
  - @adminium/add-on-contracts@0.4.4
  - @adminium/charts@0.4.4
  - @adminium/engine@0.4.4
  - @adminium/i18n@0.4.4
  - @adminium/site@0.4.4
  - @adminium/tokens@0.4.4
  - @adminium/ui@0.4.4

## 0.4.3

### Patch Changes

- c03ef71: Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.
- Updated dependencies [c03ef71]
  - @adminium/legal-kit@0.4.3
  - @adminium/widgets@0.4.3
  - @adminium/add-on-contracts@0.4.3
  - @adminium/charts@0.4.3
  - @adminium/engine@0.4.3
  - @adminium/i18n@0.4.3
  - @adminium/site@0.4.3
  - @adminium/tokens@0.4.3
  - @adminium/ui@0.4.3

## 0.4.2

### Patch Changes

- @adminium/legal-kit@0.4.2
  - @adminium/widgets@0.4.2
  - @adminium/add-on-contracts@0.4.2
  - @adminium/charts@0.4.2
  - @adminium/engine@0.4.2
  - @adminium/i18n@0.4.2
  - @adminium/site@0.4.2
  - @adminium/tokens@0.4.2
  - @adminium/ui@0.4.2

## 0.4.1

### Patch Changes

- @adminium/legal-kit@0.4.1
  - @adminium/widgets@0.4.1
  - @adminium/add-on-contracts@0.4.1
  - @adminium/charts@0.4.1
  - @adminium/engine@0.4.1
  - @adminium/i18n@0.4.1
  - @adminium/site@0.4.1
  - @adminium/tokens@0.4.1
  - @adminium/ui@0.4.1

## 0.4.0

### Patch Changes

- b9ebc83: An app framed in the dashboard is opened with the query its address carries: Forms' "new quiz" sends the teacher back to the lesson's screen with `?form=<key>`, and the app now sees it. Only a query is passed on, after the app's own staff path on this origin.
- b58c638: Connecting an add-on from an app's page now asks "Allow public access?" for the add-on's public entries the connect left off the app's key, as switching it back on in Studio does. An add-on another app brought, connected after this app's update, no longer leaves the app's public pages without what they read, such as published reviews.
- 8f0569f: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- ef66a9e: Received mail now has a place on the server, ready for the mail sources that come next. Each mail is kept exactly as it arrived; one over 256 KiB is kept sealed in your file storage instead of the database and removed with its record. Mail that could not be read is listed, with the sender masked, under Settings for whoever manages settings, who can read it again or set it aside. A failed mail that names no sender keeps its body a week. Erasing a person now finds the mail they sent by their address, and the Privacy page's Keeping list shows received mail once a mailbox is connected or mail is stored.
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- 64b6463: Studio lists the webhook events memberships need for each payment service, and warns of a Stripe card page that lets members change more than the business allows; the member panel's plan-change note says a change starts at the next renewal.
- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- a35de74: Email settings now warn you if your mail signs in to Microsoft 365 with a password. Microsoft plans to turn that off by default at the end of December 2026. The warning says what you can do today: have your Microsoft 365 admin keep SMTP AUTH on for now, or switch to another mail relay.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- da205b8: Setting up a second factor asks for the password: `POST /api/v1/auth/2fa/enroll` takes `{ password }` and answers `401` without the right one. A role that needs a second factor grants nothing until one is set up, so the set-up must not be open to a session alone. The dashboard's Security page asks for the password before it starts.
- Updated dependencies [fa24237]
- Updated dependencies [551fc9a]
- Updated dependencies [acc9667]
- Updated dependencies [99f54cd]
- Updated dependencies [09d540e]
- Updated dependencies [73462c3]
- Updated dependencies [d1995f3]
- Updated dependencies [cdca476]
- Updated dependencies [b206952]
- Updated dependencies [b03d23f]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [fdf9420]
- Updated dependencies [1e54dc0]
- Updated dependencies [a479ca0]
- Updated dependencies [33209f6]
- Updated dependencies [6c060a1]
- Updated dependencies [a96b0ce]
- Updated dependencies [acc9667]
- Updated dependencies [ba389df]
  - @adminium/add-on-contracts@0.4.0
  - @adminium/i18n@0.4.0
  - @adminium/widgets@0.4.0
  - @adminium/legal-kit@0.4.0
  - @adminium/charts@0.4.0
  - @adminium/engine@0.4.0
  - @adminium/site@0.4.0
  - @adminium/tokens@0.4.0
  - @adminium/ui@0.4.0

## 0.4.0-rc.20

### Patch Changes

- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- Updated dependencies [b206952]
  - @adminium/i18n@0.4.0-rc.20
  - @adminium/legal-kit@0.4.0-rc.20
  - @adminium/widgets@0.4.0-rc.20
  - @adminium/charts@0.4.0-rc.20
  - @adminium/engine@0.4.0-rc.20
  - @adminium/add-on-contracts@0.4.0-rc.20
  - @adminium/site@0.4.0-rc.20
  - @adminium/tokens@0.4.0-rc.20
  - @adminium/ui@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- da205b8: Setting up a second factor asks for the password: `POST /api/v1/auth/2fa/enroll` takes `{ password }` and answers `401` without the right one. A role that needs a second factor grants nothing until one is set up, so the set-up must not be open to a session alone. The dashboard's Security page asks for the password before it starts.
- @adminium/legal-kit@0.4.0-rc.19
  - @adminium/widgets@0.4.0-rc.19
  - @adminium/add-on-contracts@0.4.0-rc.19
  - @adminium/charts@0.4.0-rc.19
  - @adminium/engine@0.4.0-rc.19
  - @adminium/i18n@0.4.0-rc.19
  - @adminium/site@0.4.0-rc.19
  - @adminium/tokens@0.4.0-rc.19
  - @adminium/ui@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- b9ebc83: An app framed in the dashboard is opened with the query its address carries: Forms' "new quiz" sends the teacher back to the lesson's screen with `?form=<key>`, and the app now sees it. Only a query is passed on, after the app's own staff path on this origin.
- Updated dependencies [b03d23f]
  - @adminium/legal-kit@0.4.0-rc.18
  - @adminium/add-on-contracts@0.4.0-rc.18
  - @adminium/charts@0.4.0-rc.18
  - @adminium/engine@0.4.0-rc.18
  - @adminium/i18n@0.4.0-rc.18
  - @adminium/site@0.4.0-rc.18
  - @adminium/tokens@0.4.0-rc.18
  - @adminium/ui@0.4.0-rc.18
  - @adminium/widgets@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- Updated dependencies [acc9667]
- Updated dependencies [acc9667]
  - @adminium/add-on-contracts@0.4.0-rc.17
  - @adminium/legal-kit@0.4.0-rc.17
  - @adminium/widgets@0.4.0-rc.17
  - @adminium/charts@0.4.0-rc.17
  - @adminium/engine@0.4.0-rc.17
  - @adminium/i18n@0.4.0-rc.17
  - @adminium/site@0.4.0-rc.17
  - @adminium/tokens@0.4.0-rc.17
  - @adminium/ui@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- Updated dependencies [a479ca0]
- Updated dependencies [33209f6]
  - @adminium/legal-kit@0.4.0-rc.16
  - @adminium/add-on-contracts@0.4.0-rc.16
  - @adminium/widgets@0.4.0-rc.16
  - @adminium/charts@0.4.0-rc.16
  - @adminium/engine@0.4.0-rc.16
  - @adminium/i18n@0.4.0-rc.16
  - @adminium/site@0.4.0-rc.16
  - @adminium/tokens@0.4.0-rc.16
  - @adminium/ui@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- @adminium/legal-kit@0.4.0-rc.15
  - @adminium/widgets@0.4.0-rc.15
  - @adminium/add-on-contracts@0.4.0-rc.15
  - @adminium/charts@0.4.0-rc.15
  - @adminium/engine@0.4.0-rc.15
  - @adminium/i18n@0.4.0-rc.15
  - @adminium/site@0.4.0-rc.15
  - @adminium/tokens@0.4.0-rc.15
  - @adminium/ui@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- 64b6463: Studio lists the webhook events memberships need for each payment service, and warns of a Stripe card page that lets members change more than the business allows; the member panel's plan-change note says a change starts at the next renewal.
- Updated dependencies [fdf9420]
  - @adminium/add-on-contracts@0.4.0-rc.14
  - @adminium/legal-kit@0.4.0-rc.14
  - @adminium/widgets@0.4.0-rc.14
  - @adminium/charts@0.4.0-rc.14
  - @adminium/engine@0.4.0-rc.14
  - @adminium/i18n@0.4.0-rc.14
  - @adminium/site@0.4.0-rc.14
  - @adminium/tokens@0.4.0-rc.14
  - @adminium/ui@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- Updated dependencies [1e54dc0]
  - @adminium/add-on-contracts@0.4.0-rc.13
  - @adminium/i18n@0.4.0-rc.13
  - @adminium/legal-kit@0.4.0-rc.13
  - @adminium/widgets@0.4.0-rc.13
  - @adminium/charts@0.4.0-rc.13
  - @adminium/engine@0.4.0-rc.13
  - @adminium/site@0.4.0-rc.13
  - @adminium/tokens@0.4.0-rc.13
  - @adminium/ui@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.12
  - @adminium/charts@0.4.0-rc.12
  - @adminium/engine@0.4.0-rc.12
  - @adminium/i18n@0.4.0-rc.12
  - @adminium/legal-kit@0.4.0-rc.12
  - @adminium/site@0.4.0-rc.12
  - @adminium/tokens@0.4.0-rc.12
  - @adminium/ui@0.4.0-rc.12
  - @adminium/widgets@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.11
  - @adminium/charts@0.4.0-rc.11
  - @adminium/engine@0.4.0-rc.11
  - @adminium/i18n@0.4.0-rc.11
  - @adminium/legal-kit@0.4.0-rc.11
  - @adminium/site@0.4.0-rc.11
  - @adminium/tokens@0.4.0-rc.11
  - @adminium/ui@0.4.0-rc.11
  - @adminium/widgets@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- @adminium/legal-kit@0.4.0-rc.10
  - @adminium/widgets@0.4.0-rc.10
  - @adminium/add-on-contracts@0.4.0-rc.10
  - @adminium/charts@0.4.0-rc.10
  - @adminium/engine@0.4.0-rc.10
  - @adminium/i18n@0.4.0-rc.10
  - @adminium/site@0.4.0-rc.10
  - @adminium/tokens@0.4.0-rc.10
  - @adminium/ui@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.9
  - @adminium/charts@0.4.0-rc.9
  - @adminium/engine@0.4.0-rc.9
  - @adminium/i18n@0.4.0-rc.9
  - @adminium/legal-kit@0.4.0-rc.9
  - @adminium/site@0.4.0-rc.9
  - @adminium/tokens@0.4.0-rc.9
  - @adminium/ui@0.4.0-rc.9
  - @adminium/widgets@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.8
  - @adminium/charts@0.4.0-rc.8
  - @adminium/engine@0.4.0-rc.8
  - @adminium/i18n@0.4.0-rc.8
  - @adminium/legal-kit@0.4.0-rc.8
  - @adminium/site@0.4.0-rc.8
  - @adminium/tokens@0.4.0-rc.8
  - @adminium/ui@0.4.0-rc.8
  - @adminium/widgets@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- b58c638: Connecting an add-on from an app's page now asks "Allow public access?" for the add-on's public entries the connect left off the app's key, as switching it back on in Studio does. An add-on another app brought, connected after this app's update, no longer leaves the app's public pages without what they read, such as published reviews.
- @adminium/add-on-contracts@0.4.0-rc.7
  - @adminium/charts@0.4.0-rc.7
  - @adminium/engine@0.4.0-rc.7
  - @adminium/i18n@0.4.0-rc.7
  - @adminium/legal-kit@0.4.0-rc.7
  - @adminium/site@0.4.0-rc.7
  - @adminium/tokens@0.4.0-rc.7
  - @adminium/ui@0.4.0-rc.7
  - @adminium/widgets@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.6
  - @adminium/charts@0.4.0-rc.6
  - @adminium/engine@0.4.0-rc.6
  - @adminium/i18n@0.4.0-rc.6
  - @adminium/legal-kit@0.4.0-rc.6
  - @adminium/site@0.4.0-rc.6
  - @adminium/tokens@0.4.0-rc.6
  - @adminium/ui@0.4.0-rc.6
  - @adminium/widgets@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- Updated dependencies [a96b0ce]
  - @adminium/widgets@0.4.0-rc.5
  - @adminium/legal-kit@0.4.0-rc.5
  - @adminium/engine@0.4.0-rc.5
  - @adminium/add-on-contracts@0.4.0-rc.5
  - @adminium/charts@0.4.0-rc.5
  - @adminium/i18n@0.4.0-rc.5
  - @adminium/site@0.4.0-rc.5
  - @adminium/tokens@0.4.0-rc.5
  - @adminium/ui@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- Updated dependencies [551fc9a]
- Updated dependencies [99f54cd]
- Updated dependencies [09d540e]
- Updated dependencies [73462c3]
- Updated dependencies [cdca476]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [ba389df]
  - @adminium/i18n@0.4.0-rc.4
  - @adminium/legal-kit@0.4.0-rc.4
  - @adminium/widgets@0.4.0-rc.4
  - @adminium/charts@0.4.0-rc.4
  - @adminium/engine@0.4.0-rc.4
  - @adminium/add-on-contracts@0.4.0-rc.4
  - @adminium/site@0.4.0-rc.4
  - @adminium/tokens@0.4.0-rc.4
  - @adminium/ui@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- 31875d6: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
- Updated dependencies [d1995f3]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [6c060a1]
  - @adminium/widgets@0.4.0-rc.3
  - @adminium/i18n@0.4.0-rc.3
  - @adminium/legal-kit@0.4.0-rc.3
  - @adminium/engine@0.4.0-rc.3
  - @adminium/charts@0.4.0-rc.3
  - @adminium/add-on-contracts@0.4.0-rc.3
  - @adminium/site@0.4.0-rc.3
  - @adminium/tokens@0.4.0-rc.3
  - @adminium/ui@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- ef66a9e: Received mail now has a place on the server, ready for the mail sources that come next. Each mail is kept exactly as it arrived; one over 256 KiB is kept sealed in your file storage instead of the database and removed with its record. Mail that could not be read is listed, with the sender masked, under Settings for whoever manages settings, who can read it again or set it aside. A failed mail that names no sender keeps its body a week. Erasing a person now finds the mail they sent by their address, and the Privacy page's Keeping list shows received mail once a mailbox is connected or mail is stored.
- a35de74: Email settings now warn you if your mail signs in to Microsoft 365 with a password. Microsoft plans to turn that off by default at the end of December 2026. The warning says what you can do today: have your Microsoft 365 admin keep SMTP AUTH on for now, or switch to another mail relay.
- @adminium/add-on-contracts@0.4.0-rc.2
  - @adminium/charts@0.4.0-rc.2
  - @adminium/engine@0.4.0-rc.2
  - @adminium/i18n@0.4.0-rc.2
  - @adminium/legal-kit@0.4.0-rc.2
  - @adminium/site@0.4.0-rc.2
  - @adminium/tokens@0.4.0-rc.2
  - @adminium/ui@0.4.0-rc.2
  - @adminium/widgets@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.1
  - @adminium/charts@0.4.0-rc.1
  - @adminium/engine@0.4.0-rc.1
  - @adminium/i18n@0.4.0-rc.1
  - @adminium/legal-kit@0.4.0-rc.1
  - @adminium/site@0.4.0-rc.1
  - @adminium/tokens@0.4.0-rc.1
  - @adminium/ui@0.4.0-rc.1
  - @adminium/widgets@0.4.0-rc.1

## 0.4.0-rc.0

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.0
  - @adminium/charts@0.4.0-rc.0
  - @adminium/engine@0.4.0-rc.0
  - @adminium/i18n@0.4.0-rc.0
  - @adminium/legal-kit@0.4.0-rc.0
  - @adminium/site@0.4.0-rc.0
  - @adminium/tokens@0.4.0-rc.0
  - @adminium/ui@0.4.0-rc.0
  - @adminium/widgets@0.4.0-rc.0

## 0.3.99

### Patch Changes

- @adminium/add-on-contracts@0.3.99
  - @adminium/charts@0.3.99
  - @adminium/engine@0.3.99
  - @adminium/i18n@0.3.99
  - @adminium/legal-kit@0.3.99
  - @adminium/site@0.3.99
  - @adminium/tokens@0.3.99
  - @adminium/ui@0.3.99
  - @adminium/widgets@0.3.99

## 0.3.98

### Patch Changes

- @adminium/add-on-contracts@0.3.98
  - @adminium/charts@0.3.98
  - @adminium/engine@0.3.98
  - @adminium/i18n@0.3.98
  - @adminium/legal-kit@0.3.98
  - @adminium/site@0.3.98
  - @adminium/tokens@0.3.98
  - @adminium/ui@0.3.98
  - @adminium/widgets@0.3.98

## 0.3.97

### Patch Changes

- @adminium/add-on-contracts@0.3.97
  - @adminium/charts@0.3.97
  - @adminium/engine@0.3.97
  - @adminium/i18n@0.3.97
  - @adminium/legal-kit@0.3.97
  - @adminium/site@0.3.97
  - @adminium/tokens@0.3.97
  - @adminium/ui@0.3.97
  - @adminium/widgets@0.3.97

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
  - @adminium/add-on-contracts@0.3.96
  - @adminium/i18n@0.3.96
  - @adminium/legal-kit@0.3.96
  - @adminium/widgets@0.3.96
  - @adminium/charts@0.3.96
  - @adminium/engine@0.3.96
  - @adminium/tokens@0.3.96
  - @adminium/ui@0.3.96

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
  - @adminium/add-on-contracts@0.3.95
  - @adminium/i18n@0.3.95
  - @adminium/legal-kit@0.3.95
  - @adminium/widgets@0.3.95
  - @adminium/charts@0.3.95
  - @adminium/engine@0.3.95
  - @adminium/tokens@0.3.95
  - @adminium/ui@0.3.95

## 0.3.94

### Patch Changes

- @adminium/add-on-contracts@0.3.94
  - @adminium/charts@0.3.94
  - @adminium/engine@0.3.94
  - @adminium/i18n@0.3.94
  - @adminium/legal-kit@0.3.94
  - @adminium/tokens@0.3.94
  - @adminium/ui@0.3.94
  - @adminium/widgets@0.3.94

## 0.3.93

### Patch Changes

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
- 2d5a0dc: **Four smaller fixes from a day of testing on real Claude models.**
  
  - **The Designer stops reading the same guide pages again and again.** It kept only the last four pages a model had read and cut the older ones down to a line saying they could be read again. Claude Fable 5.2 reads about five pages at a time, so it kept re-reading them: one app took 470 page reads of 38 different pages and ran out of steps twice. Now every page that was read stays in full while the pages fit in 60,000 characters, and when a page is read twice, only the older copy is cut.
  - **Milo needs fewer rounds.** When a model only asked for data and left out the sentence Milo shows, Milo used to send the whole request back for a repair. That cost one extra round per question on some models. Now a reply that only asks for data needs no sentence.
  - **A model set in the server's environment can be tested from Settings → AI.** On a server that gets its model from `ADMINIUM_AI_*` variables (the Docker and hosted setup), the page now names that model and offers "Test connection" and "Test Milo with this model". Before, both were off, and the model list answered "No LLM provider is configured" even though Milo was working.
  - **The offline model list names Claude Fable 5.2** in place of 5.1.
- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
- d7232fe: **The desktop app says when an update is downloading.** Clicking "Download and Install" used to close the dialog and go quiet until the download finished. Now a toast shows at the click, "Downloading the update in the background", with the percent as it comes down. It then turns into "Update ready to install" with a "Restart now" button, or into "The update could not be downloaded" with a short reason. It is one toast that changes as the download goes on, whether the download was started from the menu or from the About page. The main process sends a new `downloading` update event at the click, and a failed download's reason is cut to its first line.
- Updated dependencies [2d5a0dc]
- Updated dependencies [7b82525]
- Updated dependencies [4520bd8]
  - @adminium/i18n@0.3.93
  - @adminium/charts@0.3.93
  - @adminium/widgets@0.3.93
  - @adminium/engine@0.3.93
  - @adminium/add-on-contracts@0.3.93
  - @adminium/legal-kit@0.3.93
  - @adminium/tokens@0.3.93
  - @adminium/ui@0.3.93

## 0.3.93-rc.1

### Patch Changes

- 2d5a0dc: **Four smaller fixes from a day of testing on real Claude models.**
  
  - **The Designer stops reading the same guide pages again and again.** It kept only the last four pages a model had read and cut the older ones down to a line saying they could be read again. Claude Fable 5.2 reads about five pages at a time, so it kept re-reading them: one app took 470 page reads of 38 different pages and ran out of steps twice. Now every page that was read stays in full while the pages fit in 60,000 characters, and when a page is read twice, only the older copy is cut.
  - **Milo needs fewer rounds.** When a model only asked for data and left out the sentence Milo shows, Milo used to send the whole request back for a repair. That cost one extra round per question on some models. Now a reply that only asks for data needs no sentence.
  - **A model set in the server's environment can be tested from Settings → AI.** On a server that gets its model from `ADMINIUM_AI_*` variables (the Docker and hosted setup), the page now names that model and offers "Test connection" and "Test Milo with this model". Before, both were off, and the model list answered "No LLM provider is configured" even though Milo was working.
  - **The offline model list names Claude Fable 5.2** in place of 5.1.
- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
- Updated dependencies [2d5a0dc]
- Updated dependencies [7b82525]
  - @adminium/i18n@0.3.93-rc.1
  - @adminium/charts@0.3.93-rc.1
  - @adminium/widgets@0.3.93-rc.1
  - @adminium/engine@0.3.93-rc.1
  - @adminium/add-on-contracts@0.3.93-rc.1
  - @adminium/legal-kit@0.3.93-rc.1
  - @adminium/tokens@0.3.93-rc.1
  - @adminium/ui@0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- d7232fe: **The desktop app says when an update is downloading.** Clicking "Download and Install" used to close the dialog and go quiet until the download finished. Now a toast shows at the click, "Downloading the update in the background", with the percent as it comes down. It then turns into "Update ready to install" with a "Restart now" button, or into "The update could not be downloaded" with a short reason. It is one toast that changes as the download goes on, whether the download was started from the menu or from the About page. The main process sends a new `downloading` update event at the click, and a failed download's reason is cut to its first line.
- Updated dependencies [4520bd8]
  - @adminium/i18n@0.3.93-rc.0
  - @adminium/charts@0.3.93-rc.0
  - @adminium/widgets@0.3.93-rc.0
  - @adminium/engine@0.3.93-rc.0
  - @adminium/add-on-contracts@0.3.93-rc.0
  - @adminium/legal-kit@0.3.93-rc.0
  - @adminium/tokens@0.3.93-rc.0
  - @adminium/ui@0.3.93-rc.0

## 0.3.92

### Patch Changes

- Updated dependencies [cc14ddf]
  - @adminium/legal-kit@0.3.92
  - @adminium/add-on-contracts@0.3.92
  - @adminium/charts@0.3.92
  - @adminium/engine@0.3.92
  - @adminium/i18n@0.3.92
  - @adminium/tokens@0.3.92
  - @adminium/ui@0.3.92
  - @adminium/widgets@0.3.92

## 0.3.91

### Patch Changes

- Updated dependencies [a0508b7]
  - @adminium/legal-kit@0.3.91
  - @adminium/widgets@0.3.91
  - @adminium/add-on-contracts@0.3.91
  - @adminium/charts@0.3.91
  - @adminium/engine@0.3.91
  - @adminium/i18n@0.3.91
  - @adminium/tokens@0.3.91
  - @adminium/ui@0.3.91

## 0.3.90

### Patch Changes

- d5d8675: **A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the server's logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.
- Updated dependencies [d5d8675]
  - @adminium/i18n@0.3.90
  - @adminium/charts@0.3.90
  - @adminium/widgets@0.3.90
  - @adminium/engine@0.3.90
  - @adminium/add-on-contracts@0.3.90
  - @adminium/legal-kit@0.3.90
  - @adminium/tokens@0.3.90
  - @adminium/ui@0.3.90

## 0.3.89

### Patch Changes

- Updated dependencies [78fbf64]
  - @adminium/legal-kit@0.3.89
  - @adminium/add-on-contracts@0.3.89
  - @adminium/charts@0.3.89
  - @adminium/engine@0.3.89
  - @adminium/i18n@0.3.89
  - @adminium/tokens@0.3.89
  - @adminium/ui@0.3.89
  - @adminium/widgets@0.3.89

## 0.3.88

### Patch Changes

- Updated dependencies [990c5e5]
  - @adminium/legal-kit@0.3.88
  - @adminium/add-on-contracts@0.3.88
  - @adminium/charts@0.3.88
  - @adminium/engine@0.3.88
  - @adminium/i18n@0.3.88
  - @adminium/tokens@0.3.88
  - @adminium/ui@0.3.88
  - @adminium/widgets@0.3.88

## 0.3.87

### Patch Changes

- 65f3972: **An app update can make a column optional again.** When a new version of an app lets a column of its own table be empty that the version before required (often asked for only on a condition, `requiredWhen`), the update now makes the column nullable in your database before it writes the new rules, and the update's review lists it as "may be left empty again". It changes no value and loses nothing; an update never makes a column required. Before, such an update stopped with "is never empty already" (the Online Shop's optional order email, updating from 0.2.27 or earlier), and running it again failed the same way: run it again now and it finishes.
- Updated dependencies [65f3972]
- Updated dependencies [3d3a602]
- Updated dependencies [50e9293]
  - @adminium/i18n@0.3.87
  - @adminium/legal-kit@0.3.87
  - @adminium/widgets@0.3.87
  - @adminium/charts@0.3.87
  - @adminium/engine@0.3.87
  - @adminium/add-on-contracts@0.3.87
  - @adminium/tokens@0.3.87
  - @adminium/ui@0.3.87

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
- 772990b: **Studio › Legal texts.** A new Studio page (from Server settings, beside Privacy) shows every app install's legal notice, privacy notice, terms and withdrawal information in one table, with this server's own set on top. Each cell says whose text an install shows and in which of its versions ("Own, version 3", "Server's, version 3": one number per install). Open a cell to write the draft with a toolbar of the marks the apps read (headings, lists, links), see it as a customer's page (English, or an Arabic page right to left), save it, and "Publish as version N". The page says when someone else published meanwhile and when nothing changed. Old versions are read-only and can start a new draft. For the legal notice and the privacy notice, "Use this server's texts" switches an install to the server's text, with a warning when the install names its own business. Each install has its business identity page: name, person responsible, address, e-mail, phone, register, VAT number and, for a regulated profession, the chamber, title and where its rules can be read, with how it reads on the legal notice as you type.
  
  Server settings shows one warning listing each install's missing legal texts, and each app's row in Studio › Apps says what that install still needs; neither pauses anything. Installing an app that gives a role its legal texts now says so in the install review, in the words the update dialog uses. Studio › Privacy labels its business name as this server's and points to Legal texts for the privacy notice each app's customers read.
- Updated dependencies [a5d0aec]
- Updated dependencies [772990b]
  - @adminium/legal-kit@0.3.86
  - @adminium/i18n@0.3.86
  - @adminium/widgets@0.3.86
  - @adminium/charts@0.3.86
  - @adminium/engine@0.3.86
  - @adminium/add-on-contracts@0.3.86
  - @adminium/tokens@0.3.86
  - @adminium/ui@0.3.86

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
- 772990b: **Studio › Legal texts.** A new Studio page (from Server settings, beside Privacy) shows every app install's legal notice, privacy notice, terms and withdrawal information in one table, with this server's own set on top. Each cell says whose text an install shows and in which of its versions ("Own, version 3", "Server's, version 3": one number per install). Open a cell to write the draft with a toolbar of the marks the apps read (headings, lists, links), see it as a customer's page (English, or an Arabic page right to left), save it, and "Publish as version N". The page says when someone else published meanwhile and when nothing changed. Old versions are read-only and can start a new draft. For the legal notice and the privacy notice, "Use this server's texts" switches an install to the server's text, with a warning when the install names its own business. Each install has its business identity page: name, person responsible, address, e-mail, phone, register, VAT number and, for a regulated profession, the chamber, title and where its rules can be read, with how it reads on the legal notice as you type.
  
  Server settings shows one warning listing each install's missing legal texts, and each app's row in Studio › Apps says what that install still needs; neither pauses anything. Installing an app that gives a role its legal texts now says so in the install review, in the words the update dialog uses. Studio › Privacy labels its business name as this server's and points to Legal texts for the privacy notice each app's customers read.
- Updated dependencies [a5d0aec]
- Updated dependencies [772990b]
  - @adminium/legal-kit@0.3.86-rc.0
  - @adminium/i18n@0.3.86-rc.0
  - @adminium/widgets@0.3.86-rc.0
  - @adminium/charts@0.3.86-rc.0
  - @adminium/engine@0.3.86-rc.0
  - @adminium/add-on-contracts@0.3.86-rc.0
  - @adminium/tokens@0.3.86-rc.0
  - @adminium/ui@0.3.86-rc.0

## 0.3.85

### Patch Changes

- @adminium/add-on-contracts@0.3.85
  - @adminium/charts@0.3.85
  - @adminium/engine@0.3.85
  - @adminium/i18n@0.3.85
  - @adminium/tokens@0.3.85
  - @adminium/ui@0.3.85
  - @adminium/widgets@0.3.85

## 0.3.84

### Patch Changes

- a11a6ab: **After paying, the buyer goes back to the app.** On the way back from Stripe or PayPal, a pay page whose payment is paid and whose app named a return address now says "Taking you back to {app}…" and returns there after three seconds; the "Back to {app}" link stays as the fallback. It never moves a page that is not paid, a page opened beside a website frame, an offline page, or a pay link reopened after it was paid. In 8 languages.
- ec63c14: **One app installed for several businesses: each owner reaches their own customers alone.** The same app may be installed once per database, and a server can run one shop per database, each its own business (`shop` and `shop~b`). An app role's `privacy:@:people` reached every install of the app's key, so the owner of one shop could find, download and erase another shop's customers. It now reaches the install whose role gives it: a privacy scope is a set of installs (the role's install), the people tables, copies, outboxes and reviews read are that install's, and a role of an app whose install is gone reaches nothing. A role made on the Team page that carries `privacy.people`, and `privacy.manage`, still reach the whole workspace.
  
  Customers' texts followed the app key as well: a role with `texts:@:read` read every install's conversations. A text, its conversation, its delivery, a record's text consent and the "replies read" switch now name their app by the install's grant key, as shipping's grants do: the bare key for the install that owns the bare addresses, `<key>~<slug>` for a later one. An app role is given `texts:<grant key>:read|reply`. Meta wave `0160_texts_per_install` moves a later install's role grants, deliveries (by the database their report goes back to), conversations (by their record's database, else by the deliveries they carry) and replies switch to its own key; anything it cannot tell apart stays with the bare install. On a server with one install of each app nothing changes. The three columns that hold the key grow from 64 to 120 characters on PostgreSQL and MySQL. A role made on the Team page that was given `texts:<key>:read` by hand now reads the bare install's conversations; a later install's are `texts:<key>~<slug>:read`. Studio's "Replies by app" lists each install, a later one as "Shop · b". The texts console's deliveries list for a desk with `privacy.people` follows the same installs.
  
  The app's refund right (`payments:<key>:refund`) and connected-account rights (`accounts:<key>:…`) keep their key: every refund and every connected-account route asks first for the record's table grant on its own database, which an install's role holds on its own database alone. A test now holds that on SQLite, PostgreSQL and MySQL with two installs of one app.
- @adminium/add-on-contracts@0.3.84
  - @adminium/charts@0.3.84
  - @adminium/engine@0.3.84
  - @adminium/i18n@0.3.84
  - @adminium/tokens@0.3.84
  - @adminium/ui@0.3.84
  - @adminium/widgets@0.3.84

## 0.3.83

### Patch Changes

- 9fd829a: **A confirmation mail goes only while the page its button opens can open.** The pages a confirmation mail links to (a public tick held for its click, `/m/s/`; a marketing text yes, `/m/t/`; a form's sign-up, `/m/c/`) open only while the server is reachable from outside: network features on, not the desktop app, and a public address that is `https` and not `localhost`, a loopback, private or `.local` address. The mails were sent on a looser rule (any public address and a mail server), so a server with an `http://` or loopback public address, or network features off, mailed a link that said "This page isn't available", and the yes waited for a click nobody could give. Every confirmation mail now asks the mail door's own rule first. A held tick that cannot be mailed is dropped as before for a server with no mail server: nothing is logged, its column stays off, nothing is mailed later, and the person can tick again once the page opens (the job's outcome is `not-reachable`, with a warning in the server log). A staff request to confirm marketing texts answers `not-reachable` (`POST /sms/marketing/consent/confirm-request`), and the console says why. A form's sign-up was never affected: the form itself is served on the same facts, so it is shut whenever the confirm page would be. The app install check's `NO_EMAIL_CONFIRM` now reads the same rule and says why in a new `reason` (`no-mail-server`, `not-set`, `not-https`, `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`), and Studio words each one.

- 59601f8: **Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
- fda3413: **Uploads the server's operator checks before they are served.** With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default, so an ordinary server is unchanged), a package uploaded by hand is held until the operator passes its bytes on the operator endpoint (`GET /api/v1/operator/packages`, `POST …/packages/<id>/verdict` naming the package's `sha512`). A held version cannot be installed or updated to, so the version that is live stays live; an installed package with no verdict (restored from an archive, put back after a redeploy, installed before the switch) is not drawn for visitors, and its dashboard code reaches only the installation's admins. Each held package is told to the operator in a signed `package.uploaded` event, and a held skin can be looked at through a one-use preview ticket on `ADMINIUM_PREVIEW_ORIGIN` only. Under trial mode and the hosted profile, uploads without server code are allowed while the switch is on; a package with a part that would run on the server is refused with `SERVER_CODE_NOT_ALLOWED`, and uploads are capped per day (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default, `UPLOAD_LIMIT_REACHED`). An installed add-on whose bytes are the release the catalogue publishes is never held (a catalogue add-on installed before downloads recorded their hash), and a kept copy of passed bytes is passed with them, so a redeploy that puts a package back from its copy serves it at once. Studio says on an installed add-on that it is held, and tells the admin of an upload the operator refused, with the operator's words. The public content the operator reads lists the skin packages attached to customer sides with their files. Verdicts are never archived.
- 1994601: **An own copy of an installed app.** On a self-hosted server or the desktop app, a Super Admin can make an app from the catalogue their own, in two kinds. **The whole app, detached in place**: the same install, key, tables and data, recorded with who made the copy, when and from which version (on the install, in its Activity and in the audit log). From then on no update is offered for it, from the catalogue or a file on the server, a download of it is refused (`FORKED`), the publisher's own file is refused (`PUBLISHER_CHANGED`) while the owner's own file (publisher `local`) installs over it, the app can't be installed on a second database, and an archive and its restore keep it detached. "Make it editable here" works on a detached copy whose file carries `source/`, as on any install, and the folder made from a detached copy names the publisher `local`. **The customer screens only**: the owner's own build, uploaded as an `npm pack` tarball of `customer/` and checked like a package (only files a browser loads, nothing hidden, no `node_modules`, 20 MB packed), is served for that install in place of the app's customer bundle, under the same address, domains and headers; the rest of the app keeps its updates. Both are refused under trial mode and the hosted profile (`OFF_BY_OPERATOR`, `ownBuilds`), for anyone but a Super Admin, and while the app is on more than one database; the owner types the app's name to accept. Studio warns first (a skin is offered before either), shows "Your own copy of {app} {version} · takes no updates", and lists what the publisher released since, with each release's line and its security fixes marked, read from a new optional `changes` list on the catalogue's app items. New routes: `GET`/`POST /api/v1/apps/{key}/fork` and `POST /api/v1/apps/{key}/fork/customer-build`. Meta migration `0159_app_forks` adds `adminium_manifests.fork`.
- 3a89173: **A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the business is in the EU or the EEA: by the shop country set on the pay page, else by the database's time zone, else always. A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and a person's ticks (waiting or confirmed, with the address and browser of the tick and of the click) are listed in their data download, counted in the erasure preview and deleted by the erasure. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0155).
- 6f611ad: **An app's update takes off a unique set its new version no longer declares.** When the installed version kept a set of columns unique together (`unique: [["order_id", "variant_id"]]`) and the new version leaves it out, the update now drops that rule from the app's own table, so the table accepts what the new version writes, as a fresh install would. The check step says so before anything runs. Only a set the installed version declared and the table still keeps comes off: never a rule the operator made, a column's own `unique`, a code's, a numbering's or the key, and never on a table the app took over or shares under a shape. On MySQL, a plain index on the set's linked column is made first, because MySQL keeps a foreign key's index and would refuse the drop. On SQLite the table is rebuilt without the rule, every other index kept.
- Updated dependencies [59601f8]
- Updated dependencies [fda3413]
- Updated dependencies [1994601]
- Updated dependencies [3a89173]
- Updated dependencies [6f611ad]
  - @adminium/i18n@0.3.83
  - @adminium/engine@0.3.83
  - @adminium/widgets@0.3.83
  - @adminium/charts@0.3.83
  - @adminium/add-on-contracts@0.3.83
  - @adminium/tokens@0.3.83
  - @adminium/ui@0.3.83

## 0.3.82

### Patch Changes

- a9a1a05: **A shop can wear its own skin.** A skin package is an add-on with a `skin` block: data, never code. Its `skin.json` holds the shop's colours, faces and a layout for each part of the shop the app opens to skins (header, home sections, product card, footer…), built from a fixed set of blocks, with CSS per part that the shopper's browser keeps inside that part. It carries no script and no input field. An app's customer side says which skin contract it speaks (`frontends[].skin.contract`) and ships that contract's data as `skin-contract.json`. Attached to one install of the app (each database's shop its own), the skin is served to that install's shoppers only while it is switched on, its contract fits the build being served, and its data passes the checks; otherwise the shop shows its own look, and Studio says on the package's row which shop wears it and, for one that doesn't, where and why. Its files are served beside the shop, on the shop's own domain too, typed by extension and never sniffed. A full instance archive now carries add-ons made here (archive format 2) and puts them back checked. The checks, the loader and the renderer are the new MIT package `@adminiumjs/skin-kit`, which skin authors can install to check a skin before they upload it.
- e006d3c: **An add-on you upload is `local`, with a key that starts `local-`.** A file can claim any name, so an upload that said it came from Adminium could take a catalogue add-on's key. From this release an uploaded add-on carries the publisher `local` and a `local-…` key, and runs nothing inside Adminium (no contract it provides, no event's server half). An upload under another publisher's name is taken only when Adminium vouches for those very bytes (the build's own, the catalogue's, or a developer's key on a test or development server), or when it puts back the version already installed after a redeploy lost its files. A catalogue download that claims `local` is refused. An add-on uploaded before this release keeps working, and Studio says on its row how to upload it again. App harnesses that upload an add-on of their own name it in `ADMINIUM_ADD_ON_DEV_TRUST`, as they already do for one that provides a contract.
- Updated dependencies [a9a1a05]
- Updated dependencies [e006d3c]
  - @adminium/add-on-contracts@0.3.82
  - @adminium/i18n@0.3.82
  - @adminium/widgets@0.3.82
  - @adminium/charts@0.3.82
  - @adminium/engine@0.3.82
  - @adminium/tokens@0.3.82
  - @adminium/ui@0.3.82

## 0.3.81

### Patch Changes

- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
  - @adminium/i18n@0.3.81
  - @adminium/widgets@0.3.81
  - @adminium/charts@0.3.81
  - @adminium/engine@0.3.81
  - @adminium/add-on-contracts@0.3.81
  - @adminium/tokens@0.3.81
  - @adminium/ui@0.3.81

## 0.3.80

### Patch Changes

- 305a3e5: An app's page says first, at its top, when its customer screens are on and cannot answer: "Customers cannot use this app yet". It names the addresses customers open, and why they see an error (the public API is off, or the app has no public access yet, with where to allow it). Someone who manages API keys can switch the public API on from there; anyone else is told to ask. Before, the only word of it was one line inside the customer row.
- dcc5717: An app's one-row settings table keeps one row. A create there is refused while the table holds its row, and a batch of more than one row is refused outright, whichever door it came through: a records page, a file brought in, a rule's step, the Designer, a tree, an API key. The refusal is `409 ONE_ROW_TABLE`: "This table holds the app's settings: it has one row. Edit that row.", in all eight languages. A one-row table is the app's `outbox.settings.table`, an add-on's `settingsTable`, or a table one of the manifest's settings is read from (`oneRowTables` in `@adminium/manifest`). A second shop is a second install on another database, never a second row.
  
  Every reader of such a table now takes the same row: the first by primary key, the row a Settings page edits. Before, most readers took whichever row the database handed back first, a public switch was on only while every row was on, and a moment or a payment's currency read nothing at all once there were two rows. A table that already holds two rows reads its lowest-key row everywhere.
- 4ee909a: **What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.
  
  Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.
  
  New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.
- c5354f8: The Settings template (`page-settings`) can be bound to a table, and then draws that table as one record: its row's form, with Save, and no list, search, New or Delete. It is meant for an app's one-row settings table. The form is the one a records page edits the row with (its sections, controls, files and pictures, and saves of changed fields only). With no row yet the form makes the first one; with more than one it edits the first and says the others are not read. A reader who may not change it sees the values. An app names it in its manifest as `"template": "page-settings"` with `bindings`, and Studio composes it from a table as it composes a records page. With no table, the template is the notification settings, as before.
- Updated dependencies [305a3e5]
- Updated dependencies [4ee909a]
- Updated dependencies [dcc5717]
- Updated dependencies [4ee909a]
- Updated dependencies [c5354f8]
  - @adminium/i18n@0.3.80
  - @adminium/widgets@0.3.80
  - @adminium/engine@0.3.80
  - @adminium/charts@0.3.80
  - @adminium/add-on-contracts@0.3.80
  - @adminium/tokens@0.3.80
  - @adminium/ui@0.3.80

## 0.3.79

### Patch Changes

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
- Updated dependencies [0f7049b]
  - @adminium/i18n@0.3.79
  - @adminium/ui@0.3.79
  - @adminium/charts@0.3.79
  - @adminium/widgets@0.3.79
  - @adminium/engine@0.3.79
  - @adminium/add-on-contracts@0.3.79
  - @adminium/tokens@0.3.79

## 0.3.78

### Patch Changes

- @adminium/add-on-contracts@0.3.78
  - @adminium/charts@0.3.78
  - @adminium/engine@0.3.78
  - @adminium/i18n@0.3.78
  - @adminium/tokens@0.3.78
  - @adminium/ui@0.3.78
  - @adminium/widgets@0.3.78

## 0.3.77

### Patch Changes

- @adminium/add-on-contracts@0.3.77
  - @adminium/charts@0.3.77
  - @adminium/engine@0.3.77
  - @adminium/i18n@0.3.77
  - @adminium/tokens@0.3.77
  - @adminium/ui@0.3.77
  - @adminium/widgets@0.3.77

## 0.3.76

### Patch Changes

- Updated dependencies [3298b15]
  - @adminium/i18n@0.3.76
  - @adminium/widgets@0.3.76
  - @adminium/charts@0.3.76
  - @adminium/engine@0.3.76
  - @adminium/add-on-contracts@0.3.76
  - @adminium/tokens@0.3.76
  - @adminium/ui@0.3.76

## 0.3.75

### Patch Changes

- @adminium/add-on-contracts@0.3.75
  - @adminium/charts@0.3.75
  - @adminium/engine@0.3.75
  - @adminium/i18n@0.3.75
  - @adminium/tokens@0.3.75
  - @adminium/ui@0.3.75
  - @adminium/widgets@0.3.75

## 0.3.74

### Patch Changes

- @adminium/add-on-contracts@0.3.74
  - @adminium/charts@0.3.74
  - @adminium/engine@0.3.74
  - @adminium/i18n@0.3.74
  - @adminium/tokens@0.3.74
  - @adminium/ui@0.3.74
  - @adminium/widgets@0.3.74

## 0.3.73

### Patch Changes

- @adminium/add-on-contracts@0.3.73
  - @adminium/charts@0.3.73
  - @adminium/engine@0.3.73
  - @adminium/i18n@0.3.73
  - @adminium/tokens@0.3.73
  - @adminium/ui@0.3.73
  - @adminium/widgets@0.3.73

## 0.3.72

### Patch Changes

- Updated dependencies [d4db103]
  - @adminium/add-on-contracts@0.3.72
  - @adminium/widgets@0.3.72
  - @adminium/charts@0.3.72
  - @adminium/engine@0.3.72
  - @adminium/i18n@0.3.72
  - @adminium/tokens@0.3.72
  - @adminium/ui@0.3.72

## 0.3.71

### Patch Changes

- 94c7cd0: Account changes are held to what the person making them holds, and team and row changes to the rows they already reach. An app update keeps the row limits an owner set on its roles, through every version and while an add-on is away. The workspace always keeps a Super Admin who can act. Giving an invited person another role ends their current invitation, so send them a new link afterwards. The Roles page says plainly that "Install and manage apps and add-ons" equals full access, because apps and add-ons run code on the server.
- 1c983d2: A person can now connect their calendar from a link, on a page that needs no account and says what happened at every step. A calendar add-on's page can list who is connected, check that a business's client ID and secret are accepted, and warn 30 days before the secret ends. On Studio's Add-ons page, a calendar add-on now shows how many people are connected or need to reconnect, with an Open button in place of Disconnect.
- f90538f: Security: somebody who manages roles and is not a signed-in Super Admin can give out only what they hold themselves, and cannot edit roles above them. Creating, copying or editing a role can set only permissions the person fully holds, including limits on columns, values and rows. They cannot rename, change or delete a role that holds more than they do, and cannot give that role to anybody or take it from anybody, themselves included. An API key that manages roles is held to its own permissions and to those of the person who made it. A signed-in Super Admin can do everything. Roles, the people who hold them and API keys that exist today are not changed, so if a custom role has held "Manage roles", review who holds which role. The Roles and Team pages show what you cannot give as unavailable and say why.
- d5cc7d3: Sign-in details are changed only by somebody who already reaches the rows of the person they belong to, as well as holding their permissions. Full access to rows counts as reaching them, and suspending a person is open to anyone who manages users. The People page shows when a new link is not yours to send, and why.
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.
- Updated dependencies [f76920f]
- Updated dependencies [1c983d2]
- Updated dependencies [c053149]
- Updated dependencies [ad4c4fc]
- Updated dependencies [bc5b266]
- Updated dependencies [f90538f]
- Updated dependencies [ad4c4fc]
  - @adminium/widgets@0.3.71
  - @adminium/add-on-contracts@0.3.71
  - @adminium/i18n@0.3.71
  - @adminium/ui@0.3.71
  - @adminium/engine@0.3.71
  - @adminium/charts@0.3.71
  - @adminium/tokens@0.3.71

## 0.3.70

### Patch Changes

- @adminium/widgets@0.3.70
  - @adminium/add-on-contracts@0.3.70
  - @adminium/charts@0.3.70
  - @adminium/engine@0.3.70
  - @adminium/i18n@0.3.70
  - @adminium/tokens@0.3.70
  - @adminium/ui@0.3.70

## 0.3.69

### Patch Changes

- @adminium/add-on-contracts@0.3.69
  - @adminium/charts@0.3.69
  - @adminium/engine@0.3.69
  - @adminium/i18n@0.3.69
  - @adminium/tokens@0.3.69
  - @adminium/ui@0.3.69
  - @adminium/widgets@0.3.69

## 0.3.68

### Patch Changes

- 055ad41: An app's rule may now ask an add-on's stock words about the row a link of its record names, in an "Only continue if" or "If / else" step: `{ "left": { "words": "inventory:stock", "of": "variant_id" }, "op": "is", "right": "in" }`, with `in`, `low` or `out`. `in` holds when the add-on counts the row and at least one whole unit is left. The condition is false, `is not` too, while the add-on is off for the app or cannot answer, when the link is empty, and when the add-on does not count the row: a rule never mails someone because an add-on was off. The words are asked as the staff's and the public pages' are, with nothing written and no step of the add-on run. A trigger's conditions and a schedule's "For each record" cannot ask them. The rule builder shows such a condition as a sentence. Needs 0.3.68.
- Updated dependencies [9a830ce]
  - @adminium/add-on-contracts@0.3.68
  - @adminium/widgets@0.3.68
  - @adminium/charts@0.3.68
  - @adminium/engine@0.3.68
  - @adminium/i18n@0.3.68
  - @adminium/tokens@0.3.68
  - @adminium/ui@0.3.68

## 0.3.67

### Patch Changes

- 9ad9213: A campaign's send log names a person a lead source found and has not told yet as "Skipped — found person, not told yet", not as someone who hasn't agreed.
- @adminium/add-on-contracts@0.3.67
  - @adminium/charts@0.3.67
  - @adminium/engine@0.3.67
  - @adminium/i18n@0.3.67
  - @adminium/tokens@0.3.67
  - @adminium/ui@0.3.67
  - @adminium/widgets@0.3.67

## 0.3.66

### Patch Changes

- e1eb2f5: An add-on page's calls can now be stopped for real. The `api` a page is handed takes a last `{ signal }` argument on every verb; aborting it cancels the request itself, so the server sees it go and stops its own work (a look-up at a register, say), instead of the page only ignoring the answer when it comes.
- 380be40: Automation rules gain a step "Fill in the company", offered on a companies table while an add-on that finds companies is installed. It fills in only the empty details of the company the rule runs on, from the free registers you tick, by its company number or else its name and town. It never reads a website, never asks a paid service or a people search, and has its own daily budget of 50 look-ups on each register, so a form posted all night cannot spend your accounts. When it finds nothing, the run log says so.
- 949f8a1: A company's own page can now show an add-on's action beside Edit. On a table an app declares as companies, an add-on that fills in companies' details (and whose code Adminium loaded) adds its button, in its own words, to the record page; it opens a side sheet with the add-on's screen for that company, full width on a phone. Only someone who may change companies sees the button. Each field a source filled now says where it came from under its value ("From Companies House · 28 Jul"), for anyone who can read the record, until somebody changes that field: then its note goes and the others stay. When a fill is refused because somebody changed a field after the details were looked up, the refusal now names who changed it.
- 889261b: The Add-ons page no longer offers its Connect form, its Connected badge or Disconnect for an add-on that keeps a key per source: it says to set up its sources on the add-on's own Sources screen. The audit log has a new category, "Finding companies", for those sources' keys and checks.
- 54e292b: Every add-on contract whose code Adminium imports, and every add-on's event code, now loads only from a package Adminium can vouch for (one this build bundles, one downloaded from the catalogue, a kept copy of one of those, or a developer key outside production), not just payment providers and card readers. An add-on's server code runs inside Adminium and may be handed the owner's keys, so a package uploaded by hand from now on that provides any of them (artwork sources, delivery companies, personalisation, documents, the new company sources, event code) is left out by name and its code is never run. Uploading one says so at once, as the check before installing does, and the Add-ons page says on its row that its code did not load, with the way back: install it from the catalogue.
  
  What already ran keeps running. A package installed before this update that had no trust record (staged by Adminium 0.3.17 or older and never updated since, or uploaded by hand on a server with no catalogue) is recorded as trusted once, at the first start of this release, by the hash of its files as they were unpacked, so its document kinds, artwork sources, personaliser or carrier do not vanish at the update. A package whose files were changed on disk since it was unpacked is not, and nor is anything uploaded after that first start. A manifest that uses the new words for finding companies is refused by this release with the release that runs them.
- 4a7fcf0: A found person is part of a person's data: the privacy page finds them by their address, the download says which source found them and when, the pages it saw their address on, why they were kept and when they were told, and an erasure removes it all, keeping only the day they were told. "How long we keep things" shows a row for the people an add-on found (3 years by default, from when they were found or the last time they wrote); the nightly sweep erases them after that, and erases anyone who could not be told within a month. A found person may be e-mailed only once their consent is recorded with how they agreed and a note; ticking "may be e-mailed" on them is refused. The privacy notice settings take an optional data privacy contact, and say what the notice must name while an add-on keeps the people it finds.
- 889261b: An add-on that finds companies is now told, through its data kit, which tables of its database hold companies: each table's label, the columns a company's number, website, phone, address, activity, about and owner go in, and the table's page the reader may open. The owner may point any of those details at another column of the table; a country is taken only on a column exactly two letters wide, and the owner only on a column that holds a staff member.
- Updated dependencies [e1eb2f5]
- Updated dependencies [949f8a1]
- Updated dependencies [889261b]
- Updated dependencies [765ae5e]
- Updated dependencies [a6d462f]
- Updated dependencies [ddd91f1]
- Updated dependencies [8607fc5]
  - @adminium/add-on-contracts@0.3.66
  - @adminium/widgets@0.3.66
  - @adminium/i18n@0.3.66
  - @adminium/engine@0.3.66
  - @adminium/charts@0.3.66
  - @adminium/tokens@0.3.66
  - @adminium/ui@0.3.66

## 0.3.65

### Patch Changes

- 3766e08: Two fixes to the kit add-ons and project pages draw with. An `Input` or a `Select` given both a `label` and its own `id` is now named by that label for screen readers; before, the label pointed at a different id and the field had no name. A `DataTable` column whose label is empty no longer stops the whole page from drawing: the column is headed by its key instead.
- 79a1724: Live landing pages are now served to strangers at `/x/pages/<slug>`, with their data and pictures under `/x/pages/api/`. The server writes each page's title, description, language and preview picture into the HTML itself, so a link shared in a chat shows the page, and a page may be indexed by search engines only on its main address. A host mapped for pages can show a live page as its home. A page's form blocks draw the real form, and its pictures are served from files the page owns.
  
  Staff get the routes a pages editor needs under `/api/v1/landing/`: a first draft of a page written by Milo from a short description (marked for review, from the person's own allowance), the live forms and live pages a page can link to, the rule a funnel leads to, picture uploads, and where a page answers. A role held to some rows of the pages table cannot use them.
- 89ba5bf: An app's page no longer jumps when its "Sample data is loaded" banner appears. The banner used to be asked for only after the page had drawn, so it arrived after the cards and pushed them down by about 55 px. Whether the sample data is loaded is now asked together with the page itself, so the banner's place is kept above the cards from the first moment, and the banner fills it without moving them. Only people who manage apps are asked, as before.
- 79a1724: The pages strangers see (forms, live chat and landing pages, under `/x/`) are locked down further. Their content policy now lets them call only `/x/` on the same host, never the staff API, and allows no `data:` pictures; they refuse any script that would write markup (Trusted Types), and they open with `Cross-Origin-Opener-Policy: same-origin`. A signed-in member of staff's session is no longer read at these doors, so a page there can never act with it. A form's own page now carries its title and language in the HTML. A preview of a form or a page is refused to a role that may read only some rows of its table.
- 1710d3f: A page title too long for the top bar is still cut with an ellipsis, but its whole name now shows when you hover over it, for every page, add-on pages included.
- 79a1724: Adminium now counts how many times strangers see your landing pages and forms, and this is switched on for every install at "Counts only". It sets no cookie and keeps nothing about the visitor: only a number per page or form per day, with known bots and prefetches left out and a repeat view of the same page from one address within half an hour counted once. Counts are kept 13 months by default, then removed. You can see the setting, and turn it Off, under Privacy → Visitor counting; mention it in your privacy notice if you keep it on.
  
  A form counts when its page is read, when a form block on a landing page comes into view, and when an answer is kept. Staff who may read a form's or a page's table see its counts through `GET /api/v1/views`. The level and the banner's words are read and changed with `GET` and `PUT /api/v1/privacy/counting`, and how long counts and visits are kept with `PUT /api/v1/privacy/keeping`; both appear as two new rows under Privacy → Keeping. The counts are kept in two new meta tables, added by migrations 0096 and 0097.
- 79a1724: Visitor counting has a third level, "Per visitor", which remembers the pages one visitor saw once they say yes. It is never on by default, and it can only be chosen once your privacy notice is set. At this level a banner asks the visitor on a form's own page and on your landing pages, on your own addresses only, never inside a frame on another website. A "Yes" sets one cookie, `__Host-adm_v` (180 days, this host only); a "No" is kept only in the visitor's browser and nothing is stored. "Cookie choice" in the page's footer lets a visitor take a yes back at any time. The banner comes in eight languages, and you can write your own words for it.
  
  When a visitor who said yes sends a form, the pages they saw are joined to the address they gave: they show as "Pages they saw" in that person's data, and go with them when they are erased. Visits are kept 6 months by default. Going down from "Per visitor" to a lower level deletes every visitor and every visit at once.
- Updated dependencies [001701e]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
  - @adminium/ui@0.3.65
  - @adminium/add-on-contracts@0.3.65
  - @adminium/i18n@0.3.65
  - @adminium/widgets@0.3.65
  - @adminium/charts@0.3.65
  - @adminium/engine@0.3.65
  - @adminium/tokens@0.3.65

## 0.3.64

### Patch Changes

- 1e18914: Two additions to the data kit an add-on's pages use (`host.data`), each absent on an older Adminium, so a page checks for it first. `useLiveTable(table, { enabled? })` follows one of the add-on's own tables: whenever a row of it is written, by anybody and through any door, the page's lists and rows of that table are read again. Forms answers are now published on the live channel too, so a forms add-on's answers list can follow new answers. `openAssistant({ prompt? })` opens the assistant's panel beside the page, with the prompt in its box for the person to send; it returns false, and opens nothing, for someone who may not use the assistant.
- 1e18914: The live chat's visitor side. A website shows the chat with one line, `<script src="<public address>/x/embed.js" data-adminium-chat="<add-on>" async></script>`: the loader draws a button and opens the chat window (`/x/chat/<add-on>`) in a frame, only on the websites listed under "Your websites". The window's calls are under `/x/chat/api/<add-on>/` (its words, a human check, start, messages, details, the poll), held to per-address and per-hour caps, a breaker that pauses new chats past 500 an hour, and a token that lapses after a day without a message. Outside hours a visitor may leave a question with an e-mail address, which becomes a row of the table an app opens to the chat. Automatic answers come from the owner's own answers only, within a daily token limit.
- 1352513: "Can visitors reach your public pages?" now says when it cannot tell whether visitors come through a proxy. `GET /api/v1/privacy/reach` and `GET /api/v1/forms/status` add `proxyUnchecked`: true while no proxy is trusted and the request came with no forwarding header. Staff who open the dashboard directly saw "Reachable" while visitors coming through a proxy the server does not trust were told "not available". The Privacy page now shows a line under "Reachable" in that case, and the reverse-proxy guide says what to set.
- Updated dependencies [1e18914]
  - @adminium/add-on-contracts@0.3.64
  - @adminium/widgets@0.3.64
  - @adminium/charts@0.3.64
  - @adminium/engine@0.3.64
  - @adminium/i18n@0.3.64
  - @adminium/tokens@0.3.64
  - @adminium/ui@0.3.64

## 0.3.63

### Patch Changes

- @adminium/add-on-contracts@0.3.63
  - @adminium/charts@0.3.63
  - @adminium/engine@0.3.63
  - @adminium/i18n@0.3.63
  - @adminium/tokens@0.3.63
  - @adminium/ui@0.3.63
  - @adminium/widgets@0.3.63

## 0.3.62

### Patch Changes

- fde4683: A payment service is named by its own mark everywhere Adminium writes it — a record's "recorded by", the payments table's service column, a receipt and a notice — from one list (Stripe, PayPal, Square), never built by changing a key's letter case. The Payment panel names a Square card reader's payments "Square".
- 6faba3d: A refund in the Payment panel and in its list read (`/payments/panel`, `/payments/panel/rows`) says who asked for it and why — `by` (the person's name), `reason` and `note` — to someone who may see payments or refund that payment, and to nobody else. A refund made by itself, in the service's dashboard, by a lost dispute or from an app's own refund row names no one. The panel shows "By {person} · {reason}" under the refund (8 languages).
- Updated dependencies [6faba3d]
  - @adminium/i18n@0.3.62
  - @adminium/widgets@0.3.62
  - @adminium/charts@0.3.62
  - @adminium/engine@0.3.62
  - @adminium/add-on-contracts@0.3.62
  - @adminium/tokens@0.3.62
  - @adminium/ui@0.3.62

## 0.3.61

### Patch Changes

- Updated dependencies [6562ec0]
  - @adminium/add-on-contracts@0.3.61
  - @adminium/widgets@0.3.61
  - @adminium/charts@0.3.61
  - @adminium/engine@0.3.61
  - @adminium/i18n@0.3.61
  - @adminium/tokens@0.3.61
  - @adminium/ui@0.3.61

## 0.3.60

### Patch Changes

- 8a64589: A payment taken online for an app's record is now written down as the app says. A record is payable online only while it meets the app's `payableWhen`; a payment that arrives outside it is never written into the app and waits for a person, while staff may still record a payment by hand. The paid status moves only from the states the app names (`status.from`, and `status.refundedFrom` for a full refund), by the app's own move, so a move only some roles may make is made. That write is now announced like any other, so the app's own "paid" mail, its live screens and its rules hear of it. A lock another write holds is tried again rather than given up, and a record whose table will not let it move to paid is written down and shown in Payments → Activity as "Paid and recorded, but … did not move to its paid state", never only logged. The payment row also gets the service it was taken by, the moment paid, a terminal's approval code and last four, and the currency, in the columns the app names. An app's invoices built on the Invoices shape take online payments only once someone who manages payments switches the app on.
- 8a64589: An app's staff screens can now show its payments. The staff side's config says `payments: { on, online, test, refund }` for the app and the person. `POST /api/v1/payments/panel/rows` answers many records' payment state at once (unpaid, part, paid, waiting, what may be refunded, a refund owed, a dispute), each read through the person's own grants. The kit gains two parts: `refund` (the two-step refund with the engine's own words and toast) and `pay-link` (Copy pay link, which reuses the record's current link). A person rehearsing an app's checkout gets its e-mails themselves, marked `[TEST]`, never at the address the order carries; Studio → Payments → Apps has "Try {app} as a customer" and a band while the rehearsal runs, with "Stop rehearsing".
- 8a64589: An app's role may now carry `payments:@:refund`: the right to give back the money paid online for that app's own records (`payments:<app>:refund`), never the install's refund right, which also reaches the Invoices page. The install check lists each such role, ticked, and the installer may untick one (`refundsUnticked`); an untick is remembered, so an update never gives it back unasked, and an update that newly gives it asks first (`roleGrants`). The refund route, the record panel and the refund-row guard accept it for the app's payments. Needs Adminium 0.3.60.
- 8a64589: An app's payable may now say how it keeps refunds (`refunds`). The column model (the default) writes the refunded total onto the payment row, as before. The rows model (`{ "model": "rows", "table", "payment", "amount", "when", "providerRef", "state", "openIn", "auto" }`) is for an app that keeps a refund as a row of its own refund table: its staff write the row as they always did, a row that sends money back (`when`) may be made only by someone who may refund (`PAYMENT_REFUND_NOT_ALLOWED` otherwise, before the write commits), and Adminium then sends the money back for that row, once, with the amount read once, and stamps the row with the provider's reference and where the refund stands (`asked`, `pending`, `done`, `not-sent`); it never writes an amount into the app's formulas. A refund that cannot be sent is stamped `not-sent` and kept for a person in Activity, and a sweep picks up a row nothing asked for. Refunds asked from Activity for such a payment are refused (`IN_APP`) and say to refund it in the app. Money given back with no row of the app's (a refund made in the provider's dashboard, a lost dispute) is written to the payment row's `refundedElsewhere` column. A refund of money already taken now reaches its record even after the app was switched off. Meta migration 0091 adds `refunds.app_connection`, `app_table` and `app_row_key`.
- 8a64589: Card readers at the counter. A new contract, `card-terminal@1` (`createCardTerminal`: credentials, locations, readers, two-step pairing, sending an amount to a reader, its status, cancelling, refunds and their status, events by polling), with its answer schemas, and an in-process demo reader for tests and demos. Studio → Payments → Card readers pairs a reader (the code it shows typed in, or a code shown here typed on it), names and unpairs it. A till puts a record's amount on a reader with `POST /api/v1/payments/terminal/charge` (reading the record and adding a payment to its payments table is enough: a cashier's app role), follows it (`GET …/terminal/charges/:id`), cancels it, and lists the readers (`GET …/terminal/readers`). The engine reads what is due again (a part payment may ask less, never more), holds the reader for one charge at a time, asks the reader every second in short jobs, never gives a charge up blind (a lost send is sent again with the same key; a cancel is followed by a status read, so a card tapped first is a payment; a reader off the network for two minutes is asked to take the amount off), and records the payment like any other: what was asked into the amount, the tip into the payable's `tip` column, with the approval code and the last four. A reader payment's refund goes back through its card reader service, at most what was asked; an Interac payment is refused online (refund it in cash or store credit). A card reader service with no pay page (an add-on providing `card-terminal@1` alone, such as Card readers for Square) is connected in Studio → Payments beside the payment services: its token is saved per mode and checked by the service itself, it has no webhook, no test payment and no live switch (each reader is paired in test or live mode), and it may be connected on the desktop app, since readers are asked outbound. Refunds and disputes made in such a service's own dashboard are read from its events by the payments sweep, hourly while it holds money taken in the last 120 days, and recorded against the reader payment. Studio names each reader service by its add-on's name when pairing, and asks for the location the reader is at from the service's own list (`GET /api/v1/payments/readers/locations`); Stripe needs one. Meta migration 0092 adds the reader columns on attempts and `payment_readers`.
- 8a64589: An app's own screens can now take payments online. `GET /api/v1/public/payments/available` answers whether the key's app takes payments online right now (switched on in Payments → Apps, a payment service live, the pay address reachable, payments allowed by the operator), and nothing else. `POST /api/v1/public/payments/start` with `{ ref, id }` answers the pay link of a record the visitor can already read through that entry, with the same 404 as a read for a record that is not theirs; it always owes a `pay-start` proof, uses the record's own amount, reuses the record's current live link, and is refused `409 PUBLIC_PAY_REFUSED` (`params.reason`: `off`, `nothing-due`, `not-now`, `not-payable`). A public create entry that says `"pay": true` (of one of the app's payable tables, behind the human check) answers the new row's `payUrl` in its first reply, never in a replay; an endpoint made in the builder that says `pay` must be a single create, behind the human check when anyone may make it; an app update that newly makes an entry answer pay links is asked like any other widening. The pay page offers "Back to {app}" once a visit is over, to the app's own customer address and the path its payable names (`returnTo`). The public client has `payments.available()`, `payments.start(ref, id)` and `payUrl` on a create. `pay` needs Adminium 0.3.60.
- 8a64589: Payments has a new Apps tab: each installed app that can ask customers to pay, with one "Can take payments" switch per app. An app's payments arrive switched off; switching them on asks first and says what customers will be asked, and switching them off needs no confirm. Someone who manages payments may switch an app on whatever rights they hold on the app's own tables (the install already checked the app's set-up). Until a payment service is connected, the switch waits and the row says to connect one first; someone who may only view sees the state and no switch. In "What can be paid" an app's payable table reads "From {app}", with no switch and no Stop: it changes with the app's update and goes with its uninstall, and the server refuses a change or removal of it by hand. The install review and the app's page list "Switch on payments for this app in Payments" until it is done. `GET /api/v1/payments/apps` and `POST /api/v1/payments/apps/switch` are new, and Payments opens on any tab from `?tab=`.
- 8a64589: Payments an app's own screens start are now guarded against card testing. A public start gets a pay link of its own, current beside the link the shop sent and never in its place, so a card tester's declines lock only theirs; once its five declines lock it, starting again gives no fresh link. Public checkouts have their own hourly budget (600), apart from the shop's links. Each payment started from an app's screens (`payments/start`, or a create that answers a pay link) is counted too: 30 an hour from one address and 600 for the install, after which `start` answers `429 PUBLIC_RATE_LIMITED` and a create answers no `payUrl`. A public checkout keeps a keyed hash of the address it started from (an IPv6 address by its /64), never the address, forgotten after three hours: an address with five declined cards over the last hour or two gets no new public checkout, and declines from ten different addresses pause every public start for an hour. While paused, the apps read as not taking payments online, links the shop sends keep working, the payment managers are told once (`payments.card-testing`), and Studio → Payments says so with **Resume now** (`GET /api/v1/payments/public-starts`, `POST /api/v1/payments/public-starts/resume`); a resume counts the addresses afresh. Meta migration 0090 adds `payment_links.audience` and `payment_attempts.start_address`. The payments guide gains a Card testing section, with a Stripe Radar velocity rule to turn on.
- 8a64589: A payable may name the moves after which its online money goes back by itself (`refundOn: { moves: [{ from, to, by }], switch, before }`): a show cancelled, a customer's free cancellation. It is judged at the move, by who made it: the customer's own move, Adminium's timed move, or a staff member who may refund. Anyone else's move, or a move while the app's own "refund free cancellations automatically" switch is off, leaves the payment flagged "Refund owed" in Activity for someone who may refund (cleared once it is refunded in full); a move past the app's late window (`before`) refunds nothing. The automatic refund runs once per payment for what is still refundable: Adminium's own refund under the column model, or, under the rows model, the app's own refund row written by Adminium as the system with the app's `auto` values, then sent. Each one tells the payment managers (`payments.auto-refund`).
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
  - @adminium/i18n@0.3.60
  - @adminium/add-on-contracts@0.3.60
  - @adminium/widgets@0.3.60
  - @adminium/charts@0.3.60
  - @adminium/engine@0.3.60
  - @adminium/tokens@0.3.60
  - @adminium/ui@0.3.60

## 0.3.59

### Patch Changes

- eeed91c: An installation that is not a trial can send its mail through the operator's mail server (`ADMINIUM_OPERATOR_SMTP_URL` and `ADMINIUM_OPERATOR_MAIL_FROM`) while it has no mail server of its own, From the pinned address as "<name> via <operator>", with the mail people write capped at `ADMINIUM_OPERATOR_EMAIL_MAX_PER_DAY` a day (default 500) and account mail never counted. Settings → Mail shows it with the cap; saving its own mail server moves all mail there with no cap, and removing it falls back to the operator's.
- @adminium/add-on-contracts@0.3.59
  - @adminium/charts@0.3.59
  - @adminium/engine@0.3.59
  - @adminium/i18n@0.3.59
  - @adminium/tokens@0.3.59
  - @adminium/ui@0.3.59
  - @adminium/widgets@0.3.59

## 0.3.58

### Patch Changes

- d30bf2d: A new switch, `ADMINIUM_PRESENCE=on`, has the dashboard send `GET /api/v1/presence` once a minute while its tab is visible and its person moved, typed or scrolled in the last five minutes, so an operator whose proxy puts idle instances to sleep counts someone reading a page as using it. The route answers signed-in staff with an empty 204 and reads nothing; `/system/info` says whether the dashboard sends it. A hidden tab sends nothing. Unset, nothing is sent and the dashboard does not load the code.
- 9e36bc0: The dashboard reloads the page when an API read is answered with a 503 that carries `X-Aapp-Asleep: 1`, the answer an operator's proxy gives for an instance it has put to sleep and wakes only when a page is opened. A person who comes back to an old tab gets their app back after the proxy's waking page instead of a page that stops answering. A save that gets that answer does not reload, so what the person typed stays on the page. It reloads at most once in 30 seconds, so it never loops. No other answer does anything new.
- Updated dependencies [9d8ac4c]
  - @adminium/add-on-contracts@0.3.58
  - @adminium/i18n@0.3.58
  - @adminium/ui@0.3.58
  - @adminium/charts@0.3.58
  - @adminium/widgets@0.3.58
  - @adminium/engine@0.3.58
  - @adminium/tokens@0.3.58

## 0.3.57

### Patch Changes

- 3fc09b2: A super admin can now let a production server connect to databases that run on the same machine. Studio → Server settings has a new Connections card with the switch "Allow databases on this server": switched on, a source connection may reach any database on this server's own addresses (such as `localhost:5432`), on any port, as well as the hosts in `ADMINIUM_DATABASE_HOSTS`. Switching it on asks for your password, and every change and every refused try is written to the audit log. It is off by default, applies to source databases only (storage, webhooks, AI and the meta store keep their own rules), never lets the cloud metadata address through, and never travels in an export, an archive or an import. A server's operator can lock it off with the new `ADMINIUM_LOCAL_DATABASES=off`: the card then shows the switch off and disabled, marked "Set by the operator", with the hosts the operator allows. Switching it off closes the connections already open, so a database on the server itself stops answering right away; other databases reconnect on their next request. An import now also skips any other setting that belongs to the server it was set on.
- f569085: An operator who runs Adminium for other people can now hand an instance its database connection once, from their own service: set `ADMINIUM_SUPABASE_CONNECT_URL` to that service's `https://` address (an `http://` address stops the server from starting). The connect wizards then show a "Connect Supabase" card above the connection-string form, in Studio and on the first-run screens (which hand on to Studio once the account exists). The person signs in at the operator's page and comes back with a one-time code, which the instance redeems from its own server: the code works once, for ten minutes, and only for the signed-in person who started it, with the PKCE verifier kept on the instance. The answer is checked field by field (Postgres only, a plain host name, `sslmode` `require` or `verify-full`, no `?`, `/` or `@` in the database or user), no redirect is followed, and the call gives up after 10 seconds or 64 KB. The connection is then guarded, tested and read like a typed one. For an existing project the instance asks for the database password itself, so the operator never sees it. Every start, success and refusal is in the audit log, never with a connection string or password. Unset, nothing changes, and the Supabase quick-fill chip stays for everyone. `scripts/dev/fake-connect-operator.mjs` plays the operator for tests and local trials.
- ccb2441: The desktop app opens an "Export everything" file: File → Open a project… picks the file, and Start makes a NEW project from it (an open project is closed first; nothing goes into it). The engine reads and checks the file first (`adminium import-zip --dry-run --json`), the person names the project and its folder, picks the Super Admin who signs in first and types their new password twice; the import runs through the same `import-zip` with the export's rules, the password on standard input. A whole-server archive is refused with the command that restores one (`adminium archive restore`), and a changed or unsafe file is refused with nothing made. A connection that came without its connection string now shows as Draft in Studio, as a new one without a string does. `adminium import-zip --json` prints the outcome or the refusal as one line of JSON. Studio's Export everything page says "Choose Open a project and pick the file." for the desktop app again. An export no longer carries who a desktop app signs in without a password (`designer.ownerId`, `designer.localOwnerId`), and a restore with the export's rules drops them from any file; `import-zip --local-owner` makes the Super Admin given the password this computer's owner instead (the desktop app passes it). A project folder that came in an export gets the `.env` its config reads, written as `new` writes one: each project database's variable pointed at the restored SQLite file, or empty when its string must be entered again, and the names `.env.example` lists, empty.
- 33a8289: Studio → Server settings → Export everything: a Super Admin downloads one file with everything made in the installation (pages, people without their passwords, uploads, local SQLite databases, the project folder), the same file as `adminium archive create --export`. The server makes it with a progress percent, keeps it for one download by the same session within 10 minutes, makes one at a time, and deletes leftovers at boot. New routes `POST /api/v1/export/zip`, `GET /api/v1/export/zip` and `GET /api/v1/export/zip/:id`. `adminium import-zip <file>` now takes the file on its own, and on an export file gives one Super Admin a new password (asked twice, or `--password-stdin`; `--owner` picks who, and is needed without a terminal when the file holds more than one Super Admin), so the imported instance can be signed in to without mail.
- 929ccf6: An operator can now give an instance its addresses: `ADMINIUM_PUBLIC_ORIGIN` (their address for it) and `ADMINIUM_OPERATOR_DOMAINS` (the person's own domains they verified, plain lower-case host names). The instance then answers on those names only (421 on any other, before any route is reached; behind a trusted proxy, the forwarded name is the one checked). The address in email links becomes `https://` and the first listed domain, else `ADMINIUM_PUBLIC_ORIGIN`: it is written at every boot, Studio shows it read-only marked "Set by the operator", and `PUT /api/v1/settings/email` refuses a change with `SET_BY_OPERATOR` (its reply now carries `locks.publicOrigin`). In trial mode, every response carries `X-Robots-Tag: noindex, nofollow`, every page the robots meta tag, `/robots.txt` disallows everything on every host, pay pages and inbound payment webhooks answer 403, and the websites that may frame a form must be listed domains (the last also in the hosted profile). Without these variables nothing changes.
- 2039698: The operator's AI and the Designer hold tighter. An app's screens are built with Adminium's own TypeScript settings and never read a `tsconfig.json` or `jsconfig.json` the app or the project carries, so a file one names is never opened; while own code is off those files are not written at all, and a build error about any file outside the app says nothing of it. Under `ADMINIUM_AI_OPERATOR_SCOPE=dashboard`, what an app may keep reaching is what it reached at its last apply: a public entry a refused turn left behind is applied by no later turn, save, style, pictures or restart until it is applied on the person's own key, and widening an entry (which rows, uploads, files, a share link, another kind of mail, an automation's mail to customers) counts as more reach. In such a session a customer side is not saved by hand, pictures are not placed on an app with public screens, and Start with an app is refused (403 `OFF_BY_OPERATOR`). The operator's AI budget reserves what each call may spend before it is made, so calls at once never pass it together, and a stopped or failed call is counted for what reached the model. `ADMINIUM_AI_OPERATOR_ONLY` refuses Adminium's managed AI too. Under `ADMINIUM_NETWORK_POLICY=strict` a saved or tested model address reaches nothing on the server's own network, Ollama's included. `/system/info` says `designer.startPrompt` while the start prompt waits, and the first-run wizard starts it only then. A restore keeps the operator's counts and holds the target server already has. The AI used-up card says "this installation" outside a trial.
- e097143: A server's operator can now hold the AI they pay for to a hard limit. `ADMINIUM_AI_OPERATOR_BUDGET_TOKENS` is counted where every call to a model is made, for every feature on the operator's connection (the Designer, the page assistant, speech and pictures made with AI), and kept where no setting, import, export or archive can set it back; past it, a call is refused before it is made. `ADMINIUM_AI_OPERATOR_SCOPE=dashboard` holds a Designer turn on the operator's connection to dashboards where things take effect: nothing is written in a customer side, the phone app or a site template, an app that would reach more of the public than when the turn began is neither built nor applied, and the session is a dashboard one. Either ends the turn with a fixed card in the Designer, never the model's words: "Building customer-facing screens needs your own AI key." or "The AI included with this trial is used up.", with "Add an AI key" and, where the operator set an upgrade address, "Upgrade". The person's own key in Settings → AI is never held. With `ADMINIUM_AI_OPERATOR_ONLY=on`, a saved connection the operator refuses gives way to the operator's. The operator endpoint now reports the tokens spent. A start prompt (`ADMINIUM_DESIGNER_START_PROMPT_B64` or `_FILE`) now runs once, right after the first-run account step, as the first message of a new dashboard session, with every question it asks answered no.
- 4664070: Whoever runs an instance for somebody else can now reach it on a listener of their own. Set `ADMINIUM_OPERATOR_TOKEN` (32 random bytes or more) and `ADMINIUM_OPERATOR_LISTEN` (an address and port on your own network) and the server opens a second listener beside the public one, behind that bearer token alone: compared in constant time, and an address that sends a wrong one 10 times in 10 minutes is refused for the rest of its window. The public listener never serves `/api/v1/operator/*`, and the docs' proxy examples refuse the path too. `GET /api/v1/operator/status` says how much disk the data folder, the stored files and the project folder use, the Super Admins' last 20 sign-ins (time and address only) and the last sign-in. `POST /api/v1/operator/public-pages` with `{ "hidden": true, "reason": "…" }` hides every public page at once, on every host and domain: customer sides, forms, the mail door, pay pages, survey and payment links, guest pages, the public API and its docs, sites the Designer built and the add-on pages' domains answer 404 with a bare "This page is unavailable." page, the instance's own logo and name and nothing else, while staff pages keep working and every Studio page shows the reason in a strip, with a "Hidden" chip on each customer side in Studio → Apps. The state survives a restart, is audited, and no settings screen, config bundle or archive reads or writes it. `GET /api/v1/operator/public-content` returns every customer side's files with their text and every live form's fields. Every route of the server now says whether it is for the instance's own people or the public, and a test fails on one that says neither.
- 33a8289: "Put this online…" opens adminium.dev/deploy in the browser: in the user menu, on the Export everything page, on About, and in the desktop app's Help menu. An operator hides it everywhere with the new `ADMINIUM_DEPLOY_LINK=off`; `/api/v1/system/info` gains `deployLink`.
- 788da82: A fresh server now asks for a one-time setup token before anyone can create its first account. Adminium prints it in its log at every start until that account exists (`Setup token: XXXX-XXXX-XXXX-XXXX`), or you choose it with `ADMINIUM_SETUP_TOKEN`. The desktop app, and `adminium dev`, `design` and `try` on this computer only, do not ask; `adminium start` always does. Whether a server asks is decided when it starts, never by what the meta store holds: a server that asks refuses every setup call when the token's record is missing instead of letting it through, and after the wizard moves or adopts a meta store, the restarted server puts a token in the new store and prints it. A link that hands the token over carries it after `#` (`/setup#setup-token=…`), so it reaches no server or proxy log; it works on any address of the server, such as its home page or the sign-in page, and the wizard opens with the token filled in and removes it from the address bar.
- 109aa85: A trial installation now says so on every page. Two strips sit under the top bar, and above the sign-in and setup screens: "This is a test environment. Please don’t put real customer data in." (the whole sentence on every width, wrapping on a phone) and "N days left · Export everything", with "Upgrade" when the operator set `ADMINIUM_TRIAL_UPGRADE_URL`. Neither can be closed. Upgrade opens the operator's page in the same tab, and also sits in the user menu (in one group with "Put this online…", after the Studio group) and on the Export everything page. Once `ADMINIUM_TRIAL_ENDS_AT` has passed, one strip says "This trial has ended." with Export everything and Upgrade, page titles carry a "Read-only" chip, and the create, edit, delete and save buttons of data pages stay reachable but off, with "Read-only: this trial has ended" in their tooltip. The server then refuses every write with 403 `OFF_BY_OPERATOR` except signing in and out, a forgotten password, the first-run setup, the exports and the reads a page sends as a POST; it answers 404 at every public page, the same bare "This page is unavailable." page the operator's hide switch shows (forms, the mail door, pay pages, the public API and its docs, customer sides and the domains mapped to them); and it queues no user mail, while password resets, invitations and sign-in codes still go out. An app's queued emails wait in its outbox. Nothing changes outside trial mode or before the end date.
- 899792d: A trial instance now sends all of its email, and only through the operator's mail relay (`ADMINIUM_TRIAL_SMTP_URL`). Every mail goes from the address the relay pins for the instance (the new `ADMINIUM_TRIAL_MAIL_FROM`) as "<instance name> via <operator name>" (the new `ADMINIUM_OPERATOR_NAME`); an instance name holding a brand or an account-safety word, in any spelling, gives way to the instance's host name. Mail the person wrote gets a staff member's own address as its Reply-To and a footer naming the instance's address with a link to report it (the new `ADMINIUM_TRIAL_MAIL_REPORT_URL`, by default `mailto:abuse@` the relay's domain). Account email (password reset, invitation, sign-in code, address changed) says the shipped words and has its own quota of 50 a day and 20 an hour. Mail the person wrote is capped at `ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY` a day, 20 an hour and 20 different people a day: past a cap it waits in the outbox and goes out when the window opens, and five bounces or one spam report in a day hold it until the next. Marketing mail and campaigns are off. Studio's Email card shows the relay read-only, marked "Set by the operator", with today's use, a warning while mail waits, and the list of waiting emails (`GET /api/v1/settings/email/waiting`); a change to the mail server is refused (409 `SET_BY_OPERATOR`). The operator endpoint now reports the emails sent today and this hour. Ordinary and hosted installations are unchanged.
- b537492: The trial's read-only states now reach every write a page draws. Once a trial has ended, a board's "+" and "New card", its composer and card moves, a calendar's "New event", "Add event" and a click on an empty day, a record page's related "New row" and its attachments' upload and Delete, a project's own actions and an app's row buttons, and a list's bulk actions (Delete included) stay reachable but off, with the reason in their tooltip. A database held by the size cap locks only its creates and edits the same way, and keeps its deletes open; the page's create and edit capabilities no longer fold the hold in, so its buttons show, locked, instead of disappearing. A refusal the operator's switches cause (`OFF_BY_OPERATOR`) and the installation's connection-test limit are said in the person's language on every screen, not in the server's English. A Supabase hand-off the instance refused now says "Supabase connection expired." with "Connect Supabase again", and Figma in a trial says the operator switched it off rather than that network features are off.
- cad4343: A trial's mail rules hold against mail the person writes. Account mail is now only what the server's own sign-in and account flows send: a test send, an automation step or an assistant draft that uses the password reset or invitation template is ordinary mail, with the footer, a staff Reply-To and the user caps, and it stops at the trial's end. A message goes to at most 5 plain addresses, each counted against the caps. The footer goes in after the mail's HTML has been read and written out again, without comments or style sheets, so an unclosed comment, a hidden element or a style rule in a raw HTML block can no longer hide it. The sender name keeps only ASCII letters, digits, spaces and `.-'&` once accents are off, else the instance's host stands in. Today's bounce and spam reports cannot be taken off the do-not-email list on a trial, so the mail hold lasts the day (403 `OFF_BY_OPERATOR`, `question: liftMailHold`). The cap event counts the mail that met the cap as waiting, and the Email card says only "Daily (Hourly) email limit reached." when nothing waits. Under `ADMINIUM_NETWORK_POLICY=strict` (the hosted profile), the user's own mail server may not be this machine or the server's own network: refused when saved, left out of a config import, and checked again before each send, which then connects to the checked address.
- c97cb7c: An operator who runs Adminium for other people can now describe a trial or a paid installation in the environment. `ADMINIUM_TRIAL_MODE=on` and `ADMINIUM_HOSTED_MODE=on`, with `ADMINIUM_TRIAL_ENDS_AT`, `ADMINIUM_PUBLIC_ORIGIN`, the trial caps, the Upgrade address, the mail relay, `ADMINIUM_OPERATOR_DOMAINS`, the operator token, listener and events address, operator AI and the Designer's start prompt are all checked when the server starts. A trial refuses to start without an end date, a setup token, its public address and a database host list, and either profile refuses a value that contradicts it (`ADMINIUM_NETWORK_POLICY=open`, `ADMINIUM_LOCAL_DATABASES=setting`, `ADMINIUM_RATE_LIMIT_SCALE`, `ADMINIUM_ADD_ON_DEV_TRUST`, `NODE_OPTIONS`, the bridge, a seeded storage destination, and in a trial telemetry or a map server) or a value holding a control character. What a profile implies is enforced whatever the variable holds, a project's `.env` is not read at all and its config cannot set any of these. The operator token and the relay are held out of the process environment, and can be given as files. `/system/info` now says whether a trial runs, until when, how many days are left and where Upgrade goes, signed out too. Settings the operator decides are shown read-only with "Set by the operator" and a change to them is refused (409 `SET_BY_OPERATOR`): the two outbound-call consents (locked off in a trial, on the first-run screen too), "Allow databases on this server", the address in email links, an AI address of one's own and, in a trial, the mail server. `GET /api/v1/readyz?deep=1` also waits until the installed add-ons are loaded, the moment to send a woken instance its first request. The self-hosting guide "Run Adminium for other people" now covers trial mode end to end: every variable, a table of each switch with its trial and hosted answer, the welcome link, the host list and its one login, and what the operator must do outside Adminium (Postgres roles and limits, a network, volume and secret per trial, the Docker API `Env` array, the proxy, the relay, the Supabase redirect and the Upgrade page). Without either profile nothing changes.
- 872c447: Trial mode and the hosted profile now switch off what lets a stranger reach the operator's servers. A source database must be on `ADMINIUM_DATABASE_HOSTS`, never a SQLite file, and on the operator's own database hosts only the login of `ADMINIUM_SOURCE_URL` works; database connection tests share one budget of 10 a minute for the whole installation. Moving or adopting the meta store answers 403 (the setup token does not open it), and storage stays on the local disk. In a trial the webhook step, every add-on's network calls, payment services, the Designer's picture search and Figma, and AI addresses of one's own (and the OpenAI-compatible and Ollama providers) are off too; one's own key to Anthropic, OpenAI or Google stays. Each refusal is a 403 `OFF_BY_OPERATOR` naming what is off, and the dashboard shows those choices disabled with the operator's reason, never hidden, including the SQLite choice in the three connect wizards.
- 44432a0: In trial mode and on a paid hosted installation (`ADMINIUM_TRIAL_MODE=on`, `ADMINIUM_HOSTED_MODE=on`) the server takes no code of the user's own. Uploading an add-on or an app (`POST /add-ons/upload`, `/apps/upload`, `/apps/upload-workspace`) is refused with 403 `OFF_BY_OPERATOR`: add-ons and apps come from the catalog or the image's bundle, and Save as app still downloads. The Designer still runs and builds an app's tables, pages, manifest and screens, but it takes no site template zip, no style of one's own and no hand save from the Code tab, and no "Start with an app", each refused with the same code. It writes nothing in `hooks/` or `actions/` and none of the files a build runs, does not run the app's tests, adds no npm package and makes no phone app: each is refused with fixed words and no question to the person. An app's own build command, the phone app's install and build, and the project's hooks and actions are never run or imported, whatever put them there. `/system/info` says which of these the server takes, in `offByOperator`, and the dashboard shows each upload and "Start with an app" button off, with the reason, instead of hiding it. Without either profile nothing changes.
- c2f8dea: The dashboard reads `/system/info`'s one `offByOperator` object, own code included, and words every operator refusal the server sends: pay pages, payment webhooks, unlisted domains, marketing campaigns, today's bounces kept on the do-not-email list, and customer screens on the AI that comes with the installation, with a sentence for the reason when a question has none of its own. Studio's connect wizard keeps the SQLite engine in the keyboard's reach while the operator keeps it off: `aria-disabled`, with the reason under the picker, and a pick does nothing. A segmented control's option can now be `unavailable` (focusable, `aria-disabled`, never selected).
- c49a848: Trial mode now has size caps. Each database on the operator's hosts is measured at boot, every 10 minutes, before each import and soon after anything is written to it, counting the data its rows hold now rather than the database's files, so a delete shows within seconds. Past `ADMINIUM_TRIAL_DATA_MAX_MB` the database is held: inserts, updates and anything that adds a table, column or index are refused, while deletes, `TRUNCATE` and `DROP` still run, and the hold lets go below 90% of the limit. A connection test leaves the hold in place. Every page of a held database says it is over the trial's limit and read-only, with how full it is, and carries a "Read-only" chip by its title; its create and edit buttons stay reachable but off, with "Read-only: the database is over the trial’s limit" in their tooltip, while deletes stay open. Each uploaded file, and each file brought in to import, is capped by `ADMINIUM_TRIAL_UPLOAD_MAX_MB`; past `ADMINIUM_TRIAL_STORAGE_MAX_MB` in the data folder, uploads, the Designer's writes and exports other than Export everything are refused. A trial connects at most 3 databases, its pools default to 3 connections, and `ADMINIUM_SOURCE_POOL_MAX` above 3 fails its boot. `GET /api/v1/system/size-caps` answers the last readings. An ordinary server and the hosted profile have none of these caps.
- Updated dependencies [f569085]
- Updated dependencies [ccb2441]
- Updated dependencies [33a8289]
- Updated dependencies [929ccf6]
- Updated dependencies [2039698]
- Updated dependencies [e097143]
- Updated dependencies [4664070]
- Updated dependencies [33a8289]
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
  - @adminium/engine@0.3.57
  - @adminium/widgets@0.3.57
  - @adminium/ui@0.3.57
  - @adminium/charts@0.3.57
  - @adminium/add-on-contracts@0.3.57
  - @adminium/tokens@0.3.57

## 0.3.56

### Patch Changes

- @adminium/add-on-contracts@0.3.56
  - @adminium/charts@0.3.56
  - @adminium/engine@0.3.56
  - @adminium/i18n@0.3.56
  - @adminium/tokens@0.3.56
  - @adminium/ui@0.3.56
  - @adminium/widgets@0.3.56

## 0.3.55

### Patch Changes

- On the Add-ons page, **Update** for an add-on with a copy on each of several databases carries on from the copies still behind after an update stopped half way, and a failure names the copy's database and says the copies before it are updated.
- 9608f49: The Add-ons page says **Update** for a newer version, as the apps do (it said **Upgrade**). An app's Activity names the person who downloaded a version from the catalogue by name, or by e-mail, instead of by their user id.
- 9608f49: Signing in from a link back to an app's staff screens (`/login?returnTo=/apps/<app>/staff/`) opens those screens, instead of the dashboard's "This page went missing" until a reload.
- 9608f49: Updating an app that needs a newer add-on works from the dashboard again. The update's check shows the add-on on an **Add-ons** card with **Update it too** ticked and sends it (before, the update was refused asking for a tick that was never shown). On a server with an add-on copy on each of two databases, **Update** on the Add-ons page now updates every copy in turn, each check naming its database, instead of failing with "installed on 2 databases"; an app's update whose add-on still runs an older version on another database says to update every copy first; and an app's "Update it too" moves the copy on its own database instead of stopping part way.
- 9608f49: An app or add-on update that would let visitors see more through a public endpoint they already use (a column a shop page now reads, say) now asks first. The update's check lists each such endpoint on a **Shows visitors more** card, and **Update** waits until you tick **Allow it**; through the API the update is refused with `PUBLIC_WIDER` unless it sends `"publicWider": true`, and only someone who may manage API keys may allow it. Each widening is written to the audit log. Before, the update went through and quietly left the old endpoint in place, so a release's new public columns never reached an updated server.
- @adminium/add-on-contracts@0.3.55
  - @adminium/charts@0.3.55
  - @adminium/engine@0.3.55
  - @adminium/i18n@0.3.55
  - @adminium/tokens@0.3.55
  - @adminium/ui@0.3.55
  - @adminium/widgets@0.3.55

## 0.3.54

### Patch Changes

- 6eaf7a6: Opening a record's edit form no longer asks the server for more related rows than it answers at once (it was refused with "limit too high"); a long list of lines is read a page at a time.
- Updated dependencies [69a7a8a]
  - @adminium/widgets@0.3.54
  - @adminium/engine@0.3.54
  - @adminium/add-on-contracts@0.3.54
  - @adminium/charts@0.3.54
  - @adminium/i18n@0.3.54
  - @adminium/tokens@0.3.54
  - @adminium/ui@0.3.54

## 0.3.53

### Patch Changes

- f6c8515: When two apps each hold their own copy of an add-on (a maker's shop and a print shop, each with its Customiser), the add-on's page now opens: the menu lists it once per copy you reach, named by its database, and the page asks its own copy. Asked with no copy named, the refusal counts every copy and names only yours. A page that loads and then stops says what failed instead of blaming the add-on's fingerprint.
- 41901c3: An edit form shows a link by its name ("BR-2291"), as a new row's does, instead of its number, and a list's or a record's link chip names the row the way the form's picker does, following the key field its table declares today. A record whose title is a choice shows the choice's word ("The lettering"). A field an app's form marks required is asked for on a new row before anything is sent, with "This field is required." under it. A form's picker can be narrowed by another field of the same form (`reference.scope`, from 0.3.53: an order line among the chosen order's lines).
- 8fc15d0: Lists and record pages no longer ask for project actions on a server that runs no project. A long choice in a list ("The Customiser design") ends in "…" inside its column, with the whole word on hover, instead of running into the next column.
- Updated dependencies [41901c3]
- Updated dependencies [8fc15d0]
- Updated dependencies [86dd478]
  - @adminium/widgets@0.3.53
  - @adminium/engine@0.3.53
  - @adminium/add-on-contracts@0.3.53
  - @adminium/charts@0.3.53
  - @adminium/i18n@0.3.53
  - @adminium/tokens@0.3.53
  - @adminium/ui@0.3.53

## 0.3.52

### Patch Changes

- 9b9cdd6: Editing a row of a table that keeps states offers its state column's moves only: the row's own state and the states its rules let it move to from there stay choosable, the rest are shown and cannot be picked (a won deal's Edit no longer offers every stage the server would refuse). A move only the add-on that keeps the row makes is not offered.
- 9b9cdd6: A link to a row is named by the `keyField` its table declares when that is a name a person reads: a proof's order reads "BR-2276" in its picker and chips, not the customer's name four times over. A key field that is an e-mail address, a phone number, anything personal or secret, or the last digits of a card (anything of four characters or fewer) names nothing, and the link keeps the column it was named by: a customer keyed by their e-mail is still called by their name. The reference picker keeps every row the server found for the words typed, so an order found by its number is listed even when its label is another column, and it asks the server once a query instead of again each time the answer is drawn. A record page's related list makes a new row with the form the table's own page creates with: its designed fields, a column the list leaves out (a proof's note), a choice in the app's words and a file column's upload.
- 872da15: Said here because 0.3.50 and 0.3.51 shipped it without a word. Erasing a person deletes the files their copy rows hold (a proof's picture), and a file such a column held before and let go (a proof made again leaves the first in the bin) when the audit log shows it there; the person-data search, the erase preview and the erase count those files alike. A record page's Edit now opens the form its list edits with (the page's designed form, a choice in its own words), keeps the record's links and line items when it saves or when reading them fails, and holds a locked column even when the page does not show it. A states rule that supersedes earlier rows finds them before the new row is written (a new row is never one of them, whatever key the database gives it), and a supersedes rule saved in Studio is judged as an app's manifest is.
- Updated dependencies [9b9cdd6]
- Updated dependencies [9b9cdd6]
- Updated dependencies [872da15]
  - @adminium/widgets@0.3.52
  - @adminium/engine@0.3.52
  - @adminium/add-on-contracts@0.3.52
  - @adminium/charts@0.3.52
  - @adminium/i18n@0.3.52
  - @adminium/tokens@0.3.52
  - @adminium/ui@0.3.52

## 0.3.51

### Patch Changes

- @adminium/widgets@0.3.51
  - @adminium/add-on-contracts@0.3.51
  - @adminium/charts@0.3.51
  - @adminium/engine@0.3.51
  - @adminium/i18n@0.3.51
  - @adminium/tokens@0.3.51
  - @adminium/ui@0.3.51

## 0.3.50

### Patch Changes

- @adminium/widgets@0.3.50
  - @adminium/add-on-contracts@0.3.50
  - @adminium/charts@0.3.50
  - @adminium/engine@0.3.50
  - @adminium/i18n@0.3.50
  - @adminium/tokens@0.3.50
  - @adminium/ui@0.3.50

## 0.3.49

### Patch Changes

- c68b49c: An app file can carry the server's look and words: the logo and colours, which languages are on, changed wording, edited system emails and a few plain settings, never a setting that holds a secret. It is left out unless ticked when saving. On the new server it is applied only when someone who manages server settings ticks Also apply the look and languages, with each edited email's links ticked one by one, all in one step. The app's page then says what it changed, and Undo puts back what was there before, leaving alone anything someone changed since.
- c68b49c: An app you made in a project folder has a Download button on Hosted apps and on the Designer's home. It packs the app at a version no lower than its folder's, and shows the file's fingerprint. The file now carries the screens' source, without build settings, scripts or hidden files, and `adminium app pack` does the same. On another project server, Make it editable here on the app's page copies that source into the project so the Designer can change it; from then on the app comes from that folder.
- Installing an app checks more of what it would send out. A system email (password reset, sign-in code) may not carry its link or code to another host, ticked or not, and may not set a `<base>`; the install review shows which placeholders ride to each host. A rule that mails a column whose value the file chose itself (a default, a copy, seeded or sample rows) arrives switched off like other rules that send data out. An add-on step's person (`@link:…`) is no longer read as an email address. Save as app no longer stops on someone else's personal view, keeps to the tables and views the saver owns, refuses a download only for real secrets, and words every refusal in your language. The add-ons list shows a copy only to people who reach its database, "Install the rest" checks every copy before moving any, and public endpoint names clash whatever their letter case.
- c68b49c: Installing an app file someone saved shows a fuller review: where and when it was made, a check against the fingerprint shown when it was saved (a mismatch keeps Install off), Use the existing tables to install onto tables already there with no change to them, a choice for each page whose address is taken, the rules that send data out (they arrive switched off and empty), and the list of things to fill in after installing. That list stays on the app's page, ticked off as each is done, with Upload a newer version in place of Update. A file saved from the database you are installing onto, an older version, or a different app under the same key is refused in a plain sentence. An update that stops part way says where, and Finish the update completes it, even after a reload. The upload no longer asks for a fingerprint up front: paste it on the review instead.
- c68b49c: Save as app turns what you built on one database into an app file of your own. Start it from Hosted apps or from a connection's card: the quick save takes everything on the database in one press, and More choices lets you pick what goes in, which rows travel as starting or sample rows, and the app's name, key, version and icon. Before anything is written, Check lists what blocks saving (a secret of this server found in the file, named but never shown), what needs a choice, what the new owner fills in after installing, and what is only for your information. People, secrets and history never go in. The download shows the file's fingerprint, and Saved from here keeps every version you saved, with Download again and Save a newer version. `adminium app save` does the same from the command line. Saving needs the right to install apps, and rows, personal values, other people's files and the server's look each need their own right.
- c68b49c: Email templates, campaigns and report layouts can be shown in chosen workspaces only. Shown in, at the end of the email editor's Brand & sender panel and the report builder's header panel, lists the item in all workspaces (the default) or only the ones you tick, and the lists gain a Shown in column and a workspace filter. It narrows lists and pickers, never sending: a rule that already uses a template keeps sending it. Deleting a workspace lists the items shown there alone, and they stay listed nowhere rather than everywhere. Invoice layouts take the same setting through the API.
- c68b49c: Save workspace puts one app per database of a workspace into a single file, with one review of every app's choices and a fingerprint for the file and each app inside. Uploading it opens one review: choose a database for each app, create or add to a workspace (for people who manage connections), and unfold each app's own review. A newer app in the file updates every copy already installed. An app that is refused does not stop the others, and an install that stops part way waits on Hosted apps with Install the rest, even after a reload. `adminium workspace list` and `adminium workspace save` do the saving from the command line. A workspace file holds up to eight apps and 128 MB, and an older Adminium refuses it with the version it needs.
- c68b49c: Each workspace can have its own mail sender: a name, a From address, a reply-to and a postal address. Mail about a record (a rule's email, an app's outbox, a document, a campaign to a table's people, an invoice's pay link, a form or booking confirmation) goes from the sender of its database's workspace, and a database in several workspaces uses the first one. Marketing mail prints that sender's postal address, and is signed for its domain when the server holds that domain's key. Sign-in links, invitations and other system mail still go from the server's sender. A template can name who it always goes as with Send as. The From address must be one the server's mail settings can already send for, and the form lists which. The do-not-email list stays one for the whole server: someone who unsubscribes from one business hears from none.
- c68b49c: Workspaces group a server's databases, one per team or business, and the menu follows them. An administrator chooses one view for everyone: All in one menu, with a folding block per workspace, or One at a time, with a switcher at the top. Each tab keeps its own current workspace, a link to another business's page switches it, and databases in no workspace show under Other databases. Library pages such as automations, files, exports and the audit log follow the view, with a workspace filter and chips. Workspaces are managed on Data connections: create, rename, reorder and delete them, and choose each connection's workspaces. A server with no workspace looks exactly as before. A workspace organises the menu and is not a security wall: roles still decide who sees what, a database shared by two workspaces shows both to whoever reaches it, and server-wide rights reach every business.
- Updated dependencies [b856b25]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
  - @adminium/add-on-contracts@0.3.49
  - @adminium/i18n@0.3.49
  - @adminium/widgets@0.3.49
  - @adminium/charts@0.3.49
  - @adminium/engine@0.3.49
  - @adminium/tokens@0.3.49
  - @adminium/ui@0.3.49

## 0.3.48

### Patch Changes

- @adminium/add-on-contracts@0.3.48
  - @adminium/charts@0.3.48
  - @adminium/engine@0.3.48
  - @adminium/i18n@0.3.48
  - @adminium/tokens@0.3.48
  - @adminium/ui@0.3.48
  - @adminium/widgets@0.3.48

## 0.3.47

### Patch Changes

- f50a15a: A list column that links to a row of an add-on's table (a closure's public holiday) shows that row's name instead of its number.
- e6eb955: An add-on's own settings control (Holiday Calendars' closed-days picker) is drawn in its settings form, in place of the raw JSON box. Someone whose app role keeps an add-on's settings, without managing add-ons, finds a row for it in the rail's Library group that opens those settings.
- f50a15a: A column an app makes a file column (a proof's picture) is an upload field in the new and edit forms, and the record page shows and edits every column of the row, not only those its list shows.
- 987ff51: An app's role may now read an add-on table's personal columns (`read_pii`) and remove its rows (`delete`) through `roles[].tables`, and hold up to twenty-four such grants (more than twelve needs Adminium 0.3.47 in the manifest's floor). An add-on may let apps' roles add rows and change its own columns on a table its ledger writes (`appGrants`), never a column the ledger writes and never a remove there. The install check says each.
- 987ff51: An app's role may now find, download and erase a person's data (`privacy:@:people`, the new `system:privacy:people`), so a shop's owner answers a customer's request without being the Super Admin. The privacy page opens on "A person's data" alone for such a role, the install check names the roles that hold it, and a screens-only role is refused it.
- bf16d38: An app's role holding `privacy:@:people` (a shop's owner) now finds, downloads and erases a person only in the apps whose roles give it to them: those apps' people, the copies they declare and the add-on rows those reach, the consent rows and what Adminium keeps about those rows. Another app's people on the same server, the do-not-email list, a forms add-on's answers and stores that only name the address are left to whoever manages privacy for the whole workspace. An address that belongs to a staff account is refused with a sentence of its own, so erasing it can never rewrite the audit log. Holders of the full privacy right are unchanged.
- 6604a45: Signing in from a link to one of the dashboard's own screens (`/login?next=/studio/privacy`) now lands on that screen.
- 556f1e6: An app update that gives one of its roles the right to find and erase people's data (`privacy:@:people`), or an add-on's shared settings, which the running version's role did not have now asks first: the update's check marks each such grant, the update dialog shows it, and the update is refused (`ROLE_GRANTS_ADDED`) unless it is allowed.
- Updated dependencies [0134c78]
- Updated dependencies [51f2eb1]
  - @adminium/widgets@0.3.47
  - @adminium/engine@0.3.47
  - @adminium/add-on-contracts@0.3.47
  - @adminium/charts@0.3.47
  - @adminium/i18n@0.3.47
  - @adminium/tokens@0.3.47
  - @adminium/ui@0.3.47

## 0.3.46

### Patch Changes

- @adminium/add-on-contracts@0.3.46
  - @adminium/charts@0.3.46
  - @adminium/engine@0.3.46
  - @adminium/i18n@0.3.46
  - @adminium/tokens@0.3.46
  - @adminium/ui@0.3.46
  - @adminium/widgets@0.3.46

## 0.3.45

### Patch Changes

- @adminium/widgets@0.3.45
  - @adminium/add-on-contracts@0.3.45
  - @adminium/charts@0.3.45
  - @adminium/engine@0.3.45
  - @adminium/i18n@0.3.45
  - @adminium/tokens@0.3.45
  - @adminium/ui@0.3.45

## 0.3.44

### Patch Changes

- 3da068e: Signing in on an app's staff address before the page had learned it was the app's no longer drops the person into the dashboard's own screens at that address: the sign-in waits for the address's branding before it decides, and hands over to the app ("Opening {app}…") as it always should have. The same holds after the two-factor code.
- @adminium/widgets@0.3.44
  - @adminium/add-on-contracts@0.3.44
  - @adminium/charts@0.3.44
  - @adminium/engine@0.3.44
  - @adminium/i18n@0.3.44
  - @adminium/tokens@0.3.44
  - @adminium/ui@0.3.44

## 0.3.43

### Patch Changes

- eaf2012: An app binds an add-on from its own side: a table with a link column into one of the add-on's tables (`addOnLink`) is one of the add-on's hosts, listed to its pages (`via: "link"`) and shown its record tabs. An add-on at `minAdminiumVersion` 0.3.43 or later names only its own tables in a foreign key's `references`; an older one keeps pointing at the database's tables. An add-on installed with plain table names before its tables were recorded is refused an update to a version under its own prefix (`409` `ADD_ON_BARE_TABLES`, naming the tables), so no rows are left behind beside new empty tables.
- 5ad24d8: An add-on's own page puts a file into a file column of one of its own rows: `useUpload(table, column)` in the data kit uploads the bytes through the files route, judged by the column's rule as a record form's upload is, then saves the row with the file, which is when the file becomes the row's; a file whose save is refused is thrown away at once. The upload's reply for an SVG says what the cleaner took out of it (`removed`: `<script>`, `onload`, `inkscape:*` for all of an editor's notes), so a page can say "We removed …". An add-on page reads the price an app keeps for one of its rows on the app's own table that links to it, with the reader's own grant: documented in the add-on guide.
- 7296807: A shop's product assets: a file column may take a cleaned SVG (`svg`, kept only as Adminium writes it again from its own tree, with no script, event handler, outside link or foreign namespace), 3D models (`glb`, `stl`, `3mf`) and web fonts (`woff2`), each read whole as it is uploaded and refused when it is not what it says (a GLB pointing outside itself or needing Draco or meshopt, a zip renamed 3MF, a 3MF declaring more than it may unpack). A public entry's new `assets` list serves such columns to every visitor's browser at `GET /api/v1/public/assets/…`, on the pictures route's terms, each kind held to its own size (a model 30 MiB, a font or an SVG 2 MiB). `assetUrls` in the public client builds their addresses.
- 9701769: A column rule `band` fills a link with the band a number of the row falls in: of the band table's rows within `scope` whose `min` is at most `value`, the one with the greatest `min` (a line's quantity among its product's price breaks; an order's weight among the delivery bands). No row leaves the link empty; past the picked row's `max` the write is refused (`out-of-range` on the number's column, `PUBLIC_WRITE_REFUSED` with that reason through the public API) or, with `over: "empty"`, the link is left empty. A number the write sets is placed before the copies that read through the link; a formula of the row after the formulas; a total of child rows in the parent's settle, so the delivery price follows the order's weight on a create with lines, a line added or removed, and a quote. Only Adminium writes the link.
- 86a86dc: A stamp may write a date so many working days on: `set: { addWorkingDays: { from, days, map?, weekdays, cutoff?, closures? } }`. The order is received on the venue's day of `from` (`now`, or a date or moment of the row) when that is a working day before the cut-off, else on the next working day; the date is the `days`-th working day after it. The working week and the cut-off are stated, or name one of the app's own `string` settings (a saved value nobody can read falls back to the declared default; with none the write is refused `unreadable-setting`, never counted in calendar days). A closures table's active rows are read in the write itself, so a quote gives the date the save stores. More than 400 working days is refused `out-of-range`. Studio's column inspector names the rule.
- Updated dependencies [5ad24d8]
- Updated dependencies [342b923]
- Updated dependencies [86a86dc]
  - @adminium/add-on-contracts@0.3.43
  - @adminium/i18n@0.3.43
  - @adminium/widgets@0.3.43
  - @adminium/charts@0.3.43
  - @adminium/engine@0.3.43
  - @adminium/tokens@0.3.43
  - @adminium/ui@0.3.43

## 0.3.42

### Patch Changes

- 3ead2e7: `/` never lands on a page kept off the rail (an add-on's settings page). A person who holds nothing but an add-on's roles, such as the forms manager, lands on the first add-on screen the rail lists instead.
- 2b31457: A rule step's person pick names the person as "Jobs → Main contact" and "This record (Contacts)": the possessive read "The orders's customer_id" wherever a table is labelled in the plural or keeps its raw name.
- Updated dependencies [2b31457]
  - @adminium/i18n@0.3.42
  - @adminium/charts@0.3.42
  - @adminium/widgets@0.3.42
  - @adminium/engine@0.3.42
  - @adminium/add-on-contracts@0.3.42
  - @adminium/tokens@0.3.42
  - @adminium/ui@0.3.42

## 0.3.41

### Patch Changes

- 116160f: `/email-templates?kind=campaign&link=<https address>` opens "New campaign" at once, and the campaign it makes starts with a text block holding the address after whatever its start gave it (a form's "Send by e-mail"). Anything but an `https://` address of at most 2048 characters is dropped, and the address leaves the bar once it is used.
- 7ec093c: The rule editor draws what a step about a person needs: "To" is a pick of the people the rule's record reaches ("The Job's Main contact", or the record itself on a table of people), and says so when nobody is reached; a record input lists only the rows the add-on lets it pick, by the column it names them by; an input's own line shows under it; and a choice whose options each have a line is drawn as cards. In eight languages.
- Updated dependencies [f8d7a28]
- Updated dependencies [5ea797d]
- Updated dependencies [83455f3]
- Updated dependencies [82e26ee]
- Updated dependencies [7ec093c]
  - @adminium/add-on-contracts@0.3.41
  - @adminium/i18n@0.3.41
  - @adminium/widgets@0.3.41
  - @adminium/charts@0.3.41
  - @adminium/engine@0.3.41
  - @adminium/tokens@0.3.41
  - @adminium/ui@0.3.41

## 0.3.40

### Patch Changes

- 7b18ee9: The desktop app's first-run setup now tests a server database's connection string before it creates anything. Before, a string the database refused (a wrong password, or Supabase's pooler user written as `postgres.<ref>` instead of `adminium_rw.<ref>`) was saved anyway, setup went on to Generate, and the app opened on "No pages yet" with only a "Remote DB offline" chip to say something was wrong. Setup now stops at "Adminium could not connect to that database", with the database's own reason and a **Change the connection** button that goes back to the database step (past the account, which already exists) and from there straight on. On Supabase's pooler a refused login also says how the user must be written; Studio's connect wizard says so too. Setup also waits for the schema read to finish instead of moving on while it runs, shows it if it fails, and **Try again** reads the schema again rather than skipping ahead.
- 7b18ee9: The desktop first-run wizard's words no longer ride in every user's first load. Its 88 messages moved inside `common` from `desktop.setup.*` to the deferred `onboarding.desktopSetup.*` group, which loads with the wizard (the wizard waits for it before it draws, so it never flashes English). The entry chunk drops by about 1.6 KiB gz. Meta migration `0072_desktop_setup_words` re-files any rewording an admin saved under the old keys; the desktop app's cloud-sync warning names the new key.
- d6b6056: A stranger's answer to a live form is taken at `POST /x/forms/api/<slug>/answers`: the human check bound to the form, a trap field that answers "sent" and keeps nothing, the form's hourly cap, sixty answers an hour from one network address and five a day naming one e-mail address (a tripped cap says its real wait and tells the people the form tells, once an hour), and the forms vocabulary's own check. When the form names a table, the answer becomes a new row there only through the app's own `publicAccess` entry under the key `forms`: its writable columns, defaults, plain-text rule and limits apply, a link column is never filled from a question, and the row and the answer are written in one transaction. A ticked agreement either writes a yes to the consent log at once or waits for its click: a service mail (the new built-in `sign-up-confirm`, at most one a day to an address) links to `/m/c/<token>`, a page that changes nothing until its button is pressed, then writes the yes with `confirmed_at` and lifts the address from the do-not-email list; links last 30 days and a nightly sweep lets the rest go. Staff the form tells get a bell and an e-mail with the answers as plain text, web addresses never made links. No mail goes while the public address or the mail server is unset (`GET /api/v1/forms/mail` says which). A package that declares forms serves them only when Adminium vouches for its bytes, and the add-on's install check says so. The public API's create now runs through the same function. A new meta table, `adminium_form_marks` (0073), keeps what the caps count.
- c2de5ee: A form's file question takes files. Each file is sent the moment a stranger picks it (`POST /x/forms/api/<slug>/files`, the body the file, with a human check of its own) and kept unattached for two hours: its size capped by the question (the body is cut off past it), its content sniffed (never its name or type: images, PDF and plain text only, HEIC and SVG never), a picture kept without what the camera wrote beside it. The answer that names it attaches it, only for the same form and from the same network address. Staff who read the forms add-on's answers open it as a download (`GET /api/v1/forms/files/<id>`); nobody else, and no stranger. It goes with its answer, its form, or, unattached, two hours after it came.
  Two settings bound strangers' files: `publicUploads.quotaBytes` (2 GB of files kept) and `publicUploads.perAddressDaily` (30 files a day from one network address); past either an upload is refused and every Super Admin is told, once an hour. The files are kept in a new table, `adminium_public_uploads`, and as files of a new kind, `stranger`, which the files routes never serve.
- d292f8a: An outbox kind may name a consent purpose (`outbox.purposes`: `newsletter` or `surveys`). A marketing kind is judged by the consent log's answer for that purpose instead of the newsletter's; a service kind that names one still reaches the do-not-email list but skips a person whose latest answer for it is "no", when it is queued and again at the hand-over. A forms add-on with invitations may name the kinds whose template prints `{{survey_link}}` (`outbox.surveyLinks`, every producer reading the invitations table): Adminium fills it when the mail goes, with a one-use token for a named survey (the invitation keeps only its SHA-256 and when it stops, `invited_at` plus the survey's days), the open link for an anonymous one, and skips the mail with the reason when the invitation is answered or past its days, the survey is not live, or the server has no public address. Both words need Adminium 0.3.40.
  `GET /api/v1/add-ons/:key/forms/:id/summary` counts a form's answers (all of them, a page at a time) with the forms vocabulary's summary, plus how many were invited and answered, under the reader's grant on the answers table. The data kit offers it as `useFormSummary(formId)`, and `useFormTables()` lists the tables an app opens to forms (the kit's `via: 'forms'` hosts, with their writable columns and which are links); a page never reads those tables.
  A person's data now searches, downloads and erases every forms add-on's answers given by the address (a waiting sign-up included; the CSV writes each question under its label) and lists the invitations sent to it; erasing deletes the answers and empties the invitations' address and name. "How long we keep things" shows each forms add-on's answers row, read from its settings table's `answers_months`, and a nightly sweep deletes older answers.
- 2ef212d: A forms vocabulary at `@adminium/add-on-contracts/forms` (and in the package index): a form's definition (eleven question kinds, "show if" on an earlier answer, sections, a version of every text per form language, the agreement tick with its wording's version and purpose, the hidden source field, the ending) and its settings (what an answer becomes, who is told, the hourly cap and a harder check, a survey's named or anonymous mode). `parseForm` reads both and refuses with codes, not sentences; `checkAnswer` holds an answer to its form (only shown questions, each kind's own bounds, a hidden field from the page address alone, text NFC-normalised without control characters); `visibleQuestions` says what a visitor is shown; `summarise` counts results per choice, score and star, with the recommend score and the stars' average, across languages.
  The add-on block takes a `forms` word naming the add-on's tables, checked whole by `@adminium/manifest`, and add-ons have a new category, `marketing`, labelled in the add-on browser in all eight languages.
- 5c1cc31: "Your websites" on Privacy & public pages: the websites that may show a form in a frame, added several at once (every line checked as it is typed and again on save, all or none: one website per line, https, no path, not this server, not listed twice; at most 50) and removed one by one, each change in the audit log. A listed website only frames a form and talks to it: it feeds the form's `frame-ancestors` and the loader's origin check, never the public API's origins or the CORS list, and a save takes effect with no restart. The line check is published at `@adminium/add-on-contracts/forms/websites`. The page opens on "Can visitors reach your public pages?", the forms door's own answer, drawn in the same card shell as Payments' reach card. A host can now be mapped to the add-on pages with a home page: `/` goes to that page, the pages and the doors they lead to are served, and every dashboard path, `/apps`, `/ws` and the rest of `/api` are refused. An app whose only public entries open tables to forms no longer says on its settings page that it needs the public API.
- Updated dependencies [7b18ee9]
- Updated dependencies [7b18ee9]
- Updated dependencies [06d8ef7]
- Updated dependencies [0b9768c]
- Updated dependencies [d6b6056]
- Updated dependencies [c2de5ee]
- Updated dependencies [d292f8a]
- Updated dependencies [2ef212d]
- Updated dependencies [5c1cc31]
  - @adminium/i18n@0.3.40
  - @adminium/add-on-contracts@0.3.40
  - @adminium/charts@0.3.40
  - @adminium/widgets@0.3.40
  - @adminium/engine@0.3.40
  - @adminium/tokens@0.3.40
  - @adminium/ui@0.3.40

## 0.3.39

### Patch Changes

- e16e2ea: The Designer can make pictures with AI. The picture dialog has a fourth tab, **Make one**. It fills in the words from the spot or the sample row and makes 1 to 4 pictures with OpenAI, Google Gemini, an OpenAI-compatible server or Ollama, whichever service someone who manages AI settings chose. **Make one for each** makes a picture for each sample row, or one for each value of a column that its rows share. The Designer can also make pictures in the chat, with `make_pictures`, when the person asks. Each picture counts against a daily allowance: 20 per person, 100 for everybody and 8 per chat turn, set in Settings → AI, where 0 turns making off. A made picture is credited "Made with AI" with its service and model, and its words are kept in `CREDITS.json` but never shown on a page. `ADMINIUM_AI_GOOGLE_API_KEY` is a new picture-only key. Migration `0071_pictures_made` adds the counts. Every AI provider reply is now read with a size limit of 8 MB by default, so an outsized answer is refused instead of filling the server's memory.
- 141f417: Editing a dashboard now says that its cards show sample numbers. The edit canvas has always drawn every card from made-up data so you can arrange it, but nothing said so, and a dashboard that read 78 on the live page read 44,615 the moment you pressed Edit. The note under the title now reads "The cards show sample numbers while you edit. Your data comes back when you finish editing.", in all eight languages, for a personal layout and for the shared one.
- ee1ae7b: The password pages ask for the workspace's own minimum length (10 by default) rather than saying 8, so a 9-letter password is no longer accepted on the page and then refused when saved. This covers choosing a password from an invite or a reset, and changing it under Security. After choosing one, the sign-in screen says "Password saved" instead of greeting a new person with "Welcome back". A page you may not open says "This page is restricted", not "This dashboard is restricted". "Data exports" is no longer in the sidebar of someone who can export nothing; the session's bootstrap now carries `canExport`, worked out like `canImport`.
- 4f96422: Setting up is smoother. Pressing Continue right after pasting a connection string moves on once the string has been checked, instead of doing nothing until you press it a second time. If the check finds an Adminium already in that database, you stay on the step to choose what to do. The connect wizard that follows setup no longer asks again where Adminium keeps its own data: setup has just asked, so it goes from Tables to Enrich. A Postgres table nobody has analysed yet (a new Supabase project's) shows its row count rather than "—".
- Updated dependencies [0007d6b]
- Updated dependencies [e16e2ea]
- Updated dependencies [141f417]
- Updated dependencies [ee1ae7b]
- Updated dependencies [58ba7a9]
  - @adminium/widgets@0.3.39
  - @adminium/engine@0.3.39
  - @adminium/i18n@0.3.39
  - @adminium/charts@0.3.39
  - @adminium/add-on-contracts@0.3.39
  - @adminium/tokens@0.3.39
  - @adminium/ui@0.3.39

## 0.3.38

### Patch Changes

- 9a4c3ab: E-mail to contacts. An app can now declare which of its tables hold people (`people`: the address, the name, a consent column, an opt-out mark, the copies other tables keep), and a campaign can be sent to such a table, narrowed by a saved view, for a stated purpose (newsletter or surveys). Every marketing mail is checked when it is sent: it goes only to someone who agreed for that purpose, or, where the owner switched it on and the app offers a way to say no, to an existing customer; never to an address on the new do-not-email list. A consent log records every yes and no with who, when and how, and only grows; a first send asks staff to confirm, one person at a time, the people marked yes with no record of when they agreed. Marketing mail carries a locked footer with the postal address and a one-click unsubscribe; the public unsubscribe pages, and the bounce and spam notices from Amazon SES, Mailgun, SendGrid, Postmark and Brevo, put the address on the do-not-email list and mark the campaign's send log. A marketing send is refused before it starts, with the reason and a link to fix it, when the sender has no postal address, sends from a free-mail address, or its domain has no aligned DMARC; Studio's sender settings check DMARC, make a DKIM key, and set up the bounce notices. Campaigns pace themselves (at most 100 an hour by default), can be paused, resumed and stopped, and keep a send log with failures, a search and a CSV. A record of a declared people table shows its consent panel (Replied, Record consent, They said no), also as a kit part for an app's own page; an automation's e-mail step says whether it is marketing or service mail. A new Privacy page (Super Admin) sets the privacy notice address, finds everything kept about one person, downloads it as a .zip, and erases the person in place: their fields and declared copies are blanked, links stay whole, no rule fires, their name and address leave the audit log and the removed-row history, and their address stays stopped as a code only.
- Updated dependencies [9a4c3ab]
  - @adminium/widgets@0.3.38
  - @adminium/i18n@0.3.38
  - @adminium/engine@0.3.38
  - @adminium/charts@0.3.38
  - @adminium/add-on-contracts@0.3.38
  - @adminium/tokens@0.3.38
  - @adminium/ui@0.3.38

## 0.3.37

### Patch Changes

- Every page follows the reader's language when it arrives after the first paint. On a new browser some screens kept the browser's English under an Arabic menu until a reload; they now switch with the rest of the dashboard, and keep their state (an unsaved form, an open dialog) while doing so.
- 79bc56e: Generated boards, shift rotas, calendars, Gantt charts and roadmaps now look like their designs. A board card shows its link, owner, amount, date and priority, with summary figures above the columns and swimlanes when a table has a category or a team link. A rota shows each person's name, role and end time with an add-shift form. A calendar shows a colour legend and reads only the dates on screen. A Gantt chart has week and month views, grouped rows, progress bars and a today line. A roadmap groups its cards by quarter, with a year switcher. Columns named `start_on`, `due_on`, `starts_at` or `ends_at` now count as a start or end date. Generating the pages again changes some pages that were never edited (edited pages are left alone): a table with a start and end time and a percentage but no group link gets a calendar instead of a Gantt chart, under a new page id; a goals, features, epics, themes, objectives or bets table with a date column gets a roadmap in place of its status board, so dragging a card changes its date; and tables with columns such as `starts_at`/`ends_at` or `start_on`/`due_on` are now read as events.
- 9eb65ad: The first-run wizard knows when a database was connected before it opened (a project's `databases` in `adminium.config.ts`, or `ADMINIUM_SOURCE_URL`). `GET /setup/state` says so with `databaseConnected`, only while setup is open. The wizard then opens on "Create your account" as step 1 of 4, without asking what to build or for the database again, and its last screen says what is there: the database's tables and the pages generated from it, or that it could not be reached.
- Updated dependencies [79bc56e]
- Updated dependencies [07427b7]
- Updated dependencies [9eb65ad]
  - @adminium/widgets@0.3.37
  - @adminium/engine@0.3.37
  - @adminium/i18n@0.3.37
  - @adminium/charts@0.3.37
  - @adminium/add-on-contracts@0.3.37
  - @adminium/tokens@0.3.37
  - @adminium/ui@0.3.37

## 0.3.36

### Patch Changes

- 6af48a5: A role's update or delete reach may leave a listing out (`notThrough`, read from 0.3.36), so a helper listed on a deal reads the deal, its quotes and its visits and comments on them, but changes none of them and adds nothing under it, even a row that names her, while whoever covers for the owner and the owner change them as before, on every door; the role editor keeps the word through a save and says it in words. A reach that leaves a listing out is also judged by the parent for a new row whose link to it is a copy, and on a table that a listing reads too.
- Updated dependencies [6af48a5]
  - @adminium/i18n@0.3.36
  - @adminium/widgets@0.3.36
  - @adminium/charts@0.3.36
  - @adminium/engine@0.3.36
  - @adminium/add-on-contracts@0.3.36
  - @adminium/tokens@0.3.36
  - @adminium/ui@0.3.36

## 0.3.35

### Patch Changes

- c86b3c4: A role's update reach may say `notBy` a staff column of the row (or of a linked row), so a sales manager changes her team's targets but never her own, on every door, and a record page hides those buttons from her. A column may carry `changes` guards: it changes to some values only from others, only while another column holds a value, and only by (or never by) the person a staff column of the row or of a linked row names, judged on every write but history and refused by name. A rule whose step or e-mail names a code staff never see (`rules.code.hiddenFromStaff`) is refused when it is saved and by the validator, with the column named.
- cec1781: An add-on update whose new `appGrants` would let an app's role hold more of its tables lists each widened grant on its check and in Studio's update screen, and is refused with `ROLE_TABLES_WIDER` until it is allowed (`"roleTables": true`, on `/update` and `/upgrade` alike, and on an app's install or update that brings that release along). One save whose postings write or move the same row more than once now tells that row once, as it was before the save and as the save left it, so a rule on its change runs once.
- fe43d32: A table can ask for a removal's reason on every person's door (the delete route, a bulk delete, the add-on kit's `remove`), written into the audit entry with "no reason" on every other door, and can keep its removed rows readable through a row they linked to that the reader reads now (`removal: { reason, history }`).
  A column can keep its earlier values for the audit log alone (`history: "audit"`): record history, a removed row's history, a rule's `{{was.<column>}}` and a removal's live frame leave them out.
- b5eae20: A figure can be the `median` of a column on every engine, beside any other figure, and the earliest, latest and middle of a date column now answer the day itself.
  A route leg between two stops pinned to the same town says why it has no length (`why: "same-town"`), and the map's list says "both stops are pinned to the town; place them to measure".
  A summary's section can keep only the rows of this year, or of the last N days, by a date column on the business's calendar (`within`), and with `orEmpty` the rows whose date is empty count too.
- 19203c8: A board page can draw a toolbar (`config.board.toolbar`): the server's count and totals of every card the reader reaches, and a filter by the person a staff column names that narrows the cards, the columns' figures and the total alike; a card can show a second money line (`card.secondAmount`) and say what its days are (`card.daysSince.label`).
  A role's `readable` list now hides a link column it does not list, as any column, on every read: rows, records, exports, history, live frames, widget data, search and the assistant's schema; a count by such a link answers masked, and a document that lists rows by it is refused.
  The console's delete dialogs, for one row and in bulk, ask why a row is removed where its table takes a reason (`table.removal.reason`), and the assistant's delete proposal carries the person's reason.
- 0b2d274: An app update fills the copy, formula, total and balance columns it adds for the rows already there, and a row an undo brings back takes its copies again from the row it copies.
  A rule's notice is told in each reader's own language when the manifest gives its title and message in several, falling back to the rule's own words.
- 7fa7fec: An add-on's document can show a picture the row keeps, such as a drawn signature: a `picture` slot mapped to a file column of the document's own row is filled by Adminium with the file as a PNG or JPEG data URL and its size, only when the file is the row's own, a picture, within the column's size limit and read as the reader may read that row and column, and the add-on never reads the file store.
  An app's document of a kind its attached add-on does not draw yet no longer refuses the app's install or update: the document and its email attachment are left off, the install and update replies list it under `documents.waiting` (shown in the console), and it is made when the add-on is updated to a version that draws it.
- c328447: Money figures with no currency set no longer show a guessed "$". KPI tiles, chart labels, a chart's money figures in its data table, and the grouped summary table now show the plain number in the same shape (`48,210`, `12.50`, `1.3M`) until a currency is set on the widget, as table cells have since 0.3.33. A widget with a currency set looks the same as before, and the grouped summary table now takes its currency from the widget's format settings.
- Updated dependencies [cec1781]
- Updated dependencies [fe43d32]
- Updated dependencies [b5eae20]
- Updated dependencies [19203c8]
- Updated dependencies [0b2d274]
- Updated dependencies [7fa7fec]
- Updated dependencies [c328447]
  - @adminium/i18n@0.3.35
  - @adminium/add-on-contracts@0.3.35
  - @adminium/widgets@0.3.35
  - @adminium/engine@0.3.35
  - @adminium/ui@0.3.35
  - @adminium/charts@0.3.35
  - @adminium/tokens@0.3.35

## 0.3.34

### Patch Changes

- @adminium/add-on-contracts@0.3.34
  - @adminium/charts@0.3.34
  - @adminium/engine@0.3.34
  - @adminium/i18n@0.3.34
  - @adminium/tokens@0.3.34
  - @adminium/ui@0.3.34
  - @adminium/widgets@0.3.34

## 0.3.33

### Patch Changes

- abbb36a: Money kept in minor units reads right. A whole-number column named `*_cents`, or `*_minor` with a money word in the name (`amount_minor`, `price_minor_units`, `charge_minor` — a `version_minor` is not money), is shown divided by its currency's ISO 4217 digits — an `amount_cents` of 4900 is €49.00 on a euro row, ¥4,900 on a yen row, KWD 15.000 for 15000 fils and HUF 4,900.00 for 490000 fillér — in the list, the record page and board totals, and its form field is the plain number it holds. Every money cell takes its currency from the column's own currency when one is set, then the row's currency column (the money column's own `amount_currency`, then `currency` / `currency_code`), then the connection's. Pages already generated for an `amount_cents`-style column pick this up without being regenerated.
  
  **Changed:** a money cell on a connection with no currency set now shows the plain number (`1,234.50`) where it used to show US dollars (`$1,234.50`) by default. Set the connection's currency to get the symbol back. KPI cards and charts keep their own number-format setting and are unchanged.
- 9f6bff8: Payments, from the sandbox walks: a dispute that arrives before its payment is written down is kept and applied; a lost dispute is recorded as money returned (balance, Refund…, a notice) and a won one says so; a refund that settles a dispute is counted once, even when the dispute's close is the first event heard or both arrive at once (dispute events may say when the dispute opened, `PaymentDispute.openedAt`); a lost dispute later reported won is undone; moving the public address while no pay address is chosen raises the pay-address alarm; a refund refused for a missing permission fails at once; a checkout that cannot start fails at once instead of holding the record; the pay address defaults to the public address; the PayPal test payment uses its own way; payment notices go out in test mode, marked Test. Setup names the webhook cards' mode, shows PayPal events by name, lists the Stripe permissions as the Stripe form names them, says when no way to pay is switched on, and keeps a service's card while the address is unreachable. Every refund is its own line on a record's Payment panel. A status column's values are read the same way by the wizard and the server.
- Updated dependencies [f412250]
- Updated dependencies [abbb36a]
- Updated dependencies [9f6bff8]
  - @adminium/add-on-contracts@0.3.33
  - @adminium/engine@0.3.33
  - @adminium/widgets@0.3.33
  - @adminium/i18n@0.3.33
  - @adminium/charts@0.3.33
  - @adminium/tokens@0.3.33
  - @adminium/ui@0.3.33

## 0.3.32

### Patch Changes

- 5adafea: The Designer's Pictures dialog can always be opened again: a "Pictures · N to fill" button now sits in the build page's top bar, also after a picture was applied (it used to disappear after one Apply). A picture search that finds nothing is tried again with fewer words. The desktop app now carries the Designer's skills and its ten built-in styles: before, its Designer worked without them and its Style list was empty.
- b1928be: The Designer's picture dialog can search Pixabay too, beside Openverse, Pexels and Unsplash, when the project's `.env` (or the desktop app) has a `PIXABAY_API_KEY`. A Pixabay picture has its own badge, "Pixabay licence" (the Pixabay Content License): no credit is needed, and it is copied into the app like a Pexels or Openverse picture. As Pixabay's rules ask, the same search on Pixabay within a day shows the results kept from the first time and does not count against the key's 100 searches a minute, and the dialog now says which site the pictures come from ("Pictures from Pixabay") under every search's results.
- a2f57e4: The desktop app's menu now says "Adminium" instead of "@adminium/desktop" (in "Hide" and "Quit", for example). Its data and logs stay in the same folders, so nothing moves. "About Adminium" now works on the Start screen and in an open project: it shows the version and offers "Check for Updates…". On macOS, "Check for Updates…" has moved from Help to the Adminium menu, under About. A check started from the menu always gets an answer: you're up to date, an update to download and install, or the check failed. The menu and these dialogs now follow the app's language on the Start screen too, where they used to stay in English.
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
  - @adminium/widgets@0.3.32
  - @adminium/charts@0.3.32
  - @adminium/engine@0.3.32
  - @adminium/tokens@0.3.32
  - @adminium/ui@0.3.32

## 0.3.31

### Patch Changes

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
- 348173e: "Start with an app" in Adminium Designer now shows each app's real screenshot instead of a placeholder, with a link to the app's demo on adminium.dev (or to its page there when it has no demo). The server fetches the screenshot from adminium.dev, keeps it, and serves it to the page. It does this only while the online app list is on, and it fetches only addresses on adminium.dev under `/shots/` or `/covers/`. If a picture cannot be loaded, the card falls back to the app's icon.
- Updated dependencies [2922278]
- Updated dependencies [1247c3d]
- Updated dependencies [74f260e]
- Updated dependencies [348173e]
  - @adminium/widgets@0.3.31
  - @adminium/i18n@0.3.31
  - @adminium/engine@0.3.31
  - @adminium/charts@0.3.31
  - @adminium/add-on-contracts@0.3.31
  - @adminium/tokens@0.3.31
  - @adminium/ui@0.3.31

## 0.3.30

### Patch Changes

- @adminium/add-on-contracts@0.3.30
  - @adminium/charts@0.3.30
  - @adminium/engine@0.3.30
  - @adminium/i18n@0.3.30
  - @adminium/tokens@0.3.30
  - @adminium/ui@0.3.30
  - @adminium/widgets@0.3.30

## 0.3.29

### Patch Changes

- de58e95: "Add a model" loads the models by itself once a key is pasted (Ollama's at once), and has a "Load models" button beside the Model field, which is now a searchable list. Ollama starts on a model that runs on this machine; a `:cloud` model the account has no plan or credit for says so instead of reading as a failed connection, and a model the server refuses tools for reads as one that cannot build.
- 1994755: The Designer takes a Markdown file (`.md`, up to 200 KB) with a message. A `DESIGN.md` that describes a design system (colours, fonts, spacing, corners, do and don't) becomes the design of the app's own screens: the theme is set from it, the brief is written from it, and it stays with the session. Any other document is read as part of what you ask for.
- 2660b70: The Files page shows what a file looks like: a picture, a PDF, a video or the start of a text file in its tile and in the drawer, where the browser can show it safely (a text file is shown as its words, never run). In the page editor, a column's settings that need room (a file column's block, the switches for how a value is shown) now take the row's whole width, and a new file column's block starts with its picture shown.
- @adminium/add-on-contracts@0.3.29
  - @adminium/charts@0.3.29
  - @adminium/engine@0.3.29
  - @adminium/i18n@0.3.29
  - @adminium/tokens@0.3.29
  - @adminium/ui@0.3.29
  - @adminium/widgets@0.3.29

## 0.3.28

### Patch Changes

- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- 68829fc: A rule's new row can take a value from the app's settings row and a day so many days on, a link can be held to the row written, and a rule's notices and mails carry only what each reader reads.
  
  - A `record.create` or `record.update` value may be `{ "setting": { "table", "column" } }`, read from the settings row as the rule reads the connection (a private table, a secret or personal column are refused; a staff column is filled only with somebody who signs in, else left empty and said in the run's log), or `{ "daysAfter": { "column" or "now", "days", "setting"?, "at"? } }`, a day so many days on, on the business's calendar. Words `automations.settingValue` and `automations.daysAfter`, Adminium 0.3.28.
  - `linkable.same` compares a column of the row a link names with a column of the row being written, or of the row a link of it names: a site visit's contact must work for the visit's deal's company. Judged also when a change moves the deal; refused `422` `not-allowed`, naming nothing of either row.
  - A row an earlier step of a run made (`{{steps.<name>.<column>}}`) reaches each person told or mailed as that person reads it: nothing of it for somebody who does not read its table or reach the row, nothing of a column they are not shown.
  - A mail to an address a column holds no longer fills the record's secret columns (by name, under `record.`, or written as a date or an amount). No mail carries a secret column.
- 68829fc: An add-on now says how far an app's role may go on each of its tables (`requiredSchema.tables[].appGrants`): which actions, and which columns it may read, change or fill in, or which never. What an app's `roles[].tables` asks past it is left out and named (`narrowed`, `skipped: "ceiling"` or `"not-offered"`), and a grant on such a table always carries its column lists. An add-on that says nothing is held by its own shape, as before. The install check lists each role's hold on an add-on's tables with its columns, under the add-on's row. An app update whose roles would hold more of an add-on's tables than the running version is refused with `ROLE_TABLES_WIDER` until it is sent with `"roleTables": true`; Studio's update check shows what is new, and Update sends it.
- e54570c: An app can now shape its own section of the sidebar, and say where its records open. A page with `"offRail": true` in its `nav` is kept off the sidebar: it still opens by its address and is still found by search, the command palette and the assistant, for whoever may view it. `navLinks` adds entries that are not pages: a screen of the app's staff side, the dashboard's Automations or Emails showing only what the app brought (`/automations?app=<key>`, `/email-templates?app=<key>`), or the app's own settings. Each is listed only to somebody who can open it. And `records` on the staff side says where a table's record opens there (`{ "deals": "/deals/{id}" }`): a notice, the button of its email and a search hit then open the app's own screen for somebody whose role opens the staff side, and the dashboard's record page for everybody else. Somebody who is signed out is sent to sign in and brought back. A rule's notice email now carries a full address (the mapped staff host, else the server's public address) where it used to carry a bare path. The address sign-in hands back to is checked more strictly: a path of the same address only, and never `/\host`. All three words need Adminium 0.3.28.
- 96d2faf: A board page can take its columns from a table. `config.board` on a `page-board` names the column a card is placed by and, with `columnsFrom`, the table whose rows are the board's columns: every row of it in its own order, a row with no card too, so a team adds, renames and reorders its stages with no update of the app. Without `columnsFrom` the column is an enum of the app's choosing, whatever its values. Each column's header shows the count the server made of its cards, and up to two `totals` (a sum or an average of a number or money column, money in the install's currency), over the rows the person may read; the count is no longer the number of cards listed, which stops at 200. A drop that is refused puts the card back and now says why, on the board and aloud, in the server's words: on every board, an enum board included. A link that holds a number places its card (it landed on no column before). The kit's `Board` takes a `count` and a `total` for a column and shows a rejected move's message, and `useRecords` takes `measures` to read such counts and sums with the rows. A board may be of some of its table's rows: `config.board.only` names one to three columns and the value, or the values, each must hold (`"only": { "state": "open" }` is a pipeline of the open deals), and the cards listed and each column's count and totals are of those rows alike. For that a read-time measure (`compute`) takes a `where`, up to three `{ column, in: [values] }` on the table it folds, all of which must hold; a measure whose `where` names a column the reader may not read answers `null` with the `_masked` marker, as a measure over a table they may not read does. The kit's `useRecords` measures take the same `where`. Needs Adminium 0.3.28.
- 33e06bb: A board page says more. Its page's `config.board` may give each heading a badge read from the column's own row (`columnsFrom.badge`: a stage's odds), a card the name of a linked row, a person by name, an amount, the days since a date as the server counts them and a day (`card`), and the board one sentence above its columns (`note`). A heading with two totals shows both in full. A chart grouped by a staff column, and a list that asks (`people`), call a person by name and never by id, by the people list's rule; somebody it does not name is "Unnamed person". A dashboard card may be a whole team's figures (`"kind": "team-figures"`): counts and sums a person, a target and its cover, answered only to somebody no row limit holds on the tables it reads; anybody else is told the figure is the whole team's and is shown none.
- c29f6e6: An app's console and its e-mails say more, in the reader's language and money:
  
  - An app's e-mail may name the person a staff column names: `{{visit.rep_id.name}}`, `{{was.rep_id.name}}` and `{{row.rep_id.name}}` are that person's name as the people list gives it, and nothing else of them. Somebody suspended, only invited or removed reads empty.
  - A dashboard card may belong to a part of its app (`"module"` on its layout entry): it is not drawn while that part is off, and a layout saved meanwhile keeps it. An install that leaves a part out leaves out its cards, and any card over one of its tables, so the page stays whole.
  - A table card's column headings may come in other languages (`columns[].labels`).
  - A page link may open one screen of the app's own staff side: `"@staff/approvals"`. The path stays inside the side.
  - A column an app declares as money (`"semantic": "money"`, a `money` column or `"scale": "currency"`) is money on a board's headings and cards and in a chart's "Show data" table, whatever it is called; a chart's table writes a sum of any money column in the card's currency.
  - Several changes of one row within one second (MySQL keeps whole seconds) are each their own run of a rule, as on the other engines; the oldest of three quick stage moves is no longer lost.
- c29f6e6: A column may now hold files a signed-in person uploads for it: `"rules": { "file": { "accept": ["png"], "maxBytes": 524288 } }` on a text column keeps one (a customer's signature), and with `"maxCount": 6` on a json column a list (a job's photos). The upload takes only the column's kinds and size, judged by the file's bytes, and keeps a picture without the place it was taken or the device. A save may name only a file its writer uploaded and no record holds yet: another record's file, a colleague's upload, or a picture sent unclean through another door is refused `422` (`file-not-here`, `file-type`, `file-too-large`, `too-many-files`), and an import, a rule or the public API names none. A file a record keeps is read with the record and changed only through it (`409 FILE_HELD` on the file routes). The kit gains a signature pad (`signature`) and a photo field (`photos`) for an app's own screens, and somebody whose role opens only an app's screens may now upload, read back and throw away such files. A create sent again under its retry key is now answered with the row the first made before anything of it is judged or hooked again.
- 8bc1e22: A file named in a column that holds files is judged on every way of saving a row: a bulk edit, a save through a table's own rules, a child row and the public API now refuse another record's file, somebody else's upload, a picture not yet cleaned and a file of another kind, as a single save always did. An app update that drops a limit on which rows or which values its role may reach in an add-on's table now counts as giving that role more, and waits for the owner's yes. A link to one screen of an app's own side served by the same server opens it, and one whose address would lead off the server draws no link.
- a420ab7: Handing a person's rows to somebody else is narrowed. It happens only as the person is suspended or removed (`DELETE /users/:id?handTo=<id>`, or the hand-over route for a suspended person), so the server moves no row for a removal it then refuses. Only the columns that decide whose a row is move; a column that records who approved or made a row keeps its name. The taker must be active and hold a role that reads every table concerned. A Super Admin's rows are a Super Admin's to hand on. Each table gets its own audit entry. A database's rows move in one transaction and the reply says what really moved, and which database could be counted and not written. Rows of private tables are said to exist and are never counted or named.
- 3afa60e: The menu offers **Import data** only to somebody who can bring a file in to at least one table. The session bootstrap says so in a new field, `canImport`: true for a Super Admin, and for a role that holds the import on a table (by name or by a wildcard) of a connection that is neither paused nor read-only; a table of a part of an app that is switched off does not count. It is a hint for the menu: the page still opens by its address, and the import itself is judged for the table chosen, as before.
- 96d2faf: The import wizard takes rows pasted from a spreadsheet (tabs, semicolons, with or without a row of names), matches lines on a column so a row that is already in the table is left as it is (`skip`) or updated, and shows what will happen to each line before it runs: new, already here, or refused with its reason (`GET /imports/:id/preview`). For somebody held to some rows, a line that matches a row they do not reach is refused as `ALREADY_EXISTS` rather than failing in the database. The kit's `ImportWizard` gains `matchOn`.
- 0c63050: A card on the kit's board can carry actions of its own: `actions` on a card and `onAction` on the board give it a small "more" button, after the card in the Tab order, that opens them as a menu (arrows, Enter or space, Escape back to the button). The button is no part of the card, so it never starts a drag, and the menu is not cut off by a long column. With `onOpen`, Shift+Enter now opens a card that Enter picks up, and a screen reader is told so. A column can carry a `badge` after its heading. A card's "draggable card" is now said in the reader's language, on the dashboard's own boards too.
- caa5f1c: The board can be mounted on an app's own staff screen: `mount('board', element, props)`. The screen gives columns and cards as plain data and saves a move in `onMove`; a save it answers `{ refused }` (or rejects) puts the card back and says the reason on the board and to a screen reader. Cards move by mouse or by keyboard, right to left where the language is, and the columns scroll sideways inside the board on a narrow screen. A card can carry a subtitle, a figure, plain and labelled lines, a tag, an owner and a reference, all as text the app has written. The kit's styles need no Tailwind on the app's page and style nothing outside the kit's own wrapper. `kit.styles` in the staff side's `surface-config.json` is now a list of every sheet of the kit (it was one name or `null`).
- d6b1b5f: The import wizard can be mounted on an app's own staff screen: `mount('import', element, props)`. The screen names the table (or a few to pick from), its columns and which of them no two rows share, the modes this person is allowed and the config's `csrfToken`; the part pastes or uploads, maps, shows what each line would do, runs, and tells the screen what the import did. It is the dashboard's own wizard, now one component with two hosts, and it reads nothing of the dashboard. Somebody whose role opens only an app's screens may use the routes of one import, each of which still asks the table's own rights. The wizard now says in words when the right to update is missing, when a paste is too large and when a run is refused, and no longer shows "failed" for a moment before an import's first answer. The words of the setup checklist, the audit log, the desktop app's capabilities card and the command palette are fetched with their screens instead of with the first paint.
- 64ab81f: The project UI kit (`@adminiumjs/adminium/ui`) gains four parts: `TextArea`, and three that are loaded when first drawn — `Board` (cards in columns, moved by drag or by the keyboard, put back when the save fails), `ImportWizard` (the import wizard for one table) and `MapView` (pins with a list beside them).
- 79940bf: The map can be mounted on an app's own staff screen: `mount('map', element, props)`. The screen gives pins and areas as plain data and the `maps` of its side's config; it hears a pick in `onSelect` and saves a dragged pin in `onMovePin`, and a save it answers `{ refused }` (or rejects) puts the pin back and says the reason above the map and to a screen reader. With maps switched off the part shows its list and asks nothing of the map server; when that server cannot be reached it shows the list and says so. A route's legs come from a function the screen gives (`POST /api/v1/geo/route`), and `update` leaves the person's view, the picked pin and a pin being dragged as they were. The map's sheet holds the map library's own styles under the kit's wrapper, so nothing outside it is styled. The dashboard's two-factor step is now fetched when it is needed instead of with the first paint.
- bbd6da0: An app's own staff screen can draw one of Adminium's larger parts without bundling it. The server serves the parts as files of its own under `/assets/kit/`, and the staff side's `surface-config.json` names the one to import (`kit.entry`, with the contract's number) beside `maps` (whether maps are on, and where from). A screen imports that file and calls `mount(part, element, props)`, which answers `{ update, unmount }`; the part is drawn by Adminium's own React, in the person's language, with styles held inside its own wrapper. The mention text area is the first part: it stores a person as `@[Name](usr_…)`, as the dashboard's box does. Someone whose roles open only an app's screens gets a plain text box there, since they may not read the people list.
- 723027b: A foreign key may now name only a row that meets some conditions: `"rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } }` keeps a quote line to price-list lines still offered. A new row, or a change that moves the link, naming a row that does not meet them is refused `422` with the field's code `not-allowed`, for everybody and on every door (a form, a bulk edit, an action, an automation, an import, the public API); a row already naming one retired since keeps it while its other columns change. An operator can set the same rule in Studio. Studio's save also keeps the staff, mention, place and area rules an app installs with their own column again: before, a save on a connection holding them was refused.
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.
- 64ab81f: An app can be made of parts its owner switches on and off (`modules`, with `"module"` on a table, a page, a rule, a document, an email producer and a public entry, and `"modules"` on a role). A part that is off has no pages, starts no rule, draws no document, queues no email, closes its public entries, and its roles hold nothing on its tables; its records stay, a role of another part that is granted them goes on reading them, and nobody writes them. The app's settings page has a **Parts** card whose switches ask first (off lists what is open in the part; on says nothing is caught up), and the install check has a tick per part. A part built on an add-on the app only suggests is left out of an install without that add-on and put in when the add-on is connected, so such a table no longer makes its add-on required. A role's name can be given in several languages (`names`). An app that shows maps (`"maps": true`) makes its install ask, once for the whole install, whether maps are shown.
- 68829fc: The console's people screens and two switches a person keeps on their notification settings.
  
  - **People and Teams.** The user list is called People, and has a Teams column (which teams each person is in, and which they lead). Teams is a page of its own beside it: a table of each team, its lead and its members, and a side sheet that holds a team's name, members and leads as a draft until "Save team".
  - **Suspend asks "Hand their rows to…"**, as Remove does: the rows are listed by table, and the person who takes them is named in the same call that suspends, so a refused suspension moves nothing. "Nobody for now" leaves them where they are; a suspended person's row has "Hand on rows" for later.
  - **Which rows a role reaches** speaks in the design's sentences ("Only rows of Deals where Owner is this person.") with the three choices "All rows · Their team's · Their own". A table reached through its parent is described like any other, not as "Follows".
  - **Quiet hours and Summaries are two cards**, each with a switch the server keeps (`quietOn`, `summariesOn` on `/api/v1/me/notification-schedule`, migration 0059). Quiet hours switched off hold nothing and keep their hours; summaries switched off are "not me": no rule makes this person one, a summary already waiting is not sent, and their day and time are kept. A summary they ask for themselves is still sent. A write that leaves a switch out leaves it as it was. The cards say that quiet hours hold only the e-mail.
  - The words of `/account` and `/account/preferences` now load with those screens, not with the first paint, which makes room for the rail's two new entries.
- 6a447d1: A role's row limits are stored only where they hold. Saving a role refuses a limit for an action the table's own grant does not give, a limit on a table that is not there, is private or does not say whose its rows are, an "only while" on a column that is hidden or missing, and a save that would take a limited table's own grant away while a wider grant still gives it. The preview of how many rows a person would reach is answered only to somebody who reads the table. The Rows dialog no longer gives a role back an action it lost, saves against the grants as they are now, and keeps an app's "only while" when "Every row" is chosen. A live list no longer drops a row when a file is attached to it: a row handed to a colleague arrives marked, and only the mark lets go of it.
- dba5e78: An app's sample data can bring its own people and teams (`sampleData.people`, `sampleData.teams`, and `{"@person": "<key>"}` in a sample row). They are staff marked as sample people: they cannot sign in, are never mailed, and go when the sample data is removed.
- 38a6381: A role's read, update or delete of a table may name several reaches, any one of them enough: an account manager reads every won deal, and an open deal only while he is listed on it (`"rows": { "read": [{ "reach": "all", "while": { "column": "state", "in": ["won"] } }, { "reach": "own" }] }`). Each reach is its own whole test, as two roles' are. A listing a table is read `through` may count only while a column of it holds some values, or is empty (`"while": { "column": "ended_on", "isNull": true }`): a member row whose end is filled in lists nobody, at once, on every read, and a dashboard figure kept for a moment is dropped when the listing changes. A row hung under its parent (a deal's comment) is hung only under a parent the writer's own reach of that table reaches: the account manager comments on a deal he is on, and on no other won deal he reads (403, reason `parent-not-theirs`). The role editor shows several reaches in words, keeps them through a save, and says when a listing counts. Both words need Adminium 0.3.28.
- 10ecd5c: A rule can tell the people a table lists against its record: `"to": { "listed": "deal_members" }` on a notice, `"to": { "kind": "listed", "table": "deal_members" }` on an e-mail (one each), from an app's manifest or the rule editor. Only those listed who can sign in and open the record when the step runs are told; a suspended or sample person, somebody whose role does not reach the row, and a cover outside its dates are passed over. The install check's Parts card now draws a part that waits for an add-on under that add-on, names the roles the ticks leave with nothing to open, and says what the install will make (tables, roles, rules) worked out from the ticks; the app page's Parts card draws its parts under their add-ons and names the roles left with nothing.
- 64ab81f: Rules can tell the person a record belongs to: a notice or an email to a staff column of the record (or of a row it links to), once for each spell a row meets the conditions, a summary for each person of their own rows, and a row one step makes read by the steps after it. Each person can set quiet hours and when their summaries are sent; an urgent notice is not held.
- 96d2faf: The map is drawn by MapLibre from the install's map server, in the light or dark style, and Leaflet and the CARTO tiles are gone: the server's address reaches a signed-in page with the session and is written nowhere in the build. A map is never a blank frame: when the map server cannot be reached the list of places is shown under "The map could not be reached. Here is the list.", and with maps switched off (Settings → Maps, the operator, or the desktop app) the list is shown under "Maps are switched off", with no map code fetched and nothing asked outside. `MapView` also draws pins known only by their town (hollow, "by town", spread in a ring when several share one), a pin dragged to the exact spot (`onPlace`), areas and the drawing of one (`areas`, `onAreaChange`), and a route with each leg's length (`route`, `units`: "about" for a straight line, "unknown" where there is none). A record's place column gets a field of its own (type a town, paste coordinates or a map link, "Where I am", or drag the pin) and an area column the drawing of the shape; a list shows a place by its name and an area by its point count. Settings → Maps has the two switches and says which server learns what.
- 5b917c8: The map draws what a territory screen and a route screen need. An area's name is written on it, where the area is large enough on screen to hold it. A pin or an area can take one of eight colours by number (`colour`), each with an outline of its own so they are told apart without colour, and a pin can say what its colour stands for (`group`). The app can say which pin or area is picked (`selected`, `selectedArea`) and the map goes to it, without flying for somebody who asked for less motion. An app that draws the list itself names it (`hostList`) and the map leaves its own out, only while that list is in the page. A row with no place yet is put on the map by a click, or by Enter under the cross at the map's middle (`placing`, `onPlacePin`); a refused save takes the pin away and says why. "The map could not be reached" has "Try again", in the dashboard too, and so has a route whose legs did not come. A route's legs say their drive time where the routing server gave one, and the whole way is under the list when every leg has a length. On a desk the picked place has "Open on OpenStreetMap (new tab)", a plain link that carries the position and nothing else; a phone keeps "Open in my maps app".
- 1408627: "Their own rows" now says by which way. The columns that decide whose a row is are changed only by somebody the stored row names in one of them, or who leads that person: a helper listed on a row, a cover, or the owner of its parent works on the row and can no longer take it or give it away (403, `not-theirs-to-give`), the hand-over button included. A role's row reach gains `by`: of the rows the person reaches, only the ones a staff column of the table names them in, so an app can let everybody on a deal read its notes and each change only their own. The Rows dialog shows the narrowing and keeps it.
- dba5e78: A role can be held to some rows of a table: a person's own, their team's, the ones nobody owns yet, and only while a column holds a value. A table says whose its rows are by a staff column, a listing in another table (which may have dates), or its parent (`belongs`); a role's `limits` say which rows its read, update and delete reach (`rows`); a table marked `private` is read by its own people and by nothing else. Roles & permissions has a **Rows** dialog per role that says each limit in words and counts what a chosen person would see; Settings → Team has **Teams**, whose leads reach their members' rows; deleting an account for good first hands the rows that name the person to somebody else.
- Updated dependencies [96d2faf]
- Updated dependencies [68829fc]
- Updated dependencies [e54570c]
- Updated dependencies [96d2faf]
- Updated dependencies [33e06bb]
- Updated dependencies [c29f6e6]
- Updated dependencies [c29f6e6]
- Updated dependencies [96d2faf]
- Updated dependencies [0c63050]
- Updated dependencies [d6b1b5f]
- Updated dependencies [64ab81f]
- Updated dependencies [79940bf]
- Updated dependencies [64ab81f]
- Updated dependencies [68829fc]
- Updated dependencies [6a447d1]
- Updated dependencies [e54570c]
- Updated dependencies [10ecd5c]
- Updated dependencies [64ab81f]
- Updated dependencies [96d2faf]
- Updated dependencies [5b917c8]
  - @adminium/widgets@0.3.28
  - @adminium/add-on-contracts@0.3.28
  - @adminium/i18n@0.3.28
  - @adminium/engine@0.3.28
  - @adminium/ui@0.3.28
  - @adminium/charts@0.3.28
  - @adminium/tokens@0.3.28

## 0.3.27

### Patch Changes

- 0c42349: The Designer's Code tab can be searched. Ctrl+F (Cmd+F on a Mac) looks for words in the open file: every place is marked, the bar says which one you are on, and Enter goes to the next. The field above the file list looks in every file you can open there, and lists each place by file and line; choosing one opens the file at that line. Both can match case and whole words.
- 0c42349: The Designer has an effort menu beside the model's own, for a model that takes the setting: it lists the levels that model takes, and a model that takes none shows no menu. The Designer can put pictures you attached into the app it builds, as a file of the app or on a sample row. In a table, a column that shows a linked row's name starts at the same edge as other words; it was set at the far edge, as a number is.
- 0c42349: The Designer's preview has a "Pick an element" button on an app's staff and customer sides. Click it, then click any part of the page: the element shows as a chip above the message box, and the message you send is about that element. The Designer is told its tag and classes, the words it shows, what it sits in and how large it is drawn, and looks for the code that draws it. Esc stops picking.
- 0c42349: The Designer's preview has a "Take a picture of a part of the page" button on an app's staff and customer sides. Click it, then drag over the part you mean: the picture is attached to your next message, so you can say what is wrong in it before you send. The page in the preview draws the picture itself, so nothing is asked of your screen. Esc stops the drag.
- Updated dependencies [0c42349]
  - @adminium/widgets@0.3.27
  - @adminium/engine@0.3.27
  - @adminium/add-on-contracts@0.3.27
  - @adminium/charts@0.3.27
  - @adminium/i18n@0.3.27
  - @adminium/tokens@0.3.27
  - @adminium/ui@0.3.27

## 0.3.26

### Patch Changes

- 4f48542: OpenAI's current models work again. The Designer's requests with tools were refused by every OpenAI model that reasons (`gpt-6-luna` and its family); it now asks with the model's reasoning off, which is how OpenAI's Chat Completions address takes tools from such a model. The assistant and schema enrichment were refused too (`max_tokens`, then temperature 0): they now send `max_completion_tokens`, and keep temperature 0 by switching the reasoning off where a model asks for that. OpenAI-compatible servers are sent what they were sent before.
  
  The model lists shown before a provider answers are the current ones (Claude Sonnet 5.5, Haiku 5.5, Opus 5.5, Fable 5.1; GPT-6.1 Sol, GPT-6 Luna, GPT-6 Astra), and OpenAI's list no longer offers its models that do not chat (speech, live audio, pictures, search). Both were tried through the Designer on real requests: see "Models tried" in the Designer's guide.
- c211312: An app can have a phone app for its customers: a third side, `mobile`, an Expo (React Native) project in `apps/<key>/mobile/`. `adminium app new <key> --mobile` writes one, and the Designer's "what to build" menu has **Mobile**. Adding one installs Expo's packages (about 350 MB), and a person is asked first; `adminium app approve-build` gives that yes for a phone side that came from elsewhere.
  
  In the Designer the preview has a **Phone app** side: the app in a phone's frame, built for the web by Expo. **Open on a phone** shows a code that a phone with Expo Go, on the same network, scans to run the real app against this computer's data. Nothing is sent to anyone else, and the Designer itself stays on this computer. A phone side is a preview of a project being designed or developed: `adminium start`, a packed app and an installed app never serve it.
  
  An app with a phone side gets an **app key** (`adm_app_…`) beside its customer key when it is installed. It reaches what the customer key reaches, needs no `Origin`, and is refused from a browser. Studio's API keys page lists it as "PHONE APP"; an update that adds a phone side asks before making it. A server key is now also refused when a request carries `Sec-Fetch-Dest`.
  
  New skill for coding agents: `adminium-mobile`.
- Updated dependencies [c211312]
  - @adminium/i18n@0.3.26
  - @adminium/charts@0.3.26
  - @adminium/widgets@0.3.26
  - @adminium/engine@0.3.26
  - @adminium/add-on-contracts@0.3.26
  - @adminium/tokens@0.3.26
  - @adminium/ui@0.3.26

## 0.3.25

### Patch Changes

- The desktop app builds apps. It opens on a first screen with four choices: build an app by describing it (Adminium Designer on your own computer, with the Node, npm and, when you ask for it, the git it needs carried by the app), open a folder that holds a project, connect to another Adminium, or use your own database as before. A project is a folder: its apps, its data and its key. A folder somebody sent you is opened only after you agree to run it, and the app says what it found in it: its data, its key, the accounts it came with, an older Adminium, missing packages.
  
  A project is built or shared, never both. Shared, it is on your network with the Designer off: the app shows the addresses and a QR code, keeps the port, and keeps the computer awake. Before the first share you choose an email address and a password, which other devices sign in with. On your own computer the app goes on signing you in as the project's owner. A shared project answers only to your computer's own names and addresses on its port, and refuses any other.
  
  Model keys you add in the app are kept by the app, in the system's key store where there is one, and never written into a project. "Export this project" makes one ZIP, with the data and the key or with the apps only.
  
  The Windows installer carries the same app and is not code-signed.
- Updated dependencies
  - @adminium/i18n@0.3.25
  - @adminium/charts@0.3.25
  - @adminium/widgets@0.3.25
  - @adminium/engine@0.3.25
  - @adminium/add-on-contracts@0.3.25
  - @adminium/tokens@0.3.25
  - @adminium/ui@0.3.25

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
  - @adminium/i18n@0.3.24
  - @adminium/charts@0.3.24
  - @adminium/widgets@0.3.24
  - @adminium/engine@0.3.24
  - @adminium/add-on-contracts@0.3.24
  - @adminium/tokens@0.3.24
  - @adminium/ui@0.3.24

## 0.3.23

### Patch Changes

- 9c6280a: A variable that nothing fills, and that has no backup, now stops an email where a person is there to put it right. A campaign that reads one cannot be sent: the send form names it, and so does the assistant's card. A rule's Test fails at the email step and names it. A rule that runs on its own still sends the email with the variable as written and says which one under the step, as before.
  
  A campaign made from a starter that reads its own variables (an order number, a tracking link) is refused until those have a backup or are taken out: such a campaign used to reach every recipient with `{{order_number}}` in it.
- Updated dependencies [9c6280a]
  - @adminium/i18n@0.3.23
  - @adminium/charts@0.3.23
  - @adminium/widgets@0.3.23
  - @adminium/engine@0.3.23
  - @adminium/add-on-contracts@0.3.23
  - @adminium/tokens@0.3.23
  - @adminium/ui@0.3.23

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
  - @adminium/i18n@0.3.22
  - @adminium/widgets@0.3.22
  - @adminium/ui@0.3.22
  - @adminium/add-on-contracts@0.3.22
  - @adminium/charts@0.3.22
  - @adminium/engine@0.3.22
  - @adminium/tokens@0.3.22

## 0.3.21

### Patch Changes

- ffedb61: Sample data ticked at an app's install now also loads the sample data of the add-ons that install put in, after the app's own. Before, an add-on's sample was a second step under Add-ons that nothing on the install screen mentioned, and the app's rows that point at it (a clinic's kits, for one) stayed out until then. An add-on that was already installed is left as it is, and the install screen says so. `POST /apps/:key/sample-data` takes an optional `addOns` list for this; it refuses an add-on the app does not name.
- 05654cb: The Designer's build page has two bars instead of three. The preview has an address bar: it shows the page each side is on, lists the pages of that side, and takes a typed path. The preview is kept while another tab shows, and a reload, a build and a change of side come back to the page you were on. As the window narrows the bar folds, the chat gives up its width, and under about 1,100 pixels the chat and the work area become two views.
- efec265: Adminium Designer: a Code tab on the build page. It lists the files of the app that can be changed by hand (the screens' source, the dashboard's pages, the design brief, the look and the app's name) and opens them in an editor with line numbers and syntax colours. "Save" keeps every edited file in one version, applies the app, and the Designer is told of the change on its next turn. While the Designer works the files can be read and not changed. A save that does not apply says why and offers to put the files back. The editor is loaded when the tab is first opened.
- Updated dependencies [ffedb61]
- Updated dependencies [05654cb]
- Updated dependencies [efec265]
  - @adminium/i18n@0.3.21
  - @adminium/tokens@0.3.21
  - @adminium/charts@0.3.21
  - @adminium/widgets@0.3.21
  - @adminium/ui@0.3.21
  - @adminium/engine@0.3.21
  - @adminium/add-on-contracts@0.3.21

## 0.3.20

### Patch Changes

- Updated dependencies [e663535]
  - @adminium/engine@0.3.20
  - @adminium/add-on-contracts@0.3.20
  - @adminium/charts@0.3.20
  - @adminium/i18n@0.3.20
  - @adminium/tokens@0.3.20
  - @adminium/ui@0.3.20
  - @adminium/widgets@0.3.20

## 0.3.19

### Patch Changes

- 5cfc90d: An app update gives a column its foreign key when the app now declares it `fk` and the table kept it as a plain number (a column first written `"type": "int"` and later made a link, as Adminium Designer does when it adds an add-on's rule to it). Before, the update changed nothing in the database, so nothing that follows the link found the row's parent: a rule that posts a ticket's lines to an add-on never fired, and said nothing. The check lists the change and refuses it, by name, while rows point at a row that does not exist (`LINK_ORPHANS`). A line whose rule still has no link behind it is now refused when it is saved, instead of being saved and never posted.
  
  On SQLite, adding the link rebuilds the table, and the rebuild ended by checking every foreign key in the whole database: a row in some other table that already pointed at nothing stopped the update halfway. The rebuild now refuses only what it would break itself; what was already there is left as it was.
- 8af701b: Adminium Designer adds an add-on's parts to tables the app already has. For a shape whose parts carry a rule (an order that takes discounts and codes, a payment a gift card makes, a line that sells a card or a voucher), `build_on_shape` takes the app's own table for each part, adds the columns the shape needs and its rule under the app's names, at the app's own moments, with the requirement and the first Adminium the add-on runs on; nothing is written when the app's own check refuses the result. The app check holds a price rule to the add-on it asks, and no longer asks a rule to map an amount the ledger decides itself. A request for discounts, coupons, vouchers, gift cards, store credit or loyalty brings the add-ons skill and the Offers guide into the Designer's prompt, and the architecture diagram says which table an add-on prices.
- be78bbb: Discounts, codes and staff discounts are worked out by Adminium inside the save. A table's price rule has an add-on that keeps offers lower an order's price whenever a line, a code, a reduction by hand or the customer changes; every save and quote says which reductions applied, and a guest's own read of the order says the same afterwards. A code typed on an order is found in the add-on's tables and refused on its own field; what an order used is recorded once, where it posts. What a return gives back is decided from the order priced again without it. An owner can switch a rule, store one for a table of their own and have the columns it needs made with it, try an offer on a saved order before it is on, and have a discount code made that reads like no other. The last four characters of a code are kept beside it.
- Updated dependencies [5cfc90d]
- Updated dependencies [8af701b]
- Updated dependencies [be78bbb]
  - @adminium/engine@0.3.19
  - @adminium/i18n@0.3.19
  - @adminium/widgets@0.3.19
  - @adminium/charts@0.3.19
  - @adminium/add-on-contracts@0.3.19
  - @adminium/tokens@0.3.19
  - @adminium/ui@0.3.19

## 0.3.18

### Patch Changes

- a4f5e36: Fixed: an app removed with its tables kept and installed again lost track of its sample data, so the sample could no longer be removed with one button. Fixed: an app made with `adminium app new` on a release candidate asked for that candidate as its minimum Adminium; it asks for the release. Installing an add-on whose code decides while a record is saved, from a package nobody vouches for, now says before and after the install that this code will not run. Adminium Designer asks before it builds on an add-on that is in the server's store and not installed, naming how many tables it adds, and the app check warns when a rule takes stock and never gives it back. An add-on's own pages are told the currency of their database (`useAccess().currency`), and the bar at the foot of such a page reaches the page's edges.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- b28af08: The dashboard's first load is about 5.5 KiB smaller: the English text of the dashboard builder, the knowledge base, About and Team now loads just after the first paint instead of with it. Fixed: with a widget text and a page-template text both reworded in Translations, the other texts of those two groups stayed on the English written in the code for the rest of the session.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [a4f5e36]
- Updated dependencies [ba7049f]
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/add-on-contracts@0.3.18
  - @adminium/widgets@0.3.18
  - @adminium/engine@0.3.18
  - @adminium/i18n@0.3.18
  - @adminium/charts@0.3.18
  - @adminium/tokens@0.3.18
  - @adminium/ui@0.3.18

## 0.3.18-rc.0

### Patch Changes

- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- b28af08: The dashboard's first load is about 5.5 KiB smaller: the English text of the dashboard builder, the knowledge base, About and Team now loads just after the first paint instead of with it. Fixed: with a widget text and a page-template text both reworded in Translations, the other texts of those two groups stayed on the English written in the code for the rest of the session.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [ba7049f]
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/add-on-contracts@0.3.18-rc.0
  - @adminium/widgets@0.3.18-rc.0
  - @adminium/engine@0.3.18-rc.0
  - @adminium/i18n@0.3.18-rc.0
  - @adminium/charts@0.3.18-rc.0
  - @adminium/tokens@0.3.18-rc.0
  - @adminium/ui@0.3.18-rc.0

## 0.3.17

### Patch Changes

- c114dc8: Adminium Designer designs. On the staff and customer sides of an app it now lays out the page for the business, writes a stylesheet of its own (`src/design.css`), draws a logo and writes a short brief (`design.md`) that later turns follow. A design starts from a style: ten are built in (Clean service, Warm table, Bold poster, Soft care, Editorial, Craft market, Night, Bright start, Sharp tech, Classic hotel), chosen by the server from your words, the kind of business or a picture you attach, whose colours are read and set before the model writes anything. Pick one in **Style** on the home page, change it under the chat ("Change the style", was "Change the look"), or add your own: a folder with a `SKILL.md` in `design-skills/`, or a `.zip` by **Add your own…**, on the home page and in the list under the chat. Each built-in style shows a small picture of itself. What a design needs from outside your project (Tailwind CSS, an icon set, fonts from Google's catalogue as packages served by your own server, a site to show pictures from) is asked for on ONE card with a checkbox each, "Select all", "Deselect all" and "Send"; the server finds each version, and never guesses one. The screen build runs Tailwind 4 when the project has it. The Designer finds free pictures (Openverse, or Pexels with your key), you tick the ones to use, and they are copied into the app with their credits. With an Unsplash key, a page's pictures come from Unsplash and are shown from its own site, as its rules ask: the card says so, and your tick allows that site. A font of your own can be attached to a message as a `.woff2` file and used for headings or body text; the app serves it itself. A question with no choices no longer has an "Answer in my own words" button: the answer box is simply there. A new app's key is made from the name the Designer gives it, never from the first words of your request. The check now names a class nothing styles, an emoji used as an icon, a logo that is missing, a colour written where the theme's belongs (a Tailwind palette class too), and text set on a background it does not read on. A side's build takes files from its own app folder and installed packages only. An app made before this release keeps its look exactly as it was until you pick a style. The Designer now looks at the page it built: once a turn's checks are clear, the previewed screen measures what is broken on it (controls that overlap, a picture that did not load, a part wider than the window, a list read without end) and, for a model that reads pictures, draws a picture of itself; the model is told and shown, and fixes what it sees. A page that comes up blank after that is said again, with the browser's own error. What the screen reports is a kind and a count, never its own words. The camera button in the preview's bar switches this off. More that a design is now held to: a component a screen draws, or a helper it calls, and never imports (the page would be blank), a picture shown from an address nothing is at, a table customers may read that no screen reads, a public client made at every render (the page would ask for its rows without end), and a public page with no picture at all. `find_pictures` adds a table's missing picture column itself, looks again with fewer words when a phrase finds nothing, and keeps the small copy the card showed when a picture's own file is too large. Fixed: a sample row's picture was never shown on a customer page (its file was not attached to its row); the first visitor to a page of new pictures was refused some of them ("Busy") and saw empty frames, since a browser asks for a picture once: they now wait their turn. The starter's first screen (`.hero`) no longer sets its own width, so it can be a band across the window. Sample rows added before this release show their pictures on a customer page once the sample data is removed and added again. The build page now follows a new app's key the moment the Designer names it, so the preview shows during the first build instead of only once the turn ends. A key sent to a picture source no longer follows a redirect to another host.
- 5209454: Adminium Designer: the preview's Dashboard side is your own dashboard, as the owner, with Studio, people and settings in reach; it was opened as the preview person, who has only the app's roles. "Add a model": a listed model that cannot be asked (an Ollama cloud model with no usage left) no longer fails the whole test; the list stays, the reason is said, and another model can be chosen. Pictures from another site: the Designer is told that a page shows pictures only from this server and from sites that were allowed, its check names a picture that will not show, and it can ask you to allow a site (a card); a yes adds the host to `ADMINIUM_CSP_IMG_HOSTS` in the project's `.env` and counts at once, with no restart. The live connection: a page that fell back to an event stream while the server was away (a restart) now goes back to its socket and closes the stream; before, every open tab kept its streams for good, and two such tabs used all of the browser's connections to the server, so the next page loaded forever. Pictures a table keeps: the Designer is told to show them to visitors with `pictureUrl`, and its check names a customer screen that puts the column's own value in an `<img>` (a broken image for every visitor) and a `pictures` entry whose `select` leaves out the row's id. The build page no longer scrolls to empty space under itself while a step runs. A message of yours with a long unbroken word (a pasted address) is broken inside its bubble and no longer makes the chat scroll sideways. Boards: a card opens its own record. A board whose columns did not include the row's key numbered its cards by position, so a click (or a move) reached record 0, "Record not found"; every list of rows now carries the row's key, and the answer names it.
- Updated dependencies [c114dc8]
- Updated dependencies [5209454]
  - @adminium/i18n@0.3.17
  - @adminium/widgets@0.3.17
  - @adminium/charts@0.3.17
  - @adminium/engine@0.3.17
  - @adminium/add-on-contracts@0.3.17
  - @adminium/tokens@0.3.17
  - @adminium/ui@0.3.17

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
- 8bb8392: One Install button for add-ons and apps, and the Designer can get an add-on itself.
  
  **A new install now asks adminium.dev for the two lists (add-ons and apps).** One request when the server starts and once a day, which tells adminium.dev the server's IP address, the time and its Adminium version. No add-on or app is named until a person presses Install. To switch it off: the switch on each page, or `ADMINIUM_NETWORK_FEATURES=off` (set before the first start, the request is never made). **A server upgraded from an earlier version is unchanged**: a list that was off stays off, and its page shows one button, "Show what is available".
  
  - Add-ons page: Install downloads the add-on and then shows what it adds, with Cancel and Install.
  - Apps page: Install downloads the app and opens one dialog (the database, what it adds, the add-ons it brings); "More choices" opens the full wizard. An add-on the app requires is downloaded by the dialog's own Install, and the dialog says so before it is pressed.
  - The Designer: when a request needs an add-on that is not on the server, a card asks, by the add-on's name and version, and a yes downloads and installs that version. Where the list is off, a first card says what switching it on sends and downloads nothing; the add-on's own card follows.
  - An add-ons page whose list is off no longer shows rows cached from an earlier refresh.
- Updated dependencies [3392573]
- Updated dependencies [6db5fa2]
- Updated dependencies [bc0284d]
- Updated dependencies [4a01150]
- Updated dependencies [d5f0dac]
- Updated dependencies [0a1b8e6]
- Updated dependencies [426eb40]
- Updated dependencies [085fe69]
- Updated dependencies [8bb8392]
  - @adminium/i18n@0.3.16
  - @adminium/charts@0.3.16
  - @adminium/widgets@0.3.16
  - @adminium/engine@0.3.16
  - @adminium/add-on-contracts@0.3.16
  - @adminium/tokens@0.3.16
  - @adminium/ui@0.3.16

## 0.3.15

### Patch Changes

- bb75c32: Adminium Designer: "Start with an app" on its home page. A published app is installed as it is (Studio's own install, opened on that app) or made your own: its source copied into the project under a key and a name you give, renamed wherever the old key was written, and built with the app's own build once you approved the command's exact words (`adminium app approve-build`). And the Designer on a server people reach: off until the operator sets `ADMINIUM_DESIGNER=live` and a Super Admin switches it on in Settings → AI with their password; it has no preview there. The folder check now judges an app's public access as an install does. In a copied app the Designer asks before it changes a file the app's build runs, and it never writes a `build.json`. Switching the live Designer off stops the turn that is running, a wrong password at the switch and every answered card are in the audit log, and on a live server the Designer uses the models the server has. A model provider's redirect is never followed. A copied app's build cannot read a file outside the app's own folder, and is not run while a source file plainly names one; an unchanged copy is not built again, and a copy is taken only from the repositories of publishers Adminium vouches for.
- Updated dependencies [bb75c32]
  - @adminium/i18n@0.3.15
  - @adminium/charts@0.3.15
  - @adminium/widgets@0.3.15
  - @adminium/engine@0.3.15
  - @adminium/add-on-contracts@0.3.15
  - @adminium/tokens@0.3.15
  - @adminium/ui@0.3.15

## 0.3.14

### Patch Changes

- 3dc3c74: New: `adminium design` opens Adminium Designer in the browser, signed in, on this machine only. Outside a project it makes one first. The server runs in the same process, answers only to `127.0.0.1`, `localhost` and `[::1]` on its port, serves the preview of what is built on `localhost` (a different site, so the preview's code cannot act for the person), names its session cookie for its port, and signs in the owner it made with a one-use link carried after `#`. The owner has no password until `adminium owner set` gives one; `start` says so. The plain `npx @adminiumjs/adminium` flow now asks what to start with: describe an app, connect a database, or sample data. New permission `system:designer:use` (Super Admin only by default).
- c55d717: Adminium Designer's Architecture tab: how the app being built fits together, read from what the engine applied — its people (roles, customers), what they use (the dashboard, the staff and customer sides), its tables with their row counts and relations, its emails, its add-ons and what comes with Adminium — as a diagram or as a list. Selecting a part names its lines and opens it in the dashboard. Seven lists follow: tables, pages, roles (what each may read and write, from their real grants), customer access, emails, add-ons and the sides' screens. Changes in the project folder that are not applied yet are named and marked.
- eeefc52: Adminium Designer's build page: the chat with the Designer, drawn from the session's events as they stream (and read again after a gap or a reconnect, so a reload shows the same thing). Each turn shows the person's message, the Designer's answer, its steps (files written one after another folded into one line, the time it took), the tokens used while it works, and "Saved as" a version. Questions, a data loss and a package wait for an answer on cards; a stopped turn offers Continue and Put the files back; a limit offers Keep going; a failed model says which and offers Try again. The top bar renames the app and lists its versions; going back to one asks first and adds a version on top. The chat's width can be dragged or moved with the arrow keys; on a phone, chat and preview are tabs. Step lines are now worded on the page in each language from facts the server sends with every step.
- 3d628f1: Adminium Designer: a step the turn applied is said once in the chat, and the preview finds an app the turn has just applied even when its live notice was missed.
- 100163b: Adminium Designer, tuned on real models. A new app starts bare, named from what was asked. The Designer builds on an add-on's shape from the add-on's own manifest (`build_on_shape`), is sent back to check errors it left and told once about a table nobody can open, asks a model's server again after a passing failure, and asks for a screen's packages at the version this server knows. A turn may use 1,500,000 tokens and a session 15,000,000 (`designer.turnTokens`, `designer.sessionTokens`). A screen that stops with an error when it opens says so in the preview. The app's tests, and any file in `hooks/` or `actions/`, wait for the person's yes; an app's own screens are served only on the preview's address while the Designer runs; a connection test sends a saved key only to the address it was saved for; and the link `adminium design` prints is good for fifteen minutes.
- cc8c326: Adminium Designer's home page: describe an app and choose what to build for (Auto, Dashboard only, Web), start from one of twelve examples, and continue any app of the project. Enter sends; Shift+Enter makes a new line. With no model, or a model that cannot call tools, the page says so before anything is made. A project `adminium design` makes now starts with its database file in place. Installed Apps says "Made on this install" and names the folder an app runs from, and the install wizard adds: "Install it only if you trust where it came from." New in the UI kit: radio items for dropdown menus.
- 7976459: Adminium Designer's model picker and "Add a model" dialog. The picker lists every model by connection, finds one as you type, marks a model that cannot build apps, and says when a connection could not be reached. The dialog adds Anthropic, OpenAI, an OpenAI-compatible service or Ollama: test the key or address, see whether the chosen model can build, and save it to the project's `.env` (the key never comes back to the browser). A model that could not be asked — a refused key, no answer — now fails the test and the start of a session with that reason, instead of being reported as unable to build. The design link opened in a tab already showing the Designer is now taken out of the address and spent.
- b240a4f: Adminium Designer's preview: the app being built, beside the chat, as its people will see it — the dashboard with the app's own pages, the staff side and the customer side (a side the app does not have is not offered), at desktop, tablet or phone width. It is served on the preview's own host name and signed in as a user that holds only the app's roles; its session cookie is made for a frame on another site. It reloads when the app is applied again, says when a side is building, and when a side did not build shows the first error with "Ask the Designer to fix it". "Open in a new tab" opens it on its own. The dashboard's app frame can now be pointed at another address and speaks only to that address's origin.
- bf6003b: The dashboard's first download is smaller in a browser: the desktop app's update notice and menu-bar wording are loaded only inside the desktop app.
- Updated dependencies [3dc3c74]
- Updated dependencies [c55d717]
- Updated dependencies [eeefc52]
- Updated dependencies [100163b]
- Updated dependencies [cc8c326]
- Updated dependencies [7976459]
- Updated dependencies [b240a4f]
  - @adminium/i18n@0.3.14
  - @adminium/ui@0.3.14
  - @adminium/charts@0.3.14
  - @adminium/widgets@0.3.14
  - @adminium/engine@0.3.14
  - @adminium/add-on-contracts@0.3.14
  - @adminium/tokens@0.3.14

## 0.3.13

### Patch Changes

- dbf1453: A folder app's customer side now works under `adminium dev` with nothing to set. The public API answers the server's own pages unless `ADMINIUM_PUBLIC_API_ORIGINS` says otherwise, and it is switched on (and said in the terminal) when an app's public access is given. A server (`adminium start`) never switches it on: it says what is missing. Studio no longer offers Uninstall for an app whose folder is still in the project, and `adminium app new` points at `npm run dev`.
- 0f34a65: `adminium dev` now watches the apps in your project. Save a file anywhere under `apps/` and the apps are checked and rebuilt, the running server installs a new app or applies the changed manifest in place, and an open screen of the app reloads. Nothing restarts. A screen built by `adminium dev` asks the server once a second whether its app was rebuilt (`@adminiumjs/adminium/side` does it for you; `onAppChanged` takes your own listener), which works on the customer side too, where nobody is signed in. A packed app makes no such request.
  
  Fixed: in a project, an installed app's own column rules were written into `schema/<database>.json`, which then refused to load ("origin: must be user or llm"), and applying a project's schema file deleted every installed app's rules on that database. An app's rules now stay out of the file and are left alone when it is applied.
- 60e321d: An app that runs from its project folder now loses what you take out of its manifest. A page you delete is removed (one somebody edited is kept as an ordinary page), a role is removed with its grants, and the terminal says who held it. A table or a column that holds data is never dropped on the way: everything else is applied, and the question waits in Studio → Apps, where "Keep the data" leaves it in the database and out of the app, and "Remove them" (Super Admin, two clicks) drops it. The same question can be read and answered with `GET` and `POST /api/v1/project/apps/:key/removals`. A table or column that holds nothing is dropped without a question. A column that holds less than it did (a shorter text, a removed option, a value now required) is never changed in the database: the rows that no longer fit are counted and stay. A server (`adminium start`) never drops and never asks: it keeps the data, releases the table from the app and says so.
  
  The schema editor's edit document gains `dropColumns`, a narrow way to drop a column from a table that stays. Two fixes came with it: dropping a foreign key from an existing table now compiles on Postgres and MySQL, and on SQLite a column under a unique rule or a link is dropped in the table's rebuild instead of failing halfway.
- 2a13a4e: An app in your project now runs from its folder. `adminium dev` and `adminium start` install each `apps/<key>/` that `adminium build` built, and apply it again in place when its manifest changes: new tables are made, the app's own tables gain their new columns, pages, roles, rules and emails are rewritten, and the rows stay. Nothing is uploaded and no version has to change. A change that cannot be applied leaves the app running as it was and says why, in the terminal and in Studio ("Not applied").
  
  What happens with nobody to ask depends on where it runs. Under `adminium dev` the add-ons the app requires are installed, public access is given as the manifest declares it, and the sample data is added once. Under `adminium start` nothing is installed for it, no table it did not make is changed, and it gets no public access until `adminium.config.ts` says `apps: { <key>: { publicAccess: true } }`. The new `apps` block also takes `database` (which of the project's databases the app lives in; the first by default) and `sampleData: false`. `adminium check` validates the block and warns when an app declares public access the config has not allowed.
  
  An app that runs from the folder is changed and removed from the folder: Studio refuses to install, update or uninstall it while `apps/<key>/` is there. Delete the folder and it stays installed, marked "Folder gone", until you uninstall it.
- Updated dependencies [60e321d]
- Updated dependencies [df91e11]
  - @adminium/engine@0.3.13
  - @adminium/add-on-contracts@0.3.13
  - @adminium/charts@0.3.13
  - @adminium/i18n@0.3.13
  - @adminium/tokens@0.3.13
  - @adminium/ui@0.3.13
  - @adminium/widgets@0.3.13

## 0.3.12

### Patch Changes

- @adminium/add-on-contracts@0.3.12
  - @adminium/charts@0.3.12
  - @adminium/engine@0.3.12
  - @adminium/i18n@0.3.12
  - @adminium/tokens@0.3.12
  - @adminium/ui@0.3.12
  - @adminium/widgets@0.3.12

## 0.3.11

### Patch Changes

- b07eb0c: The assistant finishes more of the turns it starts, on a local model above all.
  
  - **Ollama.** Every request states its context window (`num_ctx` 32,768) instead of inheriting Ollama's few thousand tokens, which dropped the start of a long prompt, the instructions, without an error; a chat request may take four minutes rather than one.
  - **Long turns.** A running job keeps its lock fresh while its handler is in flight, so a turn longer than the stale window is no longer claimed a second time mid-run. A turn whose process died is ended as failed instead of reading "running" for ever.
  - **Rounds.** A turn has enough rounds to spend every lookup it is allowed and still answer, and is told when its last round has come, so it writes with what it has.
  - **Tools.** The row and aggregate tools show worked filters and descriptors beside their grammar, take `where` as an object, and name a table by its connection's name in the steps and sources a person reads. The invoice contexts show one real starter in the real format.
  - **Replies.** A reply that ran to its end with unbalanced JSON is repaired as a parse error rather than retried as if it had run out of tokens.
  - **Saving.** A draft saves once: a second save of the same turn answers with the document the first one made, and the button reads "Saved". A result's sheet is drawn flush inside the assistant's card, and the header keeps its chips beside the title.
- Updated dependencies [b07eb0c]
- Updated dependencies [a63590a]
- Updated dependencies [a63590a]
- Updated dependencies [3e9fc5b]
  - @adminium/ui@0.3.11
  - @adminium/widgets@0.3.11
  - @adminium/engine@0.3.11
  - @adminium/add-on-contracts@0.3.11
  - @adminium/charts@0.3.11
  - @adminium/i18n@0.3.11
  - @adminium/tokens@0.3.11

## 0.3.10

### Patch Changes

- @adminium/add-on-contracts@0.3.10
  - @adminium/charts@0.3.10
  - @adminium/engine@0.3.10
  - @adminium/i18n@0.3.10
  - @adminium/tokens@0.3.10
  - @adminium/ui@0.3.10
  - @adminium/widgets@0.3.10

## 0.3.9

### Patch Changes

- A document mapping that draws by itself now works from the moment it is saved. Its rule was written but the running server never heard of it, so the first matching row drew nothing until Adminium restarted; and once such a rule existed the Automations page showed "You're offline" and no rule could be opened, because the page had no way to draw a "Draw document" step. The step now has its own card (shown, not edited there), a step this build does not know draws with a plain icon instead of taking the page down, and a page that fails to draw is no longer reported as a lost connection.
- Document mappings: a lines table can no longer be saved with none of its required columns chosen (the columns the table names outright are filled in for you; the rest read "Not filled" and are listed under "Still to fill"). "When a row changes" can now wait for one column, and for the value it becomes — "when status becomes paid" — so a later edit of the row no longer draws and emails the document a second time. A document that is drawn again keeps its number, as before; its email now says it replaces the copy sent earlier, and `GET /api/v1/documents` marks the earlier one `replaced: true`. Workspace settings links to Document mappings, which had no link anywhere.
- Fixes found while recording the walkthroughs. An invitation opened in a browser where somebody else is signed in no longer fails with `CSRF_FAILED`: sign-in, forgot-password and reset act on what their body carries, so they are checked by origin alone. The Team page says whether an invitation was emailed (it always said it was not), and no longer lists the owner as "Never signed in". The app page counts each table's rows as they are now (it showed 0 after sample data), names the add-on a step set up, and says when its customer side is on but cannot answer because the public API is off or the app was installed without its public access. The install check warns when an app keeps money and the database has no currency (amounts then show in dollars on the dashboard and bare in emails). A required choice drawn as a row of segments shows nothing chosen until one is (it looked answered and then refused the save). An add-on's unset JSON setting opens empty instead of reading `null`, and a newly installed add-on's page appears in the sidebar without a reload. The "details deleted" email says what became of the links the person holds, as the app declares it, and no longer speaks of tickets and bookings. A date-only column shows its day in a list, never "17h ago". Generated forms say "New order item" and "→ clients" instead of raw table names, and a new automation step's description follows what the step does.
- A yes/no column is read as `true` or `false` on every engine, on the staff API and the public API. MySQL and SQLite answered `1` and `0`, so a page that tested `=== true` read every yes as a no. On SQLite, where a yes/no is kept as a whole number, Adminium now knows which columns are answers: an app's `bool` columns are marked when it is installed or updated (a new column rule, `column.yesNo`), and so is a Yes / No column made in the table designer, which used to come back as a number box. An installed app gets the rule at its next update; until then its SQLite columns answer as before. If your own code compares such a value with `1` or `0`, compare it with `true` or `false`.
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @adminium/i18n@0.3.9
  - @adminium/widgets@0.3.9
  - @adminium/ui@0.3.9
  - @adminium/charts@0.3.9
  - @adminium/engine@0.3.9
  - @adminium/add-on-contracts@0.3.9
  - @adminium/tokens@0.3.9

## 0.3.8

### Patch Changes

- 717f9ff: An app can give its public keys a budget of their own for its peak: `publicKeys.<key>.peak: { "reads", "writes" }`, from Adminium's own 3,000 reads and 300 writes a minute up to five times that, and `customer` may be named here for its peak alone — the guests' key is the one a show going on sale meets. Each visitor still gets a twelfth of it. The install writes it on the key (a new meta migration, 0048, adds the two columns), an update brings it in step, and the API keys page shows it beside the key.
- 56c75af: An app's records page can open already filtered: `config.defaultFilters` lists up to six conditions (a column, an op and a value), used when nobody has chosen filters yet — a saved view, or the filters someone left the page in, still win. Online Ordering's Messages page can now hide the skipped rows every phone order without an email writes. An install refuses default filters it cannot read or that name a column the page's table does not have.
- Updated dependencies [83bc23e]
- Updated dependencies [717f9ff]
- Updated dependencies [56c75af]
  - @adminium/widgets@0.3.8
  - @adminium/i18n@0.3.8
  - @adminium/engine@0.3.8
  - @adminium/charts@0.3.8
  - @adminium/add-on-contracts@0.3.8
  - @adminium/tokens@0.3.8
  - @adminium/ui@0.3.8

## 0.3.7

### Patch Changes

- @adminium/add-on-contracts@0.3.7
  - @adminium/charts@0.3.7
  - @adminium/engine@0.3.7
  - @adminium/i18n@0.3.7
  - @adminium/tokens@0.3.7
  - @adminium/ui@0.3.7
  - @adminium/widgets@0.3.7

## 0.3.6

### Patch Changes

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
- df59116: The sidebar can be brought back at any window size. A menu button now leads the top bar on every screen. On a window 1024 px wide or more it hides and shows the sidebar beside the page, and the browser remembers the choice for the next visit. On a narrower window, where the sidebar used to disappear with no way back, it opens the sidebar as a drawer over the page, which closes on Esc, on a click outside it, on following one of its links, and when the window grows wide enough for the sidebar again. ⌘B does the same as the button. The drawer loads the first time it is opened, so the first page load is no heavier for it. `Drawer` in `@adminium/ui` gains `side="start"`, a `DrawerTitle` for a drawer without a header, and `aria-describedby` for a drawer with no description.
- 817d907: The top bar fits a phone-width window again. With the new menu button at its start, a page's actions and the account button ran past the right edge of a 390 px window, so the whole page could be scrolled sideways. Below 640 px the bar now uses tighter padding and gaps; wider windows look as before.
- Updated dependencies [d2abd74]
- Updated dependencies [873dcfe]
- Updated dependencies [765bc4f]
- Updated dependencies [df59116]
- Updated dependencies [f14031f]
  - @adminium/widgets@0.3.6
  - @adminium/i18n@0.3.6
  - @adminium/engine@0.3.6
  - @adminium/add-on-contracts@0.3.6
  - @adminium/ui@0.3.6
  - @adminium/charts@0.3.6
  - @adminium/tokens@0.3.6

## 0.3.5

### Patch Changes

- 2dfe2f8: An app's install check now says what its install will do. `POST /apps/plan` answered `installable: true` for an app whose required add-on this server cannot have, and the install that followed was refused with `ADD_ON_REQUIRED`; the plan now says `installable: false` and names the add-on in `problems` (`ADD_ON_REQUIRED`, or `ADD_ON_DOWNLOAD_REQUIRED` while a catalogue add-on is not downloaded yet). A choice the install makes, such as ticking "Update it too", still leaves the plan installable. In the install wizard, an add-on that cannot be had no longer says which roles will be able to change its settings, a public-access line for people who sign in by a link no longer ends in "by" with nothing after it, and the screen-reader status no longer says "Files unpacked: 0" for an app picked from the shelf or the catalogue. Preferences offers "Workspace default" in the language picker again once a language has been picked, and still says the language is your own when you come back to the page. The home page and the empty sidebar no longer ask you to connect a PostgreSQL database when a database is already connected and has no pages yet, or when pages exist that are not shared with your role; `GET /bootstrap` carries `hasConnections` for this.
- dd1c9c0: A Postgres table whose connection role is granted only some of its columns — `GRANT UPDATE (notes) ON tickets` — can now be edited. Forms show the columns the role may not set read-only and never send them: on an edit, the columns it may not update; on a new record, the columns it may not insert. A write that names such a column anyway is refused with 403 `READ_ONLY_MODE` listing the columns, before it reaches the database. A column Adminium fills on its own — an `updated_at` it stamps on every edit — is left out when the role may not write it, where it used to make the database refuse every save of the table. This holds for every write, not only the record form's: line items, imports, automation steps, the public API and project code. Line items send an existing row without the columns the role may not update, and a new one without those it may not insert.
- 625f9ab: The install wizard's Public access card now words both of a sign-in-link app's warnings in the studio's language. "This app has no public address, so no sign-in link can be sent" used to show in English in every locale. And with email not set up, a sign-in-link app was told its guests would get no confirmation, when what actually fails is that nobody can be sent a sign-in link. The server now sends that warning under its own code, `NO_EMAIL_SIGN_IN`, instead of `NO_EMAIL`.
- e262b2b: A webhook step's header value — the token an `Authorization` header carries — is now kept secret. It was stored exactly as typed, in a field named `headerValueEncrypted`, and every read of the rule — the rule list and the editor — carried it back. It is now sealed with AES-256-GCM under a key derived from `ADMINIUM_SECRET` when the rule is saved, and opened only when the request goes out; replies say whether a value is set (`headerValueSet`) and never what it is. The step editor gains the value field it was missing: a password field that shows dots when a value is saved, keeps the saved one when left empty, and replaces it when typed in. Clearing the header name drops the value, and so does pointing the step at another host without typing the value again, so that editing a rule cannot send its token somewhere else. A step that sends a header value must name its host: one filled in from a record's data is refused when the step runs. An API client sends a new value as `headerValue`; plain text sent in `headerValueEncrypted` by a client written before that is sealed the same way. Values stored in plain text before this release are sealed once when the server starts.
- Updated dependencies [2dfe2f8]
- Updated dependencies [dd1c9c0]
- Updated dependencies [d12f866]
- Updated dependencies [77aba9a]
- Updated dependencies [625f9ab]
- Updated dependencies [045e3ab]
  - @adminium/i18n@0.3.5
  - @adminium/widgets@0.3.5
  - @adminium/engine@0.3.5
  - @adminium/charts@0.3.5
  - @adminium/add-on-contracts@0.3.5
  - @adminium/tokens@0.3.5
  - @adminium/ui@0.3.5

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
  - @adminium/i18n@0.3.4
  - @adminium/widgets@0.3.4
  - @adminium/charts@0.3.4
  - @adminium/add-on-contracts@0.3.4
  - @adminium/tokens@0.3.4
  - @adminium/ui@0.3.4

## 0.3.3

### Patch Changes

- 69ba57d: The code a shared link opens a row with is shown to the staff who read its table, even when its name reads like a secret. A studio's `share_token` holds the handover link Adminium made to be sent, but a name with `token` in it was taken for a secret and left out of every answer, admins' included: the desk could not show or copy the link, and "Make a new link" answered without the new code. Now the install says the link's column is no secret, on a table the app made, so the list, the record, a new record and the new link's answer all carry it, and a new record gets its code when it is made. A `code` rule by itself shows nothing: a code column whose name reads like a secret, with no shared link and no `secret: false`, stays one, as every code rule written before this release does. A manifest column may say `secret: true` or `secret: false` to settle the guess Adminium makes from its name, as `personal` does for personal data, but an app shows a column only on a table its install made: on a table it reuses (your `users`, with its `api_token`), a rule that would show a secret or take a personal column's mask off is skipped, the check step says so, and only a Super Admin can show the column, in Studio. A secret you set in Studio wins over an app's word, and an app may add only `secret: true` to a column of an add-on's shape. A Studio save that stops any column being a secret needs Super Admin, as turning off a personal-data mask does, and so does using a project's schema file that would. The public side never shows a code unless an entry names it: an entry or a generated endpoint that names no columns leaves codes out, and no entry or endpoint of the table, anonymous or not, may show, filter, search or order by a shared link's code. The audit log and the automation logs keep `[code]` (or `[new code]`) where a code was, neither the assistant nor an AI-assist prompt's sampling ever reads one, and "Make a new link" answers with the new code only to someone who may read the table. A column renamed from a secret-looking name to a harmless one stays secret. No rule copies a secret, personal data or a shared link's code into a column where it is not kept the same way: a `copy`, a stamp that copies a column of its row, or a formula reading one, is refused in the manifest and in Studio, and skipped (saying why) by an install. A shared link's code is never copied at all. An automation on a deleted row acts on the row as it was, while its log keeps `[code]` and masked values as before.
- 1e00e94: A column can be required only for some values of another column of its row: `"requiredWhen": { "column": "kind", "in": ["away"] }` asks for `person_id` on an away event and not on one in the office. A create or an update that leaves the column empty while the other column holds one of the values is refused on every door (a form, a bulk edit, an import, an automation, an outbox's change) with 422 `VALIDATION_FAILED` and the code `required` on the column, and on the public API with its one refusal. Moving the other column to one of the values over an empty column is refused too. A create that leaves the other column out is judged by that column's database default. A yes is a yes in any spelling (`on`, `y`, ` true`, `1`), and on MySQL a text value is compared as MySQL compares it (`AWAY ` is `away`). An edit that changes neither column is not judged, so a row kept from before the rule can still be edited, in the record form too. Two people changing the same row at once cannot together leave it breaking the rule: the second write is refused. Studio refuses the rule beside `required`, on a column Adminium fills, or with a value the other column's own list does not have, as the manifest does, and a yes or a no for a number column on Postgres or MySQL. A number written to a number column there stays a number, whatever a rule lists. The record form marks the field required as soon as the other column holds one of the values, including a yes read back as `1`.
- Updated dependencies [69ba57d]
- Updated dependencies [1e00e94]
- Updated dependencies [22f5722]
  - @adminium/i18n@0.3.3
  - @adminium/widgets@0.3.3
  - @adminium/engine@0.3.3
  - @adminium/charts@0.3.3
  - @adminium/add-on-contracts@0.3.3
  - @adminium/tokens@0.3.3
  - @adminium/ui@0.3.3

## 0.3.2

### Patch Changes

- ba84748: Saving a document profile in Studio keeps what the editor does not show: the order of a list's lines, the rows it leaves out, and a linked row's table.
- e1742aa: On SQLite, a change that has to rebuild a table with a unique column no longer fails with "object name reserved for internal use". An app update that adds a column or a choice value to such a table now goes through, and the column stays unique afterwards. Turning "Unique" off in the table designer now really lets duplicates in; before, the rebuild put the unique back and said the change was applied. A rebuild now puts a partial unique index (`WHERE deleted_at IS NULL`) and an index on an expression back as they were, and refuses, naming the column or the index, rather than quietly lose a column's collation (`COLLATE NOCASE`), a unique's `ON CONFLICT` rule, or a partial index on a column the change drops.
- Updated dependencies [a038c9a]
- Updated dependencies [e1742aa]
  - @adminium/engine@0.3.2
  - @adminium/add-on-contracts@0.3.2
  - @adminium/charts@0.3.2
  - @adminium/i18n@0.3.2
  - @adminium/tokens@0.3.2
  - @adminium/ui@0.3.2
  - @adminium/widgets@0.3.2

## 0.3.1

### Patch Changes

- 3788045: Installing an app shows the add-ons it needs or suggests and installs, updates or connects them with it; an app's settings list its add-ons; an add-on an app needs cannot be removed or switched off from the Add-ons page; a page whose add-on is missing says so.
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
- 9733a1c: A dashboard card's window can reach forward ("due today or later"), a page link can carry filters the list applies and shows as chips, a page can link to its app's staff screens, and KPI cards gain seven icons.
- f8af340: The record page draws a locked row read-only and hides Delete where the row cannot be deleted; Studio keeps and shows a date's bounds; reminders are dated by an add-on's default ladder until one is saved.
- 4ca20c3: An app's table can be built on an add-on's shape: the install checks it against the installed add-on's pinned shape (409 SHAPE_MISMATCH naming the column), records which columns the shape owns, and the column inspector marks the shape's rules as set by the add-on and asks before one is switched off — after which it stays the operator's.
- Updated dependencies [3788045]
- Updated dependencies [c440bee]
- Updated dependencies [7426bc4]
- Updated dependencies [b1e2d35]
- Updated dependencies [85e813a]
- Updated dependencies [9733a1c]
- Updated dependencies [94b24f9]
- Updated dependencies [f8af340]
- Updated dependencies [4ca20c3]
  - @adminium/i18n@0.3.1
  - @adminium/add-on-contracts@0.3.1
  - @adminium/widgets@0.3.1
  - @adminium/charts@0.3.1
  - @adminium/engine@0.3.1
  - @adminium/tokens@0.3.1
  - @adminium/ui@0.3.1

## 0.3.0

### Patch Changes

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
- ae41762: **Studio → API keys & tokens is rebuilt around endpoints.**
  
  `/studio/public-api` now shows:
  
  - your keys, marked browser or server. Each key lists what it can call. A browser key can be
    revealed, and a key can be revoked after typing its name to confirm.
  - the endpoints generated from your schema, with their methods, auth and rate limit.
  - a quick-start `curl`.
  - the number of requests in the last 24 hours.
  
  "Create key" opens a sheet where you pick endpoints and, under each one, the methods the key may
  use:
  
  - select all, deselect all, or a read-only preset, applied to the endpoints the filter shows;
  - two layouts, which the browser remembers.
  
  The new key is shown once in a banner.
  
  "New endpoint" and "Edit endpoint" open a builder whose form and JSON definition edit the same
  document. A key you add by hand in the JSON is never dropped by a form change. While the JSON has
  unapplied edits, the form is locked and Save waits. A save that would break a live key says which
  key.
- ae41762: **The old API keys page at `/api-keys` is gone.** Role-bound keys (`adm_sk_…`) still work and can
  still be created and revoked through `/api/v1/api-keys`. There is no page for them now.
  _Guides → Public API → Endpoints and keys_ shows how to create one with `curl`. The sidebar no
  longer has an "API keys" row. Keys for your own pages are under Workspace settings → API keys.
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
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [c451e7d]
- Updated dependencies [ae41762]
  - @adminium/i18n@0.3.0
  - @adminium/ui@0.3.0
  - @adminium/engine@0.3.0
  - @adminium/widgets@0.3.0
  - @adminium/tokens@0.3.0
  - @adminium/charts@0.3.0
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
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
  - @adminium/i18n@0.3.0-rc.4
  - @adminium/ui@0.3.0-rc.4
  - @adminium/engine@0.3.0-rc.4
  - @adminium/widgets@0.3.0-rc.4
  - @adminium/charts@0.3.0-rc.4
  - @adminium/add-on-contracts@0.3.0-rc.4
  - @adminium/tokens@0.3.0-rc.4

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
- ae41762: **Studio → API keys & tokens is rebuilt around endpoints.**
  
  `/studio/public-api` now shows:
  
  - your keys, marked browser or server. Each key lists what it can call. A browser key can be
    revealed, and a key can be revoked after typing its name to confirm.
  - the endpoints generated from your schema, with their methods, auth and rate limit.
  - a quick-start `curl`.
  - the number of requests in the last 24 hours.
  
  "Create key" opens a sheet where you pick endpoints and, under each one, the methods the key may
  use:
  
  - select all, deselect all, or a read-only preset, applied to the endpoints the filter shows;
  - two layouts, which the browser remembers.
  
  The new key is shown once in a banner.
  
  "New endpoint" and "Edit endpoint" open a builder whose form and JSON definition edit the same
  document. A key you add by hand in the JSON is never dropped by a form change. While the JSON has
  unapplied edits, the form is locked and Save waits. A save that would break a live key says which
  key.
- ae41762: **The old API keys page at `/api-keys` is gone.** Role-bound keys (`adm_sk_…`) still work and can
  still be created and revoked through `/api/v1/api-keys`. There is no page for them now.
  _Guides → Public API → Endpoints and keys_ shows how to create one with `curl`. The sidebar no
  longer has an "API keys" row. Keys for your own pages are under Workspace settings → API keys.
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
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
  - @adminium/i18n@0.3.0-rc.3
  - @adminium/tokens@0.3.0-rc.3
  - @adminium/ui@0.3.0-rc.3
  - @adminium/charts@0.3.0-rc.3
  - @adminium/widgets@0.3.0-rc.3
  - @adminium/engine@0.3.0-rc.3
  - @adminium/add-on-contracts@0.3.0-rc.3

## 0.3.0-rc.2

### Patch Changes

- @adminium/add-on-contracts@0.3.0-rc.2
  - @adminium/charts@0.3.0-rc.2
  - @adminium/engine@0.3.0-rc.2
  - @adminium/i18n@0.3.0-rc.2
  - @adminium/tokens@0.3.0-rc.2
  - @adminium/ui@0.3.0-rc.2
  - @adminium/widgets@0.3.0-rc.2

## 0.3.0-rc.1

### Patch Changes

- @adminium/add-on-contracts@0.3.0-rc.1
  - @adminium/charts@0.3.0-rc.1
  - @adminium/engine@0.3.0-rc.1
  - @adminium/i18n@0.3.0-rc.1
  - @adminium/tokens@0.3.0-rc.1
  - @adminium/ui@0.3.0-rc.1
  - @adminium/widgets@0.3.0-rc.1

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
- Updated dependencies [c451e7d]
  - @adminium/i18n@0.3.0-rc.0
  - @adminium/charts@0.3.0-rc.0
  - @adminium/widgets@0.3.0-rc.0
  - @adminium/engine@0.3.0-rc.0
  - @adminium/add-on-contracts@0.3.0-rc.0
  - @adminium/tokens@0.3.0-rc.0
  - @adminium/ui@0.3.0-rc.0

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
- Updated dependencies [ad014d7]
- Updated dependencies [962671c]
  - @adminium/i18n@0.2.9
  - @adminium/charts@0.2.9
  - @adminium/widgets@0.2.9
  - @adminium/engine@0.2.9
  - @adminium/tokens@0.2.9
  - @adminium/ui@0.2.9

## 0.2.8

### Patch Changes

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
  - @adminium/charts@0.2.8
  - @adminium/widgets@0.2.8
  - @adminium/engine@0.2.8
  - @adminium/tokens@0.2.8
  - @adminium/ui@0.2.8

## 0.2.7

### Patch Changes

- @adminium/charts@0.2.7
  - @adminium/engine@0.2.7
  - @adminium/i18n@0.2.7
  - @adminium/tokens@0.2.7
  - @adminium/ui@0.2.7
  - @adminium/widgets@0.2.7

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
- ce438a0: Workspace settings links to Add-ons. `/studio/add-ons` shipped with a route and
  no inbound link: the avatar menu lists only Data connections and Workspace
  settings, and no page navigated to it — so the whole add-on surface (browse,
  consent, install, connect, sideload) was reachable only by typing the URL, while
  the self-hosting docs told operators to open it from a menu. It is now a row in
  the settings cross-link card, beside Pages, AI enrichment and Storage, on the
  same Admin+ reasoning: the routes guard on `system:manifests:manage` and the
  page answers a 403 itself, so an admin who could hold the permission finds the
  door rather than a hidden one.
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
- 3a38695: The browser tab names the page. `document.title` had one publisher — branding,
  at the root route — so every screen rendered a tab reading "Adminium" and a
  strip of six open tabs said nothing about which page each one was. It is now
  composed by a single owner from two slots: the workspace name, and the screen.
  
  Inside the shell the topbar is the one writer, so the tab mirrors the `<h1>`
  and the two can never disagree. Screens whose heading cannot identify them
  publish a tab name of their own: a record page reads "Amara Osei · Clients ·
  Adminium", a full-page system state names the state rather than the page it
  replaced. Sign-in, the routed 404 and the direct-addressed system states have
  no shell above them and name themselves.
  
  Two Studio screens drew their own header and published none, so the shell's h1
  fell back to "Home" above them — the schema editor, and the AI review, which
  was rendering a second `<h1>` in its summary card. Both now publish their real
  heading, so the topbar, the tab and the body agree.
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
- 3a38695: Three more built pages get an entry point. An audit of every route for inbound
  navigation found `/studio/add-ons` was not alone:
  
  - **`/studio/public-api`** had exactly one inbound link — inline prose on the
    Hosted apps page, rendered only for a customer-side surface with no key bound
    yet. So it was unreachable without hosted surfaces, and the link removed
    itself the moment someone bound the key it sent them to mint. It is now a row
    in the Workspace settings cross-link card; the contextual shortcut stays.
  - **`/api-keys`** had none at all. It joins the sidebar's `people` group beside
    Team, Roles and the audit log — a key is a principal that carries a role, not
    a personal preference — gated `adminOnly` like its neighbours.
  - **`/help` and `/changelog`** had none at all. Both are for every role (the
    router's own note: a viewer hitting a wall needs the docs more than an admin
    does), so they go in the avatar menu below the admin-only Studio section.
- 3a38695: The sidebar's platform tail no longer waits for a database. With no `nav.groups`
  the rail rendered the "Pages appear here once a database is connected" prompt
  and returned, which skipped the platform-only groups entirely — so on a fresh
  instance Team, Roles & permissions, API keys, the audit log, Files, Email
  templates, imports, exports and scheduled reports were all invisible until a
  source was connected, which none of them need. Inviting people is the first
  thing an admin does, and Team was behind that wall.
  
  The prompt now says only what it means — an explanation for the missing pages —
  and renders alongside the tail rather than instead of it. The admin gate is
  unchanged: a viewer still sees only the ungated rows.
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
- Updated dependencies [9f47a62]
- Updated dependencies [f73fffc]
- Updated dependencies [f2fd258]
- Updated dependencies [3a38695]
- Updated dependencies [cb398f1]
  - @adminium/i18n@0.2.6
  - @adminium/widgets@0.2.6
  - @adminium/charts@0.2.6
  - @adminium/engine@0.2.6
  - @adminium/tokens@0.2.6
  - @adminium/ui@0.2.6

## 0.2.5

### Patch Changes

- @adminium/charts@0.2.5
  - @adminium/engine@0.2.5
  - @adminium/i18n@0.2.5
  - @adminium/tokens@0.2.5
  - @adminium/ui@0.2.5
  - @adminium/widgets@0.2.5

## 0.2.4

### Patch Changes

- @adminium/charts@0.2.4
  - @adminium/engine@0.2.4
  - @adminium/i18n@0.2.4
  - @adminium/tokens@0.2.4
  - @adminium/ui@0.2.4
  - @adminium/widgets@0.2.4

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
- 36fb706: Add-ons have a Studio page: browse, consent, connect, enable per host, uninstall.
  
  Thirteen tasks of server work become something an operator can use.
  `/studio/add-ons` presents them in the order they actually matter — what is
  available, what installing would do, what is installed — and the design input
  supplies the shapes while this supplies the data story behind them.
  
  **Browsing is a disk read, and the page says so.** A fresh install lists what
  came with the build, with no network call at all, so it is useful before anyone
  decides whether to switch the online catalogue on. When that switch is off there
  is no "check for newer" button to press — an action that could only fail is
  worse than an absent one — and the copy states plainly that nothing here has
  contacted the internet. When it is on, checking is a visible action rather than
  something the page does on load.
  
  **The consent dialog is the security surface, so it shows the plan first.**
  calls it that explicitly, and what it shows is the real server-computed plan:
  the tables an add-on will use, the tables installing will CREATE, the hosts it
  may contact, and — when the answer is no — the reason, in a sentence naming the
  missing table. Install is not offered for a plan that cannot be applied. The
  one schema case that stays refused is a table that exists but lacks columns the
  add-on needs, and the honest surface for that is the plan naming those columns,
  not a button that would fail.
  
  **Three outcomes get three sentences.** Disable keeps everything and is one click
  to undo. Disconnect deletes the keys and keeps every table and every row.
  Uninstall additionally removes the files from the server, and still keeps every
  table and every row. A shared "are you sure?" would make the safest of the three
  read like the most destructive, so each confirm says what it actually does — and
  each says the data survives, because that is the promise makes and the dialog is
  where a person either believes it or does not.
  
  Fifty-one keys across all eight locales, German and French translated, the rest
  drafted from English and marked for review the way the i18n gate expects.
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
- ac3f5e7: FK chips in generated grids now show the referenced record's display value
  ("Drift & Fern") instead of the raw foreign-key id ("5"), wired through the
  existing `lookup=` machinery — no new server surface.
  
  The grid spec's `fk` block always defined `displayKey` (a row key carrying a
  pre-joined display value) but nothing ever populated it, so `FkChipCell` fell
  back to the raw id on every generated page and owners added a separate linked
  column just to see who a row points to. The missing fact was the referenced
  table's display column, which only the generator knows:
  
  - The crud composer stamps a new optional `fk.display` — the referenced
    table's classified display column — into each FK column spec, from a
    `displayColumns` map (`crudDisplayColumns`) built over the included
    candidate model. Stamping is pre-checked at generation time: skipped when
    the referenced display column is secret (the server hard-422s lookups on
    secret identifiers), when it IS the referenced column, and when the derived
    alias would shadow a real source-table column or break the server's alias
    grammar.
  - The dashboard interpreter (`withFkDisplay`) turns each `fk.display` into a
    `lookup=<name>__display:<name>.<display>` read param and stamps
    `fk.displayKey` so the chip picks the joined value up — on list pages,
    record pages, and record-page related tabs. Explicit lookup columns keep
    absolute priority inside the server's MAX_LOOKUPS=12 budget; derived params
    only spend what is left and drop deterministically (with a console note)
    beyond it. A column already covered by an explicit single-hop lookup of the
    same display value reuses that alias instead of spending budget on a twin.
  - Masking degrades honestly: a PII display column the caller may not read
    arrives as `null` + `_masked`, and the chip falls back to the raw id —
    never a blank chip.
  
  The field is optional and regeneration-composed: stored pages predate it and
  keep today's raw-id fallback untouched until their next regeneration (whose
  `generatedHash` move rewrites untouched generated pages in place — that hash
  move is the delivery mechanism, and the northwind baseline was re-recorded in
  this change to pin it). Columns re-added through the Studio column manager
  stay unstamped until regeneration — the schema reply does not carry the
  referenced table's display-column pick.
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
- Updated dependencies [36fb706]
- Updated dependencies [7e5f704]
- Updated dependencies [8ed7972]
- Updated dependencies [ac3f5e7]
- Updated dependencies [37c99f2]
- Updated dependencies [9e1adf7]
- Updated dependencies [9e1adf7]
- Updated dependencies [9e1adf7]
  - @adminium/i18n@0.2.3
  - @adminium/widgets@0.2.3
  - @adminium/engine@0.2.3
  - @adminium/ui@0.2.3
  - @adminium/charts@0.2.3
  - @adminium/tokens@0.2.3

## 0.2.1

### Patch Changes

- Updated dependencies [4091a4f]
  - @adminium/i18n@0.2.1
  - @adminium/widgets@0.2.1
  - @adminium/engine@0.2.1
  - @adminium/tokens@0.2.1
  - @adminium/ui@0.2.1

## 0.2.0

### Patch Changes

- 1d7c7b4: Rework the CLI setup wizard's prompts, output, and ending.

  The wizard now has a visual grammar: one continuous vertical rail down the left margin with a glyph per step — `◇` settled, `◆` current, `▲` wants attention. Previously every line printed at column 0, so a seven-step flow read as an undifferentiated transcript with no way to tell decisions from narration. Adds width-correct clipping (styling applied after the clip, since escape codes otherwise measure as visible columns and can be severed mid-sequence), word-boundary wrapping for prose, and a scrolling viewport for long pickers — a frame taller than the terminal cannot be rewound without the redraw eating the lines above it.

  Also lifts the wizard's pre-hidden-table rule into `@adminium/engine` as `isPreHiddenTable`. The Studio hid Adminium's own `adminium_*` store, other tools' migration bookkeeping, and join tables from its first commit, while the CLI wizard was still offering `adminium_users` as a table to build an admin panel over — generation declines to page all three regardless, so that selection could never be honoured. One rule, beside the classifier that assigns the roles, shared by both front doors.

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
  - @adminium/engine@0.2.0
  - @adminium/i18n@0.2.0
  - @adminium/ui@0.2.0
  - @adminium/widgets@0.2.0
  - @adminium/tokens@0.2.0

## 0.1.0

### Patch Changes

- Updated dependencies
  - @adminium/engine@0.1.0
  - @adminium/i18n@0.1.0
  - @adminium/tokens@0.1.0
  - @adminium/ui@0.1.0
  - @adminium/widgets@0.1.0

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
