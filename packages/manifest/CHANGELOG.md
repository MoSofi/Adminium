# @adminium/manifest

## 0.4.34

### Patch Changes

- 952b9c7: A copy may follow a total of the row it points at, or a formula over one: an enrolment holds how many lessons its course has, and keeps in step when a lesson is added, moved or deleted, by every door. A rule hears a formula over it marked `"announce": true`. What such a copy writes is added up nowhere, and one save brings at most 50,000 rows along.
- 966e503: An app's `legal.identity` may name the columns that hold the business's tax number and VAT ID (`taxNumber`, `vatId`). Its invoices and the XML of an e-invoice then carry them. A number typed in the add-on's own settings stands instead, and none of the app's is printed beside another business's name typed there.
- @adminium/add-on-contracts@0.4.34

## 0.4.33

### Patch Changes

- d4b8f4a: An app that keeps its invoices in tables of its own can say so (`books.invoices` in its manifest). Its invoices and credit notes then have one original each, and on a table with `states` none is issued before its document can be made, as with invoices built on an add-on's shape. Invoices sent before the app says so stay as they are. The check before issuing (`documents/check`) also takes the values of a row that is not saved yet: it answers what would hold the document back and stores nothing.
- feaa62c: Fixed: invoices without tax in the books. Since 0.4.22, an invoice marked "Reverse charge" or "Exempt" as a whole was held back with "the lines of the invoice do not add up to its sums" when its lines still had a tax rate. After the update Adminium looks at each of these again within about an hour. Where invoices go to the books by themselves, it then goes by itself. Where you say yes to each, it waits for your yes. One you left out stays out: put it back only if you have not entered it by hand. If you entered one by hand, leave it out before you update.
  
  One thing the update does not mend: an invoice with a line that has a reason for no tax and still shows a rate may be in your books already with that line as a sale at 19 % (or your rate) with no tax. The total and the tax are right, only the kind of sale is wrong. To find them, look in the app for invoices since you began to send them to your books that have a line with both a reason for no tax and a tax rate above 0. In your books, move the net amount of that line from the taxed sales to the tax-free sales, and do the same in a credit note for that invoice. If a tax return for that month has gone out, check the taxed sales in it. New invoices go to the right place.
  
  For add-ons: an invoice shape can say that its tax is worked out once for each rate (`lines.taxBy` in `books.document`).
- 28e7316: Books: an app whose orders each say their own tax rate can say so (`ownRate`), and its owner is no longer asked whether all have one. Money given back between a deposit and the sale now takes its part of the sale on the day of the sale; before, that part was only booked with corrections switched on. An app's update that only changes which email is the receipt no longer switches its online payments off. If the owner keeps corrections off and already entered such a part by hand, they should mark it as seen to before updating: a part that was never booked goes by itself, as an addition to the day of the sale. An order with tax and no rate now says so in words of its own.
- 81cf7c2: A credit note on a part of an invoice can have one original, as the invoice has: made once, with its own number, for whom the invoice was issued to, and kept as long. It waits for the invoice's original. The credit note can list the invoice's lines (`of` in a document's `collection`), and say which tax rate it takes back (`rate` in a shape's `books.credits`), so the books take it from the sales of that rate. Where the credit note's own mapping names nobody, it names the customer of its invoice; if it can't, it is not drawn, and says which detail to map. Add-ons that make no such original draw credit notes as before.
- 3ed086f: Add-ons that keep stock: a ledger's read can ask for only the columns its code needs, and one save can read more rows. A column can be kept for the ledger's own code, so nobody changes it by hand (`ledgerOnly`). Three new reasons for a refused save: a number that is in stock already, one that is not in stock, and goods that belong to somebody else.
- 28e7316: A total can add a tax up by its rates: `rollup.percentBy` puts an invoice's lines together by rate and rounds each rate once, so three lines of 33.33 at 19 % come to 19.00 and not 18.99.
- Updated dependencies [81cf7c2]
- Updated dependencies [28e7316]
- Updated dependencies [3ed086f]
- Updated dependencies [939b221]
  - @adminium/add-on-contracts@0.4.33

## 0.4.32

### Patch Changes

- @adminium/add-on-contracts@0.4.32

## 0.4.31

### Patch Changes

- @adminium/add-on-contracts@0.4.31

## 0.4.30

### Patch Changes

- @adminium/add-on-contracts@0.4.30

## 0.4.29

### Patch Changes

- 6da7951: Apps: an app can say in which states of a record a customer may open its document, such as an invoice once the order is paid (`documents: [{ "kind": "invoice", "when": { "status": ["paid"] } }]`). Until now a customer could get a document of their own record that the app's pages did not offer yet, by a request made by hand. Asked for in another state, it is not there and nothing is drawn; one the office drew in another state stays with the office; and one the customer had while the record stood right stays theirs, also after a refund or a cancellation. When an app starts to use it, the update's check names the documents, since one a customer could open before may close. The manifest then asks for Adminium 0.4.29. An app that names its documents as before works as before.
- e8ea6fb: An app can say which values a role, or a visitor's page, may give a column of a new row. Such a column that is left out is now judged as if its default had been sent: when the default is not one of the allowed values, the save is refused, and the form says at the field that a choice is needed. Until now the default was taken, although it could not have been sent. A column without a default, and a record's first state, are left out as before. A price can still be asked for before every choice is made: only the save asks for it. Forms you have published go on taking answers: one that has no question for such a column writes the default as before, and the form's page says that a question is missing.
  
  If you built a website of your own on an app's public access, check that it sends these columns. Two apps have one that a page could leave out until now, and is refused without it from this release on: Bookings, where a new booking must say its `channel` (`page` or `embed`), and Clubs & Associations, where somebody who puts their name down for a duty must send `state` (`coming`). The apps' own pages send both already.
  
  An import into a table is refused before it starts when the person's role may not give the default of a column it cannot bring in. And a new app that limits the values of a column Adminium works out itself is refused when it is installed or updated, because that limit would not be kept; apps installed already go on running.
- 63d9144: Apps: a row made from a template can be given up to four lists at once (`fromTemplate` as a list), such as the days, the parts and the rooms of a trip. They are written with the row in one save, all of them or none: up to 100 rows a list and 200 together. The manifest then asks for Adminium 0.4.29; an app with one list keeps its manifest as it is. A date copied from a template no longer becomes the day before on a PostgreSQL or MySQL database when the server's time zone is ahead of UTC.
- 508db9a: Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.
- 6969eec: Accounting: a refund that says how much came back at each tax rate, and hands out more than that with nothing to explain it, is now held for you to look at. Before, the difference was booked at one of the rates without a word. What rounding, a tip or a part without a sum of its own that the app gives back (a delivery, a gift card) explains goes on, and every other difference is said with the entry.
- 9e2cac6: Automations: an app may bring up to 64 rules instead of 32 (the manifest then asks for Adminium 0.4.29). On the Automations page the rules of an app that is cut into parts stand under each part's name, in the reader's language, and a part that is switched off says that its rules do not run.
- Updated dependencies [508db9a]
  - @adminium/add-on-contracts@0.4.29

## 0.4.28

### Patch Changes

- @adminium/add-on-contracts@0.4.28

## 0.4.27

### Patch Changes

- @adminium/add-on-contracts@0.4.27

## 0.4.26

### Patch Changes

- @adminium/add-on-contracts@0.4.26

## 0.4.25

### Patch Changes

- ae9e83e: Accounting: an order can have more than one tax rate. An app names the net, tax and rate of each (`books.takings[].parts`, the same kind once for each rate), and what a refund gave back of each (`parts[].back`). Each rate is a line of its own in the day, so food and drink on one ticket no longer keep a whole day out of the books. Nothing changes for an app with one rate on an order.
- bd0420a: Accounting: an invoice with a tax rate of 0 % by law, such as Germany's for small solar systems (`solar-zero-rate`), is booked as a sale at 0 % and no longer as an exempt one, so it reaches the account and the tax code of that rate. It can be said for the whole invoice or for one of its lines. What went to the books before stays as it is.
- 86818eb: An action of an add-on's ledger can take a row that may be left empty (`rowRef?`): material taken for a job, or for none. And an add-on that keeps stock can say that something is blocked, as a reason to refuse a save and as a note; the dashboard says it in the reader's language.
- a83ed4c: An action of an add-on's ledger can read up to ten times instead of six, and four reads in a chain instead of three. The rows a call may read (3,000), the rows it may write and the time its code may take are as before.
- 25f9b2d: Payments: a refund that really happened is always written on the payment it belongs to. Until now an app's own rule could refuse it for good, for example a limit on how much may go back, or a till that lets nobody change a payment once its ticket is closed: the refund was then shown as "not written yet" and tried again without end. Such refunds are now written by themselves after the update. The same goes for a refund that fails after it was done: the payment counts as paid again, even if its invoice was voided meanwhile or the client paid another way. Two refunds of one payment that are done in the same moment are both counted, and a refund row of an app never goes back from "done" to "pending". Where more went back than the app allows, because money was already given back by hand, the refund is shown under Payments for a person to look at. Adminium now also asks the app's limit before it sends a refund: where nothing is left, nothing is sent, and it says how much was paid, how much went back already and how much still can. An automatic refund that is kept back this way becomes a refund owed, with the same figures. People and apps stay bound by the same rules as before. The message "That is more than the balance." is now shown in the reader's language, with what is left. The check of an app's manifest advises against mapping `refunded` for a payable whose refunds are rows of the app's own: a new app maps `refundedElsewhere`, which does not count them twice, and one already in use keeps `refunded` and never adds the rows Adminium sent to it.
  
  If a refund failed after it was done, and the invoice had been voided or the client had paid again meanwhile, the payment went on saying "refunded". Payments that already stand wrongly are put right by themselves after the update. We found this in Client Portal, Clinic Desk, Hotel Reservations, Online Shop, Online Ordering and Bookings.
  
  **Check after the update:** if you typed in a payment by hand to make up for such a wrong figure, void it, or the money counts twice. Open Payments, look for failed refunds, and check the invoice, appointment, order or stay each one belongs to.
  
  Known limit: in an app that keeps its own list of refunds, a refund may go on saying "pending" there although it is done. This could happen when two things arrived in the same moment, and no longer does; rows that already say so are not changed by this update. Payments shows how the refund really stands.
- 5c10243: An app can refuse a range of numbers in a column and say why in its own words, in every language it speaks (`validation.not`): a tax rate kept in hundredths of a percent refuses 1 to 99. A value a row already holds is not judged again, only a new or a changed one.
- aea4050: An app update can bring a total that goes by a column the same update adds (`where`, `capUnless`), when that column has a fixed default or Adminium works it out. Before, the update stopped at the step "pages" although the check had said nothing. Where rows already there would have no value in the column, the check now refuses the update and names the total and the column, before anything is changed. A save can no longer leave such a column empty, so no row drops out of the total unseen.
- Updated dependencies [86818eb]
  - @adminium/add-on-contracts@0.4.25

## 0.4.24

### Patch Changes

- ab8d742: Accounting: an app can say that money given back before the sale is owed again (`refunds.beforeSale`). Such a refund is booked as money only, and the sale stands at the order's total. An add-on can say which rows of its gift cards only brought value over from another system (`books.cards.way.brought`): they make no difference between the cards and the books, however old they are. While the days of an app were not looked through yet, the comparison says that the gift cards are not compared.
- Updated dependencies [9b2fffd]
  - @adminium/add-on-contracts@0.4.24

## 0.4.23

### Patch Changes

- 6e05a31: Accounting: gift cards that an add-on sells on a page of its own go to the books, as one entry a day, with what was left on the cards at the start. Each month shows whether the books owe as much on the cards as is left on them. An add-on says so with `books.cards`; `books.takings` in an add-on is refused, because nothing would come of it. While such cards are not sent, the books say how many were sold this month and the month before, and for how much.
- 6e05a31: Accounting: an app can ask its owner whether every payment is entered in it (`unentered`). On a no, a sale goes to the books only as far as its money was entered, and the rest is named beside the month.
- 6e05a31: Accounting: a refund that is asked for on one day and goes on another is booked on the day it went, where the app keeps that day (`refunds.done`).
- @adminium/add-on-contracts@0.4.23

## 0.4.22

### Patch Changes

- 025bbdd: An app can say which of its rows are sales and which are money (`books` in its manifest). A till's or a shop's day then goes to the business's bookkeeping as one entry, and each invoice as an invoice, once the owner switches it on. A test payment is never booked. Whatever the rows say and the books do not hold goes with a later day, or stands in a list with its reason and what to do. A line that somebody saw to by hand is closed with who, when and a note, and can be opened again.
- Updated dependencies [91a7f25]
- Updated dependencies [cd5ea96]
- Updated dependencies [6ef548c]
- Updated dependencies [da8c8ef]
- Updated dependencies [771432e]
  - @adminium/add-on-contracts@0.4.22

## 0.4.21

### Patch Changes

- @adminium/add-on-contracts@0.4.21

## 0.4.20

### Patch Changes

- 1a94fee: When an app can't be updated yet, the update window says why instead of only greying out its button. An add-on that was downloaded and never connected to the app no longer stops an update. An add-on that has to be updated together with the app is named, and updating both at once now works when the new version also brings new tables.
- a5dbb66: An app can say who may record a payment by hand: `payments.payables[].recordBy` names its roles, or the right to give refunds. It is asked everywhere a payment can be written: on the Payment panel, for a membership at the desk, in the payments table, in an import and with an API key. Apps that say nothing work as before, and `app check` tells their author which roles could record a payment though they have no other right to money.
- @adminium/add-on-contracts@0.4.20

## 0.4.19

### Patch Changes

- @adminium/add-on-contracts@0.4.19

## 0.4.18

### Patch Changes

- @adminium/add-on-contracts@0.4.18

## 0.4.17

### Patch Changes

- 02adc4a: An add-on can keep a table for the roles that name it, as an app can: `"access": "named"` on the table. A role that may use every table then no longer reads it, in lists, search, exports, the activity log or the assistant. When an update adds this to a table you already use, the check first shows which of your roles lose it and what they lose. You say yes to that list and to no other: when a newer version has arrived meanwhile, or somebody was given one of the roles, it is shown anew. A version that opens such a table again is asked about in the same way.
- ca4315c: Saving many rows at once is much faster, on all three databases. In our tests with a club's fee run, a save with 1,000 rows below it takes about 4 seconds on PostgreSQL where it took two minutes, a change of 1,000 bills at once about 10 seconds where it took almost three minutes, and a file of 5,000 payments about 13 seconds where it took almost one. What is saved is the same: the same totals, numbers, mails, log and refusals. Adminium now reads its own settings and the schema once per save, adds up the totals of many rows together, and keeps the schema in memory until something changes it, here or on another server that uses the same database.
  
  Each link a total goes over now has an index. Adminium makes it with the table at an install, and in the background for tables that are there already, without holding up a save. The server's log and `adminium app check` name a link that has none.
- 9629911: Somebody an add-on knows by a mobile number alone (a member who joined at the till) is found by it: `holders.people` takes `phone`, and the search, the download and the erasure by a number then reach what they hold. So is somebody on a people table whose app keeps the number under a name of its own. An erasure also takes the holder's name and number out of the activity log's entries about a row it empties.
- 78da7ca: A customer who signed in by mail can ask an add-on for something in their own name. An add-on's create may say `heldBy`: Adminium then writes the address the session proved on every row the entry adds, and no browser can send or choose it. Whoever proved no address gets the answer of an entry that is not there. A read may also hang on such a row (`visibleWith`), so a member sees the months their points came from, and nobody else's. An owner who allowed the add-on before is asked again before any key takes the create. Where such a row takes or gives something, the entry has to name a key of the request, so a press sent twice counts once.
- 286ba04: A busy computer no longer makes a save fail that goes through an add-on. Adminium gives an add-on's code a limited time to answer; it now counts the time the code computes and not the time the computer makes it wait. Where the add-on says a row may be saved without its answer (a stock item that may go below zero), a row staff save is now also kept when the add-on fails to answer, not only when it is switched off. Adminium asks again for such rows by itself, in order and each once, also after a restart and with several servers. A guest's order that the add-on fails to answer is refused as before, and an order too large to be judged is refused with a sentence that says so; neither takes the add-on away from anybody else, nor does a payment or an automation that moves such an order on. What was taken can always be given back. Where the shop's settings say that staff may not hold more than there is, an order nobody could judge is refused for staff too. A stock count has the waiting rows worked out first, or says that they still wait; a row that gets no answer holds it up for 15 minutes at most. Studio → Add-ons shows which rows wait and why, tells Super Admins at once when an add-on is switched off for an app whose rows wait, and lets them have a row worked out or close it.
- 7f2382a: The foot of an email no longer keeps the dots and commas of what is missing. A business that gave no street or no phone number had "Name ·  · Town ·" under every mail; now the part goes with the dot or comma that joined it, in every language, in the page and in the plain text.
- 90c2f93: A page of an add-on, or a screen of an app's staff side, can open again on a phone with no signal. Its manifest says `offline`: which tables it may keep rows of, for how many hours (36 at most) and how many rows (500 at most). The page shows since when its rows are, takes saves that go once there is a signal, and says in red when nothing is kept on this phone. The rows go when the person signs out, when somebody else signs in, when a role is taken away, and when their hours are over. Settings has a switch, "Pages that open without a signal", that empties every phone the next time it is online. Pages that do not say `offline` are served as before. When a kept page stood in for a slow line, “Load again” asks the server at once.
- 6235301: Erasing a person now reaches what an add-on made of their rows. An app that hands its orders to an add-on says so with one line (`{ "posting": "van" }` among the copies of its people), and the add-on says which of its columns hold the customer (`holdsPeople`): a search finds those rows, a download holds them, and an erasure empties them and deletes the photos that go with them, also while the add-on is switched off. Where the row names somebody else as well, only what is this person's goes, and a copy is found when the order behind it is gone. A record class that deletes the app's rows lets go of what they left at the add-on by the same period; a row two orders are on goes with the last of them, and an erasure takes only the person's own name, address and number off it while the other order is there. While somebody is on hold, such a row goes only when it is certainly somebody else's, and Record keeping says how many stay in doubt. An add-on's action may also be handed a date with its time (`timestamp?`), and rows can be kept because working-time law needs them. "Delete my details" on the app's own pages reaches them too, where the app lets it empty the person's copies.
- 3ca9eca: An add-on can put a shared tablet at the door (`pinDoors`): people without an account touch their name, type a PIN they chose themselves and clock in. A lead connects the tablet with six digits and gives out start codes. A wrong PIN is noted for the lead instead of being lost, a tablet somebody guesses on tells nobody whether a PIN was right, and taps made without a signal, or while the add-on is being updated or doesn't answer in time, arrive later with their own time. When a tablet is ended, what it still held waits for the lead, who can close all of it at once; taps that fit somebody's planned time are marked and stay to be looked at. The tablet's page opens again without a signal, with the names it read last. The table the taps go into may be one that only a role naming it reads (`access: 'named'`).
- c2cddeb: An app can keep its reminder back from somebody who has only just booked. A reminder names the columns that say when the row was made (`before.madeAt`), and one whose moment had come by then is not sent: nobody gets "Booked" and "See you tomorrow" within the same minute.
- 62734d0: Two sample rows may name each other: a member their mandate, and the mandate its member. A link that may be empty can point at a row further down the sample file; it is filled in as soon as that row is in, held to the same checks. Removing the sample data takes both rows. Needs Adminium 0.4.17: `adminium app check` asks for that floor when a sample does this.
- 6e9d50f: An app may suggest up to 16 add-ons, instead of 8. More than 8 needs Adminium 0.4.17: `adminium app check` asks for that floor.
- c06b645: An app can now swap what two rows hold in the moment somebody approves it: two people exchange their shifts, somebody takes a free one, or somebody lets one go, all in one save. If a shift went to somebody else in the meantime, nothing is changed and the approver is told to look again. Nobody can use an approval to change rows their role does not let them change.
- e6ab66a: A person can have one address for letters and another to sign in with: `people[].signIn` names the second column. A family can share the letters address while each of them signs in with their own. Only the address somebody signs in with opens anything: what is kept under it is theirs. The address for letters finds the row it stands on and nothing else. When an address stands for several people the Privacy page names each of them with their app, and only the ones you tick are taken. Apps that do not say `signIn` work as before.
- 59b8101: Staff can now use a voucher of a guest who left only a phone number. An add-on says which vouchers without a holder may be named at the desk, and a member of staff who may see that voucher can put it on the order without its code. Visitors, API keys and automations cannot, and a voucher that belongs to somebody keeps its rules.
- 1b4ce13: A table can say who reads its rows' history. With `history: "named"` on a table, when, how and by whom a row was changed is told only to a role that holds `table:@<ref>:history`, for the rows that role reads, and to the Super Admin. It holds a record's history, its removed rows, the audit log and the name of who changed a field. A rule that a change of such a table sets off (a mail, a notice, a web request) stands on the right of whoever wrote it: they hold `history` on every row when they save it, switch it on, copy it or try it, and at each run. A run whose writer has lost it is cancelled and says so. The audit log leaves out every entry about such a table, however the entry names it, and an entry about a payment, a pay link, a text or a connected account now says which database it is of. A colleague sees a shift on the rota, and not that it was moved. An add-on's table takes the word too, and `appGrants` says whether an app may be given it. Tables without the word stay as they were. Needs Adminium 0.4.17.
- 36ec868: When an add-on worked nothing out for a row, a page of the add-on can now ask for it to be worked out again (`useWorkOutAgain`). The add-on names who may ask, by the right to correct its rows (`again` on the action of its ledger); without that nobody may. A row that already has its result is left alone, so asking twice never counts twice.
- 4afeda0: An add-on's action can say which input proves who a person is (`proof`), such as an address or the last digits of a mobile. Adminium then counts wrong ones: after 10 for a person in a day, or 20 by one user in an hour, it refuses further tries with `too-many-tries` and says how long to wait. A right proof costs nothing, also when the save is refused for something else. Whoever reads all the personal details on that person's row has nothing to guess: their tries are not counted, and they can let the others try again, by the row or by the address. A role that sees only the name, or only some of the rows, is counted like anybody else.
- Updated dependencies [90c2f93]
- Updated dependencies [16e00b4]
- Updated dependencies [36ec868]
- Updated dependencies [4afeda0]
  - @adminium/add-on-contracts@0.4.17

## 0.4.16

### Patch Changes

- 7908ebf: A cancelled record can give back a part of its money. An app names the sum with `refundOn.amount`, a column that Adminium works out by a formula; without it, everything goes back as before. The newest online payment gives first, never more than it still holds, and nothing in the column gives nothing back. What was not paid online is marked "Refund owed" with its sum, for a person to give back by hand. Activity and the notice name what is still left to give. A table names a sum or a buyer's withdrawal (`withdraw`), not both.
- 9e58329: A phone number or an order number filled into an Arabic mail reads the way it was written. Its parts stood in the wrong order, because the sentence around it runs from right to left. In the subject and the plain text this holds for phone numbers; an order number or a code stays there exactly as it is, so that it can be copied, and an address is never touched.
- @adminium/add-on-contracts@0.4.16

## 0.4.15

### Patch Changes

- 3094b5d: An add-on answers the row that posted into it. A ledger's action says what may be told of its row (`tells`), and an app's posting says which of its own columns hear it (`hears`), with one more that keeps the posting's receipt (`receipt`), so an answer reaches the row that asked and never another under the same key: a part set aside is "on order until Friday" on the repair that asked for it, whoever changed it in the add-on. Written by Adminium alone, a moment after the add-on's save, through a queue that outlives a restart; rows are brought up to date when an add-on comes back or an update tells more. A row that refuses the answer is reported to the owner. A secret or personal data of the add-on is never told, and what a deletion of a person's details emptied is not filled again. The receipt a ledger's row was made under is now shown and written by Adminium alone, in every add-on with a ledger.
- 25dee84: What an add-on keeps about a record (which stock a dish takes, which gift card paid an order) no longer passes to another record that gets the same number. This happened after an app was removed with its tables and installed again: the first dish could take the old first dish's stock, and a refund could go to a stranger's gift card. Such rows are now set aside when the tables are dropped, also those of an add-on that is switched off or was taken away, and when the database gives a new record the number of a deleted one. They are never deleted, and the audit log says for each table how many were set aside. When in doubt whether a link is right, it stays: a file that brings its own numbers, an undo and a database put back from a copy all keep their links. Links made by hand carry no date, so where this has already happened they cannot be told from right ones: if you removed an app with its tables and installed it again, look through its links in Inventory, Offers and Earnings once.
- @adminium/add-on-contracts@0.4.15

