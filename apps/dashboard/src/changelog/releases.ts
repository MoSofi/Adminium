// SPDX-License-Identifier: MIT
/**
 * The checked-in release feed behind `/changelog`.
 *
 * SOURCE CHOICE. The repo versions with changesets (`.changeset/config.json`,
 * `fixed: [["@adminium/*"]]`), which generates a per-package `CHANGELOG.md` at
 * `changeset version` time. Those files now exist, but they are per-package and
 * written for people reading a registry listing ("Updated dependencies"), not a
 * product changelog — so the feed stays hand-authored and checked in, Zod-
 * validated at import, and shaped so a future `CHANGELOG.md` parser can fill it
 * mechanically (`parseChangelogMarkdown() → Release[]`) without touching the
 * page. It is a data file, not an array inlined in a component — the page never
 * hardcodes copy.
 *
 * ONLY TAGGED RELEASES, AND NOT EVERY ONE. The feed must never run ahead of
 * the version the About screen reports (`apps/server/src/version.ts` →
 * apps/server/package.json). It once listed 0.2.0–0.5.0 before any of them
 * were cut, which made a fresh install look four releases stale to its own
 * operator. Add an entry only when its tag exists; small patch releases are
 * left out and their changes read in the per-package CHANGELOG.md.
 *
 * It is a `.ts` module rather than `.json` on purpose: this repo deliberately
 * avoids JSON imports (see `packages/i18n/scripts/gen-resources.mjs` — the TS
 * mirrors exist precisely so nothing needs JSON import attributes under
 * NodeNext + the browser bundler).
 *
 * TRANSLATION NOTE. Release notes are NOT localized, and that is deliberate:
 * they are a historical record of what shipped, written once at release time.
 * Localizing them would mean either shipping 8 stale translations or blocking
 * every release on a translation round-trip. The page CHROME (title, filters,
 * empty state) is fully localized; the entries stay in the language they were
 * written in — the same call GitHub, Stripe and Linear all make.
 */
import { z } from 'zod';

/**
 * The comp's tag taxonomy (`Changelog.dc.html`), preserved verbatim —
 * It is a keeper: "tag taxonomy New/Improved/Fixed/
 * Security w/ empty-release hiding".
 */
export const CHANGE_TAGS = ['New', 'Improved', 'Fixed', 'Security'] as const;
export type ChangeTag = (typeof CHANGE_TAGS)[number];

export const changeSchema = z.object({
  tag: z.enum(CHANGE_TAGS),
  text: z.string().min(1),
});

export const releaseSchema = z.object({
  /** Semver, displayed in the version gutter. */
  version: z.string().min(1),
  /** ISO-8601 date — rendered through the Intl layer, never pre-formatted. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected an ISO-8601 date (YYYY-MM-DD)'),
  title: z.string().min(1),
  summary: z.string().min(1),
  /**
   * What someone running Adminium has to do around this upgrade, shown above
   * the release's title. Its heading is data, like every other word in the feed.
   */
  notice: z.object({ title: z.string().min(1), items: z.array(z.string().min(1)).min(1) }).optional(),
  changes: z.array(changeSchema).min(1),
});

export type Change = z.infer<typeof changeSchema>;
export type Release = z.infer<typeof releaseSchema>;

