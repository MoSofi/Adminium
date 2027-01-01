# @adminiumjs/legal-kit

The EU consumer-law parts Adminium apps share, so every app builds its legal pages, its checkout lines and its
"Cancel a contract" door from one source. MIT. Pure data and functions: the drawing stays in each app.

Product research, not legal advice. Every fixed line here waits for a legal review and a native speaker's read.

| Import | What |
|---|---|
| `@adminiumjs/legal-kit` | the statutory texts, the locked checkout lines, the small Markdown, the EU switch, the withdrawal form's rules, the e-mails' legal words, the legal pages' names (`labels`, also on `/manifest`) |
| `@adminiumjs/legal-kit/manifest` | builders that return manifest fragments: the `withdrawals` table, its public entry, its privacy copies, the receipt's producer and template, the legal parts of an order e-mail, the EU settings columns |

Every text comes in the eight languages the apps ship: `en-US`, `de-DE`, `fr-FR`, `da-DK`, `cs-CZ`, `ar-EG`,
`zh-CN`, `zh-TW`.

## The texts the law fixes

- `MODEL_FORM`: the EU model withdrawal form (Directive 2011/83/EU, Annex I(B); Anlage 2 to Art. 246a § 1 EGBGB),
  in each official wording. Arabic and Chinese are translations and say so. `modelFormFor(locale, {name, address,
  email})` fills the trader's line.
- `GUARANTEE`: the legal-guarantee box's words (goods only).
- The EU's harmonised notice on the legal guarantee (goods only; Implementing Regulation (EU) 2025/1960), which has to be
  shown before the order since 27 September 2026: `@adminiumjs/legal-kit/notice/<language>.svg`, one file per official
  EU language, exactly as the Commission publishes it. `noticeLanguageOf(tag)` picks the file, `noticeLink(language)`
  is where its QR code leads (show it as a link beside the notice), `GUARANTEE_NOTICE` has the words around it. Show
  the whole notice, in colour, large enough to read; never recolour, crop or convert it. `GUARANTEE` does not replace it.
- `BUTTON_WORDS[locale][kind]`: the contract button (§ 312j(3) BGB) per kind: `order` ("Zahlungspflichtig
  bestellen" / "Order and pay"), `book` ("Zahlungspflichtig buchen" / "Book and pay"), `buy` (gift cards and
  packs), `acceptQuote` ("Angebot zahlungspflichtig annehmen" / "Accept and pay"), `acceptQuoteAndSign`, and
  `bookPrepaid` (plain "Book" for a visit already paid for), `orderWork` (work ordered from the lines somebody chose) and `approve` (agreeing to
  something free). Never with the amount in it.
- `WITHDRAWAL_BUTTONS`: "Vertrag widerrufen" and "Widerruf bestätigen" (§ 356a BGB).
- `NO_WITHDRAWAL[locale][reason]`: the line that says there is no right of withdrawal, one per exception of
  § 312g(2) BGB (made to the customer's design, perishable, food for a set time, a stay, an event or a leisure
  booking on a set date). `NO_WITHDRAWAL_BASIS` names the exception. The lines end with no full stop, so they fit a
  label or a list; to show one as a sentence, add `FULL_STOP[locale]` ("。" in Chinese, "." everywhere else).
- `EARLY_START_REQUEST`: the customer's request to start a service inside the 14 days (§ 356(5), § 357a(2) BGB).
- `EARLY_ACCESS_DIGITAL`: the customer's consent to be given digital content (a recorded course, a download)
  inside the 14 days, and that the right of withdrawal ends once it starts (§ 356(5) Nr. 1–2 BGB). The app picks
  this line or the service's by what it sells, and its confirmation e-mail repeats the line with the time.
- `contractSteps(kind, locale, facts)`: "How your contract is made", the Art. 246c EGBGB information, from the app's
  own facts (below). `ecommerceSteps(kind, locale, languages)` is the earlier, fixed wording: it says the
  confirmation e-mail carries the contract whatever the app does.
- `CHECKOUT_WORDS`: the start of a checkout (§ 312j(1) BGB: where we deliver, how you can pay) and the summary's
  heading above the button (§ 312j(2) BGB).

An app places these lines; it never words or translates them, and no skin can reach them.

## How your contract is made

Before the order, a shop tells the customer the technical steps to the contract, whether it keeps the contract text
and whether the customer can reach it, how to correct an entry, the languages the contract can be made in and the
codes of conduct it subscribes to (§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). `contractSteps(kind, locale, facts)`
words it for `order`, `book`, `buy`, `acceptQuote` and `acceptQuoteAndSign`; the app gives only facts:

```ts
import { contractSteps } from '@adminiumjs/legal-kit';

const block = contractSteps('order', 'de-DE', {
  steps: ['Warenkorb', 'Lieferung', 'Zahlung', 'Prüfen'], // the checkout's own, in the shopper's language; or none
  stored: true,                                         // the business keeps the contract text
  email: true,                                          // the confirmation carries it and the terms
  page: { name: 'Ihre Bestellungen', href: 'https://shop.example/orders' },
  languages: ['de-DE', 'en-US'],
  codes: [],                                            // none; or [{ name, href }]
});
block.title;    // "So kommt Ihr Vertrag zustande"
block.steps;    // […, "Klicken Sie auf „Zahlungspflichtig bestellen“. …", "Wir bestätigen Ihre Bestellung per E-Mail."]
block.blocks;   // the small Markdown's blocks, the page and the codes linked
block.markdown; // the same as text
block.missing;  // the points the facts left out: here none
```

