// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "Zurück",
  "import": {
    "stepUpload": "Hochladen",
    "stepMap": "Spalten zuordnen",
    "stepValidate": "Prüfen",
    "stepRun": "Importieren & prüfen",
    "targetLabel": "Zieltabelle",
    "targetPlaceholder": "Tabellenseite wählen…",
    "notATable": "Diese Seite ist keine Tabelle — wählen Sie eine Tabellenseite als Ziel.",
    "dropTitle": "CSV-Datei zum Import hier ablegen",
    "dropHint": "CSV bis 32 MB — die erste Zeile muss die Kopfzeile sein",
    "skipTarget": "Nicht importieren",
    "mapHint": "{count} Datenzeilen in {file} — wählen Sie für jede Spalte ein Ziel.",
    "validating": "Wird geprüft…",
    "toValidate": "Prüfen",
    "validateFailed": "Prüfung fehlgeschlagen.",
    "validationSummary": "{valid} von {total} Zeilen bereit zum Import — {invalid} werden übersprungen.",
    "allValid": "Alle Zeilen haben die Prüfung bestanden",
    "run": "Import starten",
    "runSkipping": "{valid} Zeilen importieren ({invalid} überspringen)",
    "progressLabel": "Importfortschritt",
    "running": "Wird importiert…",
    "kpiTotal": "Zeilen in der Datei",
    "kpiCreated": "Erstellt",
    "kpiUpdated": "Aktualisiert",
    "kpiSkipped": "Übersprungen",
    "inconsistent": "Importzahlen sind inkonsistent — Gesamt muss Erstellt + Aktualisiert + Übersprungen entsprechen.",
    "downloadErrors": "Bericht der übersprungenen Zeilen herunterladen (CSV)",
    "runFailed": "Der Import ist fehlgeschlagen.",
    "pasteLabel": "Oder aus einer Tabellenkalkulation kopierte Zeilen einfügen",
    "pasteFirstRow": "Die erste Zeile enthält die Spaltennamen",
    "pasteUse": "Diese Zeilen verwenden",
    "matchLabel": "Abgleichen über",
    "matchNone": "Nichts: jede Zeile ist neu",
    "matchHint": "Eine Zeile, deren Wert in dieser Spalte schon in der Tabelle steht, wird nicht ein zweites Mal hinzugefügt.",
    "matchUnmapped": "Die Zeilen können nicht über {column} abgeglichen werden: Dieser Spalte ist keine Spalte der Datei zugeordnet.",
    "whenHereLabel": "Bereits vorhandene Zeilen",
    "whenHereSkip": "Unverändert lassen",
    "whenHereUpdate": "Aktualisieren",
    "previewNew": "Neu",
    "previewHere": "Bereits vorhanden",
    "previewRefused": "Abgelehnt",
    "previewLine": "Zeile {row}",
    "previewEarlier": "Wie Zeile {line}",
    "previewCapped": "Nur die ersten {judged} von {total} Zeilen wurden geprüft. Die übrigen werden beim Import beurteilt.",
    "previewHooksNotRun": "Der eigene Code dieses Projekts prüft die Zeilen dieser Tabelle ebenfalls. Er läuft erst beim Import und kann eine hier gezeigte Zeile dann noch ablehnen.",
    "previewShowMore": "Mehr anzeigen",
    "previewFailed": "Die Zeilen konnten vor dem Import nicht geprüft werden.",
    "nothingToBring": "Hiervon würde nichts übernommen.",
    "reviewAlreadyHere": "Bereits vorhanden, unverändert gelassen: {count}",
    "targetFailed": "Diese Seite konnte nicht geöffnet werden.",
    "noImportRight": "Sie haben nicht das Recht, in {table} zu importieren. Bitten Sie einen Administrator darum.",
    "noReadToMatch": "Um Zeilen mit den vorhandenen Datensätzen abzugleichen, ist das Leserecht für {table} nötig. Gleichen Sie mit nichts ab oder bitten Sie einen Administrator darum.",
    "noUpdateRight": "Sie haben nicht das Recht, Zeilen in {table} zu ändern. Lassen Sie die bereits vorhandenen Zeilen unverändert oder bitten Sie einen Administrator darum.",
    "tooLarge": "Das ist mehr, als ein Import annimmt: höchstens 32 MB.",
    "issueRequired": "{column}: leer, aber ein Wert ist erforderlich",
    "issueBadNumber": "{column}: keine Zahl",
    "issueBadBoolean": "{column}: weder Ja noch Nein",
    "issueBadDate": "{column}: kein Datum",
    "issueBadJson": "{column}: kein gültiges JSON",
    "issueOther": "{column}: {message}",
    "issueExample": "Zum Beispiel „{value}“ in Zeile {row}.",
    "issueExampleLine": "Zum Beispiel in Zeile {row}.",
    "summaryNew": "{count, plural, one {# neue Zeile wird übernommen.} other {# neue Zeilen werden übernommen.}}",
    "summaryNewAndUpdate": "{created, plural, one {# neue Zeile wird übernommen} other {# neue Zeilen werden übernommen}} und {updated, plural, one {# bereits vorhandene Zeile aktualisiert.} other {# bereits vorhandene Zeilen aktualisiert.}}",
    "summaryUpdateOnly": "{count, plural, one {# bereits vorhandene Zeile wird aktualisiert.} other {# bereits vorhandene Zeilen werden aktualisiert.}}",
    "restHere": "{count} bereits vorhanden, bleiben unverändert",
    "restRefused": "{count} abgelehnt",
    "runNew": "{count, plural, one {# neue Zeile übernehmen} other {# neue Zeilen übernehmen}}",
    "runNewAndUpdate": "{created, plural, one {# neue Zeile} other {# neue Zeilen}} übernehmen und {updated} aktualisieren",
    "runUpdateOnly": "{count, plural, one {# Zeile aktualisieren} other {# Zeilen aktualisieren}}"
  },
  "exports": {
    "tableLabel": "Tabelle",
    "tablePlaceholder": "Tabelle wählen…",
    "notATable": "Diese Seite ist keine Tabelle — wählen Sie eine Tabellenseite zum Export.",
    "formatLabel": "Format",
    "create": "Exportieren",
    "createFailed": "Der Export konnte nicht angefordert werden.",
    "retention": "Exporte werden 30 Tage aufbewahrt und laufen dann ab.",
    "statusProcessing": "Wird verarbeitet…",
    "statusReady": "Fertig — {rows} Zeilen · zum Herunterladen klicken",
    "statusFailed": "Fehlgeschlagen — {error}",
    "statusCancelled": "Abgebrochen",
    "statusExpired": "Abgelaufen",
    "emptyTitle": "Noch keine Exporte",
    "emptyBody": "Oben einen anfordern — Artefakte erscheinen hier mit ihrem Status.",
    "new": "Neuer Export",
    "leaveReport": {
      "sampleSkipped": "{count, plural, one {# Zeile zu einer Beispielperson wurde weggelassen. In dieser Datei stehen nur echte Mitarbeitende.} other {# Zeilen zu Beispielpersonen wurden weggelassen. In dieser Datei stehen nur echte Mitarbeitende.}}"
    }
  },
  "builder": {
    "title": "Neuer Export",
    "subtitle": "Tabelle wählen, Spalten auswählen, Datei prüfen, exportieren.",
    "cancel": "Abbrechen",
    "backToExports": "Zurück zu Datenexporten",
    "basedOn": "Basiert auf {name}",
    "noAccess": {
      "title": "Noch nichts zu exportieren",
      "body": "Sie haben für keine Tabelle dieser Verbindung Exportrechte. Bitten Sie einen Admin, sie unter {link} zu erteilen.",
      "link": "Rollen & Zugriff"
    },
    "step": "Schritt {n} von 3",
    "steps": {
      "source": "Quelle",
      "columns": "Spalten",
      "preview": "Vorschau"
    },
    "continue": "Weiter",
    "export": "Exportieren",
    "back": "Zurück",
    "hint": {
      "chooseTable": "Wählen Sie eine Tabelle, um fortzufahren.",
      "fromAll": "Beginnt mit allen Spalten von {table}.",
      "fromPage": "Beginnt mit einer an {table} gebundenen Seite.",
      "noColumns": "Fügen Sie mindestens eine Spalte hinzu, um fortzufahren.",
      "dupes": "Zwei Spalten haben dieselbe Überschrift. Benennen Sie eine um, um fortzufahren.",
      "order": "{n} Spalten werden in dieser Reihenfolge geschrieben.",
      "readSample": "Lesen Sie die Stichprobe, bevor Sie exportieren.",
      "downloads": "Die Datei wird unter Datenexporte heruntergeladen, sobald sie fertig ist."
    },
    "source": {
      "title": "Welche Tabelle?",
      "search": "Tabellen suchen…",
      "meta": "{rows} Zeilen · {cols} Spalten",
      "metaNoRows": "{cols} Spalten",
      "usedBy": "Verwendet von {n, plural, one {# Seite} other {# Seiten}}",
      "locked": "Keine Exportrechte",
      "lockedToast": "Sie haben keine Exportrechte für {table}"
    },
    "startFrom": {
      "title": "Beginnen mit",
      "body": "Legen Sie fest, wo die Spaltenliste beginnt. Im nächsten Schritt können Sie alles ändern.",
      "all": "Alle Spalten von {table}",
      "page": "Die Spalten einer Seite — {page}",
      "pageMeta": "{page} · {n} Spalten · {linked} verknüpft · {totals, plural, one {# Summe} other {# Summen}}",
      "none": "Keine Seite ist an diese Tabelle gebunden"
    },
    "columns": {
      "title": "Was in die Datei kommt.",
      "add": "Spalten hinzufügen",
      "inFile": "In Ihrer Datei",
      "summary": "{n} Spalten · {linked} verknüpft · {totals, plural, one {# Summe} other {# Summen}}",
      "reset": "Auf Tabellenspalten zurücksetzen",
      "removeAll": "Alle entfernen",
      "empty": {
        "title": "Noch keine Spalten",
        "body": "Fügen Sie Spalten aus dem Panel hinzu oder setzen Sie auf die Spalten der Tabelle zurück."
      },
      "dragTitle": "Zum Umsortieren ziehen oder die Pfeiltasten verwenden",
      "reorder": "{header} umsortieren",
      "headerLabel": "Überschrift in der Datei",
      "masked": "Wird als ••••• exportiert, sofern Sie keine Aufdeckberechtigung haben",
      "dupe": "Eine andere Spalte verwendet diese Überschrift",
      "removeTitle": "Aus der Datei entfernen",
      "remove": "{header} entfernen"
    },
    "browser": {
      "search": "Spalten suchen…",
      "broken": "Diese Verknüpfung lässt sich nicht mehr auflösen — beginnen Sie sie erneut.",
      "brokenBack": "Zurück zu allen Tabellen",
      "suggested": "Vorgeschlagen",
      "fromTable": "Aus {table}",
      "fromTheTable": "Aus der Tabelle",
      "readOnly": "Schreibgeschützte Spalte",
      "noMatch": "Keine Spalte passt zu dieser Suche.",
      "allIn": "Jede Spalte dieser Tabelle ist bereits in Ihrer Datei.",
      "linked": "Aus verknüpften Tabellen",
      "budget": "{used} von {max}",
      "inbound": "Tabellen, die hierher verweisen",
      "via": "über {column}",
      "count": "Anzahl",
      "aggregate": "Aggregat",
      "add": "Hinzufügen",
      "singleNote": "Min und Max nehmen eine Spalte.",
      "limit": "Limit erreicht — entfernen Sie eine, um eine weitere hinzuzufügen",
      "fourMax": "Bis zu vier Spalten",
      "pickNumeric": "Wählen Sie zuerst eine numerische Spalte",
      "already": "{header} ist bereits in Ihrer Datei",
      "added": "{header} hinzugefügt",
      "calculated": "Berechnet",
      "hop": "Fügen Sie eine Spalte hinzu oder folgen Sie einer weiteren Verknüpfung.",
      "hopLimit": "Drei Sprünge sind das Limit. Fügen Sie hier eine Spalte hinzu oder gehen Sie zurück.",
      "addName": "{name} hinzufügen",
      "noRead": "Keine Leserechte"
    },
    "calc": {
      "arith": "Zwei Spalten addieren oder subtrahieren",
      "first": "Erste Spalte",
      "op": "Operator",
      "second": "Zweite Spalte",
      "pct": "Ein Prozentsatz einer Spalte",
      "pctLabel": "Prozentsatz",
      "pctOf": "% von",
      "column": "Spalte",
      "rule": "Eine Regel mit Schwellenwert",
      "if": "Wenn",
      "isOver": "über",
      "then": "dann",
      "else": "sonst",
      "threshold": "Schwellenwert",
      "whenOver": "Wert bei Überschreitung",
      "otherwise": "Wert andernfalls",
      "needTwo": "Fügen Sie zuerst zwei numerische Spalten hinzu",
      "needOne": "Fügen Sie zuerst eine numerische Spalte hinzu"
    },
    "gen": {
      "count": "{table} Anzahl",
      "countSrc": "Anzahl von {table} über {column}",
      "foldSrc": "{fn} von {table}.{cols}",
      "linkedSrc": "{table}.{column} über {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{pct}% von {a}",
      "ruleHeader": "{then} oder {else}",
      "ruleSrc": "wenn {a} über {threshold} liegt, dann {then}, sonst {else}",
      "sumOf": "Summe von",
      "average": "Durchschnitt",
      "min": "Min",
      "max": "Max"
    },
    "badge": {
      "key": "Schlüssel",
      "linked": "Verknüpft",
      "count": "Anzahl",
      "sum": "Summe",
      "avg": "Durchschnitt",
      "min": "Min",
      "max": "Max",
      "calculated": "Berechnet",
      "masked": "Maskiert"
    },
    "fold": {
      "sum": "Summe",
      "avg": "Durchschnitt",
      "min": "Min",
      "max": "Max"
    },
    "preview": {
      "title": "Prüfen Sie die Datei, dann exportieren.",
      "fileName": "Dateiname",
      "format": "Format",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "Zeilen",
      "allRows": "Alle Zeilen · {n}",
      "allRowsUnknown": "Alle Zeilen",
      "viewRows": "Zeilen einer gespeicherten Ansicht",
      "savedView": "Gespeicherte Ansicht",
      "viewLabel": "{name} · {filters} Filter · {rows} Zeilen",
      "viewLabelNoRows": "{name} · {filters} Filter",
      "headerRow": "Kopfzeile",
      "tabTable": "Tabelle",
      "tabRaw": "Rohdatei",
      "sample": "Stichprobe von {n} Zeilen · aktualisiert {when}",
      "justNow": "gerade eben",
      "minutesAgo": "{n, plural, one {vor # Minute} other {vor # Minuten}}",
      "refresh": "Aktualisieren",
      "failed": "Die Stichprobe konnte nicht gelesen werden.",
      "failedTimeout": "Die Verbindung hat zu langsam geantwortet. Der Export selbst wurde nicht ausgeführt.",
      "retry": "Erneut versuchen",
      "headerOnly": "Die Datei wird nur die Kopfzeile enthalten."
    },
    "summary": {
      "title": "Die Datei",
      "columns": "Spalten",
      "rows": "Zeilen",
      "size": "Geschätzte Größe",
      "retention": "Aufbewahrung",
      "kept": "30 Tage aufbewahrt",
      "fileName": "Dateiname"
    },
    "warn": {
      "title": "Gut zu wissen",
      "masked": "{n, plural, one {# Spalte wird} other {# Spalten werden}} maskiert exportiert",
      "search": "Diese Ansicht hat einen Suchbegriff, den ein Export nicht übernehmen kann",
      "noRows": "Diese Tabelle hat derzeit keine Zeilen"
    },
    "started": {
      "preparing": "{file} wird vorbereitet · {rows} Zeilen",
      "ready": "Fertig · {rows} Zeilen",
      "noteBusy": "Sie erscheint unter Datenexporte und kann dort heruntergeladen werden, sobald sie fertig ist.",
      "noteReady": "Fertig. Sie finden sie auch unter Datenexporte, falls Sie später darauf zurückkommen möchten.",
      "download": "{format} herunterladen",
      "busy": "Datei wird vorbereitet…",
      "another": "Weiteren Export erstellen",
      "failed": "Der Export ist fehlgeschlagen."
    },
    "toast": {
      "started": "Export gestartet"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, one {# Stunde} other {# Stunden}}",
      "days": "{count, plural, one {# Tag} other {# Tage}}",
      "months": "{count, plural, one {# Monat} other {# Monate}}",
      "years": "{count, plural, one {# Jahr} other {# Jahre}}"
    },
    "keep": {
      "from": "{period} ab {column}",
      "while": "Solange eines davon die Person hält ({tables}), danach {period} ab dem Ende des letzten, oder ab {column}, falls das später ist. Zeilen über Personen, die nie etwas davon hielt, bleiben",
      "untilDeleted": "Bis jemand es löscht",
      "untilRead": "Bis zum Lesen, danach noch {period}",
      "session": "Bis Sie sich abmelden, höchstens {period}",
      "floor": "{period}, und nie weniger als ein Jahr, solange Einträge protokolliert werden"
    },
    "then": {
      "delete": "Danach gelöscht",
      "empty": "Danach werden {columns} geleert, der Rest bleibt",
      "bundle": "Danach mit seinem Urlaubsjahr gelöscht"
    },
    "law": {
      "tax": "Das Steuerrecht verlangt diese Einträge: Eine Löschung lässt sie bis zum Ende der Frist bestehen.",
      "health": "Das Gesundheitsrecht verlangt diese Einträge: Eine Löschung lässt sie bis zum Ende der Frist bestehen.",
      "contract": "Das Vertragsrecht verlangt diese Einträge: Eine Löschung lässt sie bis zum Ende der Frist bestehen.",
      "safety": "Das Arbeitsschutzrecht verlangt diese Einträge: Eine Löschung lässt sie bis zum Ende der Frist bestehen.",
      "workingTime": "Das Arbeitszeitrecht verlangt diese Einträge: Eine Löschung lässt sie bis zum Ende der Frist bestehen."
    },
    "readers": {
      "qualified": "{role} ({limits})",
      "none": "Keine Rolle liest es",
      "private": "Nur die Person, um die es geht",
      "you": "Sie",
      "maker": "Wer die Datei erstellt hat"
    },
    "limits": {
      "own": "die eigenen Einträge",
      "team": "die Einträge des eigenen Teams",
      "some": "einige Einträge",
      "columns": "einige Spalten"
    },
    "table": {
      "named": "Nur eine Rolle, die diese Tabelle ausdrücklich nennt, kann sie lesen.",
      "logged": "Jedes Öffnen wird im Leseprotokoll vermerkt."
    },
    "server": {
      "activity-log": "Das Aktivitätsprotokoll: wer einen Eintrag geändert hat, und wann",
      "read-log": "Das Leseprotokoll: wer einen protokollierten Eintrag geöffnet hat, und wann",
      "sign-ins": "Anmeldungen an den Bildschirmen der App: wann, ohne Adresse oder Gerät",
      "notifications": "Hinweise an Sie, und wann Sie sie gelesen haben",
      "sessions": "Ihre angemeldeten Sitzungen",
      "exports": "Dateien, die Mitarbeitende aus einer Tabelle exportieren"
    },
    "always": {
      "top-administrator": "Die Person, die diesen Server betreibt, kann technisch alles öffnen. Jedes Mal, wenn sie über Adminium einen protokollierten Eintrag öffnet, wird das im Leseprotokoll vermerkt.",
      "outside-the-log": "Wer direkten Zugriff auf die Datenbank oder die Festplatte des Servers hat, liegt außerhalb dessen, was eine App protokollieren kann.",
      "holds": "Ein Eintrag, der zurückgehalten wird, bleibt über seine Frist hinaus bestehen, bis die Zurückhaltung aufgehoben wird.",
      "away-colleagues": "Während Sie abwesend sind, sehen Kolleginnen und Kollegen nur, dass Sie abwesend sind, und nur bis heute. Den Grund sehen sie nie.",
      "away-planned": "Freie Tage, die noch nicht begonnen haben, sehen Kolleginnen und Kollegen als „Abwesend“.",
      "away-managers": "Ihre Führungskraft und die Personalabteilung sehen die vollständigen Daten und die Art.",
      "account-number": "Führungskräfte sehen auf den Einträgen ihrer Mitarbeitenden eine interne Kontonummer. Sie nennt niemanden und öffnet nichts.",
      "exports-name-no-row": "Ein Export nennt keinen Eintrag, daher wird er bei einer Löschung nicht durchsucht. Er wird gelöscht, wenn seine Frist endet."
    }
  },
  "myData": {
    "about": "Dieser Download enthält, was unter der E-Mail-Adresse gespeichert ist, mit der Sie sich angemeldet haben.",
    "alone": "Diese Einträge wurden nur über die Adresse gefunden. Nichts darauf sagt, wem sie gehören. Wenn noch jemand die Adresse benutzt, können sie von dieser Person sein:",
    "entries": "{count, plural, one {# Eintrag} other {# Einträge}}",
    "others": "Einträge mit dem Namen einer anderen Person sind nicht enthalten. Ob noch etwas über Sie gespeichert ist, erfahren Sie beim Unternehmen."
  }
} as const;
