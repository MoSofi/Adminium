// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/xStatus.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "steps": "Progress",
  "allSteps": "All steps",
  "state": {
    "done": "Done",
    "now": "Now",
    "next": "Still to come",
    "stopped": "Ended here"
  },
  "yes": "Yes",
  "no": "No",
  "more": "There are more than are shown here.",
  "zone": "Times are local to the business ({zone}).",
  "private": "Anyone who has this link can see this page.",
  "dead": {
    "title": "This link doesn’t work any more",
    "body": "It may have ended, or a newer one may have taken its place. Ask the business that sent it for a new link."
  },
  "ask": {
    "thanks": "Thank you",
    "thanksBody": "Your answer has arrived.",
    "answered": "This was already answered",
    "answeredBody": "The answer below is the one that counts.",
    "changed": "Something has changed",
    "changedBody": "Nothing was sent. Please look at it again and answer what stands here now.",
    "newer": "There is a newer one",
    "newerBody": "The one you were reading no longer counts. This one replaces it.",
    "expired": "This is no longer valid",
    "expiredBody": "Its last day has passed. Ask the business for a new one.",
    "gone": "There is nothing to answer any more",
    "goneBody": "The business took it back. You will get a new one, or a call.",
    "call": "Please call for an amount like this",
    "callBody": "The business agrees to larger amounts in person. Your choices are kept.",
    "tries": "Please wait a little",
    "triesBody": "This was tried too often. Try again in ten minutes, or call the business.",
    "offline": "No connection",
    "offlineBody": "Your choices are kept. Send them again when you are connected: they count once.",
    "added": "New: {name}",
    "price": "{name}: {now} instead of {before}",
    "reworded": "Described differently: {name}",
    "removed": "No longer on it: {name}",
    "changes": "What changed",
    "picture": "Picture {n} of {name}",
    "chosen": "Chosen",
    "tax": "includes {amount} VAT",
    "before": "You agreed to {before} before. Together that would be {all}.",
    "valid": "Valid until {day}.",
    "terms": "Terms of the business",
    "over": "The business asks you to call for an amount like this.",
    "declining": "You are about to say no to everything here.",
    "decline": "Decline",
    "declineAll": "Decline everything",
    "sending": "Sending your answer …",
    "every": "Please say yes or no to every line.",
    "still": "Still open: {names}",
    "close": "Close",
    "ranOut": "This is no longer valid. Ask the business for a new one.",
    "done": "This was answered.",
    "how": {
      "link": "Answered here on {at}.",
      "phone": "Noted on the phone on {at}.",
      "counter": "Noted at the counter on {at}.",
      "message": "Noted from a message of {at}."
    },
    "saidNone": "You said no to everything.",
    "saidSome": "You said yes to {yes} of {all}.",
    "yes": "You said yes",
    "no": "You said no",
    "mind": "Changed your mind? Call soon: the work may already have begun.",
    "print": "Print",
    "apart": "“{name}” is taken off only when you say yes to everything. For anything else, call the business."
  },
  "pay": {
    "due": "To pay",
    "go": "Pay now",
    "not": "It cannot be paid online right now. You can pay the business directly."
  },
  "say": {
    "title": "Contact",
    "about": "What is it about?",
    "call": "Please call me",
    "question": "Ask a question",
    "count": "{n} of {max} characters.",
    "notAnswer": "This is not an answer. Your choices are kept.",
    "send": "Send the question",
    "called": "The business knows that you want a call. You can still answer here.",
    "calledPlain": "The business knows that you want a call.",
    "asked": "Your question was sent.",
    "offline": "It was not sent. Check your connection and try again."
  },
  "busy": {
    "title": "This page can’t be shown right now",
    "body": "Your link still works. Wait a minute, then try again."
  }
} as const;
