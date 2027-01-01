# @adminium/legal-kit

## 0.4.34

### Patch Changes

- The EU's harmonised notice on the legal guarantee of conformity (Implementing Regulation (EU) 2025/1960), which shops in the EU show before the order since 27 September 2026: `@adminiumjs/legal-kit/notice/<language>.svg` in all 24 official languages, exactly as the European Commission publishes it, with `noticeLanguageOf`, `noticeLink` and the words around it (`GUARANTEE_NOTICE`).

## 0.4.33

No changes in this release.

## 0.4.32

No changes in this release.

## 0.4.31

No changes in this release.

## 0.4.30

No changes in this release.

## 0.4.29

No changes in this release.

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

No changes in this release.

## 0.4.16

### Patch Changes

- 7d296a6: The Arabic buttons for withdrawing from a contract say "withdraw" now. They said "cancel the contract", which is another right with rules of its own.

## 0.4.15

No changes in this release.

## 0.4.14

### Patch Changes

- 3cc3339: A status page can ask for an answer. Whoever holds the link says yes or no to each line of an estimate, a cost plan or a proof, sees what it adds up to, and presses a button with the words a contract needs in their language. Adminium takes the answer only while everything the reader saw still stands, and keeps a record nobody else can write: what was agreed to, which version, when and how. A newer version, a second person or a day that has passed is said plainly. The page can also take a call request or a question, and link to the payment of what is due. Staff with the right note an answer given at the counter, on the phone or in a message.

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

### Patch Changes

- d4fc0db: Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
- b072fd6: A buyer withdraws from their own purchase online. A payable's `withdraw` (`payments.withdraw`) names the withdrawal table and its link, the days counted from a moment of the purchase, the purchase's columns with what is given back and kept (worked out by the app), the right given up (a digital course started at once) and the move. `POST /public/records/:ref/:id/withdraw` (`payments.withdraw()` in the public client) writes the withdrawal row, moves the purchase so its gate closes, and starts a refund of that amount on its online payment; refused as `PUBLIC_WITHDRAW_REFUSED` (`window`, `no-right`, `not-paid`, `already`), somebody else's purchase is not there, and a browser that names an amount is refused. The legal kit's withdrawal builders take the table's name, so an app's own `withdrawals` table no longer clashes with them. Needs Adminium 0.4.4.

## 0.4.3

### Patch Changes

- c03ef71: Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

### Patch Changes

- b03d23f: The legal kit has a start-now line for digital content (`EARLY_ACCESS_DIGITAL`, § 356(5) BGB) in its eight languages, beside the service line: the customer agrees to be given a recorded course or a download inside the 14 days, knowing the right of withdrawal ends once it starts.
- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.

## 0.4.0-rc.20

No changes in this release.

## 0.4.0-rc.19

No changes in this release.

## 0.4.0-rc.18

### Patch Changes

- b03d23f: The legal kit has a start-now line for digital content (`EARLY_ACCESS_DIGITAL`, § 356(5) BGB) in its eight languages, beside the service line: the customer agrees to be given a recorded course or a download inside the 14 days, knowing the right of withdrawal ends once it starts.

## 0.4.0-rc.17

No changes in this release.

## 0.4.0-rc.16

### Patch Changes

- a479ca0: An app may now show an accessibility statement among its legal texts (`legal.kinds` takes `accessibility`), as the European Accessibility Act asks of a business selling to consumers online. The owner writes it in Studio › Legal texts like the others, and is told while it is empty. The word needs Adminium 0.4.0-rc.16.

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

## 0.3.93-rc.1

## 0.3.93-rc.0

## 0.3.92

### Patch Changes

- cc14ddf: **The EU switch can start at no, the cancellation link column is named, and a mail can carry no withdrawal parts at all.** `euSettingsColumns(columns, { default: false })` makes the owner's switch not nullable with a default of no, so the EU parts stay off until the owner says yes (Client Portal and Sales CRM patched this by hand). `receiptLinkColumn()` carries the kit's own "Cancellation" label in the eight languages. `legalEmailParts(source, locale, { withdrawal: "none" })` gives only the terms, for a contract the right of withdrawal does not cover at all, such as a medical treatment.

## 0.3.91

### Patch Changes

- a0508b7: **The model withdrawal form's French and Traditional Chinese titles are the right ones, each language's full stop is exported, and the legal pages' names come from the main entry.** French reads "Modèle de formulaire de rétractation" (Annex I(B)); Traditional Chinese uses 範本, not 示範 (which also reads "demo"). `FULL_STOP[locale]` ends a `NO_WITHDRAWAL` line as a sentence ("。" in Chinese); the lines themselves stay without one. `labels()` is exported from `@adminiumjs/legal-kit` as well as from `/manifest`.

## 0.3.90

## 0.3.89

### Patch Changes

- 78fbf64: **An app can say what its legal texts still need, in Adminium's own words.** `legalNeedLines(needs, locale)` turns the needs Adminium reads out for an install into a heading, a line per missing text (legal notice, privacy notice, terms, withdrawal information), one when no business is named and one when earlier texts were not copied yet, and "Write them in Adminium: Studio › Legal texts.", in all eight languages: the words of Adminium's own Studio card, so an app's desk and Studio agree. `null` when nothing is needed.

## 0.3.88

