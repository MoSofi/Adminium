// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "No connection.",
    "kept": "Taps are kept here.",
    "count": "{n} kept",
    "sending": "Sending {n}",
    "wait": "One moment.",
    "stuck": "This tablet is not working just now. Tell your lead.",
    "left": "Some taps could not be handed in yet. They go later by themselves."
  },
  "time": {
    "label": "Closes by itself. Any touch starts it again."
  },
  "pad": {
    "label": "Digits",
    "next": "Next",
    "delete": "Delete"
  },
  "pin": {
    "notYou": "Not you?",
    "digit": "Digit {i} of {n}",
    "four": "Your four digits",
    "six": "Your six digits",
    "start": "I have a start code"
  },
  "names": {
    "around": "Around now",
    "everybody": "Everybody",
    "in": "in",
    "until": "until {time}",
    "letters": "Letters",
    "number": "Type your staff number"
  },
  "none": {
    "body": "Ask your lead for a start code.",
    "have": "I have a code"
  },
  "noted": {
    "title": "Noted {time}.",
    "body": "Your lead will check it.",
    "later": "It is checked when the line is back.",
    "soon": "It is checked in a moment.",
    "stuck": "It stays on this tablet until it works again. Tell your lead.",
    "left": "It stays on this tablet and goes later by itself. Tell your lead.",
    "again": "Type my PIN again"
  },
  "acts": {
    "close": "Back to the names",
    "ask": "What do you want to do?",
    "morning": "Good morning, {name}.",
    "hello": "Hello, {name}.",
    "evening": "Good evening, {name}.",
    "else": "Something else",
    "newCode": "Your start code was made new on {day}",
    "newCodeBy": "{who} made you a new start code on {day}",
    "yes": "yes",
    "no": "no"
  },
  "code": {
    "title": "Type your start code",
    "body": "Six digits, from your lead.",
    "old": "This start code is older than 24 hours. Ask your lead for a new one.",
    "later": "Not possible here just now.",
    "wait": "Try again in a minute.",
    "off": "No connection.",
    "offBody": "A start code needs one. Try again when it is back."
  },
  "choose": {
    "four": "Choose four digits",
    "six": "Choose six digits",
    "body": "Only you know them.",
    "easy": "{digits} is easy to guess. Take another one.",
    "differ": "The two were not the same. Start again.",
    "again": "Once more, the same",
    "done": "Your PIN is set.",
    "doneBody": "Next time: your name, then these digits.",
    "doneNumber": "Next time: your number, then these digits."
  },
  "gone": {
    "off": "This tablet is switched off just now.",
    "title": "This tablet is not connected.",
    "body": "Ask your lead.",
    "retry": "It tries again by itself."
  },
  "connect": {
    "title": "Connect this tablet",
    "body": "Type the six digits from your lead’s screen.",
    "old": "These six digits have run out. They live for 10 minutes. Ask for new ones.",
    "wrong": "These six digits do not fit. Type them again.",
    "wait": "Too many tries. Wait ten minutes.",
    "done": "Connected: {place}",
    "doneBody": "Everybody at this place can clock in here now."
  }
} as const;