## 0.4.14

### Patch Changes

- 214dc78: An add-on can say whose its rows are: a delivery run is its driver's, a shift its employee's. The add-on's own roles, and an app's roles on its tables, can then be held to the person's own rows or their team's, on every way to a row. While an add-on does not say it, such a role holds none of the table. An update that would show a role more rows asks first. Three answers no longer tell a reader held to some rows about the rest: a stock figure summed over all rows, how many rows hold something under a stock rule, and the stored discount codes that read like a new one.
- 6886ef4: A message by the clock (`every`: a weekly mail, a morning summary) reaches every row that meets its `where`. It used to look at the first 5,000 rows of the table, in no order, and to judge `where` only among those: in a larger table the same people were told and the others never. It now goes through the whole table in the order of its key and writes 5,000 messages a minute until all are written.
- 6886ef4: "Delete my details" can ask what becomes of what the person made. `forget.choices` on the entry people sign in with names two to four answers, each saying per table which columns are emptied, what is set and whether the link to the person goes; the config lists the names as `claim.forgetChoices`, and `forgetMe({ choice })` sends the one they picked. A delete without an answer is refused (`PUBLIC_FORGET_CHOICE`) and changes nothing. It happens in the transaction that empties the person's own row, totals and copies are right the moment it answers, and pictures are deleted with it. An app saved from an install now keeps `forget.copies` too. The person is signed out everywhere the moment the delete stands, what another browser of theirs wrote until then is chosen about too, and files are let go of even if the server stops right after. Memberships somebody else pays for them end only once nothing refuses the delete.
- c9f90e4: A signed-in member can filter, search, sort and count the lists they read: the posts of the spaces their plan covers, their own orders, the lines of those orders. An app says so on the entry with the words a catalogue already uses (`filterable`, `searchable`, `orderable`, `count`), at level "verified". What a member asks is added to what they may read, so a filter, a search or a count says nothing of a row or a column they may not see, and an ended membership is refused before the question is read. In the public client, `list()` now answers the `count` of a list that has one; it used to hand the whole reply back as one row.
- 6886ef4: Pictures only signed-in people see. An entry read at level `verified` may name its picture columns in `pictures`, a `json` column of several pictures too, and `client.pictureLinks(ref, column, ids)` gives an address for each picture of a page of rows, whole and in a small size for lists. An address is asked again each time it is used: once a membership ends, a post is hidden or the person signs out, it shows nothing, and it opens neither in a tab nor on another website. A small picture that took the server too long is tried again later. Asking for a picture or a film counts as opening what was paid for, as reading the list does.
- 6886ef4: A membership can be left with a month's notice once its first term is over. An app maps `"noticeMonths"` on its plans: a cancel then ends the membership that many months after it arrived, or with what is paid when that is sooner. Nothing more is charged, access ends on that day, and what was paid for the days after it goes back by itself; where the payment service refuses, the payment is marked "Refund owed" and the payment managers are told. The member's page, the cancel page's receipt and a recorded letter name the day and the sum. `"endsAt"` on the member row holds the day a cancelled membership ends. A plan without the column ends as before. What staff refunded earlier for another reason does not count against that sum, up to what the payment still holds; if they refund between the cancel and the day, the member and the payment managers are told the new sum. A charge in dispute waits until the bank has decided.
- 0cd1315: What a customer names is a row they may see, in an app written for this version. When a create, a change or a replace points at another row (a post, a voucher), that row must be one an entry of the same key shows the person: its filters, its owner, its parent and what it is open for are all asked, and a row they may not see gets the same answer as one that does not exist. A change is asked only about what it names anew. This holds for every entry of an app whose `minAdminiumVersion` is 0.4.14 or later; for an app written for an older Adminium the manifest check says where to raise it.
  
  - Raising an app's `minAdminiumVersion` to 0.4.14: the manifest check names every column a customer writes that points at a table no entry of that key reads, since each such value is refused from then on.
  - For every app: where a list shows the rows of the address a person proved (`heldBy`), a create that is checked takes only those rows. Until now it took any row of that table.
  - The manifest check no longer takes a list with `filters` for one that shows every row.
  - A row behind a typed code (`unlockBy`) may still be named by its number.
- 6886ef4: Rows can be seen only where their parent may be read, the parent's own membership or list of holders included: `"visibleWith": { "table": "posts", "via": "post_id", "holds": true }` on comments. A comment under a hidden post, or in a space the reader's plan does not cover, is in no list, count, filter or search, is not found by its key, and nobody can write under such a post. A child may have its own `holds` as well, and then both are asked. Without the word nothing changes for an app that has it today.
- 0599399: An app can limit how many rows one signed-in person makes in an hour and in a day: `"perPerson": { "hour": 20, "day": 100 }` on a create that needs a sign-in. The count belongs to the person, not to a device or a session, and a refused create counts nothing. `anonymous` still counts strangers only, and the check now warns where an app puts its counts on a create that always needs a sign-in, since they are never reached there. It holds for the table: another entry that makes the same rows, and rows made as children of another create, are counted too.
- f204fa9: An add-on's console pages can draw a map with a route and pins to move (`MapView`), take a signature (`SignaturePad`) and photos (`PhotoInput`), and send an offline queue's saves (`useQueueSession`). Signing out asks first while such a page still holds saves that were never sent. An add-on whose pages show maps says `"maps": true`, and its install asks whether maps are shown, as an app's does.
- 4f3118f: **Points to check.** An app or an add-on can name what it decided for everybody and a lawyer or a tax adviser should look at in your country: how a sentence is worded, how long a period is, which tax it leaves out. Admin lists these points per app, those of your own country first, says whom to ask and links the text or the setting. Mark a point as checked with a name and a day; when an update changes it, it is open again and says who checked it before. A better wording can be suggested to the app’s publisher from your own browser; your server sends nothing. An app writes them as `points` in its manifest and needs Adminium 0.4.14.
- 6886ef4: A mail can hold only what its reader may read. `"readsAs": "<entry>"` on an outbox producer sends the message only if its reader may read the row it is about through that public entry, asked when the message goes: a membership that ended, or a post hidden since, sends nothing. An `email.rows` block with `from: { "entry", "since", "orderBy", "limit" }` lists the rows that reader would see on the entry's page, for a weekly mail. `except` leaves out the writer and whoever hid them, `onlyWithRows` sends nothing when there is nothing to tell, and the day and the hour of a message by the clock may come from the app's settings. Such a mail prints the row it is about and nothing of another. A weekly mail whose day or hour is moved in the settings still goes once a calendar week, Monday to Sunday on the business's clock, and a daily one once a day.
- 6886ef4: An app that decides who may join can ask for its own answer before anybody pays: `"startRequires": { "table": "admissions", "by": "person_id", "where": [{ "column": "let_in_at", "empty": false }] }` on its memberships. Until such a row names the person (the child, where a guardian joins for one), joining, a free trial, a change of plan, resuming, taking a cancel back and accepting a new price are refused with the reason `not-admitted`, before anything is made or sent to a payment service. A pay link asks again each time its page opens. A first payment made on a payment service's page left open by somebody who was put out meanwhile opens nothing: the membership ends, the money goes back by itself and the payment managers are told. Cancelling, withdrawing and paying a period already owed never ask. `available()` answers `admitted`, so a page can show the join button only to people who may use it.
- 3cc3339: A status page can ask for an answer. Whoever holds the link says yes or no to each line of an estimate, a cost plan or a proof, sees what it adds up to, and presses a button with the words a contract needs in their language. Adminium takes the answer only while everything the reader saw still stands, and keeps a record nobody else can write: what was agreed to, which version, when and how. A newer version, a second person or a day that has passed is said plainly. The page can also take a call request or a question, and link to the payment of what is due. Staff with the right note an answer given at the counter, on the phone or in a message.
- 2bf8f1d: A mail or a text that carries a status page's link can say `"orWithout": true` in `outbox.statusLinks`. It is then also sent where nobody could open the link, such as from a server only the shop's own network reaches, with the link left out and its row saying so. A message to another address, about a row that is gone or for a page that is off or closed is still not sent, nor is one whose words need the link, which the manifest check warns of.
- 6ab16f0: An app or an add-on can give each repair, order or delivery a status page that its customer opens with a private link and no account. The page shows how far it is, the few values the package lists and the lines under it, in the reader's language and in the words the owner changed. One link can cover several things, such as the bikes of one visit, each with its own steps and price. Mails and texts carry the link, and staff can copy it, renew it or end it on the record. The link is handed out, by mail, text or copy, only while strangers can reach the server, and it goes only to the person the page names. A link ends by itself some days after the row is done, and with the person when they are erased or delete their own details, and personal data is shown only where the package says so and the owner is told at install.
- Updated dependencies [43b869f]
- Updated dependencies [ba2ca2e]
- Updated dependencies [f204fa9]
- Updated dependencies [ae8fc77]
  - @adminium/add-on-contracts@0.4.14

## 0.4.13

### Patch Changes

- @adminium/add-on-contracts@0.4.13

## 0.4.12

### Patch Changes

- @adminium/add-on-contracts@0.4.12

## 0.4.11

### Patch Changes

- 86d0399: A row a visitor adds may name only rows they may see, and that now counts what they hold. Where a list is open only to people who hold something (a membership, an enrolment), a new row that points at one of its rows is refused unless the person holds that row, with the same answer as for a row that does not exist. Until now the filters, the owner and the parent of that list were asked, and not what it is open for, so trying numbers told which rows there are. This is asked where references were asked already: a create seen with a parent, a create with rows below it or a retry key, and a batch. The manifest check now warns where a create should have such a row checked, with the two ways to do it.
  
  A key you made by hand can now be refused where it named a row its person does not hold.
- 5d94e89: A spot out of order is no longer counted as a free place. Where a class's room has its spots picked, the class has no more places than spots to stand on that day: it is full when those are taken, at the door, at the desk and for the waiting list, which opens, and books or offers nobody a place that isn't there. When the spot is back in order the list moves on at once. Somebody booked on a spot that breaks keeps their place, and with it one of the spots that work. A booking rule may name a column of the class where Adminium writes how many spots can be used (`spot.usable`), for a page that counts free places itself.
- @adminium/add-on-contracts@0.4.11

## 0.4.10

### Patch Changes

- @adminium/add-on-contracts@0.4.10

## 0.4.9

### Patch Changes

- 2d1736f: Two short answers for the staff of a membership app. A manager or the front desk can be told how many cancellations for a serious reason wait for the owner: the number only, among the members they look after, for the roles the app names. And whoever manages payments can read all answers to a new price in one list, by plan, instead of opening one membership after another.
- 2755ba7: Apps can tell a minor by their date of birth, and a minor then buys nothing: no order, no payment, no membership. A person whose age is not known is asked for their date of birth first, once; staff change it afterwards. A guardian can add their own child, give them a sign-in of their own from the age the app sets, and invite a second guardian, whom the office still checks. When a child comes of age, they are asked whether their guardian may go on, and the link ends without their yes. Children's classes can be shown to families alone. Adding a child, inviting somebody and giving a child a sign-in each ask for a fresh code, every guardian is mailed when a sign-in is asked for and can take it back until it is used. A child who types the address on the sign-in page instead of opening the invitation is sent it again rather than given an empty account, every one that waits in one mail with who asks and for which child, and whoever reads that mailbox can make an account of their own instead. Nobody else ends an invitation by inviting its address. One person can have at most five such mails sent to others a day.
- bf77b11: You choose which ways staff may record money by hand, in Payments › Ways to pay: bank transfer, till receipt, card terminal, cash, cheque or another way. An installed app can say which ways your business has, for example a studio that records no cash here. The desk payment of a membership, a payment recorded on a record or an invoice, and a refund given outside then take only those. A till receipt needs its number, and one receipt is one payment. If no app says anything, everything works as before.
- 9da922b: A move may wait for the latest of several moments: `requires.time` takes `"latest": true` beside `or`. Somebody moved up from a waiting list keeps the later free cancel when the class itself is moved to another day.
- ec72d86: A member can pause their own membership, by the rules of their plan. An app that maps `memberships.plans.memberPause` and `memberships.pauses` gets it: how long, how many in twelve months, the notice, a fee paid before the pause is booked, and whether the pause moves the end of the minimum term. The member reads the dates, the fee and the term before and after (`memberships.previewPause`), and only that is booked (`memberships.pause`). The pause ends by itself: a declined card then makes the membership past due and is tried again on days 1, 3, 7 and 14. Members paid through a service pause only where its add-on says it can bring a pause back (`resumesAtOnce`). A payment add-on that changes prices from the next period only is no longer offered for an upgrade at once: what it said of itself did not reach the server. If the payment service does not give a pause's fee back, the payment is marked as a refund owed and whoever manages payments is told.
- a984614: A guardian can join a membership for a child. An app that maps `memberships.member.payer` gets it: the guardian names the child they follow when they join (`memberships.start({ for })`), the child is the member and books on it, and the guardian pays. The card, the plan, the end and every other action are the guardian's alone; the child reads that they hold it. Two children on one plan hold one each, and each has a free trial of their own. The public cancel page no longer ends a membership for its member when somebody else pays for it.
- eb1cb89: An app is told that a cancellation for a serious reason opened, and that it was decided. An app that maps `memberships.requests` gets one row per request: its ref, its membership, and `open` or `decided`. The row never says the reason or the decision, and a cancellation that matched no membership has none. The app can then mail the member a way to send a proof, and delete it once the owner decided.
- 31bf439: A membership can start after the withdrawal period. An app that maps `memberships.member.startsAt` (and a `scheduled` status) gets it: a member who does not ask to start at once is `scheduled` until the fifteenth day. Until then it gives nothing and nothing is charged; the first charge, or the first pay link, falls on that day, the minimum term counts from it, and it can be cancelled or withdrawn from before it begins. A payment add-on is told apart a later start from a free trial (`firstChargeFor`). A joining fee charged with a card's first period no longer marks the membership as needing a look.
- 9f443c6: An app's outbox takes up to 96 producers (64 before): the word `outbox.mostProducers`, for more than 64.
- d544a98: An app can have rows about people go by themselves once those people have nothing left: a record class says what holds a person (`keep.while`: a running membership, a pack, a booking), and its rows are deleted so many days after the last of it ended. Nothing goes on a guess: rows about somebody nothing ever held, or whose membership ended on no day it says, stay. A first night, a night after an import and a night that would take an unusual share only count: Record keeping, the audit log and a notice say how many rows would go and from which day, a week on. No copy is left behind, and nothing goes on a night when what holds somebody cannot be read. A manifest whose list would leave a running membership out, or whose table counts for money, the law or another table, is refused.
  
  Each record class that deleted or emptied rows in the night leaves one line in the audit log, with how many.
- 87aded5: A row can take two resources for the same time (`occupies.resource` with two columns): a class takes its teacher and its room. Each is judged under its own lock, and a refusal says which one is taken. A rule with one resource works as before.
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
- b58ee12: An app can let the staff of a row's place put another person on it (`standIn` on a `belongs` way): the front desk and the manager of a location put a stand-in on its class, and only somebody who teaches there. A teacher still neither gives a class away nor takes one. An app without the word works as before.
  
  A class kept only because somebody was booked on it is taken away as soon as its last booking is cancelled, not at the next daily run.
- 6cd77fa: An app can have its dated rows made from a weekly timetable (`timetable` on a table): one class a slot a week, so many weeks ahead, on the venue's clock. Classes to come move with their slot, one changed by hand is left alone column by column, one somebody is in is never deleted, and a cancelled one never comes back. A class that cannot be made is written down and tried again. When booking opens and until when a cancel is free is worked out on every class from the nearest rule. A dry run of a slot's or a closure's save says what would happen to each class.
  
  A change that moved a row's time and the places others book in it, in one save, no longer fails on a table whose rows take a teacher or a room.
- Updated dependencies [ce5ad92]
- Updated dependencies [ec72d86]
- Updated dependencies [31bf439]
- Updated dependencies [442eb59]
  - @adminium/add-on-contracts@0.4.9

## 0.4.8

### Patch Changes

- @adminium/add-on-contracts@0.4.8

## 0.4.7

### Patch Changes

- @adminium/add-on-contracts@0.4.7

## 0.4.6

### Patch Changes

- @adminium/add-on-contracts@0.4.6

## 0.4.5

### Patch Changes

- 8c99d9b: A website chat can say whether someone is there to answer. Each person who answers chats has an "Available" switch; while it is on and a dashboard page of theirs is open (or they did something in the last ten minutes), they count as there. A chat whose settings turn on "Show as open only while someone is available" tells its window `here` in its config and polls, so a website can show a green dot only while someone is in. Its hours are unchanged: with nobody there in hours, automatic answers still reply and the chat waits for a person. Chats that never turn it on behave exactly as before.
- 5b8306a: A website chat can know a visitor who is signed in on one of your listed websites. Under Privacy and public pages, "Your websites", a website may hold one Ed25519 public key for its signed-in visitors (`POST /api/v1/privacy/websites/identity-key`, for whoever manages privacy, audited by the key's fingerprint and never the key; a website removed takes its key with it). That website's pages hand the chat window a short-lived token they sign; the chat checks the signature, its audience (`<public address>/x/chat/<add-on>`), its ten minutes and that it was never used before, and marks the conversation with the website, the account and when it was first and last checked. The address it proved becomes the conversation's e-mail, which the window can no longer change. A token that fails any check is ignored, and the chat goes on as a stranger's; the chat's status read counts the day's refusals by reason. Being signed in is checked again on every new page and every ten minutes: another person, or nobody, signed in starts the window afresh, and a signed-in chat not checked for 25 minutes is lost to the window that holds it until the same account checks in again. "Make a ticket" from a chat checked in the last fifteen minutes, and a question left outside hours by a signed-in visitor, open a confirmed ticket for that person's customer, worked at once; the question needs no typed address, and its "received" mail carries none of the visitor's words, at most three a day per address. Live chat needs its four new optional columns (`verified_site`, `verified_account`, `verified_at`, `verified_last_at`) for any of this; without them nothing changes.
- f29033d: A help desk has a trusted door for another service: `POST /api/v1/desk/:connectionId/:table/requests`, sent with a staff API key whose role holds the desk's new `intake` right (`desk:@:intake` on an app's role, from Adminium 0.4.5). For a person the service has signed in (`proof: "signed-in"`), the request is worked at once: their customer is found or made and confirmed, the clocks run, the team's next person is picked, the desk's "received" mail goes in the desk's own words alone, and the account facts sent with it (an account id, a plan, a number of deployments) are kept as a note of the person's own, which an erase of them takes away. For a guest (`proof: "none"`), it is the web form's guest exactly: the request waits for the confirm link mailed to them, and `resend` with the same event mails it again. The caller's event id makes a repeat write nothing; a repeat with other words is refused. The answer holds only whether it was written, whether it waits for its confirm, and its code. Only a key whose role holds the `intake` right and nothing else passes, never a person or a Super Admin key, and the desk's own web form being off does not close it. A mailbox may be sent at most 3 signed-in requests a day, and a key at most 300 a day and 120 an hour, each event counted once however often it is sent. A retry of a request since merged away or gone is answered without its code. `GET` on the same address tells the service which kinds the desk takes now. The install check says which roles' keys may open requests this way.
- Updated dependencies [c2cb773]
- Updated dependencies [f22aabe]
  - @adminium/add-on-contracts@0.4.5

## 0.4.4

### Patch Changes

- b072fd6: A formula compares two columns of its row with `same` (`formula.same`): two links naming one row, two numbers by value, or the same text, both filled. An `eq` or `neq` whose value names another column that its own column can never hold, which was always false and said nothing, is refused at install. Needs Adminium 0.4.4.
- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- b072fd6: A staff table may say whether each person has a second factor: `rules.secondFactor: { user }` on a yes/no column with a default (`column.secondFactor`). Adminium keeps it when the row is written and on every row naming the person when they set one up or take it off; it is read under the normal table grant, and a write that would change it is refused (`ADMINIUM_DECIDES`). Needs Adminium 0.4.4.
- b072fd6: A buyer withdraws from their own purchase online. A payable's `withdraw` (`payments.withdraw`) names the withdrawal table and its link, the days counted from a moment of the purchase, the purchase's columns with what is given back and kept (worked out by the app), the right given up (a digital course started at once) and the move. `POST /public/records/:ref/:id/withdraw` (`payments.withdraw()` in the public client) writes the withdrawal row, moves the purchase so its gate closes, and starts a refund of that amount on its online payment; refused as `PUBLIC_WITHDRAW_REFUSED` (`window`, `no-right`, `not-paid`, `already`), somebody else's purchase is not there, and a browser that names an amount is refused. The legal kit's withdrawal builders take the table's name, so an app's own `withdrawals` table no longer clashes with them. Needs Adminium 0.4.4.
- @adminium/add-on-contracts@0.4.4

## 0.4.3

### Patch Changes

- d254733: An app's outbox reaches an add-on that only a part of the app needs. A producer of a part whose feature needs the add-on (or one gated by such a feature) may read that add-on's settings — a reminder dated by Invoices' own ladder — while the app only suggests the add-on (`outbox.settingInPart`); any other producer is still refused one. The part's mail may carry the add-on's document through the outbox's link to a table of the part (`emailTemplates.attachInPart`): installed without the add-on, the part is left out with the link, and a template no kind sends any more drops its document and the lines said only beside it, while one a kind outside the part still sends keeps it, so that install is refused unless the document is optional. Needs Adminium 0.4.3.
- @adminium/add-on-contracts@0.4.3

## 0.4.2

### Patch Changes

- 7887b96: The enrol door opens a third way: `{ "way": "membership" }`, for a member whose plan opens the course. `publicAccess.enrol.membership` names the member table and the enrolment's link to it, the plans (with conditions that leave out a plan that gives credits), and what a plan opens: every course (`everything`, a column of the plan row such as `covers: "all"`), the courses its link table names (`cover`, a collection), or both. The door writes the enrolment naming the person's own current membership; a plan that does not open the course is refused (`plan`), and so is a person with no current membership of their own (`membership`). A gate source that would open on such an enrolment without a `member` condition on that link is refused at install, so a member who stops paying loses the course at once, the enrolment and their progress kept. Needs Adminium 0.4.2.
- 985cec2: An add-on's ledger action may let an app's sample rows post into it (`"sample": true` on the action). Once the app's rows for that add-on are in, each of the app's own sample rows that a rule posts into such an action on its create has the rule's `post` phase run through the write service, so the add-on's own code writes its rows (a payee's share of a sample payment) and every check of a real save holds. What it wrote leaves with the sample, adding again posts nothing twice, and a refused posting takes the app's rows for the add-on out again (`SAMPLE_POST_REFUSED`). Never on an action that holds or decides an amount. Needs Adminium 0.4.2.
- @adminium/add-on-contracts@0.4.2

## 0.4.1

### Patch Changes

- 8f963b3: An app's people may read an add-on's rows that their own app row links: an affiliate signed in to the app reads their own Earnings lines. The add-on lets a table be read (`requiredSchema.tables[].publicRead: { via, columns }`), and the app says through which of its rows (`publicReads: [{ addOn, table, select, through: { table, link, via } }]`). Read only, through the parent entry's whole scope at each request; the read rides the app's key while the add-on is here for the app and lets it be read. Words `publicReads` and `table.publicRead`, from 0.4.1.
- b1beece: Two words for an app's own sums (plan 92 LA56). `issues[].per`: one issued row per distinct value of some of its columns, made by the first watched row and found again by the next (a member's course in a month), kept unique by the made table so two at once make one; `link` is then optional, and a value `{ "monthOf": "<column>" }` writes the first day of the month a date or moment falls in on the business's calendar. `rollup.within: { column, from, to }`: a total of only the child rows whose date falls between two of the row's own columns, counted again when a child's date or the row's bounds move. Words `issues.per`, `issues.monthOf` and `rollup.within`, from 0.4.1.
- @adminium/add-on-contracts@0.4.1

