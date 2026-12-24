// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "Keine Verbindung.",
    "kept": "Buchungen bleiben hier gespeichert.",
    "count": "{n} gespeichert",
    "sending": "{n} werden gesendet",
    "wait": "Einen Moment.",
    "stuck": "Dieses Tablet funktioniert gerade nicht. Sagen Sie Ihrer Leitung Bescheid.",
    "left": "Einige Buchungen konnten noch nicht übergeben werden. Sie gehen später von selbst raus."
  },
  "time": {
    "label": "Schließt von selbst. Jede Berührung startet neu."
  },
  "pad": {
    "label": "Ziffern",
    "next": "Weiter",
    "delete": "Löschen"
  },
  "pin": {
    "notYou": "Nicht Sie?",
    "digit": "Ziffer {i} von {n}",
    "four": "Ihre vier Ziffern",
    "six": "Ihre sechs Ziffern",
    "start": "Ich habe einen Startcode"
  },
  "names": {
    "around": "Gerade dran",
    "everybody": "Alle",
    "in": "da",
    "until": "bis {time}",
    "letters": "Buchstaben",
    "number": "Tippen Sie Ihre Personalnummer"
  },
  "none": {
    "body": "Bitten Sie Ihre Leitung um einen Startcode.",
    "have": "Ich habe einen Code"
  },
  "noted": {
    "title": "Notiert, {time}.",
    "body": "Ihre Leitung sieht es sich an.",
    "later": "Es wird geprüft, sobald die Verbindung wieder da ist.",
    "soon": "Es wird gleich geprüft.",
    "stuck": "Die Buchung bleibt auf diesem Tablet, bis es wieder funktioniert. Sagen Sie Ihrer Leitung Bescheid.",
    "left": "Die Buchung bleibt auf diesem Tablet und geht später von selbst raus. Sagen Sie Ihrer Leitung Bescheid.",
    "again": "PIN noch einmal eingeben"
  },
  "acts": {
    "close": "Zurück zu den Namen",
    "ask": "Was möchten Sie tun?",
    "morning": "Guten Morgen, {name}.",
    "hello": "Hallo, {name}.",
    "evening": "Guten Abend, {name}.",
    "else": "Etwas anderes",
    "newCode": "Ihr Startcode wurde neu erstellt: {day}",
    "newCodeBy": "{who} hat Ihnen einen neuen Startcode erstellt: {day}",
    "yes": "ja",
    "no": "nein"
  },
  "code": {
    "title": "Tippen Sie Ihren Startcode",
    "body": "Sechs Ziffern, von Ihrer Leitung.",
    "old": "Dieser Startcode ist älter als 24 Stunden. Bitten Sie Ihre Leitung um einen neuen.",
    "later": "Hier gerade nicht möglich.",
    "wait": "Versuchen Sie es in einer Minute noch einmal.",
    "off": "Keine Verbindung.",
    "offBody": "Ein Startcode braucht eine. Versuchen Sie es wieder, sobald sie da ist."
  },
  "choose": {
    "four": "Wählen Sie vier Ziffern",
    "six": "Wählen Sie sechs Ziffern",
    "body": "Nur Sie kennen sie.",
    "easy": "{digits} ist leicht zu erraten. Nehmen Sie eine andere.",
    "differ": "Die beiden waren nicht gleich. Beginnen Sie noch einmal.",
    "again": "Noch einmal dieselben",
    "done": "Ihre PIN ist festgelegt.",
    "doneBody": "Nächstes Mal: Ihr Name, dann diese Ziffern.",
    "doneNumber": "Nächstes Mal: Ihre Nummer, dann diese Ziffern."
  },
  "gone": {
    "off": "Dieses Tablet ist gerade ausgeschaltet.",
    "title": "Dieses Tablet ist nicht verbunden.",
    "body": "Fragen Sie Ihre Leitung.",
    "retry": "Es wird von selbst neu versucht."
  },
  "connect": {
    "title": "Dieses Tablet verbinden",
    "body": "Tippen Sie die sechs Ziffern vom Bildschirm Ihrer Leitung.",
    "old": "Diese sechs Ziffern sind abgelaufen. Sie gelten 10 Minuten. Bitten Sie um neue.",
    "wrong": "Diese sechs Ziffern passen nicht. Tippen Sie sie noch einmal.",
    "wait": "Zu viele Versuche. Warten Sie zehn Minuten.",
    "done": "Verbunden: {place}",
    "doneBody": "Alle an diesem Standort können hier jetzt stempeln."
  }
} as const;
