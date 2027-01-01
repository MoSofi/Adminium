# @adminium/meta

## 0.4.34

### Patch Changes

- cd730cf: A payment for a membership is written down after the business has changed its currency. A period is asked for, and its payment compared, in the currency the membership was agreed in; any other payment in the currency it was asked in. Members who pay by a link are asked in the membership's own currency. Payments that were refused for this reason before are listed under Payments with a "Record it" button for the staff who handle payments. Where an app's total would add two currencies up, the payment is recorded and marked for a person to look at. A member agreed in the earlier currency can't be moved to another plan or price, since those are sums in the new one: the page says so, and a change that was booked before is dropped and marked for a person. The member goes on paying their own price. The regional settings now warn that open orders without a currency of their own are asked for in the new one.
- 80c4c0e: Moves an app makes by the clock no longer wait behind a long queue of mail and other work.

## 0.4.33

### Patch Changes

- 3ddd53a: Fixed: an add-on's update left the columns it newly works out empty on the rows that were there already, until each row was next saved. In Inventory that was "To order" and "Not covered" on stock nobody had moved, and in Offers when a member last swapped points. Adminium now works them out right after an update, and when an add-on you had removed is installed again over the data it kept. What earlier updates left empty is put right once, by itself, when Adminium starts. No other value changes, no date of change moves, and nobody gets a message because of it. In a large shop it goes on in the background for a while, and you can work meanwhile.
- 81cf7c2: A credit note on a part of an invoice can have one original, as the invoice has: made once, with its own number, for whom the invoice was issued to, and kept as long. It waits for the invoice's original. The credit note can list the invoice's lines (`of` in a document's `collection`), and say which tax rate it takes back (`rate` in a shape's `books.credits`), so the books take it from the sales of that rate. Where the credit note's own mapping names nobody, it names the customer of its invoice; if it can't, it is not drawn, and says which detail to map. Add-ons that make no such original draw credit notes as before.
- 28e7316: An e-invoice's XML is a file of its own. An add-on that draws invoices can hand it over beside the PDF of an original: it is kept as long, can be downloaded on the record and by the customer it was issued to, and goes with the email, alone or beside the PDF, as the add-on says for each customer. Originals made before this version have no XML and get none later. A drawn file far larger than any document (25 MB for a PDF or a page, 10 MB for an XML) is refused with its size, and nothing of it is kept.
- 3ed086f: Add-ons that keep stock: a ledger's read can ask for only the columns its code needs, and one save can read more rows. A column can be kept for the ledger's own code, so nobody changes it by hand (`ledgerOnly`). Three new reasons for a refused save: a number that is in stock already, one that is not in stock, and goods that belong to somebody else.
- 939b221: An invoice or a credit note is not issued before its document can be made. If the invoice add-on asks for it (`askFirst` in `originals()`), issuing is refused with the list of what is missing, and an invoice stays a draft that can be put right. A number without gaps that this save would have given is not used. For one that was issued before and is held back, the empty fields it waits for can be filled in on the locked record (`fill`), and then it is made. Two originals can never get the same number, not even on two servers at the same moment. A copy of a credit note names whom the credit note was issued to, also when its invoice went to another customer since. The check before issuing also answers `hints`: what holds nothing back and is worth a look, such as a customer's name that the PDF would print as question marks.
- 28e7316: A total can add a tax up by its rates: `rollup.percentBy` puts an invoice's lines together by rate and rounds each rate once, so three lines of 33.33 at 19 % come to 19.00 and not 18.99.

## 0.4.32

No changes in this release.

## 0.4.31

No changes in this release.

## 0.4.30

### Patch Changes

- d59c409: Automations: a rule on a schedule asks its conditions of each row once more as the row's run begins. Until now a run that began late acted on what the schedule had seen: it could undo a choice somebody made in between. A row that no longer matches is skipped, the workflow log says so, and a rule that runs once per record still runs for it when it matches again. A rule meant to act on every row as it was at the scheduled moment now skips those changed before their run began.
- While two or more amounts stood on card readers at the same time, sending to the books, calendars and reading incoming mail waited until one of them was paid or cancelled. The look at a card reader now has places of its own, so nothing else waits for it.

## 0.4.29

### Patch Changes

- 508db9a: Retention: when the keeping time you set for documents (`retention.documentsDays`) ends, what a document printed (name, address, e-mail and every other text) is deleted from the register with its file. The register keeps its number, kind, day, currency and amounts, the record it was made of, and says when it was deleted. Documents whose file went earlier are cleared at the next nightly sweep.
- e1a7e12: Refunds: a record cancelled in the moment its online payment was still being written down now gives the money back by itself, as any other cancellation does. Before, it waited and was marked "Refund owed" minutes later. If the payment is written down more than a minute after the cancellation, a person still decides. Two sums a person is told are right now: the second of two payments of the same amount, and the part that was paid by hand.
- 400f347: Accounting: a day that is left out is written down with its figures of that moment. A day that had changed before you left it out no longer asks the same night whether to send that change.
- 63d9144: Apps: a row made from a template can be given up to four lists at once (`fromTemplate` as a list), such as the days, the parts and the rooms of a trip. They are written with the row in one save, all of them or none: up to 100 rows a list and 200 together. The manifest then asks for Adminium 0.4.29; an app with one list keeps its manifest as it is. A date copied from a template no longer becomes the day before on a PostgreSQL or MySQL database when the server's time zone is ahead of UTC.
- 508db9a: Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.
- 01f787a: While many e-mails wait to go out, a refund, a payment being recorded, an import, an export or a paper no longer waits behind them: money goes first, then what somebody is waiting for on the screen, then the rest. The e-mails still go out steadily in between.
- 738c1cb: An amount sent to a card reader whose answer was lost is no longer sent again after more than 20 hours, for example when the server was off for days: the payment service remembers a request for about a day only, so the amount could have appeared on the reader a second time. The charge is then closed as "No answer", never as if nothing had been taken. The reader is free again, and the people who manage payments are asked to look at the payment service first, because the card may have been charged. Until one of them has marked it as checked, no other charge for that record goes to a card reader. If the answer still comes later, a card that was charged is recorded once, and the mark goes; otherwise the amount is taken off the reader. If somebody had marked it as checked by then, a late payment is not recorded by itself, because it may be written down by hand already: it is shown as "not recorded" for a person to look at.
  
  Within the 20 hours the same request is repeated less and less often, up to once a minute, and it keeps its tip setting, also when the server stopped in the middle of the first one. An amount that was cancelled at the till, or that the record no longer asks for because it was paid another way, no longer waits on the reader for the next customer: it is taken off as soon as the payment service answers, and a card charged before that is recorded.
  
  A charge that the payment service refuses for good, for example because of its currency, ends at once and frees the reader. A charge on a reader that never comes back is asked about less and less often, and after a day it is handed to a person in the same way, so it no longer blocks its reader for good. Only the hours the server ran count for that day, so this also works where the server is switched off every night.
  
  A till reads two more things from a charge without an answer (`GET /payments/terminal/charges/:id`): `checked: true` stands beside `unanswered` once somebody has marked it as checked, and a late answer that the amount was taken off the reader comes back as `cancelled`, no longer as `failed`.
- 600547c: A refund whose answer from the payment service was lost is no longer simply sent again when the server comes back after more than 20 hours: payment services remember a request for about a day only, so the money could have gone back twice. Adminium asks the service first what it gave back of the payment. If that says the refund was made, it is recorded; if it clearly was not, it is sent once. In every other case the payment is marked "Refund owed", with the advice to look at the payment service first. The payment's page says "No answer" on such a refund, in the reader's language.
  
  The same limit holds for a refund that could not be sent at all, because the payment add-on was switched off or not loaded yet: nothing goes out by itself more than 20 hours after it was asked for, unless the payment service says that nothing was given back. The payment is then marked too, also while the add-on is still away, and says that nothing was sent yet. Whoever presses Refund while the add-on is away is told so, and nothing is kept to go out later.
  
  Before a refund Adminium sends by itself, it also asks the payment service what was given back already, and waits at most ten seconds for the answer. A service that can say and does not answer now is asked again a little later, and nothing is sent on a guess.
- 3f9821c: Refunds: in an app that keeps its own list of refunds, a refund that went on saying "pending" or "asked" although it was done or had failed is put right by itself after the update. No money is sent for it, and a refund that somebody has changed since stays as they left it. If the refund ended more than 24 hours ago, no email goes out for it and no rule starts.
- 1272037: When a member ends up with a second subscription for one membership, Adminium cancels it and refunds what it took. If the payment service refused that refund, the membership still said that the money was refunded. GoCardless, for example, makes no refund in the first days after a debit. Now the membership says that the refund is not confirmed yet, and Adminium asks for it again every day, also for a debit that is still on its way and after days on which the payment service could not be reached. A refund that was made is followed until it has arrived. What is refused for ten days, or comes back, is handed to a person, with a sentence that says so.
  
  People who manage payments can now mark such a membership as checked, under Payments, Memberships. That ends the asking for good, for example because the money was given back by bank transfer, whatever else happens to the membership afterwards. A refund that was on its way by then is still followed: if it comes back, the membership is marked again.
  
  This also works on a membership that has ended. The people who manage payments get a notification when money of such a second subscription is left for them on an ended membership, or when the membership was removed together with its database connection.

## 0.4.28

### Patch Changes

- 2ca7439: Two faults that cancelled or refunded a member's own payments by mistake are mended. Both could happen since 0.4.0. In both, Adminium took the member's own subscription for a second one made by accident.
  
  **A member who was erased.** Erasing a person empties the payment service's references on their membership once it has ended. If an event of that same subscription was read afterwards, everything the member had ever paid was refunded, without telling anybody. A membership without its references now never has a subscription cancelled or refunded for that reason, also by a job that was waiting already.
  
  If you erased members with a paid membership, look at your payment service for refunds of all payments of a former member, one or several, made within moments of each other. Stripe shows the reason "duplicate" on them; PayPal and GoCardless show none.
  
  **A member who joined from a free trial without a card.** If the payment service's news of the new subscription, or of its first payment, was handled before the sign-up itself, the subscription was cancelled at once and the first payment refunded. This could happen with Stripe and GoCardless. Adminium now asks the service about the member's own sign-up first, and waits when the answer is not certain. A real second subscription is still stopped and refunded.
  
  If you offer free trials without a card, look at your payment service for a subscription that was cancelled and refunded right after a member joined from their trial; where the first payment was still to come, it was only cancelled. In Adminium the membership was marked with the note that a second subscription was cancelled and refunded. These members did nothing wrong: tell them so, and invite them to join again.
  
  **Erasing somebody who has a payment page open** now closes that page at the payment service. PayPal cannot close one: if it is approved afterwards, the subscription is stopped and the payment refunded.

## 0.4.27

No changes in this release.

## 0.4.26

No changes in this release.

## 0.4.25

### Patch Changes

- dd26cc0: Accounting: nothing of a day that did not add up and was left out goes to the books by itself any more, whatever the switch for corrections says. If its figures change later, for example because an app comes to say several tax rates on an order, the change stands in an entry of its own that says what the day came to before and comes to now, and goes only once somebody says yes; whoever looks after the books is told of it once. A change that only moves the same sum to other tax rates is no longer corrected by itself either, for a day that was left out or an order that was entered by hand. A day left out for another reason goes on as before.
- bfca852: A customer's page, a row's own link and an app's emails hand out a document only to the person it was drawn for. A document drawn while its row was a draft, or while the row belonged to somebody else, could be opened by whoever the row belongs to now. Such a document no longer appears in the customer's list and no longer opens; asked for again, the document is drawn anew under the same number. A guest whose mistyped address the office corrected gets a fresh one the same way: they open their link and ask for the document. The office still sees every document. Documents drawn before this release open to the person the log of changes, or the document itself, shows they were for, and to no customer where neither can say. That can be an older receipt once many rows of its table were changed at once, since the log names none of them: the customer asks for it, and has it again under the same number.
- 25f9b2d: Payments: a refund that really happened is always written on the payment it belongs to. Until now an app's own rule could refuse it for good, for example a limit on how much may go back, or a till that lets nobody change a payment once its ticket is closed: the refund was then shown as "not written yet" and tried again without end. Such refunds are now written by themselves after the update. The same goes for a refund that fails after it was done: the payment counts as paid again, even if its invoice was voided meanwhile or the client paid another way. Two refunds of one payment that are done in the same moment are both counted, and a refund row of an app never goes back from "done" to "pending". Where more went back than the app allows, because money was already given back by hand, the refund is shown under Payments for a person to look at. Adminium now also asks the app's limit before it sends a refund: where nothing is left, nothing is sent, and it says how much was paid, how much went back already and how much still can. An automatic refund that is kept back this way becomes a refund owed, with the same figures. People and apps stay bound by the same rules as before. The message "That is more than the balance." is now shown in the reader's language, with what is left. The check of an app's manifest advises against mapping `refunded` for a payable whose refunds are rows of the app's own: a new app maps `refundedElsewhere`, which does not count them twice, and one already in use keeps `refunded` and never adds the rows Adminium sent to it.
  
  If a refund failed after it was done, and the invoice had been voided or the client had paid again meanwhile, the payment went on saying "refunded". Payments that already stand wrongly are put right by themselves after the update. We found this in Client Portal, Clinic Desk, Hotel Reservations, Online Shop, Online Ordering and Bookings.
  
  **Check after the update:** if you typed in a payment by hand to make up for such a wrong figure, void it, or the money counts twice. Open Payments, look for failed refunds, and check the invoice, appointment, order or stay each one belongs to.
  
  Known limit: in an app that keeps its own list of refunds, a refund may go on saying "pending" there although it is done. This could happen when two things arrived in the same moment, and no longer does; rows that already say so are not changed by this update. Payments shows how the refund really stands.
- 5c10243: An app can refuse a range of numbers in a column and say why in its own words, in every language it speaks (`validation.not`): a tax rate kept in hundredths of a percent refuses 1 to 99. A value a row already holds is not judged again, only a new or a changed one.

## 0.4.24

### Patch Changes

- 748beaa: An add-on that was handed people but didn't say which of its rows hold them, because it was switched off at an old version say, kept the name and address of people removed meanwhile. After its update Adminium looks through its rows once and empties what is certainly theirs. What isn't certain is on the list under Privacy, A person's data, for somebody to decide on. The list under Privacy also no longer ends at 500 rows: once those are decided, the next ones are looked for until none is left. Holds are kept to, and a read-only database is never written to.
- 0f5eea8: On MySQL and MariaDB many times are kept on the clock of the server Adminium runs on. When Adminium starts in another time zone than at the last start, its log now says that the times saved before show hours off, and which `TZ` puts them right. Put back to a zone it ran in before, it says nothing. The guides on installing, moving and backups say it too.

## 0.4.23

### Patch Changes

- 6e05a31: Accounting: gift cards that an add-on sells on a page of its own go to the books, as one entry a day, with what was left on the cards at the start. Each month shows whether the books owe as much on the cards as is left on them. An add-on says so with `books.cards`; `books.takings` in an add-on is refused, because nothing would come of it. While such cards are not sent, the books say how many were sold this month and the month before, and for how much.

## 0.4.22

### Patch Changes

- 91a7f25: An add-on can write a month of the books as a file for an adviser (`accounting-file`), with no sign-in and no network. A file stays as it was made; it can be made again until somebody says that the adviser has it, and what comes later goes into the next one. It is told of a customer only what its format names, field by field, and the owner agrees to that list first.
- 025bbdd: An app can say which of its rows are sales and which are money (`books` in its manifest). A till's or a shop's day then goes to the business's bookkeeping as one entry, and each invoice as an invoice, once the owner switches it on. A test payment is never booked. Whatever the rows say and the books do not hold goes with a later day, or stands in a list with its reason and what to do. A line that somebody saw to by hand is closed with who, when and a note, and can be opened again.
- cd5ea96: Disconnecting an account for the books now ends the access at the bookkeeping service too: the service is told which app is asking, as it requires. If it doesn't confirm, whoever manages the server is told to remove the app there by hand, and where. Calendars are disconnected as before.
  
  If a setting in the bookkeeping service has to be changed first, sending waits, says so once, and goes on by itself when it is right.
- ab2d04c: People who were removed before version 0.4.20: what Adminium had worked out from their details (a short name, an address joined into one line) is worked out again once after the update, wherever a removal left a sure sign on the row, and on the copies of it. The activity log and the removed rows lose the old text too. A row on hold is left as it is, and done by itself once the hold has ended. Rows that only might be a removed person's are not changed: Privacy, "A person's data", lists them, and you decide. Nothing that starts by itself writes to a read-only database any more.
- a2c5643: Removing a person with a running membership goes on by itself again when it was cut short, by a restart or a lost connection. Since version 0.4.20 it gave up after three tries. Such a removal is taken up again by itself when the server starts after the update: nobody has to ask for it again.
- 6ef548c: After connecting an account for the books, the page leads back to the add-on. If the service refuses the stored client ID or secret, it says so and leads to the guide, instead of asking the owner to ask themselves. A business without a name is no longer called "localhost" there.
  
  An entry that a bookkeeping service refused goes as a new request once somebody has put something right and sent it again, so the service does not repeat its old answer. While no answer came, the request stays the same, so nothing is made twice. If the subscription allows no more invoices for now, the entry says that, and what to do.
- da8c8ef: An entry for the books says more of itself: the app it comes from, both sides whatever state it is in, what it waits for, what happened when, each of its orders by number, its page in the bookkeeping service, and whose invoice it is, for people who may read that customer. What was open before the first day can be looked at before anything is switched on, and is not counted as left out when nothing was. A change made in the bookkeeping service can be marked as seen, and shows again only when something else is changed there. A file says how many entries it holds and what they come to.
  
  The start page can show what the last month's comparison came to without comparing again, with its time. A shop with a year of trade behind it no longer stands still for seconds while what was open before the first day is worked out.
- 771432e: What waited for an account, an answer or a setting of the add-on that writes the files goes on as soon as somebody has filled it in, and not an hour later. Nothing goes that a switch holds back. Whoever may see the books reads whether the adviser has looked at the accounts, who said so and when. An add-on that writes the files is told which line an amount belongs to, and can say something about a file as a whole.
  
  The menu no longer says that no pages are shared with a role above the pages of an add-on that it does have.

## 0.4.21

No changes in this release.

## 0.4.20

### Patch Changes

- cdd56b3: When two people save the same record at the same moment, everything that follows a save now goes by what that save really changed: the activity log, Undo, emails, automations, refunds, live screens and add-ons. Before, some of them could name an amount the other save had already changed, and Undo could bring back such an amount. A record moved twice in one save is told with its final totals, and a price typed by hand is kept when its quantity is back in the same price band.
- a5dbb66: An app can say who may record a payment by hand: `payments.payables[].recordBy` names its roles, or the right to give refunds. It is asked everywhere a payment can be written: on the Payment panel, for a membership at the desk, in the payments table, in an import and with an API key. Apps that say nothing work as before, and `app check` tells their author which roles could record a payment though they have no other right to money.

## 0.4.19

No changes in this release.

## 0.4.18

### Patch Changes

- 7c6949b: A new server is lighter and speaks one language first. The setup wizard asks for the language; the dashboard and the email templates start in it, and **Languages** on the Email templates page adds any of the others. The Docker image carries a ready-made database, so a first start no longer runs every migration. Servers already set up keep every template they have.
  
  After too many tries, setup says to wait a minute instead of asking to check the connection.
- fa3cc1d: A refund that starts by itself is no longer lost when the server stops right after the cancellation. It is written down with the change that starts it, and after a stop the people who manage payments are asked to look at it. In earlier versions such a refund could be missing without a word: if your server ever crashed or was stopped while people were cancelling, compare the cancelled, paid records from around that time with your payment provider.

## 0.4.17

### Patch Changes

- 59693a9: An erasure that is cut short always finishes. What is left to do is written down, sealed, before the first row is emptied, so a second try finds everything by whichever address or number it was asked for by, and Adminium goes on by itself within a quarter of an hour. The answer says it is done only when nothing is left, and the Privacy page shows an erasure that is not finished.
- f69c3df: An erasure that is taken up again works through the list it wrote down when it began, row by row. Somebody who came to the same address in the meantime is not touched, and is named in the answer. What was kept, and why, now stands in the answer, in the download and in the activity log, by kind and number and never with the data itself. An erasure that could not be finished stays on the page until it is.
  
  A number of theirs on a row that names somebody else is now left as it is and counted; until now it was blanked there. The activity log also loses the name of a former holder beside their address. A rule's run shows its values by what it read when it ran, not by what the rule reads today.