## 0.4.0

### Patch Changes

- 8f49f94: A price add-on's groups may name a yes/no column (`adjuster.person.groups.active`): a person whose row says no is out of the group while the row is kept, so a group can follow a membership, joined while it runs and left when it ends.
- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- 551fc9a: A website chat and a support desk work together. A person answering a chat who is an active agent of the desk makes a ticket of it, or adds it to an open ticket found by its code, subject or name; anyone else is refused with `DESK_NOT_AGENT`. Such a ticket is nobody's customer, its address is not confirmed, and replies are not e-mailed until it is. The chat's lines are kept on the ticket, staff-only, and later lines follow them. A question left outside hours becomes a ticket that nobody has taken yet. A chat can be handed to a colleague who may answer it, who is told. A closed chat that became a ticket can tell the visitor "We've passed this to our support team". The inbox is ordered, counted, paged and searched on the server, and a personal column is searched only for someone who may read it. The settings name the app chats become tickets in, and the Holiday Calendars set the hours close on.
- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- 8f0569f: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- cf0edcb: A support desk takes its requests in: a received mail opens a ticket (its customer found by address, its code made by the app's own number and format, its routing rules run, the team's next person picked, its clocks started), joins its ticket (Waiting and Solved come back to Open, the address confirmed, Cc's added), follows up a closed one, or waits for a person in full with its files. A web form's guest opens a ticket that is nobody's work until its address is confirmed. A ticket's state moves with its history and its clocks. A person who leaves hands their open tickets back to their team. A mailbox or the Resend account can name a desk as its reader.
- 44afeb7: A support desk keeps who sent held mail, and holds back more of what a stranger can send. A message or note let in from held mail keeps that mail's own address in the new `address` and `address_key` columns of the desk's messages and notes, and is nobody's customer unless the address is the ticket's own. Letting in held mail as the customer's message asks to confirm whenever the sender is not the ticket's customer, whatever the mail was held for and whichever ticket it goes to. Held mail that came with no ticket is listed and let in only for the inboxes a person can reach. Marking a ticket as spam marks its sender as well only for someone with the release right, and a sender's mark covers every `+tag` and Gmail-dot spelling of their mailbox. A reply on a chat ticket whose address nobody confirmed is refused with `DESK_ADDRESS_UNCONFIRMED`; a note still works. A bounce for a Cc's copy no longer marks the customer's reply as bounced, and a bounce has to name the address the reply went to. Confirm mails are limited to three a ticket and five a mailbox a day (`DESK_CONFIRM_LIMIT`), and a new one ends the link before. An acknowledgement goes to the sender alone, and one sender opens at most ten tickets an hour. A mail too large to read is checked for loops like any other. A help-centre miss is counted once a day per visitor and at most 500 a day per desk, and more searches that look like personal details are kept out. The web form takes one bare address only.
- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- b9c597b: A desk's merge and its undo keep the reply tokens sent before: a customer's reply with an old token lands where the ticket went, and comes home with the undo. An erase writes a line of the ticket's history, and a merge of an erased ticket is never undone. Staff can ask a customer to confirm an address nothing has proved ("Ask them to confirm"): the desk's confirm mail, at most once in ten minutes; the press joins the ticket to its customer and starts a chat ticket's clocks.
- a140247: A help desk merges a ticket into another of the same customer, undoes the merge, splits messages off into a new ticket, and follows up a closed request. Every row a merge moves is written down, so its undo plays them back; the merged ticket's clocks stop, and run on after the undo from the minutes they had. A reply to a merged ticket lands where it went, and goes home with the undo. A desk's shared saved replies, and another person's own, are now its macros right's.
- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- ae6e2b0: A support desk's writing verbs (reply, note, state, priority, team, tags, assign, take, spam, Cc, merge, split, follow-up, ask to confirm, and each ticket of a bulk action) now need the person's update reach of the ticket, not only their read reach: a ticket they read but may not change answers `403 FORBIDDEN` with `reason: DESK_NO_UPDATE_REACH` (a bulk line says `DESK_NO_UPDATE_REACH`). Taking a colleague's ticket and moving one to another team are the assign right's (`409 DESK_ASSIGN_RIGHT`). A saved reply's preview fills nothing from a column the person sees masked. The customer list searches only the columns the reader sees whole, the second addresses only for a reader of their table, and takes the latest contact from a ticket the reader reaches. A merge's undo pages through every row it moved, so a merge of more than 5,000 rows is undone too; asking a customer to confirm checks its ten minutes under the ticket's lock, so two presses send one mail. A chat line kept on a ticket keeps the visitor's address (`chatLines.address`, a column a desk now declares) and a key naming its chat add-on; "Add to a ticket" tests the reach of the ticket the lines land on after a merge. A person's download and erase follow whose words they are: a mail or a chat of theirs let in on somebody else's ticket is theirs, somebody else's on theirs is not; a note's files are in the download and go with a note of theirs; a file is read or purged only when its stored file is bound to the desk's own row; a purged file's name goes from the received mail's part and the guest's upload it came from; the audited images of the tickets a desk's erase finds lose their words. The download is written as it is made, one file at a time, at most 20,000 rows of a table (`desk-left-out` says what was left). The second erase run, a quarter of an hour on, asks again whether the asker may and refuses a staff account's address.
- f98d054: A help desk's staff can mark a ticket as spam: it leaves every queue and figure and waits under held mail, and "Not spam" puts it back with its clocks running on. Later mail from that sender is held as spam, telling nobody, until somebody who may release mail lets them always through; that list can be read and a sender taken off it. Staff can also add, keep and take off a ticket's Cc's, never one of the desk's own addresses.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 2670017: A text formula may choose between texts: `{ "if": [<condition>, <text>, <text>] }`, each branch a text column of the row, a `join`, `shortName`, `initials` or another such `if` (a name in full where the person chose so, else its initials). Word `formula.textIf`, from 0.4.0-rc.20.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.
- c06398e: A write an entry keeps for the guardian: `guardian: { writes, stamp, only: true }`. The student the row is about reads it and never makes those writes themselves (a minor cannot approve their own purchase); their own write answers `404`, and the entry takes no other write. Word `publicAccess.guardian.only`, from 0.4.0-rc.19.
- c06398e: A guardian link's proofs are of the addresses they were made from. When the sign-in address of the guardian changes, by any writer, every proof of the link goes; when the student's changes, the student's accept goes. A link no longer proved leaves the active state, to `guardians.state.invited` (word `publicAccess.guardians.invited`, from 0.4.0-rc.19), or ends where the app names no such state.
- ada9764: A list of files a signed-in person reads back: an entry's `files` may name a `json` column holding a list of files (a learner's on a hand-in), and `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for among those the row holds. Word `publicAccess.files.list`, from 0.4.0-rc.20. A change of a list column keeps the files the row already holds (it was refused `file-not-here` when nothing else read the stored row), and a written list answers as an array on SQLite too.
- 31f1c91: The holds gate reads what a school needs. A row source's conditions take an empty or a filled column, a time that has come or not yet gone (`notAfter`/`notBefore` now or today, `orEmpty`), and a column naming a current membership of the same person (`member`: a credit spent while its membership lasts). `match.through` follows up to three link tables, each with conditions of its own (a programme between its dates, a class's releases). `after` drips a row open a number of days after the held row's moment. `requires` shuts a row while it needs something the person has not done (the earlier lesson complete). `via` holds a person's own row through the gated row it names (a lesson's progress), and `changes` gates updates, replaces and deletes, never letting a change move what decides the holding. A gated entry may offer files. No public entry may write a column a gate reads, or make, change or remove a link row it reads (an install check). Entry filters take `not-after-now` and `not-before-now` (released rows). A manifest may declare 128 public entries. Every gate list is built through the filter compiler, so a boolean condition binds on SQLite and a plan covering more than 200 rows no longer answers 400.
- fbda9c6: An app's role may give `holds:@:enrol`: making a row a public entry's `holds` reads (an enrolment, a credit, an accepted application, a class place), or moving a column it reads, from the dashboard, a bulk edit, an undo or a person's import, is for a holder of that right (or the Super Admin). The payments engine, the app's own rules and its sample rows are not asked, and a removal needs only the table's grant.
- 0883007: An app may issue a row when another moves (`issues`): when a watched column moves into some values (an enrolment complete), Adminium makes one row of another table for it (its certificate), after the save, once per watched row, with values from the watched row or the row a link names, today on the business's calendar and so many months on; the made table's own code and stamps fill the rest, and the new row is announced as any is. Word `issues`.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 091405a: A ledger may declare up to 24 actions (16 before); an add-on with more than sixteen needs this release.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- ec9a0a0: A role whose reach counts a listing only while a column holds a value (`listedWhile`) is refused at install when the same role may write that column on the listing table, by a change or a new row: a teacher could tick their own listing's `grades` and grade the course. Keep the column out of the role's `writable` and `creatable` there, or its values off the counted ones.
- 6dc2f7a: A number the server measures: `publicAccess[].measured: { column, at }`. A create through the entry counts none of it; a change keeps at most what the row held plus the seconds since the last counted save, so one save of a day completes no lesson. Staff writes are not measured. Word `publicAccess.measured`, from 0.4.0-rc.19.
- ac382a7: A membership's periods may name the plan each one pays for (`periods.plan`): the plan in force, or the one a change brings in. An app reads a period's credits from it.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- 519ba24: An outbox producer may run by the clock (`every`: daily at a time, or weekly on a day, on the venue's clock), one message a row each time, and `each` now works on a reminder (`before`) and on such a producer: a class tomorrow told to every member, a guardian's Monday mail. Words `outbox.every` and `outbox.eachByClock`, from 0.4.0-rc.19.
- c0f677a: An app's outbox takes up to 64 producers, as many as it may have email templates (32 before). More than 32 is the word `outbox.moreProducers`, from 0.4.0-rc.19.
- 519ba24: An outbox producer may write to staff (`staff`): each person who signs in here that the app's own staff rows name, reached from the row the message is about through its link tables (a course's teachers), or every staff row a condition keeps (the office), at their own sign-in address. With `every`, a daily staff digest. Word `outbox.staff`, from 0.4.0-rc.19.
- 1e54dc0: An outbox producer's `where` may be a list of 2–4 conditions that must all hold, such as a voucher with an address that is not one whose holder is told elsewhere.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.
- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 8f0992a: A public entry may carry a `name`, unique on its key, and a child names its parent by it: `visibleWith.entry` and `holds.via.entry`. A catalogue anyone reads and the courses a person holds can be two entries of one table, the outline a child of the catalogue and a course's posts held through the held courses. A row may be held through a row that is itself held through another (a report through its post through its course): two steps, never three. Words `publicAccess.name` and `publicAccess.holds.viaTwo`, from 0.4.0-rc.19.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- 0883007: A record class may keep rows that belong to no person (`recordClasses[]` without `person`): a class's recordings, removed on their day. They are swept as any class's and never kept by a hold on somebody; such a class neither bundles nor names a law. Word `recordClasses.noPerson`.
- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- 0883007: An app's sample may bring members whose staff actions work: with `sampleData.memberships`, each member row the sample adds is recorded as Adminium's own test membership as the row reads (customer, plan, status, paid-through day, renewal, trial), with the sample's period rows that name it as its periods; "Remove sample data" ends them. A row that does not read is left and logged. Word `sampleData.memberships`.
- d5a4827: **A sample can ship a PDF.** A sample's `assets` may now include a `.pdf`, and a row may give it to a column of one download whose `accept` names `pdf`, such as a help article's manual. A sample ships no other file into such a column. The PDF is held to what an upload of it is held to: it must be a PDF by its first bytes, no larger than the column's `maxBytes` or the installation's `files.maxBytes`, and it is stored in the Files library as `application/pdf`, owned by its row. It leaves with the sample. A manifest whose sample ships a PDF needs Adminium 0.4.0 (`sampleData.pdfAssets`), and `adminium app check` asks for that floor.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).
- a76deb4: A seats entry takes GET and POST alone: a change would move a holder into a full or closed purchase.
- 3277c0d: A session code is checked on the plain create alone, so an entry with one now takes only GET, POST and DELETE, and no retry key, dry run, price check, agreement, person found by address, child rows, shared link or payment; no other public entry may write the session column of its table. The server also refuses, on every install, a change, batch or tree write that names a coded session column: a student could move a mark to a session whose code they never typed.
- decd2ff: A watcher of a column a total moves after a save (an issue's `when`, an outbox producer's `onChange`, a rule's `changedColumn`) is refused unless the column is a formula over the total that carries `"announce": true`: a rollup, its balance, or an unannounced formula over one is never told of its move, so such a watcher never fired. The settled move of an announced formula is heard by all of them, and by open screens. A rule made by hand on such a column is refused at the save the same way.
- 8f0992a: The formulas `shortName` ("Ana Sousa" → "Ana S.") and `initials` ("A. S.") fill a text column from a person's name. A copy with `follow` puts the short name on rows a role reaches without the person's row (an open-teaching instructor's marking, a post's author), kept in step with the name and emptied when it is erased. Word `formula.shortName`, from 0.4.0-rc.19.
- 1851f7c: A row staff make for somebody new can now make its person. An app entry that finds its person by address (`publicAccess[].identity`) may add `"staff": true`. A row staff then make on the dashboard's own form, with the person's link empty and an address nobody has, makes a new person with that address and the `fill` columns, and is linked to them, as a guest's would be. A walk-in booked at the desk is then asked for a review like a guest. An address already on file, in any case, links nobody, so a typo never hands a stranger's account the row. The word needs Adminium 0.4.0-rc.10.
- 1b808d2: A stored total refused because a role reaches only some of the rows it counts now says the way out it already had: reach those rows through the row they are counted on (`{ "via": "<link>" }` among the child's ways), beside working it out when read or keeping the column from that role.
- 0883007: A `visibleWith` chain may end on a list anyone reads (no claim, session, holding or code): its children are read by anyone, only where the list's own filters keep the parent row — a published course's modules and lesson titles, and a draft's none. Such a child only reads, asks no session, serves no file and shows no personal data. Word `publicAccess.visibleWith.open`.
- Updated dependencies [fa24237]
- Updated dependencies [acc9667]
- Updated dependencies [fdf9420]
- Updated dependencies [1e54dc0]
- Updated dependencies [33209f6]
- Updated dependencies [acc9667]
  - @adminium/add-on-contracts@0.4.0

## 0.4.0-rc.20

### Patch Changes

- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- 2670017: A text formula may choose between texts: `{ "if": [<condition>, <text>, <text>] }`, each branch a text column of the row, a `join`, `shortName`, `initials` or another such `if` (a name in full where the person chose so, else its initials). Word `formula.textIf`, from 0.4.0-rc.20.
- ada9764: A list of files a signed-in person reads back: an entry's `files` may name a `json` column holding a list of files (a learner's on a hand-in), and `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for among those the row holds. Word `publicAccess.files.list`, from 0.4.0-rc.20. A change of a list column keeps the files the row already holds (it was refused `file-not-here` when nothing else read the stored row), and a written list answers as an array on SQLite too.
- decd2ff: A watcher of a column a total moves after a save (an issue's `when`, an outbox producer's `onChange`, a rule's `changedColumn`) is refused unless the column is a formula over the total that carries `"announce": true`: a rollup, its balance, or an unannounced formula over one is never told of its move, so such a watcher never fired. The settled move of an announced formula is heard by all of them, and by open screens. A rule made by hand on such a column is refused at the save the same way.
- 1b808d2: A stored total refused because a role reaches only some of the rows it counts now says the way out it already had: reach those rows through the row they are counted on (`{ "via": "<link>" }` among the child's ways), beside working it out when read or keeping the column from that role.
- @adminium/add-on-contracts@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- 8f0992a: The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.19.
- 519ba24: A guardian invitation can end: `guardians.expires` names a moment of the link. Past it, a link not yet active is proved, accepted and confirmed by nobody (`PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors); the doors' answers say when it ends. Word `publicAccess.guardians.expires`, from 0.4.0-rc.19.
- c06398e: A write an entry keeps for the guardian: `guardian: { writes, stamp, only: true }`. The student the row is about reads it and never makes those writes themselves (a minor cannot approve their own purchase); their own write answers `404`, and the entry takes no other write. Word `publicAccess.guardian.only`, from 0.4.0-rc.19.
- c06398e: A guardian link's proofs are of the addresses they were made from. When the sign-in address of the guardian changes, by any writer, every proof of the link goes; when the student's changes, the student's accept goes. A link no longer proved leaves the active state, to `guardians.state.invited` (word `publicAccess.guardians.invited`, from 0.4.0-rc.19), or ends where the app names no such state.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- ec9a0a0: A role whose reach counts a listing only while a column holds a value (`listedWhile`) is refused at install when the same role may write that column on the listing table, by a change or a new row: a teacher could tick their own listing's `grades` and grade the course. Keep the column out of the role's `writable` and `creatable` there, or its values off the counted ones.
- 6dc2f7a: A number the server measures: `publicAccess[].measured: { column, at }`. A create through the entry counts none of it; a change keeps at most what the row held plus the seconds since the last counted save, so one save of a day completes no lesson. Staff writes are not measured. Word `publicAccess.measured`, from 0.4.0-rc.19.
- 519ba24: An outbox producer may run by the clock (`every`: daily at a time, or weekly on a day, on the venue's clock), one message a row each time, and `each` now works on a reminder (`before`) and on such a producer: a class tomorrow told to every member, a guardian's Monday mail. Words `outbox.every` and `outbox.eachByClock`, from 0.4.0-rc.19.
- c0f677a: An app's outbox takes up to 64 producers, as many as it may have email templates (32 before). More than 32 is the word `outbox.moreProducers`, from 0.4.0-rc.19.
- 519ba24: An outbox producer may write to staff (`staff`): each person who signs in here that the app's own staff rows name, reached from the row the message is about through its link tables (a course's teachers), or every staff row a condition keeps (the office), at their own sign-in address. With `every`, a daily staff digest. Word `outbox.staff`, from 0.4.0-rc.19.
- 8f0992a: A public entry may carry a `name`, unique on its key, and a child names its parent by it: `visibleWith.entry` and `holds.via.entry`. A catalogue anyone reads and the courses a person holds can be two entries of one table, the outline a child of the catalogue and a course's posts held through the held courses. A row may be held through a row that is itself held through another (a report through its post through its course): two steps, never three. Words `publicAccess.name` and `publicAccess.holds.viaTwo`, from 0.4.0-rc.19.
- a76deb4: A seats entry takes GET and POST alone: a change would move a holder into a full or closed purchase.
- 3277c0d: A session code is checked on the plain create alone, so an entry with one now takes only GET, POST and DELETE, and no retry key, dry run, price check, agreement, person found by address, child rows, shared link or payment; no other public entry may write the session column of its table. The server also refuses, on every install, a change, batch or tree write that names a coded session column: a student could move a mark to a session whose code they never typed.
- 8f0992a: The formulas `shortName` ("Ana Sousa" → "Ana S.") and `initials` ("A. S.") fill a text column from a person's name. A copy with `follow` puts the short name on rows a role reaches without the person's row (an open-teaching instructor's marking, a post's author), kept in step with the name and emptied when it is erased. Word `formula.shortName`, from 0.4.0-rc.19.
- @adminium/add-on-contracts@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- 0883007: An app may issue a row when another moves (`issues`): when a watched column moves into some values (an enrolment complete), Adminium makes one row of another table for it (its certificate), after the save, once per watched row, with values from the watched row or the row a link names, today on the business's calendar and so many months on; the made table's own code and stamps fill the rest, and the new row is announced as any is. Word `issues`.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 0883007: A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
- 0883007: A record class may keep rows that belong to no person (`recordClasses[]` without `person`): a class's recordings, removed on their day. They are swept as any class's and never kept by a hold on somebody; such a class neither bundles nor names a law. Word `recordClasses.noPerson`.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- 0883007: An app's sample may bring members whose staff actions work: with `sampleData.memberships`, each member row the sample adds is recorded as Adminium's own test membership as the row reads (customer, plan, status, paid-through day, renewal, trial), with the sample's period rows that name it as its periods; "Remove sample data" ends them. A row that does not read is left and logged. Word `sampleData.memberships`.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).
- 0883007: A `visibleWith` chain may end on a list anyone reads (no claim, session, holding or code): its children are read by anyone, only where the list's own filters keep the parent row — a published course's modules and lesson titles, and a draft's none. Such a child only reads, asks no session, serves no file and shows no personal data. Word `publicAccess.visibleWith.open`.
- Updated dependencies [acc9667]
- Updated dependencies [acc9667]
  - @adminium/add-on-contracts@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- 31f1c91: The holds gate reads what a school needs. A row source's conditions take an empty or a filled column, a time that has come or not yet gone (`notAfter`/`notBefore` now or today, `orEmpty`), and a column naming a current membership of the same person (`member`: a credit spent while its membership lasts). `match.through` follows up to three link tables, each with conditions of its own (a programme between its dates, a class's releases). `after` drips a row open a number of days after the held row's moment. `requires` shuts a row while it needs something the person has not done (the earlier lesson complete). `via` holds a person's own row through the gated row it names (a lesson's progress), and `changes` gates updates, replaces and deletes, never letting a change move what decides the holding. A gated entry may offer files. No public entry may write a column a gate reads, or make, change or remove a link row it reads (an install check). Entry filters take `not-after-now` and `not-before-now` (released rows). A manifest may declare 128 public entries. Every gate list is built through the filter compiler, so a boolean condition binds on SQLite and a plan covering more than 200 rows no longer answers 400.
- fbda9c6: An app's role may give `holds:@:enrol`: making a row a public entry's `holds` reads (an enrolment, a credit, an accepted application, a class place), or moving a column it reads, from the dashboard, a bulk edit, an undo or a person's import, is for a holder of that right (or the Super Admin). The payments engine, the app's own rules and its sample rows are not asked, and a removal needs only the table's grant.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.
- 33209f6: Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
- Updated dependencies [33209f6]
  - @adminium/add-on-contracts@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.
- @adminium/add-on-contracts@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- 8f49f94: A price add-on's groups may name a yes/no column (`adjuster.person.groups.active`): a person whose row says no is out of the group while the row is kept, so a group can follow a membership, joined while it runs and left when it ends.
- 091405a: A ledger may declare up to 24 actions (16 before); an add-on with more than sixteen needs this release.
- ac382a7: A membership's periods may name the plan each one pays for (`periods.plan`): the plan in force, or the one a change brings in. An app reads a period's credits from it.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- Updated dependencies [fdf9420]
  - @adminium/add-on-contracts@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- 1e54dc0: An outbox producer's `where` may be a list of 2–4 conditions that must all hold, such as a voucher with an address that is not one whose holder is told elsewhere.
- Updated dependencies [1e54dc0]
  - @adminium/add-on-contracts@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- 1851f7c: A row staff make for somebody new can now make its person. An app entry that finds its person by address (`publicAccess[].identity`) may add `"staff": true`. A row staff then make on the dashboard's own form, with the person's link empty and an address nobody has, makes a new person with that address and the `fill` columns, and is linked to them, as a guest's would be. A walk-in booked at the desk is then asked for a review like a guest. An address already on file, in any case, links nobody, so a typo never hands a stranger's account the row. The word needs Adminium 0.4.0-rc.10.
- @adminium/add-on-contracts@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- @adminium/add-on-contracts@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- 551fc9a: A website chat and a support desk work together. A person answering a chat who is an active agent of the desk makes a ticket of it, or adds it to an open ticket found by its code, subject or name; anyone else is refused with `DESK_NOT_AGENT`. Such a ticket is nobody's customer, its address is not confirmed, and replies are not e-mailed until it is. The chat's lines are kept on the ticket, staff-only, and later lines follow them. A question left outside hours becomes a ticket that nobody has taken yet. A chat can be handed to a colleague who may answer it, who is told. A closed chat that became a ticket can tell the visitor "We've passed this to our support team". The inbox is ordered, counted, paged and searched on the server, and a personal column is searched only for someone who may read it. The settings name the app chats become tickets in, and the Holiday Calendars set the hours close on.
- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- cf0edcb: A support desk takes its requests in: a received mail opens a ticket (its customer found by address, its code made by the app's own number and format, its routing rules run, the team's next person picked, its clocks started), joins its ticket (Waiting and Solved come back to Open, the address confirmed, Cc's added), follows up a closed one, or waits for a person in full with its files. A web form's guest opens a ticket that is nobody's work until its address is confirmed. A ticket's state moves with its history and its clocks. A person who leaves hands their open tickets back to their team. A mailbox or the Resend account can name a desk as its reader.
- 44afeb7: A support desk keeps who sent held mail, and holds back more of what a stranger can send. A message or note let in from held mail keeps that mail's own address in the new `address` and `address_key` columns of the desk's messages and notes, and is nobody's customer unless the address is the ticket's own. Letting in held mail as the customer's message asks to confirm whenever the sender is not the ticket's customer, whatever the mail was held for and whichever ticket it goes to. Held mail that came with no ticket is listed and let in only for the inboxes a person can reach. Marking a ticket as spam marks its sender as well only for someone with the release right, and a sender's mark covers every `+tag` and Gmail-dot spelling of their mailbox. A reply on a chat ticket whose address nobody confirmed is refused with `DESK_ADDRESS_UNCONFIRMED`; a note still works. A bounce for a Cc's copy no longer marks the customer's reply as bounced, and a bounce has to name the address the reply went to. Confirm mails are limited to three a ticket and five a mailbox a day (`DESK_CONFIRM_LIMIT`), and a new one ends the link before. An acknowledgement goes to the sender alone, and one sender opens at most ten tickets an hour. A mail too large to read is checked for loops like any other. A help-centre miss is counted once a day per visitor and at most 500 a day per desk, and more searches that look like personal details are kept out. The web form takes one bare address only.
- b9c597b: A desk's merge and its undo keep the reply tokens sent before: a customer's reply with an old token lands where the ticket went, and comes home with the undo. An erase writes a line of the ticket's history, and a merge of an erased ticket is never undone. Staff can ask a customer to confirm an address nothing has proved ("Ask them to confirm"): the desk's confirm mail, at most once in ten minutes; the press joins the ticket to its customer and starts a chat ticket's clocks.
- a140247: A help desk merges a ticket into another of the same customer, undoes the merge, splits messages off into a new ticket, and follows up a closed request. Every row a merge moves is written down, so its undo plays them back; the merged ticket's clocks stop, and run on after the undo from the minutes they had. A reply to a merged ticket lands where it went, and goes home with the undo. A desk's shared saved replies, and another person's own, are now its macros right's.
- 73462c3: **A desk's own mail, and what it tells its staff.** A desk app's mail to its customers now comes from built-in email templates, in all eight languages, each with a plain-text part: confirm your address (from the web form, or after a chat or a mail that needs one), the personal link, we got your request (with the hours its team answers in), an agent's reply under their first name, the copy a Cc gets, solved (with how long a reply opens it again), "Did we help?" once a day after the solve when the app's `ratings_on` is set, and the follow-up opened for a closed request. Staff get three new notices, each with its own switch in their notification settings: a ticket assigned to them, a target in its last quarter (to the assignee, else the team's leads when the app keeps a `lead` column, else the team), and the team's week, the same note for everyone on a team in the hour the desk opens on Monday, with team totals only. None of them carries what a customer wrote. The server's own built-in mails also read in a dark mail client's dark palette; a template a person built keeps one palette.
- ae6e2b0: A support desk's writing verbs (reply, note, state, priority, team, tags, assign, take, spam, Cc, merge, split, follow-up, ask to confirm, and each ticket of a bulk action) now need the person's update reach of the ticket, not only their read reach: a ticket they read but may not change answers `403 FORBIDDEN` with `reason: DESK_NO_UPDATE_REACH` (a bulk line says `DESK_NO_UPDATE_REACH`). Taking a colleague's ticket and moving one to another team are the assign right's (`409 DESK_ASSIGN_RIGHT`). A saved reply's preview fills nothing from a column the person sees masked. The customer list searches only the columns the reader sees whole, the second addresses only for a reader of their table, and takes the latest contact from a ticket the reader reaches. A merge's undo pages through every row it moved, so a merge of more than 5,000 rows is undone too; asking a customer to confirm checks its ten minutes under the ticket's lock, so two presses send one mail. A chat line kept on a ticket keeps the visitor's address (`chatLines.address`, a column a desk now declares) and a key naming its chat add-on; "Add to a ticket" tests the reach of the ticket the lines land on after a merge. A person's download and erase follow whose words they are: a mail or a chat of theirs let in on somebody else's ticket is theirs, somebody else's on theirs is not; a note's files are in the download and go with a note of theirs; a file is read or purged only when its stored file is bound to the desk's own row; a purged file's name goes from the received mail's part and the guest's upload it came from; the audited images of the tickets a desk's erase finds lose their words. The download is written as it is made, one file at a time, at most 20,000 rows of a table (`desk-left-out` says what was left). The second erase run, a quarter of an hour on, asks again whether the asker may and refuses a staff account's address.
- f98d054: A help desk's staff can mark a ticket as spam: it leaves every queue and figure and waits under held mail, and "Not spam" puts it back with its clocks running on. Later mail from that sender is held as spam, telling nobody, until somebody who may release mail lets them always through; that list can be read and a sender taken off it. Staff can also add, keep and take off a ticket's Cc's, never one of the desk's own addresses.
- cdca476: A help desk's staff can work its tickets: reply by mail (checked before it goes, with its own Message-ID, its files, and the line to answer above), leave notes, set the state, priority, person, team and tags, use saved replies, act on many tickets at once, and release or block held mail. A reply's clocks and its later state follow the mail: Waiting or Solved only once it has gone. New requests are acknowledged, solved ones close after the desk's days, and an edit to the hours puts their version up.
- d5a4827: **A sample can ship a PDF.** A sample's `assets` may now include a `.pdf`, and a row may give it to a column of one download whose `accept` names `pdf`, such as a help article's manual. A sample ships no other file into such a column. The PDF is held to what an upload of it is held to: it must be a PDF by its first bytes, no larger than the column's `maxBytes` or the installation's `files.maxBytes`, and it is stored in the Files library as `application/pdf`, owned by its row. It leaves with the sample. A manifest whose sample ships a PDF needs Adminium 0.4.0 (`sampleData.pdfAssets`), and `adminium app check` asks for that floor.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- @adminium/add-on-contracts@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- 31875d6: **An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- @adminium/add-on-contracts@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.1

## 0.4.0-rc.0

### Patch Changes

- @adminium/add-on-contracts@0.4.0-rc.0

## 0.3.99

### Patch Changes

- @adminium/add-on-contracts@0.3.99

## 0.3.98

### Patch Changes

- @adminium/add-on-contracts@0.3.98

## 0.3.97

### Patch Changes

- @adminium/add-on-contracts@0.3.97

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
  - @adminium/add-on-contracts@0.3.96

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
  - @adminium/add-on-contracts@0.3.95

## 0.3.94

### Patch Changes

- @adminium/add-on-contracts@0.3.94

## 0.3.93

### Patch Changes

- @adminium/add-on-contracts@0.3.93

## 0.3.93-rc.1

### Patch Changes

- @adminium/add-on-contracts@0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- @adminium/add-on-contracts@0.3.93-rc.0

## 0.3.92

### Patch Changes

- @adminium/add-on-contracts@0.3.92

## 0.3.91

### Patch Changes

- a0508b7: **An app may declare 64 e-mail templates (32 before), and a public entry may show six pictures (four before).** An app with many reminders no longer merges two templates to fit, and a settings row can serve its logo beside four photos. An older server refuses a manifest past its own cap, so an app that uses the room asks for 0.3.91.
- @adminium/add-on-contracts@0.3.91

## 0.3.90

### Patch Changes

- @adminium/add-on-contracts@0.3.90

## 0.3.89

### Patch Changes

- @adminium/add-on-contracts@0.3.89

## 0.3.88

### Patch Changes

- @adminium/add-on-contracts@0.3.88

## 0.3.87

### Patch Changes

- 65f3972: **An app update can make a column optional again.** When a new version of an app lets a column of its own table be empty that the version before required (often asked for only on a condition, `requiredWhen`), the update now makes the column nullable in your database before it writes the new rules, and the update's review lists it as "may be left empty again". It changes no value and loses nothing; an update never makes a column required. Before, such an update stopped with "is never empty already" (the Online Shop's optional order email, updating from 0.2.27 or earlier), and running it again failed the same way: run it again now and it finishes.
- @adminium/add-on-contracts@0.3.87

## 0.3.86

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
- @adminium/add-on-contracts@0.3.86-rc.0

## 0.3.85

### Patch Changes

- @adminium/add-on-contracts@0.3.85

## 0.3.84

### Patch Changes

- @adminium/add-on-contracts@0.3.84

## 0.3.83

### Patch Changes

- a83594a: **A person's copy can be reached through its row's parents.** On a table of the app's own, a people copy's `via` may now be a chain of two or three links instead of one: `"via": ["order_id", "customer_id"]` makes an order line the customer's because its order is, and `["return_id", "order_id", "customer_id"]` reaches a return's line through the return and its order. With `"evenIfKept": true` such a copy goes when the person is forgotten even from a table the law keeps, so the words a buyer had printed on an item leave their kept orders while the price, the quantity and the order itself stay. The row is theirs only when its chain leads to one of their rows: a guest's order, a line with no order and another customer's order are never reached, and only the chained copies of the row go, never its other columns. The privacy search, the download, the erasure's preview and the erasure read the chain the same way, so the preview counts exactly the rows the erasure empties; the audit log, a line removed from their order and "delete my details" lose the copy too. The manifest check refuses a chain whose links do not lead from table to table to the person, that passes a table twice or the person's table before its end, and an add-on's copy written as a chain. Needs Adminium 0.3.83 (`people.copyThroughParents`).
- 59601f8: **Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
- 1994601: **An own copy of an installed app.** On a self-hosted server or the desktop app, a Super Admin can make an app from the catalogue their own, in two kinds. **The whole app, detached in place**: the same install, key, tables and data, recorded with who made the copy, when and from which version (on the install, in its Activity and in the audit log). From then on no update is offered for it, from the catalogue or a file on the server, a download of it is refused (`FORKED`), the publisher's own file is refused (`PUBLISHER_CHANGED`) while the owner's own file (publisher `local`) installs over it, the app can't be installed on a second database, and an archive and its restore keep it detached. "Make it editable here" works on a detached copy whose file carries `source/`, as on any install, and the folder made from a detached copy names the publisher `local`. **The customer screens only**: the owner's own build, uploaded as an `npm pack` tarball of `customer/` and checked like a package (only files a browser loads, nothing hidden, no `node_modules`, 20 MB packed), is served for that install in place of the app's customer bundle, under the same address, domains and headers; the rest of the app keeps its updates. Both are refused under trial mode and the hosted profile (`OFF_BY_OPERATOR`, `ownBuilds`), for anyone but a Super Admin, and while the app is on more than one database; the owner types the app's name to accept. Studio warns first (a skin is offered before either), shows "Your own copy of {app} {version} · takes no updates", and lists what the publisher released since, with each release's line and its security fixes marked, read from a new optional `changes` list on the catalogue's app items. New routes: `GET`/`POST /api/v1/apps/{key}/fork` and `POST /api/v1/apps/{key}/fork/customer-build`. Meta migration `0159_app_forks` adds `adminium_manifests.fork`.
- 3a89173: **A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the business is in the EU or the EEA: by the shop country set on the pay page, else by the database's time zone, else always. A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and a person's ticks (waiting or confirmed, with the address and browser of the tick and of the click) are listed in their data download, counted in the erasure preview and deleted by the erasure. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0155).
- d4bd5c0: **An app update can retire a column and turn its values into links.** A table of an app may list `retired` columns: ones the app no longer declares and the database still keeps. The update that first retires one makes it optional (Postgres drops NOT NULL, MySQL modifies the column, SQLite rebuilds the table), so new rows are no longer refused for leaving it out. With a `link`, it also writes the declared rows into the linked table while that table is empty, named in the language of the person who runs the update, and links each existing row to the row whose key column holds its old value. A value that names no row is left unlinked; a link already set is never moved; running the update again writes and links nothing twice; a fresh install never runs the step. The manifest check refuses a column the table still declares, a link that is not a nullable link of the table, a key column that may find two rows, rows that do not carry their key, and `retired` on an add-on.
- 6f611ad: **An app's update takes off a unique set its new version no longer declares.** When the installed version kept a set of columns unique together (`unique: [["order_id", "variant_id"]]`) and the new version leaves it out, the update now drops that rule from the app's own table, so the table accepts what the new version writes, as a fresh install would. The check step says so before anything runs. Only a set the installed version declared and the table still keeps comes off: never a rule the operator made, a column's own `unique`, a code's, a numbering's or the key, and never on a table the app took over or shares under a shape. On MySQL, a plain index on the set's linked column is made first, because MySQL keeps a foreign key's index and would refuse the drop. On SQLite the table is rebuilt without the rule, every other index kept.
- @adminium/add-on-contracts@0.3.83

## 0.3.82

### Patch Changes

- a9a1a05: **A shop can wear its own skin.** A skin package is an add-on with a `skin` block: data, never code. Its `skin.json` holds the shop's colours, faces and a layout for each part of the shop the app opens to skins (header, home sections, product card, footer…), built from a fixed set of blocks, with CSS per part that the shopper's browser keeps inside that part. It carries no script and no input field. An app's customer side says which skin contract it speaks (`frontends[].skin.contract`) and ships that contract's data as `skin-contract.json`. Attached to one install of the app (each database's shop its own), the skin is served to that install's shoppers only while it is switched on, its contract fits the build being served, and its data passes the checks; otherwise the shop shows its own look, and Studio says on the package's row which shop wears it and, for one that doesn't, where and why. Its files are served beside the shop, on the shop's own domain too, typed by extension and never sniffed. A full instance archive now carries add-ons made here (archive format 2) and puts them back checked. The checks, the loader and the renderer are the new MIT package `@adminiumjs/skin-kit`, which skin authors can install to check a skin before they upload it.
- e006d3c: **An add-on you upload is `local`, with a key that starts `local-`.** A file can claim any name, so an upload that said it came from Adminium could take a catalogue add-on's key. From this release an uploaded add-on carries the publisher `local` and a `local-…` key, and runs nothing inside Adminium (no contract it provides, no event's server half). An upload under another publisher's name is taken only when Adminium vouches for those very bytes (the build's own, the catalogue's, or a developer's key on a test or development server), or when it puts back the version already installed after a redeploy lost its files. A catalogue download that claims `local` is refused. An add-on uploaded before this release keeps working, and Studio says on its row how to upload it again. App harnesses that upload an add-on of their own name it in `ADMINIUM_ADD_ON_DEV_TRUST`, as they already do for one that provides a contract.
- Updated dependencies [a9a1a05]
  - @adminium/add-on-contracts@0.3.82

## 0.3.81

### Patch Changes

- 012fd52: **HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.
- 012fd52: **Leave presets for France, Denmark and Czechia.** France earns its days month by month over June to May years, Denmark over September to August holiday years taken as they are earned, and Czechia pro rata by whole weeks employed on the calendar year. A leave year that doesn't follow the calendar is posted against each lot's own leave year, so a day in the autumn can come from either year, the older first. Each preset states what it does not model, and the setup read shows it, as the England and Wales, Germany and US presets do.
- 012fd52: **A weekly team note for managers.** On Friday morning in the manager's own time zone, each manager is told who of their direct reports is away next week, each line "Away" with no type, and which decisions are waiting for them, with a link to their queue. A manager with nobody away and nothing waiting gets no note. The note is kept as a notice, and goes out by mail when the app declares a `leave-weekly` email kind.
- @adminium/add-on-contracts@0.3.81

## 0.3.80

### Patch Changes

- dcc5717: An app's one-row settings table keeps one row. A create there is refused while the table holds its row, and a batch of more than one row is refused outright, whichever door it came through: a records page, a file brought in, a rule's step, the Designer, a tree, an API key. The refusal is `409 ONE_ROW_TABLE`: "This table holds the app's settings: it has one row. Edit that row.", in all eight languages. A one-row table is the app's `outbox.settings.table`, an add-on's `settingsTable`, or a table one of the manifest's settings is read from (`oneRowTables` in `@adminium/manifest`). A second shop is a second install on another database, never a second row.
  
  Every reader of such a table now takes the same row: the first by primary key, the row a Settings page edits. Before, most readers took whichever row the database handed back first, a public switch was on only while every row was on, and a moment or a payment's currency read nothing at all once there were two rows. A table that already holds two rows reads its lowest-key row everywhere.
- 4ee909a: **What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.
  
  Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.
  
  New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.
- @adminium/add-on-contracts@0.3.80

## 0.3.79

### Patch Changes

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
- @adminium/add-on-contracts@0.3.79

## 0.3.78

### Patch Changes

- @adminium/add-on-contracts@0.3.78

## 0.3.77

### Patch Changes

- @adminium/add-on-contracts@0.3.77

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
- @adminium/add-on-contracts@0.3.76

## 0.3.75

### Patch Changes

- @adminium/add-on-contracts@0.3.75

## 0.3.74

### Patch Changes

- @adminium/add-on-contracts@0.3.74

## 0.3.73

### Patch Changes

- @adminium/add-on-contracts@0.3.73

## 0.3.72

### Patch Changes

- Updated dependencies [d4db103]
  - @adminium/add-on-contracts@0.3.72

## 0.3.71

### Patch Changes

- 0c2f868: A booking's mail can carry a real calendar invitation that updates and cancels in place, and each person can have a private calendar feed they can renew. A review mail can carry a link that reviews one visit and nothing else, a service mail sent for a purpose carries a working stop link, and a public box can record a person's "no". A studio's own cancel can refund by itself, whoever pressed it, and a review can be hidden because its author asked.
- f76920f: A booking rule can now keep a buffer after each visit, block the times a person is away (time off, or a calendar table only Adminium writes), share "anyone" evenly and flag who it picked, cap a person's hours by the studio's, and hold only guests to the booking window. A strip of days reads its days once, and names the window's last day. Hours a booking rule reads must be a time of day. A guest may not change who they see inside the cancellation window. A dashboard can ask how booked each person is (`booking-occupancy`).
- ee77eef: A booking rule can name states a row is placed from: a time offered to someone on a waiting list holds nothing, and is judged as a new booking when it is taken.
- c053149: A booking rule can sync each person's calendar (`booking.sync`): bookings go out to their own calendar and their busy times block new ones, by push or a regular read. A new `calendar-provider` contract, a built-in demo calendar and a conformance kit carry it. The desk reads a person's calendar state, busy times and clashes, and can keep a clash. A dashboard card can read a table of an add-on the app names, and count calendar connections (`calendar-connections`).
- ad4c4fc: An add-on can now connect a person's own outside account, such as a calendar: through a short link or the desk, with tokens sealed on the server, one refresh at a time, and a clear state when the account needs connecting again.
- d91b8c3: "Delete my details" can now also empty the person's own copies on the rows linked to them, such as the name and address on a past booking. An app turns it on with `forget.copies`. Rows are found only by their link to the person, tables the law keeps stay whole, and nothing else about the row changes.
- bc5b266: An add-on can now show a signed-in customer the rows it holds for them (`heldBy`), let them spend one without its code reaching the browser (`held:<key>`), and run an outside script in a sandboxed page of its own (`addOn.framedPage`).
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.
- Updated dependencies [1c983d2]
- Updated dependencies [c053149]
- Updated dependencies [ad4c4fc]
- Updated dependencies [bc5b266]
- Updated dependencies [ad4c4fc]
  - @adminium/add-on-contracts@0.3.71

## 0.3.70

### Patch Changes

- 30bbdf2: A guest order placed in somebody else's address no longer gives its link holder that person's name, or a review in it: an app's review word may say who proved who they are (`proved`), and a row's own link then reviews only a proved row. A row made under a parent through a person's own link may name a row the key does not read when Adminium itself filled that link by a copy (a returned piece's variant, copied from its order line).
- e795cc6: A shop's catalogue may filter its products through their variants (`via`) while the variants also answer stock words: the stock-words entry on the same table is no second list, as the server already read it.
- @adminium/add-on-contracts@0.3.70

## 0.3.69

### Patch Changes

- @adminium/add-on-contracts@0.3.69

## 0.3.68

### Patch Changes

- 9a830ce: Customers can now review what they bought. An app puts a `review` word on the table of the rows reviewed (an order line once its order is shipped, a visit once it is done): the add-on that keeps them, what the row is about and its name, when it may be reviewed, the person the row's claim reaches, how their name is shown, and the column Adminium stamps. A customer who reads the row through their own sign-in or the row's own link asks `GET /public/records/:ref/:id/review` whether it may be reviewed and sends `POST` with whole stars and plain words; Adminium fills everything else, refuses another customer's row, one not yet ready and a second review, and starts the review waiting. An add-on keeps the reviews and their totals (`addOn.reviews`, two tables held to the columns Adminium writes). Staff, the Super Admin included, only move a review's state, give one of four reasons to hide it, and reply, one at a time; nobody creates or deletes one. Adminium keeps the totals of the published reviews in the same transaction as every change, and works them out again when the add-on is installed or updated. A table an add-on shares among its apps may hold an app's role to its own app's rows (`appGrants.appColumn`). A forgotten person's reviews keep their stars and words and lose their name; a person's data lists their reviews, "Download everything" writes them, and the erasure's preview says how many keep their words without the name. Needs 0.3.68.
- 055ad41: An app's rule may now ask an add-on's stock words about the row a link of its record names, in an "Only continue if" or "If / else" step: `{ "left": { "words": "inventory:stock", "of": "variant_id" }, "op": "is", "right": "in" }`, with `in`, `low` or `out`. `in` holds when the add-on counts the row and at least one whole unit is left. The condition is false, `is not` too, while the add-on is off for the app or cannot answer, when the link is empty, and when the add-on does not count the row: a rule never mails someone because an add-on was off. The words are asked as the staff's and the public pages' are, with nothing written and no step of the add-on run. A trigger's conditions and a schedule's "For each record" cannot ask them. The rule builder shows such a condition as a sentence. Needs 0.3.68.
- cdb8762: A list anyone reads may now let a shopper filter, search, sort, page and count it, declared on the app's own public entry: `filterable` (up to 8 columns, each with the operators it takes: `eq`, `in`, `gte`, `lte`, `gt`, `lt`), `searchable` (up to 4 text columns), `orderable` (up to 5 columns that are never empty), `via` (conditions on another list's rows that point at this one, a product's variants, all held by one of those rows under that list's own filters) and `count` (the first page says how many rows match, to 1,000). An `or`, a pattern of the shopper's own and an `in` of more than 50 values are refused; a search is at least two characters and counted on its own, 30 a minute; an offset goes up to 1,000. Only a list anyone reads may say them, never of a person's table, a code, a secret, personal data, a file or JSON, nor an add-on's app column. Any app may now set its entries' page size and order (`pagination`, at most 100 a page). Needs 0.3.68.
  
  The quick search (`q`) now finds `%` and `_` as typed on every database, the dashboard's search included: on SQLite a search for "100%" found nothing.
- Updated dependencies [9a830ce]
  - @adminium/add-on-contracts@0.3.68

## 0.3.67

### Patch Changes

- @adminium/add-on-contracts@0.3.67

## 0.3.66

### Patch Changes

- 182057a: An add-on's found people table (`addOn.leads.foundPeople`) now has an `email` column (text, at least 320 wide, nullable): the address a person was found with, where the mail that tells them goes. Adminium writes it with the row and erases it with the row.
- f352d7d: New words for finding companies, read from Adminium 0.3.66: an add-on's `sources` (each key a secret setting of its own, each source's hosts reached through outbound-http), its `leads` tables (the people found and where each filled field came from, with the columns Adminium reads and writes, written by Adminium alone, never by a role, an app's grant or a step), and `lead` on an app's companies table, which says where a company's number, website, phone, address, activity, about and owner go. A package that provides the `lead-source` contract now says it needs Adminium 0.3.66 instead of being refused as an unknown contract.
- a6d462f: An add-on can now name the kind of table its record action is for: a `record.actions` slot fill with `on: "companies"`, a `label` (and `labels` in other languages) and an `icon` is shown by Adminium's own record page on tables declared as companies (the new `addOn.slots.on` word). A source in `addOn.sources` can now carry its name as people read it (`label`, `labels`), used where Adminium says which source filled a field.
- Updated dependencies [e1eb2f5]
- Updated dependencies [765ae5e]
- Updated dependencies [a6d462f]
  - @adminium/add-on-contracts@0.3.66

## 0.3.65

### Patch Changes

- 79a1724: Add-ons can now declare landing pages, with the new manifest word `addOn.landing` (it needs Adminium 0.3.65 or later). The add-on names its pages table and its funnels table, which must hold the columns the contract lists; `@adminium/add-on-contracts/landing` describes the page document, its blocks, its links and the slugs a page may not use (words like `login`, `account`, `admin` or `billing`), and `@adminium/add-on-contracts/landing/render` draws a page.
  
  Adminium seals the publishing of a page, whoever writes the row and through whatever door: a page goes live only if its published copy reads as a whole page (422 `landing-unparsable`), carries no block Milo wrote that nobody has looked at (422 `landing-marked`), and sits at an allowed address no other live page holds (422 `landing-slug`). Milo may write a draft but never publish one (403 `landing-assistant`). When a page was published is always set by Adminium, never taken from the request.
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
  - @adminium/add-on-contracts@0.3.65

## 0.3.64

### Patch Changes

- 1e18914: Add-ons can now carry a website live chat. An add-on declares `addOn.chat`, naming its four tables (conversations, messages, answers and the automatic answerer's choices), each with the columns the engine reads and writes, and keeps its hours, words and answerer in its one settings table (`addOn.settingsTable`). An app opens a table to a question a visitor leaves outside hours with a `publicAccess` entry under the reserved key `chat`, which the public API never serves; a table may carry both a `forms` and a `chat` entry. Both words need `compatibility.minAdminiumVersion` 0.3.64. The key name `chat` is reserved only for a manifest whose floor is 0.3.64 or later: an app written for an older Adminium that named one of its own keys `chat` validates, installs and serves its entries as before. The built-in mail `chat-reply` (a staff reply mailed to a visitor who left the page) joins the system emails an instance file may edit.
- Updated dependencies [1e18914]
  - @adminium/add-on-contracts@0.3.64

## 0.3.63

### Patch Changes

- @adminium/add-on-contracts@0.3.63

## 0.3.62

### Patch Changes

- 595dc1f: A move may be refused while a payment for its row is on its way: `requires.noPaymentInFlight: true` (Adminium 0.3.62 and later), on a payable table. "On its way" is the test a timed move's `waitsForPayment` waits on (processing, succeeded or being written down, younger than seven hours), now shared. Every writer is held to it — the public API, staff, the app's code, rules — except the payment's own move to paid. Refused as `409 PAYMENT_IN_FLIGHT`; through the public API `400 PUBLIC_WRITE_REFUSED` with `reason: "payment-in-flight"`.
- 595dc1f: An outbox producer may be queued only while the app takes payments online for the row its message is about, or only while it does not: `producers[].payments: "on" | "off"` (Adminium 0.3.62 and later), judged when the message is queued, beside `gate`. Two producers of one event, one of each, send one mail whichever way the shop is set, each with its own template, subject and preheader; a mail that only makes sense with payments on is not sent while they are off. A row someone is rehearsing counts as on.
- 487e61d: An outbox takes up to 32 producers, as many as an app may have templates (24 before). More than 24 needs Adminium 0.3.62 (`outbox.manyProducers`).
- 595dc1f: A payable's paid move may write further columns of the record with fixed values, in the same write: `status.set: { "<column>": <value> }` (Adminium 0.3.62 and later), such as a ticket order's `paid_method: "online"`. Only a payment made on the pay page writes them — one recorded by hand, or taken on a card reader, writes none — and they are the move's own under the record's lock. At most four plain columns of the payable's own table: never the state column, the amount, the balance, the currency, a money column, a key or a link.
- 595dc1f: A public entry may be open only while the app takes payments online for its table, or only while it does not: `publicAccess[].requirePayments: "on" | "off"` (Adminium 0.3.62 and later), judged as `GET /public/payments/available` answers it, beside `requireSetting`. A hotel that asks guests to pay as they book opens its paying entry with `"on"` and its unpaid one for "required" with `"off"`, so no caller books unpaid while paying is required and possible, and none is held to pay while it is not. Refused as a switched-off setting is (`403 PUBLIC_SWITCHED_OFF`). Only on a create of one of the app's payable tables; a left-out part that takes the payable away opens the `"off"` entries and drops the `"on"` ones. Save as app now also keeps a `requireSetting`'s `in`.
- @adminium/add-on-contracts@0.3.62

## 0.3.61

### Patch Changes

- 61f165b: An app whose payable sits in a part it installs without (a part built on an add-on the app only suggests) now installs: the payable goes with the part, whole, when any table it names is not made or a link column it names went with the part, and with it a public entry's pay link on that table and, when no payable is left, the app's refund right. Before, the manifest check refused such an app ("is not a table of this app"). When the add-on is connected later, the payable comes with the part, switched off.
- Updated dependencies [6562ec0]
  - @adminium/add-on-contracts@0.3.61

## 0.3.60

### Patch Changes

- 8a64589: An app from the catalog may now say which of its tables a customer pays, in `payments.payables` (the ways to pay and the pay page stay the shop's, from a file made here only). Installing or updating such an app asks for no payments right: its payables arrive switched off, for someone who manages payments to switch on. Each is checked at install against the tables the app made, as the payments screen checks a person's mapping, and only on tables the app made itself, never one shared with another app or made by hand. An update that changes how an app's money lands switches it off again and tells the payment managers. A payable may also say when a row may be paid (`payableWhen`), which states the paid and refunded moves start from (`status.from`, `status.refundedFrom`; each must be a move the table's states list), where the customer comes back (`returnTo`, a path with no query), who sends the receipt (`receipt`), whether the pay page offers only online ways (`onlyOnline`) or only ways that settle at once (`instantOnly`), a currency from the settings row, and the payments table's columns for the service, a terminal's approval code, the last four, the currency and the moment paid. An invoice built on the Invoices shape is declared with `{ "table", "shape": true }`. These words need Adminium 0.3.60.
- 8a64589: An app's role may now carry `payments:@:refund`: the right to give back the money paid online for that app's own records (`payments:<app>:refund`), never the install's refund right, which also reaches the Invoices page. The install check lists each such role, ticked, and the installer may untick one (`refundsUnticked`); an untick is remembered, so an update never gives it back unasked, and an update that newly gives it asks first (`roleGrants`). The refund route, the record panel and the refund-row guard accept it for the app's payments. Needs Adminium 0.3.60.
- 8a64589: An app's payable may now say how it keeps refunds (`refunds`). The column model (the default) writes the refunded total onto the payment row, as before. The rows model (`{ "model": "rows", "table", "payment", "amount", "when", "providerRef", "state", "openIn", "auto" }`) is for an app that keeps a refund as a row of its own refund table: its staff write the row as they always did, a row that sends money back (`when`) may be made only by someone who may refund (`PAYMENT_REFUND_NOT_ALLOWED` otherwise, before the write commits), and Adminium then sends the money back for that row, once, with the amount read once, and stamps the row with the provider's reference and where the refund stands (`asked`, `pending`, `done`, `not-sent`); it never writes an amount into the app's formulas. A refund that cannot be sent is stamped `not-sent` and kept for a person in Activity, and a sweep picks up a row nothing asked for. Refunds asked from Activity for such a payment are refused (`IN_APP`) and say to refund it in the app. Money given back with no row of the app's (a refund made in the provider's dashboard, a lost dispute) is written to the payment row's `refundedElsewhere` column. A refund of money already taken now reaches its record even after the app was switched off. Meta migration 0091 adds `refunds.app_connection`, `app_table` and `app_row_key`.
- 8a64589: Card readers at the counter. A new contract, `card-terminal@1` (`createCardTerminal`: credentials, locations, readers, two-step pairing, sending an amount to a reader, its status, cancelling, refunds and their status, events by polling), with its answer schemas, and an in-process demo reader for tests and demos. Studio → Payments → Card readers pairs a reader (the code it shows typed in, or a code shown here typed on it), names and unpairs it. A till puts a record's amount on a reader with `POST /api/v1/payments/terminal/charge` (reading the record and adding a payment to its payments table is enough: a cashier's app role), follows it (`GET …/terminal/charges/:id`), cancels it, and lists the readers (`GET …/terminal/readers`). The engine reads what is due again (a part payment may ask less, never more), holds the reader for one charge at a time, asks the reader every second in short jobs, never gives a charge up blind (a lost send is sent again with the same key; a cancel is followed by a status read, so a card tapped first is a payment; a reader off the network for two minutes is asked to take the amount off), and records the payment like any other: what was asked into the amount, the tip into the payable's `tip` column, with the approval code and the last four. A reader payment's refund goes back through its card reader service, at most what was asked; an Interac payment is refused online (refund it in cash or store credit). A card reader service with no pay page (an add-on providing `card-terminal@1` alone, such as Card readers for Square) is connected in Studio → Payments beside the payment services: its token is saved per mode and checked by the service itself, it has no webhook, no test payment and no live switch (each reader is paired in test or live mode), and it may be connected on the desktop app, since readers are asked outbound. Refunds and disputes made in such a service's own dashboard are read from its events by the payments sweep, hourly while it holds money taken in the last 120 days, and recorded against the reader payment. Studio names each reader service by its add-on's name when pairing, and asks for the location the reader is at from the service's own list (`GET /api/v1/payments/readers/locations`); Stripe needs one. Meta migration 0092 adds the reader columns on attempts and `payment_readers`.
- 8a64589: An app's own screens can now take payments online. `GET /api/v1/public/payments/available` answers whether the key's app takes payments online right now (switched on in Payments → Apps, a payment service live, the pay address reachable, payments allowed by the operator), and nothing else. `POST /api/v1/public/payments/start` with `{ ref, id }` answers the pay link of a record the visitor can already read through that entry, with the same 404 as a read for a record that is not theirs; it always owes a `pay-start` proof, uses the record's own amount, reuses the record's current live link, and is refused `409 PUBLIC_PAY_REFUSED` (`params.reason`: `off`, `nothing-due`, `not-now`, `not-payable`). A public create entry that says `"pay": true` (of one of the app's payable tables, behind the human check) answers the new row's `payUrl` in its first reply, never in a replay; an endpoint made in the builder that says `pay` must be a single create, behind the human check when anyone may make it; an app update that newly makes an entry answer pay links is asked like any other widening. The pay page offers "Back to {app}" once a visit is over, to the app's own customer address and the path its payable names (`returnTo`). The public client has `payments.available()`, `payments.start(ref, id)` and `payUrl` on a create. `pay` needs Adminium 0.3.60.
- 8a64589: A timed move may now say `"waitsForPayment": true`: while a payment for its row is on its way (the service has said it is processing, or the money is being written down), the move waits and runs the minute after the payment settles, so an unpaid hold never lapses under money that is landing. It waits seven hours at most; later money goes to a person. When a write takes a payable record out of its app's `payableWhen` (cancelled, lapsed, paid another way), any pay page still open for it is ended at its service by a job that tries again while the service cannot be reached, and its pay links are retired; the payments sweep does the same for a page whose write was lost. A state a customer pays in may not be a hold counted by the clock (`capacity.hold.states`). A record found already paid by a run that took over from one that died is announced again, so the app's "paid" mail is never lost (and still sent once). `waitsForPayment` needs Adminium 0.3.60.
- 8a64589: A payable may name the moves after which its online money goes back by itself (`refundOn: { moves: [{ from, to, by }], switch, before }`): a show cancelled, a customer's free cancellation. It is judged at the move, by who made it: the customer's own move, Adminium's timed move, or a staff member who may refund. Anyone else's move, or a move while the app's own "refund free cancellations automatically" switch is off, leaves the payment flagged "Refund owed" in Activity for someone who may refund (cleared once it is refunded in full); a move past the app's late window (`before`) refunds nothing. The automatic refund runs once per payment for what is still refundable: Adminium's own refund under the column model, or, under the rows model, the app's own refund row written by Adminium as the system with the app's `auto` values, then sent. Each one tells the payment managers (`payments.auto-refund`).
- 8a64589: A table's states may name other states a new row may be made in besides `initial`: `"starts": ["paying"]` lets a checkout make an order already waiting for its payment, while an order paid at pickup is still made `placed`. Whoever makes the row says which by the value it writes; a public entry says it by its `defaults`. Each state named needs a move out of it. Any other first state is refused as before. `requireSetting` on a public entry may also name a choice in the settings row with `"in"`: the entry is open only while the setting holds one of those values (a hotel's booking entry that takes no payment is open while its payment setting is "nothing" or "optional"). Without `"in"` the setting is a yes/no, as before.
- Updated dependencies [8a64589]
  - @adminium/add-on-contracts@0.3.60

## 0.3.59

### Patch Changes

- @adminium/add-on-contracts@0.3.59

## 0.3.58

### Patch Changes

- 9d8ac4c: Every built JavaScript file in the npm packages and the Docker image now starts with its `SPDX-License-Identifier: AGPL-3.0-only` line. The TypeScript compiler dropped the line from a file whose first statement it erases, such as an `import type`, so nearly 400 shipped files (223 of the CLI's own) had none. Each package's build now writes it back after the compiler, and CI and the image build check every built file.
- Updated dependencies [9d8ac4c]
  - @adminium/add-on-contracts@0.3.58

## 0.3.57

### Patch Changes

- @adminium/add-on-contracts@0.3.57

## 0.3.56

### Patch Changes

- @adminium/add-on-contracts@0.3.56

## 0.3.55

### Patch Changes

- @adminium/add-on-contracts@0.3.55

## 0.3.54

### Patch Changes

- @adminium/add-on-contracts@0.3.54

## 0.3.53

### Patch Changes

- 41901c3: An edit form shows a link by its name ("BR-2291"), as a new row's does, instead of its number, and a list's or a record's link chip names the row the way the form's picker does, following the key field its table declares today. A record whose title is a choice shows the choice's word ("The lettering"). A field an app's form marks required is asked for on a new row before anything is sent, with "This field is required." under it. A form's picker can be narrowed by another field of the same form (`reference.scope`, from 0.3.53: an order line among the chosen order's lines).
- ff2b16d: A stamp may say `notEarlier: true`: when it fires, a date column keeps the later of the date it holds and the new one, so a ready-by told to a customer never moves forward. Needs Adminium 0.3.53.
- @adminium/add-on-contracts@0.3.53

## 0.3.52

### Patch Changes

- 38b3cdc: The app check holds an app's floor at Adminium 0.3.51 when its sample ships files that release was the first to add: files in its rows for an add-on (their own `assets`, or a row naming one), and an SVG or a model given to a column of product assets. An app declaring an older floor installed there, and its sample section could not be added.
- @adminium/add-on-contracts@0.3.52

## 0.3.51

### Patch Changes

- 73c6577: An app's sample rows for an add-on can ship their own files (`assets` and `{"@asset": …}`, as the app's own sample file does), including 3D models (`.glb`, `.stl`, `.3mf`) and SVG pieces for a column of one product asset that takes their kind; the files are checked against their sha256 and leave with the rows. Each is held to what an upload of it is held to: an SVG is cleaned (one the cleaner refuses refuses the sample), a model is read whole and refused when it is not the kind its name says, and both keep to the public cap of their kind; `adminium app check` says the same.
- @adminium/add-on-contracts@0.3.51

## 0.3.50

### Patch Changes

- 7b0dda7: A new row can move the earlier rows of its table that share one of its links: `"supersedes": { "by": "<link>", "from": [<states>], "to": "<state>" }` under `states` (Adminium 0.3.50). A proof sent again for an order line moves the line's earlier proof still waiting, or with a change asked, to superseded, whichever door made the new one: a staff screen, the data API, a save of several rows, a guest's write, a rule or a project's code. Each earlier row moves by the table's own listed move, in the same write as the new row: a refused move refuses the create, and two rows made for one line at the same moment take their turns. Importing rows and sample data keep the state each row was in.
- @adminium/add-on-contracts@0.3.50

## 0.3.49

### Patch Changes

- b856b25: The same app or add-on can be installed once per database. Each copy has its own row, roles, settings, outbox, templates, keys, document profiles and rules, and a request says which copy it means (`X-Adminium-Install`, `?connectionId=` or a `key~slug` address); with several copies and nothing said, the answer is `409 APP_INSTALL_AMBIGUOUS`. The first copy keeps the plain addresses; a later one gets an address from its database's name. When the first copy is uninstalled, its plain address says where the app is now ("installed on kiln", `410 APP_ADDRESS_RETIRED`) and is taken again only by an install that asks for it (`bareAddress: true`). One version runs on a server: copies are updated one at a time, each with its own review. An add-on declares `addOn.scope: "server"` to stay once per server, and a side declares `frontends[].instances` to open for every copy. A legacy instance can be made an install of its own in one reviewed step (`/apps/:key/instances/:slug/adopt`), which copies its settings and grants its staff screens to the roles that opened the first copy's.
  
  Databases can be grouped into workspaces (`/workspaces`), many-to-many, with the server's view (`ui.workspaceView`) and each person's last workspace; list routes take `?workspaceId=` to narrow, and the bootstrap lists the workspaces a person can see.
  
  Installing and updating are stricter. An update that stops after its version moved is finished by running it again, its pages, rules, roles, mails, documents, keys and starting rows included. An upload says where a file goes (`install`, `update`, `install-another`); an older version, or a self-made app of another lineage under the same key, is refused. `existing: "use"` installs onto the tables already there with no change to any of them, and refuses one it would have to change (`EXISTING_TABLE_UNUSABLE`). A self-made app's file is not installed back onto the database it was saved from (`SAVED_FROM_HERE`), and its review shows where it was made, what the owner fills in after the install, and the parts it carries. A suggested add-on that cannot be had never stops an install. A self-made app may give a table its real `name` and, on Postgres, its `schema`. Each needs Adminium 0.3.49.
- c68b49c: An app saved from your own database keeps its columns' own names, such as `orderDate`, `Order Total` or `driver-name`. The new server creates them under the same names, and pages, views, roles' column limits, rules, public access and rows all name them the same way. A name the file cannot hold, such as one with a dot, is a question in Check. Apps from adminium.dev and add-ons keep snake_case names. Installing such a file needs Adminium 0.3.49 or newer.
- c68b49c: An app file can carry the server's look and words: the logo and colours, which languages are on, changed wording, edited system emails and a few plain settings, never a setting that holds a secret. It is left out unless ticked when saving. On the new server it is applied only when someone who manages server settings ticks Also apply the look and languages, with each edited email's links ticked one by one, all in one step. The app's page then says what it changed, and Undo puts back what was there before, leaving alone anything someone changed since.
- Installing an app checks more of what it would send out. A system email (password reset, sign-in code) may not carry its link or code to another host, ticked or not, and may not set a `<base>`; the install review shows which placeholders ride to each host. A rule that mails a column whose value the file chose itself (a default, a copy, seeded or sample rows) arrives switched off like other rules that send data out. An add-on step's person (`@link:…`) is no longer read as an email address. Save as app no longer stops on someone else's personal view, keeps to the tables and views the saver owns, refuses a download only for real secrets, and words every refusal in your language. The add-ons list shows a copy only to people who reach its database, "Install the rest" checks every copy before moving any, and public endpoint names clash whatever their letter case.
- b856b25: An app's manifest can describe more of a hand-built dashboard. Every app may use: a `time` column (`time` on Postgres and MySQL, kept as text by SQLite) and a decimal's `precision` beside its `scale` (`decimal(10,2)`); a column's `hidden` mark and `yesNo` on an int column; a link column's `relation` — its `label`, `remove` (the database keeps the foreign key, Adminium does not show the link) or `constraint: false` (no foreign key is made, and Adminium links the column itself); a table's `exclude` and `switchedOff` (postings and the price rule kept off), and `existingCustomers` on a people table, which an install never switches on and says so; an answer's `description` in an option list; and an email template's `kind` (`campaign`), `category`, `brand` and `attachments`, files of the package kept in the Files library and let go when no mail names them. The marks are the app's rules: an update changes those nobody changed, and the uninstall takes them back. A self-made app (`publisher: local`) may also carry `provenance`, kept with the app, and a page's `envelope` and `views`: the install makes the page the target's own (its tables found by ref, its column facts read from the target's database, stamped untouched) and writes the views as shared ones. A page address another page already has on that database is a choice on the review (replace one nobody edited, move the one there, or skip the app's), never a silent skip. Each needs Adminium 0.3.49.
- c68b49c: Save as app turns what you built on one database into an app file of your own. Start it from Hosted apps or from a connection's card: the quick save takes everything on the database in one press, and More choices lets you pick what goes in, which rows travel as starting or sample rows, and the app's name, key, version and icon. Before anything is written, Check lists what blocks saving (a secret of this server found in the file, named but never shown), what needs a choice, what the new owner fills in after installing, and what is only for your information. People, secrets and history never go in. The download shows the file's fingerprint, and Saved from here keeps every version you saved, with Download again and Save a newer version. `adminium app save` does the same from the command line. Saving needs the right to install apps, and rows, personal values, other people's files and the server's look each need their own right.
- c68b49c: Save workspace puts one app per database of a workspace into a single file, with one review of every app's choices and a fingerprint for the file and each app inside. Uploading it opens one review: choose a database for each app, create or add to a workspace (for people who manage connections), and unfold each app's own review. A newer app in the file updates every copy already installed. An app that is refused does not stop the others, and an install that stops part way waits on Hosted apps with Install the rest, even after a reload. `adminium workspace list` and `adminium workspace save` do the saving from the command line. A workspace file holds up to eight apps and 128 MB, and an older Adminium refuses it with the version it needs.
- Updated dependencies [b856b25]
  - @adminium/add-on-contracts@0.3.49

## 0.3.48

### Patch Changes

- @adminium/add-on-contracts@0.3.48

## 0.3.47

### Patch Changes

- 987ff51: An app's role may now read an add-on table's personal columns (`read_pii`) and remove its rows (`delete`) through `roles[].tables`, and hold up to twenty-four such grants (more than twelve needs Adminium 0.3.47 in the manifest's floor). An add-on may let apps' roles add rows and change its own columns on a table its ledger writes (`appGrants`), never a column the ledger writes and never a remove there. The install check says each.
- 987ff51: An app's role may now find, download and erase a person's data (`privacy:@:people`, the new `system:privacy:people`), so a shop's owner answers a customer's request without being the Super Admin. The privacy page opens on "A person's data" alone for such a role, the install check names the roles that hold it, and a screens-only role is refused it.
- a9fefa4: On a table an add-on's ledger writes, an app's role that may add rows is never given a column the ledger keeps: one its code sets on the rows it changes (a hold's or a design's state), or the link to the receipt of a posting's row (`receipt_id`), which would pass a role's row off as a posting's. The add-on's `appGrants.creatable` naming one is refused, and a grant is cut to fit whatever the add-on lists. The columns a posting fills on the rows the ledger adds (a proof version's words) may still be given to a row the role adds, and `appGrants.writable` may no longer name `receipt_id` either.
- 4d5f5b8: An app's records page may name the columns its list opens on (`config.columns`, up to eight, in order). The install shows those first and keeps every other column of the table hidden in the page's column settings, ready to switch on, so a list no longer opens on whatever the generator ranked highest (rate-card prices before the order and its stage).
- @adminium/add-on-contracts@0.3.47

## 0.3.46

### Patch Changes

- @adminium/add-on-contracts@0.3.46

## 0.3.45

### Patch Changes

- 10eb1e5: An app's email may show the picture a row keeps in a file column: `email.image` with `fileId: "{{job.photo}}"`, the whole value, for a row one of the outbox's links reads. The manifest refuses anything else: a placeholder beside other text, a row the message does not read, a column that is no file column of pictures, and a secret, personal or withheld one. Each message checks the file against that row before it is queued (an upload the row has claimed, not in the bin, a png, jpeg, gif or webp of at most 2 MB); only a file that passes travels with it, as an inline image weighed again at delivery. One that does not is left out, or, with `"required": true`, the message is not sent and says why. Needs Adminium 0.3.45.
- f8840a8: `evaluateFormula` takes what a formula column keeps of its value as a fourth argument, and `formulaKeepOf(column)` reads it from a manifest column: its `normalize` rule, applied first, then for a join the column's length, cut there. An app's demo that passes it shows the value the server stores (a joined address key kept as a code). `normalizedText(how, text)` is the one `normalize` rule: the server keeps typed values, worked-out values, typed codes and addresses through it.
- @adminium/add-on-contracts@0.3.45

## 0.3.44

### Patch Changes

- 908cee9: An agreement may compare how many characters a text holds with a number: `{ "column": "lettering", "length": true, "lte": { "via": "product_id", "column": "lettering_limit" } }` holds an order line's lettering to its product's limit. A line over it is refused as `too-long` on the column, on a save and a quote alike; characters are counted as a person counts them, and a product with no limit sets none. Needs `minAdminiumVersion` 0.3.44.
- 181453c: A person's copy on an add-on's table may reach one or two links further into the add-on with `from`, so erasing a customer reaches their design's versions and each version's files: `{ "addOn": "customiser", "table": "design_versions", "column": "values", "holds": "details", "via": "order_lines.design_id", "from": ["design_id"] }`. The search finds and exports those rows, and the erasure blanks them. A copy column that holds files is emptied and the files it named are deleted with the person, and counted in the preview. Needs `minAdminiumVersion` 0.3.44.
- f820b2d: The manifest check refuses a page form field whose control the form does not have (`"control": "file"`, which the install refused as an unreadable form), naming the field and the controls it may take. A file column names no control and gets its own.
- 7f95541: An app's role may be given a page or a record panel of an add-on the app requires or suggests, as `page:@<id>:view` (`page:@customiser-line:view`), so a shop's own staff role sees the Customiser's panel without the Customiser's own role. The grant follows the role's `tables` on that add-on: given while the add-on is here for the app, taken back when it is switched off or uninstalled, given again when it is back, and kept away once the owner takes it away. The install's check refuses an id the add-on has neither as a page nor as a panel. Needs `minAdminiumVersion` 0.3.44.
- @adminium/add-on-contracts@0.3.44

## 0.3.43

### Patch Changes

- eaf2012: An app binds an add-on from its own side: a table with a link column into one of the add-on's tables (`addOnLink`) is one of the add-on's hosts, listed to its pages (`via: "link"`) and shown its record tabs. An add-on at `minAdminiumVersion` 0.3.43 or later names only its own tables in a foreign key's `references`; an older one keeps pointing at the database's tables. An add-on installed with plain table names before its tables were recorded is refused an update to a version under its own prefix (`409` `ADD_ON_BARE_TABLES`, naming the tables), so no rows are left behind beside new empty tables.
- eaf2012: What an app needs to let its shoppers use an add-on's screens. An add-on's public entry may say `appColumn`: through each attached app's key it reads only that app's rows, a create stores that app's key whatever the browser sends, and a change never moves it; a key no app made serves nothing of it. A person's copy may sit on a table of an add-on the app requires (`people[].copies[]` with `addOn`, reached through the app's own link as `"table.column"`), and is found, exported and blanked with them. An add-on's table may `expire` its rows some days after a moment of theirs unless a column holds a value; the server lets them go daily, their files to the bin, keeping any row an app's link still names. The content policy lets a page fetch its own `blob:` URLs, as a 3D viewer on an app's customer side does.
- 7821774: A shopper may delete their own saved draft through its own link. An add-on's own link entry (`claim.own: true`) may also hold `DELETE`, held to the same `writableWhen` states as its change, so an ordered design is never removed by its shopper; the removal asks no reason, reaches no row but the link's own, and sends the row's files to the bin as a staff delete does. `DELETE` on any other manifest entry is refused. A public removal through a hand-made key is now held to its endpoint's `writable_when` too, and sends the row's files to the bin.
- c650f7c: A shopper who saves a design and comes back changes the same design. An add-on's link key may open a row as the row's own link (`claim.own: true`): it reads the row and changes it in place (`PATCH`), through the columns its entry names and only while the row holds a value its `writableWhen` lists, so an ordered design is never changed by its shopper. A create through an app's key answers such a link once (`shareLink`), with a session already open on the add-on's key. An add-on's entry on each app's key may be read by whoever that app signed in (`level`), opening one row by its own code (`unlockBy` with `self`): a guest who found their order opens each line's design by the code the line holds. A person's copy may hold other details of theirs (`holds: "details"`), in a `text` or `json` column: a design's words are found, downloaded as they are held on every engine, and erased with them.
- 7296807: A shop's product assets: a file column may take a cleaned SVG (`svg`, kept only as Adminium writes it again from its own tree, with no script, event handler, outside link or foreign namespace), 3D models (`glb`, `stl`, `3mf`) and web fonts (`woff2`), each read whole as it is uploaded and refused when it is not what it says (a GLB pointing outside itself or needing Draco or meshopt, a zip renamed 3MF, a 3MF declaring more than it may unpack). A public entry's new `assets` list serves such columns to every visitor's browser at `GET /api/v1/public/assets/…`, on the pictures route's terms, each kind held to its own size (a model 30 MiB, a font or an SVG 2 MiB). `assetUrls` in the public client builds their addresses.
- 9701769: A column rule `band` fills a link with the band a number of the row falls in: of the band table's rows within `scope` whose `min` is at most `value`, the one with the greatest `min` (a line's quantity among its product's price breaks; an order's weight among the delivery bands). No row leaves the link empty; past the picked row's `max` the write is refused (`out-of-range` on the number's column, `PUBLIC_WRITE_REFUSED` with that reason through the public API) or, with `over: "empty"`, the link is left empty. A number the write sets is placed before the copies that read through the link; a formula of the row after the formulas; a total of child rows in the parent's settle, so the delivery price follows the order's weight on a create with lines, a line added or removed, and a quote. Only Adminium writes the link.
- 2d354c5: A formula may round up or down: `{ "ceil": a }` and `{ "floor": a }`, or with places (`[a, places]`, 0–4), beside `round`, worked out on the exact value (`ceil(-1.5)` is `-1`, `floor(-1.5)` is `-2`, `2.000` stays `2`). A print job's sheets are `{ "ceil": { "div": ["qty", "per_sheet"] } }`. An operator's formula rule takes them too.
- 342b923: A guest may upload a file into an app's file column: the column's file rule says what a guest may send (`upload: { kinds, maxBytes, maxCount }`, kinds from `jpg`, `png`, `pdf`, `text`, `tiff`) and a public entry that writes the column lists it in `uploads`, on the entry or on a level of its child rows. The page sends the file to `POST /api/v1/public/uploads?ref&column&name` (the body the file; one proof of work a file unless the guest is signed in to the entry), and the guest's next create or signed-in change names the upload's id in the column. Once that write is saved the file is the row's own, as a staff upload is: staff open it, the guest reads it through `GET /public/files`, it goes to the bin with the row and an erasure removes it. A write that does not stand lets the file wait again (a day for a column's file, two hours for a form's), and a write stopped between its save and the file's adoption is mended by the uploads sweep. File columns take files up to 100 MiB (`files.maxBytes` still holds every upload) and `tiff`, kept and handed back only as a download: only PNG, JPEG, WebP, GIF and PDF open inline on the public side. Strangers' uploads count only files waiting to be attached, in two pools (`publicUploads.columnsShare`, half each by default), with a daily bytes cap per network address (`publicUploads.perAddressDailyBytes`, 500 MB); the owner's notice names the full pool. The public client sends one with `upload(ref, column, file)`.
- 86a86dc: A stamp may write a date so many working days on: `set: { addWorkingDays: { from, days, map?, weekdays, cutoff?, closures? } }`. The order is received on the venue's day of `from` (`now`, or a date or moment of the row) when that is a working day before the cut-off, else on the next working day; the date is the `days`-th working day after it. The working week and the cut-off are stated, or name one of the app's own `string` settings (a saved value nobody can read falls back to the declared default; with none the write is refused `unreadable-setting`, never counted in calendar days). A closures table's active rows are read in the write itself, so a quote gives the date the save stores. More than 400 working days is refused `out-of-range`. Studio's column inspector names the rule.
- Updated dependencies [5ad24d8]
  - @adminium/add-on-contracts@0.3.43

## 0.3.42

### Patch Changes

- d21c391: An app's service mail that names a consent purpose (a survey invitation, an asked-for brochure) now skips an address on the do-not-email list, as marketing mail does, when it is queued and again at the hand-over. A receipt or other service mail with no purpose still goes.
- @adminium/add-on-contracts@0.3.42

## 0.3.41

### Patch Changes

- f8d7a28: An add-on's step can be about a person (from Adminium 0.3.41). An input of kind `person` is whose row of a people table the step is about: the rule's record itself where an app declares its table as people (`@record`), or the person one link of the record names (`@link:<column>`, "the job's main contact"; a column that copies a link through another, such as a job's contact copied from its deal, counts as that link), checked at the save, one hop and no more. The rule editor's sources say which tables hold people (`people`) and which columns name one (`personLinks`). The step's columns read that person's `email`, `name`, `language` (the install's own where the table keeps none), `company`, `table` and `key` (`{ person, field }`), read as the system through the app's people declaration; the address and the name go only into columns the add-on keeps personal and never into the run's log, and a record that names nobody, or somebody with no address, fails by name and writes nothing. A `record` input may name its row by a unique column (`by`, a survey by its slug) and hold the rows it may pick to some values (`where`, 1 to 3: only live surveys), in the rule editor's list and at the run. An input may carry a line under it (`help`), and a choice's options a line each, drawn as cards. The tokens `recordTable` and `recordKey` are the rule's record as other rows name it: its table's stored name and its key. A step's row with a text key nothing else fills is given a fresh id. And a table an automation runs an add-on's step on counts as `linked` for that add-on's record tabs.
- 5626847: A table an app opens to forms may name the column a form's fixed "Source" value goes into: `source` on its entry under the key `forms` (from Adminium 0.3.41, the floor word `publicAccess.forms.source`), one of the entry's `writable` text columns, never a link; it is refused on any other entry. A forms add-on's settings table, when it has the `answers_months` column the keeping sweep reads, holds it as a whole number that may be empty (`int`, nullable). The words a step about a person needs are named with their floor too (`step.person`, `step.recordBy`, `step.recordWhere`, `step.help`, `step.recordTokens`, all 0.3.41).
- Updated dependencies [f8d7a28]
- Updated dependencies [83455f3]
- Updated dependencies [82e26ee]
  - @adminium/add-on-contracts@0.3.41

## 0.3.40

### Patch Changes

- 0207233: Forms and surveys, made safer before they ship. A file's human check on a form whose id is a UUID is kept under its hashed key, so the upload no longer fails on Postgres and MySQL. A form's unconfirmed yes never replaces an earlier "no" to that purpose nor passes the do-not-email list: such an answer waits for its confirmation link instead (or, with no address to mail, writes nothing), and a confirmation asked with the address left blank writes no yes. A sign-up's confirm link carries a keyed hash of the address it was sent to and confirms nobody once the answer holds another. Staff never create, change or import a forms add-on's answers or their files, whatever their grants (they still read and delete them). Only staff who may read an answer in the add-on's answers table are told of it, and of a form's limit. A named survey's invitation reads only a record of a table a forms entry links to. A file is judged again by the question it is named under. An answer keeps the row it became whole or not at all, and an app whose forms entry's table would be stored longer than 64 characters (`<app>:<table>`) is refused. The request log no longer shows a survey's token or a mail link's token.
- 6ba632d: An add-on can declare `addOn.forms`: which of its tables hold the forms, the answers, and (optionally) the survey invitations and the strangers' files. Each must have the columns Adminium reads and writes, by name and kind; the answers and files are written by Adminium alone (no role, app grant or step of the add-on writes them), no public entry of the add-on opens any of the four, and the add-on is filed under `marketing`. Both words need Adminium 0.3.40.
  An app opens a table to forms with a `publicAccess` entry under the reserved key `forms` (`publicAccess.forms`): POST only, with anonymous limits and the columns a form may fill, one per table, and no entry on any key may let anyone read that table's rows. No browser key may be named `forms`, the install makes no endpoint and no key for such an entry, and the public API answers a request for that table as for a table nobody opened. `formsEntriesOf` hands the forms door each such table with its writable columns, defaults, decided columns, plain-text columns and limits.
  The human check has a new purpose, `form`, bound to a form's id: a form's proof never passes as a write's, nor a write's as a form's.
- d292f8a: An outbox kind may name a consent purpose (`outbox.purposes`: `newsletter` or `surveys`). A marketing kind is judged by the consent log's answer for that purpose instead of the newsletter's; a service kind that names one still reaches the do-not-email list but skips a person whose latest answer for it is "no", when it is queued and again at the hand-over. A forms add-on with invitations may name the kinds whose template prints `{{survey_link}}` (`outbox.surveyLinks`, every producer reading the invitations table): Adminium fills it when the mail goes, with a one-use token for a named survey (the invitation keeps only its SHA-256 and when it stops, `invited_at` plus the survey's days), the open link for an anonymous one, and skips the mail with the reason when the invitation is answered or past its days, the survey is not live, or the server has no public address. Both words need Adminium 0.3.40.
  `GET /api/v1/add-ons/:key/forms/:id/summary` counts a form's answers (all of them, a page at a time) with the forms vocabulary's summary, plus how many were invited and answered, under the reader's grant on the answers table. The data kit offers it as `useFormSummary(formId)`, and `useFormTables()` lists the tables an app opens to forms (the kit's `via: 'forms'` hosts, with their writable columns and which are links); a page never reads those tables.
  A person's data now searches, downloads and erases every forms add-on's answers given by the address (a waiting sign-up included; the CSV writes each question under its label) and lists the invitations sent to it; erasing deletes the answers and empties the invitations' address and name. "How long we keep things" shows each forms add-on's answers row, read from its settings table's `answers_months`, and a nightly sweep deletes older answers.
- Updated dependencies [06d8ef7]
- Updated dependencies [0b9768c]
- Updated dependencies [d292f8a]
- Updated dependencies [2ef212d]
- Updated dependencies [5c1cc31]
  - @adminium/add-on-contracts@0.3.40

## 0.3.39

### Patch Changes

- @adminium/add-on-contracts@0.3.39

## 0.3.38

### Patch Changes

- 9a4c3ab: E-mail to contacts. An app can now declare which of its tables hold people (`people`: the address, the name, a consent column, an opt-out mark, the copies other tables keep), and a campaign can be sent to such a table, narrowed by a saved view, for a stated purpose (newsletter or surveys). Every marketing mail is checked when it is sent: it goes only to someone who agreed for that purpose, or, where the owner switched it on and the app offers a way to say no, to an existing customer; never to an address on the new do-not-email list. A consent log records every yes and no with who, when and how, and only grows; a first send asks staff to confirm, one person at a time, the people marked yes with no record of when they agreed. Marketing mail carries a locked footer with the postal address and a one-click unsubscribe; the public unsubscribe pages, and the bounce and spam notices from Amazon SES, Mailgun, SendGrid, Postmark and Brevo, put the address on the do-not-email list and mark the campaign's send log. A marketing send is refused before it starts, with the reason and a link to fix it, when the sender has no postal address, sends from a free-mail address, or its domain has no aligned DMARC; Studio's sender settings check DMARC, make a DKIM key, and set up the bounce notices. Campaigns pace themselves (at most 100 an hour by default), can be paused, resumed and stopped, and keep a send log with failures, a search and a CSV. A record of a declared people table shows its consent panel (Replied, Record consent, They said no), also as a kit part for an app's own page; an automation's e-mail step says whether it is marketing or service mail. A new Privacy page (Super Admin) sets the privacy notice address, finds everything kept about one person, downloads it as a .zip, and erases the person in place: their fields and declared copies are blanked, links stay whole, no rule fires, their name and address leave the audit log and the removed-row history, and their address stays stopped as a code only.
- @adminium/add-on-contracts@0.3.38

## 0.3.37

### Patch Changes

- 07427b7: An app whose foreign key points at a table the database already has (a loyalty app on a shop's own `customers`) installs, with the foreign key to that table. Its install used to fail with an internal error, while `app check` passed it. `app check` now prints a `!` for such a link: the app installs only on a database with that table, and anywhere else the install refuses it by name (`UNRESOLVED_REFERENCE`). A link to one of Adminium's own `adminium_*` tables is refused on every database (`RESERVED_TABLE`), and `app check` says so. On Postgres and MySQL the link is a plain foreign key, so a row the app links to cannot be deleted while the app still points at it.
- @adminium/add-on-contracts@0.3.37

## 0.3.36

### Patch Changes

- 6af48a5: A role's update or delete reach may leave a listing out (`notThrough`, read from 0.3.36), so a helper listed on a deal reads the deal, its quotes and its visits and comments on them, but changes none of them and adds nothing under it, even a row that names her, while whoever covers for the owner and the owner change them as before, on every door; the role editor keeps the word through a save and says it in words. A reach that leaves a listing out is also judged by the parent for a new row whose link to it is a copy, and on a table that a listing reads too.
- @adminium/add-on-contracts@0.3.36

## 0.3.35

### Patch Changes

- ab0bcf1: A rule's notice to the lead of the person a staff column names may leave out the roles told when there is no lead: nobody is told then, and the run's log says so (`automations.leadAlone`).
- c86b3c4: A role's update reach may say `notBy` a staff column of the row (or of a linked row), so a sales manager changes her team's targets but never her own, on every door, and a record page hides those buttons from her. A column may carry `changes` guards: it changes to some values only from others, only while another column holds a value, and only by (or never by) the person a staff column of the row or of a linked row names, judged on every write but history and refused by name. A rule whose step or e-mail names a code staff never see (`rules.code.hiddenFromStaff`) is refused when it is saved and by the validator, with the column named.
- 4913e38: A code no staff member reads (`code.hiddenFromStaff`) is now kept as a shared link's code is: no total keeps it as the newest child row's value, no column keeps its last four, no posting copies it into a ledger, no copy, stamp or formula lands it, and no public entry or hand-made API endpoint shows it, refused by the manifest check and by the server when such a rule or endpoint is saved.
  The listing rule (a listing's person must be able to open what it lists them on) now holds for every writer: a rule's write step, the row an effect moves, a timed move, an import by somebody nothing limits and the owner's code, each judged on the row as its rules leave it.
- 8423af5: A save's child rows may be named by the app's short table name (`quote_lines`) when that table has one link to the record, and are then held to every grant, limit and rule a list named by its relation is.
  A line of a brought file is judged as sent before any stamp, so a stamp never fills a column `requiredWhen` asks for (a won deal brought in without its closed date is named, not dated by the import), and a stamp may now sit beside `requiredWhen`.
  `notBefore` and `notAfter` now also keep a number against a number, a time of day against another and an end at most `days` after a start, and `notBefore: "now"` keeps a new row's moment out of the past; a refusal names both columns.
  A yes/no in an e-mail reads "Yes" or "No" in the reader's language, in its text, in an `email.rows` list and in a rule's e-mail.
  A stamp marked `strict` is always the server's: a value any writer sends for it is dropped and a brought line carrying one is refused; an empty cell of a brought file takes its column's default instead of being refused as required.
- fe43d32: A table can ask for a removal's reason on every person's door (the delete route, a bulk delete, the add-on kit's `remove`), written into the audit entry with "no reason" on every other door, and can keep its removed rows readable through a row they linked to that the reader reads now (`removal: { reason, history }`).
  A column can keep its earlier values for the audit log alone (`history: "audit"`): record history, a removed row's history, a rule's `{{was.<column>}}` and a removal's live frame leave them out.
- b5eae20: A figure can be the `median` of a column on every engine, beside any other figure, and the earliest, latest and middle of a date column now answer the day itself.
  A route leg between two stops pinned to the same town says why it has no length (`why: "same-town"`), and the map's list says "both stops are pinned to the town; place them to measure".
  A summary's section can keep only the rows of this year, or of the last N days, by a date column on the business's calendar (`within`), and with `orEmpty` the rows whose date is empty count too.
- cb9f0a2: A role's reach of a table that hangs off a parent may say `via` the link and `by` a staff column of the parent, so a sales manager reaches the visits of the deals her team owns and none on another team's deal her rep helps on, on every door (the list and the record, a change, a new row, a dashboard figure, the live frames and the role editor's count). A hand-over button may say what it `carries`: the old owner's child rows (a deal's booked visits, its open follow-ups) go to the new owner in the same write, each as its own update judged by the listing rule, leaving made visits and colleagues' rows, with no Undo. The listing rule now also judges a person's own change and new row as their rules fill them, so a stamp that puts somebody in a listing's person column is refused when they could not open what it lists them on. A carried row of a table that takes a resource for a time is placed under its day's lock, so the new person's clash refuses the hand-over. A manager whose reach on a deal's rows goes through the deal hands it out of her team with those rows: each is judged as the deal stood before it moved.
- 19203c8: A board page can draw a toolbar (`config.board.toolbar`): the server's count and totals of every card the reader reaches, and a filter by the person a staff column names that narrows the cards, the columns' figures and the total alike; a card can show a second money line (`card.secondAmount`) and say what its days are (`card.daysSince.label`).
  A role's `readable` list now hides a link column it does not list, as any column, on every read: rows, records, exports, history, live frames, widget data, search and the assistant's schema; a count by such a link answers masked, and a document that lists rows by it is refused.
  The console's delete dialogs, for one row and in bulk, ask why a row is removed where its table takes a reason (`table.removal.reason`), and the assistant's delete proposal carries the person's reason.
- 0b2d274: An app update fills the copy, formula, total and balance columns it adds for the rows already there, and a row an undo brings back takes its copies again from the row it copies.
  A rule's notice is told in each reader's own language when the manifest gives its title and message in several, falling back to the rule's own words.
- 0e314dc: A table's rows may be reached through a link to a private table by one of that private table's own `belongs` columns, so they reach exactly the people who already read the private row, never whoever leads them, and a writer may set the link when any such way names them.
  A table built on an add-on's shape may hold its create to a condition on a column the app added (`states.create.requires.where`), never on one of the shape's, and history is not held to it.
- Updated dependencies [fe43d32]
- Updated dependencies [7fa7fec]
  - @adminium/add-on-contracts@0.3.35

## 0.3.34

### Patch Changes

- @adminium/add-on-contracts@0.3.34

## 0.3.33

### Patch Changes

- Updated dependencies [f412250]
- Updated dependencies [9f6bff8]
  - @adminium/add-on-contracts@0.3.33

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
- 1a2943a: A picture over 2 MB on a customer page no longer shows as a broken image: it is served as a smaller copy. A picture too big for customers to be shown is refused where it is uploaded or chosen, and the field says why, in every language. `adminium app check` warns about a picture column whose file limit is above what customers can be shown, and the Designer no longer writes one.
- Updated dependencies [5f45487]
  - @adminium/add-on-contracts@0.3.32

## 0.3.31

### Patch Changes

- 74f260e: A column can now hold a **Picture**. In the page editor each column says what it holds — Text, Picture or File — in one choice, and a Picture column's field in the New and Edit dialogs shows the picture with Upload, Choose existing… and Remove. **Choose existing…** picks a picture another record of the table shows or, for someone who can open the Files page, one uploaded there; the record always gets its own copy (`POST /api/v1/files/{id}/copy`), so deleting either never touches the other. The switch that drew initials beside a value now shows the row's picture where the page has a Picture column (still initials on a link column). A record's Files tab counts and lists every file the record holds that the reader may read, and a file one of its columns names has no Delete there. On the Files page, "Not attached" is now "Not used yet", and a new "Uploaded here" shortcut lists the page's own uploads.
  
  Saving a record through a page's file column now names only a file the person uploaded (or copied) that no record holds yet; another person's pending upload, or a file another record or the Files page holds, is refused. A save made from a form whose page settings changed meanwhile is refused with a message, so a picture uploaded into a column that no longer holds files is not lost. An app manifest's picture column is an image column with a file rule that takes pictures only: its sample rows may give it one of the bundle's pictures. The form designer's "Segmented" layout now says it shows a file list, not an attachment list.
- 348173e: "Start with an app" in Adminium Designer now shows each app's real screenshot instead of a placeholder, with a link to the app's demo on adminium.dev (or to its page there when it has no demo). The server fetches the screenshot from adminium.dev, keeps it, and serves it to the page. It does this only while the online app list is on, and it fetches only addresses on adminium.dev under `/shots/` or `/covers/`. If a picture cannot be loaded, the card falls back to the app's icon.
- @adminium/add-on-contracts@0.3.31

## 0.3.30

### Patch Changes

- 7a2f376: A child row can move the row it belongs to when it is made: `"moveOnCreate": "<state>"` on the child under the parent's `states.children` (Adminium 0.3.30). A sign-off a crew member makes on site now signs the job off by the job's own listed move, with the new sign-off counted, so the office's counts and the rules that run on a signed-off job follow. A job already signed off is left as it is, so a correction is still made; a job with no listed move there, or whose move's conditions fail, refuses the sign-off.
- @adminium/add-on-contracts@0.3.30

## 0.3.29

### Patch Changes

- 99b6a05: `adminium dev` listens on this computer only (127.0.0.1) unless `HOST`, the project's `.env`, its config or `--host` says otherwise, so an app's customer side loads with nothing to set; on any other address without `ADMINIUM_TRUST_PROXY` it says at start that a customer side will not load, where every public call used to answer 404 "Route not found". A quote of an order before the guest has chosen fills a required choice (a country) with one of its own values and shows it empty, as it fills a required name: it was refused, naming nothing. A public write refused without a reason the guest may hear is written to the server's log with its column and why (a column the table cannot store empty, a code typed with no add-on to read it), never a value. `app check` names the public create that leaves out a column its table cannot store empty. An app applied over itself says which columns it now lets be empty that their table keeps NOT NULL: an apply never changes that. The bounds a guest-typed number needs are written `rules.validation`, as the message now says.
- 06f1817: A value a rule writes from the settings row can name who to write when the setting names nobody: `"else": { "staff": "<column>" }` beside `setting`, a staff column of the rule's record or one link further. An aftercare call is then given to the rep who sold the job when the business has named nobody for aftercare, instead of being left with no owner.
- @adminium/add-on-contracts@0.3.29

## 0.3.28

### Patch Changes

- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- e9c44aa: A table can now say its rows take a resource for a time. `occupies` names the resource and the time (a start with its minutes or its end, or a whole day): no two counted rows of one resource overlap, so a room booked from two to three is not booked again at half past two. With `hours`, a table of the weekdays each resource works, a row on a day off is refused, and a timed row must lie inside the opening times; with `shared`, rows may share the time and only the hours are judged. It is the plain rule beside `booking`, with no kinds of visit, grid or window, and it is refused with the same codes. Needs Adminium 0.3.28.
- 68829fc: A rule's new row can take a value from the app's settings row and a day so many days on, a link can be held to the row written, and a rule's notices and mails carry only what each reader reads.
  
  - A `record.create` or `record.update` value may be `{ "setting": { "table", "column" } }`, read from the settings row as the rule reads the connection (a private table, a secret or personal column are refused; a staff column is filled only with somebody who signs in, else left empty and said in the run's log), or `{ "daysAfter": { "column" or "now", "days", "setting"?, "at"? } }`, a day so many days on, on the business's calendar. Words `automations.settingValue` and `automations.daysAfter`, Adminium 0.3.28.
  - `linkable.same` compares a column of the row a link names with a column of the row being written, or of the row a link of it names: a site visit's contact must work for the visit's deal's company. Judged also when a change moves the deal; refused `422` `not-allowed`, naming nothing of either row.
  - A row an earlier step of a run made (`{{steps.<name>.<column>}}`) reaches each person told or mailed as that person reads it: nothing of it for somebody who does not read its table or reach the row, nothing of a column they are not shown.
  - A mail to an address a column holds no longer fills the record's secret columns (by name, under `record.`, or written as a date or an amount). No mail carries a secret column.
- 4a587ff: A table whose rows take a resource for a whole day (`occupies` with `day`) can now name the last day too. With `until`, a row takes every day from its `day` to its `until`, both counted, and an empty `until` means it has no end. No two counted rows of one resource may share a day, so a person cannot have two covers that overlap, and a cover "until further notice" blocks every later one. The overlap is refused with `BOOKING_TAKEN`, and an `until` before its `day` with `BOOKING_OUT_OF_RANGE`. Needs Adminium 0.3.28.
- 68829fc: An add-on now says how far an app's role may go on each of its tables (`requiredSchema.tables[].appGrants`): which actions, and which columns it may read, change or fill in, or which never. What an app's `roles[].tables` asks past it is left out and named (`narrowed`, `skipped: "ceiling"` or `"not-offered"`), and a grant on such a table always carries its column lists. An add-on that says nothing is held by its own shape, as before. The install check lists each role's hold on an add-on's tables with its columns, under the add-on's row. An app update whose roles would hold more of an add-on's tables than the running version is refused with `ROLE_TABLES_WIDER` until it is sent with `"roleTables": true`; Studio's update check shows what is new, and Update sends it.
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
- c29f6e6: A column may now hold files a signed-in person uploads for it: `"rules": { "file": { "accept": ["png"], "maxBytes": 524288 } }` on a text column keeps one (a customer's signature), and with `"maxCount": 6` on a json column a list (a job's photos). The upload takes only the column's kinds and size, judged by the file's bytes, and keeps a picture without the place it was taken or the device. A save may name only a file its writer uploaded and no record holds yet: another record's file, a colleague's upload, or a picture sent unclean through another door is refused `422` (`file-not-here`, `file-type`, `file-too-large`, `too-many-files`), and an import, a rule or the public API names none. A file a record keeps is read with the record and changed only through it (`409 FILE_HELD` on the file routes). The kit gains a signature pad (`signature`) and a photo field (`photos`) for an app's own screens, and somebody whose role opens only an app's screens may now upload, read back and throw away such files. A create sent again under its retry key is now answered with the row the first made before anything of it is judged or hooked again.
- 643da19: A total that takes the newest row's value (`rollup.latest`) holds the column that keeps the row's key to the type of that key, in the manifest check and on the server, and says so when the child table has no key of one column. The people picker (`GET /people`) searches by name in the query itself and answers the first by name, so an old account is no longer pushed out by newer ones whose address happens to match. A warning that an app's table stops being private is matched by the app's own table, not by a table of the same name in another schema.
- 723027b: A foreign key may now name only a row that meets some conditions: `"rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } }` keeps a quote line to price-list lines still offered. A new row, or a change that moves the link, naming a row that does not meet them is refused `422` with the field's code `not-allowed`, for everybody and on every door (a form, a bulk edit, an action, an automation, an import, the public API); a row already naming one retired since keeps it while its other columns change. An operator can set the same rule in Studio. Studio's save also keeps the staff, mention, place and area rules an app installs with their own column again: before, a save on a connection holding them was refused.
- e514388: An app can write to people about a row that is removed: an outbox producer with `onDelete` queues one message for each removal (from the dashboard, a bulk removal, the app's own screen or a public entry), with the removed row's values kept in `was` for its template. For a table named so, a message no longer stops the row it is about from being removed: as the row goes, each message that named it lets go of its link and stays in the log, and one still waiting is skipped as no longer needed. An app's own people (`app:<key>:staff`) can read which of the app's shipped rules are switched on: `GET /api/v1/apps/{key}/rules` answers each rule's key, its name in the reader's language and its switch, and nothing else of a rule; a staff side asks it with `staff.rules()`.
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.
- dba5e78: A kept total can be the newest child row's value instead of a sum or a count (`rollup.latest`): a deal's amount is the total of its last sent quote, kept in the statement that writes the quote, with the key of the row it took beside it.
- 64ab81f: An app can be made of parts its owner switches on and off (`modules`, with `"module"` on a table, a page, a rule, a document, an email producer and a public entry, and `"modules"` on a role). A part that is off has no pages, starts no rule, draws no document, queues no email, closes its public entries, and its roles hold nothing on its tables; its records stay, a role of another part that is granted them goes on reading them, and nobody writes them. The app's settings page has a **Parts** card whose switches ask first (off lists what is open in the part; on says nothing is caught up), and the install check has a tick per part. A part built on an add-on the app only suggests is left out of an install without that add-on and put in when the add-on is connected, so such a table no longer makes its add-on required. A role's name can be given in several languages (`names`). An app that shows maps (`"maps": true`) makes its install ask, once for the whole install, whether maps are shown.
- 3a89ed0: A move may have a last day: `requires.notPast` names a date column of the row, and the move is refused for every writer once that day has passed where the business is (`409` `STATE_DATE_PASSED`, told to a customer as `PUBLIC_TOO_LATE`). An app may add it to a move of a table built on an add-on's shape, so a quote is accepted or declined no later than its `valid_until`, by staff as much as by the customer. A public entry may ask for a column only with some values of another (`requiresWhen`): the name typed with an Accept, and never with a Decline. A share link's key every entry of which belongs to a part is left out, and made, with that part.
- 4a587ff: A message about a row can now be answered to the person who owns the row. An outbox producer, and a rule's email step, may say `"replyTo": { "staff": "owner_id" }`: the message then carries, as its Reply-To, the sign-in address of the staff member that column names, looked up when the message goes. Both may name a staff column one link away (`deal_id.owner_id`, the owner of a quote's deal). With nobody there (an empty column, or a person who is removed, suspended, only invited or a sample person) an outbox message falls back to the house's own Reply-To if it has one, and the message is sent either way. Only a staff column can be named, never an address. Needs Adminium 0.3.28.
- d50a6e3: Five words for a rule, each needing Adminium 0.3.28. A relative condition of a scan or a condition step may read its amount from the app's settings row: `"right": { "amount": 7, "unit": "days", "setting": { "table": "settings", "column": "nudge_quiet_days" } }` reads the number at each tick, and keeps 7 while the setting holds none. A notice may go to the lead of the person a staff column names, never to that person: `"to": { "column": "asked_by_id", "lead": true, "else": { "roles": ["admin"] } }` tells whoever leads a team she is in and can open the record, and the `else` roles when there is nobody. A rule run by a change reads its record as it was before it, `{{was.<column>}}`, in a notice, in a value it writes and in its e-mail; the row as it was is never shown in Workflow Logs and is dropped when the run ends. `{{<staff column>.name}}` is the name of the person a staff column names. A rule's e-mail to a person may carry `{{recordUrl}}`, the record's address, given only to somebody who can open it.
- 036d404: An app's sample rows for an add-on (`sampleData.addOns`) may bring the add-on's things and ask it for their stock. A row of a table the add-on's ledger also writes is taken when a role of the add-on may create such a row by hand, without any column the ledger keeps. The file's new `moves` are changes of state made as real saves once its rows are in, so the add-on's own ledger writes what follows (a receipt posted: stock in). What the ledger wrote is listed as the app's sample and leaves with it; a move that is refused undoes the whole file and says why.
- d396106: A sample row marked `"@onlyIfEmpty": true` may add `"@fillEmpty": true`: when the table already holds its one row (a settings row the install wrote), that row takes the sample's values in the columns it holds nothing in, never over a value. Removing the sample empties those columns again where nobody changed them since, and leaves the row.
- f6ad6ad: An app's sample rows can take numbers in a series of the app's own. A gapless `sequence` marked `"sample": true` is given by each sample row, with the text written from it (`"code_seq": 7, "code": "J-07"`), and the next real row follows the largest; it is refused on a table built on an add-on's document, whose numbers stay off limits to a sample. Needs Adminium 0.3.28. A text column that links into an add-on whose keys are numbers now answers a value that could never be a key with "not found" on every engine, where Postgres answered with a database error.
- dba5e78: An app's sample data can bring its own people and teams (`sampleData.people`, `sampleData.teams`, and `{"@person": "<key>"}` in a sample row). They are staff marked as sample people: they cannot sign in, are never mailed, and go when the sample data is removed.
- 38a6381: A role's read, update or delete of a table may name several reaches, any one of them enough: an account manager reads every won deal, and an open deal only while he is listed on it (`"rows": { "read": [{ "reach": "all", "while": { "column": "state", "in": ["won"] } }, { "reach": "own" }] }`). Each reach is its own whole test, as two roles' are. A listing a table is read `through` may count only while a column of it holds some values, or is empty (`"while": { "column": "ended_on", "isNull": true }`): a member row whose end is filled in lists nobody, at once, on every read, and a dashboard figure kept for a moment is dropped when the listing changes. A row hung under its parent (a deal's comment) is hung only under a parent the writer's own reach of that table reaches: the account manager comments on a deal he is on, and on no other won deal he reads (403, reason `parent-not-theirs`). The role editor shows several reaches in words, keeps them through a save, and says when a listing counts. Both words need Adminium 0.3.28.
- dba5e78: An app that builds a table on an add-on's shape may hold one of the shape's moves to a condition on a column the app itself added (a quote is sent only once its discount is approved). It may still ask nothing less than the shape does.
- e54570c: A summary's section can read the rows of the people its reader leads (`"reach": "team"`), add columns up over every row (`sum`), list a line a person (`"by": "owner"`) and measure a sum against a target (`target`). Each is read as the person the summary is for, when it is sent: a figure their role cannot answer is left out, never zero. A summary says when its figures were read; a signed-in person can ask for their own with `POST /api/v1/me/summaries/{ruleId}/send`, three times an hour; and a summary job can no longer be queued by hand. Needs Adminium 0.3.28.
- 10ecd5c: A rule can tell the people a table lists against its record: `"to": { "listed": "deal_members" }` on a notice, `"to": { "kind": "listed", "table": "deal_members" }` on an e-mail (one each), from an app's manifest or the rule editor. Only those listed who can sign in and open the record when the step runs are told; a suspended or sample person, somebody whose role does not reach the row, and a cover outside its dates are passed over. The install check's Parts card now draws a part that waits for an add-on under that add-on, names the roles the ticks leave with nothing to open, and says what the install will make (tables, roles, rules) worked out from the ticks; the app page's Parts card draws its parts under their add-ons and names the roles left with nothing.
- 64ab81f: Rules can tell the person a record belongs to: a notice or an email to a staff column of the record (or of a row it links to), once for each spell a row meets the conditions, a summary for each person of their own rows, and a row one step makes read by the steps after it. Each person can set quiet hours and when their summaries are sent; an urgent notice is not held.
- 1408627: "Their own rows" now says by which way. The columns that decide whose a row is are changed only by somebody the stored row names in one of them, or who leads that person: a helper listed on a row, a cover, or the owner of its parent works on the row and can no longer take it or give it away (403, `not-theirs-to-give`), the hand-over button included. A role's row reach gains `by`: of the rows the person reaches, only the ones a staff column of the table names them in, so an app can let everybody on a deal read its notes and each change only their own. The Rows dialog shows the narrowing and keeps it.
- dba5e78: A role can be held to some rows of a table: a person's own, their team's, the ones nobody owns yet, and only while a column holds a value. A table says whose its rows are by a staff column, a listing in another table (which may have dates), or its parent (`belongs`); a role's `limits` say which rows its read, update and delete reach (`rows`); a table marked `private` is read by its own people and by nothing else. Roles & permissions has a **Rows** dialog per role that says each limit in words and counts what a chosen person would see; Settings → Team has **Teams**, whose leads reach their members' rows; deleting an account for good first hands the rows that name the person to somebody else.
- Updated dependencies [96d2faf]
- Updated dependencies [64ab81f]
- Updated dependencies [64ab81f]
  - @adminium/add-on-contracts@0.3.28

## 0.3.27

### Patch Changes

- @adminium/add-on-contracts@0.3.27

## 0.3.26

### Patch Changes

- c211312: An app can have a phone app for its customers: a third side, `mobile`, an Expo (React Native) project in `apps/<key>/mobile/`. `adminium app new <key> --mobile` writes one, and the Designer's "what to build" menu has **Mobile**. Adding one installs Expo's packages (about 350 MB), and a person is asked first; `adminium app approve-build` gives that yes for a phone side that came from elsewhere.
  
  In the Designer the preview has a **Phone app** side: the app in a phone's frame, built for the web by Expo. **Open on a phone** shows a code that a phone with Expo Go, on the same network, scans to run the real app against this computer's data. Nothing is sent to anyone else, and the Designer itself stays on this computer. A phone side is a preview of a project being designed or developed: `adminium start`, a packed app and an installed app never serve it.
  
  An app with a phone side gets an **app key** (`adm_app_…`) beside its customer key when it is installed. It reaches what the customer key reaches, needs no `Origin`, and is refused from a browser. Studio's API keys page lists it as "PHONE APP"; an update that adds a phone side asks before making it. A server key is now also refused when a request carries `Sec-Fetch-Dest`.
  
  New skill for coding agents: `adminium-mobile`.
- @adminium/add-on-contracts@0.3.26

## 0.3.25

### Patch Changes

- @adminium/add-on-contracts@0.3.25

## 0.3.24

### Patch Changes

- @adminium/add-on-contracts@0.3.24

## 0.3.23

### Patch Changes

- @adminium/add-on-contracts@0.3.23

## 0.3.22

### Patch Changes

- d339d27: Automations reach one row further, and say what to write when a value is missing. A rule can name a column of the row its record links to (`customer_id.email`): as an email's recipient, and as a placeholder. A placeholder can carry a backup (`{{first_name|there}}`), written when the value is not there; an email block can be tied to a value (shown only when it is there, with other words in its place for a text or a heading). The email editor draws each placeholder as a chip that asks for its backup, has a Visibility section on every block, and previews the email as a reader with no values is sent it.
  
  An installed add-on can give Automations a step. The add-on's manifest says what the step is called, what a person fills in, and the one row of its own table the step makes (`addOn.steps`); the builder offers it under "From add-ons", and a rule runs it through the same write as "create a record", so the add-on's own rules, mails and events follow. A rule keeps a step whose add-on was removed and says which add-on it lost. A personal column of the record may be read only for an input the add-on itself keeps personal, and is never written to a run's log. A rule that holds such a step is checked again when it is switched on.
  
  An add-on can also say what its tables are, in one line each, and offer questions for its own pages (`addOn.assistant`). The assistant reads the lines when it describes a table and shows the questions on the add-on's pages. An add-on cannot give the assistant a tool, switch anything on, or widen what a person reads.
  
  On Automations the assistant drafts a whole rule: it looks up the live templates, the address columns, the roles and the steps add-ons give before it drafts, and says what it left out. The draft's card is drawn by the builder itself. With a rule open, a change is put into that rule's unsaved draft ("Apply to this rule"), marked, and undone with one click; nothing is saved until the person saves.
  
  Manifests that use the new words need Adminium 0.3.22 or later.
- Updated dependencies [d339d27]
  - @adminium/add-on-contracts@0.3.22

## 0.3.21

### Patch Changes

- @adminium/add-on-contracts@0.3.21

## 0.3.20

### Patch Changes

- f9c422e: A document's list may be made of up to six sources (four before), and a source that reads an add-on's rows can print an amount as taken off (`takenOff`): what the add-on keeps as 4.85 reads −4.85, so a folio or a receipt can name each reduction among its charges.
- @adminium/add-on-contracts@0.3.20

## 0.3.19

### Patch Changes

- 5cfc90d: An app update gives a column its foreign key when the app now declares it `fk` and the table kept it as a plain number (a column first written `"type": "int"` and later made a link, as Adminium Designer does when it adds an add-on's rule to it). Before, the update changed nothing in the database, so nothing that follows the link found the row's parent: a rule that posts a ticket's lines to an add-on never fired, and said nothing. The check lists the change and refuses it, by name, while rows point at a row that does not exist (`LINK_ORPHANS`). A line whose rule still has no link behind it is now refused when it is saved, instead of being saved and never posted.
  
  On SQLite, adding the link rebuilds the table, and the rebuild ended by checking every foreign key in the whole database: a row in some other table that already pointed at nothing stopped the update halfway. The rebuild now refuses only what it would break itself; what was already there is left as it was.
- b98ea0a: Four things an app that builds on an add-on needed.
  
  - A link into an add-on's table may take its default from the app's settings row, when the settings column links into the same table (`rules.default` beside `rules.addOnLink`). The default is left empty, and no save is refused, while the add-on is not connected.
  - A role's limit may say which rows its update reaches, by what a column holds now (`writableFrom`): a clinician moves a visit along until it is seen, and cannot take a seen visit back. Judged on the stored row, through every way of changing a record.
  - Someone who opens only their app's screens can ask the stock words of an add-on connected to that app ("3 left", the batch about to expire).
  - An app's sample may hold the rows that link its records to an add-on's ("this visit type offers the flu kit"), and they are removed with the app's sample. What an add-on's ledger counts is still the add-on's to write.
  
  A manifest that uses the first two sets `minAdminiumVersion` to 0.3.19 or later.
- 359b03f: Somebody who holds two limited roles on one table, one of which says which rows it reaches (`writableFrom`), is now held to each role on the rows it reaches: a column one role may write is no longer writable on a row only the other role reaches. Before, the two limits were added together and the row limit was dropped.
  
  When a discount code is checked before it is saved, the stored codes that read like it are named only to somebody who may read the codes; somebody who may only make codes is still told whether the word is taken.
  
  A column may keep the last four characters of a code a person types (`codeLast4.of` naming the column a `lookup` reads), as it already could for a code Adminium makes: a payment row can show which gift card paid without showing its code.
  
  An app update no longer adds a foreign key to a table the app took over from somebody else (an adopted table): such a table is left as its owner keeps it.
- 66727ff: An add-on's ledger can bring a row in under a code it already has: a code rule that says `givenByLedger: true` lets the add-on's own answer give the code on a row it adds (an older gift card, moved in under the code its holder has always had). The code is kept when it is the rule's prefix and 4 to 16 capital letters and digits and no other row has it; with none given Adminium makes one as before; a change never writes a code, and no person's save gains anything. A row such an answer adds may also start in a state that only a planned move reaches from the first state. On a server with few tables a price rule's "make them for me" was refused because a link Adminium had only guessed from a column's name counted as a real one; it no longer does. A price rule that cannot be stored is now refused before any column or table is made for it, in the review and in the save; it used to add them first.
- e59005d: A shape's part can say what its rows are to a price rule on the same table: `inAdjust` names the column that marks a row which takes no reduction (a gift-card load) or is something sold that pays later (a voucher). When Adminium Designer adds such a shape to an app's lines, or adds the price rule to lines that already carry one, it writes `excludes` or `paidBy` on the rule's line, so a discount for the whole order no longer comes off a card load.
- @adminium/add-on-contracts@0.3.19

## 0.3.18

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- 7666dbf: A column may be required for some values of another (`requiredWhen`) and also be filled by a copy that only fills what a write leaves out (`copy` with `mode: "default"`, without `follow`). The copy runs first; the column is asked for only when there was nothing to copy either, so an order sent by email needs an address: its supplier's, or one typed on the order. An add-on's settings table (`addOn.settingsTable`) now counts as a one-row table a rule may read a setting from, even when it links to other tables.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [a4f5e36]
- Updated dependencies [ba7049f]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/add-on-contracts@0.3.18

## 0.3.18-rc.0

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 49dc266: Adminium Designer builds on an add-on that keeps its own tables. Asked for an app that tracks stock or supplies, it looks at the add-ons first, asks for Inventory when the server does not have it, and makes a table of the app take stock when a row is saved, with a new tool that writes the link column, the rule, the requirement and the role's read access together from the add-on's own manifest. Its check holds such a rule to the add-on, the add-on's card says how many tables it adds, and the Architecture tab joins a table to the add-on it posts into. `adminium app check` checks a rule's inputs against an add-on in sight. The skills and the docs gain "Stock from the Inventory add-on", "An add-on that keeps its own tables" and "Take stock when a row is saved".
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- 7666dbf: A column may be required for some values of another (`requiredWhen`) and also be filled by a copy that only fills what a write leaves out (`copy` with `mode: "default"`, without `follow`). The copy runs first; the column is asked for only when there was nothing to copy either, so an order sent by email needs an address: its supplier's, or one typed on the order. An add-on's settings table (`addOn.settingsTable`) now counts as a one-row table a rule may read a setting from, even when it links to other tables.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [ba7049f]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/add-on-contracts@0.3.18-rc.0

## 0.3.17

### Patch Changes

- @adminium/add-on-contracts@0.3.17

## 0.3.16

### Patch Changes

- bc0284d: Adminium Designer: a first build worth keeping. An app's own screens now start with a look: made parts (a header with the business's name, cards, a form, buttons, an empty state; a list and a board for staff) in `src/app.css`, drawn from `src/theme.css`, in one of four directions (clean, warm, bold, calm), light and dark. The first time a side is added the Designer asks how it should look (four directions, "Surprise me", or your own words) unless the request already said; the choice is kept in the app's `look.json`. "Change the look" under the last turn switches direction with no model call and saves a version. The Designer gives the app a short name of its own, the session's title follows it, and a screen's header follows a rename at the next build (`APP_NAME` from `@adminiumjs/adminium/side`). It writes a few sample rows for what customers read, and sample rows written after the first apply are now added when the app first names them. A project made by `adminium design` starts with React and the public client, so a first build shows no package card; elsewhere the screens' packages are asked for on one card. A file refused as invalid JSON shows the lines around the fault and what is still open there, and says so when the same text is sent again. The preview no longer says a side "did not build" after a later build fixed it. A failed turn shows the model provider's own reason when it gave one. `adminium app new` writes the same starter.
  
  The check of an app's public access says where a guest quantity's `validation` goes (on the column) and what to do when `expect` names a figure Adminium does not work out.
- 6e3832c: The Designer sends less at each step. What a turn no longer needs is cut to a line before each call to the model: a file read before it was changed, the earlier writes of a file written again, a check a later check replaced, reference pages read many steps ago. On the turns measured this takes 20 to 46 % off the conversation sent in a long turn. With Anthropic, the unchanged part of each request is read from its prompt cache, and what the cache read is counted in the tokens shown. A sample check that models misread is reworded to say what to write.
- @adminium/add-on-contracts@0.3.16

## 0.3.15

### Patch Changes

- bb75c32: Adminium Designer: "Start with an app" on its home page. A published app is installed as it is (Studio's own install, opened on that app) or made your own: its source copied into the project under a key and a name you give, renamed wherever the old key was written, and built with the app's own build once you approved the command's exact words (`adminium app approve-build`). And the Designer on a server people reach: off until the operator sets `ADMINIUM_DESIGNER=live` and a Super Admin switches it on in Settings → AI with their password; it has no preview there. The folder check now judges an app's public access as an install does. In a copied app the Designer asks before it changes a file the app's build runs, and it never writes a `build.json`. Switching the live Designer off stops the turn that is running, a wrong password at the switch and every answered card are in the audit log, and on a live server the Designer uses the models the server has. A model provider's redirect is never followed. A copied app's build cannot read a file outside the app's own folder, and is not run while a source file plainly names one; an unchanged copy is not built again, and a copy is taken only from the repositories of publishers Adminium vouches for.
- @adminium/add-on-contracts@0.3.15

## 0.3.14

### Patch Changes

- 100163b: Adminium Designer, tuned on real models. A new app starts bare, named from what was asked. The Designer builds on an add-on's shape from the add-on's own manifest (`build_on_shape`), is sent back to check errors it left and told once about a table nobody can open, asks a model's server again after a passing failure, and asks for a screen's packages at the version this server knows. A turn may use 1,500,000 tokens and a session 15,000,000 (`designer.turnTokens`, `designer.sessionTokens`). A screen that stops with an error when it opens says so in the preview. The app's tests, and any file in `hooks/` or `actions/`, wait for the person's yes; an app's own screens are served only on the preview's address while the Designer runs; a connection test sends a saved key only to the address it was saved for; and the link `adminium design` prints is good for fifteen minutes.
- @adminium/add-on-contracts@0.3.14

## 0.3.13

### Patch Changes

- @adminium/add-on-contracts@0.3.13

## 0.3.12

### Patch Changes

- @adminium/add-on-contracts@0.3.12

## 0.3.11

### Patch Changes

- @adminium/add-on-contracts@0.3.11

## 0.3.10

### Patch Changes

- @adminium/add-on-contracts@0.3.10

## 0.3.9

### Patch Changes

- @adminium/add-on-contracts@0.3.9

## 0.3.8

### Patch Changes

- 68fa21f: An app can keep a shared link's code from its staff: `code: { …, "hiddenFromStaff": true }`. A kitchen member could open any online order's link from the staff screens, read the diner's details until 30 days after pickup and cancel "as the diner". The code is now left out of every staff read — rows, exports, live updates and the history — for every role, Super Admin too, while the link still opens its order and the order's own emails still carry it to the diner.
- 35a8ef1: A date column can now be kept on either side of another date. `notAfter` takes `{ "column", "via"? }` as `notBefore` does, besides `"today"`: a hotel's credit for nights not stayed ends by its stay's departure. Either side may say `when` it holds (conditions on the row, as the write leaves it) and whether the same day is `strict`ly out, always or under conditions: a guest who left early is credited from the day after the arrival, a guest who never came from the arrival itself. A bound is judged again when a column its conditions read changes.
- 35a8ef1: An app's document can be for some rows only: `where: { "column": "kind", "in": ["taken"] }` on a `receipt` means money given back never prints as "Amount received". Another row has none: the render answers `409` `DOCUMENT_NOT_FOR_ROW`, and an email that would carry it goes without it rather than failing.
- 717f9ff: A price by the night can be a part of another row's: `perNight.of: { "via": "stay_id", "column": "room_total" }`. A hotel's credit for the nights a guest did not stay was priced at today's rates, so after a rate change it credited nights at a price the stay never paid. It now comes to what those nights cost the guest: today's price while the stay's rates are unchanged, scaled to what the stay was charged after they changed, and never more than it.
- b0dab38: Plain text a guest types now takes the punctuation a sentence is written with in their own script: `! ? : ; "`, `¿ ¡ « » „ “ ”`, the CJK `，。、！？：；「」『』・` and the Arabic `، ؛ ؟`. A diner's note like "少放辣，切六块" or "بدون بصل، من فضلك" was refused before. A column in a `plainText` list may now be given as `{ "column": "note", "digits": 4, "max": 140 }`: up to 4 digits in the whole value ("2 without onions", "table 12", never a phone number) and up to 200 characters instead of 80. A name keeps no digits. The link check reads the ideographic full stop as a dot (`evil。com`) and digits as part of an address (`shop1.com`), and `www.` is found in fullwidth letters too. The manifest validator now warns when a plain-text column's `maxLength` is longer than its plain text takes, since a guest who types to the end of the field is refused.
- 717f9ff: An app can give its public keys a budget of their own for its peak: `publicKeys.<key>.peak: { "reads", "writes" }`, from Adminium's own 3,000 reads and 300 writes a minute up to five times that, and `customer` may be named here for its peak alone — the guests' key is the one a show going on sale meets. Each visitor still gets a twelfth of it. The install writes it on the key (a new meta migration, 0048, adds the two columns), an update brings it in step, and the API keys page shows it beside the key.
- 0485530: An app's role can now limit what a new row it creates may be given, as it already could for a change: `limits.<table>.creatable` lists the columns, and `creatableValues` the values some of them may take. A kitchen tablet that may take phone orders could pick an order's channel, its customer, its link code and how it was paid; a door phone could give an order a code worth its whole price. Now a create outside the limit is refused `403` `COLUMN_FORBIDDEN` with `reason: "create-limit"` — on the create itself, each value of a repeat, a row added from a parent's form, the dry run, and an import (which may not bring in a column outside the limit). A value left empty, and the state column at its first state, always pass. The limit is kept through a save of the role in the permissions matrix.
- 7f396db: A sample-data table can be marked `"onlyIfEmpty": true`: its rows go in only when the table holds none. Online Ordering's opening hours (one row a weekday, each weekday unique) stopped "Add sample data" for a kitchen that had already set its hours; now the sample leaves the hours alone and adds the rest. No sample row may point at a row of such a table.
- 0bd3941: A table no guest creates rows of can now keep a desk's retry key: mark a unique, nullable text column `retryKey: true`. A payment or a refund saved again after a reply that never came answers the one the first save made (`clientKey`, `replayed`), instead of recording the money twice. Before, a staff retry key needed a public create entry on the table.
- 35a8ef1: An app's state rules say a few more things. A late move may carry a `where`: only a move whose row meets it is judged, so a hotel's cancellation by the house is never marked late, even inside the window, and a late flag sent for it is dropped. An `onlyLater` entry may be `{ "column": "depart", "in": ["in_house"] }`: the date moves only later while the row is in one of those states, so a stay in the house cannot be shortened by a change of its departure while a booked one still can. A table may set off up to 8 effects (was 4), and an app may list up to 64 public entries (was 32).
- 5316108: A waitlist claim can release the places it took. With `reserved: { "states": ["returned"], "releaseTo": "released" }`, an offer claimed moves as many of its pool's returned tickets to `released` as places it takes, in the same write and under the same lock. Before, the returned tickets stayed kept after the claim: the public read the show as sold out while places were free, and the box office's count of places "back for the waitlist" was too high.
- @adminium/add-on-contracts@0.3.8

## 0.3.7

### Patch Changes

- @adminium/add-on-contracts@0.3.7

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
- 34e24b4: A picture on an app's public pages (a dish, an event poster) is now kept by browsers and caches for five minutes instead of a week, and then asked for again by its tag, which costs nothing while it is still shown. A dish taken off the menu, or an event moved back to draft, stops showing within minutes. A picture is also never served from records only a signed-in guest may read: the picture route answers them as it answers a missing picture, and an app that asks for `pictures` on such an entry is refused.
- 7775af3: A guest can ask for a confirmation email again from the row's own link. An app puts `newLink` on a row's own-link entry. It names another link of the same row (such as the link in a "Confirm your order" email), the outbox message that carries it, and `when`, the conditions the row must meet. `when` is required here. `POST /public/records/{ref}/{id}/new-link` then makes that link again, so the old one stops opening anything, and the link the guest asked from keeps working. The email follows the message's own producer: it goes where that producer sends it, read from the row and never to an address in the request, and only while the producer's gate is open. The app may not let a guest change that address.
  
  The new code and its email are saved together. When the email cannot be queued, nothing changes and the old link still works. Asks are limited to 5 a day per row and 5 a day per mailbox across the table, and one a minute per row. An ask over a limit, while the row does not meet `when`, or while that link is stopped is refused with `409`, and nothing is sent or counted. A message that waits for a person's approval, or whose producer repeats by another column, cannot be sent from a link. `when` and the gate also apply to the signed-in "Make a new link".
- Updated dependencies [765bc4f]
  - @adminium/add-on-contracts@0.3.6

## 0.3.5

### Patch Changes

- @adminium/add-on-contracts@0.3.5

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
- @adminium/add-on-contracts@0.3.4

## 0.3.3

### Patch Changes

- 69ba57d: The code a shared link opens a row with is shown to the staff who read its table, even when its name reads like a secret. A studio's `share_token` holds the handover link Adminium made to be sent, but a name with `token` in it was taken for a secret and left out of every answer, admins' included: the desk could not show or copy the link, and "Make a new link" answered without the new code. Now the install says the link's column is no secret, on a table the app made, so the list, the record, a new record and the new link's answer all carry it, and a new record gets its code when it is made. A `code` rule by itself shows nothing: a code column whose name reads like a secret, with no shared link and no `secret: false`, stays one, as every code rule written before this release does. A manifest column may say `secret: true` or `secret: false` to settle the guess Adminium makes from its name, as `personal` does for personal data, but an app shows a column only on a table its install made: on a table it reuses (your `users`, with its `api_token`), a rule that would show a secret or take a personal column's mask off is skipped, the check step says so, and only a Super Admin can show the column, in Studio. A secret you set in Studio wins over an app's word, and an app may add only `secret: true` to a column of an add-on's shape. A Studio save that stops any column being a secret needs Super Admin, as turning off a personal-data mask does, and so does using a project's schema file that would. The public side never shows a code unless an entry names it: an entry or a generated endpoint that names no columns leaves codes out, and no entry or endpoint of the table, anonymous or not, may show, filter, search or order by a shared link's code. The audit log and the automation logs keep `[code]` (or `[new code]`) where a code was, neither the assistant nor an AI-assist prompt's sampling ever reads one, and "Make a new link" answers with the new code only to someone who may read the table. A column renamed from a secret-looking name to a harmless one stays secret. No rule copies a secret, personal data or a shared link's code into a column where it is not kept the same way: a `copy`, a stamp that copies a column of its row, or a formula reading one, is refused in the manifest and in Studio, and skipped (saying why) by an install. A shared link's code is never copied at all. An automation on a deleted row acts on the row as it was, while its log keeps `[code]` and masked values as before.
- 1e00e94: A column can be required only for some values of another column of its row: `"requiredWhen": { "column": "kind", "in": ["away"] }` asks for `person_id` on an away event and not on one in the office. A create or an update that leaves the column empty while the other column holds one of the values is refused on every door (a form, a bulk edit, an import, an automation, an outbox's change) with 422 `VALIDATION_FAILED` and the code `required` on the column, and on the public API with its one refusal. Moving the other column to one of the values over an empty column is refused too. A create that leaves the other column out is judged by that column's database default. A yes is a yes in any spelling (`on`, `y`, ` true`, `1`), and on MySQL a text value is compared as MySQL compares it (`AWAY ` is `away`). An edit that changes neither column is not judged, so a row kept from before the rule can still be edited, in the record form too. Two people changing the same row at once cannot together leave it breaking the rule: the second write is refused. Studio refuses the rule beside `required`, on a column Adminium fills, or with a value the other column's own list does not have, as the manifest does, and a yes or a no for a number column on Postgres or MySQL. A number written to a number column there stays a number, whatever a rule lists. The record form marks the field required as soon as the other column holds one of the values, including a yes read back as `1`.
- 1e00e94: A formula can count the hours between two moments of its row: `{ "hoursBetween": ["started_at", "stopped_at"] }` works a time entry out as 2.50 for 09:15 to 11:45, rounded to the column's places, on Postgres, MySQL and SQLite. The hours are the time that really passed: a time kept without a zone is read on the server's clock, so the night the clocks change counts an hour less or more. A stop stamped `now`, and a time sent without a zone for a column that keeps one, are counted as the moment that is stored. On SQLite a start filled by `unixepoch()`, and a text with its zone after a space, are read as the moments they are. An empty start or stop, a day the calendar does not have (30 February), or a stop before its start, leaves the hours empty rather than wrong. Hours the column cannot hold are refused with 422 `VALIDATION_FAILED`, the code `out-of-range` on the moments they are counted from, on every engine; so is any formula whose result its column cannot hold.
- 69ba57d: A manifest is refused when a column the outbox gives to Adminium (its status, sent time, error, skip reason, approver or effect columns) also has a rule that decides its value, such as a stamp of who approved, or one that refuses a value (allowed values, a validation, required, a date bound). The install used to accept it, and then every message the desk made was refused with "approved_by is written by Adminium", or stuck when Adminium's own write was refused. The address and the language the outbox writes when it looks them up take no rule that decides them, nor allowed values or required; a validation of an address a person types is still fine. Nor may another column's rule read one of them where the read could refuse Adminium's write: a note required once a message is sent, a formula worked out from when it went, or a date kept after it. The refusal names the column and the rule, and a Studio save refuses the same rules on an installed outbox's columns. Adminium's own writes to its outbox are never held to a column required only for some values, so such a rule, however it got there, never stops a message.
- @adminium/add-on-contracts@0.3.3

## 0.3.2

### Patch Changes

- ba84748: An app's document can leave rows out of a list it prints. A `collection` in a document mapping takes `where` (keep only the rows whose column holds one of the values) and `unless` (leave out a row whose column is true or set), the same words a statement's sources use, so a till receipt can skip voided lines with `"unless": "voided"`. Both must name a column of the listed table, or the manifest is refused.
- ba84748: An app's staff screen can send values for the slots its app lets a request fill when it asks for a document, so a label sheet can print as many labels as the screen asks for: `POST /api/v1/apps/<key>/documents/render` takes `values`, by slot id, and a document entry in the manifest lists the slots a request may fill in `requestValues` (up to 8, each one it does not map). Only those are taken: a slot the entry does not list, one that reads a column, one the add-on fills itself (the date, the number, the currency), one that holds money, a percentage, an address or a date, one the document's own typed values fill, or a value the slot cannot hold is refused with 400 and names the slot, and nothing is drawn. An app that lists a slot its add-on keeps for itself is refused at install. A document drawn with values names the slots they filled, is never emailed on its own (someone settles it, as with a customer's own request), and a later print of the same row takes nothing from it. The same values give back the same document; different ones draw it again.
- 2a3e2e3: Two public keys on one database can no longer be set up so that a person signed in on both changes where their own row points through one key and reads another person's rows through the other. Where one key reads rows by a column of their parent (a proposal naming its terms), a key, endpoint, scope or app install that would let another key write that column is refused and says which key and column. Server keys, which no person holds, are not affected.
- e9b4473: An app's email template can list every variable Adminium fills in its `vars`: `appName`, an add-on's public setting (`addOn.<key>.<setting>`), and columns with a number in their name. Before, the list refused them even though the template could use them.
- @adminium/add-on-contracts@0.3.2

## 0.3.1

### Patch Changes

- d332dda: A document's states hold on every write (moves, requirements, roles, locks, child rows, no-delete, dates that only move later); a payment's date may be bounded by today and by its invoice (`notAfter`, `notBefore`); an accepted document is sealed with a fingerprint; a hook may make its judgement part of the update (`expect`).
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
- 85e813a: A few more words an app's manifest may use:
  
  - `rules.normalize`: a text value stored trimmed (`trim`), or trimmed and in
    lower case (`email`), whoever writes it — so an address kept unique and a
    person signing in with it agree on every database.
  - A stamp may copy another column of the same row as it stands when the stamp
    is written (`{copy: <column>}`), and a `byOrigin` stamp may leave staff
    their own choice by naming only the public side's value.
  - A public entry's `writableWhen` may say a date is `before-today`.
  - An app may ship up to 32 email templates.
- 5310571: An outbox producer may be switched off by a bool of the app's settings row
  of its own (`gate: {setting}`), so each notice a studio receives can have its
  own switch.
- 36b94b6: An app's outbox sends only what it made or a person approved. A message an import or an undo brings back waiting to go now waits for a person (held, or failed to queue again) instead of going by itself; one approved with no day worked out goes at once instead of never; and a batched message is dropped or overtaken like any other while its window is open. A batch takes its window as its due, so a manifest may no longer give it another.
- 709f318: A public entry may say which columns a write through it must fill
  (`requires`: accepting a proposal carries the typed name), and a child
  entry reached through its parent (`visibleWith`) may change the rows it
  reaches, naming what it may write.
- 64f6162: A sample bundle must spell a gapless number `null` in every row, so adding sample data never numbers a row into the real series.
- 47cd78c: Sample data can date a row by a day of a month (`{"@month": -2, "@dom": 14}`), so history counted in calendar months keeps its shape whatever day it is added on.
- eb78d63: A sample row can say `"@onlyIfEmpty": true` — an app's own settings row is added only when the operator has none, and never stops the add or takes theirs over.
- c519311: A shared link's key may no longer name an `enabledBy` switch, which nothing read: a shared link is switched off in its own row.
- 4ca20c3: An app's table can be built on an add-on's shape: the install checks it against the installed add-on's pinned shape (409 SHAPE_MISMATCH naming the column), records which columns the shape owns, and the column inspector marks the shape's rules as set by the add-on and asks before one is switched off — after which it stays the operator's.
- Updated dependencies [c440bee]
- Updated dependencies [7426bc4]
  - @adminium/add-on-contracts@0.3.1

## 0.3.0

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
- 64a1f12: **Sample data that follows the clock.**
  
  Sample rows can land on working days (`@workdays`), name a calendar day in the venue's zone, take
  a different status depending on whether their time has passed (`@byClock`), or be left out
  (`@skip`). Totals are settled after the load, so sample fees, payments and balances agree.
  
  A sample row that would repeat a unique value one of the operator's own records already holds (a
  weekday's opening hours, say) now stops the add with `SAMPLE_ROW_CLASH`, naming the table, the
  column and the value, instead of the database's own error. Nothing of the add is kept.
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
- @adminium/add-on-contracts@0.3.0-rc.4

## 0.3.0-rc.3

### Patch Changes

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
- @adminium/add-on-contracts@0.3.0-rc.3

## 0.3.0-rc.2

### Patch Changes

- @adminium/add-on-contracts@0.3.0-rc.2

## 0.3.0-rc.1

### Patch Changes

- @adminium/add-on-contracts@0.3.0-rc.1

## 0.3.0-rc.0

### Patch Changes

- @adminium/add-on-contracts@0.3.0-rc.0

## 0.2.9

### Patch Changes

- @adminium/add-on-contracts@0.2.9

## 0.2.8

### Patch Changes

- @adminium/add-on-contracts@0.2.8

## 0.2.7

### Patch Changes

- @adminium/add-on-contracts@0.2.7

## 0.2.6

### Patch Changes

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
- Updated dependencies [ab6314e]
- Updated dependencies [8fb86bf]
- Updated dependencies [ce438a0]
  - @adminium/add-on-contracts@0.2.6

## 0.2.5

### Patch Changes

- @adminium/add-on-contracts@0.2.5

## 0.2.4

### Patch Changes

- @adminium/add-on-contracts@0.2.4

## 0.2.3

### Patch Changes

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
- Updated dependencies [78cf75f]
  - @adminium/add-on-contracts@0.2.3

## 0.2.2

### Patch Changes

- @adminium/add-on-contracts@0.2.2

## 0.2.2-rc.0

### Patch Changes

- @adminium/add-on-contracts@0.2.2-rc.0

## 0.2.1

### Patch Changes

- @adminium/add-on-contracts@0.2.1

## 0.2.0

### Minor Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

### Patch Changes

- Updated dependencies [1d7c7b4]
  - @adminium/add-on-contracts@0.2.0

## 0.1.0

### Minor Changes

- First public release: the Adminium CLI/server and its library packages.

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
