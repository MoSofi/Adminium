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
      "namesLeftBody": "Some events in the {calendar} calendar could not be removed before this connection ended. Ask {person} to delete them there."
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
