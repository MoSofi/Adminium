// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "Ingen forbindelse.",
    "kept": "Registreringer gemmes her.",
    "count": "{n} gemt",
    "sending": "Sender {n}",
    "wait": "Et øjeblik.",
    "stuck": "Denne tablet virker ikke lige nu. Sig det til din leder.",
    "left": "Nogle registreringer kunne ikke afleveres endnu. De sendes senere af sig selv."
  },
  "time": {
    "label": "Lukker af sig selv. Hver berøring starter forfra."
  },
  "pad": {
    "label": "Cifre",
    "next": "Næste",
    "delete": "Slet"
  },
  "pin": {
    "notYou": "Ikke dig?",
    "digit": "Ciffer {i} af {n}",
    "four": "Dine fire cifre",
    "six": "Dine seks cifre",
    "start": "Jeg har en startkode"
  },
  "names": {
    "around": "Lige nu",
    "everybody": "Alle",
    "in": "mødt",
    "until": "til {time}",
    "letters": "Bogstaver",
    "number": "Tast dit medarbejdernummer"
  },
  "none": {
    "body": "Bed din leder om en startkode.",
    "have": "Jeg har en kode"
  },
  "noted": {
    "title": "Noteret kl. {time}.",
    "body": "Din leder ser på det.",
    "later": "Det kontrolleres, når forbindelsen er tilbage.",
    "soon": "Det kontrolleres om et øjeblik.",
    "stuck": "Registreringen bliver på denne tablet, til den virker igen. Sig det til din leder.",
    "left": "Registreringen bliver på denne tablet og sendes senere af sig selv. Sig det til din leder.",
    "again": "Tast min PIN igen"
  },
  "acts": {
    "close": "Tilbage til navnene",
    "ask": "Hvad vil du gøre?",
    "morning": "Godmorgen, {name}.",
    "hello": "Hej, {name}.",
    "evening": "Godaften, {name}.",
    "else": "Noget andet",
    "newCode": "Din startkode blev lavet på ny: {day}",
    "newCodeBy": "{who} har lavet en ny startkode til dig: {day}",
    "yes": "ja",
    "no": "nej"
  },
  "code": {
    "title": "Tast din startkode",
    "body": "Seks cifre fra din leder.",
    "old": "Startkoden er mere end 24 timer gammel. Bed din leder om en ny.",
    "later": "Ikke muligt her lige nu.",
    "wait": "Prøv igen om et minut.",
    "off": "Ingen forbindelse.",
    "offBody": "En startkode kræver en. Prøv igen, når den er tilbage."
  },
  "choose": {
    "four": "Vælg fire cifre",
    "six": "Vælg seks cifre",
    "body": "Kun du kender dem.",
    "easy": "{digits} er let at gætte. Vælg et andet tal.",
    "differ": "De to var ikke ens. Begynd forfra.",
    "again": "Én gang til, de samme",
    "done": "Din PIN er valgt.",
    "doneBody": "Næste gang: dit navn, så disse cifre.",
    "doneNumber": "Næste gang: dit nummer, så disse cifre."
  },
  "gone": {
    "off": "Denne tablet er slået fra lige nu.",
    "title": "Denne tablet er ikke forbundet.",
    "body": "Spørg din leder.",
    "retry": "Den prøver igen af sig selv."
  },
  "connect": {
    "title": "Forbind denne tablet",
    "body": "Tast de seks cifre fra din leders skærm.",
    "old": "De seks cifre er udløbet. De gælder i 10 minutter. Bed om nye.",
    "wrong": "De seks cifre passer ikke. Tast dem igen.",
    "wait": "For mange forsøg. Vent ti minutter.",
    "done": "Forbundet: {place}",
    "doneBody": "Alle på dette sted kan nu stemple ind her."
  }
} as const;
