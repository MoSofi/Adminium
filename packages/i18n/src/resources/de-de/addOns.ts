// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "Dieses Add-on ist nicht installiert",
    "body": "Die aufgerufene Seite gehört zu einem Add-on, das auf diesem Server nicht installiert oder abgeschaltet ist. Eine Administratorin oder ein Administrator kann es in der Verwaltung installieren."
  },
  "unknown": {
    "title": "Seite nicht vorhanden",
    "body": "Dieses Add-on ist installiert, hat unter dieser Adresse aber keine Seite."
  },
  "retry": "Erneut versuchen",
  "noBundle": {
    "title": "Diese Seite konnte nicht geladen werden",
    "body": "Das Add-on kündigt diese Seite an, liefert die zugehörige Datei aber nicht mit. Eine erneute Installation oder eine neuere Version behebt das."
  },
  "failed": {
    "title": "Diese Seite konnte nicht geladen werden",
    "body": "Der Code des Add-ons konnte nicht geladen werden oder stimmte nicht mit dem bei der Installation erfassten Fingerabdruck überein. Es wurde nichts davon ausgeführt."
  },
  "refused": {
    "body": "Der Code der Seite wurde geladen, aber der Server hat eine ihrer Anfragen abgelehnt: {reason}"
  },
  "crashed": {
    "body": "Der Code der Seite wurde geladen, ist dann aber mit einem Fehler stehen geblieben: {reason}"
  },
  "listFailed": {
    "body": "Die Liste der installierten Add-ons konnte nicht gelesen werden, daher lässt sich nicht bestimmen, welche Datei diese Seite laden soll."
  },
  "tooOld": {
    "title": "Diese Seite braucht ein neueres Adminium",
    "body": "Die Seite dieses Add-ons wurde für eine neuere Version von Adminium gebaut als diese. Ein Update von Adminium öffnet sie; von der Seite wurde nichts ausgeführt."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} hat ein Konto verbunden",
      "connectedBody": "{person} ist jetzt als {account} mit {provider} verbunden.",
      "refusedTitle": "{provider} hat die App dieses Servers abgelehnt",
      "refusedBody": "Prüfen Sie die für {provider} gespeicherte Client-ID und das Secret. Niemand muss sich neu verbinden: Die Verbindungen laufen weiter, sobald die App akzeptiert wird.",
      "clashTitle": "{person} hat eine Kalenderüberschneidung",
      "clashBody": "Eine belegte Zeit im Kalender von {person} überschneidet sich jetzt mit einer Buchung. Öffnen Sie die Buchung, um sie zu verschieben oder beizubehalten.",
      "staleTitle": "Die belegten Zeiten von {person} wurden entfernt",
      "staleBody": "{person} hat sich seit 7 Tagen nicht neu verbunden, daher blockiert dieser Kalender keine Zeiten mehr.",
      "removedTitle": "{person} hat den Kalender {calendar} entfernt",
      "removedBody": "Er wurde zweimal innerhalb einer Woche gelöscht. Buchungen gehen daher nicht mehr in den Kalender von {person}, bis die Person sie wieder einschaltet.",
      "remadeTitle": "Der Kalender {calendar} wurde neu angelegt",
      "remadeBody": "Er wurde aus dem Konto von {person} gelöscht und daher mit den kommenden Buchungen neu angelegt.",
      "silentTitle": "Änderungen aus dem Kalender von {person} kommen verspätet an",
      "silentBody": "Die sofortigen Aktualisierungen haben aufgehört. Änderungen kommen jetzt mit der regelmäßigen Prüfung, innerhalb von etwa 12 Minuten.",
      "secretEndingTitle": "Das Client-Secret von {provider} endet am {date}",
      "secretEndingBody": "Erstellen Sie vor diesem Tag ein neues Client-Secret und fügen Sie es in die Einrichtungsanleitung ein, sonst stoppt jede Verbindung zu {provider}. Niemand muss sich neu verbinden.",
      "unreadableTitle": "Ein Kalender von {person} kann nicht mehr gelesen werden",
      "unreadableBody": "Er wurde gelöscht oder wird nicht mehr geteilt. Deshalb zählt er nicht mehr als belegt und blockiert die Zeiten von {person} nicht mehr. Die anderen Kalender tun das weiterhin.",
      "namesLeftTitle": "Im Kalender von {person} steht möglicherweise noch der Name eines Kunden",
      "namesLeftBody": "Einige Termine im Kalender {calendar} konnten nicht entfernt werden, bevor diese Verbindung endete. Bitte {person}, sie dort zu löschen."
    }
  },
  "answers": {
    "refused": {
      "title": "Ein Datensatz konnte nicht aus {addOn} aktualisiert werden",
      "body": "{table}, Datensatz {row}: Die Datenbank hat abgelehnt, was {addOn} gemeldet hat. {addOn} selbst ist auf dem neuesten Stand. Im Audit-Log steht jeder betroffene Datensatz.",
      "bodyReason": "{table}, Datensatz {row}: {reason} {addOn} selbst ist auf dem neuesten Stand. Im Audit-Log steht jeder betroffene Datensatz."
    }
  }
} as const;