/** Newest first — the page renders in array order. */
const RAW: unknown = [
  {
    version: '0.4.34',
    date: '2027-01-01',
    title: 'Payments after a change of currency',
    summary:
      'A membership goes on in the currency it was agreed in after you change yours, and its payments are written down. Invoices can carry the tax number from your app’s own settings.',
    notice: {
      title: 'If you changed your currency while memberships were running',
      items: [
        'Payments that were taken and not written down are listed under Payments → Activity with a button “Record it”. Mark one as checked instead if you have entered it by hand.',
        'If you gave a member a new plan or price after the change, look at what they were charged: the new number was asked for in their earlier currency.',
      ],
    },
    changes: [
      { tag: 'Fixed', text: 'Payments of a membership are written down after you change your currency. Members stay in the currency they joined with, and keep their price. For another plan or price they join again.' },
      { tag: 'Fixed', text: 'A payment that Adminium could not write down can be refunded under Payments.' },
      { tag: 'Fixed', text: 'What an app does by the clock, closing an unpaid order for example, no longer waits behind a long queue of mail.' },
      { tag: 'Improved', text: 'An app’s invoice can carry the tax number and VAT ID from the app’s own settings. A number typed in the invoice add-on still wins. Your app needs a version that can do it.' },
      { tag: 'New', text: 'The EU’s official notice on the legal guarantee, in all its languages, is ready for apps that sell goods in the EU. Each app shows it with its own next update.' },
      { tag: 'Improved', text: 'Regional settings warn you, before you change the currency, that open orders are asked for in the new one with the same number.' },
    ],
  },
  {
    version: '0.4.33',
    date: '2027-01-01',
    title: 'Credit notes with an original, and nothing issued that can’t be made',
    summary:
      'A credit note on a part of an invoice gets one original of its own, and an e-invoice’s XML is a file of its own. An invoice or credit note is not issued while its document can’t be made: you read what is missing first.',
    notice: {
      title: 'Look at this in your books',
      items: [
        'Since 0.4.22, an invoice marked “Reverse charge” or “Exempt” as a whole could be held back from the books. If you entered one by hand, leave it out in Accounting before you update. The others are looked at again within about an hour.',
        'If you keep corrections switched off in Accounting and have entered by hand what a customer got back between a deposit and the sale, mark it there as seen to before you update. Otherwise it goes to the books by itself, a second time.',
        'An invoice with a line that has a reason for no tax and still shows a tax rate may stand in your books with that line as a taxed sale without tax. The update does not change it: move the net amount of that line to the tax-free sales, and do the same in a credit note for that invoice.',
        'If you use Invoices & Receipts, look whether your business name stands in its settings. Without it, and with a workspace that is still called “Adminium”, papers may have gone out with “Adminium” as the seller. Type your name there, and look at the papers you have sent.',
        'An app you already have keeps its currency. If it differs from your database’s, look at it in the app’s settings.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Credit notes on a part of an invoice: one original with its own number, for whom the invoice was issued to, and kept as long. The books take it from the sales of the right tax rate. Your invoice add-on and your app each need a version that can do it.' },
      { tag: 'New', text: 'E-invoices: the XML is a file of its own. You can download it on the record, your customer can too, and it goes with the email. Originals made before this update have none.' },
      { tag: 'Improved', text: 'Issuing an invoice or a credit note is refused while its document can’t be made, with a list of what is missing. For one that was issued before and is held back, the empty fields it waits for can be filled in on the record.' },
      { tag: 'Improved', text: 'A total can work out the tax once for each rate, so three lines of 33.33 at 19 % come to a tax of 19.00 and not 18.99. An app gets this with its own next version.' },
      { tag: 'Improved', text: 'A new app that takes payments starts with your database’s currency instead of its own.' },
      { tag: 'Improved', text: 'The add-ons page shows each add-on’s logo.' },
      { tag: 'Fixed', text: 'An app’s invoice or receipt never names “Adminium” as the seller any more. Without a name in the add-on’s settings it carries the name and address from the app’s own settings or your Legal texts.' },
      { tag: 'Fixed', text: 'After an add-on’s update, the columns it newly works out were empty on older rows, “To order” in Inventory for example. They are filled right after an update now, and what earlier updates left empty is put right once, by itself.' },
      { tag: 'Fixed', text: 'Books: money given back between a deposit and the sale takes its part of the sale on the day of the sale, also with corrections switched off.' },
      { tag: 'Fixed', text: 'A save that is refused on a record’s page says why in its window.' },
      { tag: 'Fixed', text: 'A record with many related tables no longer makes the page wider than the screen.' },
      { tag: 'Fixed', text: 'Stock: somebody who may read it is told the exact figure and the batch again, also where Inventory keeps shelves they may not see.' },
    ],
  },
  {
    version: '0.4.32',
    date: '2026-12-31',
    title: 'Updates that say what they close, books that say the sums',
    summary:
      'Before you update an app, the dialog says what stops for visitors if you leave out its public access. The check in Accounting shows what an entry went with and what it is now.',
    notice: {
      title: 'What works differently after this update',
      items: [
        'Somebody who may not manage API keys can no longer update an app when something visitors use would close with it. The dialog says who can.',
      ],
    },
    changes: [
      { tag: 'New', text: 'For servers somebody operates for others: the operator can switch on short, anonymous error reports. They are off until then, and every report that was sent can be read word for word under Settings → Error reports.' },
      { tag: 'Improved', text: 'Apps: the update dialog says what closes for visitors without the new public access, a booking form for example. When a new version replaces everything visitors use, the box is ticked from the start.' },
      { tag: 'Improved', text: 'Accounting: an invoice or payment that was changed after it went to the books says what it went with and what it is now. Money with a day from before the start of the books shows its amount.' },
      { tag: 'Fixed', text: 'Apps without a signal: a save is shown as waiting only once the phone really holds it. Before, closing the page in that moment lost the save.' },
      { tag: 'Fixed', text: 'Help desk on MySQL: a ticket marked “Not spam” always gets its answer clocks back.' },
    ],
  },
  {
    version: '0.4.31',
    date: '2026-12-31',
    title: 'A site with a shape of its own',
    summary:
      'The menu of a site can stand at any side of the window and look like a label, a keypad or a remote control. Forms, pictures and rows of parts have new ways to stand on the page.',
    changes: [
      { tag: 'New', text: 'Sites: the menu can stand at the top, at either side or at the foot of the window, as a line, a list, keys or soft pads.' },
      { tag: 'New', text: 'Sites: a form can be boxes, lines to write on, one sentence with gaps, or tiles to pick from.' },
      { tag: 'New', text: 'Sites: a part can stay in view while the longer part beside it goes by, a row of parts can move past sideways, and a thing can drop into its place.' },
      { tag: 'New', text: 'Sites in languages written from the right: a section can keep its places beside a picture that can’t be turned over.' },
      { tag: 'Improved', text: 'Designer: the Style panel has all of it.' },
      { tag: 'Improved', text: 'Sites: a price, a time or a size that is a word of its own never breaks over two lines.' },
      { tag: 'Fixed', text: 'On MySQL, a choice with a letter beyond English (“A café”, “Größe”) can be saved, and an app’s sample data with one goes in. A server that is updated puts itself right.' },
      { tag: 'Fixed', text: 'A choice with a bracket in it (“Small (30 cm)”), and what comes after it in the list, can be saved.' },
      { tag: 'Fixed', text: 'Sites: light words on a picture that is held while the page scrolls stay readable for visitors whose device asks for less motion.' },
      { tag: 'Fixed', text: 'Sites: a film with full height, or behind its section, keeps its shape. A site that has one can look a little different after the update.' },
    ],
  },
  {
    version: '0.4.30',
    date: '2026-12-31',
    title: 'Money with an old day is named, and “sent” means sent',
    summary:
      'Accounting tells you when a payment is entered with a day from before your books began. A mail that never went no longer reads “sent”, and card readers keep nothing else waiting.',
    notice: {
      title: 'What works differently after this update',
      items: [
        'If you use Accounting, the check can name payments you haven’t seen there before: money with a day from before your books began. It is never booked by itself. Put in the day it really came, or mark it as seen.',
        'A rule on a schedule now skips a record that somebody changed before its run began, if it no longer matches. If two rules start at the same moment and the first changes what the second asks for, put both steps into one rule.',
        'A mail with an address that can’t be read, such as one with two “@”, now fails and goes to nobody. Before, it went to the other recipients and counted as sent.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Accounting: a payment, refund or credit note entered with a day from before the start of the books is named, and so is an old payment that is deleted or changed later.' },
      { tag: 'New', text: 'Accounting: something you put right in the books by hand is named once more if it is changed back here. After the update this can also name a few that you marked earlier.' },
      { tag: 'Improved', text: 'Automations: a rule on a schedule looks at each record again before it acts, so it no longer undoes what somebody changed in between.' },
      { tag: 'Fixed', text: 'App mails: a message whose email never went says that it failed, and why. Before, it could go on saying “sent”.' },
      { tag: 'Fixed', text: 'Payments: with amounts open on two card readers, sending to the books and to calendars no longer waits.' },
      { tag: 'Fixed', text: 'Documents: an add-on that answers with an error no longer stops an invoice from being issued. Its original is made later.' },
    ],
  },
  {
    version: '0.4.29',
    date: '2026-12-30',
    title: 'Refunds that never go out late, invoices that stay as they were',
    summary:
      'A refund or a card reader charge whose answer got lost is never repeated a day later. An invoice can have one original, kept as it was when you sent it.',
    notice: {
      title: 'What works differently after this update',
      items: [
        'A refund that couldn’t be sent, or whose answer got lost, no longer goes out by itself after 20 hours. The payment is marked: look at your payment service first, then press Refund.',
        'If you use a till with a card reader, update Point of Sale to 0.3.15 as well. Older tills don’t say it when a card may already have been charged.',
        'A choice left out in a form can now be refused, where a role or a page may use only certain values. A website of your own must send “channel” for Bookings and “state” for Clubs & Associations.',
        'If you set a keeping time for documents, a document now also loses what it said of a person when the time ends. Older ones are cleared in the first night, and that can’t be undone.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Documents: with an add-on that supports it, an invoice gets one original when you send it. It is kept as it was, and opens only to the person it was issued to.' },
      { tag: 'New', text: 'Documents: an app can say when a customer may open one, for example an invoice once the order is paid.' },
      { tag: 'New', text: 'Memberships: the money of a second subscription can be marked as checked. When the payment service refuses a refund, Adminium says so and asks again every day for ten days.' },
      { tag: 'Improved', text: 'Payments: a card reader charge without an answer says “No answer”, and nothing more is charged for it until somebody has looked. An amount given up comes off the reader for certain.' },
      { tag: 'Improved', text: 'A refund, a payment, a sign-in code or an import no longer waits behind a large mailing.' },
      { tag: 'Improved', text: 'Accounting: a refund whose sums for each tax rate don’t add up to its amount waits for you. A day you leave out keeps its figures of that moment.' },
      { tag: 'Improved', text: 'Personal data: a person’s download holds the documents made for them, also when the record belongs to somebody else today.' },
      { tag: 'Fixed', text: 'Payments: a payment written down just after its record was cancelled goes back by itself, and refund rows that stayed at “pending” are put right.' },
    ],
  },
  {
    version: '0.4.28',
    date: '2026-12-30',
    title: 'Two faults in paid memberships',
    summary:
      'A member’s own subscription could be taken for a second one made by accident, and be cancelled or refunded. Both faults are mended. They could happen since 0.4.0.',
    notice: {
      title: 'Look back if you take paid memberships online',
      items: [
        'You erased people who had a paid membership: look at your payment service for one former member whose payments were all refunded within moments of each other.',
        'You offer free trials without a card: look for a subscription that was cancelled, and refunded if it was paid, right after somebody joined from their trial. Tell them that they did nothing wrong, and invite them to join again.',
      ],
    },
    changes: [
      { tag: 'Fixed', text: 'Memberships: a former member whose personal data was erased no longer gets every payment back.' },
      { tag: 'Fixed', text: 'Memberships: joining from a free trial without a card no longer cancels the new subscription, with Stripe or GoCardless. A real second subscription is still stopped and refunded.' },
      { tag: 'Improved', text: 'Memberships: erasing a person closes the payment page they still have open.' },
    ],
  },
  {
    version: '0.4.27',
    date: '2026-12-30',
    title: 'A product that turns round',
    summary:
      'A picture on a site can be a short film: a box that folds itself as the page is scrolled, a bottle that turns with the pointer.',
    changes: [
      { tag: 'New', text: 'Sites: a picture can be a film, its frames in one sheet or several. It runs under the pointer, with the pointer from side to side, with the scroll or by itself, and it glides from frame to frame.' },
      { tag: 'New', text: 'Sites: a section can wait in the window while the page scrolls. A film in it runs over that time, and its parts can show one after another in the same place.' },
      { tag: 'Improved', text: 'Sites: an amount in a list stays on one line on narrow screens. A long word may say where it breaks.' },
      { tag: 'Fixed', text: 'Sites: a line that runs past no longer cuts the tails of its letters.' },
    ],
  },
  {
    version: '0.4.26',
    date: '2026-12-29',
    title: 'Sites that move',
    summary:
      'Pages made with Adminium’s sites can come alive: quietly, from ready-made choices in the Style tab, without a line of code.',
    changes: [
      { tag: 'New', text: 'Sites: a headline can appear word by word, and a picture can be uncovered, drift in its frame, grow to the full width or turn as the page is scrolled.' },
      { tag: 'New', text: 'Sites: something can float, breathe, sway or turn slowly at rest, move a little with the pointer, or come up from behind its neighbour. A line of words or pictures can run past without end.' },
      { tag: 'New', text: 'Sites: a picture can stand before the words of its section, and the header can lie over the first section of a page.' },
      { tag: 'New', text: 'Sites: a picture behind words can turn over in Arabic, so its empty side stays under the words.' },
      { tag: 'Improved', text: 'Sites: buttons, links and questions that open answer the pointer. Visitors whose device asks for less motion see the same page without any movement.' },
      { tag: 'Fixed', text: 'Sites: a heading in a light typeface is no longer made thicker by the browser. If one of your sites uses one, look at it after the update.' },
    ],
  },
  {
    version: '0.4.25',
    date: '2026-12-29',
    title: 'Refunds that failed later count right, and documents open only to their person',
    summary:
      'A refund that really happened is always written on its payment, and one that failed later no longer leaves the payment as refunded. A customer opens only the documents that were drawn for them.',
    notice: {
      title: 'If you typed in a payment to make up for a failed refund',
      items: [
        'If you typed in a payment by hand to make up for a refund that failed, void it, or the money counts twice: payments that wrongly went on saying “refunded” are put right by themselves after this update.',
        'Open Payments, look for failed refunds, and check the invoice, appointment, order or stay each one belongs to. We found this in Client Portal, Clinic Desk, Hotel Reservations, Online Shop, Online Ordering and Bookings.',
        'A customer may have to ask for an older receipt again, for example after many rows were changed at once. It comes under the same number, and you still see every document.',
      ],
    },
    changes: [
      { tag: 'Security', text: 'A document drawn while an invoice was still a draft, or before it was moved to another customer, could be opened by the customer it belongs to now. A customer gets only documents that were drawn for them. Asked for again, it is drawn anew under the same number.' },
      { tag: 'Fixed', text: 'A refund that really happened is always written on its payment, also past an app’s own limit or a closed ticket. Refunds that still say “not written yet” are written by themselves.' },
      { tag: 'Fixed', text: 'A refund that failed after it was done: the payment counts as paid again. In an app that keeps its own list of refunds, an old row may still say “pending”; Payments shows how it really stands.' },
      { tag: 'Improved', text: 'Before a refund is sent, the app’s limit is asked. Where nothing is left, nothing is sent, and you see what was paid, what went back and what still can.' },
      { tag: 'New', text: 'Accounting: an order can have more than one tax rate, once its app says so.' },
      { tag: 'Fixed', text: 'Accounting: a tax rate of 0 % by law is booked as a sale at 0 %, not as an exempt one.' },
      { tag: 'Improved', text: 'Accounting: a day that did not add up and was left out stays out. A later change of it waits until you say yes.' },
      { tag: 'Fixed', text: 'A column an app marks as hidden stays off lists, related rows, a record’s page and forms nobody designed.' },
      { tag: 'Fixed', text: 'A sign-out leaves nothing of a page kept for use without a signal on the phone.' },
    ],
  },
  {
    version: '0.4.24',
    date: '2026-12-29',
    title: 'What belongs to a person, and richer pages for your site',
    summary:
      'Searching, downloading and erasing a person’s data is more exact, and Adminium looks once for what add-ons still hold of people you removed. Sites get photographs behind words and larger headlines.',
    notice: {
      title: 'If you have handed out somebody’s data, or erased people',
      items: [
        'A download made before this version could hold something of somebody else’s, where one record names two people, such as a quote for one that another signs. It is worth another look.',
        'Documents made of the records of people you erased may still be in your documents list. Look through it for any of theirs.',
        'After the update, look under Privacy, “A person’s data”: what Adminium can’t decide for sure is listed there for you.',
      ],
    },
    changes: [
      { tag: 'Security', text: 'A person’s download holds only what is surely theirs. What can’t be told apart is listed in the search for you to look at, and is in no download.' },
      { tag: 'Fixed', text: 'The search for a person also finds documents that don’t show their e-mail address.' },
      { tag: 'Fixed', text: 'Add-ons that could not delete people’s details at the time may still hold some. Once they are updated, Adminium empties what is certainly of a removed person and lists the rest for you.' },
      { tag: 'Fixed', text: 'An app’s update that only changes who records a payment no longer switches online payments off. Before the update you see who may newly record payments.' },
      { tag: 'New', text: 'Sites: photographs behind the words of a section, columns of different widths, more picture shapes, larger headlines and a logo as a link. All of it is in the Style tab.' },
      { tag: 'New', text: 'Sites: price lists, rows and the choices of a form are shown in the visitor’s language.' },
      { tag: 'Improved', text: 'Accounting: an invoice whose customer was removed before it was sent waits for you and says why, instead of going out under “Erased person”.' },
      { tag: 'Improved', text: 'With MySQL or MariaDB, the log says so when Adminium starts in another time zone than before, and which setting puts the times right.' },
    ],
  },
  {
    version: '0.4.23',
    date: '2026-12-28',
    title: 'Gift cards in the books, and saves that no longer clash',
    summary:
      'Small mends for everybody, and two more parts of accounting. The accounting parts wait for new versions of your apps and add-ons, which come later.',
    changes: [
      { tag: 'Fixed', text: 'A form could be refused as changed by somebody else each time it was saved, though nobody had changed anything. It can be saved again.' },
      { tag: 'Fixed', text: 'A day sent together with a time and a time zone is stored as that day on every database.' },
      { tag: 'Improved', text: 'An add-on that is switched off and too old for its app can’t be switched on until it is updated: it could not delete the personal data the app now gives it. The app’s update says so before you start it.' },
      { tag: 'New', text: 'Accounting: gift cards that an add-on sells can go to the books, one entry a day. Each month shows whether the books owe as much on the cards as is left on them.' },
      { tag: 'New', text: 'Accounting: an app can ask you whether every payment is entered in it. If not, only the money that was entered goes to the books, and the rest is named beside the month.' },
      { tag: 'Improved', text: 'Accounting: a refund that is paid out later than it was asked for can be booked on the day it went.' },
      { tag: 'New', text: 'Demo mode: each app or site of a public demo can have an address of its own, and a visitor sees the same copy on all of them.' },
    ],
  },
  {
    version: '0.4.22',
    date: '2026-12-28',
    title: 'Accounting, the first part',
    summary:
      'What your apps sell and take in can go into your bookkeeping. This version is Adminium’s side of it: it needs an accounting add-on and a new version of your app, and both come later. Until then nothing changes for you.',
    changes: [
      { tag: 'New', text: 'A till’s or a shop’s day goes to the books as one entry, each invoice as an invoice, or a whole month as a file for your adviser. Every kind of entry has its own switch, and all are off at first.' },
      { tag: 'New', text: 'Compare a month with your books: what is missing goes with a later day or stands in a list, with the reason and what to do.' },
      { tag: 'New', text: 'The role “Bookkeeper” opens the accounting pages and nothing else of the dashboard.' },
      { tag: 'New', text: 'An app’s page in Studio leads to the looks the app itself brings: “Change the look”.' },
      { tag: 'Fixed', text: 'People removed before 0.4.20: texts worked out from their details, such as a short name, are worked out again once. Where it is not certain, Privacy lists the records and you decide.' },
      { tag: 'Fixed', text: 'West of UTC, a class in the evening can be saved again, and the timetable makes the missing ones by itself. Dates counted in days from a time begin on your own day.' },
      { tag: 'Fixed', text: 'Removing a member whose membership still runs goes on by itself if it was cut short. One that had given up is taken up again after the update.' },
      { tag: 'Fixed', text: 'Two pages can no longer be live at one address, whoever publishes, renames or changes many at once.' },
      { tag: 'Improved', text: 'If MySQL refuses a save because of its “binlog_format”, the message says which setting to change and where.' },
      { tag: 'Improved', text: 'The delete window names tables as people know them, and checking an app before an update is quicker on a large database.' },
      { tag: 'Improved', text: 'Links and bookmarks to the page of Invoices keep working when its next version gives that page a new address.' },
    ],
  },
  {
    version: '0.4.21',
    date: '2026-12-28',
    title: 'Demos to try looks and sites in',
    summary:
      'For people who run a public demo with demo mode: visitors can try the app’s skins, and one demo can hold several sites. Nothing changes where demo mode is off.',
    changes: [
      { tag: 'New', text: 'The Demo tab lets a visitor try each look and skin the server has for the app. Only their own browser wears it.' },
      { tag: 'New', text: 'One demo can hold several sites: a page lists them, and the Demo tab leads from one to the next.' },
      { tag: 'Fixed', text: 'In a demo, sites and forms open for visitors, and what a visitor sends is in their own copy when they sign in as staff.' },
      { tag: 'New', text: 'For developers: “adminium template pack --app” packs a template’s site as an app, to upload to an Adminium that already runs.' },
    ],
  },
  {
    version: '0.4.20',
    date: '2026-12-27',
    title: 'Every save says what it did',
    summary:
      'When several people save the same record at once, the log, Undo, emails and automations go by what each save really changed. Removing a person now also clears what was worked out from their details.',
    changes: [
      { tag: 'Fixed', text: 'The activity log, Undo, emails, automations and live screens could name an amount that somebody else had changed a moment before. Now each save tells exactly what it found and what it left.' },
      { tag: 'Fixed', text: 'Changing a record somebody else has just deleted says that it is gone, instead of answering as if it had worked.' },
      { tag: 'Fixed', text: 'After a person is removed, texts worked out from their details, such as a short name or an address in one line, are worked out again, so nothing of them stays there.' },
      { tag: 'Fixed', text: 'Forms whose lines also count towards another record can be saved by several people at once without “Someone else changed this at the same moment”.' },
      { tag: 'Fixed', text: 'A line that somebody else adds to a record while your form is being saved is kept, also when your change goes on to the record’s lines, such as a new price.' },
      { tag: 'Fixed', text: 'A site’s booking form is shown and its requests arrive in your table, the visual editor shows and adds the site’s pictures, and a skin you added from a file can be put on a shop in Studio › Add-ons.' },
      { tag: 'New', text: 'A person’s download holds their pictures and papers themselves, not only the names.' },
      { tag: 'New', text: 'An app can say which roles may record a payment by hand. Apps that say nothing work as before.' },
      { tag: 'Improved', text: 'When an app can’t be updated yet, the update window says why. An add-on you only downloaded no longer stops an update.' },
      { tag: 'Improved', text: 'Before somebody with a running membership is erased, the Privacy page says what goes at once and what stays until the membership has ended.' },
      { tag: 'Improved', text: 'In Studio on a phone, the page of your installed apps, its update window and the document mappings fit the screen.' },
    ],
  },
  {
    version: '0.4.19',
    date: '2026-12-27',
    title: 'Refunds and currencies, put right',
    summary:
      'A refund no longer starts by itself that was not due or that somebody should have decided on, and amounts are shown in the currency they were paid in. Please read what to look at.',
    notice: {
      title: 'If an app gives money back by itself, or no currency is set',
      items: [
        'These apps can give money back by themselves on a cancellation. Look at such refunds since 21 November 2026: under Payments → Activity they say “started by itself after a cancellation”.',
        'In Clinic Desk, Event Ticketing, Hotel Reservations and Online Ordering, look at who cancelled. If that person may not give refunds, the refund should have waited for somebody who may. The amount itself is right.',
        'In Bookings, look at late cancellations by customers: nothing was due for those. In Online Shop, only at gift orders that were sent and then cancelled. If you made a role of your own that may cancel but not give refunds, look at who cancelled in any of these apps.',
        'Your invoices and receipts showed “$” although you chose no currency? Then set it once, under Data connections → Regional settings. Until then their amounts are plain numbers, and printed gift cards still say “$”. A paper asked for again is made anew under the same number, so set it first.',
        'Otherwise there is nothing to do.',
      ],
    },
    changes: [
      { tag: 'Fixed', text: 'A refund could start by itself that was not due, or that somebody should have decided on first, when somebody saved a record at the same moment another person cancelled it, or put it on hold and cancelled it. The save took the cancellation for its own. Now each save goes only by what it did itself.' },
      { tag: 'Fixed', text: 'The thank-you page after an online payment could show the right amount in the wrong currency. The payment itself was right.' },
      { tag: 'Fixed', text: 'Invoices and receipts are in the currency the record is paid in. Where none is known they show plain numbers, never dollars by guess, and Adminium tells you where to set one.' },
      { tag: 'Fixed', text: 'A price that depends on a number, such as from 10 pieces, is picked by the number as it is saved, also when two people save at once.' },
      { tag: 'Fixed', text: 'Adding the sample data says what was added and what was not when only a part could be written. Adding it again beside records you kept works.' },
      { tag: 'Improved', text: 'Before somebody is erased, the Privacy page says what of theirs still runs, such as a class they are booked on, and what is left at the help desk.' },
      { tag: 'Improved', text: 'The Privacy and Add-ons pages name an app by its name. Rows saved while an add-on was off are worked out as soon as it is on again.' },
    ],
  },
  {
    version: '0.4.18',
    date: '2026-12-27',
    title: 'One language first, and a lighter start',
    summary:
      'A new server asks for its language first, starts lighter, and Languages on the Email templates page adds others.',
    changes: [
      { tag: 'New', text: 'Setup asks for the language first. The dashboard and the email templates start in it.' },
      { tag: 'New', text: 'Languages on the Email templates page adds the other languages Adminium ships its emails in, or takes one off the list. Templates you edited stay.' },
      { tag: 'Improved', text: 'A built-in email without a template in the reader’s language goes out in Adminium’s own text for that language.' },
      { tag: 'Improved', text: 'The Docker image brings a ready-made database, so a first start is quicker and needs less memory.' },
      { tag: 'Fixed', text: 'When two people saved at the same moment and one of the saves changed several records at once (a bulk edit, an import, an undo, a form with lines), an amount or a total could be stored wrong. If several people work here at once, look over amounts that seem off. Changing a quantity or price and saving works the amount out again.' },
      { tag: 'Fixed', text: 'If the server stopped right after a cancellation, the refund that should start by itself could be missing. After a crash in an earlier version, compare cancelled, paid records from around that time with your payment provider. From now on, the people who manage payments are asked to look.' },
      { tag: 'Fixed', text: 'On PostgreSQL and MySQL, a line moved to another record while its old form was being saved could be changed or deleted there. Now nothing is saved, and the form asks to be loaded again.' },
      { tag: 'Fixed', text: 'The Privacy page erases somebody who has requests at a support desk, and says what goes from there.' },
      { tag: 'Fixed', text: 'After too many tries, setup says to wait a minute instead of asking to check the connection.' },
    ],
  },
  {
    version: '0.4.17',
    date: '2026-12-26',
    title: 'Say exactly whose data you mean, and saves that keep up',
    summary:
      'The Privacy page answers with a list of people, and you tick who is meant. Saving many records at once is much faster. An add-on can put a shared tablet at the door and keep a page open without a signal, and switching one off no longer stops what it has nothing to do with.',
    notice: {
      title: 'If you use SQLite, or deploy with publicAccess in your config',
      items: [
        'SQLite: an automation that looks for a text with an underscore, such as “awaiting_transfer”, never started. It works now. One you made that never ran for this reason, and matches records today, is switched off once and you get a notice. Switch on what you still want: it then starts for every record that matches.',
        '“publicAccess: true” in adminium.config.ts is now the yes for the first install only. When a later version opens more, it waits, and the start log says how to allow it. Nothing that is open today closes.',
        'If you call the privacy part of the API yourself: the routes under /privacy/phone and /privacy/child are gone. Send “phone”, “address” or “people” to the ones under /privacy.',
        'Otherwise there is nothing to do.',
      ],
    },
    changes: [
      { tag: 'New', text: 'The Privacy page lists everybody an e-mail address or a phone number may mean, and a download or an erasure takes only the ones you tick. It also reaches what add-ons keep about a person, and says what was kept and why.' },
      { tag: 'Fixed', text: 'An erasure that is cut short goes on by itself, and stays on the page until it is finished.' },
      { tag: 'Improved', text: 'Saving many records at once is much faster on all three databases, with the same results.' },
      { tag: 'Fixed', text: 'Rules, mails and dates that wait for a total are now set off when a record is saved together with its lines, not only at the next save. In Inventory, an order you make by hand with its lines is sent to the supplier by itself if you switched on “send when drafted”.' },
      { tag: 'New', text: 'A shared tablet at the door, for add-ons that offer it: people without an account touch their name and type a PIN they chose themselves.' },
      { tag: 'New', text: 'A page of an add-on or an app can open again on a phone with no signal, and sends what was saved there later. A switch in Settings empties every phone.' },
      { tag: 'Improved', text: 'Switching off an add-on stops only what it has something to do with. Orders that use nothing of it are saved as usual.' },
      { tag: 'Fixed', text: 'A busy computer no longer makes a save fail that goes through an add-on. Studio → Add-ons shows what waits for an answer.' },
      { tag: 'New', text: 'Staff can record a payment taken at the counter on an app’s own screens, and use a voucher of a guest who left only a phone number.' },
      { tag: 'Security', text: 'A table that only named roles read is kept from everybody else in the log of automation runs, in the list of what hangs off a record, and in endpoints and API keys. A table can also say who reads its history.' },
      { tag: 'Improved', text: 'An update that lets visitors do more through a public endpoint always asks first, and says in a sentence what it would open.' },
      { tag: 'New', text: 'Getting started asks which time your customers read when nobody has set it, so that e-mails and pages name the same hour.' },
      { tag: 'Fixed', text: '“Remove sample data” also takes what Adminium did to a sample by itself, and lists what stayed and why.' },
      { tag: 'Fixed', text: 'A page left open during an update offers “Load again” instead of going white.' },
      { tag: 'Fixed', text: 'On MySQL, searching the files by name works, and an app that gained many columns can be updated.' },
    ],
  },
  {
    version: '0.4.16',
    date: '2026-12-25',
    title: 'Nobody is left out when you end every membership',
    summary:
      '“End every membership” now reaches every member, also when it is stopped halfway. Record keeping lists the files nothing uses any more, and you decide whether to delete them. An app can give back a part of a payment when something is cancelled, and an official add-on you uploaded by hand keeps working after an update.',
    notice: {
      title: 'If you have used “End every membership” before',
      items: [
        'Look once through your memberships for anybody whose membership should have ended and still renews. A run that was stopped, or two at the same time, could leave members out, and on PostgreSQL or MySQL it could end with an error and change nothing.',
        'If you never pressed it, there is nothing to do.',
      ],
    },
    changes: [
      { tag: 'Fixed', text: '“End every membership” leaves nobody out. If it stops before the end, the card says how many are left and offers “Try again”. Taking it back goes through the same full list.' },
      { tag: 'Fixed', text: 'On PostgreSQL and MySQL, “End every membership” could answer with an error and end nobody. It works there now.' },
      { tag: 'Fixed', text: 'Cancelling a membership, or erasing a member, could leave a renewal open to pay when somebody saved the same record at that moment. Adminium now tries again by itself, and cancelling or erasing once more finishes what was left.' },
      { tag: 'New', text: 'Files left behind, under Record keeping: files whose record is gone and that nothing uses any more, with their size and age. A Super Admin can delete them. Adminium never deletes one by itself.' },
      { tag: 'New', text: 'An app can give back a part of what was paid when something is cancelled, for example half the price. A part that was not paid online is marked as owed, for you to give back by hand.' },
      { tag: 'Fixed', text: 'An official add-on you uploaded by hand keeps working after an update of Adminium (add-ons 1.0.48 and later).' },
      { tag: 'Fixed', text: 'Update on the Add-ons page downloads the new version itself.' },
      { tag: 'Improved', text: 'A class or a departure made by a weekly timetable can bring its own list of parts, together with its guide and its room.' },
      { tag: 'Fixed', text: 'A status page no longer ticks a step that never happened, such as “Waiting for parts” on a repair that never waited.' },
      { tag: 'Fixed', text: 'Phone numbers and order numbers read the right way round in Arabic e-mails, and the Arabic buttons for withdrawing from a contract say “withdraw”.' },
      { tag: 'Improved', text: 'Public pages open a little faster.' },
    ],
  },
  {
    version: '0.4.15',
    date: '2026-12-24',
    title: 'Look through your stock and gift-card links once',
    summary:
      'What Inventory, Offers and Earnings keep about a record could pass to a new record that got the same number, after an app was removed with its tables and installed again. This no longer happens. “Delete my details” now deletes the person’s files too, and a refund is not sent twice when the server stops at the wrong moment.',
    notice: {
      title: 'If you removed an app with its tables and installed it again',
      items: [
        'Look once through its links in Inventory, Offers and Earnings. A new record could have got an old record’s stock, gift card or earnings, and a link that is already wrong can’t be told from a right one.',
        'Rows that can no longer be right are set aside, never deleted. The audit log says for each table how many. Tables that keep no creation time are named in the server’s log as unsure.',
        'If you use Inventory there, count the stock once. The first sales after the new installation may have taken none, and they are not made up for.',
      ],
    },
    changes: [
      { tag: 'Fixed', text: 'A new record no longer gets the stock, the gift card or the earnings of an old record with the same number, and the first sales after an app was installed again take stock.' },
      { tag: 'Fixed', text: '“Delete my details” deletes the files a person sent in as well. A file that something else still uses stays.' },
      { tag: 'Improved', text: '“Delete my details” waits while the person’s records are on hold. The person is told that the request has reached the team, and you find it under Record keeping, on Holds.' },
      { tag: 'Fixed', text: 'When the server stops before a refund is sent and is back within minutes, the payment service is asked first what it gave back. If it can’t say, your payment managers are told the sum.' },
      { tag: 'New', text: 'An add-on can answer the record that asked it for something: a part that was set aside is “on order until Friday” on the repair that needs it.' },
      { tag: 'Improved', text: 'The pages of your apps open sooner on a slow connection. On a trial hosted by us, the packed files count toward its storage.' },
      { tag: 'Fixed', text: '“Remove sample data” keeps more of what you typed yourself while trying out payments, and names it before you remove anything.' },
      { tag: 'Fixed', text: 'An app without a public address no longer says “look in your mail” when no sign-in link can be sent. You get a notification that says what is missing.' },
      { tag: 'Fixed', text: 'A status page shows the next step right after an answer, and trying out a declined card works in the browser.' },
    ],
  },
  {
    version: '0.4.14',
    date: '2026-12-23',
    title: 'Status pages, points to check, and what is still owed',
    summary:
      'A customer can follow a repair, an order or a delivery on a page of their own, with a private link and no account, and say yes or no to an estimate there. Refunds that are owed are worked out in one place, told once and given once. Records whose time is over are now really deleted.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'Records past their time are now really deleted, also when an e-mail or another record still points at them. What should have gone earlier is counted first: a notice says a week ahead how many go on which day. Until then you can keep them longer or place a hold, under Record keeping.',
        'A refund that Adminium would start more than ten minutes after it became owed, for example because the server was stopped, is not sent by itself until your payment add-on can say what went back already. The payment managers are told the sum and give it back in Payments.',
        'If a membership ended with a refund while your server was stopped, on 0.4.11, 0.4.12 or 0.4.13, look once in Payments whether that refund went out. Those versions kept no note of it.',
        'If you use Inventory and switched on “Send an order 15 minutes after its last line”, look at that rule once: it now also hears lines that another rule added.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Status pages: an app can give each repair, order or delivery a page its customer opens with a private link. It can ask for an answer, line by line, and keeps a record of what was agreed to.' },
      { tag: 'New', text: 'Points to check: an app names what a lawyer or a tax adviser should look at in your country. You mark each one as checked, with a name and a day.' },
      { tag: 'New', text: 'The English words of an app or an add-on can be changed in Translations, as in every other language.' },
      { tag: 'New', text: 'For apps with members: lists they can filter and search, pictures only they see, a month’s notice, a limit per person, and a choice of what stays when they delete their details.' },
      { tag: 'Fixed', text: 'A refund that is owed is given once, also when two people press at the same moment, and it waits while the bank holds a dispute on the payment.' },
      { tag: 'Fixed', text: 'A withdrawal made online is always finished, also when the server stopped in the middle, and a withdrawal that staff refused stays refused.' },
      { tag: 'Fixed', text: 'Buyers get one receipt per payment. Where an app sends its own, Adminium leaves its receipt out.' },
      { tag: 'Fixed', text: 'A show with more than 500 orders or tickets can be moved again, and its reminders move with it.' },
      { tag: 'Improved', text: 'Staff can change the plan of a member whom a payment service bills, and a refund the service refuses names the reason.' },
    ],
  },
  {
    version: '0.4.13',
    date: '2026-12-23',
    title: 'An edit saves only what you changed',
    summary:
      'Editing a record used to send back every row that points at it, also the ones its form does not show. A product that had been ordered could not be saved, and a new price did not reach the product’s variants. The form now saves only the lists it shows, and in them only what you changed.',
    changes: [
      { tag: 'Fixed', text: 'A product that has been ordered can be edited again. The save was refused with “These rows are saved one at a time.”' },
      { tag: 'Fixed', text: 'A product’s new price reaches its variants when it is changed in the edit form. Variants left at an old price follow the next change of the product’s price.' },
    ],
  },
  {
    version: '0.4.12',
    date: '2026-12-23',
    title: 'Show an app to anybody, as a live demo',
    summary:
      'A server can be run as a public demo of an app with its sample data. Each visitor works in a copy of their own, which is deleted within a day. The setup is locked and nothing is sent. It is off unless you switch it on, and needs PostgreSQL. Nothing changes for your own server.',
    changes: [
      { tag: 'New', text: 'Demo mode (ADMINIUM_DEMO_MODE=on): a visitor’s first change gives them their own copy of the sample database, and nobody sees what somebody else does.' },
      { tag: 'New', text: 'In a demo, emails and text messages are shown in an Outbox instead of being sent, and the sign-in page offers the demo accounts.' },
    ],
  },
  {
    version: '0.4.11',
    date: '2026-12-22',
    title: 'Update soon if your apps are open to visitors',
    summary:
      'A value sent in a form could keep the server busy, with nobody else answered meanwhile. Such a value is now judged at once. If you sell memberships, look once at withdrawals from before this version: where part of the same payment had been refunded earlier, the member may have got too little. Adminium does not find these by itself.',
    changes: [
      { tag: 'Security', text: 'What a form sends no longer keeps the server busy, and a new record can only name records its writer may see.' },
      { tag: 'Fixed', text: 'A withdrawal gives back the right sum when part of the payment was refunded before, and is not forgotten while the bank decides a dispute.' },
      { tag: 'Fixed', text: 'After paying, buyers get a link back to the app, and the page no longer says that no receipt was sent when one was.' },
      { tag: 'Fixed', text: 'Removing sample data keeps everything an owner typed while trying out payments. Before, a location, a price or a real member could go with it.' },
      { tag: 'Fixed', text: 'A spot that is out of order is no free place: the class reads full, and its waiting list opens.' },
      { tag: 'Fixed', text: 'On SQLite, an app’s number fields refuse text. It was kept and counted as nothing.' },
      { tag: 'Fixed', text: 'An app with film columns over 100 MB installs, and a reminder for the evening before a show moves with the show.' },
      { tag: 'Improved', text: 'The public API switch names the settings the server still needs, people are picked by name, and setting up a second factor shows a QR code.' },
    ],
  },
  {
    version: '0.4.10',
    date: '2026-12-22',
    title: 'Nobody deletes their account and goes on paying',
    summary:
      'A member who deleted their own details while a membership still ran was signed out for good, and the membership went on being charged. The delete is now refused until the membership is cancelled or over. People this happened to before are looked for once, within the hour, and marked "needs a look" in Admin › Payments › Memberships: cancel each one, and give back what was charged since. Nothing is cancelled or refunded by itself.',
    changes: [
      { tag: 'Fixed', text: '"Delete my details" is refused while the person still pays for a membership, their own or a child’s, and says what to do first. Deleting somebody as staff works as before and cancels the membership for them.' },
      { tag: 'New', text: 'Memberships still charged after the person who pays deleted their own details are found and marked, and payment managers are told how many. One deleted longer ago than your activity log is kept (a year by default) cannot be found.' },
      { tag: 'Fixed', text: 'A person’s calendar link shows only what the app would show them now. Sessions leave the calendar when a membership ends or a fee is overdue.' },
      { tag: 'Fixed', text: 'The first shipping labels of a day, bought at the same moment, no longer meet the daily limit early.' },
      { tag: 'Fixed', text: 'A row given to a colleague who has no account yet is theirs. For a role held to its own rows and nobody’s, others could see it and take it.' },
      { tag: 'Improved', text: 'Forms can ask health questions, kept apart from the other answers.' },
    ],
  },
  {
    version: '0.4.9',
    date: '2026-12-22',
    title: 'Class studios: timetables, bookings, families and health answers',
    summary:
      'Everything an app for a class studio needs: classes made from a weekly timetable, places booked with a membership or a pack, a waiting list that moves on by itself, passes at the door, and memberships a parent pays for a child. It also fixes a bank debit that was kept after a member withdrew.',
    changes: [
      { tag: 'New', text: 'An app can make its classes from a weekly timetable, weeks ahead. Classes move with their slot, one changed by hand is left alone, and a room or a teacher holds one class at a time.' },
      { tag: 'New', text: 'People book a place with what they hold: a membership, a pack, a single price or nothing. A full class keeps a waiting list that books the next person by itself.' },
      { tag: 'New', text: 'Each booking can have a pass. The desk or a tablet scans it and says whether its person may come in now, or why not.' },
      { tag: 'New', text: 'A guardian can add their children, join and pay for them. Minors, told by their date of birth, can buy nothing themselves.' },
      { tag: 'New', text: 'A membership can start after the 14 days to withdraw, and members can pause it themselves, by the rules of their plan.' },
      { tag: 'New', text: 'Health answers and proofs are kept apart from exports, search, mails and AI. Only the owner and the teacher concerned can open them, and each opening is written down.' },
      { tag: 'New', text: 'Choose which ways staff may record money by hand, in Payments › Ways to pay.' },
      { tag: 'New', text: 'The Privacy page finds, downloads and erases a child who has no e-mail address, through their parent.' },
      { tag: 'Improved', text: 'Sample data is added many times faster, and can be removed whole even weeks later.' },
      { tag: 'Fixed', text: 'A bank debit that came in after a member had withdrawn was kept. It is now given back, or marked "Refund owed".' },
      { tag: 'Fixed', text: 'An invitation to a customer page works for the whole week it says. It stopped after two days.' },
      { tag: 'Fixed', text: 'With Offers: a record whose pack was withdrawn can be cancelled again, and a late cancel can be excused after it was marked.' },
      { tag: 'Fixed', text: 'A new record saved without a field that has a default is worked out with that default.' },
    ],
  },
  {
    version: '0.4.8',
    date: '2026-12-22',
    title: 'Lesson videos from a streaming service, and a player that remembers the place',
    summary:
      'Where a host connects a streaming video service, a lesson’s video is sent straight to it and plays in the quality the learner’s line can take, only for the people who may see it. Every app can use the new lesson player, for files kept here too.',
    changes: [
      { tag: 'New', text: 'A file column can hold a video kept by a streaming video service the host connects (`ADMINIUM_VIDEO_URL`): the browser sends the file straight there, and each person’s link is signed for them and ends with their session.' },
      { tag: 'New', text: 'A video already kept here, one Adminium Studio made for instance, can be handed to that service without a second upload.' },
      { tag: 'New', text: 'A lesson player for apps (`@adminium/public-client/player`): quality, speed, captions, keyboard keys, small pictures over the time bar, and the place kept on every device, in eight languages.' },
      { tag: 'Improved', text: 'Large files go to an S3 bucket in parts, a request that fails for a moment is tried again, and a host can hand over a bucket’s new key on the next start.' },
    ],
  },
  {
    version: '0.4.7',
    date: '2026-12-22',
    title: 'A cancelled PayPal membership stops being charged',
    summary:
      'A member who cancelled a PayPal membership was told it had ended, and PayPal went on charging. Cancelling now reaches PayPal at once, and earlier cancellations PayPal never heard of are made good within the hour. Look at Admin › Payments › Memberships after the update: nothing is refunded by itself.',
    changes: [
      { tag: 'Fixed', text: 'Cancelling a PayPal membership ends it at PayPal straight away, and the days already paid for still run.' },
      { tag: 'Fixed', text: 'Members who had cancelled and went on being charged are cancelled for good. Those charged after the end they asked for are marked "needs a look", and payment managers are told how many there are.' },
      { tag: 'Fixed', text: 'A plan with a fixed number of payments now stops after the last one at Stripe too, and counts only the payments made on that plan.' },
      { tag: 'Fixed', text: 'PayPal members are offered another plan from their next payment, not an upgrade at once that PayPal always refused.' },
      { tag: 'Fixed', text: 'The mails about a cancellation say that PayPal cannot take one back, instead of "sign in to keep it".' },
    ],
  },
  {
    version: '0.4.6',
    date: '2026-12-21',
    title: 'A staff list shows a second factor as soon as it is set up',
    summary:
      'In an app that shows who has a second factor, such as Learning Platform, a staff row now changes by itself when its person sets one up or takes it off.',
    changes: [
      { tag: 'Fixed', text: 'A staff row says yes as soon as its person sets up a second factor, and no when they take it off. Before, the row kept its old answer until someone saved it again.' },
      { tag: 'Fixed', text: 'A crafted text in a web page or an e-mail can no longer stop the HTML reader (a published weakness in the parse5 library, now at 8.1.1).' },
    ],
  },
  {
    version: '0.4.5',
    date: '2026-12-21',
    title: 'A chat that knows who is there, a trusted desk door, and the console called Admin',
    summary:
      'A website chat says whether someone is available and can know a visitor your own website signed in, a help desk takes requests from another service through a trusted door, add-on pages can use Adminium Studio and the install’s own AI, and the admin console is called Admin in every word a person reads.',
    changes: [
      { tag: 'New', text: 'Each person who answers chats has an “Available” switch, and a website chat can show itself open only while someone is there; its window says plainly when nobody is available.' },
      { tag: 'New', text: 'A website chat can know a visitor who is signed in on one of your listed websites (an Ed25519 key under “Your websites”, `adminium.chat.identity()` and `adminium.chat.forget()`); lines written before the sign-in are marked, and a sign-out is forgotten on the server.' },
      { tag: 'New', text: 'A help desk’s trusted door for another service (`desk:@:intake`): requests for a person that service signed in are worked at once, and a guest confirms by mail.' },
      { tag: 'New', text: 'Add-on pages can make texts and pictures with the install’s own AI (Make content with AI, `ai.make`) and, where the operator switched it on, use Adminium Studio; a file AI made carries a “Made with AI” chip.' },
      { tag: 'New', text: 'A host’s own add-ons (`ADMINIUM_OPERATOR_ADD_ONS`) are installed and kept up to date at every boot.' },
      { tag: 'Improved', text: 'The admin console is called Admin, not Studio, in the menus, messages, docs and skills, in every language; its addresses stay the same.' },
      { tag: 'Improved', text: 'A free trial’s strip says it has no backups, in place of the test-environment warning.' },
      { tag: 'Fixed', text: 'An add-on with roles or pages but no tables installs again; two presses of a desk form with one retry key make one request; a desk address with an invisible character is refused; an API key is looked up once per request.' },
    ],
  },
  {
    version: '0.4.4',
    date: '2026-12-21',
    title: 'A buyer’s withdrawal, owner-decided cancellations, and three fixed engine quirks',
    summary:
      'A buyer withdraws from a purchase through an app’s own page, an owner decides a membership cancellation given for a serious reason, and staff record cancellations that came by letter. Formulas follow a rollup’s balance, compare two columns, and an import sends the mail its rows ask for.',
    changes: [
      { tag: 'New', text: 'A withdraw door on a payable (`payments.withdraw`): a buyer withdraws within the window the law gives, with the declaration kept, and an online payment is refunded; the legal kit takes the app’s own withdrawals table name.' },
      { tag: 'New', text: 'A cancellation for a serious reason waits in Studio → Payments → Memberships for an owner to accept or refuse with a reason, and the member is mailed the decision; staff record a cancellation that came by letter or e-mail with the moment it arrived.' },
      { tag: 'New', text: 'A membership cancelled on the cancel page tells its member three days before the end that signing in keeps it, and the page tells apart two memberships one person pays for.' },
      { tag: 'New', text: 'A yes/no column only Adminium writes says whether a staff member has a second factor (`column.secondFactor`), and a formula may compare two columns of a row, links included (`formula.same`).' },
      { tag: 'Fixed', text: 'A formula over a rollup’s balance is worked out again when the balance moves; an import tells the outbox of each row it makes; an `eq` naming another column, which was always false, is refused at install.' },
      { tag: 'Improved', text: 'An app role may update the quiz its teacher made in Forms where the app’s rows let it, and each action needs its own reach through those rows.' },
    ],
  },
  {
    version: '0.4.3',
    date: '2026-12-20',
    title: 'Cancelling a membership as the law asks, and mail inside an app’s parts',
    summary:
      'The public cancel page asks what § 312k BGB asks and quotes it back, and memberships made from 1 January 2027 follow the UK subscription rules where they apply. Mail in a part of an app that needs an add-on may read that add-on’s settings and attach its documents.',
    changes: [
      { tag: 'New', text: 'The cancel page asks the type of cancellation, the name and address, the plan and the end day, ends the membership on or after a later day the member names, and quotes everything back in the receipt.' },
      { tag: 'New', text: 'Under the UK subscription rules (from 1 January 2027, when the shop country is the United Kingdom or the Memberships settings say so) Adminium sends an end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged.' },
      { tag: 'New', text: 'A message in a part whose feature needs an add-on may read that add-on’s settings (`outbox.settingInPart`), so an invoice reminder follows the invoice’s own ladder, and may attach the add-on’s document (`emailTemplates.attachInPart`), so the invoice goes with its mail.' },
      { tag: 'Security', text: 'Only owners read the reason for an extraordinary cancellation, and the receipt asks the member not to send a doctor’s note or name an illness by e-mail.' },
    ],
  },
  {
    version: '0.4.2',
    date: '2026-12-20',
    title: 'A member opens what their plan covers',
    summary:
      'A member opens the courses their plan covers through an app’s enrol door, and loses them the moment the membership ends. A payment recorded at the desk stays outside whatever reference it carries, and an app’s sample can post into an add-on’s ledger.',
    changes: [
      { tag: 'New', text: 'An enrol door may open by membership (`publicAccess.enrol.membership`): a person with a current membership of their own opens what its plan covers, a collection, everything, or both. A page that opens on such an enrolment must tie it to a current membership, so access ends with the membership and progress is kept.' },
      { tag: 'New', text: 'An add-on’s ledger action may let an app’s sample post into it (`ledger.sample`), through the add-on’s own rules, kept with the sample and removed with it.' },
      { tag: 'Fixed', text: 'A payment counts as taken online only when a payment service took it, never because of its reference: a bank transfer recorded at the desk with its reference is refunded and corrected as an outside payment.' },
      { tag: 'Security', text: 'A refund never goes back to a payment other than the one refunded, whatever reference was typed on it; a page that opened on a membership enrolment no longer opens once the membership has ended.' },
    ],
  },
  {
    version: '0.4.1',
    date: '2026-12-19',
    title: 'MIT, and money an add-on keeps for the people around a sale',
    summary:
      'Adminium is now MIT-licensed. This release also lets a customer read their own rows in an add-on, writes down a refund given by bank or in cash, and makes one row per key with totals counted between two dates.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'From 0.4.1 Adminium is MIT-licensed. Versions released before it stay AGPL-3.0-only, as released.',
      ],
    },
    changes: [
      { tag: 'New', text: 'An app may let a signed-in customer read an add-on’s rows through their own row’s link to them (`publicReads`), where the add-on’s table allows a public read (`table.publicRead`). Read only; a customer sees only the rows their own row leads to.' },
      { tag: 'New', text: 'A refund given outside, by bank or in cash, of a payment recorded by hand is written down through Payments: one dated refund money event that the app’s outbox, rules and add-on ledgers hear as they hear an online refund. Never more than is left of the payment. Adminium moves no money.' },
      { tag: 'New', text: 'An issue may make one row per key (`issues.per`, `issues.monthOf`), found again rather than made twice, and a total may count only the rows between two dates of its row (`rollup.within`).' },
      { tag: 'Improved', text: 'The licence is MIT everywhere: every package, the About screen, the docs and the README.' },
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-19',
    title: 'Adminium 0.4.0: schools, courses and the people around a learner',
    summary:
      'The 0.4.0 line is out of release candidates. Since 0.4.0-rc.15 it adds what a school or a course seller needs: quizzes, films with captions, guardians, seats and class codes, an enrol door, measured lesson time, files on a hand-in and mail by the clock, with a round of security fixes on sign-in, second factors and media links.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'Setting up a second factor now asks for your password, and its set-up and turn-off allow five tries a minute from one address.',
        'A manifest that watches a total Adminium settles after a save (an issue, a mail on change, a rule) is refused unless it watches a formula over that total marked `"announce": true`. Such a watcher never fired before.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Quizzes through the Forms add-on: attempts, time limits and extra time, a pool drawn at start, scoring, a reveal rule, essays to a grading queue, and the server clock refusing a late hand-in.' },
      { tag: 'New', text: 'Films, recordings and captions on a gated row, played through signed media links that ask the same questions as the public gate.' },
      { tag: 'New', text: 'Guardians: a link proved by the guardian’s mailbox and the student’s accept or the office’s check, invitations that end, writes only a guardian may make, and a proof that is cleared when either address changes.' },
      { tag: 'New', text: 'Seats a buyer hands to others, a class code a learner types to mark themselves present, and an enrol door that writes the enrolment free or by a membership credit.' },
      { tag: 'New', text: 'Time on a lesson the server measures between saves, a count of progress a teacher may read when every row is reached through its enrolment, and a learner’s files on a hand-in.' },
      { tag: 'New', text: 'Mail: up to 64 producers, mail before a class to every member, daily and weekly mail, mail to staff through the app’s own staff rows, and a digest section counting every row its reader may read.' },
      { tag: 'New', text: 'A person can be a teacher’s through a place in the teacher’s class or course, a short name an instructor may read, and a text formula that chooses between texts.' },
      { tag: 'Improved', text: 'Keep-signed-in devices, money events and sale evidence, a course’s own rows held through the course, and an app framed in the dashboard keeping the query it was opened with.' },
      { tag: 'Security', text: 'A session made by a kept device asks for a new code before a data download, a guardian link move or an account delete; a role waiting on its second factor holds no grant, kiosk key or state move.' },
      { tag: 'Security', text: 'Media links check their session as the gate does, ask a kiosk session for its staff sign-in, refuse while an address is coming soon (the owner’s preview still plays), and are scrubbed from the request log.' },
      { tag: 'Fixed', text: 'Guardian links, the quiz door, seats, session codes, imports by a linked column and credit notes each close a way around their checks; a message about a row no longer stops staff deleting it.' },
    ],
  },
  {
    version: '0.4.0-rc.15',
    date: '2026-12-17',
    title: 'A posting that moves with what it read',
    summary:
      'A posting can be given back and posted again when a column it reads changes while it stands, so a member who changes plan moves to the new plan\u2019s price group.',
    changes: [
      { tag: 'New', text: 'A posting may say `"onChange": "repost"`: while it stands, a change of a column it reads gives it back on the values it was posted with and posts it again on the new ones, in the same save. Without it such a change is still refused.' },
      { tag: 'Improved', text: 'The bundled add-ons are 1.0.47.' },
    ],
  },
  {
    version: '0.4.0-rc.14',
    date: '2026-12-17',
    title: 'Memberships from an app\u2019s own pages',
    summary:
      'An app\u2019s own pages can sell memberships through the public client, staff can upgrade a member at once, and the member panel says why a charge failed.',
    changes: [
      { tag: 'New', text: 'The public client\u2019s `memberships` calls: the plans on offer, joining, what a member holds and the dates that matter to them, paying, cancelling, changing or upgrading a plan with its figure first, the card page and withdrawal.' },
      { tag: 'New', text: 'From the member panel, whoever may set up payments upgrades a pay-link member at once, after reading what it makes due now.' },
      { tag: 'New', text: 'A free trial without a card can give the plan\u2019s credits, where the business switches it on and the app takes a trial period.' },
      { tag: 'New', text: 'Each period may name the plan it pays for, so an app gives a renewal into a new plan that plan\u2019s credits. A ledger may declare up to 24 actions, and a price add-on\u2019s group may say whether a person is still in it.' },
      { tag: 'Improved', text: 'The member panel shows why a period\u2019s charge failed, when a dispute opened, when a grace ends and until when a sign-up lasts. Studio lists the webhook events memberships need and warns of Stripe card-page settings that let members change more than they may.' },
      { tag: 'Fixed', text: 'A member\u2019s withdrawal, or staff ending a membership now, refunds through the app\u2019s own refund rows where the app keeps them, instead of being refused; a withdrawal gives an upgrade\u2019s difference back too.' },
      { tag: 'Fixed', text: 'PayPal members are no longer offered an upgrade at once, which PayPal does not take; plans priced in a business\u2019s own settings currency are offered.' },
    ],
  },
  {
    version: '0.4.0-rc.13',
    date: '2026-12-16',
    title: 'Memberships',
    summary:
      'An app can sell memberships that renew each period, through a payment service or a pay link, and Adminium keeps each one in step with what was paid.',
    changes: [
      { tag: 'New', text: 'Memberships: an app names its plans, members and periods, and members join, pay each period, pause, change their plan and cancel, through a payment service that charges each period or by a pay link. Trials, joining fees, minimum terms, withdrawal and a rule for a failed renewal come with it. Off until an app declares it.' },
      { tag: 'New', text: 'Studio\u2019s Memberships tab and the member panel: every membership with its periods, staff actions that are each audited, and a test panel that moves a test membership through renewals, failures and refunds in a rehearsal.' },
      { tag: 'New', text: 'A public cancel form, with no sign-in: a member who asks to cancel gets a receipt at once, and the membership ends at its paid period\u2019s or minimum term\u2019s end.' },
      { tag: 'New', text: 'Payment add-ons can now take memberships (the `subscription-provider@1` contract). Card payments and Wallet payments take them from their next release.' },
      { tag: 'Improved', text: 'A yearly plan\u2019s renewal is told at least 30 days ahead, and Studio warns of a plan whose minimum term binds longer than 24 months.' },
      { tag: 'Improved', text: 'An outbox producer\u2019s `where` may list several conditions that must all hold.' },
    ],
  },
  {
    version: '0.4.0-rc.9',
    date: '2026-12-15',
    title: 'A front desk sees why a review waits',
    summary:
      'Staff who open only their app\u2019s own screens can now read why each review waits on its Reviews screen.',
    changes: [
      { tag: 'Fixed', text: 'A screens-only account, such as a front desk, may read a review\u2019s holds and reach Delete on its app\u2019s connection, instead of being sent to the app with \u201cThis account opens its app\u2019s own screens\u201d. Delete still needs the Super Admin\u2019s or the Admin\u2019s grant.' },
    ],
  },
  {
    version: '0.4.0-rc.8',
    date: '2026-12-14',
    title: 'Holding and deleting reviews from an app',
    summary:
      'An app\u2019s staff pages can now read why a review waits and delete one for good, naming the reviews table as the app knows it.',
    changes: [
      { tag: 'Fixed', text: 'The review holds and delete routes take a table\u2019s real name as well as its id, so an app\u2019s Reviews screen shows why each review waits, and Delete works, instead of \u201cNo such table\u201d.' },
    ],
  },
  {
    version: '0.4.0-rc.7',
    date: '2026-12-14',
    title: 'Connecting an add-on asks about public access',
    summary:
      'An add-on connected from an app\u2019s page now offers to open its public entries for that app, so an updated app\u2019s public pages get what they read.',
    changes: [
      { tag: 'Fixed', text: 'Connecting an add-on from an app\u2019s page asks \u201cAllow public access?\u201d for what it left off the app\u2019s public key, as Studio does when an add-on is switched back on. An updated shop or order page now shows its published reviews once Forms & surveys is connected.' },
      { tag: 'Improved', text: 'The app kit\u2019s test helpers never hand a test server a port that Node refuses to fetch, and its slow shared tests get 30 seconds on a busy machine.' },
    ],
  },
  {
    version: '0.4.0-rc.6',
    date: '2026-12-14',
    title: 'A shared kit for building apps',
    summary:
      'App builders get one package for the plumbing every Adminium app used to copy: the staff session, URL sync, the dashboard embed, the build plugin, test helpers and the release commands.',
    changes: [
      { tag: 'New', text: 'A new npm package, @adminiumjs/app-kit, holds what every app used to copy: the staff session and connection, URL sync, the dashboard embed, a Vite plugin, the words helpers, shared tests and the adminium-app release command.' },
      { tag: 'New', text: 'The public client can now read a customer side\u2019s config in one place, and the skin kit can measure colour tokens for an app\u2019s tests.' },
    ],
  },
  {
    version: '0.4.0-rc.5',
    date: '2026-12-14',
    title: 'Reviews go out the way your app says',
    summary:
      'An app now decides how new reviews go out: checked first, published at once with flagged ones held, or published at once, with a filter in eight languages.',
    changes: [
      { tag: 'New', text: 'An app\u2019s settings choose how new reviews go out, and whether the site shows reviews at all. While it is off, no review and no total is shown.' },
      { tag: 'New', text: 'A filter in eight languages reads every review as it comes in and holds the flagged ones, saying why. Your own e-mail address, domain and phone number pass it.' },
      { tag: 'New', text: 'Staff see why a review waits, and an Admin may delete one for good with a reason. It leaves the totals and the audit keeps no words of it.' },
      { tag: 'Improved', text: 'A form field\u2019s help can be written in each language, and a field can show only while another field holds certain values.' },
      { tag: 'Fixed', text: 'An app that needs a release candidate now refuses an older one, and a service mail whose stop link cannot be made is not sent.' },
    ],
  },
  {
    version: '0.4.0-rc.4',
    date: '2026-12-14',
    title: 'Support desks get their staff side, customers and mail',
    summary:
      'An app can now run a whole support desk on Adminium: staff work tickets, customers follow their requests, and the desk mails both in eight languages.',
    changes: [
      { tag: 'New', text: 'A desk app\u2019s staff reply by mail, leave notes, set state, priority, person, team and tags, use saved replies, merge, split and follow up tickets, mark spam, and act on many tickets at once.' },
      { tag: 'New', text: 'Received mail and the web form open tickets or join them, with routing, the next person on the team and working-time clocks; held mail keeps who really sent it.' },
      { tag: 'New', text: 'Customers list and answer their requests, send files, and rate a request once it is solved. The desk sends its own mails, such as confirm your address, in eight languages.' },
      { tag: 'New', text: 'A desk lists its customers, and a desk admin may export or erase one from the desk\u2019s own screens. An erase follows who actually wrote each message.' },
      { tag: 'New', text: 'A website chat can become a desk ticket, or be added to an open one, by an agent of the desk.' },
      { tag: 'New', text: 'Studio \u203a Storage \u203a File scanning hands files people send to your own ClamAV, and files kept unscanned while it was down are scanned once it answers.' },
      { tag: 'Improved', text: 'Each legal text says which language it is written in.' },
      { tag: 'Fixed', text: 'A MySQL sign-in that needs TLS is now reported as a TLS problem, with a hint to add ssl to the connection string.' },
    ],
  },
  {
    version: '0.4.0-rc.3',
    date: '2026-12-13',
    title: 'Read your mailboxes, and send through Microsoft or Google',
    summary:
      'Connect a mailbox and Adminium reads its mail, and send this server\u2019s mail through a Microsoft or Google sign-in instead of a password.',
    changes: [
      { tag: 'New', text: 'Settings \u203a Email can send this server\u2019s mail through a Microsoft or Google sign-in, which keeps working after Microsoft turns off password sign-in for mail. The Microsoft 365 warning has the button.' },
      { tag: 'New', text: 'Settings \u203a Mailboxes connects a mailbox over IMAP, with a Microsoft or Google sign-in, or through your Resend account, and reads its inbox once a minute from the moment you connect it.' },
      { tag: 'New', text: 'Received mail is read safely in a worker of its own: its sender is checked, its attachments are judged by their bytes, and Adminium\u2019s own links are taken out of it.' },
      { tag: 'New', text: 'Apps can now declare a support desk, with its own queue, working-time clocks and figures. The new Support Desk app arrives in a later release.' },
    ],
  },
  {
    version: '0.4.0-rc.2',
    date: '2026-12-13',
    title: 'A warning for Microsoft 365 mail, and safer uninstalls',
    summary:
      'Email settings warn you before Microsoft turns off password sign-in for mail, and removing an app now takes back every permission it gave.',
    changes: [
      { tag: 'New', text: 'Email settings warn you if your mail signs in to Microsoft 365 with a password, which Microsoft plans to turn off at the end of December 2026, and say what to do today.' },
      { tag: 'Fixed', text: 'Removing an app, an add-on or a table takes back the permissions it gave, so installing it again later opens nothing for roles nobody chose.' },
      { tag: 'Fixed', text: 'The payment panel shows each payment on the day it was paid in your shop’s time zone, on every database.' },
      { tag: 'Improved', text: 'The server can now keep received mail, ready for the mailboxes that come next. Erasing a person also finds the mail they sent.' },
    ],
  },
  {
    version: '0.4.0-rc.1',
    date: '2026-12-12',
    title: 'A guide to Translations, and add-ons that show your words',
    summary:
      'The docs explain Studio › Translations for the people who run a server, and the panels of seven add-ons now show the words you changed there.',
    changes: [
      { tag: 'New', text: 'The guide “Translations on your server” covers editing words, Fill with AI and its permission, and sending your words back with Export for Adminium.' },
      { tag: 'Improved', text: 'Barcode Labels, Holiday Calendars, Invoices, Personalizer, Shipping, Canva Import and Design Studio show a word you changed in Studio › Translations, and their words in a language you added.' },
      { tag: 'Fixed', text: 'The screen you see without access to Translations names the permission as Settings › Roles does.' },
    ],
  },
  {
    version: '0.4.0-rc.0',
    date: '2026-12-12',
    title: 'Every word in one place, and AI to fill the gaps',
    summary:
      'Studio › Translations shows every package’s words per language and lets you change them beside the English; AI can fill a language’s missing words as drafts you approve.',
    changes: [
      { tag: 'New', text: 'Studio › Translations lists the core, the legal words, your apps, add-ons, skins and sites, with how much of each is written in every language and what needs you.' },
      { tag: 'New', text: 'Edit a package’s words beside the English, for one install or every install, search the English and your words, and keep an edit whose English changed with “Still right”.' },
      { tag: 'New', text: 'Fill with AI writes a language’s missing words as drafts: see the estimate first, set a cap, pause, approve or undo the run. Customers see a draft only once it is approved.' },
      { tag: 'New', text: 'Export for Adminium saves the words you changed in a file you can send back, with private details flagged and left out unless you tick them.' },
      { tag: 'Improved', text: 'A role may fill words with AI without choosing the connection, up to a limit per run you set in Settings › Roles.' },
    ],
  },
  {
    version: '0.3.99',
    date: '2026-12-11',
    title: 'Your words, in your languages',
    summary:
      'The words you change in Translations now show on every screen of your apps and add-ons, and the languages you add reach your forms, chat and public pages.',
    changes: [
      { tag: 'New', text: 'A word you change in Translations shows on every screen that says it: an app’s screens, its e-mails and texts, an add-on’s pages, a skin and a site.' },
      { tag: 'New', text: 'A language you add in Settings › Languages reaches your apps, skins and sites, and your forms, live chat and landing pages may be written in it.' },
      { tag: 'New', text: 'Forms, the chat window, landing pages, the calendar connect page and the pay page show the words you changed for them, in the visitor’s language. A model’s draft shows only once you approve it.' },
      { tag: 'New', text: 'Translations › Legal words: the legal texts stay as written in the languages they ship in. In a language they don’t, you may write each one once, answering for the wording.' },
      { tag: 'Improved', text: 'Who may change words is a permission of its own: Edit, import and export translations.' },
    ],
  },
  {
    version: '0.3.98',
    date: '2026-12-11',
    title: 'Analytics, and what your visitors see',
    summary:
      'A new Analytics place shows boards you build from any table and a Visitors tab for your public pages, and you decide what is counted and whether visitors are asked first.',
    changes: [
      { tag: 'New', text: 'Analytics opens on an Overview drawn from your tables. Build boards of cards, cohorts and funnels; each board keeps a history you can restore from.' },
      { tag: 'New', text: 'Alert me on any figure, for example when it changes by 10 %, on the channel you pick, and send a board by e-mail for the period you choose.' },
      { tag: 'New', text: 'Milo can put a figure on a board, and shows each change he makes so you can keep it or undo it.' },
      { tag: 'New', text: 'Visitors shows page views, product views, site pages, app screens and the clicks you mark, with visitors’ countries looked up on your own server.' },
      { tag: 'New', text: 'Server settings › Privacy & public pages › Tracking sets what is counted and asks visitors first where the law expects it. Your forms, landing pages, sites and apps show the visit banner, and a visitor can change their answer at any time.' },
      { tag: 'Improved', text: 'The dashboard opens a little faster: toasts and some later screens load when they are first needed.' },
    ],
  },
  {
    version: '0.3.97',
    date: '2026-12-10',
    title: 'Today’s add-ons, built in',
    summary:
      'The Docker image and the desktop app now carry the 1.0.40 add-ons, so a server that can’t reach the marketplace installs and updates to the same versions as one that can.',
    changes: [
      { tag: 'Improved', text: 'The add-ons that come with Adminium move from 1.0.38 to 1.0.40, among them the Landing pages version that keeps its pages in the site format.' },
    ],
  },
  {
    version: '0.3.96',
    date: '2026-12-10',
    title: 'Sites, the canvas and templates are on',
    summary:
      'Sites, the Designer’s canvas and site templates are on for everyone, and Landing pages move to the site format. Sites now speak more than one language, show visitors more of your app, and let their forms write.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'Back up first: there is no way back to 0.3.95 after this update. Its database migrations run forward only, and an add-on only ever moves up.',
        'After the engine update, Landing pages keep working at /x/pages/ and their editor keeps saving, but each app not yet updated for the site format shows no Landing pages in its shop until it updates. Its skin, and the skin’s own pages, stay. Studio names what still reads or writes pages in version 1.',
        'When the Landing pages add-on updates to its site-format version, its pages are rewritten in the site format with their dates kept, a version 1 copy of each is kept, and its editor becomes the canvas. Each app’s update then brings its shop’s pages back. Update the engine, the apps and the Landing pages add-on in one sitting.',
        'ADMINIUM_EXPERIMENTAL_SITES=off turns sites off again and gives back 0.3.95’s Landing pages, but only until the Landing pages add-on has moved them: after that, those pages are neither shown nor published while it is off.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Sites, their canvas and templates are on by default: make a site in the Designer, remix a template from Studio › Templates or `adminium new --from`, and publish it when you are ready.' },
      { tag: 'New', text: 'A site can list more than one language, each with its own words, and the canvas edits it in each. Visitors see your opening hours, address and phone number, prices in their currency, and dark colours when their device asks for them.' },
      { tag: 'New', text: 'When a site’s form has nowhere to write, the Designer adds the forms entry it needs, and a refused Publish offers the same fix on the canvas.' },
      { tag: 'New', text: 'The Docker image and the desktop app can carry Adminium’s site templates, listed and remixed while adminium.dev can’t be reached (this release carries none yet), and `adminium template preview` shows a template’s forms.' },
      { tag: 'New', text: 'Landing pages move to the site format when their add-on updates to a version that asks for it; a version 1 copy of each is kept, and `adminium pages restore-v1` puts them back.' },
      { tag: 'Improved', text: '`adminium skin check` reads a skin’s CSS in the browsers you have installed by default, and says which one to install when `--browsers` asks for one you don’t have.' },
      { tag: 'Fixed', text: 'A Landing page moved to the site format looks as it did, at /x/pages/ and in a shop.' },
      { tag: 'Fixed', text: 'The canvas’s top bar keeps Publish in view beside the dashboard’s menu, and the dashboard’s header names the page being edited, not “Home”.' },
      { tag: 'Fixed', text: 'The chat’s language button is named by the language code it shows, and a page drawn inside another adds no second main region.' },
    ],
  },
  {
    version: '0.3.95',
    date: '2026-12-09',
    title: 'Sites and templates, to try out',
    summary:
      'A first look at sites: pages for your visitors, made and edited in the Designer on a canvas, published when you are ready, and shared as templates. It is an experiment and stays off unless the server starts with ADMINIUM_EXPERIMENTAL_SITES=true.',
    changes: [
      { tag: 'New', text: 'With the switch on, the Designer starts a site blank or from a template and lets you edit it on a canvas: desktop, tablet and phone side by side, words typed on the page, sections inserted and moved, pictures swapped, the theme set in a panel.' },
      { tag: 'New', text: 'The Designer asks before a change lets anyone see a table or more of its rows, and marks what Milo changed until you have looked at it. Publish checks the site first, then visitors get the published copy at the app’s address.' },
      { tag: 'New', text: 'Publish a site as a template, browse the catalog in Studio › Templates, and remix a template into a new site from the Designer, Studio, `adminium new --from` or an adminium:// link the desktop app opens.' },
      { tag: 'Improved', text: 'What the Designer called a site template is now an HTML site, and `adminium new --from-html` takes it; `--site-template` still works.' },
      { tag: 'Improved', text: 'The dashboard loads less before its first screen.' },
    ],
  },
  {
    version: '0.3.93',
    date: '2026-12-08',
    title: 'Make your own skin, and find skins others made',
    summary:
      'The Designer and the Adminium skills now make skins for your shops, Studio has a Skins tab for the catalog on adminium.dev, and one skin can dress every shop of an app.',
    changes: [
      { tag: 'New', text: 'The Designer makes skins: start from a blank, from a skin you have, or from a copy of one of the app’s built-in looks, see it on your shop as it changes, fix colours that don’t read, then use it on your shop or send it to the catalog.' },
      { tag: 'New', text: 'Before you start a new skin, the Designer and the skills suggest the skins that already fit your app, so you don’t spend time making one from scratch.' },
      { tag: 'New', text: 'Studio › Add-ons › Skins lists the catalog’s skins that fit the apps you run, with who made them, the languages they speak and the fonts they carry. Preview one on your shop before you install it.' },
      { tag: 'New', text: '“Use on every install of this app” dresses every shop of an app in one skin; a page with a skin of its own keeps it.' },
      { tag: 'New', text: 'The `adminium skin` commands make, check, preview and pack a skin from your terminal, and the new Adminium skin skill guides Claude, Codex and other agents through it.' },
      { tag: 'Improved', text: 'Milo answers in fewer rounds, and a model set in the server’s environment can be tested from Settings › AI.' },
    ],
  },
  {
    version: '0.3.92',
    date: '2026-12-06',
    title: 'Updates that finish on their own, and accepted quotes that say so',
    summary:
      'An app update no longer stops halfway when your shop is busy, a customer accepting a quote is recorded as accepting it, and skins read right in right-to-left languages.',
    changes: [
      { tag: 'Improved', text: 'An app update that met your live shop writing at the same moment no longer stops with “Update it again to finish”: it tries that step again by itself and finishes.' },
      { tag: 'Improved', text: 'When a customer accepts a quote your team made, and the legal texts have not changed since, the time they accepted is now recorded on it.' },
      { tag: 'Improved', text: 'In a skin, names, addresses and phone numbers read as written in Arabic and other right-to-left pages, instead of coming out backwards.' },
    ],
  },
  {
    version: '0.3.91',
    date: '2026-12-05',
    title: 'Pages that preview well, and a members site that keeps its pages to itself',
    summary:
      'A Landing page shown inside your shop now shares with its own title and description, the Skin row can be kept to the people who may change the look, and apps get the building blocks they used to write each on their own.',
    notice: {
      title: 'Before you upgrade',
      items: ['A customer surface open only to signed-in or invited customers, or closed, no longer shows Landing pages inside the shop, to members either. An open surface shows them as before.'],
    },
    changes: [
      { tag: 'New', text: 'A live Landing page shown inside an app’s shop is served with the page’s own title, description and address, so a shared link previews the page, not the whole site.' },
      { tag: 'New', text: 'Apps can keep a staff menu row, such as Skin, to one of their roles or to whoever may change one setting, and can list your Landing pages, drafts included, with a link straight to each one in the editor.' },
      { tag: 'Improved', text: 'On a site for invited customers, someone signed in with an address that is not on the list is told which address they used, and can sign in with another.' },
      { tag: 'Improved', text: 'Attaching a skin to an app too old to take one now names the app and its version and says to update it first. The French and Traditional Chinese titles of the model withdrawal form are corrected.' },
    ],
  },
  {
    version: '0.3.90',
    date: '2026-12-05',
    title: 'Coming soon, before a shop opens',
    summary:
      'A shop’s address can now say “Opening soon” until you open it: visitors see a plain page with your business, a short message, the opening day and your legal notice, while you preview the real shop on its own domain.',
    notice: {
      title: 'Before you upgrade',
      items: ['A server older than 0.3.90 does not know “Coming soon”: if you go back to one, every address you set coming soon opens to visitors. Set it live or closed first.'],
    },
    changes: [
      { tag: 'New', text: 'Studio › Apps › an app › Customer surfaces: each surface is now Live, Coming soon or Closed. Coming soon shows every visitor a page drawn by Adminium, not the app: your business name and logo, your message, the opening day, and links to the legal notice and privacy texts you published in Studio › Legal texts. Deep links, the app’s own address under /apps/, its pay links and its public API all answer the same; search engines are told to stay away.' },
      { tag: 'New', text: 'Preview the site: people with the app’s staff access open the real shop on its own domain, for a few hours, with a bar that says it is a preview and that orders placed are real. Signing out, or losing that access, ends it.' },
      { tag: 'Improved', text: 'While a shop is coming soon, payment services still reach the server, a payment already begun comes back, staff test payments and the links in e-mails keep working, and another surface of the same app that is live stays live.' },
    ],
  },
  {
    version: '0.3.87',
    date: '2026-12-03',
    title: 'App updates that finish, and undo on order tables again',
    summary:
      'An app update that makes a column optional now finishes, an order can be taken back a step again on tables that record their legal texts, and a shop outside the EU is no longer told it lacks EU-only texts.',
    changes: [
      { tag: 'Fixed', text: 'Updating an app whose new version lets a column be empty that the old one required (the Online Shop’s order e-mail, from 0.2.27 or earlier) stopped with “is never empty already”, and updating again failed the same way. The update now makes the column optional in your database and finishes; its review lists the change. An update never makes a column required.' },
      { tag: 'Fixed', text: 'On a table that records the legal texts an order was placed under, taking an order back a step (packed back to paid) was refused, and a change made from a screen that was out of date went through. Both work as on any other table again.' },
      { tag: 'Fixed', text: 'A shop whose country is outside the EU was told it lacked its terms and withdrawal information. Only shops in the EU, with no country set, or that say they sell to the EU are asked for them now.' },
      { tag: 'Fixed', text: 'An app update that brings a table of earlier legal texts together with its first rows now copies them into Studio › Legal texts. One that found nothing to copy tries again on the next update.' },
      { tag: 'Improved', text: 'For app makers: the public client reads an install’s legal texts and knows the “texts changed” refusal; the legal kit can send its e-mail parts only to orders with a version; the skin kit’s contract button keeps keyboard focus while it is busy or unavailable.' },
    ],
  },
  {
    version: '0.3.86',
    date: '2026-12-02',
    title: 'Legal texts for each app, kept in Studio',
    summary:
      'Each app’s legal notice, privacy notice, terms and withdrawal information are now written in Studio, for each install on its own, and published as numbered versions that never change. An order can record the version its customer was shown.',
    changes: [
      { tag: 'New', text: 'Studio › Legal texts: every app install’s legal notice, privacy notice, terms and withdrawal information in one table, with this server’s own on top. Write a draft, preview it as a customer’s page, and publish it as the install’s next version. A published version is never changed or deleted.' },
      { tag: 'New', text: 'An app can use this server’s legal notice or privacy notice instead of its own, and takes each new version of it. A new install starts with no texts, never another business’s.' },
      { tag: 'New', text: 'A business identity for each app: the name, address, contact details, register and VAT number its customers read on its legal notice, withdrawal form, pay page and receipts. Until you write one, the app’s own settings name the business.' },
      { tag: 'Improved', text: 'Server settings warns about each app’s missing legal texts, and each app’s row in Studio › Apps says what that install still needs. Neither pauses an order.' },
      { tag: 'Improved', text: 'Studio › Privacy names its business as this server’s, and points to Legal texts for the privacy notice each app’s customers read.' },
      { tag: 'Improved', text: 'The pay page and the payment e-mails of an app’s records name that app’s own business. A partner’s shop on a shared server never shows the server’s name.' },
      { tag: 'Security', text: 'An app’s role can be given its own install’s legal texts and nobody else’s. Installing or updating an app that gives a role this says so first.' },
      { tag: 'New', text: 'For app makers: @adminiumjs/legal-kit, MIT, with the EU withdrawal form and the checkout words the shop apps share; @adminiumjs/skin-kit now also holds the shop theme and skin start-up.' },
    ],
  },
  {
    version: '0.3.84',
    date: '2026-12-01',
    title: 'Several businesses on one server keep their customers apart',
    summary:
      'When one app is installed for several businesses, each on its own database, an owner now finds, downloads, erases and texts their own customers only.',
    changes: [
      { tag: 'Security', text: 'A person’s data: an app owner’s search, download and erasure reach their own install of the app, never another install of the same app on this server.' },
      { tag: 'Security', text: 'Customers’ texts belong to the install that sent them. An app role reads and answers its own install’s conversations; texts already kept move to their install when the server updates.' },
      { tag: 'Improved', text: 'Replies by app lists each install of an app on its own line.' },
      { tag: 'Improved', text: 'After paying online, the buyer is taken back to the app a few seconds after the pay page says the payment arrived.' },
      { tag: 'Security', text: 'The realtime socket library is updated for an advisory about unbounded pong frames.' },
    ],
  },
  {
    version: '0.3.83',
    date: '2026-12-01',
    title: 'Several shops on one install, own copies of an app, and uploads the operator checks',
    summary:
      'One install of an app can answer as several shops, each with its own domains, audience and skin. You can make an editable copy of an installed app. A server’s operator can check uploaded packages before visitors are served them, and a newsletter tick can wait for a click in an e-mail.',
    changes: [
      { tag: 'New', text: 'Customer surfaces: an open shop, a trade shop for invited buyers and a members’ shop on one install, sharing its data. Each has its own domains, audience, skin and switch; a shop’s legal pages stay open on every one.' },
      { tag: 'New', text: 'An own copy of an installed app: make it editable as your own, with its updates from the publisher left behind.' },
      { tag: 'New', text: 'Double opt-in for a public consent tick: the tick waits for a click in an e-mail, by the business’s country across the EU and EEA, or always.' },
      { tag: 'New', text: 'A shop can show your Landing pages inside itself, drawn in its own look.' },
      { tag: 'Security', text: 'The server’s operator can check uploaded apps and add-ons before they are served; a held package is shown only to a one-use preview.' },
      { tag: 'Improved', text: 'An app update can retire a column and turn its values into links, and take off a unique set its new version no longer declares.' },
      { tag: 'Improved', text: 'A person’s data can be found and erased through a row’s parents, so words on an order line go with the customer.' },
    ],
  },
  {
    version: '0.3.82',
    date: '2026-11-30',
    title: 'A shop\u2019s own skin, and uploads that can\u2019t pass for the catalogue',
    summary:
      'A shop can wear a skin package of its own: its colours, faces and layouts as data, checked before a shopper sees them, one per shop on a server with several. An add-on you upload now carries the publisher \u201clocal\u201d and a key that starts \u201clocal-\u201d.',
    changes: [
      { tag: 'New', text: 'Skin packages: a shop\u2019s own look as data (no script, no input field), attached to one install of an app. Each shop on a server with several databases wears its own. Studio says on the package\u2019s row which shop wears it and, for one that doesn\u2019t, where and why.' },
      { tag: 'New', text: '@adminiumjs/skin-kit, MIT: the checks, the loader and the renderer, for apps and for anyone making a skin.' },
      { tag: 'Security', text: 'An uploaded add-on carries the publisher \u201clocal\u201d and a \u201clocal-\u201d key, so a file can no longer take a catalogue add-on\u2019s key. One uploaded before keeps working, and Studio says how to upload it again.' },
      { tag: 'Improved', text: 'A full instance archive carries the add-ons uploaded here, and puts them back checked.' },
    ],
  },
  {
    version: '0.3.81',
    date: '2026-11-29',
    title: 'Leave in your calendar, three more countries, and a note for managers',
    summary:
      'A person can add their own days away to their calendar, leave has presets for France, Denmark and Czechia, managers get a weekly note of who is away, and HR can read absence by team when the app switches it on.',
    changes: [
      { tag: 'New', text: '\u201cAdd to your calendar\u201d: a private link to a person\u2019s own days away, each \u201cAway\u201d in their language and nothing more. Renew it and the old link stops at once; it stops by itself when their access ends.' },
      { tag: 'New', text: 'Leave presets for France, Denmark and Czechia, each saying what it does not model, with leave years that start in June or September posted against their own year.' },
      { tag: 'New', text: 'A weekly team note on Friday morning in each manager\u2019s own time zone: who of their team is away next week, and the decisions waiting for them.' },
      { tag: 'New', text: 'HR\u2019s absence-by-team report, behind a setting of the app. While it is off, the Overview\u2019s figure by team says it is switched off instead of showing a number.' },
    ],
  },
  {
    version: '0.3.80',
    date: '2026-11-28',
    title: 'What a staff app needs: leave, people and records',
    summary:
      'An app can now run a company’s leave, its staff accounts and its records: one leave door with decisions and balances, staff accounts that follow the app’s people, named and read-logged tables, record keeping with holds, and erasure by account.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'The sign-in limit changed on every install: one network address can now try up to 60 different names a minute, where it had 5 attempts in all. Each name keeps its 5 a minute, and two-factor its own 5.',
        'Someone holding two roles of one app may now write any person or link into the rows a role without a row limit writes; before, their narrower role applied. One-role users and reads are unchanged.',
        'A table’s create rules now also run for rows made below a record in one save, for rows added below a record when it changes, and for every person a file brings in.',
        'On SQLite, date, time and timestamp columns refuse blank text and text that is no date, as Postgres and MySQL always did.',
        'If you set retention.documentsDays, issued documents older than that lose their stored file in the nightly sweep; the row and number stay.',
      ],
    },
    changes: [
      { tag: 'New', text: 'A leave table with one door: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness a day at a time, and past days recorded, each person seeing only what their part allows.' },
      { tag: 'New', text: 'Balances as dated lots from one core shared with an app’s demo, with England and Wales, Germany and US presets that say what they don’t model, and HR’s year close, recounts, changes of terms, leavers, closures and opening balances, each previewed and undone newest first.' },
      { tag: 'New', text: 'Staff accounts that follow an app’s people: invitations, printed sign-in slips for people with no mailbox, suspension, access that ends on a set day, a Starter who becomes an Employee on their first day, and people brought in from a file.' },
      { tag: 'New', text: 'Named-access and read-logged tables, record classes with holds, Record keeping in the console, an accountant’s leave report with its own grant, and finding, exporting and erasing a staff person by their account.' },
      { tag: 'New', text: 'An app’s page says first when its customers cannot use it, and the Settings template draws a table as one record.' },
      { tag: 'Improved', text: 'An app’s settings table keeps one row, and every reader takes the same row.' },
      { tag: 'Fixed', text: 'A refused undo no longer uses up its token, for a record or an assistant run.' },
      { tag: 'Fixed', text: 'Thirteen chart widgets keep their labels on the card in right-to-left languages.' },
    ],
  },
  {
    version: '0.3.79',
    date: '2026-11-27',
    title: 'The Designer on a live server, and apps from a site template',
    summary:
      'The Designer can show its preview on a server people reach, a person can allow the public access of an app it built there, and building from a site template now follows the plan a person approved.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'An app of your own is checked more strictly the next time it is applied or updated: a public entry that adds or changes rows and names nothing a browser may set, or one that lets a browser write a row\u2019s key, is refused. No such entry ever worked, and an installed app keeps running without it.',
      ],
    },
    changes: [
      { tag: 'New', text: 'The Designer\u2019s preview on a server people reach: set ADMINIUM_PREVIEW_ORIGIN to a second address on another domain. Nothing that acts for a person is answered there.' },
      { tag: 'New', text: 'On a server with no config file, such as a trial, a person allows the public access of an app the Designer built on the app\u2019s page under Studio \u2192 Apps, and takes it back in the same place.' },
      { tag: 'New', text: 'The Designer offers a ready-made app before it builds one of the same kind, and ends a reply with buttons for what to do next.' },
      { tag: 'Improved', text: 'From a site template, the plan comes before anything is written, lists only what the template has, and is kept for every template an app is built from. A checkout is planned as an order with its lines, and no customer page sends a price or a total.' },
      { tag: 'Improved', text: '\u201cCheck this before it goes live\u201d names what more a role could do: the tables with their actions, the pages and the limits.' },
      { tag: 'Improved', text: 'The Designer is told before a person meets it when a screen writes an order without its lines, reads a form after waiting, or leaves a field or a picture link unnamed.' },
      { tag: 'Fixed', text: 'A page and its stylesheet attached one by one are one template with one plan. Before, the stylesheet\u2019s empty plan replaced the approved one.' },
      { tag: 'Fixed', text: 'The Designer can add the packages an app\u2019s screens need to a project with no package.json, asks again when the model\u2019s provider loses a tool call, and no longer mistakes a dark page or a background tab for a broken screen.' },
      { tag: 'Fixed', text: 'Radio groups choose on an arrow key also when the key is pressed and released at once, as a switch device or a remote desktop sends it.' },
      { tag: 'Fixed', text: 'A zip refused for a file name in an old encoding names the file and says to rename it.' },
    ],
  },
  {
    version: '0.3.78',
    date: '2026-11-25',
    title: 'Add-on pages on an app\u2019s own key',
    summary: 'An add-on page an app\u2019s public key cannot reach no longer takes the others with it. Point of Sale\u2019s gift-card balance page works again with Offers 1.0.34 and later.',
    changes: [
      { tag: 'Fixed', text: 'An add-on entry an app\u2019s public key cannot reach is now left out on its own, named with its reason in the reply and the audit log. Before, it took every other add-on entry off that key with it.' },
    ],
  },
  {
    version: '0.3.77',
    date: '2026-11-25',
    title: 'Fixes for texts and add-ons 1.0.37',
    summary: 'Updated apps can send their new texts on PostgreSQL and MySQL, a till\u2019s own staff can use texts, and the bundled add-ons move to 1.0.37.',
    changes: [
      { tag: 'Fixed', text: 'An app update that adds a value to a list with a single value (such as a new kind of message) now widens it on PostgreSQL and MySQL. Before, a Point of Sale updated from 0.3.0 could not send any of its new texts there.' },
      { tag: 'Fixed', text: 'A till\u2019s screens-only staff can read whether texts are set up, see and record a customer\u2019s answer, and send, with the rights their app gives them.' },
      { tag: 'Fixed', text: 'A staff change of a text consent box on a row with no person linked, such as a stay booked for a guest with no account, is now recorded.' },
      { tag: 'Fixed', text: 'Forms 1.0.37 opens its forms, invitations and answers to the app roles that grant them again.' },
      { tag: 'Improved', text: 'The bundled add-ons move to 1.0.37.' },
    ],
  },
  {
    version: '0.3.76',
    date: '2026-11-24',
    title: 'Text messages',
    summary:
      'Send texts to customers through your own Twilio or Telnyx account. Adminium holds no account and takes no money. Nothing is texted until you connect a provider on Studio → Texts and an app declares a text.',
    notice: {
      title: 'Before you upgrade',
      items: [
        '"Download everything" about a person now also holds their text records. On a server that never sent a text they are empty.',
        'The words a text carries (the opt-out line, the STOP confirmation) are no longer listed in the Translations editor: they come only from the shipped words.',
      ],
    },
    changes: [
      { tag: 'New', text: 'Studio → Texts: connect Twilio or Telnyx, choose a sender, set a daily limit and sending hours, see the reply address to give your provider, and see every text and its delivery.' },
      { tag: 'New', text: 'Text templates with a live counter of characters and segments, in all eight languages, and a "Send text" step for automations.' },
      { tag: 'New', text: 'Each form can carry its own unticked box for texts, and staff can record a yes given in person. A yes to e-mail never counts for texts.' },
      { tag: 'New', text: 'STOP, in eight languages, stops every text from the business and gets one plain confirmation. A do-not-text list, and erasure and export by phone number.' },
      { tag: 'New', text: 'Read and answer customers’ replies on Studio → Texts → Conversations. Every read and reply is audited, and each app can switch its replies off.' },
      { tag: 'New', text: 'Marketing texts are built but not yet available: every marketing text is refused until their wording has been reviewed.' },
    ],
  },
  {
    version: '0.3.75',
    date: '2026-11-24',
    title: 'Add-ons 1.0.36',
    summary: 'This release carries add-ons 1.0.36. Shipping labels 1.0.36, added from the marketplace, brings the customs form, the countries a shop delivers to and its customs defaults.',
    changes: [
      { tag: 'Improved', text: 'The bundled add-ons move to 1.0.36.' },
    ],
  },
  {
    version: '0.3.74',
    date: '2026-11-24',
    title: 'Shipping abroad with customs',
    summary:
      'Maker Shop and Print Shop can now sell to the countries you list and buy customs labels through your own Shippo account. Nothing changes for a shop until its owner lists a country.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'A customs declaration is a legal statement made by your business. Adminium fills it from the order, and a person must read it and tick it before any rates appear.',
        'Your shop tax rate still applies to an order abroad. Ask your accountant what to charge for each country before you list one.',
      ],
    },
    changes: [
      { tag: 'New', text: 'A shop lists the countries it delivers to, with a price for each, and checkout offers only those.' },
      { tag: 'New', text: 'A customs form filled from the order, a stored customs invoice, shop defaults for goods and tariff codes, and optional export numbers.' },
      { tag: 'New', text: 'A US shop can choose its export filing code, which is checked against the destination and the value and never sent by default.' },
      { tag: 'Security', text: 'Erasing a person now also takes their phone number off orders kept for tax.' },
      { tag: 'Security', text: 'A customer who deletes their own details now also has their stored labels and customs invoices deleted, as staff erasure already did.' },
      { tag: 'Fixed', text: 'A customs form stops and says why when its values cannot be trusted: a refund on the order, a shop currency that changed, or only some lines with a weight. A cancelled line is left off.' },
      { tag: 'Fixed', text: 'A label can no longer be bought for an order cancelled while its rates were open.' },
      { tag: 'Fixed', text: 'A replacement label now reaches the order once the first label is refunded.' },
      { tag: 'Fixed', text: 'A purchase restored from a backup is looked up before anyone can buy that label again.' },
    ],
  },
  {
    version: '0.3.73',
    date: '2026-11-23',
    title: 'Add-ons 1.0.35',
    summary: 'This release carries add-ons 1.0.35, with the screens for real shipping labels: refunds, the question before an order with a paid label moves back, and DHL named plainly as a demo.',
    changes: [
      { tag: 'Improved', text: 'The bundled add-ons move to 1.0.35.' },
    ],
  },
  {
    version: '0.3.72',
    date: '2026-11-23',
    title: 'Real shipping labels',
    summary:
      'Maker Shop, Print Shop and Online Shop can now buy real carrier labels through your own Shippo account, inside your own country. Shippo bills you for each label. The DHL add-on stays a demo and books no real parcel.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'An order that holds a live, paid label can no longer be moved back or cancelled without saying what happens to the label: request a refund, keep it, or go back.',
        'Super Admin gains the right to manage shipping. No other role gains a shipping right from the upgrade or from an app update.',
        'An app must be updated before it can use a real carrier. Until then its existing screens keep working, and the engine refuses its carrier calls.',
      ],
    },
    changes: [
      { tag: 'New', text: 'A Shipping page in the Studio connects a Shippo test or live key, checks it, sets the label size and spending limits, and shows the webhook address once.' },
      { tag: 'New', text: 'Buying a label is safe to repeat. A second press, a reload or a restart makes one shipment, and a purchase with no answer reads unknown and blocks another until someone checks it.' },
      { tag: 'New', text: 'Each app has book, cancel and customs rights per role. A first install asks which roles get them, and an install with no answer grants none.' },
      { tag: 'New', text: 'A label can be refunded for 30 days after buying it. The refund is tracked to its end, and a label with a refund requested can no longer be downloaded or printed.' },
      { tag: 'New', text: 'Tracking arrives by webhook or a Refresh press, never moves an order by itself, and a Needs attention list shows the labels that need a person.' },
      { tag: 'New', text: 'Online Shop can buy a return label on an approved return, from the customer to the shop.' },
      { tag: 'Security', text: 'A booking keeps a hash of the address and never the address. Label files are deleted 90 days after their last state, and erasing a person deletes theirs.' },
    ],
  },
  {
    version: '0.3.71',
    date: '2026-11-23',
    title: 'Online bookings, calendars and access rules',
    summary:
      'Adminium can now run a bookings business: staff calendars that sync, buffers and time off, invitations that update themselves, and customer pages that sit inside your own website. It also sets who can hand out keys, roles and links, so please read the notice above first.',
    notice: {
      title: 'Before you upgrade',
      items: [
        'Old notifications are deleted for good. The first cleanup after the upgrade, at 03:00 UTC, deletes notifications that were read more than retention.notificationsDays ago (90 days unless you changed it). Unread ones stay until they are read. To keep older ones, raise that setting first. It has no screen yet, so the statement to run is in the docs: Upgrading, “Keep read notifications longer”. If you have only just upgraded, you still have until the next 03:00 UTC.',
        'API keys made by suspended people stop working. The upgrade revokes, once, every API key made by someone who is suspended at that moment, and writes each one to the audit log with who made it. A revoked key cannot be restored, even by reactivating the person, so a shared integration running on one needs a new key. A key with no recorded maker keeps working: revoke any you do not recognise on the API keys page.',
        'A key or role holds at most what the person handing it out holds. A new API key can never hold more than whoever makes it, and only a signed-in Super Admin can make a Super Admin key. Someone who manages roles and is not a Super Admin can give out only what they hold, and cannot edit roles above them. Keys and roles that exist today are not changed, so if a custom role has held “Manage API keys” or “Manage roles”, review your keys and who holds which role.',
        'If you run several replicas, finish replacing all of them before you suspend anyone.',
      ],
    },
    changes: [
      { tag: 'New', text: 'A booking rule can keep a buffer after each visit, block the times a person is away, share “anyone” evenly, cap a person’s hours, hold only guests to the booking window, and offer a waiting-list time that holds nothing until it is taken.' },
      { tag: 'New', text: 'Each person can connect their own calendar from a link that needs no account. Bookings go out to it and its busy times block new ones. Staff on screens-only roles can see their busy times and clashes and keep a clash.' },
      { tag: 'New', text: 'A booking’s mail can carry a real calendar invitation that updates and cancels in place, and each person can have a private calendar feed they can renew.' },
      { tag: 'New', text: 'When a calendar connection ends, events that could not be removed are tried again for up to six hours while its access still works. If a customer’s name may still be in that calendar, whoever manages the connections is told whose calendar to clear.' },
      { tag: 'New', text: 'An app’s customer pages can run inside a frame on the websites its owner lists, with a button or a sheet, a snippet maker in the studio, and a payment that returns to the page it started from.' },
      { tag: 'New', text: 'A review mail can carry a link that reviews one visit and nothing else, a service mail sent for a purpose carries a working stop link, and a studio’s own cancel can refund by itself.' },
      { tag: 'New', text: '“Delete my details” can also empty the person’s own copies on rows linked to them, such as the name on a past booking. An app turns it on with forget.copies, and tables the law keeps stay whole. The public client’s forgetMe() now also says what the delete could not reach: balances still live and gifts not linked to the person.' },
      { tag: 'New', text: 'An add-on can show a signed-in customer the rows it holds for them, let them spend one without its code reaching the browser, run an outside script in a sandboxed page, and show a date column as there or not.' },
      { tag: 'Improved', text: 'The built-in demo calendar exists only when NODE_ENV is exactly test or development, so a server with NODE_ENV unset does not have it.' },
      { tag: 'Improved', text: 'The Roles page says plainly that “Install and manage apps and add-ons” equals full access, because apps and add-ons run code on the server.' },
      { tag: 'Fixed', text: 'Row limits an owner sets stay in place through app updates, restarts, table renames, config imports and later edits. Taking an owner’s limit off returns the role to the limit its app declares, straight away.' },
      { tag: 'Fixed', text: 'A dated mail that comes due while its setting is off is dropped and does not go out when the setting returns. A mail not yet due is kept, so turning a setting off and on again loses no reminder. A mail a person held, approved or queued again still goes out.' },
      { tag: 'Fixed', text: 'A dated mail goes to the person’s address as it stands when the mail is sent.' },
      { tag: 'Fixed', text: 'The hourly limit on public forms counts each visitor on every form.' },
      { tag: 'Fixed', text: 'The Designer reads each search, sort and filter on a customer screen against what its list declares, and names the exact field to add when one is missing.' },
      { tag: 'Fixed', text: 'The public client’s list call sends its via filter, so a shop can filter products through their variants. A list that declares no via answers 400 PUBLIC_QUERY_REFUSED to such a call.' },
      { tag: 'Security', text: 'Secret codes in web addresses stay out of the request log and the audit log, including mail service notice addresses, the link that lets a found person object and be erased, mail and pay links, and undo codes. Logs written before this release are not rewritten: if other people can read your logs and you use the “other” mail service without a password, replace its notice address.' },
      { tag: 'Security', text: 'A secret code in a web address stays out of the request log and the audit log however the address is written.' },
      { tag: 'Security', text: 'An API key holds at most what its maker holds. A key made by a key is held to both, cannot outlast the key that made it, and only a key with a person behind it can make keys.' },
      { tag: 'Security', text: 'Someone who manages roles and is not a signed-in Super Admin can set only permissions they fully hold, and cannot rename, change, delete, give or take a role that holds more than they do. The Roles and Team pages show what you cannot give and say why.' },
      { tag: 'Security', text: 'Changing someone’s account takes holding what they hold, and team, hand-over and sign-in changes take already reaching the rows involved. Anyone who manages users can suspend someone, and the workspace always keeps a Super Admin who can act. Giving an invited person another role ends their current invitation, so send them a new link afterwards.' },
      { tag: 'Security', text: 'Suspending or deleting someone closes their live connections at once and revokes every API key they made. Reactivating them does not bring the keys back.' },
      { tag: 'Security', text: 'Suspending or deleting someone also ends their unused password-reset links and the invitations they sent that nobody has accepted yet. A person still waiting on one of those invitations needs a new one.' },
      { tag: 'Security', text: 'An invitation link works only while the account is still invited, a new link retires the earlier ones, and using any link retires the rest. Password and invitation links stay out of the request log.' },
      { tag: 'Security', text: 'Another person’s export opens only for someone who holds exports.manage and can read its whole table.' },
      { tag: 'Security', text: 'Another person’s import opens only for someone who holds imports.manage and can read its whole table.' },
      { tag: 'Security', text: '“Delete my details” also empties what the audit log and the removed-row history kept of the person’s rows, as a staff erasure does.' },
      { tag: 'Security', text: 'With “Link answers to names” off, a survey’s invitations hold no time that matches an answer, and the daily sweep keeps them that way.' },
      { tag: 'Security', text: 'Changing your own sign-in address needs a link sent to the new address, opened while signed in. The old address keeps working until then.' },
    ],
  },
  {
    version: '0.3.70',
    date: '2026-11-21',
    title: 'Ready for the online shop',
    summary:
      'The add-ons that come with Adminium are now 1.0.33, with e-gift cards sold online, packing slips and customer reviews. Guest orders typed in somebody else’s address no longer act in their name.',
    changes: [
      { tag: 'New', text: 'The add-ons that come with Adminium are now 1.0.33: Inventory tells a shopper how many are left when an order is refused, Offers & gift cards sells e-gift cards online and calls one back with its sale, Invoices & Receipts prints packing slips and a receipt’s delivery and payments, and Forms & surveys keeps customers’ reviews.' },
      { tag: 'New', text: 'An app’s review word can say who proved who they are (`proved`). An order’s own link then reviews only an order placed signed in.' },
      { tag: 'Fixed', text: 'An e-gift card sold online is mailed to its recipient when its order is paid. A payment that lands now tells the add-ons what its order’s move set off, as every other save does.' },
      { tag: 'Fixed', text: 'A return asked through an order’s own link can add its pieces, even when Adminium copies a link onto each piece that the link’s key does not read.' },
      { tag: 'Fixed', text: 'A shop’s own e-mail to its staff, such as a new order, is written in the workspace’s language, not the customer’s.' },
      { tag: 'Fixed', text: 'A catalogue can filter its products through their variants while the variants also answer stock words.' },
      { tag: 'Security', text: 'A guest order typed in somebody else’s address no longer gives its link holder that person’s name, nor a review in it, and no longer spends their first-order code.' },
    ],
  },
  {
    version: '0.3.69',
    date: '2026-11-20',
    title: 'Trials built from your own database',
    summary:
      'A hosted trial can now be made from the visitor’s own Postgres or MySQL database: checked first, reached only at the one address it allows, and set up with the visitor’s notes. The Designer can make a trial’s first build on the host’s AI.',
    changes: [
      { tag: 'New', text: 'A host can start a trial on the visitor’s own database. Its pages are made from the tables they pick, for the kind of dashboard they chose, and the schema assistant then reads their notes once and names, groups and lays out what it is sure of. You can undo that later.' },
      { tag: 'New', text: '`adminium check-source` reads a database address and says whether this server would connect to it, and if not, why: the login was refused, it could not be reached, the certificate did not match, it has no tables, and so on. It never shows the database’s own message or a row.' },
      { tag: 'New', text: '`adminium archive create --without-your-database` leaves the visitor’s address out of an archive. After a restore, that database waits as a draft until its address is given again.' },
      { tag: 'New', text: 'The Designer can run a trial’s first build from the visitor’s idea, once, on the host’s AI. It waits by itself when the AI server is busy.' },
      { tag: 'Security', text: 'A trial reaches the visitor’s database only at the one host it was given, never at the host’s own servers, a private or reserved address, or a port it does not allow. Five refused logins lock that one login for an hour, never the server’s own database.' },
    ],
  },
  {
    version: '0.3.68',
    date: '2026-11-20',
    title: 'Reviews, shop filters, and rules that ask about stock',
    summary:
      'Customers can review what they bought, a shop’s catalogue can be filtered, searched and sorted by its shoppers, a rule can wait for stock to come back, and money stays hidden from a role that may not read it.',
    changes: [
      { tag: 'New', text: 'Customers can review what they bought once it has shipped (or a visit once it is done). Each review waits until your staff publish it, hide it for one of four reasons, or reply. The totals count published reviews only, and a forgotten customer’s reviews keep their words without their name.' },
      { tag: 'New', text: 'A public list can let shoppers filter it, search it, sort it and count it, and filter products by their variants: “Slate and M” finds only a product with one variant that is both.' },
      { tag: 'New', text: 'A rule can ask an add-on whether the stock a record names is back. It never goes ahead while the add-on is off or cannot answer.' },
      { tag: 'Security', text: 'Someone whose role reads a record but not its money no longer sees its Payment panel, its paid or unpaid badge, or its total on a pay link, and cannot record a payment or take a card payment on it.' },
      { tag: 'Fixed', text: 'Searching for “100%” or a word with an underscore finds that text as typed. On SQLite, such a search used to find nothing.' },
    ],
  },
  {
    version: '0.3.67',
    date: '2026-11-20',
    title: 'A developer’s add-on list stays on developer machines',
    summary:
      'The list of add-ons a developer trusts by name now works only on a server that says it is for tests or development, and a campaign’s send log names a person who has not been told yet.',
    changes: [
      { tag: 'Fixed', text: 'A campaign’s send log now names a person a lead source found, and who has not been told yet where their details came from, as “found person, not told yet”, not as someone who hasn’t agreed.' },
      { tag: 'Security', text: 'ADMINIUM_ADD_ON_DEV_TRUST now works only with NODE_ENV set to test or development. Set anywhere else, the server refuses to start and says how to fix it; in production it is ignored, and the log says so at every start.' },
    ],
  },
  {
    version: '0.3.66',
    date: '2026-11-20',
    title: 'Finding companies, and telling the people you keep',
    summary:
      'Add-ons can now find companies for you: in the UK, French and Norwegian registers by what they do and where, and fill in a company you already have from its register and its own website. If you choose to keep the people found at a company, Adminium tells each one at once where their details came from, with a way to object.',
    changes: [
      { tag: 'New', text: 'An add-on that finds companies searches the registers by trade and place, adds the ones you tick to your companies table as yours, and shows a company that is already there, even one a colleague keeps, without its details.' },
      { tag: 'New', text: 'On a company’s own page, “Fill in details” reads the company’s register and one page of its website, shows what it found beside what you have, and fills only what you tick. A filled field says where it came from and when, until someone changes it.' },
      { tag: 'New', text: 'People found at a company are kept only if you turn that on. Each one is mailed at once, in their country’s language, with what was kept, why, for how long, their rights and an Object button that deletes them. Nobody else can write to them until that mail has gone.' },
      { tag: 'New', text: 'Automation rules gain a step “Fill in the company”, which fills only empty details from the free registers. It never reads a website.' },
      { tag: 'New', text: 'An add-on can now keep one key per service it uses, each saved, checked and switched on its own, with a daily limit for paid services.' },
      { tag: 'Improved', text: 'The add-ons that come with Adminium are now 1.0.31, Landing pages among them.' },
      { tag: 'Improved', text: 'A website reader built into Adminium reads one page of a company’s site, asks robots.txt first, and keeps only the company’s own facts: never a person’s name, a named address or a mobile number.' },
      { tag: 'Fixed', text: 'A table’s CSV download no longer hands a spreadsheet a formula, and a link cell never opens a javascript: address.' },
      { tag: 'Security', text: 'Every add-on whose code Adminium runs now loads only from a package Adminium can vouch for. Add-ons that were already running keep running, and one that does not load now says so on the Add-ons page.' },
    ],
  },
  {
    version: '0.3.65',
    date: '2026-11-19',
    title: 'Landing pages, and counting what visitors see',
    summary:
      'Add-ons can now carry landing pages: pages for an offer or an event, built from blocks, drawn by Adminium for visitors at their own address with a title and a sharing preview. Adminium now counts how often your public pages and forms are seen, with no cookie and nothing about the visitor kept.',
    changes: [
      { tag: 'New', text: 'A landing page lives at /x/pages/<address> on your public address, or as the home of a pages host. Adminium writes its title and sharing preview, serves its pictures and lets search engines find it once it is live.' },
      { tag: 'New', text: 'Views of your landing pages and forms are counted at “Counts only”, the new default: no cookie, no banner, known bots left out. Studio → Privacy & public pages → Visitor counting turns it off, or to “Per visitor”, which asks first with a banner and keeps a visitor’s pages with what they send you.' },
      { tag: 'New', text: 'Milo can draft a landing page from a description. Every section it writes is marked, and the page cannot be published until a person has looked at each one.' },
      { tag: 'New', text: 'A form can end by sending the visitor to one of your landing pages.' },
      { tag: 'Improved', text: 'An app’s page no longer jumps when its “Sample data is loaded” banner appears.' },
      { tag: 'Improved', text: 'The add-ons that come with Adminium are now 1.0.30, Live chat among them.' },
      { tag: 'Fixed', text: 'Milo can draft live chat replies again: the drafts asked the AI service in a way every provider refused.' },
      { tag: 'Fixed', text: 'An add-on whose files were put back from their kept copy after a redeploy is trusted as before, so its forms, chats and pages keep working.' },
      { tag: 'Security', text: 'Pages a visitor sees under /x/ now carry stricter browser protections, and never act with a signed-in person’s rights.' },
      { tag: 'Security', text: 'A card terminal is loaded only from an add-on Adminium can vouch for.' },
    ],
  },
  {
    version: '0.3.64',
    date: '2026-11-18',
    title: 'A live chat for your website',
    summary:
      'Add-ons can now carry a live chat that a website shows with one line. Visitors write to your team, or get the automatic answers you write; outside your hours they leave a question that becomes a row in an app. Your team answers from the dashboard.',
    changes: [
      { tag: 'New', text: 'A website shows an add-on’s live chat with one script line. Visitors see your hours, your welcome line and who is answering, in their own language.' },
      { tag: 'New', text: 'Staff take a chat, reply, close and reopen it from the dashboard. A reply can follow by e-mail once the visitor has left, and “Make an enquiry” turns a chat into a row of an app.' },
      { tag: 'New', text: 'Automatic answers use the AI service you choose, within a daily token limit you set. A visitor’s e-mail addresses and phone numbers are masked before the text leaves, and new chats pause for an hour after too many start at once.' },
      { tag: 'New', text: 'An add-on’s pages can follow a table as it changes, and open the assistant with words ready in its box.' },
      { tag: 'Improved', text: '“Can visitors reach your public pages?” now says when it cannot tell whether visitors come through a proxy.' },
      { tag: 'Fixed', text: 'The host of the address in email links can no longer be mapped to an app or the add-on pages, and a host already mapped is never taken as that address.' },
      { tag: 'Fixed', text: 'A table keyed by text that Adminium makes now gets a key on every create, sample rows included.' },
    ],
  },
  {
    version: '0.3.63',
    date: '2026-11-17',
    title: 'Trying an app as a customer sends its e-mails to you',
    summary:
      'When someone who manages payments tries an app as a customer, the app’s e-mails about that test order now reach them, marked [TEST], with the order’s own link and a test pay button. A real customer’s e-mail is never held back while someone is trying the app.',
    changes: [
      { tag: 'Fixed', text: 'A test order’s e-mails reach the person trying the app as a customer, with the order’s own link, where they were refused before.' },
      { tag: 'Fixed', text: 'A test order’s e-mail gets a test pay button, which opens the same pay page as the checkout.' },
      { tag: 'Fixed', text: 'While someone tries an app as a customer, e-mails about real orders still go to their real customers, as ordinary e-mails.' },
      { tag: 'Fixed', text: 'A till cashier can close a pay link they made.' },
    ],
  },
  {
    version: '0.3.62',
    date: '2026-11-17',
    title: 'Payments in apps: closer to how each app works',
    summary:
      'Apps that take payments can now hold back what needs a payment while payments are off, keep a booking from changing while money is on its way, send different mail when payments are on, and say when a refund was sent. A till’s cashier can use the card reader and pay links, and payments write their keys on every database.',
    changes: [
      { tag: 'New', text: 'A public entry can be open only while the app takes payments, or only while it does not, so a booking that must be paid cannot be made around the payment.' },
      { tag: 'New', text: 'A status change can wait while a payment is on its way, and an app’s mail can be sent only while payments are on, or only while they are off.' },
      { tag: 'New', text: 'A payment made on the pay page can set a column of the record it pays, and an app’s refund row announces when it is sent, so its mail can follow.' },
      { tag: 'New', text: 'The Payment panel says who refunded a payment and why. A card reader charge says the card brand.' },
      { tag: 'Improved', text: 'The add-ons that come with Adminium are now 1.0.29: a printed invoice says until when its pay link works.' },
      { tag: 'Fixed', text: 'On SQLite and MySQL, a payment Adminium writes into an app table keyed by a uuid now gets its key.' },
      { tag: 'Fixed', text: 'A till cashier with screens-only access can take a payment on a card reader or by a pay link.' },
      { tag: 'Fixed', text: 'Payment services are named by their own marks everywhere, PayPal included.' },
    ],
  },
  {
    version: '0.3.61',
    date: '2026-11-16',
    title: 'Card readers come with Adminium, and apps say how a payment stands',
    summary:
      'The bundled add-ons are now 1.0.28, with Card readers for a Square Terminal at the counter. An app’s own customer screens can now tell a customer coming back from the pay page whether the payment went through, and a few gaps in apps that take payments are closed.',
    changes: [
      { tag: 'New', text: 'Card readers comes with Adminium: it connects to Square, so a till puts the amount on a Square Terminal. Card payments also runs Stripe smart readers with the same key, which needs three more permissions once a reader is paired.' },
      { tag: 'New', text: 'An app’s customer screen can ask how a record’s online payment stands (GET /api/v1/public/payments/state, client.payments.state()): open, the bank confirming, paid, did not finish, or expired. Only for a record the visitor can already read, and one word only.' },
      { tag: 'New', text: 'A printed document can say until when its pay link works: a date slot whose default is pay-link takes the day that link stops opening.' },
      { tag: 'Fixed', text: 'An app whose payable sits in a part it installs without now installs: the payable goes with the part.' },
      { tag: 'Fixed', text: 'The record page’s Payment panel shows the day, the service, the last four and the currency of an app’s online payments.' },
      { tag: 'Fixed', text: 'An app whose only public door is a shared link’s key keeps its public access through an update that widens it, without asking again.' },
    ],
  },
  {
    version: '0.3.60',
    date: '2026-11-16',
    title: 'Apps take payments, and card readers at the counter',
    summary:
      'Apps from the catalog can now ask their customers to pay online, keep and send refunds the way they already do, and put an amount on a card reader at the till. Every app’s payments arrive switched off, for someone who manages payments to switch on.',
    changes: [
      { tag: 'New', text: 'Payments → Apps: one “Can take payments” switch per installed app that asks customers to pay. An app’s payable tables read “From {app}” in What can be paid.' },
      { tag: 'New', text: 'An app’s own screens ask whether payments are on (GET /api/v1/public/payments/available) and start one for a record the visitor can read (POST /api/v1/public/payments/start). The public client has payments.available() and payments.start().' },
      { tag: 'New', text: 'Rehearse an app’s checkout before going live: “Try {app} as a customer” in Payments → Apps runs test payments on sample rows, with the app’s e-mails sent to you alone, marked [TEST].' },
      { tag: 'New', text: 'Refunds the app’s way: an app that keeps a refund as a row of its own gets the money sent back for each such row, once; a payable may refund by itself after a cancellation the customer or the clock makes.' },
      { tag: 'New', text: 'Card readers: a new add-on contract (card-terminal@1), Payments → Card readers to pair them, and charge routes a till uses to put an amount on a reader, follow it and cancel it. The tip lands apart. A reader-only service such as Card readers for Square is connected in Payments beside the others.' },
      { tag: 'Security', text: 'Payments an app’s screens start are guarded against card testing: per-address and per-install limits, a lock after repeated declines, and a pause with “Resume now” when declines come from many addresses.' },
      { tag: 'Security', text: 'A payment taken online is written by the payment alone: no person, key, rule or import may create, change or delete a row carrying a payment’s reference.' },
    ],
  },
  {
    version: '0.3.59',
    date: '2026-11-15',
    title: 'Mail and archives for hosted installations',
    summary:
      'For people who run Adminium for others: an installation can send its mail through your mail server until it has one of its own, an archive of a running instance holds one moment, and one call downloads again the apps and add-ons a restore left missing.',
    changes: [
      { tag: 'New', text: 'ADMINIUM_OPERATOR_SMTP_URL and ADMINIUM_OPERATOR_MAIL_FROM send an installation’s mail through the operator’s mail server while it has none of its own, capped by ADMINIUM_OPERATOR_EMAIL_MAX_PER_DAY (500 a day by default). Saving its own mail server moves all mail there with no cap.' },
      { tag: 'New', text: 'POST /api/v1/operator/reinstall downloads again every catalog app and add-on that is installed but whose files are missing, as after a restore or a deploy that emptied the data directory.' },
      { tag: 'Improved', text: 'adminium archive create and Studio’s “Download everything” read the meta store inside one read-only snapshot, so a row written during the archive is in all of its tables or in none.' },
    ],
  },
  {
    version: '0.3.58',
    date: '2026-11-14',
    title: 'Switches for operators, and safer SQL text',
    summary:
      'For people who run Adminium for others: start a copied instance without running anything that is due, keep an instance awake while someone reads, and let an old tab wake a sleeping one. Plus SQL text read the way each database reads it.',
    changes: [
      { tag: 'New', text: 'ADMINIUM_SCHEDULER=off starts the server without its scheduler and job queue, so you can check that a copied instance starts without anything due running on both the copy and the original.' },
      { tag: 'New', text: 'ADMINIUM_PRESENCE=on has the dashboard tell the server once a minute that someone is using it, for a proxy that puts idle instances to sleep.' },
      { tag: 'Improved', text: 'Behind a proxy that puts instances to sleep, an old tab reloads and wakes the instance instead of a page that stops answering. A save keeps what you typed.' },
      { tag: 'Fixed', text: 'A trial’s size cap on MySQL keeps counting a dropped column’s values after a restart, and counts them on MariaDB too.' },
      { tag: 'Fixed', text: 'Every built file in the npm packages and the Docker image carries its licence line again.' },
      { tag: 'Security', text: 'SQL text in a schema change, such as an expression default or a check, is read the way its own database reads it, so a second statement hidden in it is refused on every engine.' },
      { tag: 'Security', text: 'The meta store’s database is reached at the address its host name was checked at, checked again for each new connection.' },
    ],
  },
  {
    version: '0.3.57',
    date: '2026-11-13',
    title: 'Local databases, Export everything and trial mode',
    summary:
      'Connect a production server to a database on the same machine, take a whole installation with you in one file, and give a fresh server a one-time setup token. For people who run Adminium for others: trial mode, a hosted profile, an operator endpoint with signed events, Connect Supabase and a mail relay.',
    changes: [
      { tag: 'New', text: 'Allow databases on this server: a Super Admin can let a production server connect to a database on its own machine, or the operator names exactly which host and port with ADMINIUM_DATABASE_HOSTS.' },
      { tag: 'New', text: 'Export everything: one file with everything made in the installation (pages, people without their passwords, uploads, local SQLite databases, the project folder). The desktop app opens it as a new project.' },
      { tag: 'New', text: 'adminium archive create and restore move a whole instance to another server, from any database engine to any other.' },
      { tag: 'New', text: 'A fresh server asks for a one-time setup token, printed in its log, before anyone can create the first account. The desktop app and adminium dev do not ask.' },
      { tag: 'New', text: 'Secrets can be given as files (ADMINIUM_SECRET_FILE and the same _FILE ending for every secret), the way Docker and Kubernetes hand them over.' },
      { tag: 'New', text: 'ADMINIUM_NETWORK_POLICY=strict keeps databases, webhooks, storage, mail and AI addresses off the server’s own network.' },
      { tag: 'New', text: 'Trial mode and the hosted profile, for operators who run Adminium for other people: banners with the days left, an end date after which the installation is read-only, size caps, a mail relay, and every switch that keeps a stranger off the operator’s machine.' },
      { tag: 'New', text: 'An operator endpoint on its own listener and token, signed events about public pages, sign-ins and caps, Connect Supabase with a one-time code, and an AI budget the installation cannot reset.' },
      { tag: 'New', text: '“Put this online…” in the user menu, on About and in the desktop app opens the deploy guide.' },
      { tag: 'Improved', text: 'A server starts lighter: about 40 MB less memory once it is idle, and email templates are no longer seeded on every start.' },
      { tag: 'Improved', text: 'A source database’s host name is checked again for each new connection, so a managed database that fails over is followed within seconds.' },
      { tag: 'Security', text: 'Free SQL text that reaches a schema change, such as an expression default or a check, is refused when it could start a second statement. Earlier versions let a person allowed to change the schema run extra SQL this way.' },
      { tag: 'Security', text: 'An app’s screens are built with Adminium’s own TypeScript settings and never read the app’s tsconfig.json. Import an app’s own files by relative path; a paths alias such as @/components no longer resolves.' },
      { tag: 'Security', text: 'A SQLite source or a storage folder can no longer open Adminium’s own files, and the server takes its secrets out of its environment before any project code loads.' },
    ],
  },
  {
    version: '0.3.49',
    date: '2026-11-07',
    title: 'Your own apps, and workspaces',
    summary:
      'Save what you built on a database as an app of your own and install it on another server. Group a server’s databases into workspaces, one per team or business, each with its own menu and its own mail sender.',
    changes: [
      { tag: 'New', text: 'Save as app: turn a database’s tables, pages, roles, rules, mails, documents and reports into an app file, from Hosted apps or a connection’s card. Check lists what needs a choice and what the new owner fills in after installing. People, secrets and history never go in.' },
      { tag: 'New', text: 'Choose which rows travel with a saved app: up to 200 starting rows or 5,000 sample rows per table, picked by the page’s order or a saved view. Personal columns stay empty unless you include them.' },
      { tag: 'New', text: 'Saved from here lists every app version saved on this server, with its fingerprint, Download again and Save a newer version.' },
      { tag: 'New', text: 'Installing your own app shows where it was made, checks it against the fingerprint shown when it was saved, can use the tables already there with no change to them, and asks about each page whose address is taken.' },
      { tag: 'New', text: 'After you install: the app’s page lists the addresses, keys and senders to fill in after installing, and ticks each one off when it is done.' },
      { tag: 'New', text: 'Install the same app once on each database. Each copy has its own page, settings, roles, templates and keys, and Update every copy keeps them on one version.' },
      { tag: 'New', text: 'Workspaces group a server’s databases. Show them all in one menu or one at a time with a switcher; each browser tab keeps its own current workspace, and Library pages follow it.' },
      { tag: 'New', text: 'Each workspace can have its own mail sender, so mail about a record goes from its own business, with its own postal address on marketing mail. A template can name who it always goes as.' },
      { tag: 'New', text: 'Shown in: list an email template, campaign or report layout in chosen workspaces only. It narrows lists and pickers, never what is sent.' },
      { tag: 'New', text: 'Save workspace puts one app per database into a single file. Installing it chooses a database for each app, can create the workspace, and finishes with Install the rest after a stop.' },
      { tag: 'New', text: 'A saved app can carry the server’s look and words. It is applied only when someone who manages settings ticks it, and Undo on the app’s page puts back what was there.' },
      { tag: 'New', text: 'Download an app you made in a project folder, with its screens’ source; Make it editable here copies that source into another project.' },
      { tag: 'Improved', text: 'A saved app keeps its columns’ own names, such as orderDate or Order Total.' },
      { tag: 'Improved', text: 'An update that stops part way says where, and Finish the update completes it, even after a reload.' },
      { tag: 'Improved', text: 'The server as a whole is now called the server everywhere, and the sidebar group that held your pages is called Pages. Workspace means a group of databases.' },
      { tag: 'Security', text: 'Rules in an installed app file that send data out arrive switched off and empty, whatever the file says. Only someone who manages automations turns them on.' },
      { tag: 'Security', text: 'Before a file is saved, Adminium looks for every secret this server holds, whole, in pieces and encoded, and never writes one.' },
      { tag: 'Security', text: 'Workspaces organise the menu and are not a security wall: roles still decide who sees what. The do-not-email list stays one for the whole server.' },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-07-21',
    title: 'First public release',
    summary:
      'Point Adminium at a database and get a real admin panel — read-and-write, self-hosted, and open source under AGPL-3.0.',
    changes: [
      { tag: 'New', text: 'Connect a database, introspect the schema and generate a full CRUD admin app.' },
      { tag: 'New', text: 'PostgreSQL, MySQL/MariaDB and SQLite — or upload a Prisma schema, a Django models.py, a Rails schema.rb or a .sql dump and connect nothing at all.' },
      { tag: 'New', text: 'Studio: rename, regroup and re-shape the generated app, with every change stored as configuration rather than emitted code.' },
      { tag: 'New', text: 'The widget vocabulary — charts, Kanban boards with swimlanes, a calendar scheduler, org charts and Gantt timelines — with a drag-and-drop dashboard builder on top.' },
      { tag: 'New', text: 'Optional AI assist proposes labels, groupings and starter dashboards from your schema, always reviewed before it applies. Bring your own key, or copy the prompt and paste the response so nothing leaves your machine.' },
      { tag: 'New', text: 'Roles and permissions, audit log, API keys, jobs and notifications.' },
      { tag: 'New', text: '8 locales with full right-to-left support.' },
      { tag: 'New', text: 'Self-host your way: the adminium CLI (init wizard plus start, introspect, migrate, export-zip and import-zip), a multi-arch non-root Docker image with docker-compose.yml, or the desktop app.' },
      { tag: 'New', text: 'In-app Knowledge Base, Changelog and About screen with version, licence and the AGPL source offer.' },
      { tag: 'Security', text: 'Introspection and the AI prompt read schema metadata only — never your rows.' },
      { tag: 'Security', text: 'Stored database credentials and provider keys are encrypted at rest with a key derived from ADMINIUM_SECRET.' },
      { tag: 'Security', text: 'API keys are stored as a SHA-256 hash — the plaintext is shown once at creation and is never retrievable.' },
      { tag: 'Security', text: 'Telemetry and update checks are both opt-in and off by default; an opted-out instance makes no outbound call.' },
    ],
  },
];

