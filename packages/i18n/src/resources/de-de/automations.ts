// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "Automatisierungsregeln",
    "subtitle": "Lösen Sie Abläufe automatisch aus, wenn etwas passiert.",
    "new": "Neue Regel",
    "empty": {
      "title": "Noch keine Regeln",
      "body": "Erstellen Sie eine Regel, damit Schritte automatisch laufen, wenn etwas passiert."
    },
    "none": "Wählen Sie eine Regel, um ihren Ablauf zu sehen"
  },
  "kpi": {
    "activeRules": "Aktive Regeln",
    "runsToday": "Läufe heute",
    "successRate": "Erfolgsquote",
    "timeSaved": "Gesparte Zeit (Mon.)"
  },
  "filter": {
    "all": "Alle",
    "active": "Aktiv",
    "paused": "Pausiert"
  },
  "card": {
    "runs": "Läufe",
    "success": "Erfolg",
    "never": "Nie gelaufen",
    "toggle": "Umschalten"
  },
  "status": {
    "active": "Aktiv",
    "paused": "Pausiert"
  },
  "flow": {
    "steps": "{count, plural, one {# Schritt} other {# Schritte}}",
    "saves": "spart {time} / Lauf",
    "runs30d": "Läufe 30 T.",
    "success": "Erfolg",
    "test": "Testen",
    "running": "Läuft",
    "noSample": "Kein Datensatz zum Testen – legen Sie zuerst einen an",
    "menu": "Regelaktionen"
  },
  "menu": {
    "rename": "Umbenennen",
    "duplicate": "Duplizieren",
    "delete": "Löschen"
  },
  "delete": {
    "title": "{name} löschen?",
    "body": "Der Verlauf der Läufe geht mit. Das lässt sich nicht rückgängig machen.",
    "confirm": "Löschen",
    "cancel": "Abbrechen"
  },
  "save": {
    "unsaved": "Nicht gespeichert",
    "saving": "Wird gespeichert…",
    "saved": "Alles gespeichert",
    "action": "Speichern"
  },
  "guard": {
    "title": "Ohne Speichern verlassen?",
    "body": "Ihre Änderungen an dieser Regel gehen verloren.",
    "stay": "Weiter bearbeiten",
    "leave": "Verlassen"
  },
  "toast": {
    "saved": "Regel gespeichert",
    "enabled": "{name} ist an",
    "paused": "{name} ist pausiert",
    "incomplete": "Schließen Sie „{step}“ ab, bevor Sie die Regel einschalten",
    "duplicated": "{name} dupliziert",
    "deleted": "{name} gelöscht",
    "failed": "Das wurde nicht gespeichert – {reason}",
    "unfilled": "„{step}“ sendet {names} unverändert – nichts füllt es"
  },
  "canvas": {
    "insert": "Hier Schritt einfügen",
    "addStep": "Schritt hinzufügen",
    "remove": "Schritt entfernen"
  },
  "kind": {
    "trigger": "AUSLÖSER",
    "condition": "FILTER",
    "branch": "WENN / SONST",
    "wait": "VERZÖGERUNG",
    "action": "AKTION"
  },
  "branch": {
    "ifMatches": "Wenn zutrifft",
    "otherwise": "Sonst"
  },
  "picker": {
    "title": "Schritt hinzufügen",
    "before": "Vor · {title}",
    "end": "Am Ende des Ablaufs",
    "inBranch": "Im Zweig · {label}",
    "actions": "Aktionen",
    "logic": "Logik",
    "close": "Schließen",
    "addOns": "Aus Add-ons",
    "addOnStep": "{addOn}: {step}"
  },
  "pick": {
    "email": "E-Mail senden",
    "emailDesc": "Aus einer gespeicherten Vorlage",
    "notification": "Benachrichtigung senden",
    "notificationDesc": "Personen auf diesem Server informieren",
    "create": "Datensatz anlegen",
    "createDesc": "Eine Zeile in einer Tabelle anlegen",
    "update": "Feld aktualisieren",
    "updateDesc": "In einen Datensatz zurückschreiben",
    "webhook": "Webhook aufrufen",
    "webhookDesc": "Daten überallhin senden",
    "slack": "Slack-Nachricht",
    "slackDesc": "In einem Kanal posten",
    "branch": "Wenn/Sonst-Verzweigung",
    "branchDesc": "In zwei Pfade aufteilen",
    "filter": "Nur fortfahren, wenn",
    "filterDesc": "Anhalten, wenn nicht zutrifft",
    "wait": "Warten / Verzögern",
    "waitDesc": "Vor dem nächsten Schritt pausieren",
    "stop": "Ablauf stoppen",
    "stopDesc": "Diesen Lauf hier beenden",
    "document": "Dokument erstellen",
    "digest": "Jeder Person eine Übersicht senden",
    "digestDesc": "Je eine E-Mail mit den eigenen Zeilen",
    "text": "SMS senden",
    "textDesc": "Eine kurze SMS aus einer SMS-Vorlage"
  },
  "node": {
    "email": {
      "sub": "Vorlage · auswählen",
      "summary": "Vorlage · {template} → {to}"
    },
    "notification": {
      "sub": "Empfänger auswählen",
      "summary": "An · {who}"
    },
    "create": {
      "sub": "Tabelle · auswählen",
      "summary": "{table} · {count} Werte"
    },
    "update": {
      "sub": "Wert setzen",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON-Payload",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "Kanal · Webhook-URL hinzufügen",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "Warten / Verzögern",
      "sub": "Pause von {duration}"
    },
    "stop": {
      "title": "Ablauf stoppen",
      "sub": "Beendet den Lauf"
    },
    "condition": {
      "empty": "Bedingung festlegen"
    },
    "trigger": {
      "record": "Wenn ein Datensatz in {table} {event} wird",
      "interval": "Alle {minutes} Minuten",
      "daily": "Täglich um {time}",
      "weekly": "Wöchentlich am {day} um {time}",
      "monthly": "Monatlich am {day}. um {time}",
      "sub": "Auslöser · {event}",
      "figure": "Wenn {figure} eine Grenze überschreitet"
    },
    "document": {
      "summary": "Erstellt ein Dokument"
    },
    "digest": {
      "summary": "{template} · {count, plural, one {# Abschnitt} other {# Abschnitte}}"
    },
    "text": {
      "sub": "Vorlage · auswählen",
      "summary": "SMS · {template} → {to}"
    }
  },
  "event": {
    "created": "angelegt",
    "updated": "aktualisiert",
    "deleted": "gelöscht"
  },
  "insp": {
    "stepName": "Schrittname",
    "description": "Beschreibung",
    "condition": "Bedingung",
    "lookAt": "Betrachten",
    "thisRecord": "Diesen Datensatz",
    "related": "Verknüpfte Datensätze",
    "field": "Feld",
    "value": "Wert",
    "countOf": "Anzahl von",
    "where": "wobei",
    "isThisRecords": "gleich dem Wert dieses Datensatzes in",
    "andWhere": "und wobei",
    "branchLabels": "Zweigbezeichnungen",
    "onError": "Bei Fehler fortfahren",
    "onErrorBody": "Spätere Schritte auch dann ausführen, wenn dieser fehlschlägt",
    "moveUp": "Nach oben",
    "moveDown": "Nach unten",
    "duplicate": "Duplizieren",
    "delete": "Löschen",
    "close": "Schließen",
    "settings": "Einstellungen",
    "documentNote": "Dieser Schritt gehört zu einer Dokumentzuordnung. Was er erstellt und an wen es gesendet wird, ändern Sie unter Verwaltung › Dokumentzuordnungen.",
    "wordsIs": "{link}: {addOn} meldet {state}",
    "wordsNot": "{link}: {addOn} meldet nicht {state}",
    "wordsIn": "vorrätig",
    "wordsLow": "knapp",
    "wordsOut": "ausverkauft",
    "wordsNote": "Ein Add-on beantwortet das. Solange das Add-on aus ist oder nicht antworten kann, ist es falsch."
  },
  "op": {
    "is": "ist",
    "isNot": "ist nicht",
    "contains": "enthält",
    "gt": "ist größer als",
    "lt": "ist kleiner als",
    "isEmpty": "ist leer",
    "notEmpty": "ist nicht leer",
    "withinNext": "liegt in den nächsten",
    "withinLast": "liegt in den letzten",
    "moreThanAgo": "war vor mehr als …",
    "moreThanAhead": "liegt mehr als … in der Zukunft"
  },
  "unit": {
    "minutes": "{count, plural, one {Minute} other {Minuten}}",
    "hours": "{count, plural, one {Stunde} other {Stunden}}",
    "days": "{count, plural, one {Tag} other {Tage}}"
  },
  "trig": {
    "title": "Auslöser",
    "kind": "Wann",
    "record": "Ein Datensatz wird {event}",
    "schedule": "Nach Zeitplan",
    "table": "Tabelle",
    "changed": "Nur wenn sich diese Spalte ändert",
    "anyColumn": "Beliebige Spalte",
    "watch": {
      "on": "Beobachtet auch Zeilen, die außerhalb von Adminium geschrieben werden · jede Minute · über {column}",
      "off": "Beobachtung ist aus: Diese Tabelle hat keine Spalte in der Form „{shape}“ und keinen aufsteigenden Schlüssel – nur Schreibvorgänge über Adminium lösen diese Regel aus",
      "deleted": "Gelöschte Zeilen lassen sich nicht beobachten; nur Löschungen über Adminium lösen diese Regel aus",
      "fromNow": "Zeilen ab jetzt"
    },
    "when": "Nur wenn",
    "every": "Alle",
    "at": "Um",
    "timezone": "Zeitzone",
    "forEach": "Für jeden Datensatz aus",
    "forEachWhere": "wobei",
    "noTable": "Keine Tabelle — ein Lauf pro Tick",
    "once": "Einmal pro Datensatz",
    "onceBody": "Ein Datensatz, der bereits zutraf, läuft nicht erneut",
    "timeSaved": "Gesparte Zeit pro Lauf",
    "timeSavedBody": "Minuten, die eine Person gebraucht hätte – erscheint als „spart“ an der Regel",
    "addCondition": "Bedingung hinzufügen",
    "connection": "Verbindung",
    "perSpell": "Erneut, wenn es wieder zutrifft",
    "perSpellBody": "Ein Datensatz, der nicht mehr zutrifft und später wieder zutrifft, läuft erneut: einmal je solcher Phase"
  },
  "sched": {
    "interval": "Intervall",
    "daily": "Täglich",
    "weekly": "Wöchentlich",
    "monthly": "Monatlich"
  },
  "email": {
    "template": "Vorlage",
    "to": "An",
    "toField": "E-Mail dieses Datensatzes",
    "toFixed": "Adressen",
    "column": "Spalte",
    "addresses": "Adresse hinzufügen…",
    "placeholders": "Platzhalter",
    "ph": {
      "appOwned": "Diese Vorlage gehört zu einer App, die diese Werte beim Senden selbst einsetzt. Eine Regel füllt nur, was hier markiert ist.",
      "hint": "Was die Vorlage liest und was jeden Platzhalter füllt.",
      "record": "Aus diesem Datensatz",
      "rule": "Von der Regel gefüllt",
      "mapped": "Von diesem Schritt gefüllt",
      "backup": "Hat eigenen Ersatztext",
      "unfilled": "Nicht gefüllt",
      "fillWith": "{token} füllen mit",
      "text": "Ein Text",
      "textFor": "Text für {token}"
    },
    "notAddress": "{column} ist keine Adresse. Wähle eine Spalte, die eine enthält.",
    "templatesOff": "{count, plural, one {# Vorlage ist} other {# Vorlagen sind}} ausgeschaltet und wird hier nicht gezeigt.",
    "templatesOffLink": "E-Mail-Vorlagen öffnen",
    "findColumn": "Spalte suchen…",
    "noColumn": "Keine Spalte passt.",
    "addressColumns": "Adressspalten",
    "thisTable": "Diese Tabelle · {table}",
    "fromLink": "Über {link} · {table}.{column}",
    "toStaff": "Die Person an diesem Datensatz"
  },
  "notif": {
    "to": "Senden an",
    "roles": "Alle mit einer Rolle",
    "users": "Bestimmte Personen",
    "title": "Titel",
    "body": "Nachricht",
    "column": "Die Person an diesem Datensatz",
    "columnPick": "Welche Person",
    "columnChoose": "Spalte wählen…",
    "columnNone": "Diese Tabelle hat keine Spalte, die ein Teammitglied enthält.",
    "columnEmpty": "Ein Datensatz ohne Person in dieser Spalte benachrichtigt niemanden, und der Lauf vermerkt das.",
    "urgent": "Dringend",
    "urgentBody": "Wird sofort gemeldet, auch in den Ruhezeiten einer Person",
    "languages": "Auch verfasst in {languages}: Jede Person erhält die Mitteilung in ihrer Sprache. Wenn Sie hier den Titel oder die Nachricht ändern, gilt ein Text in einer Sprache für alle."
  },
  "rec": {
    "table": "Tabelle",
    "values": "Werte",
    "addValue": "Wert hinzufügen",
    "column": "Spalte",
    "value": "Wert",
    "now": "Jetzt",
    "fromSetting": "Aus den Einstellungen: {column}",
    "dayCount": "{count, plural, one {# Tag} other {# Tage}}",
    "daysAfter": "{days} nach {from}",
    "remove": "Diesen Wert entfernen",
    "tokenHint": "Mit {token} aus dem Datensatz übernehmen",
    "name": "Name der neuen Zeile für spätere Schritte (optional)",
    "nameHint": "Ein späterer Schritt liest sie als {token}"
  },
  "hook": {
    "url": "URL",
    "method": "Methode",
    "body": "Body",
    "bodyJson": "JSON (Ereignis, Regel, Datensatz)",
    "bodyText": "Eigener Text",
    "header": "Header",
    "headerName": "Name",
    "headerValue": "Wert",
    "slackUrl": "Slack-Webhook-URL",
    "slackText": "Nachricht"
  },
  "wait": {
    "for": "Warten",
    "max": "Bis zu 30 Tage",
    "amount": "Anzahl",
    "unit": "Einheit"
  },
  "modal": {
    "title": "Neue Regel",
    "subtitle": "Lösen Sie Abläufe automatisch aus, wenn etwas passiert.",
    "name": "Regelname",
    "namePlaceholder": "z. B. Neue Registrierungen begrüßen",
    "when": "Wenn (Auslöser)",
    "then": "Dann (Aktion)",
    "enable": "Sofort aktivieren",
    "enableBody": "Läuft, sobald die Regel angelegt ist",
    "cancel": "Abbrechen",
    "create": "Regel anlegen",
    "doneTitle": "Regel angelegt",
    "doneBody": "Ihre Regel ist aktiv und läuft, sobald sie das nächste Mal ausgelöst wird.",
    "savedTitle": "Regel gespeichert",
    "savedBody": "Schließen Sie die Schritte ab und schalten Sie sie dann ein.",
    "done": "Fertig",
    "trigger": {
      "recordCreated": "Ein Datensatz wird angelegt",
      "recordUpdated": "Ein Datensatz wird aktualisiert",
      "recordDeleted": "Ein Datensatz wird gelöscht",
      "schedule": "Nach Zeitplan",
      "figure": "Eine Zahl überschreitet eine Grenze"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "Tabellen durchsuchen…",
    "tableEmpty": "Keine passende Tabelle",
    "figure": {
      "board": "Board",
      "pickBoard": "Board auswählen",
      "card": "Zahl",
      "pick": "Zahl auswählen",
      "none": "Dieses Board hat keine Einzelzahlen",
      "direction": "Richtung",
      "above": "über",
      "below": "unter",
      "change": "sich ändert um %",
      "line": "Grenze"
    }
  },
  "logs": {
    "title": "Ablaufprotokolle",
    "subtitle": "Ausführungsverlauf Ihrer Automatisierungen.",
    "refresh": "Aktualisieren",
    "kpi": {
      "runsToday": "Läufe heute",
      "success": "Erfolgsquote",
      "failed": "Fehlgeschlagen",
      "avgDuration": "Ø Dauer"
    },
    "filter": {
      "all": "Alle",
      "success": "Erfolg",
      "failed": "Fehlgeschlagen",
      "running": "Läuft"
    },
    "status": {
      "success": "Erfolg",
      "failed": "Fehlgeschlagen",
      "running": "Läuft",
      "pending": "Startet {when}",
      "waiting": "Wartet · fährt {when} fort",
      "skipped": "Übersprungen",
      "cancelled": "Abgebrochen"
    },
    "trigger": "Auslöser",
    "duration": "Dauer",
    "started": "Gestartet",
    "trace": "Ausführungsprotokoll",
    "loadOlder": "Ältere laden",
    "empty": {
      "title": "Noch keine Läufe",
      "filtered": "Keine Läufe mit Status „{status}“ in den letzten 7 Tagen"
    },
    "select": "Wählen Sie einen Lauf, um sein Protokoll zu sehen",
    "justNow": "gerade eben"
  },
  "trace": {
    "trigger": "Datensatz = {label} · {summary}",
    "scheduleTick": "Takt · {stamp}",
    "evaluated": "ausgewertet → {result}",
    "stopped": "ausgewertet → false · gestoppt",
    "branch": "wählte „{label}“",
    "wait": "fährt {stamp} fort",
    "wouldWait": "Würde {duration} warten",
    "email": {
      "ok": "{smtp} · zugestellt an {to}",
      "fail": "FEHLER · {reason}",
      "would": "Würde „{subject}“ an {to} senden",
      "noSmtp": "SMTP ist nicht eingerichtet – Einstellungen → E-Mail",
      "noRecipient": "Kein Empfänger: {column} ist leer",
      "unfilled": "nichts füllte {names}"
    },
    "notif": {
      "ok": "{count, plural, one {# Person} other {# Personen}} benachrichtigt"
    },
    "create": {
      "ok": "{label} angelegt"
    },
    "update": {
      "ok": "{pairs} gesetzt"
    },
    "write": {
      "would": "Würde {pairs} setzen"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} ms",
      "fail": "{method} {path} → {status}",
      "would": "Würde {method} {url}"
    },
    "stop": "Hier gestoppt",
    "undone": "Vor dem Lauf rückgängig gemacht",
    "gone": "Datensatz existiert nicht mehr",
    "ruleOff": "Regel wurde während des Wartens ausgeschaltet",
    "skipped": "—",
    "document": {
      "ok": "Beleg gezeichnet · {number}",
      "skipped": "kein Beleg gezeichnet · {reason}",
      "would": "Würde {kind} zeichnen · {name}",
      "off": "Zuordnung ist ausgeschaltet · {name}"
    },
    "text": {
      "queued": "SMS für {to} eingeplant",
      "held": "SMS für {to} zurückgehalten bis {at}: außerhalb der Sendezeiten",
      "would": "Würde eine SMS an {to} senden",
      "wouldHold": "Würde eine SMS für {to} bis {at} zurückhalten: außerhalb der Sendezeiten",
      "notSent": "Keine SMS gesendet: {reason}",
      "reason": {
        "number": "die Nummer ist nicht lesbar",
        "cannotReceive": "diese Nummer kann keine SMS empfangen",
        "country": "in dieses Land gehen keine SMS",
        "kind": "diese Art von SMS kann von hier nicht gesendet werden",
        "stopped": "diese Person möchte keine SMS mehr",
        "noConsent": "diese Person hat SMS nicht zugestimmt",
        "template": "die Vorlage oder ein Wert darin kann nicht gesendet werden",
        "unfilled": "ein Platzhalter hat keinen Wert",
        "optOut": "für diesen Absender kann keine Abmeldemöglichkeit angegeben werden",
        "notConnected": "kein SMS-Anbieter verbunden",
        "off": "SMS sind auf diesem Server ausgeschaltet",
        "limit": "das heutige SMS-Limit ist erreicht",
        "hours": "die Sendezeiten würden sie zu lange zurückhalten",
        "sample": "dies ist eine Beispielzeile",
        "open": "ein früherer Versand dieses Schritts ist noch offen"
      }
    }
  },
  "dur": {
    "ms": "{ms} ms",
    "s": "{s} s",
    "none": "—"
  },
  "saved": {
    "h": "{h} Std.",
    "m": "{m} Min."
  },
  "shipped": {
    "addOns": "Von Ihren Add-ons",
    "apps": "Von Ihren Apps",
    "partOff": "Dieser Teil ist ausgeschaltet, deshalb laufen seine Regeln nicht.",
    "edited": "Von Ihnen geändert",
    "copy": "Kopie bearbeiten",
    "readOnly": "Diese Regel kam mit {name}. Schalten Sie sie hier ein oder aus; um zu ändern, was sie tut, bearbeiten Sie eine Kopie."
  },
  "heldBack": {
    "note": "Ein Update hat diese Regel ausgeschaltet. Sie hat vorher nie funktioniert, weil sie nach einem Text mit Unterstrich, Prozentzeichen oder Backslash sucht. Beim Ausschalten {count, plural, one {passte # Datensatz} other {passten # Datensätze}}. Schalten Sie sie ein, wenn sie für die passenden Datensätze starten soll."
  },
  "addOn": {
    "gone": "Das Add-on {name} ist nicht mehr installiert.",
    "goneNote": "Der Schritt behält seine Einstellungen. Kommt das Add-on zurück, funktioniert der Schritt wieder; bis dahin lässt sich die Regel nicht einschalten.",
    "noRight": "Ihre Rolle darf für {name} keine Zeilen anlegen, daher kann eine Ihrer Regeln diesen Schritt nicht verwenden.",
    "optional": "{label} (optional)",
    "choose": "Auswählen…",
    "fillWith": "„{label}“ füllen mit",
    "fromColumn": "Eine Spalte des Datensatzes",
    "typedAddress": "Eine eingegebene Adresse",
    "typedNumber": "Eine eingegebene Zahl",
    "noRows": "Die Tabelle des Add-ons ist nicht vorhanden, es gibt nichts auszuwählen.",
    "findRow": "Suchen…",
    "noRow": "Keine Treffer.",
    "personRecord": "{record} selbst",
    "personLink": "{link} von {record}",
    "noPerson": "Von diesem Datensatz aus wird niemand erreicht: Seine Tabelle enthält keine Personen, und keine seiner Verknüpfungen führt zu einer Tabelle mit Personen."
  },
  "assistant": {
    "changed": "{name} hat diese Regel geändert.",
    "undo": "Änderung von {name} rückgängig machen",
    "addedBy": "Von {name} hinzugefügt"
  },
  "digest": {
    "help": "Eine E-Mail pro Person, nur mit den Zeilen, die ihr gehören und die sie lesen darf. Sie wird zu der Zeit gesendet, die die Person für Übersichten gewählt hat, sonst beim Lauf der Regel.",
    "sectionKey": "Abschnittsname (der Zeilenblock der Vorlage nennt ihn)",
    "chooseTable": "Tabelle wählen…",
    "owner": "Zeilen, in denen diese Person steht als",
    "readable": "Jede Zeile, die die Person erreicht, egal wem sie gehört. Bleibt, wie es ist.",
    "conditions": "{count, plural, one {Und # weitere Bedingung, unverändert übernommen.} other {Und # weitere Bedingungen, unverändert übernommen.}}",
    "withinYear": "Nur die Zeilen dieses Jahres nach {column}, nach dem Kalender des Unternehmens. Bleibt unverändert.",
    "withinDays": "{count, plural, one {Nur die Zeilen von heute nach {column}, nach dem Kalender des Unternehmens. Bleibt unverändert.} other {Nur die Zeilen der letzten # Tage nach {column}, nach dem Kalender des Unternehmens. Bleibt unverändert.}}",
    "limit": "Höchstens so viele Zeilen",
    "removeSection": "Diesen Abschnitt entfernen",
    "addSection": "Abschnitt hinzufügen",
    "sendEmpty": "Auch senden, wenn nichts aufzulisten ist",
    "sendEmptyBody": "Aus: Wer in keinem Abschnitt eine Zeile hat, bekommt keine E-Mail",
    "readAt": "Stand der Zahlen: {when}."
  },
  "appFilter": {
    "note": "Es werden nur die Regeln von {app} angezeigt.",
    "clear": "Alle Regeln anzeigen"
  },
  "listed": {
    "summary": "die in {table} eingetragenen Personen",
    "option": "Die bei diesem Datensatz eingetragenen Personen",
    "pick": "Eingetragen in",
    "choose": "Tabelle wählen…",
    "help": "Von den eingetragenen Personen werden nur die benachrichtigt, die sich anmelden und diesen Datensatz öffnen können. Ein Datensatz ohne eingetragene Personen benachrichtigt niemanden, und der Lauf vermerkt das."
  },
  "mailClass": {
    "label": "Art der Mail",
    "marketing": "Marketing-E-Mail",
    "service": "Service-E-Mail",
    "help": "Service-E-Mails (ein Angebot, ein Beleg, eine Buchung) erreichen auch Personen auf der Liste „Keine E-Mails“. Marketing-E-Mails nie.",
    "why": "Warum Sie schreiben",
    "newsletter": "Newsletter",
    "surveys": "Umfragen",
    "subMarketing": "Marketing-E-Mail · {purpose}",
    "subService": "Service-E-Mail",
    "recheck": "Prüft Einwilligung und Liste „Keine E-Mails“ beim Senden erneut.",
    "older": "Gespeichert, bevor Mails eine Art hatten: Sie geht als Service-E-Mail, bis Sie wählen."
  },
  "companyFill": {
    "label": "Firma ausfüllen",
    "desc": "Leere Angaben, aus kostenlosen Registern",
    "title": "Firma ausfüllen · {addOn}",
    "by": "Suchen nach",
    "byValue": "Firmennummer, sonst Name und Ort",
    "registers": "Register",
    "registersOnly": "Regeln nutzen nur die kostenlosen Register. Websites, kostenpflichtige Quellen und Personensuchen werden nur gelesen, wenn jemand auf Ausfüllen klickt.",
    "emptyOnly": "Füllt nur leere Felder. Was jemand eingetragen hat, bleibt unverändert.",
    "budget": "Bis zu 50 Abfragen am Tag für Regeln, je Register.",
    "pick": "Register · eines wählen",
    "summary": "Leere Angaben aus {registers}"
  },
  "text": {
    "characters": "Zeichen",
    "checked": "Beim Senden werden Einwilligung, Keine-SMS-Liste, Sendezeiten und das heutige Limit geprüft. Eine SMS, die nicht gehen darf, wird übersprungen, und der Lauf geht weiter.",
    "estimate": "Schätzung, für einen Beispieldatensatz",
    "fillWith": "Ein Text oder eine Spalte des Datensatzes",
    "noMoment": "Kein Zeitpunkt: senden, sobald die Sendezeiten es erlauben",
    "noProvider": "Verbinden Sie zuerst unter SMS einen Anbieter.",
    "noTemplates": "Noch keine App hat eine SMS-Vorlage installiert.",
    "notAfter": "Nie senden nach",
    "openTexts": "SMS öffnen",
    "segments": "Segmente",
    "standard": "Standard",
    "template": "SMS-Vorlage",
    "to": "Spalte mit der Telefonnummer",
    "unicode": "Unicode"
  }
} as const;