- ca4315c: Saving many rows at once is much faster, on all three databases. In our tests with a club's fee run, a save with 1,000 rows below it takes about 4 seconds on PostgreSQL where it took two minutes, a change of 1,000 bills at once about 10 seconds where it took almost three minutes, and a file of 5,000 payments about 13 seconds where it took almost one. What is saved is the same: the same totals, numbers, mails, log and refusals. Adminium now reads its own settings and the schema once per save, adds up the totals of many rows together, and keeps the schema in memory until something changes it, here or on another server that uses the same database.
  
  Each link a total goes over now has an index. Adminium makes it with the table at an install, and in the background for tables that are there already, without holding up a save. The server's log and `adminium app check` name a link that has none.
- e3afb36: Background work is queued whatever an app, its tables and its records are called. On PostgreSQL and MySQL a job whose name was longer than 120 characters was refused, so with long table names or long record keys a calendar entry, a payment page or a link between two records could miss a change without a word. On MySQL, two records whose keys differ only by capital letters or accents no longer count as one. A server on a machine with a very long name runs its jobs too.
- ad6b713: On MySQL, the sample of an app or an add-on with a large manifest can be added again. Adding it from Adminium's page answered with an error once the manifest was larger than MySQL's sort buffer, 256 KB by default. The website embeds, an app's skins and landing pages, and the lists of boards, rules, schema snapshots, automations and e-mail templates no longer fail for the same reason.
- 6235301: Erasing a person now reaches what an add-on made of their rows. An app that hands its orders to an add-on says so with one line (`{ "posting": "van" }` among the copies of its people), and the add-on says which of its columns hold the customer (`holdsPeople`): a search finds those rows, a download holds them, and an erasure empties them and deletes the photos that go with them, also while the add-on is switched off. Where the row names somebody else as well, only what is this person's goes, and a copy is found when the order behind it is gone. A record class that deletes the app's rows lets go of what they left at the add-on by the same period; a row two orders are on goes with the last of them, and an erasure takes only the person's own name, address and number off it while the other order is there. While somebody is on hold, such a row goes only when it is certainly somebody else's, and Record keeping says how many stay in doubt. An add-on's action may also be handed a date with its time (`timestamp?`), and rows can be kept because working-time law needs them. "Delete my details" on the app's own pages reaches them too, where the app lets it empty the person's copies.
- 3ca9eca: An add-on can put a shared tablet at the door (`pinDoors`): people without an account touch their name, type a PIN they chose themselves and clock in. A lead connects the tablet with six digits and gives out start codes. A wrong PIN is noted for the lead instead of being lost, a tablet somebody guesses on tells nobody whether a PIN was right, and taps made without a signal, or while the add-on is being updated or doesn't answer in time, arrive later with their own time. When a tablet is ended, what it still held waits for the lead, who can close all of it at once; taps that fit somebody's planned time are marked and stay to be looked at. The tablet's page opens again without a signal, with the names it read last. The table the taps go into may be one that only a role naming it reads (`access: 'named'`).
- c06b645: An app can now swap what two rows hold in the moment somebody approves it: two people exchange their shifts, somebody takes a free one, or somebody lets one go, all in one save. If a shift went to somebody else in the meantime, nothing is changed and the approver is told to look again. Nobody can use an approval to change rows their role does not let them change.
- 0185d22: On SQLite, a text with an underscore, a percent sign or a backslash is found again. A scheduled automation that looks for such a text ("status is awaiting_transfer") started nothing, a count of related records with such a condition was always 0, a section of a summary mail stayed empty, and a search on an add-on's page, among people or among e-mail templates found nothing. PostgreSQL and MySQL were right. On MySQL, searching the files by name no longer answers with an error. The activity log's filter reads such a text as it is written, too.
  
  If you use SQLite, no automation starts for all your old records at once because of this:
  
  - **One you made yourself that never started for this reason, and that matches records now, is switched off once at the update.** Everybody who may manage automations gets a notice with their names and how many records each matches; the automation's own page says it too. Switch on what you still want: it then starts for every record that matches.
  - One that came with an app or an add-on stays on. The records that match on the day of the update are taken as seen; it starts for what matches from then on.
  - One that counts related records ("each day, for each customer with a bill that is past_due") stays on and is named in the notice, because it counted wrongly until now. Where it would now do something for a customer that it never did, it waits until the records it counts have changed. Where it did something only because the count was always 0, it stops.
- 1b4ce13: A table can say who reads its rows' history. With `history: "named"` on a table, when, how and by whom a row was changed is told only to a role that holds `table:@<ref>:history`, for the rows that role reads, and to the Super Admin. It holds a record's history, its removed rows, the audit log and the name of who changed a field. A rule that a change of such a table sets off (a mail, a notice, a web request) stands on the right of whoever wrote it: they hold `history` on every row when they save it, switch it on, copy it or try it, and at each run. A run whose writer has lost it is cancelled and says so. The audit log leaves out every entry about such a table, however the entry names it, and an entry about a payment, a pay link, a text or a connected account now says which database it is of. A colleague sees a shift on the rota, and not that it was moved. An add-on's table takes the word too, and `appGrants` says whether an app may be given it. Tables without the word stay as they were. Needs Adminium 0.4.17.

## 0.4.16

### Patch Changes

- 7908ebf: A cancelled record can give back a part of its money. An app names the sum with `refundOn.amount`, a column that Adminium works out by a formula; without it, everything goes back as before. The newest online payment gives first, never more than it still holds, and nothing in the column gives nothing back. What was not paid online is marked "Refund owed" with its sum, for a person to give back by hand. Activity and the notice name what is still left to give. A table names a sum or a buyer's withdrawal (`withdraw`), not both.
- ee53f2b: "End every membership" loses nobody. When it was stopped halfway, or one member's rows could not be saved, the memberships it had cancelled were not on its list, so an undo missed them, and a renewal written ahead could stay due. The list is now kept as it goes, one member keeps no other waiting, and the next run finishes what was left. Only one run is at work at a time, and an undo stops it and takes back the whole list. A member who cancels by themselves meanwhile stays cancelled, and the card and a notice say how many still end, and why. A member whose own cancel meets somebody else's save too often now reads "try again". When its tries are used up, the payment managers are told how many memberships are left, and the card offers "Try again", which goes on with the same list; an undo does the same.
- a3a0f62: Record keeping lists the files nothing uses any more, and a Super Admin can delete them. The new tab "Files left behind" says how many there are, how large and how old, with their names, their pictures and the record they belonged to. A file is listed once it is 30 days old, no row, setting, page, waiting message, hold or kept copy names it, and the record it was attached to is gone. Adminium looks once a week, or when asked, and never deletes one by itself; before a deletion each file is checked again. While a database or a table can't be read, nothing is listed, and the page names what is in the way. A listed file that belonged to a record of a read-logged table is written to the read log before it is shown. Erasing a person also leaves a file that somebody else's row names.

## 0.4.15

### Patch Changes

- 3094b5d: An add-on answers the row that posted into it. A ledger's action says what may be told of its row (`tells`), and an app's posting says which of its own columns hear it (`hears`), with one more that keeps the posting's receipt (`receipt`), so an answer reaches the row that asked and never another under the same key: a part set aside is "on order until Friday" on the repair that asked for it, whoever changed it in the add-on. Written by Adminium alone, a moment after the add-on's save, through a queue that outlives a restart; rows are brought up to date when an add-on comes back or an update tells more. A row that refuses the answer is reported to the owner. A secret or personal data of the add-on is never told, and what a deletion of a person's details emptied is not filled again. The receipt a ledger's row was made under is now shown and written by Adminium alone, in every add-on with a ledger.
- 584a225: "Delete my details" now waits while you keep a person's records on hold, as erasing them from Studio already did. Nothing is changed, and the person reads that it can't be done right now and that their request has reached the team (`409` `PUBLIC_FORGET_LATER`), never why. The request stands under **Record keeping → Holds**, with the day they asked. Whoever may open that page gets a notification, and another once the hold is lifted and the deletion is due.
- 5dc8b54: An app that was removed with its tables and installed again now hands over its first new records to an add-on. The new records get the old ones' numbers, and the add-on's old receipts said they were done already, so the first sales took no stock and nothing was said. The old receipts are now set aside when the tables are dropped, never deleted, and also when a new record is made under the number of one that is gone (SQLite gives such numbers out again). Where this happened before, the old receipts are set aside at the next start: the audit log says which tables were dropped and when, and the present rows say when they were made. That is done once for each uninstall. If a table holds rows from before the uninstall, the data was put back from a copy, and nothing is changed. Where neither the log nor the rows can tell, the receipts are left and the server's log names the tables, once. An uninstall that drops the tables now also gives back what their records only held, such as stock set aside for an open order, before the records go: it stayed held for good. What was sold or used stays so. Records that were left out before are not handed over afterwards: count the stock once in a shop that was installed again.
- f896129: Right after somebody answers on a status page, the page shows where the row stands now. It said "Thank you" while the step below still waited for the answer, because the app's rules that move the row on had not run yet. The page now waits a moment for them, and for the rows an answer issues that its sums are added up from, and reads again by itself where they take longer. It waits for what this answer set off alone, never for another customer's. Whoever answers late, from a page that was open since before, is told what was answered already and sees the same page.

## 0.4.14

### Patch Changes

- 2a15d60: Payments: when a booking or an order is cancelled and its automatic refund is refused by the payment service, staff no longer read "Refunded automatically". That is said once the service has taken the refund. A refund it refuses, at once or days later, or that cannot be asked for, is listed as "Refund owed" with the service's reason, and the payment managers are told once. For a test payment, also one of a membership, they read that it was a test and that no money is owed. For an app that keeps its refunds as rows, a refund asked for a member's or a buyer's withdrawal is no longer asked a second time when its row is brought up to date.
- 5995d84: The books' desk, for add-ons that reach a bookkeeping service: one company, confirmed by its name; accounts and tax codes for each line; switches that stay off until the owner turns them on; and what waits, was sent or needs a person. Two new permissions, "See what goes to the books" and "Match, send and leave out what goes to the books", and a built-in Bookkeeper role that holds both. The account that reaches the books may pass to another person: the managers are told. An entry that holds a row of the sample data, or one a rehearsal made, is stopped and names the row.
- 2d9b6ee: The files of a row go with it when its time is over: a document or a recording an app keeps for a time was removed from the list, but its file stayed in the file store. It now goes to the bin, as the files of any deleted row do, and is gone for good when the bin is emptied. That holds when the server stops in the middle too: the next night finishes it. Files that earlier versions left behind are counted on Record keeping, and nothing deletes them by itself.
- 6886ef4: A membership can be left with a month's notice once its first term is over. An app maps `"noticeMonths"` on its plans: a cancel then ends the membership that many months after it arrived, or with what is paid when that is sooner. Nothing more is charged, access ends on that day, and what was paid for the days after it goes back by itself; where the payment service refuses, the payment is marked "Refund owed" and the payment managers are told. The member's page, the cancel page's receipt and a recorded letter name the day and the sum. `"endsAt"` on the member row holds the day a cancelled membership ends. A plan without the column ends as before. What staff refunded earlier for another reason does not count against that sum, up to what the payment still holds; if they refund between the cancel and the day, the member and the payment managers are told the new sum. A charge in dispute waits until the bank has decided.
- ba2ca2e: What is still owed back of a payment is worked out in one place: what is due, less every refund made or on its way since then, less what was marked as paid another way, less what the bank took with a dispute. It is asked for again right before money is sent and before anybody is told.
  
  - What a person marks as paid another way stays counted. Should more become owed later, only the rest is asked of the payment service.
  - Before Adminium sends money back by itself, it asks the payment service what it gave back of that payment. Where the service cannot say and the money became owed a while ago, nothing is sent: the payment managers are told the sum, and to look at the payment service first.
  - Every refund since the money became owed counts, whoever made it: also one made by hand while Adminium's own is still on its way, and one made by hand after staff ended a membership with a refund and before that end was on record.
  - Where the payment service names money it gave back that Adminium has not heard of, nothing says what it was for. Nothing is sent by itself then: a person is told what is owed. Once that refund is heard of, or fails, the sum is worked out again.
  - A purchase paid with more than one online payment is never marked "Refund owed" for more than is owed in all.
  - A cancelled order's refund and a pause fee are owed again, and told again, where a lost dispute is won after all or a refund of them fails later.
  - The hourly run also finds what goes back by hand after a withdrawal, the fee of a pause that was dropped, and what is missing of a refund promised for a later day, and tells the payment managers once.
  - A payment service may answer `refundedOf`, what it gave back of a payment so far (`payment-provider@1`, `subscription-provider@1`). It is optional.
- 43b869f: New store for documents sent to an outside service exactly once: a line to one company, the documents with their state, and the app's rows inside each. A row can never be in two documents.
- 3261d01: A refund that is owed while the bank holds a dispute on its payment waits for the bank, and nobody is asked to pay it another way meanwhile. That holds for a withdrawal, a notice, a membership staff end, a cancelled order or booking and a pause fee.
  
  - The payment managers are told once, as it becomes owed: the sum, the day it is due by law where there is one, that the payment is disputed, and the two ways out. They are told again shortly before that day while the dispute is open. The member's mail says that the refund waits for the bank's decision.
  - A dispute that is won sends the refund by itself. One that is lost settles it with what the bank gave back.
  - Payments › Activity shows "Refund owed" beside "Disputed". The two are checked apart: a check on the dispute leaves the refund owed.
  - Where a refund was marked as paid another way and the bank gives the money back as well, the payment managers are told that both were paid.
  
  What staff give back as they end a membership is written down before it ends, and the hourly run finishes an end or a refund that was cut short. The answers and the mails name the sum that was sent or is on its way.
- 4f3118f: **Points to check.** An app or an add-on can name what it decided for everybody and a lawyer or a tax adviser should look at in your country: how a sentence is worded, how long a period is, which tax it leaves out. Admin lists these points per app, those of your own country first, says whom to ask and links the text or the setting. Mark a point as checked with a name and a day; when an update changes it, it is open again and says who checked it before. A better wording can be suggested to the app’s publisher from your own browser; your server sends nothing. An app writes them as `points` in its manifest and needs Adminium 0.4.14.
- 2f65237: A refund the payment service refuses when a membership is ended is owed, and is said to be. "Cancel now", a serious reason accepted and a letter that arrived late used to answer that the money was on its way, and the member's mail said the same. The answer, the mail and Payments › Activity now say that it is owed, and the people who manage payments are told, also when the service refuses it days later. A member who withdrew is told so in their mail too.
  
  "Refund owed" carries the sum and the payment service's own reason, such as the day to try again from. When a service refuses another action on a member, payment managers read its reason in the panel, and the server's log has it without names, addresses, account numbers or keys. The front desk and members are told only that it could not be done.
- 3d6e094: What an app says it keeps for a time is deleted when the time is over, also when something still points at it. Until now the nightly deletion stopped at the first row that an e-mail or another record named, and that row and everything after it in the same record class stayed, every night. Now an e-mail or a record that only names the row lets go of it, in a table you made yourself too, rows that belong together go in the right order, and one row that has to stay no longer keeps the others. A kept record is kept whole: a payment the law keeps, a record that is kept longer, an answer that is not due yet, and whatever belongs to somebody on hold never lose their link. The row they point at stays, and Record keeping shows how many and because of which records. When the other record has a time of its own, the row goes after it; when it has none, the row would stay for ever, and whoever may change the period is told once.
  
  Nothing goes by surprise. What falls due day by day goes the same night. Rows that should have gone before are said a week ahead: the first night after this update, after a period is made shorter, or when old rows are read in. Whoever may change the period reads how many rows of what go on which day, and can keep them longer or place a hold until then. Only the rows that were said go on that day, it never moves, and there is at most one notice a week for each record class. What staff wrote about members who left is said first as well when more than a tenth of it, and more than five rows, would go in one night: a script that ended everybody's membership by mistake looks like that a month later. A record class one night is too short for is gone over in parts, and each night goes on where the last one stopped. A period the law asks for can't be made shorter. A hold counts from the moment it is placed, also during the night. The audit log says how many rows went and how many links were emptied, by table. A total that counted such rows is added up again, except in a record that is kept longer than they are.
  
  An e-mail in an app's own outbox never keeps a row, however long the outbox is kept: it keeps its words and lets go of the link.
  
  The server goes on answering while many rows go: they go a few at a time, for an hour a night at most. The first night makes a missing index on each link to such rows, on the tables Adminium made for an app. On SQLite that takes about a tenth of a second for each hundred thousand rows.
- 6ab16f0: An app or an add-on can give each repair, order or delivery a status page that its customer opens with a private link and no account. The page shows how far it is, the few values the package lists and the lines under it, in the reader's language and in the words the owner changed. One link can cover several things, such as the bikes of one visit, each with its own steps and price. Mails and texts carry the link, and staff can copy it, renew it or end it on the record. The link is handed out, by mail, text or copy, only while strangers can reach the server, and it goes only to the person the page names. A link ends by itself some days after the row is done, and with the person when they are erased or delete their own details, and personal data is shown only where the package says so and the owner is told at install.
- 59c8013: A member may withdraw until the 14 days are over, also when the membership has ended meanwhile, by staff or by the member's own cancel. The member's page offers it on the ended membership, where something was paid for it.
  
  - The withdrawal gives what it gives by the day the membership ended, less every refund made since that day, and never more than was paid. A refund staff gave with the end and still owe becomes a part of it.
  - `memberships.withdraw` answers `refund`, what still comes back (null: nothing more does), and `pending`, a payment still on its way at the bank. The notice under the UK rules says the same.
  - What was paid at the desk goes back by hand: the payment managers are told the sum, and by when.

## 0.4.13

No changes in this release.

## 0.4.12

### Patch Changes

- a2da0a5: A server can be run as a public demo (`ADMINIUM_DEMO_MODE=on`): whoever signs in gets a copy of the prepared database of their own, which is deleted within a day. The setup is locked and records can be changed; no email, text or webhook leaves the server, and what it would have sent is shown in an Outbox. Needs PostgreSQL.

## 0.4.11

### Patch Changes

- ef2aa00: What a withdrawal owes of a charge under dispute is looked at every hour once the bank has decided, for 60 days, beside the look the decision itself starts. So the member gets their money, or the payment is marked "Refund owed", also when the server was stopped or busy at that moment. Each charge is asked for once; one that was refunded or marked stays as it is, and nobody is told again.
- 5261b55: A column that holds a member of staff is filled by picking the person by name, and lists show the name instead of an id. When somebody cannot be listed on records because they have not set up the second factor their role asks for, a person who manages people is told so; anybody else is told what is needed in general.
- 1e64272: A withdrawal from a membership gives back the right sum when a part of the same charge was refunded before for another reason. Until now a refund staff had made as a goodwill counted as the withdrawal's own: the member got less than the law gives them, or nothing, and nobody was told. The withdrawal's money is now asked beside it, up to what the charge still holds, and the ending mail names that sum.
  
  **Please look at your withdrawals from before this version.** Where a member withdrew and a part of the same charge had been refunded earlier, they may have got too little, and Adminium does not find these by itself. Open the member's payment, compare what was given back with the days they did not use, and refund the rest.
  
  - A payment marked "Refund owed" is never refunded by Adminium itself any more, checked or not: you may have paid it another way already. The mark stays with the right sum, and goes once you refund it or the charge holds nothing more. If you see such a mark from before, its sum may become smaller, because the earlier refund is taken into account now.
  - What you refund by hand after a withdrawal counts as its money where the charge could not be refunded at that time (a bank debit still on its way, an open dispute).
  - While a dispute on a subscription's charge is open, nothing is asked or marked. Won, the refund is asked of the payment service; lost, what the bank gave back counts. A dispute nobody tells the end of is marked "Refund owed" after 120 days. A disputed payment by pay link is marked at the withdrawal, as before: wait for the bank's decision, then refund what is still missing.
  - When an earlier refund that was still on its way fails later, what the member is missing is marked "Refund owed".
  - Two looks at one withdrawal at the same moment no longer leave a false "Refund owed" on a payment that was refunded.

## 0.4.10

### Patch Changes

- d74188f: The first shipping labels of a day, bought at the same moment, no longer hit the daily limit early.

## 0.4.9

### Patch Changes