### Patch Changes

- 990c5e5: **The legal kit words "How your contract is made" from an app's own facts.** Before an online order the shop must tell the customer the technical steps to the contract, whether it keeps the contract text and whether the customer can reach it, how to correct an entry, the languages and its codes of conduct (§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). `contractSteps(kind, locale, facts)` gives that block for ordering goods, booking a service, buying a gift card or a pack and accepting a quote, in the eight languages, with the kind's own button words. The app passes only facts: its checkout's steps (or none for the kit's), whether the text is kept, whether the confirmation e-mail carries it, the page where the customer finds it, the shop's languages and the owner's codes of conduct. A fact left out is not said, and `missing` names it. The block comes as plain words, as the small Markdown's blocks and as Markdown text, so an app draws it like a legal text.

## 0.3.87

### Patch Changes

- 3d3a602: **A shop outside the EU is no longer told it lacks EU-only legal texts.** The legal kit's EU switch (`eu_on`) is 1 while the EU parts show and empty while they do not, and Adminium read that empty value as "not said", so it counted the terms and withdrawal information as needed for a business with a country outside the EU. An empty value of a column Adminium works out itself (a formula, like `eu_on`) now reads as "off"; an empty yes/no the owner fills in still reads as "not said". No country set still shows the EU parts. The legal kit adds `euLegalSwitch()` for the manifest's `legal.eu` and `EU_SWITCH_FLOOR` (0.3.87).
- 50e9293: **The legal kit's e-mail parts can go only to an order with a version.** `legalEmailParts(source, locale, { onlyVersioned: true })` (and `legalEmailIntro`) send every block only to an order placed under a version of the legal texts, so an order taken before the shop kept its texts with Adminium gets none of them instead of a withdrawal heading over "not written yet". `versionSource()` now names that variable (`order.legal.version` for `versionSource('order.legal')`); a string names another one. Apps no longer edit the blocks by hand.

## 0.3.86

### Patch Changes

- a5d0aec: **A new MIT package, `@adminiumjs/legal-kit`: the EU consumer-law parts every app with a customer side shares.** Maker Shop and the Online Shop each carried their own copy of these, and the copies had already drifted. The package holds them once, in the eight languages the apps ship:
  
  - the EU model withdrawal form and the legal-guarantee words, the same as both apps carried;
  - the contract button's words per kind of contract ("Zahlungspflichtig bestellen", "Zahlungspflichtig buchen", "Angebot zahlungspflichtig annehmen", and their English "Order and pay", "Book and pay", "Accept and pay"), the two withdrawal buttons, a "no right of withdrawal" line for each exception (made to the customer's design, perishable, food, a stay, an event or a leisure booking on a set date), the request to start a service early, the information on how the contract is made, and the lines at the start of a checkout and above its button. Apps place these lines and never word them;
  - the small Markdown the legal texts are written in, read as text and never as HTML;
  - the EU switch: the parts show while the owner says yes, or while the business's country is in the EU or not set yet;
  - the withdrawal form's rules (at most 8 digits in the order number and 6 in "which items", so a receipt never quotes a phone number);
  - manifest builders for "Cancel a contract": the `withdrawals` table, its public entry (open on every customer surface, 2 a day per address, 3 an hour per visitor, 30 an hour per install), its name and address as a person's copies so a privacy request finds them, the receipt's producer (at most 50 receipts a day per install by default, which needs Adminium 0.3.86; `dailyCap: null` leaves the cap out for an older one) and its template (with no link in it), and the legal parts of an order e-mail.
  
  Every fixed line is product research, not legal advice, and waits for a legal review.

## 0.3.86-rc.0

### Patch Changes

- a5d0aec: **A new MIT package, `@adminiumjs/legal-kit`: the EU consumer-law parts every app with a customer side shares.** Maker Shop and the Online Shop each carried their own copy of these, and the copies had already drifted. The package holds them once, in the eight languages the apps ship:
  
  - the EU model withdrawal form and the legal-guarantee words, the same as both apps carried;
  - the contract button's words per kind of contract ("Zahlungspflichtig bestellen", "Zahlungspflichtig buchen", "Angebot zahlungspflichtig annehmen", and their English "Order and pay", "Book and pay", "Accept and pay"), the two withdrawal buttons, a "no right of withdrawal" line for each exception (made to the customer's design, perishable, food, a stay, an event or a leisure booking on a set date), the request to start a service early, the information on how the contract is made, and the lines at the start of a checkout and above its button. Apps place these lines and never word them;
  - the small Markdown the legal texts are written in, read as text and never as HTML;
  - the EU switch: the parts show while the owner says yes, or while the business's country is in the EU or not set yet;
  - the withdrawal form's rules (at most 8 digits in the order number and 6 in "which items", so a receipt never quotes a phone number);
  - manifest builders for "Cancel a contract": the `withdrawals` table, its public entry (open on every customer surface, 2 a day per address, 3 an hour per visitor, 30 an hour per install), its name and address as a person's copies so a privacy request finds them, the receipt's producer (at most 50 receipts a day per install by default, which needs Adminium 0.3.86; `dailyCap: null` leaves the cap out for an older one) and its template (with no link in it), and the legal parts of an order e-mail.
  
  Every fixed line is product research, not legal advice, and waits for a legal review.