A fact left out is not said, and `missing` names its point (`stored`, `access`, `languages`, `codes`). The press of the
button always names the kind's own button words. `stored: false` with a `page` throws, as do more than 12 steps and
`bookPrepaid`. A page or code links only an `https://` (or `http:`, `mailto:`, `tel:`) address. Draw it like a legal
text, in the app's own faces and outside every skin slot, before the order: the confirmation e-mail need not repeat it.

## The business's own texts

The legal notice, terms, privacy and withdrawal information are the business's own words, written in a small
Markdown: `parse(text)` gives blocks (headings, paragraphs, lists, links to web, e-mail and phone addresses only),
`sectionsOf(blocks, idPrefix)` numbers its parts. Nothing is ever read as HTML.

## The EU switch

`euOnFormula()` is the settings formula Adminium works out: the EU parts show while the owner says yes, or while
they said nothing and the business's country is in the EU **or not set yet**. `euOn(sellsEu, country)` is the same
rule for a browser. `EU_COUNTRIES` lists the 27 member states.

The formula answers 1 while the parts show and empty while they do not (empty, never 0, so an e-mail block shown
only with it is dropped). Name it as the manifest's `legal.eu` with `euLegalSwitch()` (`{ table: 'settings',
column: 'eu_on' }`): Adminium **0.3.87** or later (`EU_SWITCH_FLOOR`) reads the empty value of a column it works out
as "off", so a business outside the EU is not told it lacks the texts only the EU asks for (`legal.whenEu`). No
country set still shows the EU parts. An older Adminium reads empty as "not said" and counts those texts as needed:
an app that must run there names a column that answers 0 instead (`coalesce(eu_on, 0)`).

## "Cancel a contract"

```ts
import {
  receiptLinkColumn, receiptProducer, receiptTemplate, withdrawalPeopleCopies, withdrawalsTable, withdrawEntry,
} from '@adminiumjs/legal-kit/manifest';

tables.push(withdrawalsTable());                 // `withdrawals`, kept for the contract's time
messages.columns.push(receiptLinkColumn());      // the outbox's `withdrawal_id`
publicAccess.push(withdrawEntry());              // open on every surface, capped, no lookup
outbox.links.withdrawal = 'withdrawal_id';
outbox.producers.push(receiptProducer());        // the receipt, at once, to the address typed, 50 a day
emailTemplates.push(receiptTemplate({ key: 'myapp-withdrawal-receipt' }));
people[0].copies.push(...withdrawalPeopleCopies()); // a privacy request finds the declaration
```

- Nothing is looked up: every declaration gets the same answer and the same receipt.
- The order number takes at most 8 digits and "which items" at most 6, so neither carries a phone number into a
  receipt sent to any address typed (`WITHDRAW_FIELDS`, `checkWithdrawal` for the form's first step).
- The entry is capped at 2 a day per address, 3 an hour per visitor and 30 an hour per install (`WITHDRAW_CAPS`).
- The receipt carries no link, so a closed customer surface never stops it.
- At most 50 receipts a day per install (`RECEIPT_DAILY_CAP`): one past it is stored and waits, held, until staff
  release it; the customer is answered the same. `receiptProducer({ dailyCap: 200 })` sets another number (1 to
  10000). The cap needs Adminium **0.3.86** or later (`RECEIPT_CAP_FLOOR`: set `compatibility.minAdminiumVersion`
  to it) and an outbox status column that offers `held`. An app that must still install on an older Adminium
  passes `receiptProducer({ dailyCap: null })`, which leaves the cap out (the entry's caps above still bound it).

## The order e-mails

`legalEmailParts(source, locale, options)` gives the blocks a contract's confirmation carries below it: the terms,
and while the EU parts show either the withdrawal information and the model form, or the no-withdrawal line.
`source` says where the texts are read (`SETTINGS_SOURCE`, or `versionSource()` for the version the order
accepted); `legalEmailIntro()` is the "keep this e-mail" line under the heading.

`{ onlyVersioned: true }` sends every block only to an order placed under a version of the texts (`showWhen` on the
source's `version`, `order.legal.version` for `versionSource('order.legal')`; a string names another variable). An
order taken before the shop kept its texts with Adminium then gets none of them, rather than a withdrawal heading
over "not written yet".

`{ withdrawal: "none" }` is for a contract the right of withdrawal does not cover at all (a medical treatment):
the mail carries only the terms, with no withdrawal information, model form or exception line, and the intro
line drops its mention of withdrawal. The app says what it must in its own words.

## Another language

The kit's words are written in its eight languages (`LOCALES`), and there nobody may change them. A server that
offers another language may have them written there once, by a person who answers for them. Each word has an id,
its path in its set (`email.receipt.subject`, `visitBanner.acceptAll`); `KIT_WORD_SETS` lists the sets and
`KIT_ENGLISH` every word's English by id. `kitWordsIn(set, tag, written)` gives one set in a language: in one the
kit ships, its own words; in another, the English with the words written there laid over it, so a word nobody
wrote stays English. `visitNotice` and `visitBannerWords` take the same map.

## The EU switch

`euSettingsColumns()` gives the settings the owner's yes or no (`sells_eu`, nullable: an empty switch follows the
business's country) and `eu_on`, worked out from it. `euSettingsColumns(EU_COLUMNS, { default: false })` makes the
switch no until the owner says yes (not nullable, default no), for an app whose EU parts must stay off until then.

Adminium's guide: https://adminium.dev/
