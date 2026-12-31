// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "This add-on is not installed",
    "body": "The page you followed belongs to an add-on this server does not have installed, or that has been switched off. An administrator can install it from Admin."
  },
  "unknown": {
    "title": "No such page",
    "body": "This add-on is installed, but it does not have a page at this address."
  },
  "retry": "Try again",
  "noBundle": {
    "title": "This page could not be loaded",
    "body": "The add-on declares this page but does not ship the file it points at. Installing it again, or updating it, is what fixes this."
  },
  "failed": {
    "title": "This page could not be loaded",
    "body": "The add-on’s code could not be fetched, or it did not match the fingerprint recorded when it was installed. Nothing from it has been run."
  },
  "refused": {
    "body": "The page’s code loaded, but the server refused something it asked for: {reason}"
  },
  "crashed": {
    "body": "The page’s code loaded, but stopped with an error: {reason}"
  },
  "listFailed": {
    "body": "The list of installed add-ons could not be read, so there is no way to tell which file this page should load."
  },
  "tooOld": {
    "title": "This page needs a newer Adminium",
    "body": "This add-on's page was built for a newer version of Adminium than this one. Updating Adminium is what opens it; nothing from the page has been run."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} connected an account",
      "connectedBody": "{person} is now connected to {provider} as {account}.",
      "refusedTitle": "{provider} refused this server’s app",
      "refusedBody": "Check the client ID and secret saved for {provider}. Nobody needs to reconnect: connections resume once the app is accepted.",
      "clashTitle": "{person} has a calendar clash",
      "clashBody": "A busy time in {person}’s calendar now overlaps a booking. Open the booking to move it or keep it.",
      "staleTitle": "{person}’s busy times were dropped",
      "staleBody": "{person} has not reconnected for 7 days, so their calendar no longer blocks times.",
      "removedTitle": "{person} removed the {calendar} calendar",
      "removedBody": "It was deleted twice in a week, so bookings no longer go to {person}’s calendar until they turn it back on.",
      "remadeTitle": "The {calendar} calendar was made again",
      "remadeBody": "It was deleted from {person}’s account, so it was made again with their coming bookings.",
      "silentTitle": "Changes from {person}’s calendar are arriving late",
      "silentBody": "Its instant updates have stopped, so changes arrive with the regular check, within about 12 minutes.",
      "secretEndingTitle": "The {provider} client secret ends on {date}",
      "secretEndingBody": "Make a new client secret and paste it into the setup guide before that day, or every {provider} connection stops. Nobody needs to reconnect.",
      "unreadableTitle": "A calendar of {person}’s can no longer be read",
      "unreadableBody": "It was deleted or is no longer shared, so it was taken off the calendars counted as busy and no longer blocks {person}’s slots. Their other calendars still do.",
      "namesLeftTitle": "{person}’s calendar may still show a customer’s name",
      "namesLeftBody": "Some events in the {calendar} calendar could not be removed before this connection ended. Ask {person} to delete them there.",
      "accessTitle": "End the access at {provider} yourself",
      "accessBody": "The connection of {account} is deleted here, but {provider} did not confirm that the access has ended. Sign in there, open the list of connected apps and remove this one.",
      "accessBodyAt": "The connection of {account} is deleted here, but {provider} did not confirm that the access has ended. Sign in at {url} and remove this app there."
    }
  },
  "answers": {
    "refused": {
      "title": "A record could not be updated from {addOn}",
      "body": "{table}, record {row}: the database refused what {addOn} reported. {addOn} itself is up to date. The audit log lists every record this happened to.",
      "bodyReason": "{table}, record {row}: {reason} {addOn} itself is up to date. The audit log lists every record this happened to."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Nothing goes to {company} right now",
      "holdSignIn": "Someone has to sign in to the bookkeeping service again. What waits is kept and goes by itself after that.",
      "holdSetup": "The bookkeeping service refused this server’s app. Check the client ID and secret in the setup guide.",
      "holdPermission": "The sign-in no longer has the rights it needs in your books. Give them back there, or sign in with another account.",
      "holdCompany": "The account that is signed in cannot reach this company. Sign in with one that can. Nothing is sent to another company.",
      "holdSetting": "A setting in your bookkeeping service has to be changed first. The accounting pages say which. What waits goes by itself after that.",
      "holdSwitchedOff": "The bookkeeping add-on is switched off. What waits is kept until it is on again.",
      "holdCopied": "This looks like a copy of the server that was connected. Only one of the two may send. Open the books and say which.",
      "holdRestored": "A backup was put back. Look through what waits before anything is sent again.",
      "holdAway": "This server stood still for more than a day, and nobody could find out what was sent to your books meanwhile. Look there, and then say whether this server may go on.",
      "holdOther": "This server stood still, and meanwhile something was sent in its name: {number} is in your books, and this server knows nothing of it. This may be an old copy. Only one of the two may send. Open the books and say which.",
      "holdStopped": "The books hold other figures than the ones that were sent. Everything waits until you have looked at it.",
      "holdPaused": "Sending was paused by hand. It goes on when someone turns it on again.",
      "slowTitle": "{company} has not taken anything for six hours",
      "slowBody": "The bookkeeping service is busy or cannot be reached. What waits is kept and goes by itself. Nothing is sent twice.",
      "slowGapBody": "This server stood still for more than a day, and it cannot find out what was sent to your books meanwhile. Nothing is sent until it can. If that does not work for a day, you will be asked.",
      "slowAppTitle": "Some records could not be read for the books",
      "slowAppBody": "For six hours, not everything that belongs in {company} could be collected. It is tried again every ten minutes. Check the connection to your database.",
      "needsTitle": "{count, plural, one {One entry for the books needs you} other {# entries for the books need you}}",
      "needsBody": "They have not gone to {company}. Open the books to see why, and what to do.",
      "unsureTitle": "{count, plural, one {One entry for the books has no answer yet} other {# entries for the books have no answer yet}}",
      "unsureBody": "They have waited for hours. We keep looking in {company} and send nothing twice. You don’t have to do anything yet.",
      "changedTitle": "{count, plural, one {One entry is no longer the same in the books} other {# entries are no longer the same in the books}}",
      "changedBody": "They were changed, voided, deleted or doubled in {company}, or changed here after they were sent. Nothing is changed there by us.",
      "asksTitle": "The books wait for an answer from you",
      "asksBody": "A switch for {company} is on, but a question about it is open. Nothing of it is sent until it is answered.",
      "personTitle": "Another account now signs in for {company}",
      "personBody": "{account} was connected in place of the one before. If you don’t know it, disconnect it in Add-ons.",
      "lookTitle": "What was sent to {company} has not been checked for days",
      "lookBody": "Every night we look whether what was sent is still the same there. That has failed for three days, so a change, a deletion or a double would not be noticed.",
      "clockTitle": "Nothing goes to {company}: this server’s clock is wrong",
      "clockBody": "The clocks of this server and of its database differ by more than two minutes. Sending waits until they agree, so that nothing is sent twice."
    },
    "refused": {
      "gone": "This is no longer here. Reload the page.",
      "closed": "These books are closed here. Open them again first.",
      "down": "The bookkeeping service cannot be reached right now. Try again in a few minutes.",
      "busy": "Something is being sent or made right now. Try again in a minute.",
      "settings": "The add-on still needs something in its settings: {settings}. Fill it in, then try again.",
      "otherCompanyOpen": "Other books are still open here. Close them first.",
      "noAccount": "The account for the books is not connected any more. Connect it again in Add-ons.",
      "badDay": "This date cannot be used here. Choose another one.",
      "beforeStart": "The books begin here on {day}. Choose that day or a later one.",
      "nameDiffers": "The company has another name now than the one you saw. Reload the page and look again.",
      "customerFields": "This file needs something of your customers: {fields}. Look at this list and agree to it, then open the books again.",
      "customerFieldsNone": "This file no longer needs anything of your customers. Reload the page, then open the books again.",
      "notByFile": "These books are sent to a service, so there is no file to make.",
      "monthNotOver": "{month} is not over yet. Its file can be made once the month has ended.",
      "monthNotIn": "The end of {month} has not been collected yet from {apps}. That happens by itself after the last day is over there. Try again in an hour.",
      "openProblems": "{count, plural, one {One entry of {month} still waits for you: {numbers}. See to it first, or make the file without it.} other {# entries of {month} still wait for you: {numbers}. See to them first, or make the file without them.}}",
      "nothingToWrite": "There is nothing new to write for {month}. What could go is in a file already.",
      "noFileMade": "The file for {month} could not be written. Nothing is lost: every entry waits, and a file from before is kept. Check the settings of the add-on, then try again.",
      "held": "Sending is stopped at the moment. Open the books to see why, and let it go on first.",
      "handedAlready": "This file is already marked as handed over. What is new goes into the next one.",
      "noAnswerYet": "{count, plural, one {One entry has no answer yet from the bookkeeping service. Wait for it, or close all the same and look there yourself.} other {# entries have no answer yet from the bookkeeping service. Wait for them, or close all the same and look there yourself.}}",
      "noSuchAccount": "The account chosen for “{line}” is not in your books. Choose another one.",
      "noTaxHere": "“{line}” takes no tax code. Leave it empty.",
      "noSuchTaxCode": "The tax code chosen for “{line}” is not in your books. Choose another one.",
      "otherRate": "The tax code chosen for “{line}” has another rate. Choose one with the same rate.",
      "noRate": "Nobody can tell the tax rate of “{line}”. Choose a tax code that names its rate.",
      "needsAnswer": "A question about this switch is still open. Answer it first, then switch it on.",
      "wentAlready": "Something from {day} on is already in the books, or somebody has decided about it. So this first day stays. Nothing was changed.",
      "changed": "This has changed meanwhile. Reload the page, look at it again, then decide.",
      "cardsWent": "Gift cards are already in the books the way you chose before, so this answer stays. With another one, their tax would be missing or counted twice. Ask your tax adviser if it has to change.",
      "notClosed": "Only an entry whose month is closed in the books can go on another day.",
      "noReason": "Write down why.",
      "noTestPayment": "This entry was not left out for a test payment, so there is nothing to take in.",
      "endsByItself": "This stop ends by itself once its cause is gone. You don’t have to do anything.",
      "stuck": "This entry cannot go like this. Open it to see what is wrong and what to do.",
      "cannot": "That is not possible with this entry. Reload it and look at it again.",
      "goesByItself": "There is nothing to see to by hand here. It goes to the books by itself, or it waits for your yes.",
      "seenInComparison": "This was changed in the app, not in the bookkeeping service. Open the comparison of its month and mark it as seen there."
    },
    "stuck": {
      "noMatch": "No account has been chosen for “{line}”. Choose one under Matching, and {number} goes on.",
      "notMatched": "The books no longer know an account or a tax code that {number} uses. Choose it anew under Matching, and {number} goes on.",
      "targetMissing": "The invoice that {number} belongs to is no longer in the books. Put it back there and send {number} again, or leave it out.",
      "refused": "The bookkeeping service did not take {number}. Look there for the cause, then send it again. Or enter it there by hand and leave it out here.",
      "noNumber": "This has no number, and the books need one. Give it a number in the app, then send it.",
      "tooLong": "The number {number} is too long for the books. Shorten it in the app, or enter it there by hand and leave it out here.",
      "zeroDay": "The books take no day that comes to nothing. Enter {number} there by hand if you need it, and leave it out here.",
      "baseMissing": "{number} belongs to an entry that is not in the books. Send that one first, or leave this one out too.",
      "rowTaken": "Part of this is already in another entry. Leave out one of the two.",
      "changedSince": "{number} was changed after somebody said yes to it. Look at it again, then send it.",
      "noAnswer": "The bookkeeping service never answered whether it took {number}. Look for it there. Then say here that it is there, or have it looked for again.",
      "notThere": "{number} is from before your first day here, and it was not found in the books. It is not created. Enter it there by hand, or leave it out.",
      "differs": "{number} is in the books with other figures. Put them right there, or say here that it is the same.",
      "twice": "{number} is in the books twice. Delete one of them there, then have it looked for again.",
      "void": "{number} was voided in the books. Bring it back there, or leave it out here.",
      "numberUsed": "The number {number} belongs to something else in the books. Change one of the two, or say here that it is the same.",
      "notInFile": "The file cannot hold {number}. Change it in the app, or enter it by hand and leave it out here.",
      "sums": "The figures of {number} do not add up, so it was not sent. Check its lines and payments in the app.",
      "planLimit": "Your bookkeeping subscription allows no more of these for now, so {number} was not taken. Take a larger one there or wait for the next month, then send it again. Or enter it there by hand and leave it out here."
    },
    "check": {
      "someOrders": "One or more orders",
      "orderTotal": "{orders}: the parts of the order do not add up to its total. Put it right in the app, or take the order out of the day.",
      "orderPaid": "{orders}: the app counts another sum as paid than its payments come to. Check the payments, or take the order out of the day.",
      "refundTotal": "{orders}: what a refund says came back of each part does not add up to what it handed out. Put it right in the app, or take the order out of the day.",
      "orderState": "{orders}: the order has a status that the app does not explain to the books. Change the status, or take the order out of the day.",
      "orderRate": "{orders}: the order has tax on it, but its tax rate is missing. Enter the rate in the app, or take the order out of the day.",
      "currency": "{orders}: there are two currencies in one order. Put it right in the app, or take the order out of the day.",
      "dayPayments": "{orders}: a payment was counted on this day but not found with its order, or the other way round. Check the payments of the order, or take it out of the day.",
      "daySales": "{orders}: a sale was counted on this day but not found, or the other way round. Check the order, or take it out of the day.",
      "daySides": "{orders}: what was sold and what was paid do not add up to the same sum. Check the order, or take it out of the day.",
      "sample": "{orders}: this is sample data or a test. It never goes to the books. Take it out of the day.",
      "invoiceLines": "{orders}: the lines of the invoice do not add up to its sums. Put it right in the app, or leave it out.",
      "invoiceTotal": "{orders}: net and tax of the invoice do not add up to its total. Put it right in the app, or leave it out.",
      "party": "{orders}: the invoice names no customer. Add one in the app, then it goes on. If the customer was removed, send it to the collective contact, or enter it in the books by hand and leave it out here.",
      "customerRemoved": "{orders}: the customer was removed in the app before this went to the books. It does not go by itself any more. Send it to the collective contact, or enter it in the books by hand and leave it out here.",
      "creditCustomerRemoved": "{orders}: the customer was removed in the app before this credit note went to the books. It does not go by itself any more. Send it without their name, for the invoice that is in the books already. Or enter it by hand and leave it out here."
    },
    "refund": {
      "unnamed": "{order}: {sum} of the refund is for parts that it names no sum for, such as a delivery or a gift card. It was booked to those.",
      "more": "{order}: the refund handed out {sum} more than it says came back. It was booked with the parts of the order that were left.",
      "less": "{order}: the refund handed out {sum} less than it says came back. The sum at each tax rate was lowered to match."
    },
    "why": {
      "dayNotOver": "The day is not over yet. It goes to the books by itself after that.",
      "nextDay": "It goes to the books by itself with the next day.",
      "nextLook": "This day is still being collected. It goes by itself.",
      "onItsWay": "It is on its way to the books. You don’t have to do anything.",
      "needsYes": "It waits for your yes. Look at it, then send it or leave it out.",
      "needsYou": "It is stuck and needs you. Open the entry to see why.",
      "closedMonth": "Its month is closed in the books. Send it on a day of an open month, or leave it out.",
      "correctionsOff": "It was changed after it went, and corrections are switched off. Switch them on. Or put it right in the books by hand, and then say here that you have seen to it.",
      "rowGone": "It is in the books, but was deleted here. Put it right in the books by hand if it was wrong, and then say here that you have seen to it.",
      "sample": "It is in the books, but counts as sample data here. Take it back in the books by hand, and then say here that you have seen to it.",
      "tooOld": "It is too far back to be collected. Enter it in the books by hand, and then say here that you have seen to it.",
      "changed": "It was changed here after it went. Put it right in the books by hand, and then say here that you have seen to it.",
      "changedSums": "It was changed here after it went. It went with {before} and is now {after}. Make sure that the books have {after}, and then say here that you have seen to it.",
      "leftOut": "Somebody left it out. Put it back if it should go to the books. If not, say here that you have seen to it.",
      "testPayment": "Only a test payment was made for it, so it is not in the books. If it was a real sale, say so, and it goes with the next day. You can take that back. If it was only a try, say here that you have seen to it.",
      "open": "It is in the books, but what was sold and what was paid are not the same yet.",
      "incomplete": "Its date or its currency is missing here. Enter it, and it goes to the books by itself.",
      "noOrder": "This payment names no order, so nobody can tell what it is for. Link it to its order. Or enter it in the books by hand, and then say here that you have seen to it.",
      "notSent": "The invoice was never sent. Send it, or take the payment off it.",
      "otherCurrency": "It is in the books in another currency than it has here. Put it right in the books by hand, and then say here that you have seen to it.",
      "byHand": "You put the books right by hand, and it was changed here since. Compare the two, and then say here again that you have seen to it.",
      "byHandSums": "You put the books right by hand, and it was changed here since. It went with {before} and is now {after}. Make sure that the books have {after}, and then say here again that you have seen to it.",
      "realSale": "Only a test payment was made for it. It is in the books because somebody said that it was a real sale.",
      "noWay": "This gift card entry does not say how it was paid, so it was not sent. Enter it in the books by hand, and then say here that you have seen to it.",
      "beforeStart": "It carries a day from before the books began, so it is never booked by itself. If the money came later, put in the day it came, and it goes to the books by itself. If the day is right, make sure that the books have it, and then say here that you have seen to it.",
      "notAsThen": "It was here when the books began, and was deleted or changed since. If it was entered anew with a later day, the books may have that money twice. Put it right in the books by hand if it is wrong there, and then say here that you have seen to it.",
      "notEntered": "Not all of its money was entered in the app. That part of the sale is not in the books, as you said it should be.",
      "cardsDiffer": "What is left on the gift cards is not what the books owe on them, and no other line here says why. Compare the history of the cards with the entries of these days, enter the difference by hand, and then say here that you have seen to it."
    },
    "leftOut": {
      "gone": "It was taken back in the app before it went. There is nothing to do.",
      "beforeStart": "It is from before your first day here. It is not sent, because it is yours to enter.",
      "opening": "This is what was still open on the evening before your first day. It is only for you to compare and is never sent.",
      "nothing": "Everything in it comes to nothing. There is nothing to send.",
      "less": "This was given back before your first day. It is only kept here and is never sent.",
      "nothingOpen": "Nothing was open on the evening before your first day. There is nothing to do.",
      "changed": "You left this day out, and its figures were changed here since. Send the difference, or leave it out if the books are right already.",
      "changedSums": "You left this day out, and its figures were changed here since. It came to {before}, {taxBefore} of it tax, and now comes to {after}, {taxAfter} of it tax. Send the difference, or leave it out if the books are right already.",
      "changedSplit": "You left this day out, and its figures were changed here since. It still comes to {after}, {taxAfter} of it tax, but what was sold or how it was paid is divided differently. Send the difference, or leave it out if the books are right already."
    },
    "line": {
      "atRate": "{line} at {rate}",
      "sales": "Sales",
      "delivery": "Delivery",
      "packs": "Packs",
      "memberships": "Memberships",
      "cards": "Gift cards",
      "open": "Paid in advance or still owed",
      "tips": "Tips",
      "rounding": "Rounding",
      "over": "Cash over or short",
      "cash": "Cash",
      "card": "Card",
      "transfer": "Bank transfer",
      "online": "Online payments",
      "exempt": "Tax-free sales",
      "reverseCharge": "Reverse charge",
      "cardsOther": "Gift cards corrected or ended"
    },
    "collectiveContact": "Various customers",
    "customer": {
      "name": "name",
      "email": "email address",
      "address": "address",
      "taxNumber": "tax number",
      "country": "country"
    },
    "proof": {
      "equal": "Equal: the books hold everything that the app says.",
      "equalSeen": "{count, plural, one {Equal. One line of it was seen to by hand.} other {Equal. # lines of it were seen to by hand.}}",
      "differs": "Not equal yet. The lists say what is missing, and what comes next.",
      "undated": "{count, plural, one {One line has no date. It stands beside the months.} other {# lines have no date. They stand beside the months.}}",
      "undatedMore": "More than {count} lines have no date. The newest of them stand beside the months.",
      "cardsNotSent": "Cards sold in {app} are not sent: {count} in {month}, {sum}. Enter them in the books by hand.",
      "cardsEqual": "The gift cards agree: the books owe as much on them as is left.",
      "cardsDiffer": "The gift cards and the books do not agree yet: {sum} differs, in {apps}. Compare the history of the cards with the entries of these days.",
      "cardsNotAll": "The gift cards agree with what was sent. But {apps} sold or used cards while its days were not sent: {sum} that you enter in the books by hand.",
      "cardsWait": "The gift cards are not compared yet: the days of {apps} have not been looked through."
    }
  },
  "dataKit": {
    "partFailed": "This part of the page could not be loaded. Reload the page to try again."
  },
  "offline": {
    "name": "Without a signal",
    "made": "Made {time}",
    "refused": "Not accepted: {reason}",
    "old": "It is some days old, so it is not sent by itself.",
    "sending": "Being sent now",
    "waits": "Goes by itself when there is a signal",
    "sure": "Take it off this phone? It is not sent.",
    "takeOff": "Take it off",
    "keep": "Keep it",
    "tell": "Tell the office",
    "sendOld": "Send it anyway",
    "nothing": "Nothing is kept on this phone now.",
    "nothingMore": "Without a signal this page will not open here.",
    "memory": "What you save without a signal is lost when this page is closed.",
    "asOf": "No answer from the server. You see it as of {time}.",
    "newerWaits": "A newer version of this page opens once everything is sent.",
    "newer": "A newer version of this page is here.",
    "openNewer": "Open it",
    "count": "{count, plural, =0 {Nothing is waiting to be sent} one {# save is waiting to be sent} other {# saves are waiting to be sent}}",
    "countRefused": "{count, plural, one {# was not accepted} other {# were not accepted}}",
    "title": "Waiting to be sent"
  },
  "kept": {
    "away": "No signal. This page opened from your phone, as of {time}.",
    "back": "The signal is back.",
    "whole": "Open all of Adminium",
    "refused": {
      "title": "Sign in again",
      "body": "What was kept on this phone is gone. Saves that were not sent are still here, and go once you are signed in as the same person.",
      "open": "Sign in"
    },
    "elsewhere": {
      "title": "This page needs a connection",
      "body": "There is no signal just now. What was kept on this phone opens without one.",
      "open": "Open what was kept"
    },
    "noAnswer": "There is no signal, and nothing is kept for this on your phone.",
    "stranded": {
      "title": "Some saves can’t be sent any more",
      "body": "{count, plural, one {# save on this device was} other {# saves on this device were}} made on a page that is no longer in your menu. Nothing sends them now. They are deleted when you sign out."
    }
  },
  "rowsLeft": {
    "title": "{name} left something undone",
    "body": "Rows saved without its answer still wait for it, and Adminium no longer asks by itself: {rows}. Open Add-ons to see them, and to have them worked out or close them."
  },
  "ruleStops": {
    "title": "{name} cannot be asked about {table}",
    "switchedOff": "It is switched off for the app that keeps {table}. Rows saved there wait: {rows}. Switch it on for that app and they are worked out, or close them in Add-ons.",
    "notConnected": "It is not connected any more to the app that keeps {table}. Rows saved there wait: {rows}. Connect it again and they are worked out, or close them in Add-ons.",
    "ruleOff": "Its rule on {table} is switched off. Rows saved there before wait: {rows}. Switch the rule on and they are worked out, or close them in Add-ons.",
    "invalid": "Its rule on {table} names something the add-on does not have. Rows saved there wait: {rows}. Update the app or the add-on, or change the rule, and they are worked out. You can also close them in Add-ons."
  }
} as const;