/**
 * Parsed at module load: a malformed feed is a build-time mistake, and failing
 * here (loudly, once) beats a page that renders half a release.
 */
export const RELEASES: readonly Release[] = z.array(releaseSchema).min(1).parse(RAW);

/** The newest release — the sidebar version pill's source of truth. */
export const LATEST_RELEASE: Release = RELEASES[0] as Release;

// --- pure filtering (unit-tested without a DOM) ------------------------------

export interface FilteredRelease extends Release {
  changes: Change[];
}

/**
 * Filters a release feed to one tag, dropping releases left with nothing to say.
 *
 * The empty-release hiding is a keeper, and it is what makes the filter honest:
 * showing "v0.3.0" with an empty card under a Security filter implies a
 * security change nobody made.
 */
export function filterReleases(
  releases: readonly Release[],
  tag: ChangeTag | null,
): FilteredRelease[] {
  if (tag === null) return releases.map((release) => ({ ...release, changes: [...release.changes] }));
  return releases
    .map((release) => ({ ...release, changes: release.changes.filter((change) => change.tag === tag) }))
    .filter((release) => release.changes.length > 0);
}

/** Tags actually present in the feed — a filter chip for a tag nobody used is a dead end. */
export function availableTags(releases: readonly Release[]): ChangeTag[] {
  const present = new Set<ChangeTag>();
  for (const release of releases) {
    for (const change of release.changes) present.add(change.tag);
  }
  return CHANGE_TAGS.filter((tag) => present.has(tag));
}
