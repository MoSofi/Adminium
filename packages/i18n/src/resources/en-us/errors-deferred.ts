// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/errors.json (its POSTING_REASON, CHECK_REASON, ADJUST_REASON, landing groups: en-US's deferred part of `errors`) — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "POSTING_REASON": {
    "out-of-stock": "There is not enough of this left.",
    "expired": "This has expired.",
    "needs-batch": "Choose which batch this comes from.",
    "not-valid": "This code is not valid.",
    "inactive": "This is not active yet.",
    "void": "This has been cancelled.",
    "empty": "Nothing is left on this.",
    "used-up": "This has been used up.",
    "over-limit": "This would go over a limit.",
    "needs-customer": "This needs a customer whose address is confirmed.",
    "refund-over": "This is more than was paid this way.",
    "not-allowed": "This is not allowed here.",
    "blocked": "This is blocked and cannot be used.",
    "number-known": "This number is already in stock.",
    "number-unknown": "This number is not in stock.",
    "not-ours": "These goods belong to somebody else.",
    "mapped-changed": "This row still holds something: put it back first, then change it.",
    "receipt-open": "This still holds something: put it back first.",
    "one-at-a-time": "These rows are saved one at a time.",
    "add-on-unavailable": "The add-on this depends on cannot be asked right now, so this cannot be saved.",
    "add-on-off": "The add-on behind this is switched off right now, so nothing new of it can be used here.",
    "add-on-keeps": "This keeps what it has from an add-on that is switched off right now. It can still be paid or cancelled, but not changed like this until the add-on is on again.",
    "add-on-holds": "The add-on “{name}” has something of its own on this row and is switched off here. Switch it on first, then save this again.",
    "add-on-holds-away": "The add-on “{name}” has something of its own on this row and cannot be asked right now. Add-ons in Studio says what it needs. Save this again after that.",
    "add-on-holds-unread": "Nobody can tell right now whether the add-on “{name}” has something of its own on this row, so this was not saved. Add-ons in Studio says what it needs. Save this again after that.",
    "planner-failed": "The add-on this depends on did not answer as it should, so nothing was saved.",
    "too-large": "This is more than can be saved in one go.",
    "too-much": "This is more than can be taken in one go. Make it smaller, or send it in two parts.",
    "rows-waiting": "Rows saved before this are still being worked out: {waiting}. This needs them first, so it was not saved. Try again in a moment. If they go on waiting, Add-ons in Studio shows which they are and what to do.",
    "hooked": "Project code changes a table the add-on keeps, so nothing can be recorded there during a save.",
    "guarded": "A table the add-on keeps has a lock of its own, so nothing can be recorded there during a save.",
    "card-pays-card": "This cannot be paid for this way.",
    "too-many-tries": "That was wrong too many times. Wait a while, then try again."
  },
  "CHECK_REASON": {
    "too-long": "The words are too long for this part of the design.",
    "required-empty": "A part of the design that must be filled in is empty.",
    "font-not-allowed": "This font is not one the design offers.",
    "size-out-of-range": "This size is outside what the design allows.",
    "colour-not-allowed": "This colour is not one the design offers.",
    "choice-not-allowed": "This choice is not one the design offers.",
    "part-locked": "This part of the design cannot be changed.",
    "file-missing": "The design needs a file that is not there.",
    "file-kind": "This kind of file cannot be used here.",
    "design-unknown": "This design cannot be found.",
    "format-unknown": "This design was saved in a way this shop cannot read.",
    "feature-not-paid": "The design uses something that is not paid for on this line.",
    "feature-not-used": "This line pays for something the design does not use.",
    "feature-paid-twice": "This line pays for the same thing twice.",
    "design-too-large": "This design is too large to be checked.",
    "check-unavailable": "Designs cannot be checked right now, so this cannot be saved.",
    "check-failed": "The add-on that checks designs did not answer as it should, so nothing was saved."
  },
  "ADJUST_REASON": {
    "unknown": "No code like this is on offer here.",
    "used-up": "This code has been used as many times as it can be.",
    "needs-minimum": "This code needs a spend of {amount} or more.",
    "not-for-these-items": "This code is not for anything on this order.",
    "needs-sign-in": "This code is for a signed-in customer.",
    "needs-customer": "Name the customer first: this code is kept for one use each.",
    "over-ceiling": "This is more than you may take off. The most is {max}.",
    "expired": "This code has expired.",
    "inactive": "This code is not active.",
    "void": "This code was voided.",
    "not-yet": "This code cannot be used yet.",
    "over-limit": "This customer has used this code as often as it allows.",
    "frozen": "This order’s price stands: it cannot be changed any more.",
    "not-allowed": "You may not change this.",
    "refund-over": "This is more than is left to give back."
  },
  "landing": {
    "unparsable": "This page can’t be published: its published copy isn’t a page Adminium can draw.",
    "marked": "This page can’t be published while a section still carries Milo’s mark. Look at each one first.",
    "slug": "This page can’t be published at that address. Use lower-case letters, digits and dashes, and not a word the addresses use.",
    "slugTaken": "Another page already has this address.",
    "assistant": "Milo can write a page’s draft, but never publish it or change whether it’s live.",
    "draftFailed": "Milo couldn’t write a page from that. Try again, or describe the page in other words."
  }
} as const;