- 2d1736f: Two short answers for the staff of a membership app. A manager or the front desk can be told how many cancellations for a serious reason wait for the owner: the number only, among the members they look after, for the roles the app names. And whoever manages payments can read all answers to a new price in one list, by plan, instead of opening one membership after another.
- 2755ba7: Apps can tell a minor by their date of birth, and a minor then buys nothing: no order, no payment, no membership. A person whose age is not known is asked for their date of birth first, once; staff change it afterwards. A guardian can add their own child, give them a sign-in of their own from the age the app sets, and invite a second guardian, whom the office still checks. When a child comes of age, they are asked whether their guardian may go on, and the link ends without their yes. Children's classes can be shown to families alone. Adding a child, inviting somebody and giving a child a sign-in each ask for a fresh code, every guardian is mailed when a sign-in is asked for and can take it back until it is used. A child who types the address on the sign-in page instead of opening the invitation is sent it again rather than given an empty account, every one that waits in one mail with who asks and for which child, and whoever reads that mailbox can make an account of their own instead. Nobody else ends an invitation by inviting its address. One person can have at most five such mails sent to others a day.
- 9da922b: A move may wait for the latest of several moments: `requires.time` takes `"latest": true` beside `or`. Somebody moved up from a waiting list keeps the later free cancel when the class itself is moved to another day.
- eb1cb89: A bank debit confirmed after its member withdrew is given back. Before, the withdrawal refunded only what was paid by then, and a debit still at the bank was kept when it came in. It is now refunded by the same rule once it is on record. When the payment service gives nothing back, the payment is marked "Refund owed" with its sum and the payment managers are told how much, by when. A withdrawal from a pay-link membership also closes the pay page of what was still due.
- ec72d86: A member can pause their own membership, by the rules of their plan. An app that maps `memberships.plans.memberPause` and `memberships.pauses` gets it: how long, how many in twelve months, the notice, a fee paid before the pause is booked, and whether the pause moves the end of the minimum term. The member reads the dates, the fee and the term before and after (`memberships.previewPause`), and only that is booked (`memberships.pause`). The pause ends by itself: a declined card then makes the membership past due and is tried again on days 1, 3, 7 and 14. Members paid through a service pause only where its add-on says it can bring a pause back (`resumesAtOnce`). A payment add-on that changes prices from the next period only is no longer offered for an upgrade at once: what it said of itself did not reach the server. If the payment service does not give a pause's fee back, the payment is marked as a refund owed and whoever manages payments is told.
- eb1cb89: An app is told that a cancellation for a serious reason opened, and that it was decided. An app that maps `memberships.requests` gets one row per request: its ref, its membership, and `open` or `decided`. The row never says the reason or the decision, and a cancellation that matched no membership has none. The app can then mail the member a way to send a proof, and delete it once the owner decided.
- 31bf439: A membership can start after the withdrawal period. An app that maps `memberships.member.startsAt` (and a `scheduled` status) gets it: a member who does not ask to start at once is `scheduled` until the fifteenth day. Until then it gives nothing and nothing is charged; the first charge, or the first pay link, falls on that day, the minimum term counts from it, and it can be cancelled or withdrawn from before it begins. A payment add-on is told apart a later start from a free trial (`firstChargeFor`). A joining fee charged with a card's first period no longer marks the membership as needing a look.
- d544a98: An app can have rows about people go by themselves once those people have nothing left: a record class says what holds a person (`keep.while`: a running membership, a pack, a booking), and its rows are deleted so many days after the last of it ended. Nothing goes on a guess: rows about somebody nothing ever held, or whose membership ended on no day it says, stay. A first night, a night after an import and a night that would take an unusual share only count: Record keeping, the audit log and a notice say how many rows would go and from which day, a week on. No copy is left behind, and nothing goes on a night when what holds somebody cannot be read. A manifest whose list would leave a running membership out, or whose table counts for money, the law or another table, is refused.
  
  Each record class that deleted or emptied rows in the night leaves one line in the audit log, with how many.
- 87aded5: A row can take two resources for the same time (`occupies.resource` with two columns): a class takes its teacher and its room. Each is judged under its own lock, and a refusal says which one is taken. A rule with one resource works as before.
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
- a4d29ce: An invitation to a customer page now works for the whole week it says. The nightly clean-up removed it after two days.
- 6cd77fa: An app can have its dated rows made from a weekly timetable (`timetable` on a table): one class a slot a week, so many weeks ahead, on the venue's clock. Classes to come move with their slot, one changed by hand is left alone column by column, one somebody is in is never deleted, and a cancelled one never comes back. A class that cannot be made is written down and tried again. When booking opens and until when a cancel is free is worked out on every class from the nearest rule. A dry run of a slot's or a closure's save says what would happen to each class.
  
  A change that moved a row's time and the places others book in it, in one save, no longer fails on a table whose rows take a teacher or a room.

## 0.4.8

### Patch Changes

- a17a1b6: A media column can hold a film kept by a streaming video service (`video-provider@1`). With `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and `ADMINIUM_VIDEO_WEBHOOK_SECRET` set (adminium.app sets them on a deployment whose video is on), a lesson editor asks `POST /api/v1/video/uploads` for an upload address for one record's column, the browser sends the file straight to the service, and the service's signed webhook (`POST /api/v1/integrations/video/webhook`) says when the film is ready. The film's `vid_` id is written into the column, and the column takes only a film uploaded for that record. `POST /public/media/...` then hands out the service's HLS address with a token this server signs itself, for the film's length and half an hour and never past the session; it says `processing` until the film is ready. The server makes its signing key at the service once and keeps the private half sealed. "Sign out everywhere" tells the service to refuse that person's tokens. The service's origin is added to `media-src`, `connect-src` and `img-src` on an app's customer pages only. A film no record holds any more is taken off the service by the daily files sweep, `files.unattachedHours` after the sweep first found it so. `mediaLink()` in the public client now answers `kind: 'file'` or `kind: 'provider'`.

## 0.4.7

### Patch Changes

- 0a81909: Members who cancelled a PayPal membership and went on being charged are cancelled for good after the update. Within the hour Adminium finds each membership that was cancelled (on the cancel page, by a letter you recorded, signed in, by your staff, with "End every membership", or by erasing the member) and that PayPal was never told of. It ends it at PayPal and keeps the days already paid for. A membership somebody did something to after the cancellation is left as it is, because the member may have stayed. Nothing is refunded by itself: if a member was charged after the end they had asked for, the payment managers are told how many there are, and each one is marked "needs a look" in Admin › Payments › Memberships.

## 0.4.6

No changes in this release.

## 0.4.5

### Patch Changes

- c2cb773: Own-key AI for add-on pages: `POST /api/v1/ai/make/text` answers a prompt through the install's own AI connection, on the person's daily AI allowance (with a JSON schema, the reply comes back as its object, checked and asked again once), and `POST /api/v1/ai/make/pictures` makes up to four pictures with the picture service chosen for the Designer, on its daily counts, kept as the person's own unattached files marked as made with AI. Both need "Make content with AI" (`ai.make`), as a signed-in person, and are audited without the words. The data kit gains `ai` (`text()`, `pictures()`), absent on older hosts.
  
  Adminium Studio: a print PDF or a video a run makes is kept as the person's own file, as its pictures are (where `files.allowedTypes` takes the kind; one that is not kept is said in the run's `notes`, beside Studio's own), and a new row names it by file id. A long job answers 202 with `poll_after` and `queued`. A preset may take up to 8 photos (its `max_pictures`), and read the one row of a settings table (an add-on's own when it names one; never a secret or personal column). The runs this server starts are kept in a new table (migration 0234) for a week, so a long job is polled by its own person after a restart too, and its results are kept once.
- f22aabe: Adminium Studio for add-on pages: with `ADMINIUM_STUDIO_URL` set (and `ADMINIUM_STUDIO_KEY`, or the AI gateway's token while the gateway has Studio's origin), `GET /api/v1/ai/studio/presets`, `GET …/credits`, `POST …/runs` and `GET …/runs/:id` forward a person's runs to Studio, behind the new right "Make content with AI" (`ai.make`, Admin and Super Admin; backfilled on existing installs). Only the record columns a preset reads leave the server, as the person reads them, and pictures only cleaned; the pictures Studio makes are kept as the person's own unattached files, marked as made with AI. The data kit gains `studio` (`available`, `presets()`, `credits()`, `run()`, `poll()`), absent on older hosts. Unset, Studio is off: the routes answer 404 `STUDIO_OFF`.
  
  Studio is told this server's apps and add-ons apart (`apps`, `addons`), as its presets read them, so presets that keep their results in an add-on (Media) are offered. A run's numbers pass through, and its new rows (`rows`) too, for the page to save as the person: each row's table as this database names it (an add-on's prefixed table, `media_media` for Media's `media`) and each picture of the run it takes by the file id the picture was kept as. The server writes none of them.
  
  `GET /api/v1/ai/studio/presets` (and the data kit's `studio.presets()`) also answers `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), for an add-on page's record picker and saves. A run's `record.table` may be the preset's short name: it is found as this database names it.
- 8c99d9b: A website chat can say whether someone is there to answer. Each person who answers chats has an "Available" switch; while it is on and a dashboard page of theirs is open (or they did something in the last ten minutes), they count as there. A chat whose settings turn on "Show as open only while someone is available" tells its window `here` in its config and polls, so a website can show a green dot only while someone is in. Its hours are unchanged: with nobody there in hours, automatic answers still reply and the chat waits for a person. Chats that never turn it on behave exactly as before.
- 5b8306a: A website chat can know a visitor who is signed in on one of your listed websites. Under Privacy and public pages, "Your websites", a website may hold one Ed25519 public key for its signed-in visitors (`POST /api/v1/privacy/websites/identity-key`, for whoever manages privacy, audited by the key's fingerprint and never the key; a website removed takes its key with it). That website's pages hand the chat window a short-lived token they sign; the chat checks the signature, its audience (`<public address>/x/chat/<add-on>`), its ten minutes and that it was never used before, and marks the conversation with the website, the account and when it was first and last checked. The address it proved becomes the conversation's e-mail, which the window can no longer change. A token that fails any check is ignored, and the chat goes on as a stranger's; the chat's status read counts the day's refusals by reason. Being signed in is checked again on every new page and every ten minutes: another person, or nobody, signed in starts the window afresh, and a signed-in chat not checked for 25 minutes is lost to the window that holds it until the same account checks in again. "Make a ticket" from a chat checked in the last fifteen minutes, and a question left outside hours by a signed-in visitor, open a confirmed ticket for that person's customer, worked at once; the question needs no typed address, and its "received" mail carries none of the visitor's words, at most three a day per address. Live chat needs its four new optional columns (`verified_site`, `verified_account`, `verified_at`, `verified_last_at`) for any of this; without them nothing changes.

## 0.4.4

### Patch Changes

- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- b072fd6: A staff table may say whether each person has a second factor: `rules.secondFactor: { user }` on a yes/no column with a default (`column.secondFactor`). Adminium keeps it when the row is written and on every row naming the person when they set one up or take it off; it is read under the normal table grant, and a write that would change it is refused (`ADMINIUM_DECIDES`). Needs Adminium 0.4.4.
- b072fd6: A buyer withdraws from their own purchase online. A payable's `withdraw` (`payments.withdraw`) names the withdrawal table and its link, the days counted from a moment of the purchase, the purchase's columns with what is given back and kept (worked out by the app), the right given up (a digital course started at once) and the move. `POST /public/records/:ref/:id/withdraw` (`payments.withdraw()` in the public client) writes the withdrawal row, moves the purchase so its gate closes, and starts a refund of that amount on its online payment; refused as `PUBLIC_WITHDRAW_REFUSED` (`window`, `no-right`, `not-paid`, `already`), somebody else's purchase is not there, and a browser that names an amount is refused. The legal kit's withdrawal builders take the table's name, so an app's own `withdrawals` table no longer clashes with them. Needs Adminium 0.4.4.

## 0.4.3

### Patch Changes

- c03ef71: Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.

## 0.4.2

No changes in this release.

## 0.4.1

### Patch Changes

- b1beece: Two words for an app's own sums (plan 92 LA56). `issues[].per`: one issued row per distinct value of some of its columns, made by the first watched row and found again by the next (a member's course in a month), kept unique by the made table so two at once make one; `link` is then optional, and a value `{ "monthOf": "<column>" }` writes the first day of the month a date or moment falls in on the business's calendar. `rollup.within: { column, from, to }`: a total of only the child rows whose date falls between two of the row's own columns, counted again when a child's date or the row's bounds move. Words `issues.per`, `issues.monthOf` and `rollup.within`, from 0.4.1.

## 0.4.0

### Patch Changes

- fa24237: A file column's guest upload may name every upload word the manifest knows: the stored rule took at most eight, so an app naming nine passed the manifest check and then stopped at install.
- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
- b790459: **The files that come with a received mail are kept safely.** Each attachment is judged by its bytes, never its name: pictures, PDFs, office files, text, archives and short clips are kept (at most 20 a mail, each at most 20 MB and never past the install's own upload limit); an SVG, a program or anything else is refused and the reason is kept. A photo is written again without its camera notes, small logos inside a mail's own design are passed over, and when a mail's text is too long to keep whole, the whole text is kept as `message.txt`. A virus scanner can be plugged in: what it finds is not kept, and a file it could not check is never shown, only downloaded. A mail's file is nobody's until an app's row takes it. From then on it goes with that row (its bin, its erasure), and staff and the customer can open it: a checked picture is shown, and every other file, a PDF included, is downloaded as bytes to save and never opened in the browser. A file no app took goes when the mail's own 35 days are up, and at once when its sender is erased.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- 917596b: A payment manager can upgrade a pay-link member at once from the member panel, after reading what it makes due now. The panel also shows why a period's charge failed, when a dispute opened, when a grace ends and until when an open sign-up lasts.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A school's class behind one address is no longer held to one visitor's limits. An owner names a browser key's classrooms (`PUT /api/v1/public-keys/{id}/classrooms`: an address and 2–200 seats, up to 20 rooms), and every count kept by that address alone is raised a seat's share each, the flood guard and the backstop included. A signed-in student, a sign-in code's tries and a claim still count on their own.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.
- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).

## 0.4.0-rc.20

### Patch Changes

- b206952: A summary's section of every row its reader reaches: `sections[].reach: "readable"` names no owner and counts the rows of the table the person's roles reach (an office's counts across tables). Never wider than a list they open; no line a person, no target. Word `digest.readable`, from 0.4.0-rc.20. The rules editor keeps such a section as it is.

## 0.4.0-rc.19

### Patch Changes

- 5627ec7: A `belongs` listing may name `via` in place of `user`: the people of the row the listing's own link points at are this row's people while the listing counts. A person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs. A listing's link takes none of the two `via` steps, once on a path. Word `belongs.throughVia`, from 0.4.0-rc.19.
- 8f0992a: `rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.

## 0.4.0-rc.18

No changes in this release.

## 0.4.0-rc.17

### Patch Changes

- acc9667: Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
- acc9667: "Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
- 0883007: A membership is withdrawn from by what its plan sells (`memberships[].plans.content: { column, recorded }`): a plan of recorded content only gives no share back, and its right of withdrawal ends at first access when the member asked to start at once. The first members-only read that returns rows through a membership (or a credit it gave) is stamped once (meta wave 0231); from then `withdraw` is not offered and is refused `right-ended`. Live and mixed plans keep the pro-rata share back. Word `memberships.content`.
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- acc9667: Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
- 54781f8: A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).

## 0.4.0-rc.16

### Patch Changes

- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.
- a479ca0: A school's class behind one address is no longer held to one visitor's limits. An owner names a browser key's classrooms (`PUT /api/v1/public-keys/{id}/classrooms`: an address and 2–200 seats, up to 20 rooms), and every count kept by that address alone is raised a seat's share each, the flood guard and the backstop included. A signed-in student, a sign-in code's tries and a claim still count on their own.
- a479ca0: A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
- a479ca0: A file column takes a phone's recording (`m4a`) and a film's captions (`vtt`), and an MP4 is known by every brand a web encoder writes. An owner's saved list of accepted types takes them where it took MP3 and text. A guest may upload a Word, Excel or PowerPoint file, a zip and a recording (`office`, `zip`, `mp3`, `m4a`, `wav`, `ogg`) where the column allows it; a guest's file other than a picture or a recording is handed back only as a download. The words need Adminium 0.4.0-rc.16.

## 0.4.0-rc.15

### Patch Changes

- 6d45aea: A posting may say `"onChange": "repost"`: while its round stands, a change of a column it reads gives the round back, planned on the row as it was, and posts again on the row as it is, in the same save. A member moved to a plan with another Offers group leaves the old group and joins the new one. Without the word such a change is still refused while a round is open.

## 0.4.0-rc.14

### Patch Changes

- 917596b: A payment manager can upgrade a pay-link member at once from the member panel, after reading what it makes due now. The panel also shows why a period's charge failed, when a dispute opened, when a grace ends and until when an open sign-up lasts.
- fdf9420: A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.

## 0.4.0-rc.13

### Patch Changes

- 1e54dc0: Memberships. An app can sell memberships that renew each period: its manifest's `memberships` entry names its plans, members and periods tables, and Adminium runs the rest. A member joins through a payment service that charges each period (the new `subscription-provider@1` add-on contract, with a demo provider and a conformance suite), or pays each period by a pay link. Adminium keeps the membership in step with the service's events and a daily sweep: periods paid, failed and refunded, pauses, price changes with the member's approval where the service asks for it, a failed renewal's rule, trials, joining fees, minimum terms and withdrawal. Members cancel, pause and change their plan themselves, or by a public cancel form with no sign-in; staff do the same from the new Memberships tab and member panel, with a test panel in a rehearsal. A second subscription for one membership is taken up or cancelled and refunded, a member is sent only to the service's declared pages, and a yearly plan's renewal is told 30 days ahead. Off until an app declares it, and installed off.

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

### Patch Changes

- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.

## 0.4.0-rc.4

### Patch Changes

- 7cac828: A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
- 29af64e: Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
- aa95bac: Files kept as "not scanned" while the malware scanner was down are scanned again once it answers. A sweep every ten minutes sends each such file once. A clean file is marked clean, and a mail's picture can then be shown. A file it finds something in is removed as it would have been on arrival, and everyone who manages storage is told which file and what was found. The Storage card draws at once with the last answer it had, and asks the scanner apart, so a host that does not answer no longer holds the page up for five seconds. A public form now says when a malware check flagged a file, instead of that it could not be sent.
- 3cce754: Files people send (a form's file, a guest's file for an app, a mail's attachment) can be handed to the owner's own ClamAV, set up and tested under Studio → Storage → File scanning: what it finds is not kept (a guest's upload is refused with `found`, 422), and while it does not answer, files are kept as not scanned, served as a download only and never shown, and the people who manage storage are told once. Service mail is no longer sent to an address whose mail bounced for good (a signed provider notice or the relay refusing the mailbox); a desk reply to one reopens its ticket and tells its assignee.
- ba389df: The rescan of files kept "not scanned" no longer stops for good on one file: a file the scanner gives no answer for three runs in a row is passed over, stays a download only, and the File scanning card says how many files could not be scanned and names them. A scanner setting is saved only where ClamAV's clamd answers `PING`; a setting not saved yet that does not answer as clamd, saved or tested, gets one answer (`unreachable`) whatever was there, and never sooner than the call's wait, so the card is no way to learn which ports are open. A file a guest sent (the desk's web form, an app's file column) opens to staff as a picture or as bytes to save, never as a PDF, audio or video drawn on the page. The rows shown with a shared link's row keep their personal data masked unless the link's code is 16 characters or more, as the row itself does. A desk's personal ticket link must name the bool it is stopped by (`stopped`), beside the date it ends on.

## 0.4.0-rc.3

### Patch Changes

- ed90062: A support desk's mail: a received mail finds its ticket by its reply token or our stored Message-IDs, or is held or dropped; a reply that bounced or failed puts its ticket back to Open and tells its assignee; a confirm link proves an address once; an address change, merge or erase makes every link again; the desk's own addresses are never a customer's. Outgoing mail keeps the Message-ID it was written with, and carries In-Reply-To, References and Auto-Submitted.
- b790459: **The files that come with a received mail are kept safely.** Each attachment is judged by its bytes, never its name: pictures, PDFs, office files, text, archives and short clips are kept (at most 20 a mail, each at most 20 MB and never past the install's own upload limit); an SVG, a program or anything else is refused and the reason is kept. A photo is written again without its camera notes, small logos inside a mail's own design are passed over, and when a mail's text is too long to keep whole, the whole text is kept as `message.txt`. A virus scanner can be plugged in: what it finds is not kept, and a file it could not check is never shown, only downloaded. A mail's file is nobody's until an app's row takes it. From then on it goes with that row (its bin, its erasure), and staff and the customer can open it: a checked picture is shown, and every other file, a PDF included, is downloaded as bytes to save and never opened in the browser. A file no app took goes when the mail's own 35 days are up, and at once when its sender is erased.
- cdfc685: Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
- 465156f: Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
- 069c2ba: **Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
- 266562a: Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
- 6c060a1: **Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.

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

### Patch Changes

- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
- 3078b20: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).

## 0.3.93-rc.1

### Patch Changes

- 7b82525: **The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.
  
  - **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
  - **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
  - **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
  - **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
  - **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
  - **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
  - **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
  - **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.

## 0.3.93-rc.0

### Patch Changes

- 8db33fc: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).

## 0.3.92

## 0.3.91

## 0.3.90

### Patch Changes

- d5d8675: **A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the server's logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.

## 0.3.89

## 0.3.88

## 0.3.87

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

### Patch Changes

- ec63c14: **One app installed for several businesses: each owner reaches their own customers alone.** The same app may be installed once per database, and a server can run one shop per database, each its own business (`shop` and `shop~b`). An app role's `privacy:@:people` reached every install of the app's key, so the owner of one shop could find, download and erase another shop's customers. It now reaches the install whose role gives it: a privacy scope is a set of installs (the role's install), the people tables, copies, outboxes and reviews read are that install's, and a role of an app whose install is gone reaches nothing. A role made on the Team page that carries `privacy.people`, and `privacy.manage`, still reach the whole workspace.
  
  Customers' texts followed the app key as well: a role with `texts:@:read` read every install's conversations. A text, its conversation, its delivery, a record's text consent and the "replies read" switch now name their app by the install's grant key, as shipping's grants do: the bare key for the install that owns the bare addresses, `<key>~<slug>` for a later one. An app role is given `texts:<grant key>:read|reply`. Meta wave `0160_texts_per_install` moves a later install's role grants, deliveries (by the database their report goes back to), conversations (by their record's database, else by the deliveries they carry) and replies switch to its own key; anything it cannot tell apart stays with the bare install. On a server with one install of each app nothing changes. The three columns that hold the key grow from 64 to 120 characters on PostgreSQL and MySQL. A role made on the Team page that was given `texts:<key>:read` by hand now reads the bare install's conversations; a later install's are `texts:<key>~<slug>:read`. Studio's "Replies by app" lists each install, a later one as "Shop · b". The texts console's deliveries list for a desk with `privacy.people` follows the same installs.
  
  The app's refund right (`payments:<key>:refund`) and connected-account rights (`accounts:<key>:…`) keep their key: every refund and every connected-account route asks first for the record's table grant on its own database, which an install's role holds on its own database alone. A test now holds that on SQLite, PostgreSQL and MySQL with two installs of one app.

## 0.3.83

### Patch Changes

- 59601f8: **Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
- fda3413: **Uploads the server's operator checks before they are served.** With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default, so an ordinary server is unchanged), a package uploaded by hand is held until the operator passes its bytes on the operator endpoint (`GET /api/v1/operator/packages`, `POST …/packages/<id>/verdict` naming the package's `sha512`). A held version cannot be installed or updated to, so the version that is live stays live; an installed package with no verdict (restored from an archive, put back after a redeploy, installed before the switch) is not drawn for visitors, and its dashboard code reaches only the installation's admins. Each held package is told to the operator in a signed `package.uploaded` event, and a held skin can be looked at through a one-use preview ticket on `ADMINIUM_PREVIEW_ORIGIN` only. Under trial mode and the hosted profile, uploads without server code are allowed while the switch is on; a package with a part that would run on the server is refused with `SERVER_CODE_NOT_ALLOWED`, and uploads are capped per day (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default, `UPLOAD_LIMIT_REACHED`). An installed add-on whose bytes are the release the catalogue publishes is never held (a catalogue add-on installed before downloads recorded their hash), and a kept copy of passed bytes is passed with them, so a redeploy that puts a package back from its copy serves it at once. Studio says on an installed add-on that it is held, and tells the admin of an upload the operator refused, with the operator's words. The public content the operator reads lists the skin packages attached to customer sides with their files. Verdicts are never archived.
- 1994601: **An own copy of an installed app.** On a self-hosted server or the desktop app, a Super Admin can make an app from the catalogue their own, in two kinds. **The whole app, detached in place**: the same install, key, tables and data, recorded with who made the copy, when and from which version (on the install, in its Activity and in the audit log). From then on no update is offered for it, from the catalogue or a file on the server, a download of it is refused (`FORKED`), the publisher's own file is refused (`PUBLISHER_CHANGED`) while the owner's own file (publisher `local`) installs over it, the app can't be installed on a second database, and an archive and its restore keep it detached. "Make it editable here" works on a detached copy whose file carries `source/`, as on any install, and the folder made from a detached copy names the publisher `local`. **The customer screens only**: the owner's own build, uploaded as an `npm pack` tarball of `customer/` and checked like a package (only files a browser loads, nothing hidden, no `node_modules`, 20 MB packed), is served for that install in place of the app's customer bundle, under the same address, domains and headers; the rest of the app keeps its updates. Both are refused under trial mode and the hosted profile (`OFF_BY_OPERATOR`, `ownBuilds`), for anyone but a Super Admin, and while the app is on more than one database; the owner types the app's name to accept. Studio warns first (a skin is offered before either), shows "Your own copy of {app} {version} · takes no updates", and lists what the publisher released since, with each release's line and its security fixes marked, read from a new optional `changes` list on the catalogue's app items. New routes: `GET`/`POST /api/v1/apps/{key}/fork` and `POST /api/v1/apps/{key}/fork/customer-build`. Meta migration `0159_app_forks` adds `adminium_manifests.fork`.
- 3a89173: **A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the business is in the EU or the EEA: by the shop country set on the pay page, else by the database's time zone, else always. A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and a person's ticks (waiting or confirmed, with the address and browser of the tick and of the click) are listed in their data download, counted in the erasure preview and deleted by the erasure. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0155).

## 0.3.82

## 0.3.81

### Patch Changes

- 012fd52: **HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.
- 012fd52: **"Add to your calendar" for leave.** Each person of an app with a leave table can take a private calendar link to their own days away, and only their own: every entry reads "Away" in the holder's language (their account's, else the install's), with no type, reason, state or link back. "Renew" gives a new link and the old one stops at once. The link stops working when the person's access ends, when their account is suspended, erased or rehired, or when they may no longer read the app's leave. Whole days are now written as dates in a calendar file.

## 0.3.80

### Patch Changes

- 4ee909a: **What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.
  
  Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.
  
  New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.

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

- 0c2f868: A booking's mail can carry a real calendar invitation that updates and cancels in place, and each person can have a private calendar feed they can renew. A review mail can carry a link that reviews one visit and nothing else, a service mail sent for a purpose carries a working stop link, and a public box can record a person's "no". A studio's own cancel can refund by itself, whoever pressed it, and a review can be hidden because its author asked.
- f76920f: A booking rule can now keep a buffer after each visit, block the times a person is away (time off, or a calendar table only Adminium writes), share "anyone" evenly and flag who it picked, cap a person's hours by the studio's, and hold only guests to the booking window. A strip of days reads its days once, and names the window's last day. Hours a booking rule reads must be a time of day. A guest may not change who they see inside the cancellation window. A dashboard can ask how booked each person is (`booking-occupancy`).
- ee77eef: A booking rule can name states a row is placed from: a time offered to someone on a waiting list holds nothing, and is judged as a new booking when it is taken.
- c053149: A booking rule can sync each person's calendar (`booking.sync`): bookings go out to their own calendar and their busy times block new ones, by push or a regular read. A new `calendar-provider` contract, a built-in demo calendar and a conformance kit carry it. The desk reads a person's calendar state, busy times and clashes, and can keep a clash. A dashboard card can read a table of an add-on the app names, and count calendar connections (`calendar-connections`).
- ad4c4fc: An add-on can now connect a person's own outside account, such as a calendar: through a short link or the desk, with tokens sealed on the server, one refresh at a time, and a clear state when the account needs connecting again.
- bc5b266: An add-on can now show a signed-in customer the rows it holds for them (`heldBy`), let them spend one without its code reaching the browser (`held:<key>`), and run an outside script in a sandboxed page of its own (`addOn.framedPage`).
- 13117ab: An invitation link works only while the account is still invited, a new invitation retires the person's earlier links, a new password-reset link retires earlier reset links, and using any link retires the rest. Password and invitation links stay out of the request log. Another person's export opens only for someone who holds `exports.manage` and can read its whole table. Notifications are deleted once they have been read for longer than `retention.notificationsDays` (90 days by default); unread ones are kept.
- 16bd520: Row limits an owner sets stay in place through app updates, restarts, table renames, config imports and later edits. Taking an owner's limit off returns the role to the limit its app declares, straight away. Limits stored before this release are sorted at start, one install at a time, and an install that cannot be read yet keeps its limits and is tried again at the next start.
- be784da: Suspending or deleting someone also ends their unused password-reset links and the invitations they sent that nobody has accepted yet. A person still waiting on one of those invitations needs a new one.
- ad4c4fc: An app's customer pages can now run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.

## 0.3.70

## 0.3.69

## 0.3.68

### Patch Changes

- 055ad41: An app's rule may now ask an add-on's stock words about the row a link of its record names, in an "Only continue if" or "If / else" step: `{ "left": { "words": "inventory:stock", "of": "variant_id" }, "op": "is", "right": "in" }`, with `in`, `low` or `out`. `in` holds when the add-on counts the row and at least one whole unit is left. The condition is false, `is not` too, while the add-on is off for the app or cannot answer, when the link is empty, and when the add-on does not count the row: a rule never mails someone because an add-on was off. The words are asked as the staff's and the public pages' are, with nothing written and no step of the add-on run. A trigger's conditions and a schedule's "For each record" cannot ask them. The rule builder shows such a condition as a sentence. Needs 0.3.68.

## 0.3.67

## 0.3.66

### Patch Changes

- 380be40: Automation rules gain a step "Fill in the company", offered on a companies table while an add-on that finds companies is installed. It fills in only the empty details of the company the rule runs on, from the free registers you tick, by its company number or else its name and town. It never reads a website, never asks a paid service or a people search, and has its own daily budget of 50 look-ups on each register, so a form posted all night cannot spend your accounts. When it finds nothing, the run log says so.
- 889261b: An add-on that finds companies is now told, through its data kit, which tables of its database hold companies: each table's label, the columns a company's number, website, phone, address, activity, about and owner go in, and the table's page the reader may open. The owner may point any of those details at another column of the table; a country is taken only on a column exactly two letters wide, and the owner only on a column that holds a staff member.
- 889261b: An add-on that finds companies through several services keeps one key per service, saved, replaced, removed and checked one at a time on its Sources screen, with only the last four characters shown and the service's answer read as accepted, refused or can't reach. Each service has its own switch, a daily cap (100 calls for a paid one unless the owner sets another), a share of that cap for any one person, and a budget of 50 calls a day for automation rules (never more than the source's own cap); every call reserves before it runs, so calls at once never pass a cap together. A service that answers "too many" is left alone for the time it names, and only that service. Each call is handed only that service's key and a client that reaches only that service's hosts. The audit log names the service, never the key. The generic Connect form refuses such an add-on, as it refuses a payment service, and the Add-ons page lists the hosts each source may contact.

## 0.3.65

### Patch Changes

- 79a1724: A forms, live chat or landing pages add-on now keeps serving after a restore or a redeploy that empties the data folder. When its package is put back from the copy kept in your file storage, it is trusted as the original was, so its public pages are not left out. A copy of a package that was uploaded by hand is still never trusted, and a copy whose bytes changed is refused.
- 79a1724: Adminium now counts how many times strangers see your landing pages and forms, and this is switched on for every install at "Counts only". It sets no cookie and keeps nothing about the visitor: only a number per page or form per day, with known bots and prefetches left out and a repeat view of the same page from one address within half an hour counted once. Counts are kept 13 months by default, then removed. You can see the setting, and turn it Off, under Privacy → Visitor counting; mention it in your privacy notice if you keep it on.
  
  A form counts when its page is read, when a form block on a landing page comes into view, and when an answer is kept. Staff who may read a form's or a page's table see its counts through `GET /api/v1/views`. The level and the banner's words are read and changed with `GET` and `PUT /api/v1/privacy/counting`, and how long counts and visits are kept with `PUT /api/v1/privacy/keeping`; both appear as two new rows under Privacy → Keeping. The counts are kept in two new meta tables, added by migrations 0096 and 0097.
- 79a1724: Visitor counting has a third level, "Per visitor", which remembers the pages one visitor saw once they say yes. It is never on by default, and it can only be chosen once your privacy notice is set. At this level a banner asks the visitor on a form's own page and on your landing pages, on your own addresses only, never inside a frame on another website. A "Yes" sets one cookie, `__Host-adm_v` (180 days, this host only); a "No" is kept only in the visitor's browser and nothing is stored. "Cookie choice" in the page's footer lets a visitor take a yes back at any time. The banner comes in eight languages, and you can write your own words for it.
  
  When a visitor who said yes sends a form, the pages they saw are joined to the address they gave: they show as "Pages they saw" in that person's data, and go with them when they are erased. Visits are kept 6 months by default. Going down from "Per visitor" to a lower level deletes every visitor and every visit at once.

## 0.3.64

### Patch Changes

- 1e18914: Three new notification kinds for the live chat: `chat.waiting` (a visitor is waiting for a person), `chat.paused` (new chats were paused for an hour after too many started) and `chat.budget` (the day's automatic answers are used up). `chat.waiting` goes to the bell only until each person turns its e-mail on, so one waiting chat never mails every reader. Two meta migrations come with the chat: `0094` keeps the automatic answerer's daily tally, and `0095` keeps its per-address marks (hashed, kept three hours).

## 0.3.63

## 0.3.62

### Patch Changes

- 595dc1f: A move may be refused while a payment for its row is on its way: `requires.noPaymentInFlight: true` (Adminium 0.3.62 and later), on a payable table. "On its way" is the test a timed move's `waitsForPayment` waits on (processing, succeeded or being written down, younger than seven hours), now shared. Every writer is held to it — the public API, staff, the app's code, rules — except the payment's own move to paid. Refused as `409 PAYMENT_IN_FLIGHT`; through the public API `400 PUBLIC_WRITE_REFUSED` with `reason: "payment-in-flight"`.
- 595dc1f: A payable's paid move may write further columns of the record with fixed values, in the same write: `status.set: { "<column>": <value> }` (Adminium 0.3.62 and later), such as a ticket order's `paid_method: "online"`. Only a payment made on the pay page writes them — one recorded by hand, or taken on a card reader, writes none — and they are the move's own under the record's lock. At most four plain columns of the payable's own table: never the state column, the amount, the balance, the currency, a money column, a key or a link.

## 0.3.61

## 0.3.60

### Patch Changes

- 8a64589: An app from the catalog may now say which of its tables a customer pays, in `payments.payables` (the ways to pay and the pay page stay the shop's, from a file made here only). Installing or updating such an app asks for no payments right: its payables arrive switched off, for someone who manages payments to switch on. Each is checked at install against the tables the app made, as the payments screen checks a person's mapping, and only on tables the app made itself, never one shared with another app or made by hand. An update that changes how an app's money lands switches it off again and tells the payment managers. A payable may also say when a row may be paid (`payableWhen`), which states the paid and refunded moves start from (`status.from`, `status.refundedFrom`; each must be a move the table's states list), where the customer comes back (`returnTo`, a path with no query), who sends the receipt (`receipt`), whether the pay page offers only online ways (`onlyOnline`) or only ways that settle at once (`instantOnly`), a currency from the settings row, and the payments table's columns for the service, a terminal's approval code, the last four, the currency and the moment paid. An invoice built on the Invoices shape is declared with `{ "table", "shape": true }`. These words need Adminium 0.3.60.
- 8a64589: An app's payable may now say how it keeps refunds (`refunds`). The column model (the default) writes the refunded total onto the payment row, as before. The rows model (`{ "model": "rows", "table", "payment", "amount", "when", "providerRef", "state", "openIn", "auto" }`) is for an app that keeps a refund as a row of its own refund table: its staff write the row as they always did, a row that sends money back (`when`) may be made only by someone who may refund (`PAYMENT_REFUND_NOT_ALLOWED` otherwise, before the write commits), and Adminium then sends the money back for that row, once, with the amount read once, and stamps the row with the provider's reference and where the refund stands (`asked`, `pending`, `done`, `not-sent`); it never writes an amount into the app's formulas. A refund that cannot be sent is stamped `not-sent` and kept for a person in Activity, and a sweep picks up a row nothing asked for. Refunds asked from Activity for such a payment are refused (`IN_APP`) and say to refund it in the app. Money given back with no row of the app's (a refund made in the provider's dashboard, a lost dispute) is written to the payment row's `refundedElsewhere` column. A refund of money already taken now reaches its record even after the app was switched off. Meta migration 0091 adds `refunds.app_connection`, `app_table` and `app_row_key`.
- 8a64589: Card readers at the counter. A new contract, `card-terminal@1` (`createCardTerminal`: credentials, locations, readers, two-step pairing, sending an amount to a reader, its status, cancelling, refunds and their status, events by polling), with its answer schemas, and an in-process demo reader for tests and demos. Studio → Payments → Card readers pairs a reader (the code it shows typed in, or a code shown here typed on it), names and unpairs it. A till puts a record's amount on a reader with `POST /api/v1/payments/terminal/charge` (reading the record and adding a payment to its payments table is enough: a cashier's app role), follows it (`GET …/terminal/charges/:id`), cancels it, and lists the readers (`GET …/terminal/readers`). The engine reads what is due again (a part payment may ask less, never more), holds the reader for one charge at a time, asks the reader every second in short jobs, never gives a charge up blind (a lost send is sent again with the same key; a cancel is followed by a status read, so a card tapped first is a payment; a reader off the network for two minutes is asked to take the amount off), and records the payment like any other: what was asked into the amount, the tip into the payable's `tip` column, with the approval code and the last four. A reader payment's refund goes back through its card reader service, at most what was asked; an Interac payment is refused online (refund it in cash or store credit). A card reader service with no pay page (an add-on providing `card-terminal@1` alone, such as Card readers for Square) is connected in Studio → Payments beside the payment services: its token is saved per mode and checked by the service itself, it has no webhook, no test payment and no live switch (each reader is paired in test or live mode), and it may be connected on the desktop app, since readers are asked outbound. Refunds and disputes made in such a service's own dashboard are read from its events by the payments sweep, hourly while it holds money taken in the last 120 days, and recorded against the reader payment. Studio names each reader service by its add-on's name when pairing, and asks for the location the reader is at from the service's own list (`GET /api/v1/payments/readers/locations`); Stripe needs one. Meta migration 0092 adds the reader columns on attempts and `payment_readers`.
- 8a64589: A timed move may now say `"waitsForPayment": true`: while a payment for its row is on its way (the service has said it is processing, or the money is being written down), the move waits and runs the minute after the payment settles, so an unpaid hold never lapses under money that is landing. It waits seven hours at most; later money goes to a person. When a write takes a payable record out of its app's `payableWhen` (cancelled, lapsed, paid another way), any pay page still open for it is ended at its service by a job that tries again while the service cannot be reached, and its pay links are retired; the payments sweep does the same for a page whose write was lost. A state a customer pays in may not be a hold counted by the clock (`capacity.hold.states`). A record found already paid by a run that took over from one that died is announced again, so the app's "paid" mail is never lost (and still sent once). `waitsForPayment` needs Adminium 0.3.60.
- 8a64589: Payments an app's own screens start are now guarded against card testing. A public start gets a pay link of its own, current beside the link the shop sent and never in its place, so a card tester's declines lock only theirs; once its five declines lock it, starting again gives no fresh link. Public checkouts have their own hourly budget (600), apart from the shop's links. Each payment started from an app's screens (`payments/start`, or a create that answers a pay link) is counted too: 30 an hour from one address and 600 for the install, after which `start` answers `429 PUBLIC_RATE_LIMITED` and a create answers no `payUrl`. A public checkout keeps a keyed hash of the address it started from (an IPv6 address by its /64), never the address, forgotten after three hours: an address with five declined cards over the last hour or two gets no new public checkout, and declines from ten different addresses pause every public start for an hour. While paused, the apps read as not taking payments online, links the shop sends keep working, the payment managers are told once (`payments.card-testing`), and Studio → Payments says so with **Resume now** (`GET /api/v1/payments/public-starts`, `POST /api/v1/payments/public-starts/resume`); a resume counts the addresses afresh. Meta migration 0090 adds `payment_links.audience` and `payment_attempts.start_address`. The payments guide gains a Card testing section, with a Stripe Radar velocity rule to turn on.
- 8a64589: A payable may name the moves after which its online money goes back by itself (`refundOn: { moves: [{ from, to, by }], switch, before }`): a show cancelled, a customer's free cancellation. It is judged at the move, by who made it: the customer's own move, Adminium's timed move, or a staff member who may refund. Anyone else's move, or a move while the app's own "refund free cancellations automatically" switch is off, leaves the payment flagged "Refund owed" in Activity for someone who may refund (cleared once it is refunded in full); a move past the app's late window (`before`) refunds nothing. The automatic refund runs once per payment for what is still refundable: Adminium's own refund under the column model, or, under the rows model, the app's own refund row written by Adminium as the system with the app's `auto` values, then sent. Each one tells the payment managers (`payments.auto-refund`).
- 8a64589: A table's states may name other states a new row may be made in besides `initial`: `"starts": ["paying"]` lets a checkout make an order already waiting for its payment, while an order paid at pickup is still made `placed`. Whoever makes the row says which by the value it writes; a public entry says it by its `defaults`. Each state named needs a move out of it. Any other first state is refused as before. `requireSetting` on a public entry may also name a choice in the settings row with `"in"`: the entry is open only while the setting holds one of those values (a hotel's booking entry that takes no payment is open while its payment setting is "nothing" or "optional"). Without `"in"` the setting is a yes/no, as before.

## 0.3.59

### Patch Changes

- 028a3de: `adminium archive create` now reads the meta store inside one read-only transaction (SQLite one transaction, Postgres REPEATABLE READ READ ONLY, MySQL a consistent snapshot), so an archive of a running instance holds every table as it was at one moment: a row written while the archive is being made is in all of its tables or in none, never a child without its parent. Studio's "Download everything" gets the same.
  
  A new operator call, `POST /api/v1/operator/reinstall`, downloads again every catalog app and add-on that is installed but whose files are not on this server, as after `adminium archive restore` or a deploy that emptied the data directory, so they stop showing as Missing without anyone pressing Download. Each package is fetched at its installed version and checked as Studio's Download checks it, and the call is audited as the server operator. It answers with what came back, what was already here and what failed with the reason (a version the catalog no longer offers, the catalog switched off), and one failure never fails the call.

## 0.3.58

### Patch Changes

- cef84f7: A trial's size cap keeps the most rows a MySQL table held while it kept a dropped column's values in the operator tallies, not in memory alone, so after a restart the rows deleted before it no longer count again. On MariaDB, which shows no sign of a column dropped in place, every InnoDB table now counts at least its pages in the share of its rows still there, so a dropped column's values count there too. Operator tallies can be raised to a highest amount and listed by name prefix.

## 0.3.57

### Patch Changes

- fb5ca45: New `adminium archive create <file>` and `adminium archive restore <file>`: a whole instance in one signed file (the meta store from any engine, restorable into any; uploads on this server's disk; local SQLite databases; the project folder; the list of installed apps and add-ons), restored into a fresh instance on another server. Sessions, reset and invitation links, add-on trust and the Designer's live switch never travel; API keys come back only with `--keep-api-keys`; connection strings, storage addresses and app domains are checked again on restore. `--hold` restores with mail, the public API and every app's customer side off. `archive create --export` writes the same contents without password hashes, secrets and keys, and `adminium import-zip` reads it. New optional `ADMINIUM_ARCHIVE_KEY` signs archives with an operator key instead of one made from `ADMINIUM_SECRET`.
- 0b27299: A server starts lighter. The built-in email templates are seeded once per release and per change to the translations, not on every start, which kept every language's words in memory: about 23 MB less heap and up to half a second off each start. In the Docker image the comments are taken out of Adminium's own built code (the npm package keeps them), since the engine holds the source of every module it loads: about 18 MB less heap per container. A trial no longer asks adminium.dev for its lists each time it starts; the daily refresh and the Add-ons page still do. The heap watch now also reads the container's memory limit (cgroup v1 or v2, or a systemd `MemoryMax`) and warns when the server comes within an eighth of it, naming the memory the container needs, and its hourly `memory` line names the limit.
- e097143: A server's operator can now hold the AI they pay for to a hard limit. `ADMINIUM_AI_OPERATOR_BUDGET_TOKENS` is counted where every call to a model is made, for every feature on the operator's connection (the Designer, the page assistant, speech and pictures made with AI), and kept where no setting, import, export or archive can set it back; past it, a call is refused before it is made. `ADMINIUM_AI_OPERATOR_SCOPE=dashboard` holds a Designer turn on the operator's connection to dashboards where things take effect: nothing is written in a customer side, the phone app or a site template, an app that would reach more of the public than when the turn began is neither built nor applied, and the session is a dashboard one. Either ends the turn with a fixed card in the Designer, never the model's words: "Building customer-facing screens needs your own AI key." or "The AI included with this trial is used up.", with "Add an AI key" and, where the operator set an upgrade address, "Upgrade". The person's own key in Settings → AI is never held. With `ADMINIUM_AI_OPERATOR_ONLY=on`, a saved connection the operator refuses gives way to the operator's. The operator endpoint now reports the tokens spent. A start prompt (`ADMINIUM_DESIGNER_START_PROMPT_B64` or `_FILE`) now runs once, right after the first-run account step, as the first message of a new dashboard session, with every question it asks answered no.
- 4664070: Whoever runs an instance for somebody else can now reach it on a listener of their own. Set `ADMINIUM_OPERATOR_TOKEN` (32 random bytes or more) and `ADMINIUM_OPERATOR_LISTEN` (an address and port on your own network) and the server opens a second listener beside the public one, behind that bearer token alone: compared in constant time, and an address that sends a wrong one 10 times in 10 minutes is refused for the rest of its window. The public listener never serves `/api/v1/operator/*`, and the docs' proxy examples refuse the path too. `GET /api/v1/operator/status` says how much disk the data folder, the stored files and the project folder use, the Super Admins' last 20 sign-ins (time and address only) and the last sign-in. `POST /api/v1/operator/public-pages` with `{ "hidden": true, "reason": "…" }` hides every public page at once, on every host and domain: customer sides, forms, the mail door, pay pages, survey and payment links, guest pages, the public API and its docs, sites the Designer built and the add-on pages' domains answer 404 with a bare "This page is unavailable." page, the instance's own logo and name and nothing else, while staff pages keep working and every Studio page shows the reason in a strip, with a "Hidden" chip on each customer side in Studio → Apps. The state survives a restart, is audited, and no settings screen, config bundle or archive reads or writes it. `GET /api/v1/operator/public-content` returns every customer side's files with their text and every live form's fields. Every route of the server now says whether it is for the instance's own people or the public, and a test fails on one that says neither.
- 788da82: A fresh server now asks for a one-time setup token before anyone can create its first account. Adminium prints it in its log at every start until that account exists (`Setup token: XXXX-XXXX-XXXX-XXXX`), or you choose it with `ADMINIUM_SETUP_TOKEN`. The desktop app, and `adminium dev`, `design` and `try` on this computer only, do not ask; `adminium start` always does. Whether a server asks is decided when it starts, never by what the meta store holds: a server that asks refuses every setup call when the token's record is missing instead of letting it through, and after the wizard moves or adopts a meta store, the restarted server puts a token in the new store and prints it. A link that hands the token over carries it after `#` (`/setup#setup-token=…`), so it reaches no server or proxy log; it works on any address of the server, such as its home page or the sign-in page, and the wizard opens with the token filled in and removes it from the address bar.
- 899792d: A trial instance now sends all of its email, and only through the operator's mail relay (`ADMINIUM_TRIAL_SMTP_URL`). Every mail goes from the address the relay pins for the instance (the new `ADMINIUM_TRIAL_MAIL_FROM`) as "<instance name> via <operator name>" (the new `ADMINIUM_OPERATOR_NAME`); an instance name holding a brand or an account-safety word, in any spelling, gives way to the instance's host name. Mail the person wrote gets a staff member's own address as its Reply-To and a footer naming the instance's address with a link to report it (the new `ADMINIUM_TRIAL_MAIL_REPORT_URL`, by default `mailto:abuse@` the relay's domain). Account email (password reset, invitation, sign-in code, address changed) says the shipped words and has its own quota of 50 a day and 20 an hour. Mail the person wrote is capped at `ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY` a day, 20 an hour and 20 different people a day: past a cap it waits in the outbox and goes out when the window opens, and five bounces or one spam report in a day hold it until the next. Marketing mail and campaigns are off. Studio's Email card shows the relay read-only, marked "Set by the operator", with today's use, a warning while mail waits, and the list of waiting emails (`GET /api/v1/settings/email/waiting`); a change to the mail server is refused (409 `SET_BY_OPERATOR`). The operator endpoint now reports the emails sent today and this hour. Ordinary and hosted installations are unchanged.

## 0.3.56

## 0.3.55

## 0.3.54

## 0.3.53

## 0.3.52

## 0.3.51

## 0.3.50

### Patch Changes

- 7b0dda7: A new row can move the earlier rows of its table that share one of its links: `"supersedes": { "by": "<link>", "from": [<states>], "to": "<state>" }` under `states` (Adminium 0.3.50). A proof sent again for an order line moves the line's earlier proof still waiting, or with a change asked, to superseded, whichever door made the new one: a staff screen, the data API, a save of several rows, a guest's write, a rule or a project's code. Each earlier row moves by the table's own listed move, in the same write as the new row: a refused move refuses the create, and two rows made for one line at the same moment take their turns. Importing rows and sample data keep the state each row was in.

## 0.3.49

### Patch Changes

- b856b25: The same app or add-on can be installed once per database. Each copy has its own row, roles, settings, outbox, templates, keys, document profiles and rules, and a request says which copy it means (`X-Adminium-Install`, `?connectionId=` or a `key~slug` address); with several copies and nothing said, the answer is `409 APP_INSTALL_AMBIGUOUS`. The first copy keeps the plain addresses; a later one gets an address from its database's name. When the first copy is uninstalled, its plain address says where the app is now ("installed on kiln", `410 APP_ADDRESS_RETIRED`) and is taken again only by an install that asks for it (`bareAddress: true`). One version runs on a server: copies are updated one at a time, each with its own review. An add-on declares `addOn.scope: "server"` to stay once per server, and a side declares `frontends[].instances` to open for every copy. A legacy instance can be made an install of its own in one reviewed step (`/apps/:key/instances/:slug/adopt`), which copies its settings and grants its staff screens to the roles that opened the first copy's.
  
  Databases can be grouped into workspaces (`/workspaces`), many-to-many, with the server's view (`ui.workspaceView`) and each person's last workspace; list routes take `?workspaceId=` to narrow, and the bootstrap lists the workspaces a person can see.
  
  Installing and updating are stricter. An update that stops after its version moved is finished by running it again, its pages, rules, roles, mails, documents, keys and starting rows included. An upload says where a file goes (`install`, `update`, `install-another`); an older version, or a self-made app of another lineage under the same key, is refused. `existing: "use"` installs onto the tables already there with no change to any of them, and refuses one it would have to change (`EXISTING_TABLE_UNUSABLE`). A self-made app's file is not installed back onto the database it was saved from (`SAVED_FROM_HERE`), and its review shows where it was made, what the owner fills in after the install, and the parts it carries. A suggested add-on that cannot be had never stops an install. A self-made app may give a table its real `name` and, on Postgres, its `schema`. Each needs Adminium 0.3.49.
- c68b49c: An app file can carry the server's look and words: the logo and colours, which languages are on, changed wording, edited system emails and a few plain settings, never a setting that holds a secret. It is left out unless ticked when saving. On the new server it is applied only when someone who manages server settings ticks Also apply the look and languages, with each edited email's links ticked one by one, all in one step. The app's page then says what it changed, and Undo puts back what was there before, leaving alone anything someone changed since.
- Installing an app checks more of what it would send out. A system email (password reset, sign-in code) may not carry its link or code to another host, ticked or not, and may not set a `<base>`; the install review shows which placeholders ride to each host. A rule that mails a column whose value the file chose itself (a default, a copy, seeded or sample rows) arrives switched off like other rules that send data out. An add-on step's person (`@link:…`) is no longer read as an email address. Save as app no longer stops on someone else's personal view, keeps to the tables and views the saver owns, refuses a download only for real secrets, and words every refusal in your language. The add-ons list shows a copy only to people who reach its database, "Install the rest" checks every copy before moving any, and public endpoint names clash whatever their letter case.
- b856b25: An app's manifest can describe more of a hand-built dashboard. Every app may use: a `time` column (`time` on Postgres and MySQL, kept as text by SQLite) and a decimal's `precision` beside its `scale` (`decimal(10,2)`); a column's `hidden` mark and `yesNo` on an int column; a link column's `relation` — its `label`, `remove` (the database keeps the foreign key, Adminium does not show the link) or `constraint: false` (no foreign key is made, and Adminium links the column itself); a table's `exclude` and `switchedOff` (postings and the price rule kept off), and `existingCustomers` on a people table, which an install never switches on and says so; an answer's `description` in an option list; and an email template's `kind` (`campaign`), `category`, `brand` and `attachments`, files of the package kept in the Files library and let go when no mail names them. The marks are the app's rules: an update changes those nobody changed, and the uninstall takes them back. A self-made app (`publisher: local`) may also carry `provenance`, kept with the app, and a page's `envelope` and `views`: the install makes the page the target's own (its tables found by ref, its column facts read from the target's database, stamped untouched) and writes the views as shared ones. A page address another page already has on that database is a choice on the review (replace one nobody edited, move the one there, or skip the app's), never a silent skip. Each needs Adminium 0.3.49.
- c68b49c: Save as app turns what you built on one database into an app file of your own. Start it from Hosted apps or from a connection's card: the quick save takes everything on the database in one press, and More choices lets you pick what goes in, which rows travel as starting or sample rows, and the app's name, key, version and icon. Before anything is written, Check lists what blocks saving (a secret of this server found in the file, named but never shown), what needs a choice, what the new owner fills in after installing, and what is only for your information. People, secrets and history never go in. The download shows the file's fingerprint, and Saved from here keeps every version you saved, with Download again and Save a newer version. `adminium app save` does the same from the command line. Saving needs the right to install apps, and rows, personal values, other people's files and the server's look each need their own right.
- c68b49c: Email templates, campaigns and report layouts can be shown in chosen workspaces only. Shown in, at the end of the email editor's Brand & sender panel and the report builder's header panel, lists the item in all workspaces (the default) or only the ones you tick, and the lists gain a Shown in column and a workspace filter. It narrows lists and pickers, never sending: a rule that already uses a template keeps sending it. Deleting a workspace lists the items shown there alone, and they stay listed nowhere rather than everywhere. Invoice layouts take the same setting through the API.
- c68b49c: Save workspace puts one app per database of a workspace into a single file, with one review of every app's choices and a fingerprint for the file and each app inside. Uploading it opens one review: choose a database for each app, create or add to a workspace (for people who manage connections), and unfold each app's own review. A newer app in the file updates every copy already installed. An app that is refused does not stop the others, and an install that stops part way waits on Hosted apps with Install the rest, even after a reload. `adminium workspace list` and `adminium workspace save` do the saving from the command line. A workspace file holds up to eight apps and 128 MB, and an older Adminium refuses it with the version it needs.
- c68b49c: Each workspace can have its own mail sender: a name, a From address, a reply-to and a postal address. Mail about a record (a rule's email, an app's outbox, a document, a campaign to a table's people, an invoice's pay link, a form or booking confirmation) goes from the sender of its database's workspace, and a database in several workspaces uses the first one. Marketing mail prints that sender's postal address, and is signed for its domain when the server holds that domain's key. Sign-in links, invitations and other system mail still go from the server's sender. A template can name who it always goes as with Send as. The From address must be one the server's mail settings can already send for, and the form lists which. The do-not-email list stays one for the whole server: someone who unsubscribes from one business hears from none.

## 0.3.48

## 0.3.47

### Patch Changes

- 987ff51: An app's role may now find, download and erase a person's data (`privacy:@:people`, the new `system:privacy:people`), so a shop's owner answers a customer's request without being the Super Admin. The privacy page opens on "A person's data" alone for such a role, the install check names the roles that hold it, and a screens-only role is refused it.
- bf16d38: An app's role holding `privacy:@:people` (a shop's owner) now finds, downloads and erases a person only in the apps whose roles give it to them: those apps' people, the copies they declare and the add-on rows those reach, the consent rows and what Adminium keeps about those rows. Another app's people on the same server, the do-not-email list, a forms add-on's answers and stores that only name the address are left to whoever manages privacy for the whole workspace. An address that belongs to a staff account is refused with a sentence of its own, so erasing it can never rewrite the audit log. Holders of the full privacy right are unchanged.

## 0.3.46

## 0.3.45

## 0.3.44

## 0.3.43

### Patch Changes

- 7296807: A shop's product assets: a file column may take a cleaned SVG (`svg`, kept only as Adminium writes it again from its own tree, with no script, event handler, outside link or foreign namespace), 3D models (`glb`, `stl`, `3mf`) and web fonts (`woff2`), each read whole as it is uploaded and refused when it is not what it says (a GLB pointing outside itself or needing Draco or meshopt, a zip renamed 3MF, a 3MF declaring more than it may unpack). A public entry's new `assets` list serves such columns to every visitor's browser at `GET /api/v1/public/assets/…`, on the pictures route's terms, each kind held to its own size (a model 30 MiB, a font or an SVG 2 MiB). `assetUrls` in the public client builds their addresses.
- 9701769: A column rule `band` fills a link with the band a number of the row falls in: of the band table's rows within `scope` whose `min` is at most `value`, the one with the greatest `min` (a line's quantity among its product's price breaks; an order's weight among the delivery bands). No row leaves the link empty; past the picked row's `max` the write is refused (`out-of-range` on the number's column, `PUBLIC_WRITE_REFUSED` with that reason through the public API) or, with `over: "empty"`, the link is left empty. A number the write sets is placed before the copies that read through the link; a formula of the row after the formulas; a total of child rows in the parent's settle, so the delivery price follows the order's weight on a create with lines, a line added or removed, and a quote. Only Adminium writes the link.
- 342b923: A guest may upload a file into an app's file column: the column's file rule says what a guest may send (`upload: { kinds, maxBytes, maxCount }`, kinds from `jpg`, `png`, `pdf`, `text`, `tiff`) and a public entry that writes the column lists it in `uploads`, on the entry or on a level of its child rows. The page sends the file to `POST /api/v1/public/uploads?ref&column&name` (the body the file; one proof of work a file unless the guest is signed in to the entry), and the guest's next create or signed-in change names the upload's id in the column. Once that write is saved the file is the row's own, as a staff upload is: staff open it, the guest reads it through `GET /public/files`, it goes to the bin with the row and an erasure removes it. A write that does not stand lets the file wait again (a day for a column's file, two hours for a form's), and a write stopped between its save and the file's adoption is mended by the uploads sweep. File columns take files up to 100 MiB (`files.maxBytes` still holds every upload) and `tiff`, kept and handed back only as a download: only PNG, JPEG, WebP, GIF and PDF open inline on the public side. Strangers' uploads count only files waiting to be attached, in two pools (`publicUploads.columnsShare`, half each by default), with a daily bytes cap per network address (`publicUploads.perAddressDailyBytes`, 500 MB); the owner's notice names the full pool. The public client sends one with `upload(ref, column, file)`.
- 86a86dc: A stamp may write a date so many working days on: `set: { addWorkingDays: { from, days, map?, weekdays, cutoff?, closures? } }`. The order is received on the venue's day of `from` (`now`, or a date or moment of the row) when that is a working day before the cut-off, else on the next working day; the date is the `days`-th working day after it. The working week and the cut-off are stated, or name one of the app's own `string` settings (a saved value nobody can read falls back to the declared default; with none the write is refused `unreadable-setting`, never counted in calendar days). A closures table's active rows are read in the write itself, so a quote gives the date the save stores. More than 400 working days is refused `out-of-range`. Studio's column inspector names the rule.

## 0.3.42

## 0.3.41

## 0.3.40

### Patch Changes

- 7b18ee9: The desktop first-run wizard's words no longer ride in every user's first load. Its 88 messages moved inside `common` from `desktop.setup.*` to the deferred `onboarding.desktopSetup.*` group, which loads with the wizard (the wizard waits for it before it draws, so it never flashes English). The entry chunk drops by about 1.6 KiB gz. Meta migration `0072_desktop_setup_words` re-files any rewording an admin saved under the old keys; the desktop app's cloud-sync warning names the new key.
- d6b6056: A stranger's answer to a live form is taken at `POST /x/forms/api/<slug>/answers`: the human check bound to the form, a trap field that answers "sent" and keeps nothing, the form's hourly cap, sixty answers an hour from one network address and five a day naming one e-mail address (a tripped cap says its real wait and tells the people the form tells, once an hour), and the forms vocabulary's own check. When the form names a table, the answer becomes a new row there only through the app's own `publicAccess` entry under the key `forms`: its writable columns, defaults, plain-text rule and limits apply, a link column is never filled from a question, and the row and the answer are written in one transaction. A ticked agreement either writes a yes to the consent log at once or waits for its click: a service mail (the new built-in `sign-up-confirm`, at most one a day to an address) links to `/m/c/<token>`, a page that changes nothing until its button is pressed, then writes the yes with `confirmed_at` and lifts the address from the do-not-email list; links last 30 days and a nightly sweep lets the rest go. Staff the form tells get a bell and an e-mail with the answers as plain text, web addresses never made links. No mail goes while the public address or the mail server is unset (`GET /api/v1/forms/mail` says which). A package that declares forms serves them only when Adminium vouches for its bytes, and the add-on's install check says so. The public API's create now runs through the same function. A new meta table, `adminium_form_marks` (0073), keeps what the caps count.
- c2de5ee: A form's file question takes files. Each file is sent the moment a stranger picks it (`POST /x/forms/api/<slug>/files`, the body the file, with a human check of its own) and kept unattached for two hours: its size capped by the question (the body is cut off past it), its content sniffed (never its name or type: images, PDF and plain text only, HEIC and SVG never), a picture kept without what the camera wrote beside it. The answer that names it attaches it, only for the same form and from the same network address. Staff who read the forms add-on's answers open it as a download (`GET /api/v1/forms/files/<id>`); nobody else, and no stranger. It goes with its answer, its form, or, unattached, two hours after it came.
  Two settings bound strangers' files: `publicUploads.quotaBytes` (2 GB of files kept) and `publicUploads.perAddressDaily` (30 files a day from one network address); past either an upload is refused and every Super Admin is told, once an hour. The files are kept in a new table, `adminium_public_uploads`, and as files of a new kind, `stranger`, which the files routes never serve.
- 5c1cc31: "Your websites" on Privacy & public pages: the websites that may show a form in a frame, added several at once (every line checked as it is typed and again on save, all or none: one website per line, https, no path, not this server, not listed twice; at most 50) and removed one by one, each change in the audit log. A listed website only frames a form and talks to it: it feeds the form's `frame-ancestors` and the loader's origin check, never the public API's origins or the CORS list, and a save takes effect with no restart. The line check is published at `@adminium/add-on-contracts/forms/websites`. The page opens on "Can visitors reach your public pages?", the forms door's own answer, drawn in the same card shell as Payments' reach card. A host can now be mapped to the add-on pages with a home page: `/` goes to that page, the pages and the doors they lead to are served, and every dashboard path, `/apps`, `/ws` and the rest of `/api` are refused. An app whose only public entries open tables to forms no longer says on its settings page that it needs the public API.

## 0.3.39

### Patch Changes

- e16e2ea: The Designer can make pictures with AI. The picture dialog has a fourth tab, **Make one**. It fills in the words from the spot or the sample row and makes 1 to 4 pictures with OpenAI, Google Gemini, an OpenAI-compatible server or Ollama, whichever service someone who manages AI settings chose. **Make one for each** makes a picture for each sample row, or one for each value of a column that its rows share. The Designer can also make pictures in the chat, with `make_pictures`, when the person asks. Each picture counts against a daily allowance: 20 per person, 100 for everybody and 8 per chat turn, set in Settings → AI, where 0 turns making off. A made picture is credited "Made with AI" with its service and model, and its words are kept in `CREDITS.json` but never shown on a page. `ADMINIUM_AI_GOOGLE_API_KEY` is a new picture-only key. Migration `0071_pictures_made` adds the counts. Every AI provider reply is now read with a size limit of 8 MB by default, so an outsized answer is refused instead of filling the server's memory.

## 0.3.38

### Patch Changes

- 9a4c3ab: E-mail to contacts. An app can now declare which of its tables hold people (`people`: the address, the name, a consent column, an opt-out mark, the copies other tables keep), and a campaign can be sent to such a table, narrowed by a saved view, for a stated purpose (newsletter or surveys). Every marketing mail is checked when it is sent: it goes only to someone who agreed for that purpose, or, where the owner switched it on and the app offers a way to say no, to an existing customer; never to an address on the new do-not-email list. A consent log records every yes and no with who, when and how, and only grows; a first send asks staff to confirm, one person at a time, the people marked yes with no record of when they agreed. Marketing mail carries a locked footer with the postal address and a one-click unsubscribe; the public unsubscribe pages, and the bounce and spam notices from Amazon SES, Mailgun, SendGrid, Postmark and Brevo, put the address on the do-not-email list and mark the campaign's send log. A marketing send is refused before it starts, with the reason and a link to fix it, when the sender has no postal address, sends from a free-mail address, or its domain has no aligned DMARC; Studio's sender settings check DMARC, make a DKIM key, and set up the bounce notices. Campaigns pace themselves (at most 100 an hour by default), can be paused, resumed and stopped, and keep a send log with failures, a search and a CSV. A record of a declared people table shows its consent panel (Replied, Record consent, They said no), also as a kit part for an app's own page; an automation's e-mail step says whether it is marketing or service mail. A new Privacy page (Super Admin) sets the privacy notice address, finds everything kept about one person, downloads it as a .zip, and erases the person in place: their fields and declared copies are blanked, links stay whole, no rule fires, their name and address leave the audit log and the removed-row history, and their address stays stopped as a code only.

## 0.3.37

## 0.3.36

### Patch Changes

- 6af48a5: A role's update or delete reach may leave a listing out (`notThrough`, read from 0.3.36), so a helper listed on a deal reads the deal, its quotes and its visits and comments on them, but changes none of them and adds nothing under it, even a row that names her, while whoever covers for the owner and the owner change them as before, on every door; the role editor keeps the word through a save and says it in words. A reach that leaves a listing out is also judged by the parent for a new row whose link to it is a copy, and on a table that a listing reads too.

## 0.3.35

### Patch Changes

- c86b3c4: A role's update reach may say `notBy` a staff column of the row (or of a linked row), so a sales manager changes her team's targets but never her own, on every door, and a record page hides those buttons from her. A column may carry `changes` guards: it changes to some values only from others, only while another column holds a value, and only by (or never by) the person a staff column of the row or of a linked row names, judged on every write but history and refused by name. A rule whose step or e-mail names a code staff never see (`rules.code.hiddenFromStaff`) is refused when it is saved and by the validator, with the column named.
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
- 694ba93: A "record created" rule now claims a row by its key and its `created_at`, so a row deleted outside Adminium and a new row given the same key (SQLite reuses a deleted top rowid) runs the rule, while a changed row never runs it twice.
  A rule's write may name a sample person when the row that started the run is a sample row (never on a real row), and the rows such a run creates are listed with the sample, so "Remove sample data" takes them too, but never a rule-made row somebody has written a row of their own under. A row the server before claimed by its key alone, made before that claim, is not run again after an upgrade, however long ago it was claimed.
- 0b2d274: An app update fills the copy, formula, total and balance columns it adds for the rows already there, and a row an undo brings back takes its copies again from the row it copies.
  A rule's notice is told in each reader's own language when the manifest gives its title and message in several, falling back to the rule's own words.

## 0.3.34

## 0.3.33

### Patch Changes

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

### Patch Changes

- 275b353: An app whose file column accepts a kind with a digit in its name (`mp4`, `mp3`) now installs. The manifest check and the docs allowed such kinds, but the stored rule refused them, so the install failed on every database.
- 74f260e: A column can now hold a **Picture**. In the page editor each column says what it holds — Text, Picture or File — in one choice, and a Picture column's field in the New and Edit dialogs shows the picture with Upload, Choose existing… and Remove. **Choose existing…** picks a picture another record of the table shows or, for someone who can open the Files page, one uploaded there; the record always gets its own copy (`POST /api/v1/files/{id}/copy`), so deleting either never touches the other. The switch that drew initials beside a value now shows the row's picture where the page has a Picture column (still initials on a link column). A record's Files tab counts and lists every file the record holds that the reader may read, and a file one of its columns names has no Delete there. On the Files page, "Not attached" is now "Not used yet", and a new "Uploaded here" shortcut lists the page's own uploads.
  
  Saving a record through a page's file column now names only a file the person uploaded (or copied) that no record holds yet; another person's pending upload, or a file another record or the Files page holds, is refused. A save made from a form whose page settings changed meanwhile is refused with a message, so a picture uploaded into a column that no longer holds files is not lost. An app manifest's picture column is an image column with a file rule that takes pictures only: its sample rows may give it one of the bundle's pictures. The form designer's "Segmented" layout now says it shows a file list, not an attachment list.

## 0.3.30

### Patch Changes

- 7a2f376: A child row can move the row it belongs to when it is made: `"moveOnCreate": "<state>"` on the child under the parent's `states.children` (Adminium 0.3.30). A sign-off a crew member makes on site now signs the job off by the job's own listed move, with the new sign-off counted, so the office's counts and the rules that run on a signed-off job follow. A job already signed off is left as it is, so a correction is still made; a job with no listed move there, or whose move's conditions fail, refuses the sign-off.

## 0.3.29

### Patch Changes

- 9c2bf86: A rule that runs when a row is made now also runs for a row that gets the key of a row deleted before it. On SQLite, deleting the newest row hands its number to the next row, and that row's rules never ran: in the Sales CRM a deal made just after the newest deal was deleted got no mark and no first history line. Deleting a row through Adminium now lets go of what its rules remembered of it; the earlier runs and their history stay.
- 06f1817: A value a rule writes from the settings row can name who to write when the setting names nobody: `"else": { "staff": "<column>" }` beside `setting`, a staff column of the rule's record or one link further. An aftercare call is then given to the rep who sold the job when the business has named nobody for aftercare, instead of being left with no owner.

## 0.3.28

### Patch Changes

- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- e9c44aa: A table can now say its rows take a resource for a time. `occupies` names the resource and the time (a start with its minutes or its end, or a whole day): no two counted rows of one resource overlap, so a room booked from two to three is not booked again at half past two. With `hours`, a table of the weekdays each resource works, a row on a day off is refused, and a timed row must lie inside the opening times; with `shared`, rows may share the time and only the hours are judged. It is the plain rule beside `booking`, with no kinds of visit, grid or window, and it is refused with the same codes. Needs Adminium 0.3.28.
- 68829fc: A rule's new row can take a value from the app's settings row and a day so many days on, a link can be held to the row written, and a rule's notices and mails carry only what each reader reads.
  
  - A `record.create` or `record.update` value may be `{ "setting": { "table", "column" } }`, read from the settings row as the rule reads the connection (a private table, a secret or personal column are refused; a staff column is filled only with somebody who signs in, else left empty and said in the run's log), or `{ "daysAfter": { "column" or "now", "days", "setting"?, "at"? } }`, a day so many days on, on the business's calendar. Words `automations.settingValue` and `automations.daysAfter`, Adminium 0.3.28.
  - `linkable.same` compares a column of the row a link names with a column of the row being written, or of the row a link of it names: a site visit's contact must work for the visit's deal's company. Judged also when a change moves the deal; refused `422` `not-allowed`, naming nothing of either row.
  - A row an earlier step of a run made (`{{steps.<name>.<column>}}`) reaches each person told or mailed as that person reads it: nothing of it for somebody who does not read its table or reach the row, nothing of a column they are not shown.
  - A mail to an address a column holds no longer fills the record's secret columns (by name, under `record.`, or written as a date or an amount). No mail carries a secret column.
- e7b4e1a: A rule now tells each person only what that person reads. A notice to a role or to a lead is written for each reader: a column their role is not shown is empty in theirs, as it was too. The person a staff column names is told and mailed only when they can open the record (else the step's other roles are told, or the run says nobody was), and a mail to them carries a personal column only if they are shown it; a step's own `recordUrl` no longer replaces the record's address. An amount read from a setting is no longer a way to read a table: the rule's author must read the table it is kept in (and one whose rows a condition counts), a secret or personal column and a private table are refused, and a run reads it from the row with the lowest key, as a rule reads the connection. A run keeps only the columns of the record as it was that its rule reads, never a secret one, and lets go of them when its job gives up. A co-lead of somebody's own team is no longer told as their lead.
- 4a587ff: A table whose rows take a resource for a whole day (`occupies` with `day`) can now name the last day too. With `until`, a row takes every day from its `day` to its `until`, both counted, and an empty `until` means it has no end. No two counted rows of one resource may share a day, so a person cannot have two covers that overlap, and a cover "until further notice" blocks every later one. The overlap is refused with `BOOKING_TAKEN`, and an `until` before its `day` with `BOOKING_OUT_OF_RANGE`. Needs Adminium 0.3.28.
- e54570c: An app can now shape its own section of the sidebar, and say where its records open. A page with `"offRail": true` in its `nav` is kept off the sidebar: it still opens by its address and is still found by search, the command palette and the assistant, for whoever may view it. `navLinks` adds entries that are not pages: a screen of the app's staff side, the dashboard's Automations or Emails showing only what the app brought (`/automations?app=<key>`, `/email-templates?app=<key>`), or the app's own settings. Each is listed only to somebody who can open it. And `records` on the staff side says where a table's record opens there (`{ "deals": "/deals/{id}" }`): a notice, the button of its email and a search hit then open the app's own screen for somebody whose role opens the staff side, and the dashboard's record page for everybody else. Somebody who is signed out is sent to sign in and brought back. A rule's notice email now carries a full address (the mapped staff host, else the server's public address) where it used to carry a bare path. The address sign-in hands back to is checked more strictly: a path of the same address only, and never `/\host`. All three words need Adminium 0.3.28.
- c29f6e6: An app's console and its e-mails say more, in the reader's language and money:
  
  - An app's e-mail may name the person a staff column names: `{{visit.rep_id.name}}`, `{{was.rep_id.name}}` and `{{row.rep_id.name}}` are that person's name as the people list gives it, and nothing else of them. Somebody suspended, only invited or removed reads empty.
  - A dashboard card may belong to a part of its app (`"module"` on its layout entry): it is not drawn while that part is off, and a layout saved meanwhile keeps it. An install that leaves a part out leaves out its cards, and any card over one of its tables, so the page stays whole.
  - A table card's column headings may come in other languages (`columns[].labels`).
  - A page link may open one screen of the app's own staff side: `"@staff/approvals"`. The path stays inside the side.
  - A column an app declares as money (`"semantic": "money"`, a `money` column or `"scale": "currency"`) is money on a board's headings and cards and in a chart's "Show data" table, whatever it is called; a chart's table writes a sum of any money column in the card's currency.
  - Several changes of one row within one second (MySQL keeps whole seconds) are each their own run of a rule, as on the other engines; the oldest of three quick stage moves is no longer lost.
- c29f6e6: A column may now hold files a signed-in person uploads for it: `"rules": { "file": { "accept": ["png"], "maxBytes": 524288 } }` on a text column keeps one (a customer's signature), and with `"maxCount": 6` on a json column a list (a job's photos). The upload takes only the column's kinds and size, judged by the file's bytes, and keeps a picture without the place it was taken or the device. A save may name only a file its writer uploaded and no record holds yet: another record's file, a colleague's upload, or a picture sent unclean through another door is refused `422` (`file-not-here`, `file-type`, `file-too-large`, `too-many-files`), and an import, a rule or the public API names none. A file a record keeps is read with the record and changed only through it (`409 FILE_HELD` on the file routes). The kit gains a signature pad (`signature`) and a photo field (`photos`) for an app's own screens, and somebody whose role opens only an app's screens may now upload, read back and throw away such files. A create sent again under its retry key is now answered with the row the first made before anything of it is judged or hooked again.
- 643da19: A total that takes the newest row's value (`rollup.latest`) holds the column that keeps the row's key to the type of that key, in the manifest check and on the server, and says so when the child table has no key of one column. The people picker (`GET /people`) searches by name in the query itself and answers the first by name, so an old account is no longer pushed out by newer ones whose address happens to match. A warning that an app's table stops being private is matched by the app's own table, not by a table of the same name in another schema.
- 96d2faf: The import wizard takes rows pasted from a spreadsheet (tabs, semicolons, with or without a row of names), matches lines on a column so a row that is already in the table is left as it is (`skip`) or updated, and shows what will happen to each line before it runs: new, already here, or refused with its reason (`GET /imports/:id/preview`). For somebody held to some rows, a line that matches a row they do not reach is refused as `ALREADY_EXISTS` rather than failing in the database. The kit's `ImportWizard` gains `matchOn`.
- 723027b: A foreign key may now name only a row that meets some conditions: `"rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } }` keeps a quote line to price-list lines still offered. A new row, or a change that moves the link, naming a row that does not meet them is refused `422` with the field's code `not-allowed`, for everybody and on every door (a form, a bulk edit, an action, an automation, an import, the public API); a row already naming one retired since keeps it while its other columns change. An operator can set the same rule in Studio. Studio's save also keeps the staff, mention, place and area rules an app installs with their own column again: before, a save on a connection holding them was refused.
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.
- 64ab81f: An app can be made of parts its owner switches on and off (`modules`, with `"module"` on a table, a page, a rule, a document, an email producer and a public entry, and `"modules"` on a role). A part that is off has no pages, starts no rule, draws no document, queues no email, closes its public entries, and its roles hold nothing on its tables; its records stay, a role of another part that is granted them goes on reading them, and nobody writes them. The app's settings page has a **Parts** card whose switches ask first (off lists what is open in the part; on says nothing is caught up), and the install check has a tick per part. A part built on an add-on the app only suggests is left out of an install without that add-on and put in when the add-on is connected, so such a table no longer makes its add-on required. A role's name can be given in several languages (`names`). An app that shows maps (`"maps": true`) makes its install ask, once for the whole install, whether maps are shown.
- 68829fc: The console's people screens and two switches a person keeps on their notification settings.
  
  - **People and Teams.** The user list is called People, and has a Teams column (which teams each person is in, and which they lead). Teams is a page of its own beside it: a table of each team, its lead and its members, and a side sheet that holds a team's name, members and leads as a draft until "Save team".
  - **Suspend asks "Hand their rows to…"**, as Remove does: the rows are listed by table, and the person who takes them is named in the same call that suspends, so a refused suspension moves nothing. "Nobody for now" leaves them where they are; a suspended person's row has "Hand on rows" for later.
  - **Which rows a role reaches** speaks in the design's sentences ("Only rows of Deals where Owner is this person.") with the three choices "All rows · Their team's · Their own". A table reached through its parent is described like any other, not as "Follows".
  - **Quiet hours and Summaries are two cards**, each with a switch the server keeps (`quietOn`, `summariesOn` on `/api/v1/me/notification-schedule`, migration 0059). Quiet hours switched off hold nothing and keep their hours; summaries switched off are "not me": no rule makes this person one, a summary already waiting is not sent, and their day and time are kept. A summary they ask for themselves is still sent. A write that leaves a switch out leaves it as it was. The cards say that quiet hours hold only the e-mail.
  - The words of `/account` and `/account/preferences` now load with those screens, not with the first paint, which makes room for the rail's two new entries.
- 3a89ed0: A move may have a last day: `requires.notPast` names a date column of the row, and the move is refused for every writer once that day has passed where the business is (`409` `STATE_DATE_PASSED`, told to a customer as `PUBLIC_TOO_LATE`). An app may add it to a move of a table built on an add-on's shape, so a quote is accepted or declined no later than its `valid_until`, by staff as much as by the customer. A public entry may ask for a column only with some values of another (`requiresWhen`): the name typed with an Accept, and never with a Decline. A share link's key every entry of which belongs to a part is left out, and made, with that part.
- 4a587ff: A message about a row can now be answered to the person who owns the row. An outbox producer, and a rule's email step, may say `"replyTo": { "staff": "owner_id" }`: the message then carries, as its Reply-To, the sign-in address of the staff member that column names, looked up when the message goes. Both may name a staff column one link away (`deal_id.owner_id`, the owner of a quote's deal). With nobody there (an empty column, or a person who is removed, suspended, only invited or a sample person) an outbox message falls back to the house's own Reply-To if it has one, and the message is sent either way. Only a staff column can be named, never an address. Needs Adminium 0.3.28.
- d50a6e3: Five words for a rule, each needing Adminium 0.3.28. A relative condition of a scan or a condition step may read its amount from the app's settings row: `"right": { "amount": 7, "unit": "days", "setting": { "table": "settings", "column": "nudge_quiet_days" } }` reads the number at each tick, and keeps 7 while the setting holds none. A notice may go to the lead of the person a staff column names, never to that person: `"to": { "column": "asked_by_id", "lead": true, "else": { "roles": ["admin"] } }` tells whoever leads a team she is in and can open the record, and the `else` roles when there is nobody. A rule run by a change reads its record as it was before it, `{{was.<column>}}`, in a notice, in a value it writes and in its e-mail; the row as it was is never shown in Workflow Logs and is dropped when the run ends. `{{<staff column>.name}}` is the name of the person a staff column names. A rule's e-mail to a person may carry `{{recordUrl}}`, the record's address, given only to somebody who can open it.
- f6ad6ad: An app's sample rows can take numbers in a series of the app's own. A gapless `sequence` marked `"sample": true` is given by each sample row, with the text written from it (`"code_seq": 7, "code": "J-07"`), and the next real row follows the largest; it is refused on a table built on an add-on's document, whose numbers stay off limits to a sample. Needs Adminium 0.3.28. A text column that links into an add-on whose keys are numbers now answers a value that could never be a key with "not found" on every engine, where Postgres answered with a database error.
- 38a6381: A role's read, update or delete of a table may name several reaches, any one of them enough: an account manager reads every won deal, and an open deal only while he is listed on it (`"rows": { "read": [{ "reach": "all", "while": { "column": "state", "in": ["won"] } }, { "reach": "own" }] }`). Each reach is its own whole test, as two roles' are. A listing a table is read `through` may count only while a column of it holds some values, or is empty (`"while": { "column": "ended_on", "isNull": true }`): a member row whose end is filled in lists nobody, at once, on every read, and a dashboard figure kept for a moment is dropped when the listing changes. A row hung under its parent (a deal's comment) is hung only under a parent the writer's own reach of that table reaches: the account manager comments on a deal he is on, and on no other won deal he reads (403, reason `parent-not-theirs`). The role editor shows several reaches in words, keeps them through a save, and says when a listing counts. Both words need Adminium 0.3.28.
- e54570c: A summary's section can read the rows of the people its reader leads (`"reach": "team"`), add columns up over every row (`sum`), list a line a person (`"by": "owner"`) and measure a sum against a target (`target`). Each is read as the person the summary is for, when it is sent: a figure their role cannot answer is left out, never zero. A summary says when its figures were read; a signed-in person can ask for their own with `POST /api/v1/me/summaries/{ruleId}/send`, three times an hour; and a summary job can no longer be queued by hand. Needs Adminium 0.3.28.
- 10ecd5c: A rule can tell the people a table lists against its record: `"to": { "listed": "deal_members" }` on a notice, `"to": { "kind": "listed", "table": "deal_members" }` on an e-mail (one each), from an app's manifest or the rule editor. Only those listed who can sign in and open the record when the step runs are told; a suspended or sample person, somebody whose role does not reach the row, and a cover outside its dates are passed over. The install check's Parts card now draws a part that waits for an add-on under that add-on, names the roles the ticks leave with nothing to open, and says what the install will make (tables, roles, rules) worked out from the ticks; the app page's Parts card draws its parts under their add-ons and names the roles left with nothing.
- 64ab81f: Rules can tell the person a record belongs to: a notice or an email to a staff column of the record (or of a row it links to), once for each spell a row meets the conditions, a summary for each person of their own rows, and a row one step makes read by the steps after it. Each person can set quiet hours and when their summaries are sent; an urgent notice is not held.
- 1408627: "Their own rows" now says by which way. The columns that decide whose a row is are changed only by somebody the stored row names in one of them, or who leads that person: a helper listed on a row, a cover, or the owner of its parent works on the row and can no longer take it or give it away (403, `not-theirs-to-give`), the hand-over button included. A role's row reach gains `by`: of the rows the person reaches, only the ones a staff column of the table names them in, so an app can let everybody on a deal read its notes and each change only their own. The Rows dialog shows the narrowing and keeps it.

## 0.3.27

## 0.3.26

### Patch Changes

- c211312: An app can have a phone app for its customers: a third side, `mobile`, an Expo (React Native) project in `apps/<key>/mobile/`. `adminium app new <key> --mobile` writes one, and the Designer's "what to build" menu has **Mobile**. Adding one installs Expo's packages (about 350 MB), and a person is asked first; `adminium app approve-build` gives that yes for a phone side that came from elsewhere.
  
  In the Designer the preview has a **Phone app** side: the app in a phone's frame, built for the web by Expo. **Open on a phone** shows a code that a phone with Expo Go, on the same network, scans to run the real app against this computer's data. Nothing is sent to anyone else, and the Designer itself stays on this computer. A phone side is a preview of a project being designed or developed: `adminium start`, a packed app and an installed app never serve it.
  
  An app with a phone side gets an **app key** (`adm_app_…`) beside its customer key when it is installed. It reaches what the customer key reaches, needs no `Origin`, and is refused from a browser. Studio's API keys page lists it as "PHONE APP"; an update that adds a phone side asks before making it. A server key is now also refused when a request carries `Sec-Fetch-Dest`.
  
  New skill for coding agents: `adminium-mobile`.

## 0.3.25

### Patch Changes

- The desktop app builds apps. It opens on a first screen with four choices: build an app by describing it (Adminium Designer on your own computer, with the Node, npm and, when you ask for it, the git it needs carried by the app), open a folder that holds a project, connect to another Adminium, or use your own database as before. A project is a folder: its apps, its data and its key. A folder somebody sent you is opened only after you agree to run it, and the app says what it found in it: its data, its key, the accounts it came with, an older Adminium, missing packages.
  
  A project is built or shared, never both. Shared, it is on your network with the Designer off: the app shows the addresses and a QR code, keeps the port, and keeps the computer awake. Before the first share you choose an email address and a password, which other devices sign in with. On your own computer the app goes on signing you in as the project's owner. A shared project answers only to your computer's own names and addresses on its port, and refuses any other.
  
  Model keys you add in the app are kept by the app, in the system's key store where there is one, and never written into a project. "Export this project" makes one ZIP, with the data and the key or with the apps only.
  
  The Windows installer carries the same app and is not code-signed.

## 0.3.24

### Patch Changes

- bd16293: The assistant has a button on an app's own staff screens, opened by themselves at `/apps/<key>/staff/` or on a domain attached to that side. A signed-in person whose role may use the assistant gets it in the bottom corner; the first press opens the same panel as in the dashboard, as the general assistant with the app named. It is the same assistant: the same permission, the same limits on what a role reads, the same switches, allowance and confirmation.
  
  The customer side of an app never has it. Nobody signed out sees it. Inside the dashboard, where an app's staff screens are framed, the dashboard's own button serves.
  
  Settings → AI has a switch, "On your apps' staff addresses", on by default: off keeps the assistant in the dashboard without touching roles.
  
  A person whose roles are all screens-only reaches the assistant only when an administrator has given their role the assistant permission (no role has it by default, and an app's manifest cannot grant it). They can ask about their app's data and where things are done; the conversations of the dashboard's document pages are not opened for them.
  
  A file of the dashboard's build that does not exist now answers 404 instead of the dashboard's page.
- 20daf20: You can speak to the assistant. With Settings → AI → Voice → "Speak to the assistant" switched on (off on a new workspace), the panel's field has a microphone: press, speak, press again or Escape, and the words are written into the field for you to check and send. Nothing is sent by voice alone. A recording stops by itself at two minutes.
  
  With OpenAI, or a compatible server that has a transcription route, the provider writes the words down: the recording goes through your server to it and is kept nowhere, and the audit log says who dictated and for how long, never what. With a provider that does not transcribe, the browser's own speech service does it where the browser has one, and the server never hears it. Where neither works there is no microphone. The first press says where your voice goes.
  
  A workspace sets how many minutes a person may dictate in a day (30 by default), counted from what the server received.
  
  The desktop app allows the microphone, for audio only and only while the switch is on; every other browser permission stays denied.

## 0.3.23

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

## 0.3.21

## 0.3.20

## 0.3.19

### Patch Changes

- b98ea0a: Four things an app that builds on an add-on needed.
  
  - A link into an add-on's table may take its default from the app's settings row, when the settings column links into the same table (`rules.default` beside `rules.addOnLink`). The default is left empty, and no save is refused, while the add-on is not connected.
  - A role's limit may say which rows its update reaches, by what a column holds now (`writableFrom`): a clinician moves a visit along until it is seen, and cannot take a seen visit back. Judged on the stored row, through every way of changing a record.
  - Someone who opens only their app's screens can ask the stock words of an add-on connected to that app ("3 left", the batch about to expire).
  - An app's sample may hold the rows that link its records to an add-on's ("this visit type offers the flu kit"), and they are removed with the app's sample. What an add-on's ledger counts is still the add-on's to write.
  
  A manifest that uses the first two sets `minAdminiumVersion` to 0.3.19 or later.
- 66727ff: An add-on's ledger can bring a row in under a code it already has: a code rule that says `givenByLedger: true` lets the add-on's own answer give the code on a row it adds (an older gift card, moved in under the code its holder has always had). The code is kept when it is the rule's prefix and 4 to 16 capital letters and digits and no other row has it; with none given Adminium makes one as before; a change never writes a code, and no person's save gains anything. A row such an answer adds may also start in a state that only a planned move reaches from the first state. On a server with few tables a price rule's "make them for me" was refused because a link Adminium had only guessed from a column's name counted as a real one; it no longer does. A price rule that cannot be stored is now refused before any column or table is made for it, in the review and in the save; it used to add them first.

## 0.3.18

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.

## 0.3.18-rc.0

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- e27492d: An add-on may keep tables of its own. It is installed the way an app is: its tables under its own prefix in one database, its pages in a section of the sidebar, its roles, lists, starting rows, emails and sample data, with a check that shows all of it first. It can be updated and removed from Studio, and removing it keeps its tables unless you ask otherwise. Its public entries are served through the key of an app that names it, only once someone who may manage API keys allows it, and leave that key the moment the add-on is switched off for the app. A row can be opened by its own code. `adminium app check` reads the same vocabulary.
- 2293c47: A table's rows can post into a ledger an add-on keeps — stock, the money on a gift card — in the same save. A rule on the table (`postings`) says when a row is held, taken and given back; when a save reaches one of those moments Adminium asks the add-on's own code which rows to write, checks the answer and writes them with the row, or saves nothing. An order's lines post with their order. While something of a row is held, what the rule read of it cannot change and the row cannot be deleted until it is put back. A hold ends at the time its row says, by the minute job. Ways of writing many rows at once (a bulk edit, an undo, an import of changes) are refused by name when a row would post, and a list's bulk change is then sent row by row through `POST /data/:connection/:table/one-by-one`. A dry run answers what each ledger would say, without writing. When the add-on cannot be asked, a give-back always goes through, and a take only where the add-on says its rows may be taken unasked; what went through that way is recorded later. A workspace owner can draw rules of their own on any table, switch any rule off, and see how many rows hold something under each (`/ledgers/:addOn/:ledger/…`, `/connections/:id/tables/:table/postings/:posting`); those rules travel in the project's schema file. A capped balance can be let below zero by a yes/no on its own row (`capUnless`). A guest is told `PUBLIC_OUT_OF_STOCK` or `PUBLIC_CARD_REFUSED`; staff are told the reason in their own language. An add-on's deciding code is one script with no clock and no network, stopped at 250 ms, and runs only from a package the server can vouch for. A column can link a row to a row of an add-on's table with no foreign key (`addOnLink`): a value is refused while the add-on is not there for that app, and must name a row that exists while it is. A text column can be held to plain text on every way of writing it (`plainText`), and a column can keep a customer's key — a keyed hash of the address beside it, made by Adminium alone (`customerKey`).
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.

## 0.3.17

## 0.3.16

### Patch Changes

- d5f0dac: Adminium Designer: tokens end no turn. Past `designer.turnTokens` or `designer.sessionTokens` a red notice appears above the message box and a sound plays once; the work goes on, and Stop is the person's to press (the step limit still ends a turn). Stop now ends a copied app's own build half-way, and a turn stopped during its last build says "stopped", not a failed build. "Make it yours" names the copy's package after its new key and starts it with an empty `RELEASES.json`. Where a model cannot be added (a live server), the model picker no longer offers "Add a model".
- 8bb8392: One Install button for add-ons and apps, and the Designer can get an add-on itself.
  
  **A new install now asks adminium.dev for the two lists (add-ons and apps).** One request when the server starts and once a day, which tells adminium.dev the server's IP address, the time and its Adminium version. No add-on or app is named until a person presses Install. To switch it off: the switch on each page, or `ADMINIUM_NETWORK_FEATURES=off` (set before the first start, the request is never made). **A server upgraded from an earlier version is unchanged**: a list that was off stays off, and its page shows one button, "Show what is available".
  
  - Add-ons page: Install downloads the add-on and then shows what it adds, with Cancel and Install.
  - Apps page: Install downloads the app and opens one dialog (the database, what it adds, the add-ons it brings); "More choices" opens the full wizard. An add-on the app requires is downloaded by the dialog's own Install, and the dialog says so before it is pressed.
  - The Designer: when a request needs an add-on that is not on the server, a card asks, by the add-on's name and version, and a yes downloads and installs that version. Where the list is off, a first card says what switching it on sends and downloads nothing; the add-on's own card follows.
  - An add-ons page whose list is off no longer shows rows cached from an earlier refresh.

## 0.3.15

### Patch Changes

- bb75c32: Adminium Designer: "Start with an app" on its home page. A published app is installed as it is (Studio's own install, opened on that app) or made your own: its source copied into the project under a key and a name you give, renamed wherever the old key was written, and built with the app's own build once you approved the command's exact words (`adminium app approve-build`). And the Designer on a server people reach: off until the operator sets `ADMINIUM_DESIGNER=live` and a Super Admin switches it on in Settings → AI with their password; it has no preview there. The folder check now judges an app's public access as an install does. In a copied app the Designer asks before it changes a file the app's build runs, and it never writes a `build.json`. Switching the live Designer off stops the turn that is running, a wrong password at the switch and every answered card are in the audit log, and on a live server the Designer uses the models the server has. A model provider's redirect is never followed. A copied app's build cannot read a file outside the app's own folder, and is not run while a source file plainly names one; an unchanged copy is not built again, and a copy is taken only from the repositories of publishers Adminium vouches for.

## 0.3.14

### Patch Changes

- 3dc3c74: New: `adminium design` opens Adminium Designer in the browser, signed in, on this machine only. Outside a project it makes one first. The server runs in the same process, answers only to `127.0.0.1`, `localhost` and `[::1]` on its port, serves the preview of what is built on `localhost` (a different site, so the preview's code cannot act for the person), names its session cookie for its port, and signs in the owner it made with a one-use link carried after `#`. The owner has no password until `adminium owner set` gives one; `start` says so. The plain `npx @adminiumjs/adminium` flow now asks what to start with: describe an app, connect a database, or sample data. New permission `system:designer:use` (Super Admin only by default).
- 100163b: Adminium Designer, tuned on real models. A new app starts bare, named from what was asked. The Designer builds on an add-on's shape from the add-on's own manifest (`build_on_shape`), is sent back to check errors it left and told once about a table nobody can open, asks a model's server again after a passing failure, and asks for a screen's packages at the version this server knows. A turn may use 1,500,000 tokens and a session 15,000,000 (`designer.turnTokens`, `designer.sessionTokens`). A screen that stops with an error when it opens says so in the preview. The app's tests, and any file in `hooks/` or `actions/`, wait for the person's yes; an app's own screens are served only on the preview's address while the Designer runs; a connection test sends a saved key only to the address it was saved for; and the link `adminium design` prints is good for fifteen minutes.

## 0.3.13

### Patch Changes

- 0f34a65: `adminium dev` now watches the apps in your project. Save a file anywhere under `apps/` and the apps are checked and rebuilt, the running server installs a new app or applies the changed manifest in place, and an open screen of the app reloads. Nothing restarts. A screen built by `adminium dev` asks the server once a second whether its app was rebuilt (`@adminiumjs/adminium/side` does it for you; `onAppChanged` takes your own listener), which works on the customer side too, where nobody is signed in. A packed app makes no such request.
  
  Fixed: in a project, an installed app's own column rules were written into `schema/<database>.json`, which then refused to load ("origin: must be user or llm"), and applying a project's schema file deleted every installed app's rules on that database. An app's rules now stay out of the file and are left alone when it is applied.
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

## 0.3.12

## 0.3.11

### Patch Changes

- b07eb0c: The assistant finishes more of the turns it starts, on a local model above all.
  
  - **Ollama.** Every request states its context window (`num_ctx` 32,768) instead of inheriting Ollama's few thousand tokens, which dropped the start of a long prompt, the instructions, without an error; a chat request may take four minutes rather than one.
  - **Long turns.** A running job keeps its lock fresh while its handler is in flight, so a turn longer than the stale window is no longer claimed a second time mid-run. A turn whose process died is ended as failed instead of reading "running" for ever.
  - **Rounds.** A turn has enough rounds to spend every lookup it is allowed and still answer, and is told when its last round has come, so it writes with what it has.
  - **Tools.** The row and aggregate tools show worked filters and descriptors beside their grammar, take `where` as an object, and name a table by its connection's name in the steps and sources a person reads. The invoice contexts show one real starter in the real format.
  - **Replies.** A reply that ran to its end with unbalanced JSON is repaired as a parse error rather than retried as if it had run out of tokens.
  - **Saving.** A draft saves once: a second save of the same turn answers with the document the first one made, and the button reads "Saved". A result's sheet is drawn flush inside the assistant's card, and the header keeps its chips beside the title.

## 0.3.10

## 0.3.9

### Patch Changes

- Document mappings: a lines table can no longer be saved with none of its required columns chosen (the columns the table names outright are filled in for you; the rest read "Not filled" and are listed under "Still to fill"). "When a row changes" can now wait for one column, and for the value it becomes — "when status becomes paid" — so a later edit of the row no longer draws and emails the document a second time. A document that is drawn again keeps its number, as before; its email now says it replaces the copy sent earlier, and `GET /api/v1/documents` marks the earlier one `replaced: true`. Workspace settings links to Document mappings, which had no link anywhere.
- A yes/no column is read as `true` or `false` on every engine, on the staff API and the public API. MySQL and SQLite answered `1` and `0`, so a page that tested `=== true` read every yes as a no. On SQLite, where a yes/no is kept as a whole number, Adminium now knows which columns are answers: an app's `bool` columns are marked when it is installed or updated (a new column rule, `column.yesNo`), and so is a Yes / No column made in the table designer, which used to come back as a number box. An installed app gets the rule at its next update; until then its SQLite columns answer as before. If your own code compares such a value with `1` or `0`, compare it with `true` or `false`.

## 0.3.8

### Patch Changes

- 68fa21f: An app can keep a shared link's code from its staff: `code: { …, "hiddenFromStaff": true }`. A kitchen member could open any online order's link from the staff screens, read the diner's details until 30 days after pickup and cancel "as the diner". The code is now left out of every staff read — rows, exports, live updates and the history — for every role, Super Admin too, while the link still opens its order and the order's own emails still carry it to the diner.
- 35a8ef1: A date column can now be kept on either side of another date. `notAfter` takes `{ "column", "via"? }` as `notBefore` does, besides `"today"`: a hotel's credit for nights not stayed ends by its stay's departure. Either side may say `when` it holds (conditions on the row, as the write leaves it) and whether the same day is `strict`ly out, always or under conditions: a guest who left early is credited from the day after the arrival, a guest who never came from the arrival itself. A bound is judged again when a column its conditions read changes.
- 717f9ff: A price by the night can be a part of another row's: `perNight.of: { "via": "stay_id", "column": "room_total" }`. A hotel's credit for the nights a guest did not stay was priced at today's rates, so after a rate change it credited nights at a price the stay never paid. It now comes to what those nights cost the guest: today's price while the stay's rates are unchanged, scaled to what the stay was charged after they changed, and never more than it.
- 717f9ff: An app can give its public keys a budget of their own for its peak: `publicKeys.<key>.peak: { "reads", "writes" }`, from Adminium's own 3,000 reads and 300 writes a minute up to five times that, and `customer` may be named here for its peak alone — the guests' key is the one a show going on sale meets. Each visitor still gets a twelfth of it. The install writes it on the key (a new meta migration, 0048, adds the two columns), an update brings it in step, and the API keys page shows it beside the key.
- 0485530: An app's role can now limit what a new row it creates may be given, as it already could for a change: `limits.<table>.creatable` lists the columns, and `creatableValues` the values some of them may take. A kitchen tablet that may take phone orders could pick an order's channel, its customer, its link code and how it was paid; a door phone could give an order a code worth its whole price. Now a create outside the limit is refused `403` `COLUMN_FORBIDDEN` with `reason: "create-limit"` — on the create itself, each value of a repeat, a row added from a parent's form, the dry run, and an import (which may not bring in a column outside the limit). A value left empty, and the state column at its first state, always pass. The limit is kept through a save of the role in the permissions matrix.
- 0bd3941: A table no guest creates rows of can now keep a desk's retry key: mark a unique, nullable text column `retryKey: true`. A payment or a refund saved again after a reply that never came answers the one the first save made (`clientKey`, `replayed`), instead of recording the money twice. Before, a staff retry key needed a public create entry on the table.
- 35a8ef1: An app's state rules say a few more things. A late move may carry a `where`: only a move whose row meets it is judged, so a hotel's cancellation by the house is never marked late, even inside the window, and a late flag sent for it is dropped. An `onlyLater` entry may be `{ "column": "depart", "in": ["in_house"] }`: the date moves only later while the row is in one of those states, so a stay in the house cannot be shortened by a change of its departure while a booked one still can. A table may set off up to 8 effects (was 4), and an app may list up to 64 public entries (was 32).
- 5316108: A waitlist claim can release the places it took. With `reserved: { "states": ["returned"], "releaseTo": "released" }`, an offer claimed moves as many of its pool's returned tickets to `released` as places it takes, in the same write and under the same lock. Before, the returned tickets stayed kept after the claim: the public read the show as sold out while places were free, and the box office's count of places "back for the waitlist" was too high.

## 0.3.7

## 0.3.6

### Patch Changes

- 67ff162: An app's email can now wait for a feature and a setting at once: `gate: { feature, setting: { table, column } }` queues the message only while the feature is on (its add-ons attached) and that switch of the app's settings row is on. A restaurant's receipt is queued only while Invoices & Receipts is attached and the manager has receipts switched on. Each half is checked as it is when used alone, and the gates that name one thing behave as before. Like every gate, it is judged when the message is queued: a message already waiting still goes if the feature or the switch is turned off afterwards, and only its producer's `dropWhen` drops it.
  
  A move that takes back another (`undo: true`) now works out of a locked state. What it empties, its `clearOnBack` stamps and the new `clears` list of further columns it names (how a hand-over taken back was paid), is open to the table's lock for that move only, and only to be emptied. A manager taking back a picked-up order used to be refused with `RECORD_LOCKED`; now the order is ready and unpaid again, its hand-over stamps are empty and its held receipt is dropped. A value sent for a column the move empties is refused with `STATE_MOVE_REFUSED` (`details.clears`). The same columns changed on their own stay locked. `clears` is allowed only on an undo, and only for columns of the table that may be empty, named once, and that no other rule writes; a states rule saved in Studio is held to the same checks. A second move between the same two states is refused when either is an undo or names `clears`, since only the first listed is ever made. In Studio, these checks apply when a save changes a table's states: a states rule saved before this release is still accepted as it is, and is held to them once it is edited. The dashboard's Undo of a hand-over that filled such a column from empty makes the move back, and is offered only to a person who may make it. A take-back whose row was moved back and on again by someone else meanwhile is refused with `WRITE_CONFLICT` to be made again, rather than leaving the row unemptied.
- 8c60429: **On a MySQL meta store, a large app no longer stops every app being served.** Installing an app with a large manifest beside another app, such as Client Portal 0.2.1 beside Point of Sale, failed with 500 "Out of sort memory", and the install was left half done. From then on the apps and add-ons lists answered 500, and after a restart no installed app was served at all. MySQL's default sort buffer (256 KB) could not hold a manifest that size while it sorted the list. The lists now sort without carrying the manifests, in the same order as before, on every database, whatever the size of the apps.
  
  The dashboard itself had the same trouble: with one such app installed, every dashboard load answered 500 on a MySQL meta store. It now loads. So do the other lists that carry large records, which failed the same way once one record outgrew the buffer: the documents drawn for a record (a long statement), invoice and report templates with pictures in them, public access settings, workflow logs of a rule watching a table with large columns, the jobs list, and the job queue itself, which a single large email could stop.
  
  The assistant's sweep of sessions a browser left open had the same trouble on MySQL once a draft or conversation grew large, and now lists them the same way. It also no longer closes a session its person came back to while the sweep was running.
- 4b876d2: On MySQL, Adminium's own database now saves text longer than 64 KB. Its text columns held at most 65,535 bytes there, so four things failed with "Data too long for column" (or, on a MySQL server not in strict mode, were silently cut short): starting "Enrich with AI" for a database of more than about 25 tables, whose prompt is kept whole; saving the model's reply to it, pasted or received, when the reply is that long; saving a public endpoint whose definition is that long, for example with long default values; and installing or updating an app whose outbox is. These columns, and every other text column of the store, now hold any length, as on PostgreSQL and SQLite. An existing MySQL store is converted when the server starts, keeping every row. Each table is copied once, so that first start can take longer on a store with a long job or notification history.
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

### Patch Changes

- e262b2b: A webhook step's header value — the token an `Authorization` header carries — is now kept secret. It was stored exactly as typed, in a field named `headerValueEncrypted`, and every read of the rule — the rule list and the editor — carried it back. It is now sealed with AES-256-GCM under a key derived from `ADMINIUM_SECRET` when the rule is saved, and opened only when the request goes out; replies say whether a value is set (`headerValueSet`) and never what it is. The step editor gains the value field it was missing: a password field that shows dots when a value is saved, keeps the saved one when left empty, and replaces it when typed in. Clearing the header name drops the value, and so does pointing the step at another host without typing the value again, so that editing a rule cannot send its token somewhere else. A step that sends a header value must name its host: one filled in from a record's data is refused when the step runs. An API client sends a new value as `headerValue`; plain text sent in `headerValueEncrypted` by a client written before that is sealed the same way. Values stored in plain text before this release are sealed once when the server starts.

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
- 4d26196: Text holding the character U+0000 (often pasted in from another program, invisible on screen) is refused on every engine, from every door a row is written through: a form, a bulk edit, an import, an automation, project code and the public API. Postgres cannot store it, so a save there failed with a server error, while MySQL and SQLite kept a value no Postgres copy of the data could hold. Now it is refused before anything is sent to the database, in any column and anywhere in a JSON value, with the column named: `422` `VALIDATION_FAILED` with the field's code `invalid-character`, which the record form shows under the field, and an import reports the row. The same character in a request's path or query (an id, a search, a filter, a sort) was a server error on Postgres too, and read as something else on the other two: every API request is now refused `400` for it before anything reads it, naming the parameter (`PUBLIC_QUERY_REFUSED` with `params.parameter` on the public API). So is a request body bound for Adminium's own store (a person's name, a role, a setting, a page's title), which on a Postgres store was a server error too, naming the field; a row's values keep the column-named refusal above.
  
  A public create refused by a column's own rules now says which column and why, so a public form can mark the field instead of saying only that something was refused. `PUBLIC_WRITE_REFUSED` carries `params.column` and `params.reason` when the value was too long, not in the format the rule asks for, left empty, or held U+0000, in a column the entry lets the caller write; a change is told the same except for an empty column, and a batch adds the row's `index`. A value another row already holds, one pointing at a row that is not there, and one outside a list still name no column: those would tell a stranger what the table holds.
  
  A void invoice can let go of what it billed. A child a document's states lock may take `release: { "when": ["void"], "columns": ["time_entry_id"] }`, in a state no move leaves: while the invoice is void, its line may empty those columns and change nothing else, so the time or purchase can go on the next invoice. Before this a void invoice's line was locked for good, and so was the time it had billed. And a child may keep the row its link points at: `lockLinked: { "time_entry_id": ["hours", "date"] }` refuses a change to the time's hours while a line on an invoice that is not void bills it (`409` `RECORD_LOCKED` naming the column, on every door, an undo included), and the time's record page draws those fields read-only. A line written at the same moment as a change to the hours it copies is refused with `WRITE_CONFLICT`, to be made again, so it never bills hours the time no longer has. An app built on the Invoices & Receipts shape may add both on the columns it adds to the shape's lines.
  
  A number an email says is written in the digits of the language it is sent in, like the amounts and dates beside it: the days an invoice is late (`{{invoice.due_on.days_since}}`), the minutes a sign-in link or code works, the minutes a password reset link works, the days an invitation works, and the hours before a booking and the size of its party in a booking confirmation. An Arabic reminder read «متأخرة 47 يومًا» beside an amount in Arabic digits. English emails read exactly as before, and a code the reader types back stays in Latin digits.
  
  Someone whose roles open only an app's own screens was refused the rest of the API only when a request spelled `/api/` literally: `/%61pi/v1/roles` reached the same route past the check, answered by the route's own permission check instead. The check now goes by the route a request reaches, however it is spelled. A request body nested more than 64 levels deep is refused `400` unread.

## 0.3.3

### Patch Changes

- 69ba57d: The code a shared link opens a row with is shown to the staff who read its table, even when its name reads like a secret. A studio's `share_token` holds the handover link Adminium made to be sent, but a name with `token` in it was taken for a secret and left out of every answer, admins' included: the desk could not show or copy the link, and "Make a new link" answered without the new code. Now the install says the link's column is no secret, on a table the app made, so the list, the record, a new record and the new link's answer all carry it, and a new record gets its code when it is made. A `code` rule by itself shows nothing: a code column whose name reads like a secret, with no shared link and no `secret: false`, stays one, as every code rule written before this release does. A manifest column may say `secret: true` or `secret: false` to settle the guess Adminium makes from its name, as `personal` does for personal data, but an app shows a column only on a table its install made: on a table it reuses (your `users`, with its `api_token`), a rule that would show a secret or take a personal column's mask off is skipped, the check step says so, and only a Super Admin can show the column, in Studio. A secret you set in Studio wins over an app's word, and an app may add only `secret: true` to a column of an add-on's shape. A Studio save that stops any column being a secret needs Super Admin, as turning off a personal-data mask does, and so does using a project's schema file that would. The public side never shows a code unless an entry names it: an entry or a generated endpoint that names no columns leaves codes out, and no entry or endpoint of the table, anonymous or not, may show, filter, search or order by a shared link's code. The audit log and the automation logs keep `[code]` (or `[new code]`) where a code was, neither the assistant nor an AI-assist prompt's sampling ever reads one, and "Make a new link" answers with the new code only to someone who may read the table. A column renamed from a secret-looking name to a harmless one stays secret. No rule copies a secret, personal data or a shared link's code into a column where it is not kept the same way: a `copy`, a stamp that copies a column of its row, or a formula reading one, is refused in the manifest and in Studio, and skipped (saying why) by an install. A shared link's code is never copied at all. An automation on a deleted row acts on the row as it was, while its log keeps `[code]` and masked values as before.
- 1e00e94: A column can be required only for some values of another column of its row: `"requiredWhen": { "column": "kind", "in": ["away"] }` asks for `person_id` on an away event and not on one in the office. A create or an update that leaves the column empty while the other column holds one of the values is refused on every door (a form, a bulk edit, an import, an automation, an outbox's change) with 422 `VALIDATION_FAILED` and the code `required` on the column, and on the public API with its one refusal. Moving the other column to one of the values over an empty column is refused too. A create that leaves the other column out is judged by that column's database default. A yes is a yes in any spelling (`on`, `y`, ` true`, `1`), and on MySQL a text value is compared as MySQL compares it (`AWAY ` is `away`). An edit that changes neither column is not judged, so a row kept from before the rule can still be edited, in the record form too. Two people changing the same row at once cannot together leave it breaking the rule: the second write is refused. Studio refuses the rule beside `required`, on a column Adminium fills, or with a value the other column's own list does not have, as the manifest does, and a yes or a no for a number column on Postgres or MySQL. A number written to a number column there stays a number, whatever a rule lists. The record form marks the field required as soon as the other column holds one of the values, including a yes read back as `1`.

## 0.3.2

### Patch Changes

- ba84748: An app's staff screen can send values for the slots its app lets a request fill when it asks for a document, so a label sheet can print as many labels as the screen asks for: `POST /api/v1/apps/<key>/documents/render` takes `values`, by slot id, and a document entry in the manifest lists the slots a request may fill in `requestValues` (up to 8, each one it does not map). Only those are taken: a slot the entry does not list, one that reads a column, one the add-on fills itself (the date, the number, the currency), one that holds money, a percentage, an address or a date, one the document's own typed values fill, or a value the slot cannot hold is refused with 400 and names the slot, and nothing is drawn. An app that lists a slot its add-on keeps for itself is refused at install. A document drawn with values names the slots they filled, is never emailed on its own (someone settles it, as with a customer's own request), and a later print of the same row takes nothing from it. The same values give back the same document; different ones draw it again.

## 0.3.1

### Patch Changes

- d370990: An app can require or suggest add-ons: installing it installs or connects them first, an add-on an app needs cannot be removed or switched off, and an app's role may be given one add-on's settings.
- d332dda: A document's states hold on every write (moves, requirements, roles, locks, child rows, no-delete, dates that only move later); a payment's date may be bounded by today and by its invoice (`notAfter`, `notBefore`); an accepted document is sealed with a fingerprint; a hook may make its judgement part of the update (`expect`).
- d597a6f: An app's clients can list and draw the documents of their own rows — invoices, quotes and statements with a running balance — each printed with its number, its currency's decimals and the letterhead's tax number, payment details and footer.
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
- 94b24f9: An app's clients can sign in by an emailed link, open a row shared by a link's code, read rows only as far as their parent is theirs, and download their own private files; the public client gains the link, shared-link, file, documents and add-on settings calls.
- 4ca20c3: An app's table can be built on an add-on's shape: the install checks it against the installed add-on's pinned shape (409 SHAPE_MISMATCH naming the column), records which columns the shape owns, and the column inspector marks the shape's rules as set by the add-on and asks before one is switched off — after which it stays the operator's.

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

## 0.3.0-rc.4

### Patch Changes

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

## 0.3.0-rc.3

### Patch Changes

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

### Patch Changes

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

## 0.2.8

## 0.2.7

## 0.2.6

### Patch Changes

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
- 8fb86bf: **The Postgres migration lock survives a transaction pooler.** It is now
  `pg_try_advisory_xact_lock` taken inside one explicit transaction that the whole
  migration pass runs in, rather than `pg_advisory_lock` on a pinned session.
  
  The old shape was correct against a direct Postgres and silently useless behind
  pgbouncer — which is Neon's `-pooler` endpoint, Supabase's 6543 and Fly's
  pgbouncer, the connection string every one of those providers shows first.
  `db.connection()` pins the *client* connection; a transaction-mode pooler hands
  the *server* backend back at the end of every transaction, and every statement
  sent outside one is its own transaction. So the lock was held by a backend the
  next statement might not be on: `pg_try_advisory_lock` returned true for both
  booting replicas, each on its own backend, and the pass this lock exists to
  serialize ran twice, in silence — the failure the module's own header calls the
  classic `GET_LOCK` footgun, arriving through the pooler rather than through the
  pool. It also leaked: the backend holding the lock is not ours to close, so it
  stayed taken after we disconnected, and a later boot could find the key
  permanently held and time out against nobody.
  
  A transaction is exactly the unit a transaction-mode pooler pins a backend for,
  so the lock and the work it guards now stay together by construction, and the
  lock cannot outlive the transaction that took it. The lock key is unchanged on
  purpose: session and transaction advisory locks contend on the same lock object,
  so a rolling upgrade still serializes an old process against a new one.
  
  One consequence, and it is an improvement: on Postgres the pass is now one
  transaction rather than one per migration — what SQLite has always done — so a
  pass that fails half way leaves nothing behind instead of leaving the migrations
  before the failure applied.
  
  MySQL is unchanged and cannot be fixed the same way: `GET_LOCK` is
  session-scoped, there is no transaction-scoped equivalent, and no transactional
  DDL to hang one on. Behind a transaction-pooling proxy a MySQL meta store cannot
  serialize migrations; the meta-store guide now says so.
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

## 0.2.5

## 0.2.4

## 0.2.3

### Patch Changes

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

## 0.2.2

### Patch Changes

- c09848a: Say what `auth.require2fa` actually does. It is advisory, and its name is not.
  
  The setting reads as a perimeter — "Require TOTP for all users" — and the
  registry entry that defines it said nothing more than that. Two things read the
  flag in the entire product, both in `apps/server/src/routes/auth/handlers.ts`:
  
      needsTwoFactorSetup    -> twoFactorSetupRequired on the login reply
                                and on GET /auth/session
      disable2faHandler      -> ForbiddenError on POST /auth/2fa/disable
  
  The first is a signal, not a denial, and that part is deliberate: `/auth/2fa/
  enroll` and `/auth/2fa/activate` are both `requireAuth`, so refusing the session
  would leave a user with no door to enroll through. The second stops an enrolled
  account opting back out.
  
  Nothing else reads it. No preHandler blocks an un-enrolled principal, so any
  client that ignores the signal — anything that is not our own dashboard — keeps
  a full session and can call every route without enrolling. Our dashboard is in
  fact the only thing that would honour it, and today it does not: `twoFactorSetup
  Required` appears nowhere in `apps/dashboard/src`. API-key principals are outside
  the question structurally — `apps/server/src/plugins/auth.ts` resolves an
  `Authorization: Bearer adm_…` key and returns before a session exists, so no
  session-conditioned gate would reach them even if one were written.
  
  The flag is also `portable`, which the entry did not mention and which has teeth:
  `export/redaction.ts` derives the export allow-list from this registry, and the
  import service replays settings through `settingsRepo.set`, so a bundle can land
  `true` on an instance where nobody has TOTP enrolled. That is survivable only
  because the flag is not a perimeter — everyone can still log in, so an admin
  turns it back off at Settings → Security. Where no admin UI is reachable the
  floor is SQL, because there is no `adminium settings` subcommand (the CLI has
  eight commands and none of them writes a setting):
  
      DELETE FROM adminium_settings WHERE key = 'auth.require2fa';
  
  Deleting the row is enough — `repos/settings.ts` `get()` returns the registry
  default for a key with no row, and that default is `false`.
  
  Documentation only. No behaviour changes, and enforcement is deliberately not
  added here: a half-enforced control that reads as a perimeter is worse than one
  documented as partial, and closing the gap is a decision with a blast radius
  (every API client of an instance that has the flag on) rather than a patch.
- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- aabc4e1: Diagnose transaction-pooling (PgBouncer) Postgres endpoints. Adminium sets its
  session timeouts in the startup packet, which Neon `-pooler` hosts and Supabase's
  port-6543 pooler reject with a bare `08P01: unsupported startup parameter in
  options: statement_timeout`. That failure now maps to `UNSUPPORTED` with a hint
  naming the fix — use the direct/unpooled connection string — and the connect
  wizard shows the adapter's hint instead of the generic "verify the DSN" copy.
  
  Adapter remediation hints are now persisted alongside the driver message
  (`adminium_connections.last_error_hint`, migration `0013`), so a failing
  connection still explains itself on the Hub after a reload.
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

## 0.2.2-rc.0

### Patch Changes

- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- aabc4e1: Diagnose transaction-pooling (PgBouncer) Postgres endpoints. Adminium sets its
  session timeouts in the startup packet, which Neon `-pooler` hosts and Supabase's
  port-6543 pooler reject with a bare `08P01: unsupported startup parameter in
  options: statement_timeout`. That failure now maps to `UNSUPPORTED` with a hint
  naming the fix — use the direct/unpooled connection string — and the connect
  wizard shows the adapter's hint instead of the generic "verify the DSN" copy.
  
  Adapter remediation hints are now persisted alongside the driver message
  (`adminium_connections.last_error_hint`, migration `0013`), so a failing
  connection still explains itself on the Hub after a reload.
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

## 0.2.1

## 0.2.0

### Minor Changes

- 1d7c7b4: Parse Postgres `int8` as a JS number on the meta pool.

  `createPostgresMetaDb` documented that its pool must decode int8 as a number but shipped nothing that could satisfy it, so callers either forgot — every `ts` column arrived as a string and `GET /api/v1/bootstrap` failed against its own reply schema — or reached for a process-global `pg.types.setTypeParser`, which masked the callers that had. `postgresInt8AsNumber(pgModule)` is now exported next to the contract it satisfies: `new Pool({ …, types: postgresInt8AsNumber(pg) })`.

  Scoped to the one pool deliberately. The META schema pins `ts` to epoch milliseconds and `bigint` to values under 2^53, but the server reads the user's own tables through the same `pg` module and their `bigint` ids carry no such promise — a global parser there would be a data-integrity bug in waiting. Structurally typed over the module, so `@adminium/meta` still declares no driver dependency.

### Patch Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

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
