// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/de-DE/studio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "addOns": {
    "browse": {
      "all": "Alle",
      "bundled": "Auf diesem Server",
      "categories": "Kategorien",
      "discard": "Verwerfen",
      "download": "Herunterladen",
      "emptyBody": "Diese Version enthält keine, und der Online-Katalog ist aus.",
      "emptyOnlineBody": "Der Online-Katalog ist aktiv, aber die letzte Prüfung fand nichts. Suchen Sie nach Neuerem.",
      "emptyTitle": "Keine Add-ons verfügbar",
      "install": "Installieren",
      "missing": "Fehlt",
      "missingBody": "Seine Dateien liegen nicht auf diesem Server, daher wird nichts davon geladen.",
      "needsNewer": "Benötigt Adminium {version} oder neuer",
      "noMatchBody": "Kein Add-on hier passt zu dieser Suche und Kategorie.",
      "noMatchTitle": "Keine Treffer",
      "offline": "Zeigt die Add-ons, die bereits auf diesem Server liegen. Die Online-Suche ist ausgeschaltet, und nichts hier hat das Internet kontaktiert.",
      "online": "Enthält Add-ons aus dem Online-Katalog. Die Suche nach neueren Versionen ist eine eigene Aktion.",
      "refresh": "Nach Neuerem suchen",
      "search": "Add-ons suchen",
      "title": "Verfügbar",
      "toggle": "Online-Katalog durchsuchen",
      "upgrade": "v{version} verfügbar",
      "upgradeAction": "Aktualisieren",
      "getting": "Wird geholt…",
      "onlineList": "Was adminium.dev anbietet und was schon auf diesem Server liegt. Installieren holt ein Add-on und fragt, bevor es etwas hinzufügt.",
      "offLine": "Die Liste von adminium.dev ist auf diesem Server aus. Sie anzuzeigen fragt adminium.dev nach der Liste; dabei erfährt es die Adresse dieses Servers, die Uhrzeit und seine Adminium-Version. Eine Installation nennt das jeweilige Add-on.",
      "showAvailable": "Verfügbares anzeigen",
      "fetchingTitle": "Liste wird geholt",
      "fetchingBody": "adminium.dev wird gefragt, was verfügbar ist. Das dauert einen Moment."
    },
    "card": {
      "needsApiKey": "Benötigt einen API-Schlüssel",
      "needsOauth": "Verbindet sich über OAuth",
      "by": "von {author}",
      "comingSoon": "Demnächst",
      "notYet": "Noch nicht verfügbar",
      "updated": "Aktualisiert am {date}"
    },
    "category": {
      "artwork": "Gestaltung",
      "data": "Daten",
      "delivery": "Versand",
      "email": "E-Mail",
      "marketing": "Marketing",
      "payments": "Zahlungen"
    },
    "confirm": {
      "cancel": "Abbrechen",
      "close": "Schließen",
      "discard": "Verwerfen",
      "discardBody": "Die heruntergeladenen Dateien werden gelöscht. Es wurde nichts installiert, also ändert sich sonst nichts – Sie können es jederzeit erneut herunterladen.",
      "discardTitle": "Diesen Download verwerfen",
      "disconnect": "Trennen",
      "disconnectBody": "Seine Schlüssel werden gelöscht und es stellt seine Aufrufe ein. Jede Tabelle und jede Zeile, die es angelegt hat, bleibt unverändert, und Sie können es jederzeit wieder verbinden.",
      "disconnectTitle": "Dieses Add-on trennen",
      "uninstall": "Deinstallieren",
      "uninstallBody": "Seine Schlüssel werden gelöscht und seine Dateien von diesem Server entfernt. Jede Tabelle und jede Zeile, die es angelegt hat, bleibt unverändert. Sie können es später erneut installieren.",
      "uninstallTitle": "Dieses Add-on deinstallieren",
      "updateTitle": "Auf {version} aktualisieren",
      "updateBody": "Diese Version ändert die eigenen Tabellen des Add-ons. Nichts von dem, was Sie haben, wird entfernt; bis die Aktualisierung abgeschlossen ist, tut das Add-on nichts.",
      "update": "Aktualisieren",
      "updatePublicBody": "Diese Version würde mehr vom Add-on öffentlich öffnen. Aktualisieren Sie ohne Häkchen, und nichts Neues wird geöffnet.",
      "updateRolesBody": "Diese Version erlaubt Rollen von Apps mehr bei den Tabellen des Add-ons. Prüfen Sie vor dem Update, was jede erhält.",
      "updateCopyTitle": "{addOn} auf {database} auf {version} aktualisieren",
      "updateCopyOf": "Kopie {n} von {total}. Jede Kopie läuft mit derselben Version, daher wird eine nach der anderen aktualisiert.",
      "updateWiderBody": "Diese Version zeigt Besuchern über Endpunkte, die sie schon nutzen, mehr. Prüfen Sie vor dem Aktualisieren, was jeder zeigt."
    },
    "connect": {
      "apiKey": "API-Schlüssel",
      "submit": "Verbinden"
    },
    "consent": {
      "cancel": "Abbrechen",
      "close": "Schließen",
      "confirm": "Installieren",
      "hosts": "Verbinden mit",
      "loading": "Wird ermittelt, was das bewirken würde …",
      "subtitle": "Was dieses Add-on tun wird, bevor es das tun kann.",
      "title": "{name} installieren",
      "database": "Welche Datenbank?",
      "databaseHelp": "Dieses Add-on führt eigene Tabellen, und alle liegen in einer Datenbank. Später lässt es sich nicht verschieben.",
      "databasePick": "Datenbank wählen"
    },
    "error": "Etwas ist schiefgelaufen",
    "incomplete": {
      "tables": "beim Anlegen seiner Tabellen",
      "seeds": "beim Hinzufügen der Zeilen, mit denen seine Tabellen beginnen",
      "writers": "beim Hinzufügen seiner Seiten, Rollen und Regeln",
      "finish": "beim Abschließen",
      "body": "Die Installation wurde {stage} angehalten. Nichts wurde rückgängig gemacht, und nichts ist verloren: Installieren Sie es erneut, um sie abzuschließen.",
      "update": "Die Aktualisierung wurde mittendrin angehalten. Nichts wurde rückgängig gemacht, und bis sie abgeschlossen ist, tut das Add-on nichts: Aktualisieren Sie es erneut, um sie abzuschließen."
    },
    "installed": {
      "connected": "Verbunden",
      "disconnect": "Trennen",
      "egress": "Darf kontaktieren: {hosts}",
      "emptyBody": "Installieren Sie oben ein Add-on, dann erscheint es hier mit seinen Hosts und seiner Verbindung.",
      "emptyTitle": "Noch nichts installiert",
      "missing": "Fehlt",
      "missingBody": "Seine Dateien liegen nicht auf diesem Server, daher wird nichts davon geladen. Installieren Sie es erneut oder entfernen Sie es.",
      "untrusted": "Sein Code wurde nicht geladen: Adminium weiß nicht, von wem dieses Paket stammt (es ist weder eines, das diese Version mitbringt, noch eines aus dem Katalog). Installieren Sie es aus dem Katalog, um es zu nutzen.",
      "notLoaded": "Ein Teil seines Codes wurde nicht geladen. Das Protokoll des Servers nennt den Grund.",
      "notConnected": "Nicht verbunden",
      "off": "aus",
      "on": "an",
      "title": "Installiert",
      "uninstall": "Deinstallieren",
      "setUpInPayments": "In Zahlungen einrichten",
      "paymentsWho": "Eingerichtet wird das in Zahlungen, von jemandem mit der Berechtigung „Zahlungen einrichten“.",
      "sourcesWhere": "Richten Sie seine Quellen auf seinem eigenen Bildschirm „Quellen“ ein.",
      "sourceEgress": "{source} darf Folgendes kontaktieren: {hosts}",
      "sourceWebsite": "{source}: Adminium liest die Website jeder Firma selbst"
    },
    "job": {
      "body": "Wird geladen und geprüft. Installiert wird erst auf Ihr Wort.",
      "failed": "Der Download wurde nicht abgeschlossen. Es wurde nichts installiert.",
      "title": "Wird heruntergeladen"
    },
    "plan": {
      "blocked": "Das kann hier nicht installiert werden",
      "needsColumns": "Dieses Add-on benötigt Spalten, die Sie nicht haben",
      "needsColumnsBody": "Adminium fügt Tabellen, die Ihnen bereits gehören, keine Spalten hinzu. Legen Sie sie selbst an, dann installieren Sie.",
      "noData": "Dieses Add-on liest und schreibt keine eigenen Tabellen.",
      "reuse": "Dieses Add-on verwendet Tabellen, die Sie bereits haben:",
      "willCreate": "Dadurch werden Tabellen in Ihrer Datenbank angelegt",
      "willCreateBody": "Bei der Installation werden diese Tabellen angelegt. Eine spätere Deinstallation lässt sie und ihre Daten unberührt.",
      "database": "Seine Tabellen kommen in die Datenbank „{name}“.",
      "pages": "Seiten: {names}.",
      "roles": "Rollen: {names}. Sie erhalten die erste, damit Sie seine Seiten öffnen können.",
      "lists": "Auswahllisten: {names}.",
      "documents": "Dokumentlayouts: {count}.",
      "seeds": "Seine Tabellen beginnen mit einigen eigenen Zeilen, die Sie ändern können.",
      "makesTitle": "Die Installation fügt außerdem hinzu"
    },
    "settings": {
      "badJson": "Das ist kein gültiges JSON und wurde nicht gespeichert.",
      "fillFailed": "Das eigene Einstellungsfeld dieses Add-ons konnte nicht geladen werden. Nichts davon wurde ausgeführt.",
      "fillSaveFailed": "Diese Änderung konnte nicht gespeichert werden. Es wurde nichts geändert.",
      "notHere": "Dieses Add-on ist nicht installiert",
      "notHereBody": "Dieses Add-on ist hier nicht installiert, oder seine Einstellungen gehören nicht zu Ihren Aufgaben. Eine Administratorin oder ein Administrator kann es installieren oder Ihrer Rolle seine Einstellungen geben.",
      "pageNamed": "Einstellungen: {name}",
      "pageTitle": "Add-on-Einstellungen",
      "save": "Einstellungen speichern",
      "title": "Einstellungen"
    },
    "sideload": {
      "file": "Paketdatei (.tgz)",
      "hint": "Für einen Server ohne Internet. Wird genau wie ein Download geprüft und braucht daher den mitgelieferten Hash.",
      "sha": "Integrität (sha512-…)",
      "shaHint": "Der mit dem Release veröffentlichte sha512-Wert, neben dem Download-Link auf adminium.dev/marketplace. Passen die Bytes nicht, wird der Upload abgelehnt.",
      "submit": "Hochladen",
      "title": "Paket hochladen",
      "uploaded": {
        "title": "{name} {version} hochgeladen",
        "body": "Installieren Sie es über die Liste oben."
      },
      "untrusted": "Das Paket ist gespeichert und kann installiert werden, aber Adminium weiß nicht, von wem es stammt: Der Teil, der beim Speichern eines Datensatzes Entscheidungen trifft, wird nicht ausgeführt.",
      "untrustedCode": "Das Paket ist gespeichert und kann installiert werden, aber Adminium weiß nicht, von wem es stammt: Der Code, den es in Adminium ausführt, wird nicht ausgeführt. Installieren Sie es aus dem Katalog, um es zu nutzen."
    },
    "subtitle": "Zusätzliche Funktionen für Ihre Apps – Versand, Grafik, Daten. Jedes sagt vor der Installation, was es benötigt.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "Es wird noch verwendet",
      "inUsePosting": "Eine Regel auf „{table}“ übergibt ihm Zeilen.",
      "inUsePrice": "Die Preisregel auf „{table}“ fragt es nach Preisen.",
      "inUseFeature": "{app} verwendet es für „{feature}“. Schalten Sie es zuerst für {app} aus.",
      "pages": "Seine Seiten werden entfernt: {names}.",
      "pagesKept": "Seiten, die Sie bearbeitet haben, bleiben als Ihre eigenen: {names}.",
      "roles": "Seine Rollen werden entfernt: {names}. Wer eine davon hat, verliert sie ({count}).",
      "tables": "Seine Tabellen bleiben, mit jeder Zeile: {names}.",
      "drop": "Auch seine Tabellen und alles darin löschen. Das lässt sich nicht rückgängig machen.",
      "type": "Geben Sie {key} ein, um seine Tabellen zu löschen"
    },
    "upgradeNote": "Beim Aktualisieren bleiben die Hosts, mit denen ein Add-on verbunden ist, und die bestehende Verbindung erhalten.",
    "veto": {
      "body": "Die Einstellung ist gespeichert, aber Netzwerkfunktionen sind für diesen Server aus, und das gilt. Geladene Add-ons laufen weiter, und Sie können eins hochladen.",
      "title": "Diese Installation kann nicht online suchen"
    },
    "public": {
      "title": "Öffentlicher Zugriff",
      "through": "Ihre Kunden erreichen es über den öffentlichen Schlüssel einer App, mit der es verbunden ist: {refs}.",
      "link": "Es legt einen eigenen Link-Schlüssel an: Wer einen Link hat, öffnet genau diesen einen Datensatz und kann ihn nur lesen.",
      "ownLink": "Es erstellt einen eigenen Link-Schlüssel: Wer den eigenen Link eines Datensatzes hat, öffnet genau diesen Datensatz und darf einen Teil davon ändern, solange er in einem Status ist, den das Add-on nennt.",
      "ownLinkRemove": "Es erstellt einen eigenen Link-Schlüssel: Wer den eigenen Link eines Datensatzes hat, öffnet genau diesen Datensatz und darf einen Teil davon ändern oder ihn löschen, solange er in einem Status ist, den das Add-on nennt.",
      "allow": "Öffentlichen Zugriff erlauben",
      "allowHelp": "Ohne Häkchen wird nichts öffentlich geöffnet. Sie können es später erlauben.",
      "cannot": "Das kann nur erlauben, wer API-Schlüssel verwalten darf.",
      "askTitle": "Öffentlichen Zugriff erlauben?",
      "askBody": "{name} ist für {app} eingeschaltet, und nichts davon ist bisher öffentlich. Wenn Sie es erlauben, kommt Folgendes auf den öffentlichen Schlüssel von {app}: {refs}.",
      "askLater": "Jetzt nicht",
      "askConfirm": "Erlauben"
    },
    "forms": {
      "notVouched": "Das Paket ist gespeichert und kann installiert werden, aber Adminium weiß nicht, wer es erstellt hat: Seine Formulare öffnen sich für Besucher nicht. Installieren Sie es aus dem Katalog, um sie zu nutzen."
    },
    "copyFailed": "{database}, Kopie {n} von {total}: {message}",
    "copiesDone": "{count, plural, one {Die Kopie davor ist aktualisiert.} other {Die # Kopien davor sind aktualisiert.}} Klicken Sie auf „Aktualisieren“, um fortzufahren."
  },
  "capability": {
    "importNoLiveHealth": "Keine Live-Datenbankverbindung — Health-Checks und Schema-Drift-Erkennung sind für diese Quelle nicht verfügbar.",
    "importNoRowCounts": "Schemadateien enthalten keine Zeilenzahlen — die Tabellenliste zeigt — statt erfundener Werte.",
    "mysqlApproxRows": "MySQL-Zeilenzahlen sind Schätzungen der Storage-Engine (Abweichungen bis ±40 % möglich) — sie werden mit ≈ angezeigt.",
    "mysqlFkEnum": "MySQL liefert schwächere FK-/Enum-Metadaten: MyISAM-Tabellen deklarieren keine Fremdschlüssel, Enums sind spaltengebundene enum(…)-Typen, und CHECK-Constraints erfordern MySQL 8.0.16+ / MariaDB 10.2+.",
    "rowsApproximate": "Schätzung der Storage-Engine — kann bei InnoDB um bis zu ±40 % abweichen.",
    "rowsNoEstimate": "Die Engine hat für diese Tabelle keine Schätzung gemeldet.",
    "rowsRunAnalyze": "Noch keine Schätzung — führen Sie ANALYZE auf der Datenbank aus, um Zeilenzahlen zu erhalten.",
    "rowsUnavailable": "Schemadateien haben keine Live-Datenbank — Zeilenzahlen sind unbekannt, bis Sie eine verbinden.",
    "sqliteCheckEnums": "SQLite hat keinen nativen Enum-Typ — Enums werden aus CHECK-(col IN (…))-Constraints abgeleitet.",
    "sqliteNoComments": "SQLite kennt keine Spaltenkommentare — verwenden Sie den Schema-Remap-Editor, um Beschriftungen zu vergeben."
  },
  "design": {
    "adopt": {
      "action": "Zur App hinzufügen",
      "done": "{created} Seiten erstellt, {updated} aktualisiert, {unchanged} bereits aktuell.",
      "everything": "Diese Verbindung zeigt bereits jede Tabelle, es musste nichts aufgenommen werden.",
      "forbidden": "Ihre Rolle darf das Schema ändern, aber keine Seiten erzeugen. Bitten Sie eine Administratorin oder einen Administrator mit Verbindungsverwaltung, diese Tabellen zur App hinzuzufügen.",
      "grants": "Keine Rolle erhält automatisch Zugriff — vergeben Sie ihn unter Einstellungen → Rollen.",
      "offer": "Eine neue Tabelle bewirkt nichts, solange sie keine Seite hat. {tables} zur App hinzufügen?",
      "skippedEdited": "Unangetastet gelassen, weil Sie sie bearbeitet haben: {pages}."
    },
    "apply": "Anwenden",
    "brokenEnumValues": "Jeder erlaubte Wert bei {columns} muss ausgefüllt und von den anderen verschieden sein.",
    "ceiling": {
      "authorise": "Dieses Neuschreiben autorisieren",
      "body": "{table} enthält über {rows} Zeilen — mehr, als Adminium von sich aus neu schreibt. Nur eine Super-Admin-Rolle kann das autorisieren, und die Tabelle bleibt für die Dauer des Neuschreibens gesperrt.",
      "hint": "Geben Sie den Tabellennamen genau so ein, wie er oben steht.",
      "notYours": "{table} enthält über {rows} Zeilen. Nur eine Super-Admin-Rolle kann ein Neuschreiben dieser Größe autorisieren — fragen Sie eine, oder führen Sie die Änderung in einem Wartungsfenster mit eigenen Werkzeugen durch.",
      "prompt": "Geben Sie {table} erneut ein, um das Neuschreiben zu autorisieren"
    },
    "column": {
      "default": "Startwert",
      "defaultValue": "Wert",
      "help": "Was bedeuten diese Einstellungen?",
      "length": "Länge",
      "link": "Verknüpft mit",
      "linkHelp": "Verknüpfen Sie dies mit einer Zeile in einer anderen Tabelle.",
      "linkTypeNote": "Der Typ entspricht dem Schlüssel der verknüpften Tabelle.",
      "name": "Name",
      "namePlaceholder": "client_id",
      "noLink": "Nichts",
      "onDelete": "Wenn die verknüpfte Zeile gelöscht wird",
      "precision": "Genauigkeit",
      "primaryKey": "Primärschlüssel",
      "remove": "{name} entfernen",
      "required": "Erforderlich",
      "type": "Typ",
      "unique": "Eindeutig"
    },
    "confirm": {
      "body": "Diese Änderung verwirft Daten oder entfernt ein Objekt. Adminium kann sie nicht rückgängig machen.",
      "cancel": "Abbrechen",
      "close": "Schließen",
      "confirm": "Änderungen anwenden",
      "prompt": "Geben Sie {word} ein, um zu bestätigen",
      "title": "Destruktive Änderung anwenden"
    },
    "default": {
      "autoincrement": "Vom letzten Datensatz aufwärts zählen",
      "false": "Nein",
      "literal": "Ein Wert",
      "none": "Nichts",
      "now": "Das aktuelle Datum und die Uhrzeit",
      "true": "Ja",
      "uuid": "Eine neue eindeutige ID"
    },
    "designer": "Tabellen-Designer",
    "discard": "Änderungen verwerfen",
    "discardTable": "Diese neue Tabelle verwerfen",
    "dropping": "Zum Löschen vorgemerkt",
    "empty": {
      "body": "Erstellen Sie eine Tabelle oder wählen Sie eine zum Bearbeiten. Nichts erreicht Ihre Datenbank, bevor Sie die Anweisungen geprüft und angewendet haben.",
      "title": "Entwerfen Sie Ihr Schema"
    },
    "error": {
      "atColumn": "Spalte {n}, {field}",
      "atTable": "Tabelle {field}",
      "empty": "Ein Name ist erforderlich.",
      "identifier": "Nur Kleinbuchstaben, Ziffern und Unterstriche, beginnend mit einem Buchstaben.",
      "tooLong": "Zu lang — {dialect} erlaubt {max} Zeichen.",
      "unsafeDefault": "Dieser Standardausdruck kann nicht verwendet werden: Er enthält ein Semikolon, einen Kommentar, einen Backslash, ein Dollarzeichen oder ein offenes Anführungszeichen bzw. eine offene Klammer. Ändere ihn und versuche es erneut.",
      "unsafeType": "Dieser Spaltentyp kann nicht verwendet werden: Er enthält mehr als einen Typ, etwa ein Semikolon, einen Kommentar, eine Einschränkung oder ein offenes Anführungszeichen bzw. eine offene Klammer. Ändere ihn und versuche es erneut.",
      "unsafeCheck": "Diese Prüfung kann nicht verwendet werden: Sie enthält ein Semikolon, einen Kommentar, einen Backslash, ein Dollarzeichen oder ein offenes Anführungszeichen bzw. eine offene Klammer. Ändere sie und versuche es erneut."
    },
    "existing": "Vorhandene Tabellen",
    "hazard": {
      "irreversible": "Nicht umkehrbar",
      "locking": "Hält eine Sperre",
      "lossy": "Verwirft Daten",
      "refused": "Abgelehnt",
      "rewrite": "Schreibt die Tabelle neu",
      "safe": "Sicher"
    },
    "help": {
      "close": "Schließen",
      "default": {
        "example": "Ein Feld „Erstellt am“, das mit dem aktuellen Datum und der Uhrzeit beginnt, muss nie getippt werden und kann nicht falsch sein.",
        "term": "Startwert",
        "what": "Was im Feld steht, wenn es niemand ausfüllt. Die Datenbank trägt den Wert selbst ein — auch bei Datensätzen, die außerhalb von Adminium entstehen."
      },
      "keyGeneration": {
        "example": "Nur PostgreSQL kann eine eindeutige ID erzeugen und direkt zurückgeben; auf den anderen Engines zählt der Schlüssel hoch.",
        "term": "Wie der Schlüssel gefüllt wird",
        "what": "Woher die ID jedes Datensatzes kommt. Aufwärtszählen ergibt 1, 2, 3 und passt für die meisten Tabellen; eine eindeutige ID ist lang und zufällig — schwerer zu erraten und schwerer vorzulesen."
      },
      "link": {
        "example": "Eine Reservierung ist mit einem Kunden verknüpft. Adminium zeigt dann den Kunden bei der Reservierung und die Reservierungen beim Kunden.",
        "term": "Verknüpfung mit einer anderen Tabelle",
        "what": "Verbindet diese Zeile mit einer Zeile in einer anderen Tabelle und lässt die Datenbank darüber wachen, dass die Verknüpfung stimmt — Sie können nicht auf etwas zeigen, das es nicht gibt."
      },
      "primaryKey": {
        "example": "Ohne Primärschlüssel kann Adminium die Zeilen auflisten, aber keine einzelne bearbeiten oder löschen.",
        "term": "Primärschlüssel",
        "what": "Das Feld, das jede Zeile identifiziert — daran unterscheidet Adminium eine Zeile von der anderen. Jede Tabelle sollte genau eines haben, und fast immer ist es das Feld „id“, das für Sie angelegt wurde."
      },
      "required": {
        "example": "Eine Bestellung braucht einen Kunden, dieses Feld ist also erforderlich. Ein Lieferhinweis ist optional, dieses nicht.",
        "term": "Erforderlich",
        "what": "Das Feld muss ausgefüllt sein. Solange es leer ist, lässt sich die Zeile nicht speichern."
      },
      "subtitle": "Verständliche Beschreibungen jeder Einstellung und was sie für die Menschen ändert, die Ihre App nutzen.",
      "title": "Was diese Felder bedeuten",
      "type": {
        "example": "Eine Telefonnummer ist meist Text, keine Zahl — bei Zahlen fallen führende Nullen weg.",
        "term": "Typ",
        "what": "Welche Art von Information das Feld enthält — Wörter, ganze Zahlen, Geldbeträge, ein Datum, eine Ja/Nein-Antwort. Erst der richtige Typ lässt Adminium eine Datumsauswahl statt eines Textfelds zeigen und eine Spalte mit Geldbeträgen aufsummieren."
      },
      "unique": {
        "example": "Zwei Kunden sollten sich keine E-Mail-Adresse teilen — als eindeutig markiert, können sie es nicht.",
        "term": "Eindeutig",
        "what": "Keine zwei Zeilen dürfen denselben Wert enthalten. Die Datenbank weist die zweite ab."
      },
      "values": {
        "example": "Ein Status: neu, in Arbeit oder erledigt. Niemand kann „in-arbet“ tippen und versehentlich einen vierten Status anlegen.",
        "term": "Erlaubte Werte",
        "what": "Die vollständige Liste der Antworten, die dieses Feld annimmt. Alles andere weist die Datenbank zurück, und Adminium zeigt die Liste als Schaltflächen oder Menü statt als Textfeld."
      }
    },
    "keepTable": "{table} behalten",
    "newTable": "Neue Tabelle",
    "onDelete": {
      "cascade": "Diese Zeile ebenfalls löschen",
      "restrict": "Löschen verhindern",
      "setNull": "Dieses Feld leer lassen"
    },
    "plan": "Änderungen prüfen",
    "result": {
      "applied": "Angewendet. Adminium hat Ihr Schema neu eingelesen.",
      "failed": "Es wurde nichts angewendet — Ihre Datenbank ist unverändert. {error}",
      "partial": "Teilweise angewendet: {done} von {total} Schritten liefen. Dieselben Änderungen erneut anzuwenden schließt sie ab.",
      "repaired": "Die Umbenennung wurde auf {pages, plural, one {# Seite} other {# Seiten}}, {grants, plural, one {# Rollenrecht} other {# Rollenrechte}} und {overrides, plural, one {# Schema-Überschreibung} other {# Schema-Überschreibungen}} übertragen."
    },
    "review": {
      "noChanges": "Noch keine Schemaänderungen.",
      "pending": "Prüfen Sie Ihre Änderungen, um die genauen Anweisungen zu sehen, die Adminium ausführt.",
      "steps": "Geplante Schritte",
      "superAdmin": "Super-Administrator",
      "unfinished": "Eine frühere Anwendung auf dieser Verbindung hat nie ein Ergebnis gemeldet. Ihr Schema liegt möglicherweise zwischen zwei Formen — prüfen Sie den Änderungsverlauf, bevor Sie weitere anwenden."
    },
    "reviewPane": "Prüfung",
    "table": {
      "addColumn": "Spalte hinzufügen",
      "columns": "Spalten",
      "drop": "Diese Tabelle löschen",
      "dropHelp": "Die Tabelle und alle ihre Zeilen werden zerstört. Sie sehen genau, was dadurch kaputtgeht, bevor etwas ausgeführt wird.",
      "keyCounted": "Vom letzten Datensatz aufwärts zählen",
      "keyGeneration": "Wie der Schlüssel gefüllt wird",
      "keyGenerationHelp": "Adminium liest den neuen Datensatz nach jedem Einfügen über diesen Schlüssel zurück.",
      "keyGenerationOne": "Auf {dialect} muss ein Schlüssel eine hochgezählte Ganzzahl sein: eine von der Datenbank erzeugte ID lässt sich nach dem Einfügen nicht zurücklesen.",
      "keyUnique": "Eine neue eindeutige ID",
      "name": "Tabellenname",
      "nameHelp": "Kleinbuchstaben, Ziffern und Unterstriche.",
      "namePlaceholder": "reservations",
      "noKey": "Diese Tabelle hat keinen Primärschlüssel, daher behandelt Adminium sie als schreibgeschützt — Zeilen lassen sich auflisten, aber nicht bearbeiten.",
      "renameHelp": "Eine Änderung benennt die Tabelle in Ihrer Datenbank um."
    },
    "unnamed": "Benennen Sie jede Tabelle und Spalte, um die Änderungen zu prüfen.",
    "unrepresentableDefaults": "Diese Spalten behalten einen von der Datenbank erzeugten Standardwert, den Adminium hier nicht bearbeiten kann; er bleibt unverändert: {columns}",
    "valuelessEnum": "Geben Sie {columns} mindestens einen erlaubten Wert, um die Änderungen zu prüfen.",
    "values": {
      "add": "Wert hinzufügen",
      "addOnly": "Diese Liste ist ein Typ in Ihrer Datenbank, und Postgres kann einen vorhandenen Wert weder entfernen noch umbenennen. Hinzufügen können Sie weitere.",
      "down": "{value} nach unten verschieben",
      "empty": "Eine Auswahlspalte braucht mindestens einen Wert, bevor die Änderung geprüft werden kann.",
      "label": "Erlaubte Werte",
      "placeholder": "in_progress",
      "remove": "{value} entfernen",
      "up": "{value} nach oben verschieben",
      "value": "Wert {n}"
    }
  },
  "diagram": {
    "ceiling": "Es werden die {shown} am stärksten verbundenen Tabellen gezeigt. {omitted} weitere sind ausgeblendet — suchen Sie danach, um eine einzublenden.",
    "legend": {
      "declared": "Fremdschlüssel",
      "inferred": "Abgeleitet",
      "virtual": "In Adminium hinzugefügt"
    },
    "legendLabel": "Legende",
    "node": {
      "foreignKey": "Fremdschlüssel",
      "more": "+{count} weitere",
      "primaryKey": "Primärschlüssel"
    },
    "outline": {
      "intro": "{tables} Tabellen und {relations} Beziehungen, als Liste.",
      "more": " und {count} weitere",
      "referencedBy": "Referenziert von: {list}",
      "references": "Referenziert: {list}"
    },
    "saveLayout": "Anordnung speichern",
    "search": "Tabelle oder Spalte finden",
    "showDiagram": "Diagramm anzeigen",
    "showList": "Als Liste anzeigen"
  },
  "documents": {
    "cancel": "Abbrechen",
    "connectionLabel": "Verbindung",
    "delete": "Löschen",
    "delivery": {
      "email": "Senden an",
      "noEmail": "An niemanden — nur am Datensatz behalten",
      "noEmailSlot": "Diese Belegart hat kein Adressfeld und kann daher nicht versendet werden.",
      "noSmtp": "Für dieses Adminium ist noch kein E-Mail-Server eingerichtet, es kann also nichts versendet werden. Richten Sie einen unter Studio → Einstellungen → E-Mail ein.",
      "stored": "Bleibt immer am Datensatz."
    },
    "disabled": "ausgeschaltet",
    "edit": "Bearbeiten",
    "empty": "Noch keine Zuordnungen.",
    "grants": {
      "refused": "Diese Zuordnung liest {tables}, was Sie nicht lesen dürfen. Belege daraus schlagen für Sie fehl.",
      "title": "Sie dürfen nicht alles davon lesen"
    },
    "intro": "Eine Zuordnung sagt, welche Spalten welcher Tabelle eine Belegart ergeben, was sie auslöst und wohin sie geht.",
    "name": "Diese Zuordnung benennen",
    "newFrom": "Neue Zuordnung für:",
    "noProvider": "Noch kann kein installiertes Add-on Belege zeichnen. Installieren Sie eines unter Add-ons, dann erscheinen hier die möglichen Zuordnungen.",
    "pickTable": "Tabelle wählen…",
    "prefix": "Nummernpräfix",
    "render": {
      "failedRow": "Es wurde nichts gezeichnet: {reason}",
      "intro": "Zeichnen Sie jetzt einen, aus einer Zeile Ihrer Wahl. Es wird nichts versendet – er bleibt am Datensatz wie jeder andere.",
      "noRows": "Noch keine Zeilen zum Zeichnen.",
      "open": "Öffnen",
      "pending": "Wird gezeichnet…",
      "pick": "Diese zeichnen",
      "ready": "Gezeichnet.",
      "saveFirst": "Speichern Sie die Zuordnung zuerst. Gezeichnet wird aus einer gespeicherten – so sehen Sie das Ergebnis, bevor es jemand anderes sieht.",
      "search": "Zeilen durchsuchen",
      "slow": "Es ist noch kein Beleg erschienen. Vielleicht wartet er noch – oder diese Installation führt keine Hintergrundaufträge aus; dann wird nichts gezeichnet, bis sie es tut.",
      "slowTitle": "Immer noch nichts"
    },
    "save": "Zuordnung speichern",
    "slot": {
      "byDefault": "Von Adminium gefüllt",
      "lineColumnOf": "{column} jeder Position",
      "lineColumns": "Was jede Spalte einer Position füllt",
      "looksLikeLines": "sieht nach Positionen aus",
      "noChildren": "Nichts in Ihrer Datenbank verweist auf diese Tabelle, es gibt also keine Positionen zu zeichnen. Ein Beleg braucht eine untergeordnete Tabelle mit einem Fremdschlüssel zurück auf diese.",
      "noLines": "Keine Positionen",
      "pii": "verborgene Daten",
      "typed": "Ein Wert, den ich eintrage",
      "typedHint": "Hier eingetragen, nicht aus Ihren Daten gelesen – jeder Beleg aus dieser Zuordnung bekommt denselben Wert.",
      "typedValue": "Wert für {slot}",
      "unmapped": "Nicht gefüllt"
    },
    "step": {
      "delivery": "Wohin er geht",
      "kind": "Art",
      "mapping": "Was jedes Feld füllt",
      "mappingHelp": "Jedes Feld liest eine Spalte – oder nimmt einen Wert, den Sie hier eintragen.",
      "render": "An einer Zeile ausprobieren",
      "table": "Verbindung und Tabelle",
      "trigger": "Was ihn auslöst"
    },
    "tableLabel": "Tabelle",
    "title": "Beleg-Zuordnungen",
    "trigger": {
      "created": "Wenn eine Zeile hinzukommt",
      "manual": "Nur auf Anforderung",
      "manualShort": "auf Anforderung",
      "note": "Zeilen aus einem Import oder direkt in die Datenbank geschriebene Zeilen lösen nichts aus — nur Schreibvorgänge über Adminium.",
      "noteTitle": "Was als Änderung zählt",
      "updated": "Wenn sich eine Zeile ändert",
      "whenColumn": "Nur wenn sich diese Spalte ändert",
      "anyColumn": "Beliebige Spalte",
      "whenValue": "…und diesen Wert annimmt",
      "whenValuePlaceholder": "Beliebiger Wert",
      "whenHelp": "Mit „Beliebige Spalte“ erstellt jede Änderung der Zeile das Dokument erneut – und versendet es erneut, falls es per E-Mail verschickt wird. Wählen Sie eine Spalte und einen Wert, etwa Status und bezahlt, um es nur einmal zu erstellen."
    },
    "unbound": "Noch auszufüllen: {slots}",
    "deleteConfirm": {
      "title": "Diese Zuordnung löschen?",
      "body": "Die Regel, die sie auslöst, wird ebenfalls gelöscht, und bereits daraus erstellte Dokumente verlieren ihre Verknüpfung. Dies kann nicht rückgängig gemacht werden.",
      "prompt": "Geben Sie {name} zur Bestätigung ein",
      "confirm": "Zuordnung löschen"
    },
    "deleteFailed": "Die Zuordnung wurde nicht gelöscht",
    "loadFailed": "Die Zuordnungen konnten nicht geladen werden"
  },
  "enrich": {
    "byo": {
      "cardDescription": "Kopieren Sie einen eigenständigen Prompt in Claude Code, ChatGPT oder ein beliebiges Tool — und fügen Sie das JSON zurück ein. Kein Schlüssel nötig, nichts verlässt diesen Rechner automatisch.",
      "cardTitle": "Einen Prompt in mein eigenes KI-Tool kopieren",
      "cardTitleRecommended": "Prompt in mein eigenes KI-Tool kopieren — empfohlen",
      "chunkTab": "Prompt {index}",
      "chunkTabs": "Prompt-Abschnitte",
      "chunkValid": "Abschnitt {index} validiert",
      "continueReview": "Weiter zur Prüfung",
      "copyErrors": "Fehler für Ihr KI-Tool kopieren",
      "copyErrorsDone": "Fehler kopiert",
      "copyErrorsHint": "Fügen Sie dies in Ihr KI-Tool zurück ein, um eine korrigierte Antwort zu erhalten.",
      "copyPrompt": "Prompt kopieren",
      "copyPromptDone": "Prompt kopiert",
      "download": ".md herunterladen",
      "droppedItems": "{count} Vorschläge wurden bei der Validierung verworfen — die Prüfung zeigt die übrigen.",
      "errorsTitle": "Die Validierung fand {count} Probleme",
      "guidance": "Führen Sie dies in einem beliebigen KI-Tool aus — Claude Code, ChatGPT, egal. Fügen Sie das zurückgegebene JSON unten ein.",
      "mergedBody": "Die Vorschläge können nun gegen die heuristische Grundlage geprüft werden.",
      "mergedTitle": "Alle {count} Abschnitte validiert und zusammengeführt",
      "mergedTitleSingle": "Antwort validiert",
      "pasteLabel": "JSON-Antwort einfügen",
      "pastePlaceholder": "JSON-Antwort hier einfügen…",
      "pendingBody": "Fügen Sie die JSON-Antwort oben ein und validieren Sie sie, um zur Prüfung fortzufahren.",
      "pendingBodyChunked": "Jeder Abschnitt muss validiert werden, bevor die Vorschläge zusammengeführt werden. Fügen Sie jeden Prompt oben ein und validieren Sie ihn.",
      "pendingTitle": "Validieren Sie jeden Prompt, um fortzufahren",
      "promptLabel": "Anreicherungs-Prompt",
      "promptLabelN": "Anreicherungs-Prompt {index} von {total}",
      "requestFailed": "Der Server war für die Validierung nicht erreichbar — erneut versuchen.",
      "tokenChip": "≈ {tokens} Tokens",
      "valid": "Antwort validiert",
      "validate": "Validieren",
      "wholeDocument": "gesamtes Dokument"
    },
    "copied": "Kopiert",
    "createFailed": "Der Anreicherungs-Prompt konnte nicht erstellt werden — erneut versuchen.",
    "createFailedTitle": "Konnte nicht starten",
    "direct": {
      "back": "Zurück zu den Optionen",
      "building": "Prompt wird erstellt…",
      "cancel": "Abbrechen",
      "continueReview": "Weiter zur Prüfung",
      "done": "Anreicherung abgeschlossen — prüfen Sie die Vorschläge.",
      "errorTitle": "Anreicherung fehlgeschlagen",
      "failed": "Der Anbieterlauf ist fehlgeschlagen. Prüfen Sie Ihre KI-Einstellungen und versuchen Sie es erneut.",
      "jobFailed": "Der Anreicherungslauf wurde nicht abgeschlossen.",
      "logLabel": "Anreicherungsprotokoll",
      "retry": "Erneut versuchen",
      "startFailed": "Der Lauf konnte nicht gestartet werden — erneut versuchen.",
      "subtitle": "Ihr Schema wird gesendet an",
      "title": "Anreicherung mit KI"
    },
    "fileBody": "Schema-Datei-Quellen haben noch keinen Snapshot zum Anreichern. Verbinden Sie eine aktive Datenbank für die KI-Anreicherung, oder fahren Sie fort — die heuristische Grundlage erzeugt weiterhin eine vollständige App.",
    "fileTitle": "KI-Anreicherung benötigt eine aktive Datenbank",
    "noTablesBody": "Diese Datenbank hat noch keine Tabellen, daher gibt es nichts, was die KI beschriften oder gruppieren könnte. Fahren Sie fort — sobald Tabellen vorhanden sind, können Sie die KI-Anreicherung jederzeit unter Einstellungen → KI ausführen.",
    "noTablesTitle": "Keine Tabellen zum Anreichern",
    "generatePrompt": "Prompt erzeugen",
    "intentLabel": "Wie möchten Sie anreichern?",
    "localeLocked": "(erforderlich)",
    "localesLegend": "Bezeichnungen übersetzen in",
    "noSections": "Wählen Sie mindestens eine Entscheidungsgruppe zum Anreichern.",
    "provider": {
      "configError": "Die Anbietereinstellungen konnten nicht geladen werden — konfigurieren Sie einen Anbieter unter Einstellungen → KI und kehren Sie dann zu diesem Schritt zurück.",
      "description": "Führen Sie die Anreicherung jetzt mit Ihrem konfigurierten Anbieter aus. Sie prüfen jeden Vorschlag als Diff.",
      "networkDisabled": "Dieses Adminium hat keinen ausgehenden Internetzugang und kann keine Anbieter-API erreichen. Nutzen Sie stattdessen den Kopieren-und-Einfügen-Weg — gleicher Prompt, gleiche Prüfung.",
      "readyBody": "Wählen Sie oben „Meinen KI-Anbieter verwenden“, um die Anreicherung jetzt für diese Verbindung auszuführen.",
      "readyTitle": "KI-Anbieter konfiguriert",
      "setUpHere": "Anbieter hier einrichten",
      "setUpHide": "Anbietereinrichtung ausblenden",
      "settingsHint": "Möchten Sie es direkt ausführen?",
      "settingsLink": "Anbieter in Einstellungen → KI konfigurieren",
      "title": "Meinen KI-Anbieter verwenden",
      "unconfigured": "Es ist noch kein KI-Anbieter konfiguriert — richten Sie unten einen ein, oder kopieren Sie einen Prompt in Ihr eigenes KI-Tool."
    },
    "providerFallback": "Ihr KI-Anbieter",
    "samplingHint": "Nimmt bis zu 20 echte Werte pro Nicht-PII-Spalte in den Prompt auf.",
    "samplingPreviewBody": "Bis zu 20 häufigste Werte pro Nicht-PII-Spalte, plus Min/Max für numerische und Datumsspalten. Als PII markierte Spalten werden nie beprobt. Alles Übrige bleibt rein aggregiert. Prüfen Sie den genauen Prompt vor dem Kopieren (BYO) — ohne Ihr Zutun wird nichts gesendet.",
    "samplingPreviewTitle": "Was diesen Rechner verlässt",
    "samplingTitle": "Beispielwerte einbeziehen",
    "section": {
      "enums": "Enum-Semantik",
      "groups": "Navigationsgruppen",
      "icons": "Symbole",
      "keys": "Schlüsselspalten",
      "labels": "Bezeichnungen & Beschreibungen",
      "microcopy": "Mikrotexte",
      "pii": "PII & Maskierung",
      "relations": "Beziehungen",
      "templates": "Seitenvorlagen",
      "widgets": "Dashboard-Widgets"
    },
    "sectionsLegend": "Worüber soll die KI entscheiden?",
    "skip": {
      "confirmBody": "Die generierte App verwendet die heuristischen Bezeichnungen, Gruppen und Dashboards. Fahren Sie mit dem Generieren fort — Sie können die KI-Anreicherung jederzeit über Einstellungen → KI ausführen.",
      "confirmTitle": "Weiter mit Heuristik",
      "description": "Aus der heuristischen Grundlage generieren. Sie können später über Einstellungen → KI anreichern — Überspringen wird nie bestraft.",
      "title": "Überspringen — nur Heuristik verwenden"
    },
    "startOver": "Von vorn beginnen",
    "startProvider": "Anreicherung starten",
    "subtitle": "Verfeinern Sie die generierten Bezeichnungen, Gruppen, Enums und Dashboards optional mit einem LLM. Die heuristische Grundlage funktioniert auch ohne — dies fügt nur Vorschläge hinzu, die Sie prüfen, bevor etwas angewendet wird.",
    "title": "Mit KI anreichern"
  },
  "generate": {
    "errorTitle": "Generierung fehlgeschlagen",
    "failed": "Generierung fehlgeschlagen — versuchen Sie es erneut oder führen Sie zuerst die Introspektion erneut aus.",
    "fileBody": "Ihr Schema wurde sauber geparst und die Vorschau oben ist echt. Eine laufende App direkt aus einer Schemadatei (mit Platzhalterzeilen) zu generieren ist noch nicht verfügbar — verbinden Sie eine Live-Datenbank, um heute zu generieren.",
    "fileTitle": "Schemadatei geparst — die Generierung benötigt eine Live-Datenbank",
    "log": {
      "classifying": "Schema wird klassifiziert…",
      "composing": "Vorlagen werden zusammengestellt…",
      "done": "{pages} Seiten in {groups} Navigationsgruppen generiert",
      "writing": "Seiten werden geschrieben…"
    },
    "logLabel": "Generierungsprotokoll",
    "openApp": "App öffnen",
    "run": "Dashboard generieren",
    "subtitle": "Eine Seite pro einbezogener Tabelle plus Dashboards je Domäne — Zweck:",
    "successBody": "{pages} Seiten in {groups} Navigationsgruppen — aus Ihrem Schema generiert, im Studio bearbeitbar.",
    "successTitle": "Ihr Dashboard ist bereit",
    "title": "Generieren Sie Ihre App",
    "blankBody": "Es wurde nichts generiert, genau wie gewünscht. Bauen Sie Ihre erste Seite aus dieser Verbindung, wann immer Sie bereit sind.",
    "blankTitle": "Ihre Verbindung ist bereit",
    "createPage": "Seite erstellen"
  },
  "hostedApps": {
    "browse": {
      "title": "Apps, die Sie installieren können",
      "subtitle": "Fertige Apps, die mit diesem Build geliefert wurden. Eine Installation legt die benötigten Tabellen an und liefert die Oberflächen aus — bis Sie den Plan bestätigen, passiert nichts.",
      "search": "Apps suchen…",
      "clear": "Suche leeren",
      "all": "Alle",
      "by": "von {publisher}",
      "install": "Installieren",
      "installed": "Installiert",
      "missing": "Fehlt",
      "noMatch": "Keine App passt zu dieser Suche",
      "noMatchBody": "Versuchen Sie einen anderen Begriff oder eine andere Kategorie.",
      "emptyTitle": "Keine Apps zum Installieren verfügbar",
      "emptyBody": "Apps, die mit diesem Build geliefert werden, erscheinen hier. Lassen Sie ADMINIUM_BUNDLED_APPS auf ein Verzeichnis mit App-Paketen zeigen, oder laden Sie selbst eines hoch.",
      "unreadable": "Das Manifest dieses Pakets konnte nicht gelesen werden. Es lässt sich nicht installieren — verwerfen Sie es unten.",
      "subtitleOnline": "Apps, die mit diesem Build geliefert wurden, dazu die aus dem Online-Katalog. Eine Installation lädt die App bei Bedarf herunter und legt die benötigten Tabellen an — bis Sie den Plan bestätigen, passiert nichts.",
      "neverChecked": "Der Online-Katalog ist aktiv, wurde aber noch nicht geprüft. Suchen Sie nach Neuerem, um seine Apps aufzulisten.",
      "refresh": "Nach Neuerem suchen",
      "toggle": "Online-App-Katalog durchsuchen",
      "emptyOnlineBody": "Der Online-Katalog ist aktiv, aber noch ist nichts aufgelistet. Suchen Sie nach Neuerem, um ihn abzurufen.",
      "fromCatalog": "Online",
      "needsNewer": "Benötigt Adminium {version} oder neuer",
      "comingSoon": "Demnächst",
      "notYet": "Noch nicht verfügbar",
      "updated": "Aktualisiert am {date}",
      "needsAddOns": "Benötigt {names}",
      "fetching": "adminium.dev wird gefragt, was verfügbar ist. Das dauert einen Moment.",
      "offLine": "Die Liste von adminium.dev ist auf diesem Server aus. Sie anzuzeigen fragt adminium.dev nach der Liste; dabei erfährt es die Adresse dieses Servers, die Uhrzeit und seine Adminium-Version. Eine Installation nennt die jeweilige App.",
      "showAvailable": "Verfügbares anzeigen"
    },
    "domains": {
      "add": "Domain anhängen",
      "docsLink": "So richten Sie eine Domain ein",
      "hostLabel": "Host",
      "instanceLabel": "Instanz",
      "instanceOwn": "Die App selbst",
      "issuesTitle": "Die Domain-Zuordnung wurde abgelehnt",
      "none": "Keine Domains angehängt.",
      "remove": "Entfernen",
      "save": "Domains speichern",
      "savedBody": "Zuordnungen greifen innerhalb weniger Sekunden. Ein Host antwortet erst, wenn sein DNS und Ihr Proxy diese Instanz tatsächlich erreichen.",
      "savedTitle": "Gespeichert",
      "stepDns": "Richten Sie den Host in Ihrem DNS auf diesen Server — mit demselben Eintragstyp und Ziel wie die Adresse, über die Sie dieses Dashboard aufrufen.",
      "stepProxy": "Geben Sie dem Host einen eigenen Site-Block auf Ihrem Reverse-Proxy, der den Host-Header unverändert durchreicht — und laden Sie den Proxy anschließend neu. Das Bearbeiten der Konfigurationsdatei ändert nichts an einem bereits laufenden Prozess.",
      "stepSignIn": "Bei Mitarbeiter-Oberflächen müssen Sie sich erneut anmelden: Sitzungs-Cookies gehören zu genau einem Host, deshalb führt ein zugeordneter Host Sie zuerst auf seine eigene Anmeldeseite.",
      "subtitle": "Richten Sie das DNS einer Domain auf Ihren Proxy, reichen Sie den Host-Header an Adminium durch und hängen Sie sie hier an — dieser Host liefert dann die Oberfläche statt dieses Dashboards. Zertifikate bleiben auf Ihrem Proxy.",
      "surfaceLabel": "Oberfläche",
      "title": "Domains",
      "pages": "Formulare und Seiten",
      "homeLabel": "Startseite",
      "homeNone": "Noch kein veröffentlichtes Formular und keine veröffentlichte Seite",
      "homeOff": "Diese Seite ist nicht mehr veröffentlicht: Besucher von {host} finden dort nichts.",
      "homeMissing": "Veröffentlichen Sie zuerst ein Formular oder eine Seite: Dieser Host braucht eine veröffentlichte Startseite.",
      "invalidHome": "Die Startseite von {host} muss die Adresse eines veröffentlichten Formulars oder einer veröffentlichten Seite unter /x/ sein."
    },
    "emptyBody": "Setzen Sie ADMINIUM_SURFACES_DIR auf ein Verzeichnis gebauter Oberflächen — ein Ordner je App und Seite, jeweils mit index.html — und starten Sie neu. Sie werden dann unter /apps/ ausgeliefert und erscheinen hier.",
    "emptyTitle": "Es werden keine App-Oberflächen ausgeliefert",
    "error": "Etwas ist schiefgelaufen",
    "install": {
      "steps": {
        "bundle": "Paket",
        "database": "Datenbank",
        "plan": "Schemaplan",
        "done": "Fertig"
      },
      "progress": "Installationsfortschritt",
      "failed": "Installation fehlgeschlagen",
      "bundle": {
        "title": "App-Paket hochladen",
        "file": "Paketdatei (.tgz)",
        "fileHint": "Es wird nichts angelegt, bevor Sie den Schemaplan bestätigen.",
        "fileOnly": "Die Datei der App (.tgz)."
      },
      "database": {
        "title": "In welche Datenbank installieren?",
        "hint": "Wählen Sie eine beschreibbare Verbindung. Dort werden die Tabellen angelegt, und daraus liest die App anschließend.",
        "tables": "Tabellen: {count}",
        "readOnly": "Nur lesend",
        "writable": "Beschreibbar",
        "noWritable": "Keine beschreibbare Verbindung",
        "allReadOnly": "Alle Verbindungen hier verwenden eine nur lesende Rolle, daher kann keine App ihre Tabellen anlegen. Verbinden Sie zuerst eine, die DDL ausführen darf.",
        "version": "{app} {version} wird installiert.",
        "ownCopy": "Jede Datenbank kann ihre eigene Kopie von {app} haben.",
        "noneTitle": "Noch keine Datenbank",
        "none": "Verbinden Sie zuerst eine Datenbank. Eine App kommt in eine Datenbank, die dieser Server schon hat.",
        "installed": "Installiert · {version}",
        "notTouched": "Diese Kopie bekommt eigene Einstellungen, Rollen und Mailvorlagen. {app} auf {databases} wird nicht angetastet."
      },
      "plan": {
        "title": "Schemaplan prüfen",
        "hint": "Genau das wird in Ihrer Datenbank angelegt. Bisher wurde nichts geschrieben.",
        "refused": "Diese App kann hier nicht installiert werden",
        "create": "Anlegen",
        "reuse": "Vorhandene nutzen",
        "toggleDdl": "DDL-Vorschau anzeigen",
        "ddl": "DDL-Vorschau",
        "ddlNote": "Beispielhaft. Der Server erzeugt die exakte Anweisung für Ihre Engine, inklusive Fremdschlüsseln.",
        "summary": "{created} angelegt · {reused} wiederverwendet",
        "ruleWarnings": "Einige Regeln dieser App würden zeigen, was eine Ihrer Tabellen verbirgt, und werden ausgelassen",
        "pageWarnings": "Einige Seiten dieser App kommen ohne Tabelle an",
        "oneVersion": "{database} hat {app} {version}, und jede Kopie einer App läuft mit derselben Version. Aktualisieren Sie zuerst die Kopien und installieren Sie diese dann hier."
      },
      "done": {
        "body": "{key} wird jetzt ausgeliefert. Wählen Sie unten, wo die Mitarbeiterseite erscheint.",
        "titleApp": "{app} ist installiert",
        "tablesCreated": "In {connection} angelegte Tabellen",
        "tablesKept": "Unverändert verwendete Tabellen",
        "pages": "Erzeugte Seiten",
        "sampleNotAdded": "nicht hinzugefügt",
        "sampleAdding": "wird hinzugefügt…",
        "sampleAdded": "hinzugefügt",
        "sampleLater": "Sie können sie später auf der Seite der App hinzufügen.",
        "titleOn": "{app} {version} ist auf {database} installiert",
        "rulesOff": "Regeln, die Daten nach außen senden",
        "rulesOffValue": "{count}, ausgeschaltet",
        "toDo": "{count, plural, one {# Sache zu erledigen} other {# Sachen zu erledigen}}",
        "openPage": "Seite der App öffnen"
      },
      "cancel": "Abbrechen",
      "back": "Zurück",
      "upload": "Hochladen",
      "continue": "Weiter",
      "confirm": "Installieren",
      "finish": "Apps verwalten",
      "staged": "Entpackte Dateien: {files}",
      "footerStep": "Schritt {n} von {total}",
      "chosen": {
        "title": "{app} installieren",
        "hint": "Diese App kam mit Ihrem Build und liegt bereits auf der Festplatte. Es wird nichts angelegt, bevor Sie den Schemaplan bestätigen."
      },
      "downloaded": {
        "hint": "Aus dem Online-App-Katalog heruntergeladen und gegen seinen veröffentlichten Fingerabdruck geprüft. Es wird nichts angelegt, bevor Sie den Schemaplan bestätigen."
      },
      "uploaded": {
        "hint": "Aus der manifest.json im hochgeladenen Paket gelesen. Es wird nichts angelegt, bevor Sie den Schemaplan bestätigen.",
        "replace": "Anderes Paket hochladen"
      },
      "check": {
        "title": "Tabellen prüfen",
        "hint": "{app} legt diese in {connection} an. Nichts ändert sich, bevor Sie auf Installieren klicken.",
        "hintUse": "{app} verwendet diese in {connection} und legt keine neuen an. Nichts ändert sich, bevor Sie auf Installieren klicken.",
        "hintSome": "{app} legt einige davon in {connection} an und verwendet die anderen. Nichts ändert sich, bevor Sie auf Installieren klicken.",
        "summaryNew": "{count} neu",
        "summaryEarlier": "{count} aus Ihrer früheren Installation",
        "summaryShared": "{count} mit einer anderen App geteilt",
        "summaryTaken": "{count, plural, one {# Name vergeben} other {# Namen vergeben}}",
        "altPrefixInUse": "Geprüft mit dem Präfix {prefix}.",
        "usualPrefix": "Das übliche Präfix verwenden",
        "badgeNew": "Neu",
        "badgeEarlier": "Ihre aus einer früheren Installation",
        "badgeShared": "Geteilt mit {app}",
        "badgeTaken": "Name vergeben",
        "columns": "{count, plural, one {# Spalte} other {# Spalten}}",
        "keep": "Verwenden und die Daten behalten",
        "sharedNote": "{app} nutzt diese Tabelle ebenfalls. Beide Apps lesen und schreiben weiterhin dieselben Zeilen.",
        "earlierNote": "Adminium hat diese Tabelle bei einer früheren Installation von {app} angelegt.",
        "createPreview": "Vorschau des Anlegens",
        "addsColumns": "{count, plural, one {Fügt # Spalte hinzu:} other {Fügt # Spalten hinzu:}}",
        "widens": "Macht {column} breiter, von {from} auf {to}.",
        "setIdentity": "{column} nummeriert neue Zeilen selbst.",
        "enumValues": "{column} akzeptiert zusätzlich {values}.",
        "addUnique": "{column} darf denselben Wert nicht mehr zweimal enthalten.",
        "addUniqueWith": "{column} darf pro {with} denselben Wert nicht mehr zweimal enthalten.",
        "addLink": "{column} wird mit {to} verknüpft: Es darf nur auf eine vorhandene Zeile verweisen.",
        "noLoss": "Keine Spalte wird entfernt und keine Daten gehen verloren.",
        "reuseNote": "Die App liest und schreibt die vorhandenen Zeilen.",
        "renameTitle": "Die vorhandene Tabelle umbenennen, um Platz zu machen",
        "renameNote": "Für die App wird eine neue {table} angelegt.",
        "renameField": "Neuer Name für die vorhandene Tabelle",
        "renameFieldNote": "Adminium repariert seine eigenen Seiten und Regeln, die auf den alten Namen verwiesen.",
        "prefixTitle": "Ein anderes Präfix für diese App verwenden",
        "prefixNote": "Gilt für alle Tabellen der App auf einmal.",
        "prefixField": "Präfix",
        "prefixFieldNote": "{count, plural, one {Die Tabelle wird erneut geprüft.} other {Alle # Tabellen werden erneut geprüft.}}",
        "takenIntro": "{table} existiert bereits und wurde von Hand angelegt. Wählen Sie, was damit geschehen soll.",
        "takenIntroShort": "Was mit {table} geschehen soll",
        "pickFirst": "Wählen Sie vor der Installation, was mit {table} geschehen soll.",
        "checkFirst": "Prüfen Sie die Tabellen vor der Installation erneut.",
        "nothingYet": "Nichts ändert sich, bevor Sie auf Installieren klicken.",
        "again": "Erneut prüfen",
        "adoptedNote": "Eine frühere Installation von {app} hat diese Tabelle so verwendet, wie sie sie vorfand.",
        "share": {
          "useMenu": "Die Speisekarte von {app} verwenden",
          "useTables": "Die Tabellen von {app} verwenden",
          "useMenuNote": "Beide Apps lesen und schreiben dieselben Gerichte.",
          "useTablesNote": "Beide Apps lesen und schreiben dieselben Zeilen.",
          "addsColumns": "{count, plural, one {Fügt den Tabellen von {app} # Spalte hinzu:} other {Fügt den Tabellen von {app} # Spalten hinzu:}}",
          "nothingChanges": "An dem, was {app} liest, ändert sich nichts.",
          "separateMenu": "Eine eigene Speisekarte führen",
          "separateTables": "Eigene Tabellen führen",
          "separateNote": "{app} legt {count, plural, one {eine eigene Tabelle} other {# eigene Tabellen}} an.",
          "introMenu": "{app} führt hier bereits eine Speisekarte. {self} kann sie verwenden oder eine eigene führen.",
          "introTables": "{app} führt hier bereits diese Tabellen. {self} kann sie verwenden oder eigene führen.",
          "labelMenu": "Welche Speisekarte {app} verwendet",
          "labelTables": "Welche Tabellen {app} verwendet",
          "recommended": "Empfohlen"
        },
        "summaryUsed": "{count, plural, one {# so verwendet, wie sie ist} other {# so verwendet, wie sie sind}}",
        "badgeUsed": "Wie sie ist verwendet"
      },
      "running": {
        "title": "{app} wird installiert",
        "hint": "Schreibt in {connection}.",
        "tables": "Tabellen",
        "pages": "Seiten"
      },
      "stopped": {
        "failed": "fehlgeschlagen",
        "notStarted": "nicht gestartet",
        "atTables": "Das Anlegen der Tabellen ist fehlgeschlagen, daher lief danach nichts mehr.",
        "atIntrospect": "Die Tabellen wurden angelegt. Das erneute Einlesen ist fehlgeschlagen, daher lief danach nichts mehr.",
        "atPages": "Die Tabellen wurden angelegt. Das Anlegen der Seiten ist fehlgeschlagen, daher lief danach nichts mehr.",
        "atFinish": "Die Tabellen und Seiten wurden angelegt. Der Abschluss der Installation ist fehlgeschlagen.",
        "title": "Die Installation wurde mittendrin angehalten",
        "created": "{count} angelegt",
        "made": "angelegt",
        "said": "Was die Datenbank meldete",
        "saidAbout": "Was die Datenbank zu {table} meldete",
        "resume": "Nichts wurde entfernt. Ein erneuter Versuch macht dort weiter, wo es angehalten hat.",
        "retry": "Erneut versuchen",
        "back": "Zurück zum Schemaplan"
      },
      "madeHere": "Auf dieser Installation erstellt. Sie stammt nicht von adminium.dev, und niemand sonst hat sie geprüft. Installieren Sie sie nur, wenn Sie ihrer Herkunft vertrauen.",
      "quick": {
        "title": "{app} installieren",
        "into": "Sie wird in deine Datenbank „{database}“ installiert. Es wird nichts hinzugefügt, bevor du Installieren drückst.",
        "manyDatabases": "Dieser Server hat mehr als eine Datenbank, und die App kommt in eine davon. Weitere Optionen öffnet die Schritte, in denen du wählst.",
        "noDatabase": "Dieser Server hat noch keine Datenbank verbunden. Weitere Optionen öffnet die Schritte, in denen eine gewählt wird.",
        "reading": "Es wird gelesen, was sie hinzufügen würde…",
        "more": "Weitere Optionen",
        "tables": "{count, plural, one {Sie fügt # neue Tabelle zu {database} hinzu. Anzeigen} other {Sie fügt # neue Tabellen zu {database} hinzu. Anzeigen}}",
        "getting": "{addOn} wird geholt, das {app} braucht…",
        "brings": "Installieren lädt zuerst {addOn}, das {app} braucht, von adminium.dev herunter.",
        "readFirst": "{addOn} ist jetzt auf diesem Server. Lies oben, was es hinzufügt, und drücke dann Installieren."
      },
      "privacyGrants": {
        "title": "Eine Rolle kann Personen löschen",
        "body": "{roles} kann auf der Datenschutzseite alles finden, herunterladen und löschen, was dieser Server über eine Person speichert."
      },
      "footerStepVersion": "Schritt {n} von {total} · {app} {version}",
      "refundGrants": {
        "title": "Wer Online-Zahlungen erstatten darf",
        "body": "Diese Rollen dürfen Geld zurückgeben, das Kunden online für Datensätze dieser App bezahlt haben. Entfernen Sie den Haken bei einer Rolle, die das nicht darf."
      }
    },
    "installed": {
      "title": "Installierte Apps",
      "install": "App installieren",
      "emptyTitle": "Noch keine Apps installiert",
      "emptyBody": "Laden Sie ein gebautes Oberflächenpaket hoch, um eine zu installieren. Hier installierte Apps werden sofort ausgeliefert — ohne Neustart, anders als bei einem Verzeichnis.",
      "emptyHere": "Auf den Datenbanken dieses Arbeitsbereichs ist keine App installiert",
      "uninstall": "Deinstallieren",
      "stagedTitle": "Hochgeladen, aber nicht installiert",
      "stagedHint": "Verwerfen Sie, wogegen Sie sich entschieden haben, oder laden Sie denselben Schlüssel erneut hoch, um ihn zu ersetzen.",
      "discard": "Verwerfen",
      "installedAt": "installiert {when}",
      "updatesAvailable": "{count, plural, one {# Update verfügbar} other {# Updates verfügbar}}",
      "updateTo": "Update auf v{version}",
      "needsNewer": "v{version} benötigt Adminium {minimum} oder neuer",
      "cannotUpdate": "v{version} kann diese Version nicht direkt aktualisieren. Deinstallieren Sie sie zuerst und installieren Sie dann v{version}.",
      "missing": "Fehlt",
      "missingBody": "Ihre Dateien liegen nicht auf diesem Server, daher wird sie nicht ausgeliefert. Installieren Sie dieselbe Version erneut oder deinstallieren Sie sie.",
      "update": "Aktualisieren",
      "discardFailed": "Der Upload wurde nicht verworfen",
      "renamed": "Tabellen in {prefix}… umbenannt",
      "oldNames": "Diese Installation verwendet die alten Tabellennamen.",
      "oldNamesWhy": "Sie wurden vor den Präfixen angelegt.",
      "renameTo": "In {prefix}… umbenennen",
      "madeHere": "Auf dieser Installation erstellt",
      "fromFolder": "Aus dem Ordner {folder}",
      "folderGone": "Ordner fehlt",
      "folderGoneBody": "apps/{key}/ ist nicht mehr in diesem Projekt. Die App bleibt mit ihren Tabellen und Seiten installiert, bis Sie sie deinstallieren.",
      "notApplied": "Nicht angewendet",
      "notAppliedBody": "Die letzte Änderung in apps/{key}/ wurde nicht angewendet, und die App läuft wie zuvor. {message}",
      "removalsTitle": "apps/{key}/ deklariert diese nicht mehr, und sie enthalten Daten. Es wurde nichts entfernt.",
      "removalTable": "Die Tabelle {table} mit {rows, plural, one {# Zeile} other {# Zeilen}}",
      "removalColumn": "Die Spalte {column}: {rows, plural, one {# Zeile enthält} other {# Zeilen enthalten}} einen Wert",
      "removalNarrow": "{column} fasst weniger als zuvor: {rows, plural, one {# Zeile passt} other {# Zeilen passen}} nicht und bleiben unverändert",
      "removalKeep": "Daten behalten",
      "removalRemove": "Entfernen",
      "removalConfirm": "Ja, samt ihren Daten entfernen",
      "removalCancel": "Abbrechen"
    },
    "instances": {
      "add": "Instanz hinzufügen",
      "appLabel": "App",
      "body": "Dieselbe App über mehrere Datenbanken bereitstellen. Jede Instanz ist unter /apps/<app>/<segment>/<side>/ erreichbar und liest nur die Verbindung, die Sie ihr geben.",
      "empty": "Keine weiteren Instanzen.",
      "failed": "Instanzen wurden nicht gespeichert",
      "readsLabel": "Liest",
      "remove": "Entfernen",
      "save": "Instanzen speichern",
      "slugLabel": "URL-Segment",
      "title": "Instanzen"
    },
    "job": {
      "refreshTitle": "Online-App-Katalog wird geprüft",
      "downloadTitle": "{app} wird heruntergeladen",
      "body": "Wird geladen und geprüft. Installiert oder geändert wird erst auf Ihr Wort.",
      "failed": "Der Vorgang wurde nicht abgeschlossen. Es wurde nichts installiert oder geändert."
    },
    "names": {
      "label": "Name für {app}",
      "save": "Namen speichern",
      "subtitle": "Wie jede App heißt — in ihren eigenen Ansichten und in der Seitenleiste dieses Dashboards. Leer lassen, um den Namen zu verwenden, mit dem die App gebaut wurde.",
      "title": "App-Namen"
    },
    "subtitle": "Die App-Oberflächen, die diese Instanz ausliefert — wo jede erscheint und welche Domains auf sie zeigen.",
    "surfaces": {
      "boundKey": "Liefert Schlüssel",
      "connectionLabel": "Liest",
      "connectionUnset": "Was gerade bedient",
      "customer": "Kunden",
      "mintLink": "Unter „Öffentliche API“ erstellen",
      "noKey": "Kein Schlüssel gebunden — diese Oberfläche kann keine Daten lesen, bis einer für sie erstellt wird.",
      "noNav": "Interne Platzierung nicht verfügbar — bauen Sie diese Oberfläche mit dem aktuellen Toolkit neu, damit sie surface.json ausgibt.",
      "placementExternal": "Extern (nur eigene URL)",
      "placementInternal": "In der Seitenleiste (eingebettet)",
      "placementLabel": "Platzierung",
      "staff": "Mitarbeiter",
      "subtitle": "Eine Mitarbeiter-Oberfläche kann sich in die Seitenleiste dieses Dashboards einfügen oder für sich stehen; eine Kunden-Oberfläche ist öffentlich und liest über ihren gebundenen Schlüssel.",
      "title": "Oberflächen"
    },
    "title": "Gehostete Apps",
    "update": {
      "title": "{app} auf v{version} aktualisieren",
      "subtitle": "Diese Version braucht Tabellen, die die installierte nicht hatte.",
      "body": "Sie werden in der Datenbank angelegt, die diese App bereits nutzt. Bereits vorhandene Tabellen werden nicht verändert.",
      "cancel": "Abbrechen",
      "confirm": "Aktualisieren",
      "close": "Schließen",
      "done": "{app} auf v{version} aktualisiert",
      "missingColumns": "Es fehlen: {tables}.",
      "accessSubtitle": "Prüfen Sie, was diese Version den Kunden der App erlaubt.",
      "checkSubtitle": "Prüfen Sie die Tabellen, die diese Version verwendet.",
      "pickFirst": "Wählen Sie vor dem Update, was mit {table} geschehen soll.",
      "checkFirst": "Prüfen Sie die Tabellen vor dem Update erneut.",
      "nothingYet": "Nichts ändert sich, bevor Sie auf Aktualisieren klicken.",
      "rolesSubtitle": "Prüfen Sie, was die Rollen dieser Version mit Add-on-Tabellen tun dürfen.",
      "grantsSubtitle": "Prüfen Sie, was die Rollen dieser Version neu erhalten.",
      "grantsAdded": {
        "title": "Diese Version gibt ihren Rollen mehr",
        "addOnSettings": "{roles} kann die Einstellungen von {addOn} ändern, die alle Apps teilen, für die es arbeitet.",
        "refund": "{roles} dürfen Geld zurückgeben, das Kunden online für Datensätze dieser App bezahlt haben."
      },
      "stopped": {
        "pages": "Die Aktualisierung auf {to} wurde beim Schreiben der Seiten unterbrochen. Nichts ging verloren; die Seiten von {from} sind noch da.",
        "other": "Die Aktualisierung auf {to} wurde unterwegs unterbrochen. Nichts ging verloren, und das Abschließen macht dort weiter, wo sie stoppte.",
        "seeds": "Die Aktualisierung auf {to} wurde beim Hinzufügen der Startzeilen unterbrochen. Nichts ging verloren, und das Abschließen fügt den Rest hinzu.",
        "instance": "Die Aktualisierung auf {to} wurde beim Übernehmen von Aussehen und Sprachen unterbrochen. Nichts ging verloren, und das Abschließen übernimmt sie."
      },
      "titleOn": "{app} auf {database} auf v{version} aktualisieren",
      "copyOf": "Kopie {n} von {total} · {from} → {to}",
      "reviewSubtitle": "Prüfen Sie, was diese Version mitbringt.",
      "onlyThis": "In diesem Dialog ändert sich nur {app} auf {database}. Ihre Einstellungen, Rollen und Mailvorlagen dort bleiben erhalten.",
      "finish": "Aktualisierung abschließen",
      "instanceRestore": {
        "title": "Das Aussehen des Servers wird zurückgesetzt",
        "body": "{count, plural, one {Diese Version bringt das Aussehen und die Sprachen des Servers nicht mehr mit. # Wert, den sie gesetzt hat, wird auf den vorherigen Stand zurückgesetzt: das Aussehen, die Texte und die System-E-Mails.} other {Diese Version bringt das Aussehen und die Sprachen des Servers nicht mehr mit. # Werte, die sie gesetzt hat, werden auf den vorherigen Stand zurückgesetzt: das Aussehen, die Texte und die System-E-Mails.}}",
        "manager": "Nur wer die Einstellungen des Servers ändern darf, kann diese Aktualisierung ausführen.",
        "locked": "Nur wer die Einstellungen des Servers ändern darf, kann diese Aktualisierung ausführen: Bitten Sie jemanden mit dieser Berechtigung."
      },
      "everyCopy": {
        "title": "Zuerst das Add-on auf jeder Datenbank aktualisieren",
        "body": "{addOns, plural, one {{names} läuft} other {{names} laufen}} auch auf einer anderen Datenbank, und jede Kopie läuft mit derselben Version. Aktualisieren Sie jede Kopie auf der Seite „Add-ons“ und dann diese App.",
        "link": "Add-ons öffnen"
      },
      "addOnsSubtitle": "Prüfen Sie die Add-ons, die diese Version braucht.",
      "widerSubtitle": "Prüfen Sie, was diese Version Besuchern zeigt."
    },
    "veto": {
      "title": "Diese Installation kann nicht online suchen",
      "body": "Die Einstellung ist gespeichert, aber Netzwerkfunktionen sind für diesen Server aus, und das gilt. Installierte Apps laufen weiter, und Sie können selbst eine hochladen."
    },
    "columns": {
      "title": "{app} auf v{version} aktualisieren",
      "subtitle": "Diese Version braucht Spalten, die Tabellen in Ihrer Datenbank noch nicht haben.",
      "body": "Adminium kann sie für Sie hinzufügen. Sie sehen die genaue Anweisung, bevor etwas ausgeführt wird, nichts wird entfernt, und die App wird erst aktualisiert, wenn die Spalten existieren.",
      "alsoCreates": "Das Update legt außerdem diese Tabellen an:",
      "noDdl": "Adminium kann diese Spalten hier nicht hinzufügen",
      "failed": "Die Spalten konnten nicht hinzugefügt werden",
      "valuesFailed": "Die Spalten wurden hinzugefügt, aber ihre erlaubten Werte konnten nicht gespeichert werden",
      "confirm": "Spalten hinzufügen und aktualisieren"
    },
    "rename": {
      "title": "Tabellen in {prefix}… umbenennen",
      "subtitle": "{count, plural, one {# Tabelle in {connection}} other {# Tabellen in {connection}}}",
      "close": "Schließen",
      "body": "Diese Installation stammt aus der Zeit vor den Präfixen. Das Umbenennen gibt jeder Tabelle das Präfix der App, damit {app} seine eigenen Tabellen erkennt.",
      "planFailed": "Die Umbenennung konnte nicht geplant werden",
      "refused": "Diese Tabellen können hier nicht umbenannt werden",
      "failed": "Die Tabellen wurden nicht umbenannt",
      "repair": "Adminium aktualisiert auch seine eigenen Seiten und Regeln, die auf die alten Namen verweisen.",
      "cancel": "Abbrechen",
      "confirm": "Tabellen umbenennen"
    },
    "review": {
      "source": {
        "title": "Woher sie kommt",
        "badge": "Eigene App",
        "madeOn": "Erstellt am {date} · Adminium {version}",
        "madeAt": "Erstellt auf {label} am {date} · Adminium {version}",
        "publisher": "Veröffentlicht von {publisher}",
        "warning": "Sie wurde auf einem anderen Adminium-Server gespeichert, nicht auf adminium.dev. Installieren Sie sie nur, wenn Sie wissen, wer sie gespeichert hat."
      },
      "fingerprint": {
        "label": "Mit dem Fingerabdruck vergleichen, der beim Speichern angezeigt wurde",
        "labelRelease": "Mit dem Fingerabdruck vergleichen, der mit dem Release veröffentlicht wurde",
        "check": "Prüfen",
        "ok": "Stimmt überein. Das ist die gespeicherte Datei.",
        "okRelease": "Stimmt überein. Das ist die veröffentlichte Datei.",
        "bad": "Stimmt nicht überein. Das ist nicht die gespeicherte Datei.",
        "badRelease": "Stimmt nicht überein. Das ist nicht die veröffentlichte Datei.",
        "none": "Nicht geprüft",
        "hold": "Der Fingerabdruck stimmt nicht überein. Leeren Sie das Feld, oder fügen Sie den ein, der beim Speichern angezeigt wurde."
      },
      "existing": {
        "title": "{count, plural, one {# Tabelle mit diesem Namen gibt es hier schon.} other {# Tabellen mit diesen Namen gibt es hier schon.}}",
        "use": "Vorhandene Tabellen verwenden",
        "useNote": "Verwendet sie so, wie sie sind, mit ihren Zeilen. Benennt sie nie um.",
        "used": "{count, plural, one {# so verwendet, wie sie ist · 0 Änderungen daran} other {# so verwendet, wie sie sind · 0 Änderungen daran}}",
        "cannot": "{table} kann nicht so verwendet werden, wie sie ist.",
        "cannotHelp": "Benennen Sie die Tabelle hier um, oder speichern Sie die App ohne sie erneut.",
        "whyRename": "Beim Verwenden der vorhandenen Tabellen wird nie eine umbenannt, um Platz zu machen.",
        "whyRequired": "Sie verlangt Spalten, die die App nie ausfüllt, daher würde jede Zeile abgelehnt, die die App dort speichert.",
        "whyRequiredColumns": "Sie verlangt {columns}, die die App nie ausfüllt, daher würde jede Zeile abgelehnt, die die App dort speichert.",
        "whyNotOffered": "Sie wird nicht zur Verwendung im jetzigen Zustand angeboten.",
        "whyChanges": "Ihre Verwendung würde diese Spalten ändern: {columns}. Beim Verwenden der vorhandenen Tabellen wird keine davon geändert."
      },
      "change": "Ändern",
      "pages": {
        "title": "{count, plural, one {# Seite hat einen Namen, der hier schon vergeben ist} other {# Seiten haben Namen, die hier schon vergeben sind}}",
        "untouched": "— die Seite hier ist so, wie Adminium sie erstellt hat.",
        "changed": "— hier geändert.",
        "replace": "Ersetzen",
        "rename": "Die Seite hier umbenennen",
        "skip": "Überspringen",
        "replaced": "Durch die Seite der App ersetzt.",
        "skipped": "Übersprungen. Die Seite hier bleibt.",
        "renamed": "Die Seite hier zieht nach {address} um.",
        "renameField": "Neue Adresse für die Seite hier",
        "hold": "Wählen Sie, was mit {pages} geschehen soll."
      },
      "outside": {
        "title": "Diese Regeln würden Daten nach außen senden",
        "bodyUpdate": "Eine neue kommt ausgeschaltet und leer an. Eine, die schon hier ist, behält ihre Adresse.",
        "body": "Sie kommen ausgeschaltet und leer an. Wer Automatisierungen verwaltet, kann sie einschalten.",
        "webhook": "sendet an eine Webadresse · Adresse leer gelassen",
        "address": "mailt an eine feste Adresse · Adresse leer gelassen",
        "outbound": "sendet nach außen durch das, was sie schreibt oder verlinkt · erst prüfen",
        "off": "Aus"
      },
      "instance": {
        "title": "Aussehen und Sprachen",
        "tick": "Auch Aussehen und Sprachen übernehmen",
        "locked": "Bitten Sie jemanden, der Einstellungen verwaltet, diesen Teil zu übernehmen.",
        "what": "Was darin ist",
        "languagesOn": "Eingeschaltete Sprachen: {languages}",
        "languagesOff": "Ausgeschaltete Sprachen: {languages}",
        "wording": "{count, plural, one {# geänderter Text} other {# geänderte Texte}}",
        "emails": "Geänderte Systemmails: {count}",
        "left": "Hier nicht übernommen:",
        "caption": "Passwörter, Schlüssel und Mailserver-Einstellungen sind nie in der Datei. Sie können diesen Teil auf der Seite der App rückgängig machen.",
        "hideChanges": "Änderungen ausblenden",
        "showChanges": "Änderungen zeigen",
        "noLinks": "Sie enthält keine Links und wird mit diesem Teil übernommen.",
        "links": "Links in dieser Mail führen zu:",
        "carries": "Ein Link zu {host} enthält {names}, eingesetzt beim Senden der E-Mail.",
        "subject": "Betreff: {from} → {to}",
        "blocks": "Blöcke: {added} hinzugefügt · {removed} entfernt · {changed} geändert",
        "preheader": "Vorschautext geändert",
        "footer": "Fußzeile geändert"
      },
      "screens": {
        "title": "Bildschirme",
        "lead": "Diese App hat eigene Bildschirme.",
        "body": "Sie laufen mit den Rechten dessen, der sie öffnet. Installieren Sie sie nur, wenn Sie dem vertrauen, der sie gespeichert hat."
      },
      "after": {
        "webhook": "Die Webadresse der Regel {item}",
        "address": "An wen die Regel {item} mailt",
        "document": "Das Dokument, das die Regel {item} erstellt",
        "delivery": "Wohin das Dokument {item} gemailt wird",
        "paymentKey": "Die Schlüssel des Zahlungsdienstes {item}",
        "bankAccount": "Das Bankkonto für {item}",
        "recipients": "{count, plural, one {Wer den geplanten Bericht {item} erhält} other {Wer die # geplanten Berichte erhält}}",
        "sender": "{count, plural, one {Die Absenderadresse der Mail {item}} other {Die Absenderadresse für # Mailvorlagen}}",
        "systemGrant": "Die Konsolenrechte der Rolle {item}",
        "outbound": "Was die Regel {item} nach außen sendet",
        "title": "Nach der Installation",
        "note": "Sie bleiben auf der Seite der App, bis sie erledigt sind.",
        "paymentsSwitch": "Zahlungen: aus. Schalten Sie sie unter Zahlungen ein, wenn Kunden in dieser App bezahlen sollen."
      },
      "title": "Vor dem Installieren prüfen",
      "intro": "{app} kommt in {database}. Nichts ändert sich, bevor Sie auf Installieren klicken.",
      "docsLink": "Was die Prüfung prüft"
    },
    "refusal": {
      "back": "Zurück",
      "older": {
        "copy": "{database} hat schon {version}",
        "title": "Eine ältere Datei",
        "body": "{copies}. Die Datei ist die ältere {version}."
      },
      "lineage": {
        "title": "Eine andere App mit diesem Schlüssel",
        "body": "Dieser Server hat schon eine andere {key}, auf {database}. Speichern Sie diese unter einem anderen Schlüssel."
      },
      "newer": {
        "title": "Braucht ein neueres Adminium",
        "body": "Diese Datei braucht Adminium {needed} oder neuer. Dieser Server läuft mit {running}."
      },
      "savedHere": {
        "title": "Aus dieser Datenbank gespeichert",
        "body": "Diese Datei wurde aus {database} auf diesem Server gespeichert. Sie dort zu installieren, würde jede Automatisierung doppelt laufen lassen. Wählen Sie eine andere Datenbank, oder probieren Sie sie auf einem Testserver aus."
      },
      "everywhere": {
        "title": "In jeder Datenbank installiert",
        "body": "{app} {version} ist schon in jeder Datenbank hier installiert."
      },
      "docsLink": "Warum eine Datei abgelehnt wird"
    },
    "route": {
      "update": {
        "button": "Jede Kopie aktualisieren ({databases})",
        "rest": "Die übrigen aktualisieren ({databases})",
        "also": "Auch in einer anderen Datenbank installieren",
        "title": "{app} auf {version} aktualisieren",
        "body": "Diese Datei ist neuer als jede Kopie auf diesem Server. Jede Kopie läuft mit derselben Version, also wird jede aktualisiert, mit ihrer eigenen Prüfung.",
        "updated": "Aktualisiert",
        "waiting": "Noch nicht aktualisiert",
        "done": "{app} läuft in jeder Datenbank mit {version}."
      },
      "another": {
        "button": "In einer anderen Datenbank installieren",
        "title": "{app} in einer anderen Datenbank installieren",
        "body": "{app} {version} ist auf {databases} installiert. Jede Datenbank kann ihre eigene Kopie haben."
      }
    }
  },
  "hub": {
    "action": {
      "delete": "Löschen",
      "pause": "Pausieren",
      "pausedHint": "Diese Verbindung ist pausiert – setzen Sie sie fort, um die Datenbank zu erreichen.",
      "regional": "Regionale Einstellungen",
      "reintrospect": "Neu introspizieren",
      "reintrospectFile": "Schemadatei-Quellen haben keine Live-Datenbank — laden Sie stattdessen die Datei erneut hoch.",
      "remap": "Schema neu zuordnen",
      "rename": "Umbenennen",
      "resume": "Fortsetzen",
      "test": "Testen",
      "saveAsApp": "Als App speichern",
      "changeOwnDatabase": "In Ihrem Konto ändern"
    },
    "card": {
      "lastIntrospected": "Zuletzt introspiziert",
      "latency": "Latenz",
      "latencyMs": "{latency, number} ms",
      "never": "Nie",
      "pages": "Seiten",
      "paused": "Adminium stellt keine Verbindung zu dieser Datenbank her. Ihre Seiten laden wieder, sobald Sie sie fortsetzen.",
      "pausedSince": "Pausiert {when} – Adminium stellt keine Verbindung zu dieser Datenbank her. Ihre Seiten laden wieder, sobald Sie sie fortsetzen.",
      "readOnly": "Schreibgeschützt",
      "tables": "Tabellen",
      "timezone": "Zeitzone",
      "timezoneGuessed": "von diesem Server",
      "timezoneNone": "nicht gesetzt — Datumsangaben erscheinen in {zone}, der Zeitzone dieses Servers"
    },
    "connectNew": "Neue Verbindung",
    "delete": {
      "body": "Dies löscht „{name}“ und die daraus generierten Seiten. Ihre Datenbank selbst bleibt unangetastet.",
      "cancel": "Abbrechen",
      "close": "Schließen",
      "confirm": "Verbindung löschen",
      "failed": "Die Verbindung konnte nicht gelöscht werden. Versuchen Sie es erneut.",
      "prompt": "Geben Sie {name} zur Bestätigung ein",
      "success": "Verbindung „{name}“ gelöscht",
      "title": "Verbindung löschen",
      "forbidden": "Ihre Rolle umfasst nicht die Verwaltung von Verbindungen, daher wurde diese nicht gelöscht.",
      "liveKeys": {
        "body": "Seiten, die auf diesen Schlüsseln aufbauen, würden nicht mehr funktionieren. Widerrufen Sie sie zuerst auf der Seite „Öffentliche API“ und löschen Sie dann die Verbindung.",
        "title": "Veröffentlichbare Schlüssel nutzen diese Verbindung noch"
      }
    },
    "empty": {
      "body": "Verbinden Sie eine Datenbank — Adminium generiert Ihr Admin-Panel aus deren Schema.",
      "cta": "Datenbank verbinden",
      "title": "Noch keine Datenquellen"
    },
    "hostedApps": "Gehostete Apps",
    "introspect": {
      "failed": "Introspektion fehlgeschlagen. Versuchen Sie es erneut.",
      "masksProposed": "{count, plural, one {# Spalte} other {# Spalten}} zur Maskierung vorgeschlagen — im Remap-Editor prüfen.",
      "noChanges": "Schema unverändert — kein neuer Snapshot.",
      "updated": "Schema neu introspiziert"
    },
    "pause": {
      "body": "Adminium baut keine Verbindung mehr zu „{name}“ auf. {pages, plural, one {# Seite} other {# Seiten}}, geplante Berichte und gehostete Apps laden keine Daten mehr, bis Sie sie fortsetzen.",
      "confirm": "Verbindung pausieren",
      "keeps": "Nichts wird gelöscht – die Verbindung, ihr Schema und {pages, plural, one {ihre # Seite} other {ihre # Seiten}} bleiben erhalten, und ein Klick holt sie zurück.",
      "pauseFailed": "Die Verbindung konnte nicht pausiert werden. Versuchen Sie es erneut.",
      "pausedToast": "Verbindung „{name}“ pausiert",
      "resumeFailed": "Die Verbindung konnte nicht fortgesetzt werden. Versuchen Sie es erneut.",
      "resumedToast": "Verbindung „{name}“ fortgesetzt",
      "title": "Diese Verbindung pausieren?"
    },
    "regional": {
      "currency": "Währung",
      "currencyHelper": "Dient der Formatierung von Beträgen. Optional – ohne Angabe ändert sich nur die Formatierung.",
      "currencyPlaceholder": "ISO-4217-Code",
      "failed": "Regionale Einstellungen konnten nicht gespeichert werden",
      "guessedBody": "Adminium hat sie von der Maschine übernommen, auf der es läuft — niemand hier hat sie gewählt. Zum Bestätigen speichern oder die Zeitzone wählen, in der dieses Unternehmen tatsächlich arbeitet.",
      "guessedTitle": "Diese Zeitzone stammt vom Server",
      "intro": "Sie beschreiben das Unternehmen, zu dem diese Datenbank gehört, nicht die lesende Person. Von Adminium ausgelieferte Apps lesen sie hier.",
      "noMatch": "Keine passende Zone",
      "noMatchCurrency": "Keine passende Währung",
      "notSet": "Nicht gesetzt",
      "save": "Speichern",
      "saved": "Regionale Einstellungen aktualisiert",
      "timezone": "Zeitzone",
      "timezoneHelper": "Datum und Uhrzeit werden in dieser Zeitzone dargestellt. Von Adminium gehostete Apps weichen ohne Angabe auf UTC aus und weisen im Bildschirm darauf hin.",
      "timezonePlaceholder": "Region/Stadt",
      "title": "Regionale Einstellungen"
    },
    "rename": {
      "failed": "Die Verbindung konnte nicht umbenannt werden",
      "helper": "Wie diese Datenbank in Adminium überall heißt — die Karte, die Seitenleisten-Gruppe über ihren Seiten und jede Auswahl, die sie anbietet. Die Datenbank selbst wird nicht umbenannt.",
      "label": "Name",
      "save": "Umbenennen",
      "saved": "Verbindung umbenannt",
      "title": "Verbindung umbenennen"
    },
    "stats": {
      "connections": "Verbindungen",
      "healthy": "Fehlerfrei",
      "pages": "Generierte Seiten",
      "tables": "Einbezogene Tabellen"
    },
    "status": {
      "connected": "Verbunden",
      "error": "Fehler",
      "paused": "Pausiert",
      "testing": "Wird getestet…",
      "unconfigured": "Entwurf"
    },
    "subtitle": "{healthy, number} von {total, plural, one {# Verbindung} other {# Verbindungen}} fehlerfrei",
    "subtitlePaused": "{healthy, number} von {total, plural, one {# Verbindung} other {# Verbindungen}} fehlerfrei · {paused, number} pausiert",
    "test": {
      "failed": "Verbindungstest fehlgeschlagen",
      "ok": "Verbindung fehlerfrei · {latency, number} ms"
    },
    "title": "Datenverbindungen",
    "workspaces": {
      "title": "Arbeitsbereiche",
      "subtitle": "Datenbanken eines Unternehmens teilen sich ein Menü. Eine Datenbank kann in mehreren sein.",
      "new": {
        "title": "Neuer Arbeitsbereich",
        "name": "Name",
        "nameHint": "Seine Kachel zeigt die Anfangsbuchstaben des Namens.",
        "databases": "Datenbanken darin",
        "tables": "{engine} · {count, plural, one {# Tabelle} other {# Tabellen}}",
        "first": "Ab jetzt ist das Menü aller nach Arbeitsbereichen gegliedert. Datenbanken ohne Bereich stehen unter Weitere Datenbanken.",
        "create": "Arbeitsbereich anlegen"
      },
      "error": {
        "nameRequired": "Gib dem Arbeitsbereich einen Namen.",
        "nameLong": "Der Name darf höchstens 80 Zeichen haben.",
        "nameTaken": "Ein Arbeitsbereich hat diesen Namen schon.",
        "noDatabase": "Wähle mindestens eine Datenbank.",
        "saveFailed": "Der Arbeitsbereich konnte nicht gespeichert werden. Versuche es noch einmal.",
        "deleteFailed": "Der Arbeitsbereich konnte nicht gelöscht werden. Versuche es noch einmal."
      },
      "created": "Arbeitsbereich „{name}“ angelegt",
      "deleted": "Arbeitsbereich „{name}“ gelöscht",
      "rename": {
        "title": "Arbeitsbereich umbenennen",
        "save": "Umbenennen"
      },
      "delete": {
        "title": "{name} löschen?",
        "body": "Seine Datenbanken bleiben. Sie verlassen nur diesen Arbeitsbereich.",
        "last": "Es ist der letzte Arbeitsbereich: Das Menü aller wird wieder eine Liste.",
        "confirm": "Löschen"
      },
      "connection": {
        "title": "Arbeitsbereiche für {name}",
        "newInline": "Neuer Arbeitsbereich…",
        "note": "Seine Seiten und Apps erscheinen in jedem angehakten Arbeitsbereich. An den Zugriffsrechten ändert sich nichts.",
        "saved": "Arbeitsbereiche gespeichert",
        "action": "Arbeitsbereiche…"
      },
      "reorderFailed": "Die Reihenfolge konnte nicht gespeichert werden. Versuche es noch einmal.",
      "moved": "{name} an Position {position} von {total} verschoben.",
      "move": "{name} verschieben. Ziehen oder Pfeiltasten nutzen.",
      "otherLock": "Immer zuletzt. Lässt sich weder umbenennen noch löschen.",
      "sender": "Absender",
      "empty": {
        "title": "Noch keine Arbeitsbereiche",
        "body": "Bis es einen gibt, zeigt das Menü aller die Seiten aller Datenbanken zusammen."
      },
      "youAreIn": "Der Arbeitsbereich, in dem du bist",
      "tickNone": "Hake keinen an, um sie unter Weitere Datenbanken zu führen.",
      "docsLink": "So funktionieren Arbeitsbereiche"
    }
  },
  "intent": {
    "analytics": {
      "description": "Dashboards, Diagramme und schreibgeschützte Tabellen. Keine Formulare, keine Schreibvorgänge — jede Rolle auf Betrachter begrenzt.",
      "title": "Schreibgeschützte Analysen"
    },
    "crud": {
      "description": "Eine Bearbeitungsseite pro Tabelle plus Suche und Import/Export — ein minimales Zuhause, keine Dashboards.",
      "title": "CRUD-Tabellen"
    },
    "fullAdmin": {
      "description": "Dashboards, CRUD-Seiten, Suche, Importe und Exporte — alles, was Ihr Schema unterstützt.",
      "title": "Vollständiges Admin-Panel"
    },
    "subtitle": "Der Zweck bestimmt, welche Seiten generiert werden. Sie können ihn später ändern — eine Änderung schlägt eine Neugenerierung vor, nie ein stilles Überschreiben.",
    "support": {
      "description": "Zuerst Warteschlangen, Ticket- und Kundendetailseiten. Löschen standardmäßig aus. (Queue-Vorlagen kommen mit M7 — der v1-Seitensatz entspricht dem vollständigen Admin.)",
      "title": "Support-Konsole"
    },
    "title": "Was brauchen Sie?",
    "trust": "Wir lesen nur Ihr Schema — während der Einrichtung nie Ihre Zeilendaten.",
    "blank": {
      "description": "Nichts generieren. Verbinden Sie eine Datenbank und bauen Sie die Seiten, die Sie wollen, eine nach der anderen.",
      "title": "Leere Arbeitsfläche"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "Die übernommenen Vorschläge unten sind schreibgeschützt.",
        "title": "Dieser Lauf wurde angewendet"
      },
      "apply": {
        "confirm": "Änderungen übernehmen",
        "empty": "Nichts zum Übernehmen ausgewählt.",
        "subtitle": "Diese Änderungen werden in einer Transaktion geschrieben und können rückgängig gemacht werden.",
        "title": "{n} Vorschläge übernehmen"
      },
      "applyFailed": "Es wurde nichts übernommen",
      "applyUnknown": "Der Server hat nicht gesagt, warum.",
      "bulk": {
        "acceptAll": "Alle ≥ {pct}% übernehmen",
        "clear": "Auswahl aufheben",
        "thresholdAria": "Konfidenzschwelle für „Alle übernehmen“",
        "thresholdLabel": "Konfidenzschwelle"
      },
      "cat": {
        "copy": "Mikrotext",
        "dashboard": "Dashboard",
        "enum": "Enum",
        "group": "Navigationsgruppe",
        "key": "Schlüsselspalten",
        "label": "Bezeichnung",
        "pii": "PII",
        "relation": "Beziehung",
        "template": "Seitenvorlage",
        "widget": "Widget"
      },
      "empty": {
        "body": "Dieser Lauf hat keine Vorschläge zur Prüfung erzeugt.",
        "title": "Keine Vorschläge"
      },
      "error": {
        "title": "Dieser Lauf konnte nicht geladen werden"
      },
      "footer": {
        "apply": "{n} übernommene Vorschläge anwenden",
        "count": "{n} Vorschläge ausgewählt",
        "failed": "Anwenden fehlgeschlagen"
      },
      "group": {
        "dashboards": "Dashboards & Widgets",
        "enums": "Enum-Semantik",
        "icons": "Symbole",
        "keys": "Schlüsselspalten",
        "labels": "Bezeichnungen & Übersetzungen",
        "microcopy": "Mikrotexte",
        "navigation": "Navigation & Domänen",
        "pii": "PII & Maskierung",
        "relations": "Beziehungen",
        "templates": "Seitenvorlagen"
      },
      "header": {
        "agree": "{n} übereinstimmend",
        "byo": "BYO",
        "conflict": "{n} Konflikt",
        "countsAria": "Anzahl der Vorschläge",
        "model": "Modell",
        "new": "{n} neu",
        "pathByo": "Kopieren & Einfügen",
        "pathDirect": "Direkte API",
        "rejects": "{n} Ablehnungen",
        "snapshot": "Schnappschuss",
        "title": "KI-Vorschläge prüfen"
      },
      "notReady": {
        "body": "Ein Lauf muss validiert sein, bevor seine Vorschläge geprüft werden können. Erzeugen oder fügen Sie zuerst eine Antwort ein.",
        "title": "Dieser Lauf hat noch keine Vorschläge zur Prüfung"
      },
      "row": {
        "acceptAria": "{noun}-Vorschlag für {target} übernehmen",
        "confidenceAria": "Konfidenz {pct}%",
        "hideTranslations": "Übersetzungen ausblenden",
        "keptEdited": "beibehalten – von Ihnen bearbeitet",
        "noAi": "Kein KI-Vorschlag",
        "rejectsCallout": "Die KI lehnt eine heuristische Entscheidung ab – vor dem Übernehmen bestätigen.",
        "showTranslations": "Übersetzungen anzeigen"
      },
      "section": {
        "acceptedCount": "{n} übernommen",
        "selectAllAria": "Alle in {group} auswählen"
      },
      "status": {
        "agree": "Stimmt überein",
        "conflict": "Konflikt",
        "heuristicOnly": "Nur Heuristik",
        "locked": "Gesperrt",
        "new": "Neu",
        "rejects": "Lehnt Heuristik ab"
      },
      "toast": {
        "applied": "{n} Vorschläge übernommen",
        "appliedPartial": "{n} Vorschläge übernommen (einige übersprungen)",
        "applyFailed": "Vorschläge konnten nicht übernommen werden",
        "undoFailed": "Diese Änderung konnte nicht rückgängig gemacht werden"
      },
      "value": {
        "absent": "Keiner",
        "dash": "—",
        "description": "Beschreibung",
        "display": "Anzeige",
        "enumCategory": "Kategorie",
        "enumWorkflow": "Workflow",
        "guidance": "Hinweis für leeren Zustand",
        "headline": "Überschrift für leeren Zustand",
        "key": "Schlüssel",
        "label": "Bezeichnung",
        "none": "Kein Wert",
        "notPii": "Keine PII",
        "rank": "Rang {n}",
        "span": "Breite {n}",
        "subtitle": "Seitenuntertitel",
        "tableCount": "{n} Tabellen",
        "widgetCount": "{n} Widgets"
      }
    }
  },
  "meta": {
    "checking": "Es wird geprüft, wo Adminium seine eigenen Tabellen hält…",
    "keep": {
      "description": "Dort, wo Adminium seine eigenen Tabellen jetzt hält. Nichts wird verschoben, und in Ihre Datenbank wird nicht geschrieben.",
      "title": "In der Datei auf diesem Rechner belassen"
    },
    "move": {
      "copying": "Adminiums Tabellen werden verschoben …",
      "copyingBody": "Jede adminium_-Tabelle wird in die neue Datenbank kopiert. Ihre Quelldaten bleiben unberührt, und es wird erst umgeschaltet, wenn die Kopie geprüft ist.",
      "failed": "Adminiums Tabellen konnten nicht verschoben werden — erneut versuchen.",
      "restarting": "Neustart …",
      "restartingBody": "Die Kopie ist fertig. Adminium startet auf der neuen Datenbank neu — diese Seite fährt in wenigen Sekunden von selbst fort.",
      "timeout": "Adminium hat seine Tabellen verschoben, ist aber noch nicht zurück. Ihre Daten liegen sicher in der neuen Datenbank — laden Sie diese Seite gleich neu.",
      "title": "Adminiums Tabellen werden verschoben"
    },
    "sameDb": {
      "description": "adminium_*-Tabellen werden neben Ihren Quelltabellen angelegt. Einfachste Einrichtung — benötigt eine Rolle mit Schreib- und CREATE-TABLE-Rechten.",
      "disabledFile": "Eine Schemadatei hat keine Live-Datenbank — wählen Sie für Adminiums eigene Tabellen eine separate Datenbank.",
      "disabledNoDdl": "Diese Rolle darf kein DDL ausführen — Adminium-Migrationen benötigen CREATE TABLE. Wählen Sie für Adminiums eigene Tabellen eine separate Datenbank.",
      "disabledReadOnly": "Ihre Rolle ist schreibgeschützt — Adminium schreibt nie in diese Datenbank. Wählen Sie für Adminiums eigene Tabellen eine separate Datenbank.",
      "title": "Gleiche Datenbank"
    },
    "separate": {
      "description": "Adminium hält seine Tabellen in einer anderen Datenbank. Ihre Quelle bleibt unangetastet — erforderlich für schreibgeschützte Quellen.",
      "dsn": "Verbindungszeichenfolge der Meta-Datenbank",
      "errorTitle": "Meta-Store nicht kompatibel",
      "helper": "Benötigt Schreib- und DDL-Rechte — Adminium führt dort seine eigenen Migrationen aus.",
      "insufficient": "Diese Rolle kann den Meta-Store nicht aufnehmen — Adminium benötigt dort Schreib- und CREATE-TABLE-Rechte.",
      "ok": "Kompatibel — Schreiben ✓ · DDL ✓",
      "test": "Verbindung testen",
      "title": "Separate Datenbank"
    },
    "settled": {
      "body": "Adminium hält seine eigenen Tabellen dort, wo sie jetzt sind, und dieser Schritt verschiebt sie nicht. Hier gibt es nichts zu wählen."
    },
    "subtitle": "Seiten, Rollen, Audit-Log und Einstellungen liegen in Tabellen mit adminium_-Präfix — nie mit Ihren Daten vermischt.",
    "testFailed": "Verbindung fehlgeschlagen.",
    "title": "Wo soll Adminium seine eigenen Tabellen ablegen?",
    "v1Note": {
      "body": "Dieser Server hält seine eigenen Tabellen bereits in einer konfigurierten Datenbank, und dieser Schritt verschiebt sie nicht. Er prüft, ob Ihre Wahl mit dieser Verbindung kompatibel ist — der Server erzwingt dieselbe Regel unabhängig (409 META_PLACEMENT_INVALID).",
      "title": "Über diese Installation"
    },
    "willMove": {
      "body": "Adminium nutzt derzeit seinen integrierten SQLite-Speicher. „Weiter“ kopiert diesen Speicher in die gewählte Datenbank und startet darauf neu — Konten, Seiten und Einstellungen kommen mit, Sie bleiben angemeldet.",
      "title": "Dies verschiebt Adminiums Tabellen"
    }
  },
  "pages": {
    "action": {
      "delete": "Seite löschen",
      "duplicate": "Duplizieren",
      "edit": "Seite bearbeiten",
      "hide": "In der Seitenleiste ausblenden",
      "show": "In der Seitenleiste anzeigen"
    },
    "attachments": {
      "accept": "Zulässige Dateitypen",
      "acceptHint": "Keine Auswahl akzeptiert alles, was dieser Server erlaubt. Eine Auswahl hier kann diese Liste nur einschränken, nie erweitern.",
      "column": {
        "adoptHint": "Diese Tabelle hat die Spalte bereits, es wird also nichts angelegt — sie wird so verwendet, wie sie ist.",
        "bound": "Dateien liegen in der Spalte {column} dieser Tabelle.",
        "boundHint": "Wenn Sie dies später ausschalten, wird die Seite gelöst. Die Spalte und die Dateien darin bleiben unverändert.",
        "confirm": "Ausführen",
        "create": "Spalte anlegen",
        "createHint": "Adminium fügt dieser Tabelle eine Textspalte hinzu. Sie sehen die genaue Anweisung, bevor etwas läuft.",
        "createdHint": "Die Spalte existiert jetzt. Speichern Sie diese Seite, um die Verknüpfung abzuschließen.",
        "failed": "Das hat nicht funktioniert",
        "invalid": "Ein Spaltenname muss mit einem Buchstaben beginnen und darf nur Kleinbuchstaben, Ziffern und Unterstriche enthalten.",
        "label": "Spalte, die die Dateien enthält",
        "required": "Geben Sie der Spalte einen Namen.",
        "tooLong": "Dieser Name ist zu lang für eine Spalte.",
        "use": "Diese Spalte verwenden",
        "wrongType": "Diese Tabelle hat bereits eine Spalte mit diesem Namen, und sie kann keine Dateireferenz aufnehmen. Wählen Sie einen anderen Namen."
      },
      "destination": "Wohin die Dateien gehen",
      "destinationDefault": "Das Standard-Speicherziel",
      "destinationHint": "Belassen Sie dies beim Standard, es sei denn, die Dateien dieser Tabelle gehören woandershin.",
      "destinationIsDefault": "{name} (Standard)",
      "destinationLocal": "Die Festplatte dieses Servers",
      "enable": "Jeder Datensatz kann eine Liste von Dateien behalten",
      "enableHint": "Dateien werden auf Adminiums Seite verknüpft, diese Tabelle braucht also keine neue Spalte — es funktioniert auf einer schreibgeschützten Verbindung und auf einer Tabelle, die Sie lieber nicht ändern möchten.",
      "enableHintColumn": "Dateien liegen in einer Spalte dieser Tabelle und erscheinen deshalb sowohl in den Dialogen „Neu“ und „Bearbeiten“ als auch bei jedem Datensatz.",
      "enableHintSidecar": "Dateien werden stattdessen auf Adminium-Seite verknüpft. Sie erscheinen auf der Seite jedes Datensatzes, nicht im Dialog „Neu“.",
      "maxBytes": "Größte Datei (MB)",
      "maxBytesHint": "Leer lassen, um dem Limit des Servers zu folgen. Eine Zahl hier kann es nur senken.",
      "maxCount": "Höchstzahl an Dateien pro Datensatz",
      "maxCountHint": "Leer lassen, um so viele zu akzeptieren, wie ein Datensatz braucht.",
      "sidecar": {
        "noPrivilege": "Die Rolle dieser Verbindung kann keine Tabellen ändern, deshalb kann Adminium ihr keine Spalte hinzufügen.",
        "readOnlyIntent": "Diese Verbindung ist für reine Auswertung eingerichtet, deshalb kann Adminium ihr keine Spalte hinzufügen.",
        "readOnlyRole": "Diese Verbindung meldet sich mit einer schreibgeschützten Rolle an, deshalb kann Adminium ihr keine Spalte hinzufügen.",
        "schemaFile": "Diese Verbindung wurde aus einer Schemadatei erstellt, deshalb kann Adminium ihr keine Spalte hinzufügen."
      },
      "type": {
        "office": "Office-Dokumente",
        "text": "Reiner Text"
      },
      "pictureHint": "Für das eigene Bild des Eintrags stellen Sie unter Spalten eine Spalte auf Bild."
    },
    "columns": {
      "addFromLinked": "Aus verknüpften Tabellen",
      "addFromTable": "Aus {table}",
      "addLinkedFrom": "Tabellen, die hierher verweisen",
      "addLinkedFromHelp": "Zählen Sie die Zeilen, die auf jeden Datensatz verweisen, oder addieren Sie eine ihrer Zahlen.",
      "addLinkedHelp": "Zeigt einen Wert aus der Tabelle, auf die eine Verknüpfungsspalte verweist.",
      "addNoMatches": "Keine Spalten passen zu „{query}“.",
      "addOpen": "Spalte hinzufügen",
      "addSearch": "Spalten durchsuchen…",
      "addTitle": "Spalte hinzufügen",
      "addVia": "über {column}",
      "avatar": "Initialen",
      "avatarToggle": "Initialen neben {name} anzeigen",
      "countBadge": "Anzahl",
      "dragHandle": "{name} verschieben",
      "empty": "Noch keine Spalten — fügen Sie unten welche hinzu.",
      "file": {
        "acceptHelp": "Lassen Sie alle Typen aus, um alles zu akzeptieren, was dieser Server akzeptiert. Eine Auswahl kann diese Liste nur einschränken — eine Spalte akzeptiert nie einen Typ, den der Server ablehnt.",
        "acceptLabel": "Zulässige Typen",
        "badge": "Datei",
        "destinationDefault": "Das Standard-Speicherziel",
        "destinationHelp": "Wo die über diese Spalte hochgeladenen Bytes abgelegt werden.",
        "destinationLabel": "Speicherziel",
        "inlineHelp": "Nur Bilder werden in der Zelle dargestellt. Alles andere bleibt ein Chip mit Name und Größe, ganz gleich, wie dies eingestellt ist.",
        "inlineLabel": "In der Tabelle anzeigen",
        "maxCountHelp": "Leer lassen, um so viele zu akzeptieren, wie ein Datensatz braucht.",
        "maxCountLabel": "Höchstzahl Dateien pro Datensatz",
        "maxCountToggle": "Höchstzahl Dateien für {name}",
        "maxHelp": "Leer lassen, um das Limit des Servers zu verwenden. Eine Spalte kann nur weniger verlangen.",
        "maxLabel": "Größte Datei (MB)",
        "maxToggle": "Größte von {name} akzeptierte Datei, in MB",
        "multipleHelp": "Die Spalte speichert eine Liste von Dateien statt einer einzelnen. Vorhandene Einzelwerte funktionieren weiter — sie werden als Liste mit einem Eintrag gelesen.",
        "multipleLabel": "Mehr als eine Datei aufnehmen",
        "ref": {
          "id": "Adminiums Datei-ID",
          "key": "Der Schlüssel im Speicherziel",
          "url": "Ein Link zur Datei"
        },
        "refHelp": "Was in diese Spalte geschrieben wird, wenn eine Datei hochgeladen wird. Bereits gespeicherte Werte funktionieren weiter — dies ändert nur den nächsten.",
        "refLabel": "Gespeicherter Wert",
        "refTooNarrow": "Diese Spalte ist zu kurz für diesen Wert. Wählen Sie einen, den sie aufnehmen kann, oder erweitern Sie die Spalte in der Datenbank.",
        "refWidth": "{shape} — braucht {needs} Zeichen, diese Spalte fasst {holds}",
        "switch": "Datei",
        "switchToggle": "{name} speichert eine Datei",
        "type": {
          "3mf": "3MF-3D-Modell",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "GLB-3D-Modell",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "MP3-Audio",
          "mp4": "MP4-Video",
          "office": "Office-Dokumente",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "STL-3D-Modell",
          "svg": "SVG",
          "text": "Reiner Text",
          "wav": "WAV-Audio",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "WOFF2-Schrift",
          "zip": "ZIP"
        },
        "acceptPictures": "Nur Bilder. Entfernen Sie den Haken bei den Arten, die diese Spalte ablehnen soll."
      },
      "fold": {
        "avg": "Durchschnitt",
        "max": "Max",
        "min": "Min",
        "sum": "Summe"
      },
      "foldAdd": "Hinzufügen",
      "foldLabel": "Aggregat",
      "followColumn": "{name} folgen",
      "header": "Überschrift für {name}",
      "help": "Spalten per Ziehen umsortieren, ihre Überschriften umbenennen und auswählen, welche in der Tabelle erscheinen.",
      "lookupBack": "Zurück",
      "lookupBadge": "Verknüpft",
      "lookupBroken": "Diese Verknüpfung lässt sich nicht mehr auflösen",
      "lookupBrokenBody": "Das Schema hat sich währenddessen geändert. Beginnen Sie die Verknüpfung erneut.",
      "lookupBrowse": "Wählen Sie, was aus {table} angezeigt wird",
      "mask": "Maskieren",
      "maskHelp": "Maskieren verbirgt einen Wert hinter einer Anzeigen-Schaltfläche für Lesende, die ihn sehen dürfen. Ob die Daten die Datenbank überhaupt verlassen, wird an der Verbindung festgelegt, nicht hier.",
      "maskToggle": "{name} hinter einer Anzeigen-Schaltfläche verbergen",
      "masked": "Maskiert",
      "none": {
        "body": "Spalten werden bei der Generierung aus der Tabelle gelesen. Binden Sie diese Seite an eine Tabelle und generieren Sie neu, um sie zu füllen.",
        "title": "Diese Seite hat noch keine Spalten"
      },
      "pk": "Schlüssel",
      "remove": "{name} entfernen",
      "schemaUnavailable": "Die Datenbankspalten konnten nicht geladen werden, daher lassen sich hier keine Spalten hinzufügen.",
      "shown": "Sichtbar",
      "toggle": "{name} in der Tabelle anzeigen",
      "avatarPicture": {
        "name": "Bild neben dem Namen",
        "it": "Bild daneben",
        "toggle": "Bild der Zeile neben {column} anzeigen, sonst ihre Initialen",
        "none": "Noch keine Spalte enthält ein Bild, daher werden Initialen gezeigt.",
        "from": "Bild aus"
      },
      "holds": {
        "label": "Enthält",
        "name": "Was {name} enthält",
        "text": "Text",
        "picture": "Bild",
        "file": "Datei",
        "app": "Die App {app} legt diese Spalte fest: Sie enthält {kind, select, picture {Bilder} other {Dateien}} bis {size}. Sie kann hier nicht geändert werden.",
        "appUnnamed": "Eine App legt diese Spalte fest: Sie enthält {kind, select, picture {Bilder} other {Dateien}} bis {size}. Sie kann hier nicht geändert werden.",
        "toText": "Bereits gespeicherte Werte bleiben in der Spalte. Das Formular zeigt sie als Text.",
        "hint": "Diese Spalte scheint Links zu Bildern zu enthalten. Stellen Sie sie auf Bild, um hier Bilder hochzuladen oder zu wählen. Vorhandene Links bleiben."
      }
    },
    "create": {
      "failed": "Die Seite konnte nicht erstellt werden",
      "submit": "Seite erstellen",
      "subtitle": "Legen Sie fest, was diese Seite zeigt und wie sie aussieht. Die Vorschau folgt Ihrer Auswahl.",
      "title": "Neue Seite"
    },
    "createButton": "Neue Seite",
    "delete": {
      "body": "Das lässt sich nicht rückgängig machen. Gespeicherte Ansichten und persönliche Layouts dieser Seite werden für alle gelöscht.",
      "bodyGenerated": "Diese Seite stammt aus der Schema-Generierung und kehrt beim nächsten Generierungslauf zurück. Gespeicherte Ansichten und persönliche Layouts werden für alle gelöscht.",
      "confirm": "Seite löschen",
      "prompt": "Geben Sie zur Bestätigung {slug} ein",
      "title": "Diese Seite löschen?",
      "failed": "Die Seite wurde nicht gelöscht"
    },
    "derived": {
      "add": "Spalte hinzufügen",
      "atLeast": "ist mindestens",
      "cancel": "Abbrechen",
      "emptyBody": "Fassen Sie zuerst eine verknüpfte Tabelle in der Spalten-Karte zusammen — die Regeln hier bauen auf diesen Zahlen auf.",
      "emptyTitle": "Noch keine berechneten Zahlen",
      "fieldBadge": "Berechnet",
      "foldBadge": "Zusammenfassung",
      "help": "Berechnen Sie Zahlen aus den Zusammenfassungen oben und den eigenen Spalten dieses Datensatzes. Sie werden beim Laden der Seite berechnet und lassen sich nicht sortieren.",
      "label": "Spaltenüberschrift",
      "minus": "minus",
      "numberHelp": "Zahlen sind einfache Dezimalzahlen — 500 oder 12.50, nie 1,000 oder 5e3.",
      "operandA": "Zahl",
      "operandB": "Zahl",
      "operator": "Operator",
      "otherwise": "sonst",
      "percentOf": "Prozent aus diesem Datensatz",
      "plus": "plus",
      "preset": {
        "combine": "Zwei Zahlen addieren oder subtrahieren",
        "percent": "Prozentsatz einer Zahl",
        "rule": "Regel mit einem Schwellenwert"
      },
      "previewHelp": "Beispielwerte, berechnet mit demselben Code, den die Seite verwendet.",
      "previewTitle": "Vorschau",
      "remove": "{name} entfernen",
      "thenShow": "dann zeigen"
    },
    "duplicate": {
      "failed": "Die Seite konnte nicht dupliziert werden",
      "submit": "Duplizieren",
      "title": "Seite duplizieren"
    },
    "editor": {
      "appearance": "Darstellung",
      "attachments": "Dateien an jedem Datensatz",
      "columns": "Spalten",
      "contentInvalid": "Die Konfiguration dieser Seite ist nicht lesbar",
      "contentInvalidBody": "Sie stammt aus einer neueren Version oder ist fehlerhaft. Erzeugen Sie die Seite neu oder löschen Sie sie.",
      "contentUnavailable": "Seiteninhalt konnte nicht geladen werden",
      "contentUnavailableBody": "Die Angaben oben lassen sich trotzdem speichern.",
      "data": "Daten",
      "derived": "Abgeleitete Zahlen",
      "details": "Details",
      "generated": {
        "body": "Ihre Änderungen bleiben bei einer erneuten Generierung erhalten – die Seite wird als bearbeitet markiert und unangetastet gelassen. Ein Löschen hält allerdings nur, bis der nächste Generierungslauf sie neu anlegt.",
        "title": "Diese Seite wurde aus Ihrem Schema erzeugt"
      },
      "itemsPending": "Speichern Sie zuerst die Änderung oben – der Seiteninhalt wird aus der neuen Vorlage und Tabelle neu aufgebaut.",
      "missing": "Diese Seite existiert nicht mehr",
      "missingBody": "Sie wurde möglicherweise gelöscht oder von einem Generierungslauf entfernt.",
      "notBindable": "Diese Vorlage ist nicht an eine einzelne Tabelle gebunden",
      "notBindableBody": "Ihr Inhalt wird stattdessen Widget für Widget aufgebaut. Öffnen Sie die Seite und fügen Sie sie über „Bearbeiten“ hinzu.",
      "openPage": "Seite öffnen",
      "recompose": "Diese Seite wird neu aufgebaut",
      "recomposeBody": "Beim Speichern wird der Inhalt durch ein frisches Layout für Vorlage und Tabelle oben ersetzt. Spaltenanpassungen und Widget-Änderungen dieser Seite gehen verloren.",
      "save": "Änderungen speichern",
      "saveFailed": "Änderungen konnten nicht gespeichert werden",
      "schemaFailed": "Tabellen konnten nicht aufgelistet werden",
      "schemaFailedBody": "Diese Verbindung wurde möglicherweise noch nicht analysiert. Starten Sie die Introspektion unter Studio → Datenverbindungen.",
      "title": "Seite bearbeiten"
    },
    "empty": {
      "body": "Verbinden Sie eine Datenbank, um Seiten automatisch zu erzeugen, oder legen Sie eine von Hand an.",
      "title": "Noch keine Seiten"
    },
    "field": {
      "connection": "Datenquelle",
      "connectionNone": "Keine",
      "group": "Gruppe der Seitenleiste",
      "groupHint": "In welchem Abschnitt der Seitenleiste sie erscheint.",
      "icon": "Symbol",
      "iconHint": "Wird neben dem Seitennamen in der Seitenleiste angezeigt.",
      "iconPick": "Seitensymbol auswählen",
      "newRowLabel": "Schaltfläche zum Hinzufügen",
      "newRowLabelHint": "Was auf der Schaltfläche steht, die einen Datensatz hinzufügt. Leer lassen für die Standardbeschriftung, die übersetzt wird.",
      "padding": "Seitenabstand",
      "slug": "Seitenadresse",
      "slugHint": "Kleinbuchstaben, Ziffern und Bindestriche. Nur der letzte Teil – den Rest der Adresse ergänzen wir.",
      "slugTaken": "Diese Adresse wird bereits von einer anderen Seite verwendet.",
      "slugWarning": "Eine geänderte Adresse macht bestehende Links und Lesezeichen zu dieser Seite ungültig.",
      "table": "Tabelle",
      "tableChoose": "Tabelle wählen…",
      "tableCreateHint": "Die Tabelle, aus der diese Seite liest.",
      "tableNeedsConnection": "Wählen Sie zuerst eine Datenquelle.",
      "tableNoConnection": "Verbinden Sie zuerst eine Datenbank — diese Seite wird aus einer ihrer Tabellen aufgebaut.",
      "tableNone": "Nicht verknüpft",
      "template": "Vorlage",
      "templateHint": "Bestimmt, was die Seite enthalten kann. Später änderbar.",
      "title": "Titel",
      "titleHint": "Wird in der Seitenleiste und in der Kopfzeile der Seite angezeigt.",
      "visible": "In der Seitenleiste anzeigen",
      "visibleHint": "Eine ausgeblendete Seite bleibt über ihre URL erreichbar, wenn man den Link kennt.",
      "width": "Inhaltsbreite",
      "widthHint": "Wie breit die Inhaltsspalte der Seite auf einem großen Bildschirm werden darf.",
      "groupApp": "Im eigenen Bereich seiner App"
    },
    "filters": {
      "add": "Filter hinzufügen",
      "control": "Steuerelement für {column}",
      "down": "{column} nach unten",
      "empty": "Diese Seite hat keine Filter. Fügen Sie unten einen hinzu.",
      "full": "Eine Seite zeigt höchstens {max} Filter.",
      "name": "Name für {column}",
      "remove": "Filter {column} entfernen",
      "reset": "Zurück zu den vorgeschlagenen Filtern",
      "subtitle": "Die Fragen, die die Symbolleiste zu dieser Tabelle stellen kann. Unverändert folgt sie der Tabelle.",
      "title": "Filter",
      "up": "{column} nach oben"
    },
    "fit": {
      "alternatives": {
        "title": "Eine Tabelle verwenden, die bereits passt",
        "help": "Es wird nichts in Ihre Datenbank geschrieben — die Seite zeigt dann einfach auf eine Tabelle, die schon alles Nötige hat.",
        "use": "Diese Tabelle verwenden"
      },
      "checkFailed": "Adminium konnte diese Tabelle nicht prüfen",
      "checkFailedBody": "Sie können die Seite trotzdem anlegen. Wenn die Tabelle sie nicht tragen kann, sagt das Anlegen es Ihnen.",
      "columns": {
        "title": "Fehlendes zu dieser Tabelle hinzufügen",
        "help": "Adminium fügt Ihrer Tabelle diese Spalten hinzu. Sie sehen die genaue Anweisung, bevor etwas ausgeführt wird, und es wird nichts entfernt.",
        "review": "Änderung ansehen",
        "confirm": "Ausführen",
        "failed": "Das hat nicht geklappt",
        "partial": "Eines, was diese Seite braucht, kann nicht für Sie angelegt werden — sie bleibt danach also unvollständig.",
        "cannot": "Das kann Adminium nicht für Sie anlegen",
        "cannotBody": "Diese Seite braucht eine Verknüpfung zu einer anderen Tabelle, die unter Studio → Schema eingerichtet werden muss.",
        "halfDone": "Die Spalten wurden angelegt, aber Adminium konnte ihre Bedeutung nicht festhalten",
        "halfDoneBody": "Es muss nichts erneut ausgeführt werden — die Spalten sind da. Legen Sie ihre Bedeutung unter Studio → Schema fest, oder bitten Sie eine Administratorin darum."
      },
      "needs": "Für diese Seite braucht die Tabelle:",
      "noDdl": "Adminium kann diese Tabelle nicht für Sie ändern",
      "role": {
        "eventDate": "ein Datum in jeder Zeile",
        "title": "eine Textspalte als Titel jeder Zeile",
        "status": "eine Statusspalte, deren Werte Arbeitsschritte benennen",
        "personFk": "eine Verknüpfung zu einer Personentabelle",
        "shiftType": "eine Spalte, die angibt, um welche Art von Schicht es sich handelt"
      },
      "slotOnly": "Nichts in dieser Tabelle kann den Bereich „{slot}“ füllen.",
      "tag": {
        "title": "Eine vorhandene Spalte verwenden",
        "help": "Damit wird nur festgehalten, was die Spalte bedeutet. Ihre Datenbank bleibt unverändert, und Sie können es unter Studio → Schema rückgängig machen.",
        "action": "Diese Spalte verwenden",
        "failed": "Diese Spalte konnte nicht markiert werden"
      },
      "title": "Diese Tabelle kann diese Seite noch nicht tragen",
      "table": {
        "title": "Eine neue Tabelle für diese Seite anlegen",
        "help": "Adminium legt eine Tabelle mit allem an, was diese Seite braucht. Sie sehen die genaue Anweisung, bevor etwas ausgeführt wird, und Ihre anderen Tabellen bleiben unberührt.",
        "open": "Oder eine neue Tabelle für diese Seite anlegen",
        "name": "Tabellenname",
        "nameTaken": "Eine Tabelle mit diesem Namen gibt es bereits.",
        "nameInvalid": "Verwenden Sie Kleinbuchstaben, Ziffern und Unterstriche, beginnend mit einem Buchstaben.",
        "people": "Jede Zeile jemandem zuordnen aus",
        "peopleNew": "Einer neuen Personentabelle",
        "peopleCreated": "Legt außerdem „{table}“ an, eine kleine Tabelle der Personen, denen Zeilen zugeordnet werden.",
        "noCompose": "Eine Tabelle unter diesem Namen würde für diese Seite nicht funktionieren. Versuchen Sie einen anderen Namen.",
        "confirm": "Tabelle anlegen",
        "noDdl": "Adminium kann hier keine Tabelle anlegen",
        "halfDone": "Die Tabelle wurde angelegt, aber Adminium konnte die Bedeutung ihrer Spalten nicht speichern",
        "halfDoneBody": "Nichts muss erneut ausgeführt werden — die Tabelle existiert. Legen Sie die Bedeutung ihrer Spalten unter Studio → Schema fest oder bitten Sie eine Administratorin bzw. einen Administrator darum.",
        "notReread": "Die Tabelle wurde angelegt, aber Adminium konnte sie noch nicht wieder einlesen",
        "notRereadBody": "Nichts muss erneut ausgeführt werden. Aktualisieren Sie das Schema unter Studio → Datenverbindungen und wählen Sie dann hier die neue Tabelle."
      },
      "related": {
        "title": "Die Daten einer verknüpften Tabelle verwenden",
        "help": "In Ihre Datenbank wird nichts geschrieben. Die Seite wird auf einer mit dieser verknüpften Tabelle aufgebaut, und jeder Eintrag zeigt einen Namen aus dieser Tabelle.",
        "reason": "Daten aus „{date}“, jeweils betitelt mit „{title}“ über „{via}“",
        "chosen": "Aufgebaut auf {table}, jeder Eintrag betitelt mit „{title}“ aus {from}",
        "undo": "Zurück zu {table}"
      }
    },
    "form": {
      "addLines": "{label} als Positionen",
      "dialog": {
        "cta": "Schaltfläche",
        "ctaIcon": "Symbol der Schaltfläche",
        "iconDefault": "Standard",
        "subtitle": "Untertitel",
        "title": "Dialogtitel",
        "titleHelp": "Leer verwendet die erzeugten Wörter."
      },
      "field": {
        "availability": "Belegt, wenn",
        "availabilityAny": "Irgendeine Zeile belegt diese Zeit",
        "availabilityHelp": "Eine andere Zeile belegt dieselbe Zeit. Wählen Sie eine Spalte, um auf einen Raum, eine Person, eine Maschine einzugrenzen. Ohne sie wird nichts als belegt angezeigt.",
        "availabilityOff": "Nicht prüfen",
        "control": "Steuerelement",
        "down": "{name} nach unten verschieben",
        "drag": "{name} umsortieren",
        "help": "Hilfetext",
        "initial": "Startwert",
        "initialHelp": "Womit ein NEUER Datensatz beginnt. Beim Bearbeiten wird er nie angewendet.",
        "initialLiteral": "Ein fester Wert",
        "initialNone": "Nichts",
        "initialNow": "Aktuelles Datum und Uhrzeit",
        "initialToday": "Heute",
        "initialUser": "Wer angemeldet ist",
        "initialValue": "Der Wert",
        "label": "Bezeichnung",
        "placeholder": "Platzhalter",
        "recap": "Zusammenfassung",
        "recapHelp": "Ein Übersichtsfeld. Sein Text wird vorerst im JSON der Seite bearbeitet.",
        "remove": "{name} entfernen",
        "required": "Danach fragen",
        "requiredHelp": "Das Formular speichert nicht ohne diesen Wert. Was die DATENBANK verlangt, wird im Schema festgelegt.",
        "ruleChecks": "zusätzliche Prüfungen gelten",
        "ruleDatabase": "die Datenbank füllt es aus",
        "ruleFilled": "Adminium füllt es aus",
        "ruleList": "nur Werte aus der Liste {key}",
        "ruleRequired": "die Datenbank verlangt es",
        "ruleValues": "nur eine feste Menge von Werten",
        "rules": "Diese Spalte: {rules}.",
        "rulesLink": "Im Schema ändern",
        "settings": "Einstellungen für {name}",
        "slotsEnd": "bis",
        "slotsEvery": "alle",
        "slotsHelp": "Lassen Sie die Zeiten leer für eine reine Tagesauswahl.",
        "slotsStart": "Zeiten von",
        "span": "Breite",
        "spanHelp": "Wie viele Spalten des Abschnitts dieses Feld einnimmt.",
        "up": "{name} nach oben verschieben"
      },
      "gallery": {
        "choice": {
          "body": "Auswählbare Auswahlkarten, ein Pill-Schalter und ein Schieberegler.",
          "title": "Auswahlkarten"
        },
        "multi": {
          "body": "E-Mail-Chips, Rollenauswahl, Berechtigungsliste.",
          "title": "Mehrfacheingabe"
        },
        "quick": {
          "body": "Ein Titelfeld mit Meta-Pills in einer Zeile. Ohne Abschnittsrahmen.",
          "title": "Schnell anlegen"
        },
        "repeater": {
          "body": "Eine Referenz, wiederholbare Positionen und laufende Summen.",
          "title": "Wiederholung und Summen"
        },
        "sectioned": {
          "body": "Langer Datensatz, aufgeteilt in beschriftete Abschnitte mit scrollendem Bereich.",
          "title": "Abschnitte"
        },
        "segmented": {
          "body": "Segmentierte Priorität, lange Beschreibung, Dateiliste, zuständige Person.",
          "title": "Segmente und Dateien"
        },
        "split": {
          "body": "Zwei Bereiche: der erste Abschnitt neben dem Rest. Für einen Kalender gemacht.",
          "title": "Geteilte Ansicht"
        },
        "upload": {
          "body": "Medien-Dropzone, Währungsfelder, Tag-Chips und ein Veröffentlichen-Schalter.",
          "title": "Upload und Chips"
        },
        "wizard": {
          "body": "Schritt-für-Schritt-Assistent mit Fortschrittsleiste und Zurück/Weiter-Fußzeile.",
          "title": "Assistent"
        }
      },
      "missing": {
        "title": "Nicht in diesem Formular. Eine Spalte, die die Datenbank verlangt, wird beim Öffnen des Dialogs automatisch ergänzt."
      },
      "preview": "Vorschau",
      "previewEntity": "Datensatz",
      "reset": "Auf erzeugt zurücksetzen",
      "section": {
        "add": "Abschnitt hinzufügen",
        "columnCount": "{count} Spalten",
        "columns": "Spalten",
        "empty": "Noch keine Felder — verschieben Sie eines hierher oder fügen Sie unten eines hinzu.",
        "label": "Abschnittsname",
        "remove": "Diesen Abschnitt entfernen",
        "unnamed": "Unbenannter Abschnitt"
      },
      "subtitle": "Was die Dialoge „Neu“ und „Bearbeiten“ zeigen. Unberührt folgt es der Tabelle.",
      "title": "Formular zum Anlegen"
    },
    "icon": {
      "noMatches": "Keine Symbole passen zu dieser Suche.",
      "none": "Symbol auswählen",
      "search": "Symbole suchen"
    },
    "list": {
      "count": "{count, plural, one {# Seite} other {# Seiten}}",
      "title": "Seiten"
    },
    "loadFailed": {
      "body": "Für die Seitenverwaltung wird die Berechtigung „Seiten verwalten“ benötigt. Bitten Sie eine Administratorin oder einen Administrator, sie einer Ihrer Rollen zuzuweisen.",
      "title": "Seiten konnten nicht geladen werden"
    },
    "origin": {
      "generated": "Erzeugt",
      "llm": "Assistent",
      "manifest": "Add-on",
      "project": "Projektcode",
      "system": "System",
      "user": "Eigene"
    },
    "padding": {
      "custom": "Benutzerdefiniert …",
      "default": "Standard dieser Vorlage",
      "none": "Kein Abstand",
      "standard": "Standard (28 × 24)",
      "x": "Seiten (px)",
      "y": "Oben und unten (px)"
    },
    "preview": {
      "note": "Eine Darstellung des Layouts, nicht Ihrer Daten. Die echte Seite füllt sich nach dem Speichern.",
      "untitled": "Unbenannte Seite"
    },
    "project": {
      "badge": {
        "changed": "Auf dem Server geändert",
        "conflict": "Konflikt",
        "outside": "Nicht im Projekt"
      },
      "changed": {
        "body": "Übernehmen Sie die Änderungen in Ihr Projekt und stellen Sie es bereit, sonst bleiben sie nur auf diesem Server:",
        "title": "{count, plural, one {# Seite wurde auf diesem Server geändert} other {# Seiten wurden auf diesem Server geändert}}"
      },
      "conflicts": {
        "body": "Dieser Server behält seine eigene Fassung, bis Sie eine auswählen.",
        "title": "{count, plural, one {# Seite wurde hier und im Projekt geändert} other {# Seiten wurden hier und im Projekt geändert}}"
      },
      "fromCode": "Diese Seite stammt aus {source}. Ändern Sie sie dort.",
      "invalid": {
        "body": "Korrigieren Sie diese Dateien. Bis dahin bleibt die letzte gültige Fassung in Gebrauch.",
        "title": "{count, plural, one {# Projektdatei wurde nicht übernommen} other {# Projektdateien wurden nicht übernommen}}"
      },
      "keepServer": "Server-Fassung behalten",
      "notConfigured": "Einige davon gehören zu einer Datenbank, die das Projekt nicht aufführt. Tragen Sie sie in adminium.config.ts ein, damit ihre Seiten im Projekt bleiben.",
      "outside": {
        "body": "Sie existieren nur auf diesem Server. Übernehmen Sie sie ins Projekt, um sie zu behalten:",
        "title": "{count, plural, one {# Seite ist nicht im Projekt} other {# Seiten sind nicht im Projekt}}"
      },
      "resolveFailed": "Das konnte nicht geändert werden.",
      "useProject": "Projekt-Fassung verwenden"
    },
    "row": {
      "menu": "Aktionen für {title}"
    },
    "sidebar": {
      "discard": "Verwerfen",
      "emptyGroup": "Keine Seiten in dieser Gruppe.",
      "help": "Seiten innerhalb einer Gruppe umsortieren oder in eine andere Gruppe verschieben. Die Änderungen gelten für alle Benutzerinnen und Benutzer.",
      "moveDown": "{title} nach unten verschieben",
      "moveTo": "{title} in eine Gruppe verschieben",
      "moveUp": "{title} nach oben verschieben",
      "save": "Reihenfolge speichern",
      "saveFailed": "Die neue Reihenfolge konnte nicht gespeichert werden",
      "ungrouped": {
        "body": "Diese Seiten funktionieren unter ihrer URL, erscheinen aber nirgends in der Seitenleiste. Öffnen Sie jede einzeln und wählen Sie eine Gruppe.",
        "title": "Einige Seiten gehören zu keiner Gruppe der Seitenleiste"
      },
      "apps": {
        "title": "In den Bereichen installierter Apps",
        "body": "Jede App hat ihre Seiten in einem eigenen Bereich der Seitenleiste."
      }
    },
    "status": {
      "hidden": "Ausgeblendet",
      "live": "Aktiv"
    },
    "subtitle": "Seiten Ihrer App hinzufügen, bearbeiten und ordnen – samt ihrer Reihenfolge in der Seitenleiste.",
    "tab": {
      "pages": "Alle Seiten",
      "sidebar": "Reihenfolge der Seitenleiste"
    },
    "title": "Seiten",
    "width": {
      "content": "Inhalt (900 px)",
      "dash": "Dashboard (1320 px)",
      "default": "Standard für diese Vorlage",
      "full": "Volle Breite (kein Limit)",
      "narrow": "Schmal (720 px)",
      "page": "Seite (1080 px)",
      "wide": "Breit (1800 px)"
    },
    "toggleFailed": "Die Seite wurde nicht geändert"
  },
  "project": {
    "actions": {
      "bulk": "Ein oder mehrere Datensätze",
      "empty": "Keine Aktionen. Eine Datei in actions/ fügt Datensätzen eine Schaltfläche hinzu.",
      "needs": "Erfordert: {permission}",
      "single": "Ein Datensatz",
      "title": "Aktionen"
    },
    "changes": {
      "empty": "Alle Seiten- und Schemadateien stimmen mit diesem Server überein.",
      "open": "Unter Seiten klären",
      "title": "Auf diesem Server geändert"
    },
    "code": {
      "disabled": "Nicht geladen: Die Desktop-App führt nie Projektcode aus",
      "label": "Projektcode",
      "loaded": "Geladen {when}",
      "none": "Nichts geladen"
    },
    "failures": {
      "empty": "Seit dem Serverstart ist kein Hook fehlgeschlagen.",
      "title": "Hook-Fehler"
    },
    "files": {
      "count": "{count, plural, one {# Datei} other {# Dateien}}",
      "pages": "Seitendateien",
      "schema": "Schemadateien",
      "title": "Dateien"
    },
    "folder": "Ordner",
    "hooks": {
      "empty": "Keine Hooks. Eine Datei in hooks/ führt Code aus, wenn sich Datensätze ändern.",
      "onImport": "Auch für CSV-Importe",
      "title": "Hooks"
    },
    "loadFailed": "Das Projekt konnte nicht geladen werden",
    "mode": {
      "dev": "Entwicklung: Ordner und Studio bleiben im Gleichschritt",
      "label": "Läuft als",
      "server": "Server: Der Ordner ändert sich nur mit einem Deployment"
    },
    "none": {
      "body": "Ein Projekt ist ein Ordner, der mit `npx @adminiumjs/adminium new` erstellt wurde. Seine Seiten, Hooks und Aktionen erscheinen hier, wenn der Server es ausführt.",
      "title": "Dieser Server führt kein Projekt aus"
    },
    "pages": {
      "empty": "Keine Seiten. Eine .tsx-Datei in pages/ fügt eine eigene Seite hinzu.",
      "hidden": "Nicht in der Seitenleiste",
      "title": "Seiten"
    },
    "permission": {
      "create": "Hinzufügen",
      "delete": "Löschen",
      "read": "Ansehen",
      "update": "Bearbeiten"
    },
    "problems": {
      "body": "Korrigieren Sie diese Dateien. Der übrige Projektcode läuft.",
      "title": "{count, plural, one {# Datei wurde nicht geladen} other {# Dateien wurden nicht geladen}}"
    },
    "status": {
      "changed": "Auf diesem Server geändert",
      "conflict": "Konflikt",
      "invalid": "Ungültig",
      "outside": "Nicht im Projekt",
      "pending": "Noch nicht übernommen"
    },
    "subtitle": "Der Projektordner, den dieser Server ausführt, und der Code, den er geladen hat.",
    "superAdminOnly": "Nur ein Super-Admin kann das Projekt sehen, das dieser Server ausführt.",
    "title": "Projekt",
    "version": "Adminium",
    "widgets": {
      "card": "Dashboard-Karte",
      "cell": "Tabellenzelle",
      "empty": "Keine Widgets. Eine Datei in widgets/ fügt eine Tabellenzelle oder eine Dashboard-Karte hinzu.",
      "title": "Widgets"
    }
  },
  "publicApi": {
    "cancel": "Abbrechen",
    "close": "Schließen",
    "error": "Etwas ist schiefgelaufen",
    "keys": {
      "appHint": "Die Kunden-Oberfläche der App liefert diesen Schlüssel dann selbst aus — eine Rotation braucht keinen Rebuild.",
      "appLabel": "An eine gehostete App-Oberfläche binden (optional)",
      "appNone": "Nicht gebunden",
      "create": "Schlüssel erstellen",
      "emptyBody": "Erstellen Sie zuerst einen Scope und dann einen Schlüssel dafür.",
      "emptyTitle": "Noch keine Schlüssel",
      "formLabel": "Einen Schlüssel erstellen",
      "nameLabel": "Name",
      "reveal": "Schlüssel anzeigen",
      "revoke": "Widerrufen",
      "rotate": "Rotieren",
      "scopeIsAuthBody": "Ein Schlüssel erreicht genau das, was sein Scope auflistet, und sonst nichts. Er nutzt weder Rollen noch Tabellenberechtigungen und kann über die übrige API nichts lesen.",
      "scopeIsAuthTitle": "Der Scope ist die einzige Berechtigung",
      "scopeLabel": "Scope",
      "scopePlaceholder": "Scope wählen",
      "subtitle": "Diese landen im JavaScript Ihrer Seite, jeder kann sie also lesen. Das ist so gewollt — ein Schlüssel kann immer nur das, was sein Scope erlaubt.",
      "title": "Schlüssel"
    },
    "notRegistered": {
      "body": "Setzen Sie ADMINIUM_PUBLIC_API_ORIGINS auf genau die Origins, die diese API aufrufen dürfen, und starten Sie neu. Bis dahin werden diese Routen überhaupt nicht ausgeliefert.",
      "title": "Auf diesem Server nicht aktiviert"
    },
    "origins": {
      "label": "Origins, die sie aufrufen dürfen"
    },
    "scopes": {
      "connectionLabel": "Verbindungs-ID",
      "create": "Scope erstellen",
      "delete": "Löschen",
      "deleteConfirm": "Scope löschen",
      "deletePrompt": "Geben Sie den Scope-Namen ein, um zu bestätigen",
      "deleteTitle": "Diesen Scope löschen",
      "documentHint": "Wird beim Speichern gegen Ihr Schema kompiliert. Jede Spalte, die eine aufrufende Seite erreichen kann, steht hier und sonst nirgends. Ein Standardwert kann '{'\"$generate\": \"uuid\"'}' oder '{'\"$generate\": \"now\"'}' sein — der Server füllt diese beim Anlegen aus, damit Besucher eine Zeile hinzufügen können, ohne deren id zu wählen.",
      "documentLabel": "Scope-Dokument",
      "emptyBody": "Erstellen Sie unten einen. Er wird vor dem Speichern gegen Ihr Live-Schema geprüft.",
      "emptyTitle": "Noch keine Scopes",
      "formLabel": "Einen Scope erstellen",
      "issuesTitle": "Dieser Scope ließ sich nicht kompilieren",
      "keyCount": "{count, plural, =0 {keine Schlüssel} one {# Schlüssel} other {# Schlüssel}}",
      "nameLabel": "Name",
      "subtitle": "Ein Scope ist alles, was ein Schlüssel erreichen darf — die Tabellen, die genauen Spalten und ein Filter, den die aufrufende Seite enger fassen, aber nie entfernen kann.",
      "title": "Scopes",
      "deleteBodyKeys": "Ein Scope mit aktiven Schlüsseln kann nicht gelöscht werden. Widerrufen Sie zuerst seine Schlüssel. Bereits widerrufene oder abgelaufene Schlüssel werden mit dem Scope gelöscht.",
      "liveKeys": {
        "body": "Seiten, die auf diesen Schlüsseln aufbauen, würden nicht mehr funktionieren. Widerrufen Sie sie zuerst in der Schlüsselliste und löschen Sie dann den Scope.",
        "title": "Veröffentlichbare Schlüssel nutzen diesen Scope noch"
      }
    },
    "status": {
      "heading": "Status"
    },
    "subtitle": "Lassen Sie Ihre eigenen kunden- oder mitarbeiterseitigen Seiten diese Datenbank über einen von Ihnen definierten Scope lesen.",
    "title": "Öffentliche API",
    "toggle": {
      "hint": "Wenn Sie dies abschalten, endet jede öffentliche Anfrage sofort. Es wird nichts gelöscht — Schlüssel, Scopes und Daten bleiben alle erhalten.",
      "label": "Öffentliche API ausliefern"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "Maskiert",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIQUE"
    },
    "column": {
      "currency": "Währung",
      "currencyHelper": "ISO-4217-Code für die Formatierung von Geldbeträgen.",
      "enum": "Enum-Semantik",
      "enumCategory": "Kategorie",
      "enumHelper": "Workflow-Enums steuern Status-Pills und Board-Spalten; Farbtöne ordnen Werte der semantischen Farbtonskala zu.",
      "enumKind": "Enum-Art",
      "enumLabelFor": "Bezeichnung für {value}",
      "enumToneAuto": "automatisch",
      "enumToneFor": "Farbton für {value}",
      "enumWorkflow": "Workflow",
      "labelHelper": "Abgeleitet: {name}",
      "labelOverride": "Anzeigebezeichnung",
      "logicalType": "Logischer Typ",
      "logicalTypeHelper": "Abgeleitet: {type} (aus {dbType}) — vom Adapter zugeordnet; in v1 nicht überschreibbar.",
      "nullable": "NULL erlaubt",
      "pii": "Standardmäßig maskieren",
      "piiHelper": "Maskierte Werte werden geschwärzt dargestellt; das Aufheben der Maskierung erfordert die Berechtigung data.unmask_pii und wird im Audit-Log protokolliert.",
      "semantic": "Semantischer Typ",
      "semanticHelper": "Klassifizierer: {tag} · {confidence}% Konfidenz · Quelle: {source}",
      "semanticInferred": "abgeleitet: {tag}",
      "unclassified": "Noch nicht klassifiziert."
    },
    "diff": {
      "count": "{count} Änderungen",
      "one": "1 Änderung",
      "regenerate": "Seiten neu generieren",
      "revertAll": "Alle verwerfen",
      "revertOne": "{change} verwerfen",
      "save": "Überschreibungen speichern",
      "saved": "Überschreibungen gespeichert."
    },
    "empty": {
      "description": "Wählen Sie etwas im Schemabaum aus, um Bezeichnung, Typ, Beziehungen oder Maskierung neu zuzuordnen.",
      "title": "Wählen Sie eine Tabelle oder Spalte"
    },
    "inspector": "Inspektor",
    "loadFailed": "Das Schema für diese Verbindung konnte nicht geladen werden.",
    "mode": {
      "design": "Entwurf",
      "diagram": "Diagramm",
      "remap": "Bezeichnungen und Beziehungen"
    },
    "modeLabel": "Bearbeitungsmodus",
    "noDesign": {
      "noPrivilege": "Die Rolle dieser Verbindung kann keine Tabellen anlegen oder ändern. Erteilen Sie ihr Schemarechte oder verbinden Sie eine Rolle, die sie hat.",
      "readOnlyIntent": "Diese Verbindung wurde für reine Lese-Analysen eingerichtet. Ändern Sie ihre Absicht in den Einstellungen, um ihr Schema zu bearbeiten.",
      "readOnlyRole": "Diese Verbindung meldet sich mit einer Nur-Lese-Rolle an, daher kann Adminium ihr Schema nicht ändern.",
      "schemaFile": "Diese Verbindung wurde aus einer Schemadatei erstellt, es gibt also keine Datenbank zu ändern. Bezeichnungen und Beziehungen funktionieren weiterhin."
    },
    "relations": {
      "accept": "Übernehmen",
      "accepted": "Übernommen",
      "add": "Virtuelle Beziehung hinzufügen",
      "addButton": "Beziehung hinzufügen",
      "cardinality": "Kardinalität",
      "confidence": "abgeleitet · {pct}%",
      "declared": "Deklarierte Fremdschlüssel",
      "fromColumn": "Quellspalte",
      "fromPlaceholder": "customer_id",
      "inferred": "Abgeleitete Beziehungen",
      "noColumns": "Keine passende Spalte",
      "noTables": "Keine passende Tabelle",
      "noneDeclared": "Keine deklarierten Fremdschlüssel berühren diese Tabelle.",
      "noneInferred": "Für diese Tabelle wurde nichts abgeleitet.",
      "overrideBadge": "Überschreibung",
      "overrides": "Beziehungs-Überschreibungen (angewendet)",
      "suppress": "Unterdrücken",
      "suppressed": "Unterdrückt",
      "toColumn": "Zielspalte",
      "toTable": "Zieltabelle"
    },
    "rules": {
      "fill": "Startwert",
      "fillDb": "Die Datenbank füllt es (ein Trigger)",
      "fillDefault": "Der Datenbank überlassen",
      "fillHelp": "Was Adminium hier einträgt, wenn es niemand ausfüllt.",
      "fillImplicit": "Adminium füllt dies automatisch aus.",
      "fillLiteral": "Ein fester Wert",
      "fillNone": "Nichts — leer lassen",
      "fillNow": "Das aktuelle Datum und die Uhrzeit",
      "fillText": "Der Wert",
      "fillUser": "Wer angemeldet ist",
      "fillUuid": "Eine neue eindeutige ID",
      "format": "Format",
      "formatAny": "Beliebig",
      "formatEmail": "Eine E-Mail-Adresse",
      "formatPhone": "Eine Telefonnummer",
      "formatUrl": "Eine Webadresse",
      "help": "Diese gelten überall, wo ein Datensatz geschrieben wird — Formulare, Importe, Automatisierungen und die API —, nicht nur in dieser App.",
      "max": "Größter Wert",
      "maxLength": "Maximallänge",
      "min": "Kleinster Wert",
      "minLength": "Mindestlänge",
      "onUpdate": "Bei jeder Änderung neu eintragen",
      "optionsFromDatabase": "Ihre Datenbank legt die erlaubten Werte dieser Spalte fest. Ändern Sie sie unter Entwurf.",
      "optionsHelp": "Einer pro Zeile. Leer lassen, um alles zuzulassen.",
      "required": "Muss ausgefüllt werden",
      "requiredAlready": "Ihre Datenbank verlangt diese Spalte bereits.",
      "requiredHelp": "Das Formular fragt danach, und ein Schreibvorgang ohne diesen Wert wird abgelehnt.",
      "title": "Regeln",
      "optionsAnything": "Beliebig",
      "optionsInline": "Diese Werte",
      "optionsList": "Eine Liste",
      "optionsListHelp": "Die Listen selbst bearbeiten Sie unter Studio → Listen.",
      "optionsListLabel": "Liste",
      "optionsListUnavailable": "Die Listen konnten nicht gelesen werden.",
      "optionsMissingList": "{key} (nicht auf diesem Server)",
      "optionsPickList": "Liste wählen…",
      "optionsSource": "Erlaubte Werte",
      "optionsSourceHelp": "Eine Liste wird einmal in Studio geschrieben und von jeder Spalte verwendet, die sie nennt.",
      "optionsValues": "Die Werte",
      "decided": {
        "title": "Von Adminium festgelegt",
        "help": "Adminium füllt dies bei jedem Schreibvorgang aus, und ein öffentlicher Endpunkt kann es nie von Besuchern setzen lassen.",
        "copy": "Kopiert aus {from} der Zeile, auf die {via} verweist",
        "copyAlways": "immer, egal was der Schreibende angibt",
        "copyDefault": "sofern der Schreibende keinen Wert angibt",
        "sequence": "Die nächste Nummer der Reihe nach, ab {start}",
        "code": "Ein zufälliger Code wie {example}",
        "remove": "Diese Regel entfernen",
        "rollup": "Die Summe von {sum} über seine Zeilen in {from}",
        "rollupTimes": "Die Summe von {sum} × {times} über seine Zeilen in {from}",
        "stampCreate": "Wird beim Anlegen der Zeile auf {what} gesetzt",
        "stampChange": "Wird auf {what} gesetzt, wenn {column} zu {values} wird",
        "stampNow": "die Uhrzeit",
        "stampUserName": "den Namen der Person, die es tut",
        "stampUserId": "die ID der Person, die es tut",
        "stampByOrigin": "„{public}“ von der öffentlichen Seite, „{staff}“ vom Personal",
        "rollupWhere": "nur Zeilen, in denen {column} {value} ist",
        "rollupBalance": "und hält {balance} = {of} − {minus} − diese Summe",
        "rollupCap": "Eine Änderung, die den Saldo unter null bringen würde, wird abgelehnt.",
        "rollupCapUnless": "Eine Änderung, die den Saldo unter null bringen würde, wird abgelehnt, außer wenn {column} für die Zeile aktiviert ist.",
        "rollupLatest": "{of} der neuesten Zeile in {from}, nach {by}",
        "rollupLatestRow": "und hält den Schlüssel dieser Zeile in {row}",
        "stampToday": "das Datum",
        "stampClaim": "{column} der angemeldeten Person",
        "stampAddDays": "{date} plus {days} Tage",
        "stampAddDaysColumn": "{date} plus die Tage, die {column} angibt",
        "stampAddWorkingDays": "{from} plus {days} Arbeitstage",
        "stampHashOf": "ein Fingerabdruck der Zeile",
        "stampFilled": "Wird auf {what} gesetzt, wenn {column} zum ersten Mal ausgefüllt wird",
        "sequenceGapless": "Die nächste Nummer der Reihe nach, ohne Lücken und ohne Wiederholung",
        "sequenceScope": "für jedes {scope} getrennt gezählt",
        "formula": "Bei jedem Schreiben aus {columns} berechnet",
        "format": "Geschrieben als {example}, aus der Nummer in {from}",
        "scale": "Auf {places} Nachkommastellen gerundet",
        "scaleCurrency": "Auf die Nachkommastellen seiner Währung gerundet",
        "stampByOriginOwn": "„{public}“ von der öffentlichen Seite, vom Personal das, was es wählt",
        "stampCopy": "der Wert von {column}",
        "normalizeEmail": "Ohne Leerzeichen am Rand und in Kleinbuchstaben gespeichert",
        "normalizeTrim": "Ohne Leerzeichen am Anfang und Ende gespeichert",
        "states": "Ändert sich nur durch die Schritte, die seine Regeln erlauben",
        "statesLock": "die Zeile ist gesperrt, solange sie {states} ist",
        "priced": "Von der Preisregel von {table} geschrieben: bei jedem Speichern berechnet und von niemandem sonst gesetzt."
      },
      "venueLocal": "Eine hier ohne Zeitzone geschriebene Zeit ist die Ortszeit des Lokals.",
      "fillFromCurrency": "Die Währung der Verbindung",
      "fillFromSetting": "Eine Einstellung: {setting}",
      "shape": {
        "setBy": "Festgelegt von {addOn}",
        "confirmTitle": "Eine von {addOn} festgelegte Regel ausschalten?",
        "numbers": "Nummern können sich wiederholen oder fehlen.",
        "totals": "Summen sind dann, was eingetippt wird.",
        "edits": "Versendete Rechnungen können geändert werden.",
        "kept": "{addOn} füllt dies nicht mehr aus.",
        "confirmHelp": "Sobald Sie sie ändern, gehört die Regel Ihnen: Kein Update der App oder des Add-ons stellt sie wieder her.",
        "keep": "Beibehalten",
        "switchOff": "Ausschalten"
      },
      "bounds": {
        "notAfter": "Nie später als heute",
        "notAfterColumn": "Nie nach {column}",
        "notAfterDays": "Höchstens {days} Tage nach {column}",
        "notBefore": "Nie vor {column}",
        "notBeforeNow": "Nie vor jetzt, bei einer neuen Zeile"
      }
    },
    "saveFailed": "Speichern fehlgeschlagen: {message}",
    "subtitle": "{tables} Tabellen · {applied} Überschreibungen angewendet",
    "table": {
      "hierarchy": "Hierarchie",
      "icon": "Symbol",
      "iconPicker": "Tabellensymbol",
      "include": "In die generierte App einbeziehen",
      "includeHelper": "Ausgeschlossene Tabellen erhalten keine Seiten und verschwinden aus der Navigation.",
      "kind": "Art",
      "labelHelper": "Abgeleitet: {name}",
      "labelOverride": "Anzeigebezeichnung",
      "navGroup": "Navigationsgruppe",
      "navGroupHelper": "Die Platzierung in der Navigation entscheidet der Generator — eine table.navGroup-Überschreibung ist nicht Teil des v1-Vokabulars.",
      "polymorphic": "Polymorphe Paare",
      "role": "Rolle",
      "rows": "Geschätzte Zeilenzahl",
      "selfFk": "Selbstreferenz über {column}",
      "shape": "Tabellenform (klassifiziert)",
      "shapeHelper": "Die Klassifikation wird bei jeder Introspektion neu berechnet; Überschreibungen liegen darüber und überstehen die Neugenerierung.",
      "system": "System",
      "unclassified": "Nicht klassifiziert"
    },
    "tabs": {
      "details": "Details",
      "relations": "Beziehungen"
    },
    "title": "Schema",
    "toast": {
      "regenerateFailed": "Neugenerierung fehlgeschlagen",
      "regenerated": "{created} erstellt · {updated} aktualisiert · {unchanged} unverändert",
      "regeneratedDetail": "Von Hand bearbeitete Seiten bleiben erhalten — nur Seiten mit unangetastetem generated_hash wurden an Ort und Stelle neu generiert.",
      "saved": "Schema-Überschreibungen gespeichert",
      "savedDetail": "Das angewendete Schema unten spiegelt Ihre Änderungen wider."
    },
    "tree": {
      "collapse": "Tabelle einklappen",
      "excluded": "Ausgeschlossen",
      "expand": "Tabelle ausklappen",
      "label": "Schema",
      "noMatches": "Keine Tabellen entsprechen Ihrer Suche.",
      "search": "Tabellen und Spalten durchsuchen",
      "searchPlaceholder": "Tabellen durchsuchen…",
      "unsaved": "Ungespeicherte Änderung"
    },
    "unavailableBody": "Dieser Build enthält den Editor zum Neuzuordnen noch nicht. Führen Sie die Generierung erneut aus, sobald er da ist, um Bezeichnungen, Typen und Beziehungen neu zuzuordnen.",
    "unavailableTitle": "Editor zum Neuzuordnen des Schemas nicht verfügbar"
  },
  "review": {
    "unavailableBody": "Dieser Build enthält die Anreicherungs-Prüfungsansicht noch nicht. Sie kommt mit dem Diff-und-Übernehmen-Ablauf.",
    "unavailableTitle": "Prüfungsansicht nicht verfügbar"
  },
  "settings": {
    "globalDefaultsNav": "Globale Standards",
    "title": "Einstellungen",
    "workspaceSection": "Server"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "Name des Assistenten",
        "hint": "Wird auf der Fragen-Schaltfläche und im Assistenzfenster angezeigt."
      },
      "rowData": {
        "label": "{name} Tabellenzeilen lesen lassen",
        "hint": "Wenn aktiv, darf {name} Zeilen, die deine Rolle lesen kann, an den konfigurierten Anbieter senden — maskiert, höchstens 50 pro Anfrage und unter „Gelesene Quellen“ aufgeführt. Wenn aus, arbeitet es nur mit Dokumenten und Schema."
      },
      "save": "Speichern",
      "saveFailed": "Die Assistenteinstellungen konnten nicht gespeichert werden. Erneut versuchen.",
      "saved": "Assistenteinstellungen gespeichert",
      "subtitle": "Wie er hier heißt und was er lesen darf.",
      "title": "Assistent"
    },
    "byo": {
      "body": "Studio kann aus Ihrem Schema einen eigenständigen Prompt erzeugen. Führen Sie ihn in Claude Code, ChatGPT oder einem beliebigen Tool aus und fügen Sie das zurückgegebene JSON wieder in den Verbindungsassistenten ein. Gleiche Validierung, gleiche Prüfung, gleiches Ergebnis wie der direkte Weg.",
      "guarantee1": "Der Prompt enthält nur Ihr Schema und aggregierte Statistiken — standardmäßig nie Zeilendaten.",
      "guarantee2": "Keine Anmeldedaten, keine Instanz-URL, keine Kennungen sind eingebettet.",
      "guarantee3": "BYO-Läufe machen keinerlei Netzwerkaufrufe.",
      "guaranteeTitle": "Telemetriefreie Garantie",
      "heading": "Kein Schlüssel? Nutzen Sie Ihr eigenes KI-Tool",
      "headingRecommended": "Eigenes KI-Tool verwenden — kein Schlüssel nötig",
      "promptVersion": "Prompt {version}",
      "recommended": "Empfohlen",
      "schemaVersion": "Schema {version}",
      "subtitle": "Der Kopieren-Einfügen-Umlauf — nichts verlässt diesen Rechner."
    },
    "configure": {
      "heading": "{provider} konfigurieren"
    },
    "field": {
      "baseUrl": "Basis-URL",
      "baseUrlHelper": "Die Endpunkt-Wurzel, die /chat/completions bereitstellt.",
      "baseUrlOptional": "Unverändert lassen, außer Ollama läuft auf einem anderen Host.",
      "key": "API-Schlüssel",
      "keyMask": "sk-…{last4}",
      "keyOptional": "Optional — manche Endpunkte brauchen keinen Schlüssel.",
      "keyReplace": "Schlüssel ersetzen",
      "keyStored": "Verschlüsselt gespeichert. Ersetzen Sie ihn, um einen anderen Schlüssel zu verwenden.",
      "keyWriteOnly": "Nur schreibend: einmal gespeichert, wird er nie wieder angezeigt.",
      "model": "Modell",
      "modelFreeText": "Geben Sie die genaue Modell-ID ein, die Ihr Endpunkt bereitstellt.",
      "modelLive": "Live vom Anbieter geladen.",
      "modelLoading": "Wird geladen…",
      "modelPlaceholder": "Modell auswählen…",
      "modelStatic": "Eine bewährte Liste; geben Sie nach dem Speichern eine eigene ID ein, um sie zu aktualisieren.",
      "noKeyBody": "Ollama läuft lokal, es verlässt also nichts diesen Rechner.",
      "noKeyRemoteBody": "Dies ist ein Ollama-Cloud-Modell: Ollama führt es auf eigenen Servern aus, was dem Modell übergeben wird, verlässt also diesen Rechner.",
      "noKeyTitle": "Kein API-Schlüssel nötig"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "Blöcke",
      "colDate": "Datum",
      "colSource": "Quelle",
      "colStatus": "Status",
      "connection": "Verbindung",
      "directPath": "Direkt",
      "empty": "Noch keine Anreicherungsläufe. Reichern Sie ein Schema im Verbindungsassistenten an, um hier Verlauf zu sehen.",
      "errorBody": "Laden Sie die Seite neu, um es erneut zu versuchen.",
      "errorTitle": "Läufe konnten nicht geladen werden",
      "heading": "Laufverlauf",
      "noConnections": "Verbinden Sie zuerst eine Datenbank — Anreicherungsläufe werden pro Verbindung erfasst.",
      "openReview": "Prüfung für den Lauf vom {date} öffnen",
      "subtitle": "Frühere Anreicherungsläufe. Öffnen Sie einen, um seine Vorschläge zu prüfen.",
      "tableLabel": "Anreicherungsläufe"
    },
    "provider": {
      "active": "Aktiv",
      "anthropic": {
        "desc": "Claude-Modelle über die Anthropic-API.",
        "label": "Anthropic"
      },
      "heading": "KI-Anbieter",
      "networkDisabledBody": "Dieses Adminium ist ohne ausgehenden Internetzugang konfiguriert und kann keine Anbieter-API erreichen. Nutzen Sie unten den Kopieren-und-Einfügen-Weg — er braucht weder Schlüssel noch Netzwerk.",
      "networkDisabledTitle": "Direkte KI-Anbieter sind in dieser Installation deaktiviert",
      "ollama": {
        "desc": "Modelle, die über Ihr eigenes Ollama laufen — kein Schlüssel.",
        "label": "Ollama (lokal)"
      },
      "openai": {
        "desc": "GPT-Modelle über die OpenAI-API.",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "Jeder Endpunkt, der das OpenAI-Format spricht — Groq, Together, vLLM, LM Studio.",
        "label": "OpenAI-kompatibel"
      },
      "requiresNetwork": "Erfordert Internet und einen API-Schlüssel",
      "subtitle": "Wählen Sie, wie Adminium ein Modell zur Anreicherung Ihres Schemas erreicht. Schlüssel werden verschlüsselt gespeichert und nie wieder angezeigt."
    },
    "runStatus": {
      "applied": "Übernommen",
      "awaitingResponse": "Wartet auf Antwort",
      "discarded": "Verworfen",
      "draft": "Entwurf",
      "failed": "Fehlgeschlagen",
      "partiallyApplied": "Teilweise übernommen",
      "running": "Läuft",
      "validated": "Validiert"
    },
    "save": "Anbieter speichern",
    "saveFailed": "Der KI-Anbieter konnte nicht gespeichert werden. Erneut versuchen.",
    "saved": "KI-Anbieter gespeichert",
    "subtitle": "Verbinden Sie ein Modell, damit Adminium Bezeichnungen, Gruppen, Beziehungen und mehr vorschlägt — immer als Diff geprüft, bevor etwas übernommen wird.",
    "test": "Verbindung testen",
    "testError": "Test fehlgeschlagen",
    "testErrorBody": "Der Anbieter war nicht erreichbar. Prüfen Sie Schlüssel und Basis-URL.",
    "testHintDirty": "Speichern Sie Ihre Änderungen vor dem Test.",
    "testOk": "Verbunden mit {model} in {latency} ms",
    "testUnknownModel": "dem Anbieter",
    "testing": "Anbieter wird angepingt…",
    "title": "KI-Anreicherung",
    "designer": {
      "title": "Adminium Designer",
      "lead": "Lässt Personen mit der Berechtigung eine App beschreiben, die ein Modell in dieses Projekt schreibt: Tabellen, Seiten, Bildschirme und, jedes Mal nach einem Ja, Servercode. Jeder Durchgang wird im Audit-Log festgehalten.",
      "local": "Adminium Designer läuft auf diesem Rechner (adminium design).",
      "switch": "Adminium Designer auf diesem Server",
      "switchLine": "Was er baut, wird Ihren Mitarbeitenden wie jede App bereitgestellt: Bildschirme, die ein Modell geschrieben hat, laufen in ihren Browsern, mit dem, was ihre Rollen dürfen.",
      "notAllowed": "Der Betreiber des Servers hat das nicht erlaubt. Er setzt ADMINIUM_DESIGNER=live in der Umgebung des Servers.",
      "noProject": "Der Designer baut Apps in einen Projektordner, und dieser Server läuft ohne einen.",
      "diskNotKept": "Er wurde ausgeschaltet: Der Projektordner war nach einem Neustart nicht mehr da, was der Designer hier baut, ginge also verloren. Legen Sie den Ordner auf einen Datenträger, der bleibt.",
      "noBundler": "Das Projekt hat kein esbuild, mit dem der Designer Bildschirme baut. Installieren Sie es im Projekt: npm install --save-dev esbuild",
      "notWritable": "In den Projektordner kann nicht geschrieben werden.",
      "password": "Ihr Passwort, um ihn einzuschalten",
      "switchOn": "Einschalten",
      "open": "Designer öffnen",
      "failed": "Der Schalter konnte nicht geändert werden."
    },
    "assistantTest": {
      "button": "{name} mit diesem Modell testen",
      "running": "Das Modell wird gebeten, eines von {name}s Werkzeugen zu benutzen …",
      "ok": "Dieses Modell kann {name} ausführen. {rounds, plural, one {# Runde} other {# Runden}}, {latency} ms.",
      "format": "Dieses Modell antwortet, aber nicht so, wie {name} es braucht. Wählen Sie ein anderes Modell.",
      "noTool": "Dieses Modell hat geantwortet, ohne das bereitgestellte Werkzeug zu benutzen. {name} würde raten, statt Ihre Daten zu lesen. Wählen Sie ein anderes Modell.",
      "wrongValue": "Dieses Modell hat das Werkzeug benutzt und dann etwas anderes gemeldet. Wählen Sie ein anderes Modell.",
      "provider": "Das Modell hat nicht geantwortet: {message}",
      "error": "Der Test konnte nicht ausgeführt werden. Versuchen Sie es erneut.",
      "unreachable": "Unter der Adresse des Modells antwortet nichts. Prüfen Sie, ob es läuft. ({message})",
      "noModel": "Das Modell ist nicht vorhanden: Der Anbieter hat es nicht. Wählen Sie ein anderes Modell. ({message})"
    },
    "allowance": {
      "title": "Tageskontingent",
      "subtitle": "Wie viel eine Person an einem Tag von {name} nutzen darf.",
      "field": "Tokens, die eine Person an einem Tag nutzen darf",
      "hint": "0 bedeutet kein Limit. Ein Tag wird in UTC gezählt und beginnt daher für alle im selben Moment neu: {time} Ihrer Zeit.",
      "save": "Speichern",
      "saved": "Kontingent gespeichert",
      "saveFailed": "Das Kontingent konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "today": "Heute",
      "person": "Person",
      "questions": "Fragen",
      "tokens": "Tokens",
      "empty": "Heute hat niemand {name} genutzt.",
      "atLimit": "Am Limit",
      "roles": "Rollen, die {name} nutzen dürfen",
      "rolesHint": "Wird in den Berechtigungen jeder Rolle festgelegt.",
      "rolesNone": "Nur Super Admin darf {name} nutzen."
    },
    "abilities": {
      "title": "Was {name} tun darf",
      "onlyRead": "{name} kann nur lesen.",
      "can": "{name} kann {list}.",
      "cannot": "Nicht möglich: {list}.",
      "verb": {
        "read": "lesen",
        "create": "erstellen",
        "change": "ändern",
        "send": "senden",
        "delete": "löschen"
      },
      "create": "Erstellen",
      "createWhat": "Eine Zeile hinzufügen oder eine neue Vorlage, einen neuen Bericht oder eine neue Regel speichern. Sie bestätigen jeden Vorgang.",
      "change": "Ändern",
      "changeWhat": "Eine Zeile oder ein gespeichertes Dokument bearbeiten. Sie bestätigen jeden Vorgang.",
      "send": "Senden",
      "sendWhat": "Eine vorhandene E-Mail-Vorlage an Personen auf diesem Server senden. Sie bestätigen jeden Vorgang.",
      "delete": "Löschen",
      "deleteWhat": "Eine Zeile oder ein Dokument entfernen. Sie bestätigen jeden Vorgang.",
      "rows": "Zeilen pro Bestätigung",
      "rowsHint": "1 bis {max}",
      "staffAddresses": "Auf den Mitarbeiteradressen Ihrer Apps",
      "staffAddressesWhat": "Zeigt die Schaltfläche von {name} auf den eigenen Mitarbeiterseiten einer App, für Personen, deren Rolle {name} nutzen darf. Eine Kundenseite hat sie nie.",
      "save": "Speichern",
      "saveFailed": "Das konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "never": "{name} ändert niemals Berechtigungen, Personen, Verbindungen, die Struktur der Datenbank oder diese Einstellungen."
    },
    "voice": {
      "title": "Stimme",
      "speak": "Mit {name} sprechen",
      "speakProvider": "Was eine Person sagt, wird zum Aufschreiben an Ihren KI-Anbieter gesendet. Nichts wird aufbewahrt.",
      "speakBrowser": "Ihr KI-Anbieter schreibt keine Sprache auf, deshalb übernimmt das der Browser der jeweiligen Person, wo er es kann. Nichts wird aufbewahrt.",
      "minutes": "Minuten, die eine Person pro Tag diktieren darf",
      "minutesHint": "0 bedeutet keine Grenze",
      "save": "Speichern",
      "saveFailed": "Das konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "aloud": "{name} liest Antworten vor",
      "aloudWhat": "Verwendet die Stimmen des Browsers. Jede Person schaltet es für sich selbst ein."
    },
    "pictures": {
      "saveFailed": "Das konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "perDay": "Bilder, die eine Person pro Tag erstellen darf",
      "perDayAll": "Bilder, die alle zusammen pro Tag erstellen dürfen",
      "perTurn": "Bilder, die eine Runde im Designer-Chat erstellen darf",
      "title": "Mit KI erstellte Bilder",
      "what": "Jedes Bild, das der Designer erstellt, wird dem Konto des Schlüssels berechnet, mit dem es erstellt wird. Der Dienst wird im Bilderdialog des Designers ausgewählt.",
      "zero": "0 schaltet das Erstellen von Bildern aus",
      "save": "Speichern"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "Add-ons durchsuchen, installieren und verbinden — zusätzliche Blöcke, Datenpakete und Integrationen — oder selbst eines hochladen.",
      "cta": "Add-ons öffnen",
      "heading": "Add-ons"
    },
    "aiCard": {
      "body": "Konfigurieren Sie einen KI-Anbieter (oder den Kopieren-Einfügen-Umlauf), um Bezeichnungen, Gruppen und Beziehungen anzureichern.",
      "cta": "KI-Einstellungen öffnen",
      "heading": "KI-Anreicherung"
    },
    "apiCard": {
      "api": {
        "helper": "Stellt die Endpunkte bereit, auf die Ihre Schlüssel beschränkt sind. Ausgeschaltet funktioniert sofort kein Schlüssel mehr; gelöscht wird nichts.",
        "label": "Öffentliche API"
      },
      "docs": {
        "helper": "Eine öffentliche Seite unter /api-docs, die jedem, der diesen Server erreicht, die Endpunkte auflistet, die Ihre aktiven Schlüssel aufrufen können — auch solche auf Mitarbeiterebene — mit Pfaden, Methoden und Spaltennamen. Sie zeigt keine Daten und keine Schlüssel.",
        "label": "API-Dokumentationsseite"
      },
      "failed": "Der Schalter wurde nicht umgestellt. Versuchen Sie es erneut.",
      "heading": "Öffentliche API",
      "notRegistered": {
        "body": "Setzen Sie ADMINIUM_PUBLIC_API_ORIGINS und starten Sie neu. Bis dahin bewirken diese Schalter nichts.",
        "title": "Auf diesem Server nicht aktiviert"
      }
    },
    "danger": {
      "deleteCta": "Verbindung löschen",
      "deleteDesc": "Löscht die Verbindung und die daraus generierten Seiten. Ihre Datenbank bleibt unangetastet. Kann nicht rückgängig gemacht werden.",
      "empty": "Nichts zu löschen — noch keine Verbindungen.",
      "heading": "Gefahrenzone",
      "subtitle": "Unumkehrbare Aktionen."
    },
    "defaultsCard": {
      "body": "Serverweite Einstellungen für Theme, Akzentfarbe, Dichte und Sprache finden Sie unter „Globale Standards“.",
      "cta": "Globale Standards öffnen",
      "heading": "Standards für Darstellung & Sprache"
    },
    "email": {
      "attachmentCap": {
        "error": "Zwischen {min, number} und {max, number} MB.",
        "helper": "Die maximale Größe der Anhänge einer einzelnen Nachricht.",
        "label": "Anhangslimit (MB)"
      },
      "from": {
        "error": "Geben Sie eine E-Mail-Adresse ein.",
        "helper": "Nur die Adresse oder ein Anzeigename davor.",
        "label": "Absenderadresse"
      },
      "heading": "E-Mail (SMTP)",
      "host": {
        "error": "Nur ein Hostname oder eine IP-Adresse — ohne Schema, Port oder Zugangsdaten.",
        "label": "SMTP-Host"
      },
      "linkOrigin": {
        "error": "Geben Sie eine Adresse wie https://admin.example.com ohne Pfad ein.",
        "helper": "Links zum Zurücksetzen des Passworts und aus Einladungen öffnen diese Adresse. Ist sie leer, übernimmt Adminium sie vom nächsten Admin, der sich anmeldet oder eine Änderung speichert, außer er arbeitet über localhost.",
        "label": "Adresse in E-Mail-Links",
        "operator": "Der Betreiber des Servers hat diese Adresse festgelegt. Links zum Zurücksetzen des Passworts und aus Einladungen öffnen immer sie."
      },
      "pass": {
        "error": "Zu diesem Benutzernamen gehört ein Passwort.",
        "helper": "Verschlüsselt gespeichert und nie wieder angezeigt. Leer lassen, um das aktuelle zu behalten.",
        "label": "Passwort"
      },
      "port": {
        "error": "Zwischen {min, number} und {max, number}.",
        "label": "Port"
      },
      "remove": "Mailserver entfernen",
      "review": {
        "password": "Ersetzt",
        "removed": "Entfernt"
      },
      "secure": {
        "helper": "An für Port 465. Aus beginnt unverschlüsselt und wechselt per STARTTLS — so erwartet es Port 587.",
        "label": "Implizites TLS"
      },
      "senders": {
        "add": "Absender hinzufügen",
        "address": "Adresse",
        "error": "Gib eine E-Mail-Adresse ein.",
        "heading": "Absender",
        "helper": "Adressen, von denen eine E-Mail gesendet werden darf. Die SMTP-Absenderadresse ist immer verfügbar.",
        "implicit": "SMTP-Absenderadresse",
        "name": "Anzeigename",
        "remove": "Absender entfernen",
        "review": "Absender"
      },
      "unconfigured": "Es ist kein Mailserver eingerichtet, daher kann Adminium keine Passwort-Zurücksetzungen, Einladungen oder geplanten Berichte versenden.",
      "user": {
        "helper": "Leer lassen, wenn das Relay keine Anmeldung verlangt.",
        "label": "Benutzername"
      },
      "relay": {
        "title": "E-Mails werden über den Maildienst des Betreibers gesendet",
        "from": "Absenderadresse",
        "fromLine": "{from}, Antworten gehen an {replyTo}",
        "noRelay": "Der Betreiber hat für diese Installation keinen Maildienst eingerichtet, daher werden keine E-Mails gesendet.",
        "use": "Heutige Nutzung",
        "useLine": "{today, number} von {perDay, number} E-Mails heute · {hour, number} von {perHour, number} in dieser Stunde",
        "people": "{people, number} von {max, number} Personen heute angeschrieben",
        "dayBar": "E-Mails heute",
        "hourBar": "E-Mails in dieser Stunde",
        "limitDay": "Tageslimit für E-Mails erreicht. {count, plural, one {# E-Mail wartet und wird morgen gesendet.} other {# E-Mails warten und werden morgen gesendet.}}",
        "limitDayOnly": "Tageslimit für E-Mails erreicht.",
        "limitHour": "Stundenlimit für E-Mails erreicht. {count, plural, one {# E-Mail wartet und wird um {time} gesendet.} other {# E-Mails warten und werden ab {time} gesendet.}}",
        "limitHourOnly": "Stundenlimit für E-Mails erreicht.",
        "limitPeople": "Das heutige Limit von {max, number} Personen ist erreicht. E-Mails an neue Empfänger warten bis morgen.",
        "limitBounces": "E-Mails sind bis morgen pausiert: Heute sind zu viele E-Mails unzustellbar zurückgekommen oder als Spam gemeldet worden.",
        "waiting": "{count, plural, one {# E-Mail wartet und wird um {time} gesendet.} other {# E-Mails warten; die erste wird um {time} gesendet.}}",
        "open": "Postausgang öffnen",
        "outboxTitle": "Wartende E-Mails",
        "outboxHelp": "Sie werden automatisch gesendet, sobald die E-Mail-Limits es erlauben. Hier lässt sich nichts ändern.",
        "to": "An",
        "subject": "Betreff",
        "queued": "Eingereiht",
        "goesOut": "Wird gesendet",
        "empty": "Es warten keine E-Mails.",
        "failed": "Die wartenden E-Mails konnten nicht geladen werden.",
        "close": "Schließen",
        "operatorTitle": "E-Mails laufen vorerst über den Maildienst des Betreibers",
        "operatorUseLine": "{today, number} von {perDay, number} E-Mails heute",
        "operatorOwn": "Passwort-Resets, Einladungen und andere Konto-E-Mails werden nicht mitgezählt. Fügen Sie unten Ihren eigenen Mailserver hinzu, dann laufen alle E-Mails darüber, ohne Tageslimit."
      },
      "microsoft": {
        "title": "Microsoft 365 ändert die Passwort-Anmeldung für E-Mail",
        "body": "Dieser Server meldet sich zum Senden von E-Mails mit einem Passwort bei Microsoft 365 an. Microsoft plant, dies Ende Dezember 2026 standardmäßig abzuschalten, und hat den genauen Tag noch nicht genannt. Wird es abgeschaltet, sendet Adminium keine E-Mails mehr, auch keine Passwort-Zurücksetzungen und Belege.",
        "options": "Das können Sie heute tun: Ihr Microsoft-365-Admin kann SMTP AUTH für dieses Postfach vorerst aktiviert lassen, oder Sie wechseln in den Feldern unten zu einem anderen Mail-Relay. Microsoft will in der zweiten Jahreshälfte 2027 einen endgültigen Termin für die Abschaltung bekannt geben.",
        "guide": "So bereiten Sie sich vor"
      }
    },
    "identity": {
      "appName": {
        "error": "Geben Sie einen Namen mit höchstens 60 Zeichen ein.",
        "helper": "Erscheint in der Seitenleiste, im Browser-Titel und in E-Mails.",
        "label": "Anwendungsname"
      },
      "heading": "Server-Identität",
      "logo": {
        "badType": "Wählen Sie ein PNG-, JPEG-, WebP-, GIF- oder SVG-Bild.",
        "drop": "Bild hierher ziehen",
        "helper": "PNG, JPEG, WebP, GIF oder SVG bis 1 MB. Ersetzt die eingebaute Marke überall.",
        "label": "Logo",
        "remove": "Entfernen",
        "removed": "Logo entfernt",
        "replace": "Logo ersetzen",
        "tooLarge": "Dieses Bild ist größer als 1 MB.",
        "undo": "Rückgängig",
        "upload": "Logo hochladen",
        "uploaded": "Logo aktualisiert"
      },
      "showVersion": {
        "helper": "Die Build-Nummer neben dem Logo. Aus verbirgt, welche Version Sie einsetzen.",
        "label": "Version in der Seitenleiste"
      }
    },
    "pagesCard": {
      "body": "Seiten hinzufügen, bearbeiten und löschen, ihre Inhalte ändern und die Seitenleiste neu ordnen.",
      "cta": "Seiten verwalten",
      "heading": "Seiten"
    },
    "projectCard": {
      "body": "Der Projektordner, den dieser Server ausführt: seine Hooks, Aktionen und Seitendateien.",
      "cta": "Projekt öffnen",
      "heading": "Projekt"
    },
    "publicApiCard": {
      "body": "Erstellen Sie Endpunkte und die Schlüssel, die sie aufrufen dürfen.",
      "cta": "API-Schlüssel öffnen",
      "heading": "API-Schlüssel"
    },
    "review": {
      "cancel": "Abbrechen",
      "change": "{before} → {after}",
      "close": "Schließen",
      "confirm": "Änderungen speichern",
      "hidden": "Verborgen",
      "off": "Aus",
      "on": "An",
      "shown": "Sichtbar",
      "subtitle": "Prüfen Sie Ihre Änderungen vor dem Speichern.",
      "title": "Server-Einstellungen speichern"
    },
    "save": "Änderungen speichern",
    "saveFailed": "Die Server-Einstellungen konnten nicht gespeichert werden. Versuchen Sie es erneut.",
    "saved": "Server-Einstellungen aktualisiert",
    "security": {
      "allowSignup": {
        "desc": "Jeder kann ein Konto erstellen — deaktiviert bleibt dieser Server nur per Einladung zugänglich.",
        "label": "Selbstregistrierung erlauben"
      },
      "heading": "Sicherheit",
      "passwordMin": {
        "error": "Zwischen {min, number} und {max, number} Zeichen.",
        "label": "Minimale Passwortlänge"
      },
      "require2fa": {
        "desc": "Jedes Mitglied muss 2FA aktivieren, um sich anzumelden.",
        "label": "Zwei-Faktor-Authentifizierung verlangen",
        "note": "Hinweis, keine Sperre: Mitglieder ohne 2FA werden zur Einrichtung geleitet und können sie danach nicht mehr abschalten, ihre Anmeldung wird aber nie blockiert, und API-Schlüssel sind nicht betroffen."
      },
      "sessionTtl": {
        "error": "Zwischen {min, number} und {max, number} Stunden.",
        "label": "Sitzungsdauer (Stunden)"
      }
    },
    "storageCard": {
      "body": "Wählen Sie, wo hochgeladene Dateien, Exporte und andere gespeicherte Bytes liegen — dieser Server, ein Bucket oder Ihr eigener Server.",
      "cta": "Speicher öffnen",
      "heading": "Speicher"
    },
    "subtitle": "Identität, Sicherheit und destruktive Aktionen für diesen Server.",
    "superAdminOnly": "Nur ein Super-Admin kann Identität und Sicherheitseinstellungen des Servers ändern.",
    "superAdminOnlyTitle": "Super-Admin erforderlich",
    "title": "Server-Einstellungen",
    "translationsCard": {
      "body": "Formulieren Sie beliebige Texte in Adminium neu, legen Sie fest, welche Sprachen zur Auswahl stehen, und fügen Sie eigene hinzu.",
      "cta": "Übersetzungen öffnen",
      "heading": "Sprachen & Übersetzungen"
    },
    "listsCard": {
      "body": "Die Antworten, die eine Spalte annimmt — Länder, Phasen, Abteilungen — einmal benannt und überall verwendbar.",
      "cta": "Listen öffnen",
      "heading": "Listen"
    },
    "documentsCard": {
      "heading": "Dokumentzuordnungen",
      "body": "Legen Sie fest, aus welcher Tabelle eine Rechnung, eine Quittung oder ein Kontoauszug erstellt wird, was die Erstellung auslöst und an wen sie per E-Mail geht.",
      "cta": "Dokumentzuordnungen öffnen"
    },
    "mapsCard": {
      "heading": "Karten",
      "body": "Ob Karten angezeigt werden, welche Server gefragt werden und was jeder von ihnen erfährt.",
      "cta": "Karten öffnen"
    },
    "paymentsCard": {
      "heading": "Zahlungen",
      "body": "Lassen Sie Kunden bezahlen, was sie schulden: Zahlungslinks, eine Zahlungsseite, Stripe und PayPal und Zahlungswege von Hand.",
      "cta": "Zahlungen öffnen"
    },
    "localDatabases": {
      "heading": "Verbindungen",
      "subtitle": "Datenbanken, die diese Installation liest und schreibt.",
      "label": "Datenbanken auf diesem Server erlauben",
      "help": "Erlaubt Verbindungen zu Datenbanken, die auf diesem Server selbst laufen, etwa {example}. Nur für Datenbanken, die Sie hier eingerichtet haben.",
      "alwaysHere": "Dieser Server erreicht Datenbanken auf diesem Rechner bereits, daher ändert dieser Schalter hier nichts.",
      "lockedHosts": "Der Betreiber erlaubt nur diese Hosts:",
      "lockedNone": "Der Betreiber erlaubt keine Datenbanken auf diesem Server.",
      "turnedOn": "Eingeschaltet von {name}, {date}",
      "password": "Ihr Passwort, um ihn einzuschalten",
      "switchOn": "Einschalten",
      "wrongPassword": "Das ist nicht Ihr Passwort.",
      "lockedRefused": "Der Betreiber des Servers hat dies gesperrt.",
      "failed": "Der Schalter konnte nicht geändert werden. Versuchen Sie es erneut."
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://benutzer:passwort@host:5432/datenbank — mysql:// und sqlite: funktionieren ebenfalls.",
      "incomplete": "Host und Datenbank ergänzen, z. B. postgres://user@host:5432/db",
      "invalidScheme": "Unbekanntes Schema — erwartet werden postgres://, mysql://, mariadb:// oder sqlite:",
      "label": "Verbindungszeichenfolge",
      "quickFill": "Schnellausfüllen:"
    },
    "engine": {
      "label": "Datenbank-Engine",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "Datenbank",
      "host": "Host",
      "password": "Passwort",
      "port": "Port",
      "preview": "Vorschau der Verbindungszeichenfolge:",
      "ssl": "SSL-Modus",
      "user": "Benutzer"
    },
    "file": {
      "columns": "Spalten",
      "detectedAs": "Erkannt: {format}",
      "dropHint": "SQL DDL / pg_dump, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django-Modelle, Adminium JSON",
      "dropTitle": "Schemadatei hier ablegen oder durchsuchen",
      "errorTitle": "Datei konnte nicht geparst werden",
      "moreWarnings": "+{count} weitere Warnungen — die vollständige Liste erscheint im Analyse-Schritt.",
      "parseFailed": "Diese Datei konnte nicht geparst werden. Falls die automatische Erkennung falsch lag, wählen Sie das Format explizit und versuchen Sie es erneut.",
      "parsing": "Hochgeladene Schemadatei wird gelesen…",
      "pitch": "Keine Datenbankverbindung nötig — wir parsen Ihre Schemadatei und bauen dieselben Dashboards.",
      "requestFailed": "Upload fehlgeschlagen — prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
      "tables": "Tabellen",
      "unsupported": "Dieses Format wird nicht erkannt — unterstützt werden SQL DDL, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django-Modelle und Adminium JSON. Wählen Sie eines explizit und versuchen Sie es erneut.",
      "warnings": "Warnungen"
    },
    "format": {
      "auto": "Automatisch erkennen",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "Bei automatischer Erkennung belassen, sofern sie nicht danebenliegt.",
      "json": "Adminium-JSON",
      "label": "Schemaformat",
      "prisma": "Prisma-Schema",
      "rails": "Rails schema.rb",
      "sequelize": "Sequelize-Modelle",
      "sql": "SQL-DDL / pg_dump",
      "typeorm": "TypeORM-Entitäten"
    },
    "mode": {
      "dsn": "Verbindungszeichenfolge",
      "fields": "Einzelne Felder",
      "file": "Schemadatei"
    },
    "modeLabel": "Eingabemodus der Quelle",
    "name": "Verbindungsname",
    "namePlaceholder": "Produktions-Postgres",
    "readOnlyRole": {
      "body": "Bei der Einrichtung liest Adminium ausschließlich Schema-Metadaten — niemals Ihre Zeilen. Wir empfehlen einen eigenen Benutzer mit reinen SELECT-Rechten; wo Adminium seine eigenen Tabellen ablegt, entscheiden Sie im Schritt zur Meta-Speicherung.",
      "title": "Verwenden Sie eine schreibgeschützte Rolle"
    },
    "sqlite": {
      "file": "Pfad zur Datenbankdatei",
      "helper": "SQLite ist eine Datei, kein Server — geben Sie den absoluten Pfad auf der Maschine an, auf der Adminium läuft."
    },
    "subtitle": "Richten Sie Adminium auf eine Datenbank — wir generieren aus ihrem Schema ein Admin-Dashboard.",
    "title": "Verbinden Sie Ihre Datenbank"
  },
  "storage": {
    "actionFailed": "Das hat nicht funktioniert",
    "add": "Speicherziel hinzufügen",
    "availableOnDisk": "{size} auf dieser Festplatte verfügbar",
    "default": "Standard",
    "defaultBlockedByDisabled": "Ein deaktiviertes Speicherziel kann nicht das Standardziel sein. Aktivieren Sie es zuerst.",
    "delete": {
      "blockedBody": "{name} enthält noch {count, plural, one {# Datei} other {# Dateien}}. Verschieben Sie sie zuerst in ein anderes Speicherziel und löschen Sie es dann.",
      "blockedTitle": "Dieses Speicherziel enthält noch Dateien",
      "body": "Adminium vergisst {name} und seine Zugangsdaten. Nichts, was darin gespeichert ist, wird angetastet — der Bucket oder der Server gehört Ihnen, und Dateien, die noch darauf verzeichnet sind, weisen das Löschen zurück.",
      "confirm": "Speicherziel löschen",
      "title": "Dieses Speicherziel löschen"
    },
    "deleteButton": "Löschen",
    "disable": "Deaktivieren",
    "disabled": "Deaktiviert",
    "driver": {
      "local": "Ein Pfad auf dieser Maschine",
      "s3": "S3-kompatibler Bucket",
      "webdav": "WebDAV-Server"
    },
    "edit": "Bearbeiten",
    "editor": {
      "createTitle": "Speicherziel hinzufügen",
      "editTitle": "Speicherziel bearbeiten",
      "subtitle": "Adminium liest und schreibt in Ihrem Auftrag über dieses Speicherziel; es ist Infrastruktur, die Sie kontrollieren."
    },
    "enable": "Aktivieren",
    "field": {
      "accessKeyId": "Zugriffsschlüssel-ID",
      "bucket": "Bucket",
      "driver": "Art",
      "driverLocked": "Die Art eines Speicherziels zu ändern, das bereits Dateien enthält, würde diese Dateien unerreichbar machen.",
      "endpoint": "Endpunkt",
      "endpointDerived": "Für AWS selbst leer lassen — der Endpunkt ergibt sich aus der Region.",
      "name": "Name",
      "namePlaceholder": "Uploads-Bucket",
      "password": "Passwort",
      "pathStyle": "Pfadbasierte Adressierung",
      "pathStyleToggle": "Den Bucket als Pfad statt als Hostnamen adressieren",
      "prefix": "Präfix",
      "prefixHelper": "Ein Ordner innerhalb des Speicherziels. Zwei Speicherziele auf demselben Bucket, die sich nur hier unterscheiden, teilen sich den Bucket, ohne sich einen Namensraum zu teilen.",
      "preset": "Anbieter",
      "presetHelper": "Füllt Endpunkt, Region und Adressierungsstil aus. Alles, was der Anbieter über Ihr Konto nicht wissen kann, bleibt leer und wird von Ihnen eingetragen.",
      "publicBaseUrl": "Öffentliche Basis-URL",
      "publicBaseUrlHelper": "Optional. Wo diese Objekte ohne Adminium lesbar sind — ein CDN vor einem öffentlichen Bucket. Wird nur verwendet, wenn eine Spalte einen Link speichert.",
      "region": "Region",
      "root": "Verzeichnis",
      "rootHelper": "Ein absoluter Pfad, in den dieser Server schreiben kann — ein eingehängtes Volume oder eine Netzwerkfreigabe. Nicht das Standardverzeichnis, das bereits der erste Eintrag der Liste ist.",
      "secretAccessKey": "Geheimer Zugriffsschlüssel",
      "secretKept": "Ein Schlüssel ist gespeichert. Lassen Sie beide Felder leer, um ihn zu behalten; füllen Sie beide aus, um ihn zu ersetzen.",
      "url": "Sammlungs-URL",
      "urlHelper": "Die Sammlung, in die Adminium schreibt — so, wie Ihr Server sie bereitstellt.",
      "username": "Benutzername"
    },
    "fileCount": "{count, plural, one {# Datei} other {# Dateien}}",
    "kind": {
      "archive": "Archivierte Audit-Log-Stapel",
      "branding": "Das Logo des Servers",
      "export": "Dateien aus Datenexporten",
      "import": "Hochgeladene CSV-Dateien und ihre Fehlerberichte",
      "schema": "Importierte Schemadateien",
      "upload": "Dateien bei Datensätzen"
    },
    "list": {
      "subtitle": "Neue Dateien gehen an das Standard-Speicherziel. Vorhandene Dateien bleiben, wo sie sind, bis Sie sie verschieben.",
      "title": "Speicherziele"
    },
    "loadFailed": {
      "forbidden": "Um zu ändern, wo Dateien gespeichert werden, wird die Berechtigung „Speicher verwalten“ benötigt. Bitten Sie eine Administratorin oder einen Administrator, sie einer Ihrer Rollen zuzuweisen.",
      "title": "Speicherziele konnten nicht geladen werden"
    },
    "localDisk": "Die Festplatte dieses Servers",
    "move": {
      "from": "Von",
      "kinds": "Beschränken auf",
      "kindsHelp": "Lassen Sie alle Häkchen weg, um alle zu verschieben. Uploads sind die Dateien, die Nutzerinnen und Nutzer anhängen; der Rest sind Artefakte, die Adminium selbst erzeugt hat.",
      "open": "Dateien verschieben…",
      "start": "Verschieben starten",
      "startedBody": "Es läuft im Hintergrund als Job {jobId} und läuft weiter, wenn Sie diese Seite verlassen. Die Zahlen unten ändern sich, während Dateien ankommen — laden Sie die Seite neu, um sie zu sehen.",
      "startedTitle": "Das Verschieben hat begonnen",
      "subtitle": "Kopiert jede Datei von einem Speicherziel in ein anderes und vergisst danach die alte Kopie. Downloads funktionieren durchgehend weiter.",
      "title": "Dateien verschieben",
      "to": "Nach"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO oder ein anderer S3-kompatibler Server",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "Speicherziel speichern",
    "secret": {
      "partialBody": "Füllen Sie beide Felder aus, um die gespeicherten Zugangsdaten zu ersetzen, oder leeren Sie beide, um sie zu behalten. Nur eines davon zu speichern würde stillschweigend die alten behalten.",
      "partialTitle": "Halbe Zugangsdaten sind keine Zugangsdaten"
    },
    "setDefault": "Als Standard festlegen",
    "status": {
      "error": "Nicht erreichbar",
      "ok": "Erreichbar",
      "untested": "Nicht getestet"
    },
    "subtitle": "Wo diese Instanz hochgeladene Dateien, Exporte und andere gespeicherte Bytes ablegt.",
    "test": {
      "button": "Testen",
      "failed": "Dieses Speicherziel war nicht erreichbar",
      "ok": "In {ms} ms erreicht",
      "unreachable": "Der Test konnte nicht ausgeführt werden"
    },
    "title": "Speicher",
    "usedBytes": "{size} belegt"
  },
  "tables": {
    "emptyBody": "Diese Datenbank hat noch keine Tabellen. Sie können trotzdem fortfahren — sobald Sie Tabellen angelegt haben, holen Sie sie mit „Neu introspizieren“ für diese Verbindung herein.",
    "emptyFileBody": "Diese Schemadatei definiert keine Tabellen. Gehen Sie zurück und laden Sie eine andere Datei hoch, oder fahren Sie trotzdem fort.",
    "emptyFilter": "Keine Tabellen entsprechen Ihrem Filter.",
    "emptyTitle": "Keine Tabellen gefunden",
    "highVolume": "hohes Volumen",
    "highVolumeNote": "Tabellen mit über 100.000 Zeilen sind anfangs abgewählt — Ops-Tabellen gehören selten in ein Dashboard.",
    "importNoCounts": "Schemadateien enthalten keine Zeilenzahlen — die Spalte zeigt —, bis eine Live-Datenbank verbunden ist.",
    "joinHidden": "{count} Join-/Systemtabellen sind vorab ausgeblendet — sie treiben weiterhin m:n-Beziehungen an.",
    "listLabel": "Einbeziehbare Tabellen",
    "pii": "PII",
    "search": "Tabellen filtern…",
    "subtitle": "Wählen Sie, welche enthalten sein sollen. Sie können das jederzeit ändern.",
    "title": "Wählen Sie Ihre Tabellen"
  },
  "test": {
    "errorTitle": "Verbindung fehlgeschlagen",
    "hint": {
      "auth": "Authentifizierung fehlgeschlagen — prüfen Sie Benutzername und Passwort in Ihrer DSN.",
      "hostUnreachable": "Host nicht erreichbar — prüfen Sie Hostname und Port und dass die Datenbank Verbindungen von dieser Maschine akzeptiert (unsere IPs freigeben).",
      "metaPlacement": "Diese Quelle kann Adminiums Meta-Tabellen nicht aufnehmen — fahren Sie mit einer separaten Meta-Datenbank fort.",
      "permission": "Die Rolle hat sich verbunden, darf das Schema aber nicht lesen — erteilen Sie Ihrer Introspektionsrolle USAGE auf dem Schema.",
      "timeout": "Die Datenbank hat nicht rechtzeitig geantwortet — prüfen Sie Netzwerkpfad und Auslastung und versuchen Sie es erneut.",
      "tls": "TLS-Aushandlung fehlgeschlagen — versuchen Sie sslmode=require oder laden Sie das CA-Zertifikat hoch, das Ihr Server erwartet.",
      "unknown": "Verbindung fehlgeschlagen — prüfen Sie die DSN und versuchen Sie es erneut."
    },
    "log": {
      "connectFailed": "Verbindung fehlgeschlagen.",
      "connected": "Verbunden ({latency} ms) · schreibgeschützte Introspektion",
      "connecting": "Sichere Verbindung wird aufgebaut…",
      "detected": "{tables} Tabellen · {columns} Spalten erkannt",
      "found": "{tables} Tabellen · {columns} Spalten gefunden",
      "jobFailed": "Introspektion fehlgeschlagen.",
      "mapping": "Spaltentypen → Eingabe-Widgets werden zugeordnet",
      "moreWarnings": "+{count} weitere Parser-Warnungen",
      "networkFailed": "Anfrage fehlgeschlagen — prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
      "parsingFile": "{file} wird geparst…",
      "piiDone": "PII-Scan abgeschlossen — {count} Spalten standardmäßig maskiert",
      "piiDoneUnknown": "PII-Scan abgeschlossen",
      "piiScan": "Suche nach PII-Spalten…",
      "readingFile": "Hochgeladene Schemadatei wird gelesen…",
      "readingSchema": "Schema wird gelesen: public",
      "ready": "Bereit",
      "relations": "Beziehungen werden erkannt…",
      "handoff": "Über Supabase verbunden · Schema wird nur gelesen"
    },
    "logLabel": "Introspektionsprotokoll",
    "retry": "Erneut versuchen",
    "subtitle": "Tabellen, Spalten und Beziehungen werden introspiziert. Das dauert ein paar Sekunden.",
    "title": "Ihr Schema wird analysiert",
    "trust": "Wir lesen nur Ihr Schema und Ihre Daten. Nichts wird verändert."
  },
  "title": "Studio",
  "wizard": {
    "back": "Zurück",
    "bridgeAppliedBody": "Von adminium.dev durch Ihren Browser übergeben — sie ging direkt an diesen Rechner und wurde nie hochgeladen. Prüfen Sie sie unten und fahren Sie fort.",
    "bridgeAppliedTitle": "Verbindungszeichenfolge empfangen",
    "bridgeFailedBody": "Sie wurde bereits verwendet oder ist abgelaufen. Fügen Sie Ihre Verbindungszeichenfolge stattdessen unten ein.",
    "bridgeFailedTitle": "Diese Übergabe konnte nicht verwendet werden",
    "continue": "Weiter",
    "persistFailed": "Ihre Tabellenauswahl konnte nicht gespeichert werden — versuchen Sie es erneut.",
    "persistFailedTitle": "Speichern fehlgeschlagen",
    "progress": "Einrichtungsfortschritt",
    "startOver": {
      "action": "Von vorn beginnen",
      "body": "Alle Eingaben werden verworfen und der Assistent kehrt zum ersten Schritt zurück.",
      "bodyCreated": "Alle Eingaben werden verworfen und der Assistent kehrt zum ersten Schritt zurück. Die bereits von Adminium angelegte Verbindung wird nicht gelöscht — sie bleibt unter „Datenverbindungen“.",
      "confirm": "Von vorn beginnen",
      "keep": "Weitermachen",
      "title": "Diesen Assistenten von vorn beginnen?"
    },
    "step": {
      "enrich": "Anreichern",
      "generate": "Generieren",
      "intent": "Zweck",
      "meta": "Meta-Speicher",
      "source": "Quelle",
      "tables": "Tabellen",
      "test": "Analysieren",
      "finish": "Abschließen"
    },
    "title": "Neue Verbindung"
  },
  "lists": {
    "addValue": "Wert hinzufügen",
    "andMore": "und {count} weitere",
    "builtin": "Eingebaut",
    "builtinCount": "{count} Werte",
    "builtinSubtitle": "Eine Liste, die Adminium mitliefert. Sie ist auf jedem Server dieselbe, und ihre Namen erscheinen in der Sprache der lesenden Person.",
    "cancel": "Abbrechen",
    "close": "Schließen",
    "copiedFrom": "eine Kopie von {key}",
    "copyTitle": "Eine Kopie von {name}",
    "create": "Liste erstellen",
    "delete": "Löschen",
    "deleteBody": "Die Liste verschwindet. Die bereits gespeicherten Werte in Ihren Zeilen bleiben genau so, wie sie sind — eine Liste sagt, was ein Formular anbietet, nicht, was eine Spalte enthält.",
    "deleteTitle": "{name} löschen?",
    "edit": "Bearbeiten",
    "editSubtitle": "Die Antworten, die eine Spalte mit dieser Liste annimmt, in der Reihenfolge, in der ein Formular sie anbietet.",
    "editTitle": "{name} bearbeiten",
    "emptyBody": "Eine Liste ist eine Menge von Antworten, die eine Spalte annimmt.",
    "emptyTitle": "Noch keine Listen",
    "errorUnknown": "Das hat nicht geklappt. Bitte erneut versuchen.",
    "inUseBody": "Entfernen Sie sie zuerst aus {columns}.",
    "inUseNone": "Entfernen Sie sie zuerst aus den Spalten, die sie verwenden.",
    "inUseTitle": "{name} wird von einer Spalte verwendet",
    "issueBlank": "Einer der Werte ist leer. Füllen Sie ihn aus oder entfernen Sie die Zeile.",
    "issueDuplicate": "„{value}“ steht zweimal in der Liste.",
    "issueEmpty": "Eine Liste braucht mindestens einen Wert.",
    "issueName": "Geben Sie der Liste einen Namen.",
    "key": "Schlüssel",
    "keyFixed": "Regeln nennen diese Liste",
    "keyHelper": "So nennen Regeln und Projektdateien diese Liste. Später nicht mehr änderbar.",
    "labelAt": "Bezeichnung {n}",
    "labelPlaceholder": "Was Menschen lesen",
    "makeCopy": "Kopie erstellen, die ich bearbeiten kann",
    "moveDown": "{value} nach unten verschieben",
    "moveUp": "{value} nach oben verschieben",
    "name": "Name",
    "namePlaceholder": "Abteilungen",
    "new": "Neue Liste",
    "removeValue": "{value} entfernen",
    "save": "Änderungen speichern",
    "storeLabel": "Stattdessen die Bezeichnung speichern",
    "storeLabelHelp": "Eine Kopie speichert den Code, z. B. DE. „Stattdessen die Bezeichnung speichern“ speichert, wie er hier heißt, z. B. Deutschland — in der Sprache dieses Servers, ab jetzt.",
    "subtitle": "Die Antworten, die eine Spalte annimmt: einmal benannt, überall verwendbar.",
    "title": "Listen",
    "valueAt": "Wert {n}",
    "valueCount": "{count} Werte",
    "values": "Werte",
    "view": "Ansehen"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "Kopieren Sie ihn jetzt — Sie können ihn später nicht mehr sehen. Beschränkt auf {summary}.",
      "bodyRevealable": "Kopieren Sie ihn jetzt — Sie können ihn in der Liste unten erneut anzeigen. Beschränkt auf {summary}.",
      "copied": "Kopiert",
      "copy": "Kopieren",
      "titleNamed": "{name} erstellt"
    },
    "builder": {
      "auth": {
        "anon": "Anon",
        "authenticated": "Authentifiziert",
        "label": "Authentifizierung",
        "service": "Service-Rolle"
      },
      "cancel": "Abbrechen",
      "columns": {
        "all": "Alle",
        "label": "Freigegebene Spalten",
        "none": "Keine"
      },
      "create": "Endpunkt erstellen",
      "delete": "Endpunkt löschen",
      "deleteRefused": "{count, plural, one {# Schlüssel nutzt} other {# Schlüssel nutzen}} diesen Endpunkt noch: {names}.",
      "filters": {
        "add": "Hinzufügen",
        "empty": "Keine Filter — jede Zeile der Quelle ist erreichbar.",
        "label": "Standardfilter",
        "remove": "Filter entfernen",
        "value": "Wert"
      },
      "footer": {
        "applyFirst": "Übernehmen oder verwerfen Sie zuerst die bearbeitete Definition."
      },
      "methodUnsupported": "Diese Quelle kann {method} nicht unterstützen: Sie hat keinen Primärschlüssel.",
      "methods": "Methoden",
      "op": {
        "between": "zwischen",
        "eq": "gleich",
        "gt": "größer als",
        "gte": "mindestens",
        "ilike": "enthält (Groß-/Kleinschreibung egal)",
        "in": "in Liste",
        "is_null": "ist leer",
        "like": "enthält",
        "lt": "kleiner als",
        "lte": "höchstens",
        "neq": "ungleich",
        "not_null": "ist nicht leer",
        "today": "ist heute",
        "fromToday": "ab heute"
      },
      "paging": {
        "asc": "Aufst.",
        "defaultLimit": "Standardlimit",
        "desc": "Abst.",
        "label": "Seitenumbruch & Sortierung",
        "maxLimit": "Höchstlimit",
        "orderBy": "Sortieren nach"
      },
      "pane": {
        "apply": "In Formular übernehmen",
        "dirty": "bearbeitet — nicht übernommen",
        "format": "Formatieren",
        "label": "Routendefinition, JSON",
        "more": "{first} (+{n} weitere)",
        "revert": "Verwerfen",
        "synced": "mit Formular synchron",
        "title": "Routendefinition"
      },
      "rate": {
        "hour": "Stunde",
        "label": "Anfragelimit & Antwort",
        "minute": "Minute",
        "per": "Pro",
        "requests": "Anfragen",
        "second": "Sekunde"
      },
      "refused": {
        "keys": "Das Speichern würde {count, plural, one {# Schlüssel} other {# Schlüssel}} unbrauchbar machen: {names}."
      },
      "route": "Route",
      "routePlaceholder": "customers",
      "routeRename": "Aufrufer müssen auf den neuen Pfad umstellen.",
      "save": "Änderungen speichern",
      "shape": {
        "array": "Reines Array",
        "label": "Antwortformat",
        "single": "Einzelnes Objekt",
        "wrapped": "Umschlossen von '{' data '}'"
      },
      "source": "Quelltabelle oder -ansicht",
      "subtitle": "Visuell konfigurieren — Adminium schreibt die Routendefinition für Sie",
      "titleEdit": "Endpunkt bearbeiten",
      "titleNew": "Neuer Endpunkt"
    },
    "connection": {
      "label": "Verbindung"
    },
    "create": "Schlüssel erstellen",
    "endpoints": {
      "col": {
        "auth": "Auth",
        "methods": "Methoden",
        "rate": "Anfragelimit",
        "route": "Route"
      },
      "custom": "EIGENER",
      "edit": "Endpunkt bearbeiten",
      "explore": "API erkunden",
      "new": "Neuer Endpunkt",
      "subtitle": "Aus Ihrem Schema erzeugt. Schlüssel werden auf diese beschränkt.",
      "title": "Endpunkte",
      "unavailable": "NICHT VERFÜGBAR"
    },
    "keys": {
      "col": {
        "access": "Zugriff",
        "actions": "Aktionen",
        "key": "Schlüssel",
        "lastUsed": "Zuletzt verwendet",
        "name": "Name"
      },
      "count": "{n, plural, one {# Schlüssel} other {# Schlüssel}}",
      "empty": "Keine aktiven Schlüssel. Erstellen Sie einen, um loszulegen.",
      "hide": "Schlüssel verbergen",
      "kind": {
        "browser": "BROWSER",
        "server": "SERVER",
        "app": "HANDY-APP"
      },
      "never": "Nie",
      "reveal": "Schlüssel anzeigen",
      "revoke": "Widerrufen",
      "revokeConfirm": {
        "body": "Alles, was diesen Schlüssel nutzt, funktioniert sofort nicht mehr. Dies kann nicht rückgängig gemacht werden.",
        "confirm": "Schlüssel widerrufen",
        "prompt": "Geben Sie „{name}“ ein, um zu bestätigen",
        "title": "{name} widerrufen?"
      },
      "revokeFailed": "Dieser Schlüssel konnte nicht widerrufen werden. Er ist weiterhin aktiv.",
      "title": "Aktive Schlüssel",
      "untitled": "Unbenannter Schlüssel",
      "staffOnly": "Nur Mitarbeiterbildschirm",
      "staffOnlyHint": "Antwortet nur auf einem Bildschirm, an dem ein Mitarbeiter mit {role} angemeldet ist.",
      "peak": "Spitze {reads}/{writes}",
      "peakHint": "Zur Spitzenzeit ihrer App liest dieser Schlüssel bis zu {reads} und schreibt bis zu {writes} pro Minute; jeder Besucher erhält ein Zwölftel."
    },
    "method": {
      "BATCH": {
        "desc": "Massenweises Einfügen oder Upsert, bis zu 500 Zeilen",
        "title": "Stapel"
      },
      "DELETE": {
        "desc": "Eine Zeile per Primärschlüssel entfernen",
        "title": "Löschen"
      },
      "GET": {
        "desc": "Zeilen auflisten und einen einzelnen Datensatz abrufen",
        "title": "Lesen"
      },
      "PATCH": {
        "desc": "Teilaktualisierung einer Zeile per Primärschlüssel",
        "title": "Aktualisieren"
      },
      "POST": {
        "desc": "Eine neue Zeile einfügen",
        "title": "Erstellen"
      },
      "PUT": {
        "desc": "Eine ganze Zeile per Primärschlüssel ersetzen",
        "title": "Ersetzen"
      }
    },
    "note": {
      "notRegistered": "Die öffentliche API ist auf diesem Server nicht aktiviert. Setzen Sie ADMINIUM_PUBLIC_API_ORIGINS und starten Sie neu — hier erstellte Schlüssel funktionieren ab dann.",
      "off": "Die öffentliche API ist ausgeschaltet, daher funktioniert derzeit kein Schlüssel.",
      "offLink": "Server-Einstellungen öffnen"
    },
    "quick": {
      "body": "Authentifizieren Sie Anfragen mit Ihrem Schlüssel im Authorization-Header.",
      "title": "Schnellstart"
    },
    "sheet": {
      "allMethods": "Alle Methoden auswählen",
      "app": {
        "label": "App",
        "none": "Keine"
      },
      "cancel": "Abbrechen",
      "clear": "Leeren",
      "close": "Schließen",
      "count": "{permissions, plural, one {Berechtigung} other {Berechtigungen}} auf {endpoints, plural, one {# Endpunkt} other {# Endpunkten}}",
      "deselectAll": "Alle abwählen",
      "edit": "Endpunkt bearbeiten",
      "expires": {
        "d30": "30 Tage",
        "d90": "90 Tage",
        "label": "Läuft ab",
        "never": "Nie"
      },
      "filter": "Endpunkte filtern",
      "focusMeta": "{source} · {rows} Zeilen · Limit {limit}, Sortierung {order}",
      "focusMetaNoRows": "{source} · Limit {limit}, Sortierung {order}",
      "footer": {
        "empty": "Wählen Sie mindestens eine Methode, um einen Schlüssel zu erstellen.",
        "more": "+{n} weitere",
        "refused": "Dieser Schlüssel kann noch nicht erstellt werden: {issue}",
        "summary": "Dieser Schlüssel kann {paths} aufrufen"
      },
      "kind": {
        "browser": "Browser",
        "label": "Verwendet von",
        "server": "Server"
      },
      "layout": {
        "label": "Layout",
        "list": "Liste",
        "panes": "Bereiche"
      },
      "name": {
        "label": "Schlüsselname",
        "placeholder": "z. B. Worker für Bestell-Sync"
      },
      "newEndpoint": "Neuer Endpunkt",
      "readOnly": "Vorgabe „Nur lesen“",
      "rowMeta": "{source} · {rows} Zeilen",
      "rowMetaNoRows": "{source}",
      "selectAll": "Alle auswählen",
      "selectAllShort": "Alle auswählen",
      "submit": "Schlüssel erstellen",
      "subtitle": "Wählen Sie die Endpunkte und Methoden, die dieser Schlüssel aufrufen darf",
      "title": "API-Schlüssel erstellen",
      "toggleAll": "Alle Methoden umschalten",
      "unsupported": "{count, plural, one {{methods} ist auf dieser Route nicht freigegeben. Bearbeiten Sie den Endpunkt, um die Methode zu aktivieren.} other {{methods} sind auf dieser Route nicht freigegeben. Bearbeiten Sie den Endpunkt, um die Methoden zu aktivieren.}}"
    },
    "stats": {
      "endpoints": "Endpunkte",
      "keys": "Aktive Schlüssel",
      "requests": "Anfragen · 24 h"
    },
    "subtitle": "Verwalten Sie den programmatischen Zugriff auf Ihren Server",
    "summary": "{endpoints, plural, one {# Endpunkt} other {# Endpunkte}} · {methods, plural, one {# Methode} other {# Methoden}}",
    "title": "API-Schlüssel & Tokens"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} ist gerade nicht verfügbar.",
      "body": "Bitte versuchen Sie es später noch einmal."
    },
    "staff": {
      "appOff": "{app} ist vorübergehend ausgeschaltet.",
      "sideOff": "Die Mitarbeiterbildschirme von {app} sind ausgeschaltet.",
      "advice": "Bitten Sie Ihre Leitung, es unter {app} → Einstellungen einzuschalten.",
      "signOut": "Abmelden",
      "noAccess": "Dieses Konto kann {app} nicht öffnen.",
      "noAccessAdvice": "Bitten Sie Ihre Führungskraft um eine Rolle, die {app} öffnet.",
      "partsOff": "In {app} ist für Sie nichts eingeschaltet.",
      "partsOffAdvice": "Jede Ihrer Rollen gehört zu einem ausgeschalteten Teil von {app}. Bitten Sie Ihre Leitung, ihn einzuschalten oder Ihnen eine andere Rolle zu geben."
    },
    "notFound": {
      "title": "Seite nicht gefunden",
      "body": "Unter dieser Adresse gibt es nichts. Prüfen Sie den Link und versuchen Sie es erneut."
    },
    "moved": {
      "one": "{app} ist auf {database} installiert.",
      "other": "{app} ist auf anderen Datenbanken installiert.",
      "body": "Diese Adresse gehörte zu einer Kopie, die entfernt wurde.",
      "open": "{app} auf {database} öffnen",
      "hidden": "{app} ist umgezogen.",
      "signIn": "Diese Adresse ist umgezogen; melden Sie sich an, um zu sehen, wohin.",
      "signInLink": "Anmelden",
      "noCopy": "Diese Adresse ist zu einer Kopie umgezogen, die dieses Konto nicht öffnen kann.",
      "guest": "Diese Adresse ist umgezogen."
    },
    "hidden": {
      "title": "Diese Seite ist nicht verfügbar."
    }
  },
  "appSettings": {
    "notInstalled": "Diese App ist nicht installiert",
    "backToApps": "Zurück zu den Apps",
    "statusDisabled": "Deaktiviert",
    "statusUpdate": "Update verfügbar · {version}",
    "statusActive": "Aktiv",
    "version": "Version {version} · von {publisher}",
    "open": "App öffnen",
    "upToDate": "Aktuell",
    "update": "Aktualisieren",
    "saveFailed": "Die Änderung wurde nicht gespeichert",
    "screens": "Bildschirmgruppen",
    "sideStaff": "Mitarbeiterbildschirme",
    "sideCustomer": "Kundenbildschirme",
    "sideAppOff": "Die ganze App ist ausgeschaltet.",
    "staffOnHelp": "Ihr Team meldet sich hier mit eigenen Konten an.",
    "customerOnHelp": "Kundinnen und Kunden nutzen diese Seiten. Sie sind öffentlich.",
    "staffOffHelp": "Diese Bildschirme werden nicht ausgeliefert. Nichts wurde gelöscht.",
    "customerOffHelp": "Kunden sehen „nicht verfügbar“. Nichts wurde gelöscht.",
    "sideSwitch": "{side}, an oder aus",
    "on": "An",
    "off": "Aus",
    "whereItLives": "Wo sie läuft",
    "ownAddress": "Unter eigener Adresse",
    "insideDashboard": "Im Dashboard",
    "copyAddress": "Adresse kopieren",
    "copied": "Kopiert",
    "copy": "Kopieren",
    "addDomain": "Domain hinzufügen",
    "preview": "Vorschau",
    "domainField": "Domain",
    "addDomainSave": "Hinzufügen",
    "data": "Daten",
    "noTables": "Diese App nutzt keine Tabellen.",
    "rows": "{count, plural, one {# Zeile} other {# Zeilen}}",
    "activity": {
      "staged": "Hochgeladen von {actor}",
      "installed": "Installiert von {actor}",
      "updated": "Aktualisiert von {actor}",
      "disabled": "Ausgeschaltet von {actor}",
      "enabled": "Eingeschaltet von {actor}",
      "settings": "Einstellungen geändert von {actor}",
      "domains": "Domains geändert von {actor}",
      "instances": "Instanzen geändert von {actor}",
      "renamed": "Tabellen umbenannt von {actor}",
      "title": "Aktivität",
      "none": "Noch nichts.",
      "sampleAdded": "Beispieldaten hinzugefügt von {actor}",
      "sampleRemoved": "Beispieldaten entfernt von {actor}",
      "addOn": "{name} eingerichtet von {actor}",
      "addOnUnnamed": "Ein Add-on eingerichtet von {actor}",
      "installFailed": "Eine Installation von {actor} wurde nicht abgeschlossen",
      "updateFailed": "Eine Aktualisierung von {actor} wurde nicht abgeschlossen",
      "other": "Geändert von {actor}"
    },
    "danger": "Gefahrenzone",
    "disabledNote": "Die App ist ausgeschaltet. Aktivieren stellt genau das wieder her, was da war.",
    "disableNote": "Blendet die App überall aus und stoppt ihre Endpunkte. Nichts wird gelöscht.",
    "enable": "Aktivieren",
    "disable": "Deaktivieren",
    "uninstallNote": "Entfernt die Dateien und Seiten der App. Tabellen und Daten bleiben.",
    "uninstall": "Deinstallieren",
    "disableTitle": "{app} deaktivieren?",
    "close": "Schließen",
    "nothingDeleted": "Nichts wird gelöscht.",
    "enableBrings": "Aktivieren stellt genau das wieder her, was da war.",
    "cancel": "Abbrechen",
    "disableLine1": "Ihr Bereich wird für alle ausgeblendet.",
    "disableLine2": "Ihre Bildschirme und eigenen Endpunkte antworten nicht mehr.",
    "disableLine3": "Tabellen, Datensätze und Einstellungen bleiben, wie sie sind.",
    "crumb": "Apps",
    "sampleLedger": "Adminiums Liste der Beispieldatensätze",
    "customerApiOff": "Diese Seiten öffnen sich, können aber nichts lesen oder speichern: Die öffentliche API ist ausgeschaltet. Schalten Sie sie unter Studio › API-Schlüssel ein.",
    "customerNoAccess": "Diese Seiten öffnen sich, können aber nichts lesen oder speichern: Die App wurde ohne ihren öffentlichen Zugriff installiert. Aktualisieren Sie die App und erlauben Sie ihn.",
    "phone": "Handy-App",
    "phoneLine": "Diese App hat eine Handy-App für Kunden. Adminium liefert sie an niemanden aus: Sie läuft auf einem Handy und erreicht mit einem eigenen Schlüssel, was Gäste erreichen dürfen. Wer die Kundenansichten abschaltet, hält auch sie an.",
    "phoneBuild": "Eine Handy-App, die für einen Store gebaut wird, braucht zwei Dinge von diesem Server: seine Adresse, wie ein Handy sie erreicht, und den Schlüssel „Handy-App“ der App.",
    "phoneKeys": "API-Schlüssel öffnen"
  },
  "uninstall": {
    "files": "Die Dateien der App",
    "pages": "{count, plural, one {# Seite} other {# Seiten}}",
    "keys": "{count, plural, one {Ihr Browser-Schlüssel} other {Ihre # Browser-Schlüssel}}",
    "settings": "Ihre Einstellungen",
    "instance": "Das Aussehen und die Sprachen, die sie angewendet hat, so zurückgesetzt, wie sie waren",
    "instanceLocked": "Sie hat das Aussehen und die Sprachen des ganzen Servers geändert. Sie zurückzusetzen erfordert die Berechtigung, die Servereinstellungen zu ändern: Bitten Sie jemanden mit dieser Berechtigung, die App zu deinstallieren.",
    "hosts": "{count, plural, one {Ihre Domain} other {Ihre # Domains}}",
    "tables": "{count, plural, one {# Tabelle mit allen Datensätzen} other {# Tabellen mit allen Datensätzen}}",
    "editedPages": "Seiten, die Sie bearbeitet haben, bleiben als normale Seiten",
    "audit": "Ihre Einträge im Audit-Log",
    "title": "{app} deinstallieren?",
    "close": "Schließen",
    "planFailed": "Was entfernt würde, konnte nicht gelesen werden",
    "removed": "Entfernt",
    "kept": "Behalten",
    "roleCascade": "Das Entfernen dieser Rolle nimmt sie {members, plural, one {# Person} other {# Personen}} und löscht {keys, plural, one {# daran gebundenen API-Schlüssel} other {# daran gebundene API-Schlüssel}}. Diese Schlüssel funktionieren sofort nicht mehr.",
    "dropTitle": "Auch ihre Tabellen und Daten löschen",
    "dropBody": "{count, plural, one {Löscht die # Tabelle, die sie angelegt hat, mit allen Datensätzen.} other {Löscht die # Tabellen, die sie angelegt hat, mit allen Datensätzen.}} Das kann nicht rückgängig gemacht werden.",
    "typeKey": "Geben Sie zur Bestätigung den Schlüssel der App {key} ein.",
    "failed": "Die App wurde nicht deinstalliert",
    "cancel": "Abbrechen",
    "confirmDrop": "Deinstallieren und Daten löschen",
    "confirm": "Deinstallieren",
    "rules": "{count, plural, one {Ihre Spaltenregel} other {Ihre # Spaltenregeln}}",
    "sharedTables": "{app} nutzt {count, plural, one {# Tabelle} other {# Tabellen}} ebenfalls, nie gelöscht: {tables}",
    "sharedSample": "Seine Beispielzeilen in den geteilten Tabellen bleiben. Entfernen Sie zuerst die Beispieldaten, um sie herauszunehmen."
  },
  "sampleData": {
    "title": "Beispieldaten",
    "add": "Beispieldaten hinzufügen",
    "installNote": "ein paar Beispieldatensätze in den Tabellen der App, damit es etwas zum Ausprobieren gibt. Sie lassen sich mit einem Klick wieder entfernen.",
    "installAddOns": "Eine Erweiterung, die mit installiert wird, erhält ebenfalls ihre eigenen Beispieldaten, sofern sie welche hat. Eine Erweiterung, die schon da war, bleibt unverändert: Ihre Beispieldaten können Sie unter „Erweiterungen“ hinzufügen.",
    "remove": "Beispieldaten entfernen",
    "keptNotice": "{count, plural, one {# Beispieldatensatz bleibt: Ihre eigenen Datensätze nutzen ihn, oder Sie haben ihn geändert.} other {# Beispieldatensätze bleiben: Ihre eigenen Datensätze nutzen sie, oder Sie haben sie geändert.}}",
    "notLoaded": "Nicht geladen",
    "loadedCount": "Geladen · {count, plural, one {# Datensatz} other {# Datensätze}}",
    "loaded": "Geladen · {count, plural, one {# Datensatz} other {# Datensätze}} · {date}",
    "addSubtitle": "In {connection}",
    "close": "Schließen",
    "addBodyNoConnection": "Ein paar Beispieldatensätze in den Tabellen der App. Sonst wird nichts angetastet.",
    "addBody": "Ein paar Beispieldatensätze in den Tabellen der App. Sonst wird in {connection} nichts angetastet.",
    "images": "Bilder, abgelegt unter Dateien",
    "total": "Gesamt",
    "records": "{count, plural, one {# Datensatz} other {# Datensätze}}",
    "none": "Diese App bringt keine Beispieldaten mit",
    "adding": "Beispieldaten werden hinzugefügt",
    "addFailed": "Die Beispieldaten wurden nicht hinzugefügt",
    "addFailedBody": "Die Beispieldaten wurden nicht hinzugefügt. Es wurde nichts geschrieben.",
    "cancel": "Abbrechen",
    "removeSubtitle": "{count, plural, one {# Datensatz, hinzugefügt am {date}} other {# Datensätze, hinzugefügt am {date}}}",
    "removeBody": "Adminium hat eine Liste aller hinzugefügten Datensätze geführt und entfernt genau diese.",
    "planFailed": "Was entfernt würde, konnte nicht gelesen werden",
    "removes": "Wird entfernt",
    "kept": "Bleibt",
    "usedBy": "{count, plural, one {genutzt von # Ihrer eigenen Datensätze} other {genutzt von # Ihrer eigenen Datensätze}}",
    "keepChanged": "Die von mir geänderten behalten",
    "changedList": "{count, plural, one {# Beispieldatensatz, den Sie bearbeitet haben: {names}.} other {# Beispieldatensätze, die Sie bearbeitet haben: {names}.}}",
    "removeFailed": "Die Beispieldaten wurden nicht entfernt",
    "removeConfirm": "Entfernen",
    "banner": "Beispieldaten sind geladen",
    "bannerRemove": "Entfernen",
    "addOnAddBody": "Einige Beispieldatensätze in den eigenen Tabellen des Add-ons. Sonst wird nichts verändert.",
    "addOnNone": "Dieses Add-on enthält keine Beispieldaten"
  },
  "appPublicAccess": {
    "title": "Öffentlicher Zugriff",
    "intro": "Die Kundenseiten der App müssen:",
    "availability": "Freie oder belegte Zeiten von {table} lesen",
    "claim": "Eigene {table} anhand von {fields} abrufen",
    "claimByLink": "Eigene {table} über einen zugesandten Link abrufen",
    "create": "Zu {table} hinzufügen",
    "update": "{table} ändern",
    "read": "{table} lesen",
    "later": "kommt in einer späteren Version",
    "allow": "Diesen öffentlichen Zugriff erlauben",
    "helper": "Sie können ihn später auf der Seite „API-Schlüssel“ einschränken.",
    "cannotGrant": "Nur wer API-Schlüssel verwalten darf, kann ihn erlauben – die App wird daher ohne ihn installiert.",
    "opensWithoutStaff": "Jedem mit einem Link öffnen, was der Schlüssel {key} liest – ohne angemeldete Mitarbeitende",
    "warning": {
      "apiOff": "Die öffentliche API ist ausgeschaltet, daher antwortet nichts davon, bis sie eingeschaltet ist.",
      "originSelf": "Die erlaubten Ursprünge enthalten „self“ nicht, daher können die eigenen Seiten der App auf diesem Server sie nicht aufrufen.",
      "timeZone": "Für diese Datenbank ist keine Zeitzone festgelegt, die die öffentliche API für Datums- und Zeitangaben braucht.",
      "noEmail": "E-Mail ist nicht eingerichtet, daher erhalten Gäste keine Bestätigung.",
      "noEmailSignIn": "E-Mail ist nicht eingerichtet, daher kann niemandem ein Anmeldelink gesendet werden.",
      "noPublicAddress": "Diese App hat keine öffentliche Adresse, daher kann kein Anmeldelink gesendet werden. Ordnen Sie ihrer Kundenseite eine Domain zu oder legen Sie die öffentliche Adresse des Servers fest.",
      "currency": "Für diese Datenbank ist keine Währung festgelegt. Beträge der App erscheinen daher im Dashboard in US-Dollar und in ihren E-Mails ohne Währung. Legen Sie eine unter Studio › Verbindungen › Regionale Einstellungen fest."
    },
    "createConfirmed": "Zu {table} hinzufügen und eine Bestätigungs-E-Mail erhalten",
    "phoneKey": "Der Handy-App der App einen eigenen Schlüssel geben, für das, was Gäste schon erreichen dürfen. Er funktioniert aus einer Handy-App, nie von einer Webseite aus."
  },
  "addOnNeeded": {
    "appDisabled": "Ausgeschaltet – braucht es trotzdem",
    "appInstalling": "Die Installation ist nicht abgeschlossen – braucht es trotzdem",
    "close": "Schließen",
    "confirm": {
      "switchOff": "Trotzdem ausschalten",
      "uninstall": "Trotzdem deinstallieren"
    },
    "lead": {
      "feature": "{features} in {app} wird ausgeschaltet.",
      "switchOff": "{addOn} kann für {app} nicht ausgeschaltet werden. {app} braucht es.",
      "uninstall": "{addOn} kann nicht deinstalliert werden. {count, plural, one {{apps} braucht es.} other {{apps} brauchen es.}}"
    },
    "note": {
      "feature": "Der Rest von {apps} funktioniert ohne es.",
      "switchOff": "Um es auszuschalten, deinstallieren Sie zuerst {app}.",
      "uninstall": "Um es zu deinstallieren, deinstallieren Sie zuerst {apps}."
    },
    "openApp": "{app} öffnen",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "Für {app} ausschalten",
      "switchOffAsk": "Für {app} ausschalten?",
      "uninstall": "{addOn} deinstallieren",
      "uninstallAsk": "{addOn} deinstallieren?"
    },
    "useFeature": "{app} (Benötigt für: {features})",
    "useRequired": "{app} (Erforderlich)",
    "useSuggested": "{app} (Empfohlen)",
    "usedBy": "Verwendet von",
    "usedByLine": "Verwendet von {apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "Auch verwendet von {apps}",
    "block": {
      "download": "Laden Sie zuerst {addOn} herunter: Es ist im Add-on-Katalog, aber noch nicht auf diesem Server.",
      "noVersion": "{app} braucht {addOn} {version}, und eine solche Version ist hier nicht verfügbar.",
      "problem": "{addOn} kann nicht mit {app} installiert werden. Der Grund steht in seiner Zeile.",
      "tooOld": "{app} braucht {addOn} {version}.",
      "unavailable": "{app} braucht {addOn}, das hier nicht verfügbar ist.",
      "untick": "{addOn} kann hier nicht mit {app} verwendet werden. Entfernen Sie das Häkchen, um {app} ohne es zu installieren."
    },
    "card": {
      "connect": "Verbinden",
      "connected": "{addOn} mit {app} verbunden",
      "consentConnect": "Es wird mit {app} verbunden.",
      "featureOff": "{features} ist aus: Die Seiten stehen erst in der Seitenleiste, wenn {addOn} installiert und verbunden ist.",
      "install": "Installieren",
      "installed": "{addOn} installiert und mit {app} verbunden",
      "metaAbsent": "Nicht installiert · v{version} · {source}",
      "metaInstalled": "Installiert · v{version} · {source}",
      "metaOld": "Installiert · v{version}",
      "metaUnavailable": "Nicht installiert · {source}",
      "notConnected": "Nicht mit {app} verbunden",
      "openSettings": "Einstellungen öffnen"
    },
    "done": {
      "installed": "Ebenfalls installiert: {names}. {count, plural, one {Die Einstellungen finden Sie} other {Die Einstellungen finden Sie}} unter {addOns}.",
      "updated": "Ebenfalls aktualisiert: {names}. {count, plural, one {Die Einstellungen finden Sie} other {Die Einstellungen finden Sie}} unter {addOns}."
    },
    "download": "Herunterladen",
    "downloading": "Wird heruntergeladen … {pct} %",
    "grant": "{roles} kann seine Einstellungen ändern, die alle Apps teilen, für die es arbeitet.",
    "howTo": "So fügen Sie ein Add-on hinzu",
    "intro": "{app} arbeitet mit {count, plural, one {diesem Add-on} other {diesen Add-ons}}.",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} braucht {version} oder neuer",
    "needsRange": "{app} braucht {range}",
    "orLater": "{version} oder neuer",
    "pill": {
      "feature": "Benötigt für: {features}",
      "required": "Erforderlich",
      "suggested": "Empfohlen"
    },
    "plan": {
      "creates": "Legt {count, plural, one {# Tabelle} other {# Tabellen}} in {connection} an: {tables}"
    },
    "running": {
      "attach": "{addOn} wird verbunden",
      "connected": "verbunden",
      "install": "{addOn} wird installiert",
      "update": "{addOn} wird aktualisiert"
    },
    "shared": "Add-ons werden geteilt. Jede andere App, die Sie installieren, kann sie ebenfalls nutzen.",
    "source": {
      "bundled": "Im Lieferumfang von Adminium",
      "catalog": "Aus dem Add-on-Katalog",
      "none": "Nicht in diesem Adminium enthalten, und der Add-on-Katalog hat keine passende Version",
      "off": "Nicht in diesem Adminium enthalten, und der Add-on-Katalog ist ausgeschaltet",
      "upload": "In dieses Adminium hochgeladen"
    },
    "status": {
      "attached": "Bereits mit {app} verbunden",
      "downloadFirst": "Wird installiert, sobald es aus dem Add-on-Katalog heruntergeladen ist",
      "tooOld": "Installiert v{installed} – {need}",
      "unavailable": "{addOn} ist in diesem Adminium nicht verfügbar",
      "willConnect": "Installiert · v{version} · wird mit {app} verbunden",
      "willInstall": "Wird installiert",
      "wontConnect": "Installiert · v{version} · wird nicht verbunden"
    },
    "stopped": {
      "atAddOns": "Die Installation der benötigten Add-ons ist fehlgeschlagen, daher lief nichts danach."
    },
    "title": "Add-ons",
    "uninstall": {
      "kept": "{addOn} bleibt installiert. Deinstallieren Sie es unter „Add-ons“, wenn nichts anderes es nutzt.",
      "link": "Die Verbindung zu {addOn}"
    },
    "updateToo": "Ebenfalls aktualisieren",
    "roleTables": {
      "summary": "Die Rollen von {app} erhalten Zugriff auf {count, plural, one {# seiner Tabellen} other {# seiner Tabellen}}. Sehen Sie, was sie lesen und ändern.",
      "unchecked": "{addOn} ist noch nicht auf diesem Server, daher sehen Sie, was {app} verlangt. Das Add-on erlaubt vielleicht weniger.",
      "everyColumn": "jede Spalte",
      "reads": "Liest {columns}",
      "readsAll": "Liest jede Spalte",
      "changes": "Ändert {columns}",
      "changesAll": "Ändert jede Spalte",
      "adds": "Fügt Zeilen hinzu und füllt {columns}",
      "addsAll": "Fügt Zeilen hinzu und füllt jede Spalte",
      "notOffered": "Nicht erteilt: {addOn} teilt diese Tabelle mit keiner App.",
      "keptBack": "Nicht erteilt: {addOn} behält diese Tabelle für sich.",
      "unknown": "Nicht erteilt: {addOn} hat keine solche Tabelle oder Spalte.",
      "allowsLess": "Nicht erteilt: {addOn} erlaubt weniger als das.",
      "notGiven": "Verlangt, aber nicht erteilt: {what}",
      "wider": "Neu in dieser Version: {what}",
      "updateTitle": "Rollen erhalten mehr von Add-on-Tabellen",
      "updateBody": "Diese Version erlaubt diesen Rollen mehr bei Tabellen, die zu Add-ons gehören. Mit dem Update erlauben Sie es.",
      "action": {
        "read": "lesen",
        "create": "Zeilen hinzufügen",
        "update": "Zeilen ändern",
        "readPii": "persönliche Angaben sehen",
        "delete": "Zeilen entfernen"
      },
      "keyShown": "Beim Lesen wird auch der Schlüssel jeder Zeile angezeigt. Eine Verknüpfung zu einer anderen Zeile wird nur angezeigt, wo sie aufgeführt ist.",
      "othersTitle": "Rollen von Apps erhalten mehr von den Tabellen eines Add-ons",
      "othersBody": "Die neue Version des Add-ons erlaubt diesen Rollen mehr bei seinen Tabellen. Wenn Sie fortfahren, erlauben Sie es.",
      "appRoles": "Rollen von {app}",
      "seesPii": "Sieht persönliche Angaben in dem, was sie liest",
      "removes": "Entfernt Zeilen"
    }
  },
  "featurePage": {
    "ask": "Jemand, der Apps verwaltet, kann es installieren.",
    "body": "Diese Seite funktioniert nur mit {count, plural, one {einem Add-on} other {Add-ons}}, das der App hier noch fehlt, daher steht sie nicht in der Seitenleiste. Sie kehrt zurück, sobald {count, plural, one {es} other {sie}} installiert und mit der App verbunden {count, plural, one {ist} other {sind}}.",
    "open": "Einstellungen der App öffnen",
    "title": "{page} braucht ein Add-on"
  },
  "appParts": {
    "title": "Teile",
    "help": "Schalten Sie die Teile aus, die dieses Unternehmen nicht nutzt. Ein ausgeschalteter Teil hat keine Seiten, Regeln oder Rollen; seine Datensätze bleiben.",
    "onePage": "1 Seite",
    "pages": "{n} Seiten",
    "oneRule": "1 Regel aktiv",
    "rules": "{n} Regeln aktiv",
    "roles": "Rollen: {roles}",
    "leftOut": "Noch nicht eingerichtet. Verbinden Sie {addOns} unter „Add-ons“, dann wird der Teil eingerichtet.",
    "waiting": "Aus, bis {addOns} unter „Add-ons“ verbunden ist.",
    "always": "Immer an",
    "needs": "Braucht ein Add-on",
    "switch": "{part}, ein oder aus",
    "on": "An",
    "off": "Aus",
    "dialogClose": "Schließen",
    "cancel": "Abbrechen",
    "onDialog": {
      "title": "{part} einschalten?",
      "back": "Seiten, Regeln und Rollen sind sofort wieder da. Kein Update und kein Neustart nötig.",
      "noCatchUp": "Was geschah, während der Teil aus war, wird nicht nachgeholt: Seine Regeln liefen nicht und laufen für das Versäumte auch jetzt nicht.",
      "confirm": "Einschalten"
    },
    "offDialog": {
      "title": "{part} ausschalten?",
      "stops": "Seine Seiten verschwinden aus dem Menü, seine Regeln stoppen und seine Rollen gewähren nichts, bis er wieder eingeschaltet wird.",
      "stays": "Seine Datensätze bleiben. Eine Rolle eines anderen Teils, die sie liest, liest sie weiterhin.",
      "open": "Darin gerade offen:",
      "openRows": "{n} nicht abgeschlossen in {table}",
      "oneRule": "1 aktive Regel stoppt",
      "rules": "{n} aktive Regeln stoppen",
      "oneStranded": "Für 1 Person ist dann nichts mehr eingeschaltet",
      "stranded": "Für {n} Personen ist dann nichts mehr eingeschaltet",
      "nothingOpen": "Darin ist gerade nichts offen.",
      "confirm": "Ausschalten"
    },
    "installHelp": "Wählen Sie die Teile von {app}, mit denen Sie beginnen. Jeder lässt sich später in den Einstellungen der App ein- oder ausschalten.",
    "installTick": "Mit {part} beginnen",
    "installAlways": "immer an",
    "installWaiting": "Wartet auf das Add-on {addOns}.",
    "installCount": "{count, plural, one {# Teil.} other {# Teile.}}",
    "installCountFixed": "{count, plural, one {# Teil.} other {# Teile.}} {fixed} {always, plural, one {gehört} other {gehören}} immer dazu.",
    "groupAddOn": "Add-on",
    "groupTicked": "Unter „Add-ons“ angehakt: Die Teile darunter kommen damit.",
    "groupWaiting": "Unter „Add-ons“ nicht angehakt: Die Teile darunter warten darauf. Haken Sie es dort an oder verbinden Sie es später, dann werden sie eingerichtet.",
    "groupConnected": "Verbunden: Die Teile darunter arbeiten damit.",
    "groupNotConnected": "Nicht verbunden: Die Teile darunter warten darauf. Verbinden Sie es unter „Add-ons“, dann werden sie eingerichtet.",
    "installStranded": "{roles} {count, plural, one {hat} other {haben}} mit diesen Teilen nichts zu öffnen.",
    "willMake": "Wird anlegen",
    "willMakeCounts": "{tables, plural, one {# Tabelle} other {# Tabellen}}, {roles, plural, one {# Rolle} other {# Rollen}}, {rules, plural, one {# Regel} other {# Regeln}}"
  },
  "installMaps": {
    "title": "Karten",
    "tick": "Karten anzeigen (nutzt OpenFreeMap)",
    "note": "der Browser jeder Person lädt die Kartenbilder vom Kartenserver. Dieser erfährt, welches Gebiet angesehen wird, und nichts über Ihre Datensätze. Dies ist ein Schalter für alle Apps hier.",
    "tickHost": "Karten anzeigen (nutzt {host})"
  },
  "settingsMaps": {
    "title": "Karten",
    "subtitle": "Ob Karten angezeigt werden und welche Server gefragt werden.",
    "saveFailed": "Das konnte nicht gespeichert werden. Versuchen Sie es erneut.",
    "loadFailed": "Diese Einstellungen konnten nicht gelesen werden. Laden Sie die Seite neu.",
    "reload": {
      "title": "Karten sind an. Laden Sie neu, um sie zu sehen.",
      "body": "Eine Seite, die geöffnet war, während Karten aus waren, darf den Kartenserver nicht fragen. Laden Sie sie neu, hier und in anderen offenen Tabs.",
      "cta": "Diese Seite neu laden"
    },
    "maps": {
      "heading": "Karten anzeigen",
      "sees": "Eine Karte wird aus Bildern des Teils der Welt gezeichnet, der gerade zu sehen ist. Der Browser jedes Teammitglieds lädt sie vom Kartenserver; dieser erfährt die Internetadresse der Person und das Gebiet, das sie angesehen hat. Ein Datensatz, ein Name oder die Lage Ihrer Markierungen wird ihm nie gesendet.",
      "server": "Kartenserver: {host}. Festgelegt von den Betreibern dieses Servers mit ADMINIUM_MAP_SERVER. Hier lässt er sich nicht ändern.",
      "serverNone": "Kartenserver: keiner.",
      "off": "Sind Karten aus, erscheint anstelle einer Karte eine Liste derselben Orte, und kein fremder Server wird gefragt.",
      "whyDesktop": "Die Desktop-App arbeitet ohne Internet und zeigt keine Karte von außen. Anstelle einer Karte erscheint eine Liste.",
      "whyEnvOff": "Die Betreiber dieses Servers haben Karten dafür ausgeschaltet (ADMINIUM_MAP_SERVER=off), daher bewirkt dieser Schalter nichts."
    },
    "routes": {
      "heading": "Routen entlang von Straßen",
      "sees": "Solange dies an ist, fragt dieser Server den Routingserver nach dem Weg zwischen den Stopps einer Route und sendet ihm die Positionen der Stopps in ihrer Reihenfolge. Er erfährt die Adresse dieses Servers, nie die eines Teammitglieds, einen Namen oder einen Datensatz.",
      "server": "Routingserver: {host}. Festgelegt von den Betreibern dieses Servers mit ADMINIUM_ROUTING_SERVER.",
      "serverNone": "Routingserver: keiner.",
      "off": "Ist dies aus, sind Entfernungen gerade Linien, die auf diesem Server berechnet und mit „etwa“ gekennzeichnet werden. Nach außen wird nichts gefragt.",
      "whyEnvOff": "Die Betreiber dieses Servers haben den Routingserver ausgeschaltet (ADMINIUM_ROUTING_SERVER=off oder alle Aufrufe nach außen mit ADMINIUM_NETWORK_FEATURES=off), daher bewirkt dieser Schalter nichts."
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "Verbindet mit Stripe",
      "connectsPaypal": "Verbindet mit PayPal",
      "connectsSquare": "Verbindet mit Square",
      "notLoaded": "Dieses Add-on wurde nicht geladen, daher können seine Schlüssel nicht geprüft werden.",
      "notLoadedBody": "Ein Zahlungsdienst lädt nur aus einem Paket, für das Adminium bürgen kann: eines, das dieser Build mitbringt, oder eines aus dem Katalog.",
      "paypalOnce": "PayPal erscheint nur einmal: über diese Karte, nicht auf der Seite von Stripe.",
      "fixAddressFirst": "Beheben Sie zuerst das Problem mit der Adresse oben: Bis dahin bleiben Online-Zahlungen aus.",
      "readersOnly": "Für Kartenlesegeräte an Ihrer Kasse. Speichern Sie hier die Schlüssel und koppeln Sie dann jedes Lesegerät unter Kartenlesegeräte, im Test- oder Live-Modus."
    },
    "reach": {
      "badge": {
        "networkOff": "Arbeitet offline",
        "thisComputer": "Nur dieser Computer",
        "notSet": "Nicht festgelegt",
        "private": "Privates Netzwerk",
        "https": "Braucht https",
        "proxy": "Proxy-Einstellung",
        "reachable": "Erreichbar"
      },
      "problem": {
        "networkOff": "Dieser Server ist so eingestellt, dass er ohne Internet arbeitet. Er kann daher keine Online-Zahlungen annehmen.",
        "thisComputer": "Dieser Server läuft nur auf diesem Computer. Kunden können ihn nicht erreichen.",
        "notSet": "Dieser Server hat noch keine öffentliche Adresse.",
        "private": "Nur Personen in Ihrem eigenen Netzwerk können diese Adresse erreichen.",
        "https": "Zahlungsseiten brauchen https. Stellen Sie diesen Server zuerst hinter HTTPS.",
        "proxy": "Dieser Server steht hinter einem Proxy, der die Adressen Ihrer Kunden verbirgt. Schalten Sie ADMINIUM_TRUST_PROXY ein."
      },
      "fix": {
        "networkOff": "Setzen Sie ADMINIUM_NETWORK_FEATURES=on auf dem Server, starten Sie ihn neu und prüfen Sie dann erneut.",
        "thisComputer": "Betreiben Sie Adminium auf einem Server mit öffentlicher https-Adresse und richten Sie die Zahlungen dort ein.",
        "notSet": "Fügen Sie die Adresse hinzu, mit der man diesen Server öffnet. Das ist „Adresse in E-Mail-Links“ in der Karte Absender.",
        "private": "Geben Sie diesem Server eine öffentliche https-Adresse und tragen Sie sie unter Absender als „Adresse in E-Mail-Links“ ein.",
        "https": "Wenn HTTPS funktioniert, ändern Sie die Adresse unter Absender in die https-Adresse.",
        "proxy": "Setzen Sie ADMINIUM_TRUST_PROXY=on auf dem Server, starten Sie ihn neu und prüfen Sie dann erneut."
      },
      "heading": "Können Kunden diesen Server erreichen?",
      "ok": "Kunden können diesen Server erreichen.",
      "address": "Öffentliche Adresse dieses Servers:",
      "change": "Ändern",
      "current": "Aktueller Wert",
      "notSetValue": "nicht festgelegt",
      "still": "Funktioniert hier weiterhin: Zahlungswege von Hand, Zahlungen erfassen, der Kartenterminal-Eintrag.",
      "setAddress": "Adresse festlegen",
      "checkAgain": "Erneut prüfen",
      "portTitle": "Die Adresse hat einen Port",
      "portBody": "PayPal sendet Webhooks nur an Port 443. Verwenden Sie eine Adresse ohne Port.",
      "fixLabel": "Lösung:"
    },
    "step": {
      "paypal": {
        "testKey": "Sandbox-App",
        "testWebhook": "Sandbox-Webhook",
        "liveKey": "Live-App"
      },
      "path": "Wählen Sie, wie Sie Ihren Schlüssel für Stripe erstellen",
      "testKey": "Testschlüssel",
      "testWebhook": "Test-Webhook",
      "testPayment": "Testzahlung senden",
      "liveKey": "Live-Schlüssel",
      "liveWebhook": "Live-Webhook",
      "livePayment": "Erste Live-Zahlung eingegangen"
    },
    "field": {
      "testKey": "Testschlüssel",
      "liveKey": "Live-Schlüssel",
      "signingSecret": "Signaturgeheimnis",
      "clientId": "Client-ID",
      "secret": "Geheimnis",
      "webhookId": "Webhook-ID",
      "testKeyPrompt": "Fügen Sie den Schlüssel ein, der mit rk_test_ beginnt",
      "liveKeyPrompt": "Fügen Sie den Schlüssel ein, der mit rk_live_ beginnt",
      "signingSecretPrompt": "Fügen Sie das Signaturgeheimnis von der Endpunktseite bei Stripe ein. Es beginnt mit whsec_.",
      "webhookIdPrompt": "PayPal zeigt sie auf der Seite des Webhooks an. Adminium braucht sie, um zu prüfen, dass eine Nachricht wirklich von PayPal kommt.",
      "savedWhen": "Gespeichert {when}",
      "replace": "Ersetzen",
      "save": "Speichern",
      "checkAndSave": "Prüfen und speichern",
      "cancel": "Abbrechen",
      "notSet": "Nicht festgelegt",
      "saving": "Wird gespeichert…",
      "checking": "Wird mit {provider} geprüft…"
    },
    "refused": {
      "secretKey": "Das ist ein geheimer Schlüssel (sk_). Stripe bittet Plugins, keine zu verwenden. Erstellen Sie stattdessen einen eingeschränkten Schlüssel.",
      "publishableKey": "Das ist ein veröffentlichbarer Schlüssel (pk_). Fügen Sie stattdessen den eingeschränkten Schlüssel (rk_) ein.",
      "webhookSecretInKey": "Das ist ein Webhook-Geheimnis (whsec_). Es gehört in die Webhook-Karte unten.",
      "keyInSecret": "Das ist ein Schlüssel, kein Signaturgeheimnis. Fügen Sie das Geheimnis ein, das mit whsec_ beginnt, von der Seite des Endpunkts.",
      "liveInTest": "Das ist ein Live-Schlüssel. Dieses Feld ist für den Testschlüssel.",
      "testInLive": "Das ist ein Testschlüssel. Dieses Feld ist für den Live-Schlüssel.",
      "notRestricted": "Das ist kein eingeschränkter Schlüssel. Er beginnt mit rk_test_ oder rk_live_.",
      "notSigningSecret": "Das ist kein Signaturgeheimnis. Es beginnt mit whsec_.",
      "hasSpaces": "In dem, was Sie eingefügt haben, steht ein Leerzeichen oder ein Zeilenumbruch. Fügen Sie nur einen Wert ein.",
      "empty": "Fügen Sie zuerst einen Wert ein.",
      "networkOff": "Dieser Server ist so eingestellt, dass er ohne Internet arbeitet. Daher kann kein Zahlungsdienst verbunden werden.",
      "desktop": "Die Desktop-App nimmt Zahlungen nur von Hand an: Kunden können diesen Computer nicht erreichen."
    },
    "error": {
      "unknown": "Das hat nicht funktioniert. Versuchen Sie es erneut."
    },
    "copied": "Kopiert",
    "copy": "Kopieren",
    "check": {
      "missing": "{provider} meldet, dass diesem Schlüssel Folgendes fehlt: {list}. Bearbeiten Sie den Schlüssel bei {provider} und fügen Sie ihn erneut ein.",
      "ok": "{provider} hat diesen Schlüssel angenommen. Geprüft {when}.",
      "failed": "{provider} konnte diesen Schlüssel nicht prüfen.",
      "again": "Prüfen",
      "liveInTest": "Dieser Schlüssel ist für Live-Zahlungen, und dieses Feld ist für den Testschlüssel.",
      "testInLive": "Dieser Schlüssel ist für Testzahlungen, und dieses Feld ist für den Live-Schlüssel."
    },
    "webhook": {
      "noAddress": "Dieser Server braucht zuerst eine öffentliche Adresse.",
      "copyAddress": "Webhook-Adresse kopieren",
      "events": "Kreuzen Sie diese Ereignisse bei {provider} an",
      "copyEvent": "{event} kopieren",
      "snapshot": "Wählen Sie die Snapshot-Nutzlast.",
      "stripeListen": "Das Geheimnis, das stripe listen ausgibt, ist ein anderes.",
      "arrived": "Das erste Ereignis kam {when} an, geprüft.",
      "noLiveEvent": "Es ist noch kein Live-Ereignis angekommen.",
      "nothing": "Bei dieser Adresse ist noch nichts angekommen. Wenn Sie den Endpunkt angelegt haben, prüfen Sie, ob Ihr Proxy ihn durchlässt.",
      "last": "Letztes Ereignis {when}, geprüft.",
      "badLive": "{count, plural, one {# Ereignis kam} other {# Ereignisse kamen}} in der letzten Stunde an, aber die Signatur passte nicht. Ist das das Secret von der Endpoint-Seite, für den Live-Modus?",
      "badTest": "{count, plural, one {# Ereignis kam} other {# Ereignisse kamen}} in der letzten Stunde an, aber die Signatur passte nicht. Ist das das Secret von der Endpoint-Seite, für den Testmodus?",
      "caught": "Adminium hat {when} eine Zahlung gefunden, die kein Webhook gemeldet hatte. Der Webhook erreicht diesen Server nicht.",
      "slowed": "Adminium fragt {provider} diesen Monat seltener ab: Die Hälfte der Abrufe, die {provider} erlaubt, ist verbraucht.",
      "moved": "Die Webhook-Adresse hat sich geändert. Aktualisieren Sie sie bei {provider}:",
      "headingTestStripe": "Test-Webhook (bei Stripe heißt er Webhook-Endpunkt)",
      "headingLiveStripe": "Live-Webhook (bei Stripe heißt er Webhook-Endpunkt)",
      "headingTest": "Test-Webhook",
      "headingLive": "Live-Webhook",
      "headingSandbox": "Sandbox-Webhook",
      "addressTest": "Adresse des Test-Webhooks",
      "addressLive": "Adresse des Live-Webhooks",
      "addressSandbox": "Adresse des Sandbox-Webhooks"
    },
    "mode": {
      "test": "Test",
      "live": "Live"
    },
    "access": {
      "sessionsWrite": "Eine Zahlung starten und eine nicht mehr benötigte beenden",
      "sessionsRead": "Sehen, wie eine Zahlung ausging",
      "intentsRead": "Den eingezogenen Betrag sehen",
      "refundsWrite": "Erstattungen geben (bei Stripe erlaubt dieser Zugriff auch, Belastungen zu ändern)",
      "eventsRead": "Eine Zahlung finden, deren Webhook verloren ging",
      "disputesRead": "Rückbuchungen zeigen",
      "methodsRead": "Sehen, welche Zahlungswege Sie eingeschaltet haben",
      "accountRead": "Zeigen, zu welchem Konto bei Stripe der Schlüssel gehört",
      "webhooksRead": "Ihren Live-Webhook prüfen",
      "heading": "Der Zugriff, den der Schlüssel braucht",
      "note": "Beide Wege geben dem Schlüssel genau diesen Zugriff. Lassen Sie alles andere auf „Kein“.",
      "access": "Zugriff",
      "why": "Wozu",
      "where": "Wo bei Stripe",
      "optional": "(optional)"
    },
    "path": {
      "app": {
        "step1": "Node.js 22 oder neuer installieren",
        "step2": "Die Stripe CLI installieren",
        "title": "Mit Ihrer eigenen Stripe App (so empfiehlt es Stripe)",
        "desc": "Sie laden einmal eine kleine App in Ihr eigenes Konto bei Stripe hoch, mit dem Kommandozeilenwerkzeug von Stripe. Sie erstellt einen Schlüssel mit genau dem Zugriff unten.",
        "download": "App-Vorlage herunterladen",
        "note": "Einmal in Ihrem Testkonto und einmal in Ihrem Live-Konto hochladen.",
        "create": "Führen Sie {command} aus und beantworten Sie seine Fragen beliebig",
        "copy": "Kopieren Sie {file} aus der heruntergeladenen Vorlage in den Ordner {folder} und ersetzen Sie die Datei dort",
        "upload": "Führen Sie {first} aus, dann {second}",
        "install": "Installieren Sie die App im Dashboard von Stripe, öffnen Sie „View API keys“ und kopieren Sie den Schlüssel, der mit {prefix} beginnt"
      },
      "hand": {
        "step1": "Im Dashboard von Stripe Entwickler → API-Schlüssel öffnen",
        "step2": "„Eingeschränkten Schlüssel erstellen“ wählen",
        "step3": "Ihn Adminium nennen",
        "step4": "Den Zugriff wie in der Liste unten einstellen. Alles andere auf „Kein“ lassen.",
        "step5": "Den Schlüssel erstellen und kopieren",
        "title": "Von Hand im Dashboard von Stripe (ohne Terminal)",
        "desc": "Erstellen Sie selbst einen eingeschränkten Schlüssel mit dem Zugriff unten. Stripe bevorzugt die App, aber so geht es auch."
      }
    },
    "alarm": {
      "refused": "{provider} hat den Schlüssel abgelehnt. Er wurde vielleicht widerrufen oder die App deinstalliert.",
      "permission": "{provider} hat den Schlüssel abgelehnt: Ihm fehlt eine Berechtigung.",
      "paused": "Zahlungen sind angehalten, bis ein funktionierender Schlüssel gespeichert ist.",
      "account": "Das Konto bei {provider} wurde {when} von {from} zu {to} geändert, von {by}.",
      "bank": "Die Bankdaten für Überweisungen wurden {when} geändert, von {by}.",
      "address": "Ihre Zahlungsadresse wurde {when} von {from} zu {to} geändert, von {by}. Ändern Sie die Webhook-Adresse bei Stripe und PayPal.",
      "heading": "Wohin das Geld geht, hat sich geändert",
      "emailed": "Alle, die Zahlungen verwalten, wurden per E-Mail informiert.",
      "gotIt": "Verstanden"
    },
    "stop": {
      "label": "Neue Zahlungen stoppen",
      "desc": "Es starten keine neuen Zahlungen. Adminium behält den Schlüssel, um laufende Zahlungen abzuschließen und Erstattungen zu geben.",
      "confirmTitle": "Neue Zahlungen stoppen?",
      "confirmBody": "Kunden können mit {service} keine Zahlung starten, bis Sie dies wieder ausschalten. Laufende Zahlungen werden trotzdem abgeschlossen, und Erstattungen funktionieren weiter.",
      "cancel": "Weiter Zahlungen annehmen",
      "confirm": "Neue Zahlungen stoppen",
      "badge": "Neue Zahlungen gestoppt"
    },
    "close": "Schließen",
    "checklist": {
      "heading": "Einrichtungs-Checkliste",
      "progress": "{done} von {total} erledigt · Ihr Fortschritt bleibt gespeichert",
      "done": "erledigt"
    },
    "title": "Zahlungen",
    "subtitle": "Nehmen Sie Zahlungen für Rechnungen und andere Datensätze an. Das Geld geht direkt auf Ihr eigenes Konto bei Stripe oder PayPal; Adminium hält es nie.",
    "tab": {
      "setup": "Einrichtung",
      "ways": "Zahlungsarten",
      "payables": "Was bezahlt werden kann",
      "page": "Zahlungsseite",
      "activity": "Aktivität",
      "apps": "Apps",
      "readers": "Kartenlesegeräte"
    },
    "loadFailed": "Zahlungen konnten nicht geladen werden",
    "forbidden": "Um Zahlungen zu sehen, brauchen Sie die Berechtigung „Zahlungen einrichten“ oder „Zahlungsaktivität sehen“.",
    "viewOnly": "Sie können sehen, wie Zahlungen eingerichtet sind, aber nichts ändern.",
    "noServices": "Es ist kein Zahlungsdienst installiert. Installieren Sie Card payments oder Wallet payments unter Add-ons und richten Sie ihn dann hier ein.",
    "ways": {
      "anyCountry": "Jedes Land",
      "anyCurrency": "jede Währung",
      "between": "{min} bis {max}",
      "fromMin": "ab {min}",
      "upToMax": "bis {max}",
      "onlyForLine": "nur für {list}",
      "previewTitle": "Was eine Kundin oder ein Kunde sieht",
      "previewHelp": "Wählen Sie eine Kundschaft, um Ihre Regeln zu prüfen.",
      "country": "Land",
      "currency": "Währung",
      "amount": "Betrag",
      "amountInvalid": "Geben Sie einen Betrag wie 120.00 ein.",
      "previewChecking": "Wird geprüft …",
      "previewNone": "Wer in {country} {amount} für eine Rechnung zahlt, sieht: keine Zahlungsart.",
      "previewSees": "Wer in {country} {amount} für eine Rechnung zahlt, sieht: {list}.",
      "rulesKickerHand": "Regeln · Von Hand",
      "rulesKicker": "Regeln",
      "countries": "Länder",
      "countriesHelp": "Zweistellige Codes wie DE. Keine Angabe bedeutet jedes Land.",
      "removeChip": "{item} entfernen",
      "addCountry": "Land hinzufügen",
      "currencies": "Währungen",
      "currenciesHelp": "Dreistellige Codes wie EUR. Keine Angabe bedeutet jede Währung.",
      "addCurrency": "Währung hinzufügen",
      "smallest": "Kleinster Betrag",
      "none": "Keiner",
      "largest": "Größter Betrag",
      "onlyFor": "Nur für",
      "onlyForHelp": "Lassen Sie alle Felder leer, um es für jeden bezahlbaren Datensatz anzubieten.",
      "countrySource": "Woher das Land kommt",
      "countrySourceNoShop": "Die Länderspalte der Kundschaft. Legen Sie das Land des Geschäfts auf dem Tab „Zahlungsseite“ fest, für Kundschaft ohne Land.",
      "countrySourceShop": "Die Länderspalte der Kundschaft oder, wenn sie leer ist, das Land des Geschäfts ({country}).",
      "cancel": "Abbrechen",
      "saveRules": "Regeln speichern",
      "bankTitle": "Banküberweisung",
      "bankKicker": "Einstellungen · Von Hand",
      "bankEach": "Jede Währung hat ihr eigenes Konto.",
      "removeAccount": "Das {currency}-Konto entfernen",
      "holder": "Kontoinhaber",
      "iban": "IBAN",
      "accountNumber": "Kontonummer",
      "accountNumberHelp": "Nur wenn es keine IBAN gibt.",
      "bic": "BIC",
      "sortCode": "Sort Code",
      "bank": "Bank",
      "bankShown": "Wer in {currency} zahlt, sieht diese Angaben auf der Zahlungsseite.",
      "addAccount": "Konto hinzufügen",
      "note": "Was der Kundschaft gesagt wird",
      "noteHelp": "Zum Beispiel: Geben Sie die Rechnungsnummer als Verwendungszweck an.",
      "bankIncomplete": "Jedes Konto braucht einen Inhaber und eine IBAN oder eine Kontonummer.",
      "saveBank": "Bankdaten speichern",
      "on": "An",
      "off": "Aus",
      "tagHand": "Von Hand",
      "followsCards": "Folgt den Karten: Es kann nicht allein aus einer Zahlung weggelassen werden. Schalten Sie es im Dashboard von Stripe aus.",
      "noAccounts": "Noch kein Bankkonto: Der Kundschaft wird nichts angezeigt, worauf sie zahlen kann.",
      "accounts": "Konten in {list}",
      "editDetails": "Angaben bearbeiten",
      "editRulesOf": "Regeln von {way} bearbeiten",
      "editRules": "Regeln bearbeiten",
      "moveUp": "{way} nach oben",
      "moveDown": "{way} nach unten",
      "remove": "{way} entfernen",
      "from": "Von {provider}",
      "providerNote": "Diese sind in Ihrem Dashboard von {provider} eingeschaltet. {provider} trifft für jede Kundschaft die endgültige Wahl.",
      "addFromProvider": "Die bei {provider} eingeschalteten Zahlungsarten hinzufügen",
      "noneFromProvider": "Noch keine Zahlungsart von {provider} aufgeführt.",
      "onlyShape": "Rechnungen im Rechnungsformat",
      "onlyDocument": "Rechnungen von der Seite „Rechnungen“",
      "emptyTitle": "Noch keine Zahlungsarten.",
      "emptyBody": "Verbinden Sie Stripe oder PayPal unter „Einrichtung“ oder fügen Sie eine Zahlungsart von Hand hinzu.",
      "byHand": "Von Hand",
      "byHandNote": "Zahlungsarten außerhalb von Adminium. Das Team erfasst die Zahlung, wenn sie eingeht.",
      "noManual": "Noch keine Zahlungsart von Hand.",
      "addHand": "Zahlungsart von Hand hinzufügen",
      "choose": "Auswählen …",
      "add": "Hinzufügen"
    },
    "loading": "Wird geladen …",
    "payables": {
      "issue": {
        "table": "Diese Tabelle kann nicht bezahlbar gemacht werden: Sie ist privat, aus dem Schema ausgelassen oder nicht mehr vorhanden.",
        "noColumn": "Die Spalte {column} gibt es in der Tabelle nicht mehr. Wählen Sie eine andere.",
        "notMoney": "{column} enthält keinen Betrag, den Adminium genau zählen kann. Wählen Sie eine Ganzzahl- oder Dezimalspalte.",
        "unit": "Geben Sie an, ob {column} ganze Beträge oder Cent enthält.",
        "decimals": "{column} hat weniger Nachkommastellen, als die Währung braucht. Wählen Sie eine andere Spalte.",
        "currency": "Für die Verbindung ist keine Währung festgelegt. Wählen Sie eine Währungsspalte oder eine feste Währung, oder legen Sie die Währung in den regionalen Einstellungen der Verbindung fest.",
        "unique": "Wählen Sie die Spalte, die für jede Zahlung eindeutig ist.",
        "methodValues": "Geben Sie an, wie jede Zahlungsart in {column} geschrieben wird.",
        "statusChoice": "{column} hat keine Werteliste. Wählen Sie eine Statusspalte mit eigener Liste.",
        "statusWritable": "Adminium darf {column} nicht setzen: Sie ist ein Schlüssel, eine Verknüpfung, wird von Adminium berechnet oder ist persönlich.",
        "statusValue": "{column} hat diesen Wert nicht. Wählen Sie einen aus der Liste.",
        "personal": "{column} ist persönlich und wird auf der Zahlungsseite nie gezeigt.",
        "methodValueUnknown": "{column} hat diesen Wert nicht. Wählen Sie für jede Zahlungsart einen aus der Liste."
      },
      "may": {
        "read": "Sie brauchen die Berechtigung, {table} zu lesen, um sie einzurichten.",
        "update": "Sie brauchen die Berechtigung, {table} zu bearbeiten, um sie einzurichten.",
        "rowLimit": "Sie sehen nur einige Zeilen von {table} und können daher nicht jede Zeile bezahlbar machen.",
        "create": "Sie brauchen die Berechtigung, Zeilen in der Zahlungstabelle anzulegen, um sie einzurichten.",
        "columnLimit": "Sie dürfen nur einige Spalten von {table} lesen oder ändern und können sie daher nicht einrichten."
      },
      "method": {
        "card": "Karten und Wallets",
        "bank": "Lastschriften und Überweisungen",
        "other": "Jede andere Online-Zahlungsart"
      },
      "chooseColumn": "Spalte auswählen",
      "step1": "Wie viel geschuldet wird",
      "step2": "Wie Zahlungen landen",
      "step3": "Was die Zahlungsseite zeigt",
      "setUpTable": "Tabelle einrichten",
      "chooseTableTitle": "Tabelle auswählen",
      "connection": "Verbindung",
      "chooseConnection": "Verbindung auswählen",
      "table": "Tabelle",
      "chooseTable": "Tabelle auswählen",
      "amount": "Betrag",
      "unitQuestion": "Ist 12000 „zwölftausend“ oder „120.00“?",
      "wholeAmounts": "Ganze Beträge",
      "wholeHelp": "12000 ist zwölftausend.",
      "cents": "Cent",
      "centsHelp": "12000 ist einhundertzwanzig.",
      "currency": "Währung",
      "currencyConnection": "Die Währung der Verbindung",
      "currencyColumn": "Aus einer Spalte",
      "currencyFixed": "Immer eine Währung",
      "currencyColumnLabel": "Währungsspalte",
      "currencyCode": "Währungscode",
      "label": "Die Nummer, unter der die Kundschaft ihn kennt",
      "kept": "Adminium verwahrt die Zahlungen",
      "keptHelp": "Adminium erfasst jede Zahlung an ihrer Zeile. Ihre Tabellen bleiben, wie sie sind.",
      "own": "Diese Tabelle hat ihre eigene Zahlungstabelle",
      "ownHelp": "Jede Zahlung wird als Zeile in einer Tabelle Ihrer Wahl geschrieben.",
      "paymentsTable": "Zahlungstabelle",
      "link": "Die Spalte, die den Datensatz nennt",
      "date": "Datum",
      "wayToPay": "Zahlungsart",
      "methodValues": "Wie jede Zahlungsart geschrieben wird",
      "note": "Notiz",
      "voided": "Storno-Kennzeichen",
      "unique": "Eindeutig für jede Zahlung",
      "uniqueHelp": "Adminium nutzt sie, damit eine Zahlung nie doppelt geschrieben wird.",
      "ownUnit": "Die Zahlungstabelle zählt",
      "balance": "Saldo-Spalte von {table}",
      "balanceNeeded": "Eine Tabelle mit eigenen Zahlungen nennt ihren Saldo, sonst würde ein bezahlter Datensatz noch als offen gelten.",
      "optional": "Optional",
      "statusPaid": "Wenn vollständig bezahlt, Status setzen auf",
      "statusColumn": "Statusspalte",
      "statusPaidValue": "Wert, wenn vollständig bezahlt",
      "statusRefunded": "Wenn vollständig erstattet, Status setzen auf",
      "statusNoValues": "Geben Sie dieser Spalte eine Werteliste (im Schema der Tabelle), um sie als Status zu verwenden.",
      "leaveAsIs": "Unverändert lassen",
      "pageFields": "Auf der Zahlungsseite erlaubte Spalten",
      "personal": "Persönlich: wird nie gezeigt",
      "amountShown": "Betrag und Währung werden immer gezeigt.",
      "email": "E-Mail der Kundschaft (zum Senden des Zahlungslinks)",
      "country": "Land der Kundschaft",
      "countryHelp": "Wird von den Regeln unter „Zahlungsarten“ genutzt.",
      "preview": "Vorschau",
      "previewOf": "Drei Zeilen aus {table}",
      "previewSummary": "{count, plural, one {# Problem} other {# Probleme}}",
      "previewWaiting": "Wählen Sie den Betrag, um drei Zeilen zu sehen.",
      "previewIncomplete": "Treffen Sie die Auswahl oben vollständig, um drei Zeilen zu sehen.",
      "becomes": "nach Zahlung wird {column} zu {value}",
      "back": "Zurück",
      "stepOf": "Schritt {step} von 3",
      "next": "Weiter",
      "turnOn": "Zahlungen einschalten",
      "needsSaving": "Muss neu eingerichtet werden",
      "on": "Bezahlbar",
      "paused": "Pausiert",
      "intoOwn": "In die eigene Zahlungstabelle",
      "keptShort": "Adminium verwahrt die Zahlungen",
      "pauseLabel": "Zahlungen für {table}",
      "stop": "Beenden",
      "stopTitle": "Zahlungen für {table} beenden?",
      "stopBody": "Ihre Zeilen können nicht mehr bezahlt werden, und bereits gesendete Zahlungslinks funktionieren nicht mehr. Bereits geleistete Zahlungen bleiben erfasst.",
      "keep": "Bezahlbar lassen",
      "title": "Was bezahlt werden kann",
      "intro": "Kundschaft kann eine Zeile dieser Tabellen über einen Zahlungslink bezahlen.",
      "setUp": "Tabelle einrichten",
      "done": "{table} kann jetzt bezahlt werden.",
      "empty": "Noch keine Tabelle ist bezahlbar. Richten Sie eine ein oder installieren Sie eine App im Rechnungsformat.",
      "canBePaid": "Bezahlbar",
      "actions": "Aktionen",
      "ready": "Bereit",
      "builtOn": "Im Rechnungsformat aufgebaut",
      "needsUpdate": "Im Rechnungsformat aufgebaut. Online-Zahlungen brauchen das Update der App; Zahlungen von Hand funktionieren.",
      "previewHidden": "Zeilen sieht nur, wer diese Tabelle einrichten darf.",
      "fromApp": "Aus {app} · in Apps ein- und ausgeschaltet"
    },
    "page": {
      "logoType": "Das Logo muss ein PNG-, JPEG- oder WebP-Bild sein.",
      "saved": "Zahlungsseite gespeichert",
      "title": "Was die Kundschaft sieht",
      "intro": "Name, Logo und Kontakt auf jeder Zahlungsseite.",
      "shopName": "Name des Geschäfts",
      "shopNameNeeded": "Die Zahlungsseite braucht einen Namen.",
      "logo": "Logo",
      "noLogo": "Noch kein Logo",
      "logoUploaded": "Logo hochgeladen",
      "upload": "Logo hochladen",
      "removeLogo": "Logo entfernen",
      "logoHelp": "PNG, JPEG oder WebP. Quadratisch wirkt am besten.",
      "email": "Kontakt-E-Mail",
      "emailInvalid": "Geben Sie eine Adresse wie hello@example.com ein.",
      "phone": "Kontakttelefon",
      "country": "Land des Geschäfts",
      "countryHelp": "Ein zweistelliger Code wie DE. Die Regeln unter „Zahlungsarten“ nutzen ihn, wenn das Land der Kundschaft unbekannt ist.",
      "countryInvalid": "Geben Sie einen zweistelligen Code wie DE ein.",
      "lines": "Die Rechnungspositionen auf der Zahlungsseite zeigen",
      "providerBranding": "Die Kundschaft sieht auch den Namen und das Logo, die im Dashboard von Stripe eingestellt sind, auf der Seite von Stripe.",
      "logoPending": "Logo hochgeladen. Speichern Sie, um es auf der Zahlungsseite zu verwenden.",
      "where": "Wo die Kundschaft bezahlt",
      "whereStaff": "(Ihre Mitarbeiteradresse)",
      "whereCustomer": "(Ihre Kundenadresse)",
      "whereNote": "Zahlungslinks verwenden immer die Adresse, die Sie hier wählen.",
      "whereNone": "Legen Sie zuerst die öffentliche Adresse dieses Servers fest: Zahlungslinks brauchen eine Adresse, die die Kundschaft erreichen kann.",
      "previewTitle": "Vorschau · Rechnung",
      "previewFrame": "Vorschau der Zahlungsseite",
      "openPreview": "Vollständige Vorschau öffnen",
      "previewNote": "Nur für das Team. Die Vorschau nutzt einen simulierten Zahlungsdienst und bewegt kein Geld.",
      "previewFailed": "Die vollständige Vorschau konnte nicht geöffnet werden. Versuchen Sie es erneut."
    },
    "way": {
      "card": "Karten",
      "sepa": "SEPA-Lastschrift",
      "bankTransfer": "Banküberweisung",
      "cashOnDelivery": "Nachnahme",
      "other": "Eine andere Zahlungsart von Hand",
      "acssDebit": "Vorautorisierte Lastschrift (Kanada)",
      "stripeTransfer": "Banküberweisung (Stripe)",
      "krCard": "Koreanische Karten",
      "crypto": "Krypto"
    },
    "test": {
      "title": "Testzahlung senden",
      "intro": "Öffnet die Zahlungsseite für eine simulierte Rechnung über {amount} in einem neuen Tab.",
      "send": "Testzahlung senden",
      "waitingStripe": "Warten auf die Zahlung auf der Zahlungsseite. Verwenden Sie die Testkarte {card} von Stripe.",
      "waitingPaypal": "Warten auf die Zahlung auf der Zahlungsseite. Eine Testzahlung braucht die Anmeldedaten eines Sandbox-Käuferkontos: Testing tools → Sandbox accounts auf der Entwickler-Website von PayPal.",
      "again": "Zahlungsseite erneut öffnen",
      "took": "{service} hat {amount} abgebucht (Test)",
      "webhook": "der Webhook ist angekommen",
      "noWebhook": "kein Webhook ist angekommen: Die Zahlung wurde durch Nachfragen gefunden",
      "wouldRecord": "das würde erfasst: eine Zahlung über {amount}.",
      "wouldRecordWith": "das würde erfasst: eine Zahlung über {amount}, {paidWith}.",
      "nothingWritten": "In Ihre Tabellen wurde nichts geschrieben.",
      "noWay": "Kunden sehen diesen Dienst erst, wenn unter „Zahlungsarten“ eine Zahlungsart eingeschaltet ist.",
      "openWays": "„Zahlungsarten“ öffnen"
    },
    "activity": {
      "state": {
        "started": "Begonnen",
        "paid": "Bezahlt",
        "waiting": "Wartet auf die Bank",
        "failed": "Nicht durchgegangen",
        "expired": "Abgelaufen",
        "refunded": "Erstattet",
        "refundFailed": "Erstattung fehlgeschlagen",
        "disputed": "Rückbuchung"
      },
      "service": {
        "demo": "Demo-Dienst"
      },
      "way": {
        "card": "Karte",
        "sepa": "SEPA-Lastschrift"
      },
      "noRecord": "ein Datensatz, den es nicht mehr gibt",
      "flag": {
        "notRecorded": "Bei {service} bezahlt, nicht erfasst: {record} · {amount}.",
        "moreThanDue": "Bezahlt, aber mehr als jetzt fällig: {service} hat {taken} für {record} eingezogen.",
        "otherCurrency": "Bezahlt, aber in einer anderen Währung: {service} hat {taken} eingezogen, die Rechnung lautete auf {asked}.",
        "otherCurrencyRecord": "Bezahlt, aber in einer anderen Währung: {service} hat {taken} eingezogen, {record} verlangte {asked}.",
        "amountDiffers": "Bezahlt, aber der Betrag weicht ab: {service} hat {taken} eingezogen, die Rechnung lautete auf {asked}.",
        "amountDiffersRecord": "Bezahlt, aber der Betrag weicht ab: {service} hat {taken} eingezogen, {record} verlangte {asked}.",
        "refundedThereNoRecord": "Im Dashboard von {service} erstattet: {amount}. Erfasst.",
        "refundedThere": "Im Dashboard von {service} erstattet: {amount} für {record}. Erfasst.",
        "refundNotWritten": "{amount} erstattet, aber noch nicht in {record} erfasst. Es wird von selbst erneut versucht.",
        "refundRecordGone": "{amount} erstattet, aber die erstattete Zahlung ist nicht mehr in {record}. Nichts wurde erfasst.",
        "refundPastPaid": "Die Erstattungen für {record} liegen jetzt über dem Gezahlten. Der Datensatz zeigt das Gezahlte als erstattet, nicht mehr.",
        "refundOtherCurrency": "{amount} bei {service} erstattet, in einer anderen Währung als {record} bezahlt wurde. Im Datensatz wurde nichts erfasst.",
        "voided": "Bezahlt, nachdem die Rechnung storniert wurde: {record} · {amount}.",
        "voidedRecord": "Bezahlt, nachdem der Datensatz entfernt oder storniert wurde: {record} · {amount}.",
        "modeMismatch": "Nicht übernommen: {service} hat für {record} · {amount} im anderen Modus (Test oder Live) geantwortet. Es wurde nichts erfasst.",
        "paidTwice": "Doppelt bezahlt: Eine Zahlung für {record} · {amount} kam an, während eine andere unterwegs war. Beide sind erfasst.",
        "waitingLong": "Wartet seit {days} Tagen auf die Bank: {record} · {amount}.",
        "waitingLongWay": "Wartet seit {days} Tagen auf die Bank: {record} · {amount} ({way}).",
        "statusRefused": "Bezahlt und erfasst, aber {record} wurde nicht auf bezahlt gesetzt: {reason} Setzen Sie den Status in der App oder erstatten Sie die Zahlung.",
        "recordChanged": "Eine erfasste Zahlung hat sich geändert: {record} · {amount} ist nicht mehr so erfasst wie zuvor.",
        "disputed": "Rückbuchung: {record} · {amount}. Beantworten Sie sie im Dashboard von {service}.",
        "disputeLost": "Rückbuchung verloren: {amount} ging bei {record} an die Kundschaft zurück. Als Erstattung erfasst.",
        "refundOwed": "Erstattung offen: {record} · {amount} wurde storniert, und die Erstattung startete nicht von selbst. Erstatten Sie den Betrag oder markieren Sie ihn als geprüft."
      },
      "why": {
        "alreadyPaid": "Die Rechnung war bereits vollständig bezahlt.",
        "alreadyPaidRecord": "Der Datensatz war bereits vollständig bezahlt.",
        "notTaken": "{service} hat nicht gesagt, welcher Betrag eingezogen wurde.",
        "notSent": "Die Rechnung war noch nicht versendet.",
        "refused": "Ihre Tabelle hat die Zahlung nicht angenommen."
      },
      "story": {
        "refundThere": "Im Dashboard von {service} erstattet: {amount}",
        "refundDispute": "Rückbuchung verloren — {amount} gingen an den Kunden zurück",
        "refundStarted": "Erstattung über {amount} begonnen",
        "refunded": "{service} meldet: erstattet",
        "refundFailed": "{service} meldet: Erstattung fehlgeschlagen",
        "refundApplied": "Der Saldo des Datensatzes folgt ihr",
        "startedFor": "Begonnen über {amount}",
        "started": "Begonnen",
        "onPayPage": "Wartet darauf, dass die Kundin oder der Kunde auf der Seite von {service} abschließt",
        "waiting": "{service} meldet: wartet auf die Bank",
        "failed": "{service} meldet: nicht durchgegangen",
        "nothingTaken": "Es wurde nichts eingezogen",
        "expired": "Der Checkout bei {service} ist abgelaufen, bevor bezahlt wurde",
        "left": "Die Kundin oder der Kunde hat die Seite von {service} verlassen",
        "abandoned": "Der Checkout wurde nie geöffnet",
        "paidAmount": "{service} meldet: {amount} bezahlt",
        "paid": "{service} meldet: bezahlt",
        "recorded": "Erfasst",
        "notRecorded": "Nicht erfasst: muss angesehen werden",
        "disputed": "Rückbuchung vom Karteninhaber eröffnet",
        "disputeAnswer": "Beantworten Sie sie im Dashboard von {service}",
        "disputeClosed": "Die Rückbuchung ist abgeschlossen. Das Ergebnis steht im Dashboard von {service}.",
        "disputeWon": "Die Rückbuchung wurde gewonnen.",
        "disputeLost": "Die Rückbuchung wurde verloren: Das Geld ging an die Kundschaft zurück.",
        "refundDisputeWon": "Rückbuchung gewonnen — {amount} kamen zurück",
        "refundAuto": "Nach einer kostenlosen Stornierung von selbst erstattet: {amount}",
        "refundInApp": "Erstattung von {amount} aus der eigenen Erstattung der App gestartet"
      },
      "checkedBy": "Geprüft von {name}",
      "someone": "jemandem",
      "checkedByNote": "Geprüft von {name} · {note}",
      "checkedByYou": "Von Ihnen geprüft",
      "checkedByYouNote": "Von Ihnen geprüft · {note}",
      "markChecked": "Als geprüft markieren",
      "toast": {
        "checked": "Als geprüft markiert",
        "copied": "Kopiert",
        "copyFailed": "Kopieren nicht möglich. Markieren Sie den Text und kopieren Sie ihn.",
        "downloaded": "{file} heruntergeladen",
        "exportFailed": "Export nicht möglich. Versuchen Sie es erneut.",
        "refundRequested": "Erstattung von {amount} angefordert.",
        "refundFailed": "Die Erstattung von {amount} ist fehlgeschlagen: {reason}"
      },
      "cancel": "Abbrechen",
      "noteRequired": "Notiz (erforderlich)",
      "note": "Notiz",
      "noteHelp": "Die Notiz bleibt an dieser Zeile, für alle, die die Aktivität sehen können.",
      "notePlaceholder": "Was haben Sie geprüft?",
      "noteNeeded": "Schreiben Sie, was Sie geprüft haben.",
      "needsLook": "Muss angesehen werden",
      "nothingNeedsLook": "Nichts muss angesehen werden.",
      "silentNever": "Von {service} ist noch kein Webhook angekommen. Adminium hat eine Zahlung gefunden, indem es bei {service} nachgefragt hat.",
      "silent": "Seit {hours, plural, one {# Stunde} other {# Stunden}} kein Webhook von {service}. Adminium hat eine Zahlung gefunden, indem es bei {service} nachgefragt hat.",
      "openSetup": "Einrichtung öffnen",
      "loadFailed": "Zahlungen konnten nicht geladen werden",
      "tryAgain": "Erneut versuchen",
      "refundOf": "Erstattung",
      "id": {
        "attempt": "Versuchs-ID",
        "checkout": "Checkout-ID bei {service}",
        "payment": "Zahlungs-ID bei {service}",
        "refund": "Erstattungs-ID bei {service}"
      },
      "payment": "Zahlung",
      "close": "Schließen",
      "col": {
        "way": "Zahlungsweg",
        "service": "Dienst",
        "record": "Datensatz",
        "when": "Wann",
        "what": "Was",
        "amount": "Betrag",
        "state": "Status",
        "mode": "Test oder Live"
      },
      "whatHappened": "Was passiert ist",
      "ids": "IDs",
      "copyId": "{label} kopieren",
      "all": "Alle Aktivitäten",
      "allSub": "Zahlungsversuche, Zahlungen und Erstattungen",
      "filter": {
        "state": "Status",
        "allStates": "Alle Status",
        "service": "Dienst",
        "allServices": "Alle Dienste",
        "way": "Zahlungsweg",
        "allWays": "Alle Wege",
        "mode": "Test / Live",
        "allModes": "Test und Live",
        "from": "Von",
        "to": "Bis"
      },
      "export": "CSV exportieren",
      "loading": "Zahlungen werden geladen",
      "noMatch": "Keine Zahlungen passen zu diesen Filtern.",
      "clearFilters": "Filter zurücksetzen",
      "emptyTitle": "Noch keine Zahlungen.",
      "emptyBody": "Wenn Kundinnen und Kunden bezahlen, erscheinen die Zahlungen hier.",
      "older": "Ältere Zahlungen laden",
      "viewOnly": "Sie können Zahlungen ansehen. Bitten Sie jemanden, der Zahlungen verwaltet, zu handeln.",
      "countLabel": "{count, plural, one {# muss angesehen werden} other {# müssen angesehen werden}}",
      "refundAmount": "{amount} erstatten",
      "refund": "Erstatten"
    },
    "live": {
      "ready": "Der Live-Schlüssel funktioniert",
      "readyBody": "Mit Live-Zahlungen zahlen Kunden echt. Jeder Testlink funktioniert dann nicht mehr.",
      "on": "Live ist an",
      "firstPayment": "Erste Live-Zahlung eingegangen {when}",
      "unproven": "Live ist an, aber der Webhook ist noch nicht bestätigt.",
      "unprovenBody": "Adminium fragt bei {provider} häufiger nach, bis das erste Live-Ereignis ankommt.",
      "turnOff": "Live-Zahlungen ausschalten",
      "turnOn": "Live-Zahlungen einschalten",
      "confirmTitle": "Echte Zahlungen einschalten?",
      "confirmBody": "Kunden zahlen dann echtes Geld über {provider}. Jeder Testlink funktioniert nicht mehr, und noch offene Testzahlungsseiten werden beendet."
    },
    "disconnect": {
      "title": "{provider} trennen?",
      "waiting": "{count, plural, one {# Zahlung wartet} other {# Zahlungen warten}} noch auf die Bank",
      "refundable": "{count, plural, one {# Zahlung kann} other {# Zahlungen können}} noch erstattet werden",
      "choice": "Was soll geschehen",
      "stop": "Neue Zahlungen stoppen",
      "stopBody": "Es beginnen keine neuen Zahlungen. Adminium behält den Schlüssel, um wartende Zahlungen abzuschließen und Erstattungen zu geben.",
      "remove": "Schlüssel entfernen",
      "removeBody": "Löscht die Schlüssel für {provider} von diesem Server. Adminium kann dann keine Zahlungen mehr abschließen und keine Erstattungen geben.",
      "removeWaiting": "{count, plural, one {# Zahlung wartet} other {# Zahlungen warten}} noch auf die Bank. Die Schlüssel trotzdem entfernen? Sie müssen dann von Hand abgeschlossen werden.",
      "settle": "Ja, Schlüssel entfernen und {count, plural, one {die # Zahlung} other {die # Zahlungen}} von Hand abschließen",
      "roll": "Das Entfernen hier sperrt den Schlüssel bei {provider} nicht. Erneuern Sie den Schlüssel zur Sicherheit im Dashboard von {provider}.",
      "cancel": "Abbrechen",
      "typeName": "Geben Sie zur Bestätigung {provider} ein"
    },
    "menu": {
      "check": "Schlüssel erneut prüfen",
      "disconnect": "Trennen …"
    },
    "clock": {
      "title": "Die Uhr dieses Servers weicht {seconds} Sekunden von der Uhr von {provider} ab.",
      "body": "Stellen Sie die Serverzeit automatisch ein (NTP). Ab fünf Minuten werden Zahlungsnachrichten von {provider} abgelehnt."
    },
    "menuLabel": "Mehr zu {service}",
    "apps": {
      "title": "Apps, die Zahlungen annehmen können",
      "sub": "Jede installierte App, die Kunden um eine Zahlung bitten kann. Zahlungen bleiben aus, bis Sie sie einschalten.",
      "line": "Kunden bezahlen: {tables}",
      "needsUpdate": "Aktualisieren Sie die App, um wieder Zahlungen anzunehmen.",
      "connectFirst": "Verbinden Sie zuerst einen Zahlungsdienst",
      "canTake": "Kann Zahlungen annehmen",
      "on": "An",
      "off": "Aus",
      "confirmTitle": "Zahlungen für {app} einschalten?",
      "confirmBody": "{app} bittet seine Kunden, online zu bezahlen, über die Zahlungsdienste, die Sie verbunden haben. Sie können es jederzeit ausschalten.",
      "cancel": "Abbrechen",
      "switchOn": "Einschalten",
      "toastOn": "Zahlungen sind für {app} an.",
      "toastOff": "Zahlungen sind für {app} aus.",
      "empty": "Noch keine installierte App nimmt Zahlungen an.",
      "viewOnly": "Sie können Zahlungen ansehen. Bitten Sie jemanden, der Zahlungen verwaltet, zu handeln.",
      "tryAsCustomer": "{app} als Kunde ausprobieren"
    },
    "publicPaused": {
      "title": "Zahlungen aus Ihren Apps sind bis {time} pausiert",
      "body": "Innerhalb einer Stunde wurden Karten von vielen Adressen abgelehnt. Das sieht danach aus, dass jemand gestohlene Karten testet. Ihre Apps bieten bis dahin ihre anderen Zahlungswege an; Zahlungslinks, die Sie senden, funktionieren weiter.",
      "resume": "Jetzt fortsetzen"
    },
    "rehearsal": {
      "title": "TEST · Probelauf bis {time}",
      "body": "Bestellungen, die Sie in Ihren Apps anlegen, sind Beispieldaten, und Sie bezahlen sie mit Testzahlungen. Ihre E-Mails gehen an Sie. Beispieldaten entfernen nimmt alles wieder weg.",
      "stop": "Probelauf beenden"
    },
    "readers": {
      "pairTitle": "Kartenlesegerät koppeln",
      "service": "Dienst",
      "mode": "Modus",
      "test": "Test",
      "live": "Live",
      "name": "Name",
      "namePh": "Vordere Theke",
      "location": "Standort",
      "enterCode": "Geben Sie den Code ein, den das Lesegerät anzeigt",
      "showCode": "Geben Sie diesen Code am Lesegerät ein und drücken Sie dann Fertig: {code}",
      "waiting": "Das Lesegerät hat den Code noch nicht übernommen.",
      "next": "Weiter",
      "done": "Fertig",
      "lastSeen": "Zuletzt gesehen {when}",
      "online": "Online",
      "offline": "Offline",
      "unpair": "Entkoppeln",
      "viewOnly": "Zum Koppeln von Kartenlesegeräten brauchen Sie die Berechtigung „Zahlungen einrichten“.",
      "title": "Kartenlesegeräte",
      "sub": "Lesegeräte an Ihrer Theke. Jede Kasse wählt ihr Lesegerät in ihren eigenen Einstellungen.",
      "pair": "Lesegerät koppeln",
      "empty": "Noch kein Kartenlesegerät gekoppelt."
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, one {Ein Dokument wartet auf ein Add-on-Update} other {# Dokumente warten auf ein Add-on-Update}}",
      "item": "{document}: {addOn} erstellt es noch nicht. Es wird erstellt, sobald {addOn} aktualisiert ist."
    }
  },
  "privacy": {
    "erasedPerson": "Gelöschte Person",
    "notice": {
      "httpsOnly": "Verwenden Sie eine Adresse, die mit https beginnt, zum Beispiel https://www.example.com/privacy.",
      "loadFailed": "Die Datenschutzeinstellungen konnten nicht geladen werden. Versuchen Sie es erneut.",
      "saved": "Gespeichert",
      "saveFailed": "Der Datenschutzhinweis wurde nicht gespeichert. Versuchen Sie es erneut.",
      "unset": "Legen Sie beides fest: Es wird auf jedem Formular, im Chat und im Cookie-Banner angezeigt, sobald es diese gibt.",
      "heading": "Datenschutzhinweis",
      "name": "Name des Unternehmens",
      "namePlaceholder": "Der rechtliche Name Ihres Unternehmens",
      "url": "Adresse des Datenschutzhinweises",
      "help": "Wird auf jedem Formular, im Chat und im Cookie-Banner angezeigt.",
      "save": "Speichern",
      "dpo": "Kontakt für Datenschutz (optional)",
      "dpoPlaceholder": "datenschutz@ihre-firma.de",
      "dpoHelp": "An wen sich Personen wegen ihrer Daten wenden, etwa Ihre Datenschutzbeauftragte oder Ihr Datenschutzbeauftragter. Genannt in der E-Mail, die einer gefundenen Person sagt, woher ihre Daten stammen.",
      "dpoError": "Verwenden Sie eine E-Mail-Adresse, etwa privacy@example.com.",
      "peopleFoundHeading": "Ihr Datenschutzhinweis muss außerdem nennen",
      "peopleFoundSources": "{addOn} bewahrt geschäftliche Daten von Personen auf. Nennen Sie, woher sie stammen:",
      "peopleFoundWebsite": "Die eigene Website des Unternehmens",
      "peopleFoundRecipients": "Und wer erhält, wonach gesucht wird: {hosts}"
    },
    "person": {
      "locked": "Dieser Server kann seine Adressschlüssel nicht lesen (sein Geheimnis wurde geändert), daher kann niemand gefunden oder gelöscht werden. Fragen Sie die Person, die diesen Server betreibt.",
      "staffAddress": "Diese Adresse gehört zu einem Mitarbeiterkonto hier. Nur wer den Datenschutz für den ganzen Server verwaltet, kann sie nachschlagen oder löschen.",
      "copyOf": "{label} (Kopien davon)",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "Verlauf der Einwilligung",
        "stopList": "Liste „Keine E-Mails“",
        "campaignMail": "Kampagnen-E-Mails",
        "campaignFailures": "Fehlgeschlagene Kampagnen-Sendungen",
        "documents": "Dokumente",
        "invoices": "Rechnungen",
        "payments": "Zahlungen",
        "paymentEvents": "Nachrichten der Zahlungsdienste",
        "automationRuns": "Regelläufe",
        "notifications": "Benachrichtigungen an Mitarbeitende",
        "files": "Dateien an ihren Zeilen",
        "appRows": "Zeilen in einer App",
        "answers": "Formularantworten",
        "invitations": "Umfrageeinladungen",
        "answerFiles": "Mit Formularantworten gesendete Dateien",
        "reviews": "Bewertungen"
      },
      "onList": "ja",
      "rows": "{count, plural, one {# Zeile} other {# Zeilen}}",
      "entries": "{count, plural, one {# Eintrag} other {# Einträge}}",
      "group": {
        "gave": "Was sie Ihnen gegeben haben",
        "agreed": "Wozu sie zugestimmt oder worum sie gebeten haben",
        "held": "Was das Unternehmen über sie aufbewahrt"
      },
      "notAddress": "Das ist keine E-Mail-Adresse. Geben Sie eine wie name@firma.com ein.",
      "findFailed": "Die Suche wurde nicht beendet. Versuchen Sie es erneut.",
      "downloadQueued": "Der Download wird erstellt. Er erscheint unter „Downloads“, sobald er bereit ist.",
      "downloadFailed": "Der Download konnte nicht angefordert werden. Versuchen Sie es erneut.",
      "q": "E-Mail-Adresse",
      "find": "Suchen",
      "done": "Gelöscht. Im Audit-Log gespeichert.",
      "filesFailed": "{count, plural, one {# Datei konnte nicht aus dem Speicher gelöscht werden. Löschen Sie erneut, um es noch einmal zu versuchen.} other {# Dateien konnten nicht aus dem Speicher gelöscht werden. Löschen Sie erneut, um es noch einmal zu versuchen.}}",
      "none": "Zu dieser Adresse gibt es hier nichts.",
      "noneSub": "Prüfen Sie die Schreibweise oder versuchen Sie eine andere Adresse, die diese Person verwendet hat.",
      "audit": "Audit-Log öffnen",
      "nameAt": "{name} · {company}",
      "openLabel": "{what} öffnen",
      "open": "Öffnen",
      "download": "Alles herunterladen",
      "downloadSub": "Eine .zip-Datei mit JSON- und CSV-Dateien.",
      "erase": "Löschen…",
      "answers": "{count, plural, one {# Antwort} other {# Antworten}}",
      "invitations": "{count, plural, one {# Einladung} other {# Einladungen}}",
      "files": "{count, plural, one {# Datei} other {# Dateien}}",
      "chats": "{count, plural, one {# Unterhaltung} other {# Unterhaltungen}}",
      "chatMessages": "{count, plural, one {# Nachricht} other {# Nachrichten}}",
      "reviews": "{count, plural, one {# Bewertung} other {# Bewertungen}}"
    },
    "erase": {
      "goes": {
        "people": "{count, plural, one {# Zeile} other {# Zeilen}} in {label}",
        "copy": "{count, plural, one {# Kopie} other {# Kopien}} in {label}",
        "outbox": "{count, plural, one {# E-Mail} other {# E-Mails}} in {label}",
        "consent": "{count, plural, one {# Einwilligungseintrag} other {# Einwilligungseinträge}}",
        "campaignMail": "{count, plural, one {# Kampagnen-E-Mail} other {# Kampagnen-E-Mails}}",
        "files": "{count, plural, one {# Datei} other {# Dateien}}",
        "answers": "{count, plural, one {# Formularantwort} other {# Formularantworten}} in {label}",
        "invitations": "{count, plural, one {# Umfrageeinladung} other {# Umfrageeinladungen}} in {label}, ohne ihre Adresse aufbewahrt",
        "answerFiles": "{count, plural, one {# Datei} other {# Dateien}} aus Formularantworten in {label}",
        "chats": "{count, plural, one {# Chat-Unterhaltung} other {# Chat-Unterhaltungen}} in {label}, mit ihren Nachrichten",
        "foundPeople": "{count, plural, one {# Eintrag} other {# Einträge}} darüber, wo die Person gefunden wurde, in {label}, mit den E-Mails, die es ihr sagten",
        "reviews": "{count, plural, one {# Bewertung} other {# Bewertungen}} in {label}, behalten ohne ihren Namen"
      },
      "stays": {
        "forGood": "Dauerhaft aufbewahrt.",
        "days": "{count, plural, one {# Tag aufbewahrt.} other {# Tage aufbewahrt.}}",
        "doNotEmail": "Ihre Adresse bleibt als Code auf der Liste „Keine E-Mails“, damit sie nie wieder angeschrieben werden.",
        "lawHealth": "{count, plural, one {# Zeile} other {# Zeilen}} in {label}, weil das Gesundheitsrecht sie verlangt.",
        "lawContract": "{count, plural, one {# Zeile} other {# Zeilen}} in {label}, weil ein Vertrag sie verlangt.",
        "lawSafety": "{count, plural, one {# Zeile} other {# Zeilen}} in {label}, weil das Sicherheitsrecht sie verlangt.",
        "lawTax": "{count, plural, one {# Zeile} other {# Zeilen}} in {label}, weil das Steuerrecht sie verlangt.",
        "documents": "{count, plural, one {# Dokument, so wie es versandt wurde.} other {# Dokumente, so wie sie versandt wurden.}}",
        "invoices": "{count, plural, one {# Rechnung, weil das Steuerrecht sie verlangt.} other {# Rechnungen, weil das Steuerrecht sie verlangt.}}",
        "payments": "{count, plural, one {# Zahlungsdatensatz.} other {# Zahlungsdatensätze.}}",
        "paymentEvents": "{count, plural, one {# Nachricht eines Zahlungsdienstes.} other {# Nachrichten der Zahlungsdienste.}}",
        "automationRuns": "{count, plural, one {# Regellauf im Verlauf der Regeln.} other {# Regelläufe im Verlauf der Regeln.}}",
        "notifications": "{count, plural, one {# Benachrichtigung an Mitarbeitende.} other {# Benachrichtigungen an Mitarbeitende.}}",
        "campaignFailures": "{count, plural, one {# fehlgeschlagene Kampagnen-Sendung, aufbewahrt mit dem Sendeprotokoll der Kampagne.} other {# fehlgeschlagene Kampagnen-Sendungen, aufbewahrt mit dem Sendeprotokoll der Kampagne.}}",
        "exports": "Datenexporte, die Mitarbeitende aus einer Tabelle erstellt haben, können sie enthalten, bis jeder abläuft."
      },
      "mismatch": "Das ist nicht dieselbe Adresse. Geben Sie sie erneut ein.",
      "failed": "Die Löschung wurde nicht beendet. Löschen Sie erneut, um sie abzuschließen: Was schon erledigt ist, bleibt erledigt.",
      "title": "Alles über diese Person löschen?",
      "cancel": "Abbrechen",
      "previewFailed": "Was eine Löschung bewirken würde, konnte nicht ermittelt werden. Schließen Sie dies und versuchen Sie es erneut.",
      "loading": "Es wird ermittelt, was gelöscht wird…",
      "goesLabel": "Was gelöscht wird",
      "nothingGoes": "Nichts in den Tabellen der Apps oder in der Post: nur, was unter „Was bleibt“ steht.",
      "staysLabel": "Was bleibt",
      "leftLabel": "Bleibt, wie es ist",
      "leftSub": "Diese Spalten können nicht geleert werden, ihr Inhalt bleibt:",
      "leftRows": "{count, plural, one {# Zeile} other {# Zeilen}}",
      "confirm": "Geben Sie zur Bestätigung die Adresse ein",
      "eraseForGood": "Endgültig löschen"
    },
    "title": "Datenschutz & öffentliche Seiten",
    "tab": {
      "notice": "Datenschutzhinweis",
      "person": "Daten einer Person",
      "keeping": "Wie lange wir etwas aufbewahren"
    },
    "keeping": {
      "consentHistory": "Verlauf der Einwilligung",
      "untilErased": "Aufbewahrt, bis die Person gelöscht wird",
      "consentWhy": "Aufbewahrt, weil er belegt, wozu eine Person zugestimmt oder worum sie gebeten hat",
      "doNotEmail": "Liste „Keine E-Mails“",
      "forGood": "Dauerhaft aufbewahrt",
      "doNotEmailWhy": "Nach der Löschung als Code aufbewahrt, damit die Person nie wieder angeschrieben wird",
      "loadFailed": "Wie lange etwas aufbewahrt wird, konnte nicht geladen werden. Versuchen Sie es erneut.",
      "heading": "Wie lange wir etwas aufbewahren",
      "sub": "Danach wird jeder Eintrag gelöscht.",
      "what": "Was",
      "keptFor": "Aufbewahrt für",
      "answers": "Formularantworten — {addOn}",
      "answersMonths": "{count, plural, one {# Monat aufbewahrt} other {# Monate aufbewahrt}}",
      "answersUntilRemoved": "Aufbewahrt, bis jemand sie entfernt",
      "answersWhy": "Festgelegt in den Einstellungen von {addOn}. Ältere Antworten werden jede Nacht gelöscht.",
      "chatConversations": "Chat-Unterhaltungen — {addOn}",
      "chatMonths": "{count, plural, one {# Monat aufbewahrt} other {# Monate aufbewahrt}}",
      "chatUntilRemoved": "Aufbewahrt, bis jemand sie entfernt",
      "chatWhy": "Festgelegt in den Einstellungen von {addOn}. Ältere Unterhaltungen werden jede Nacht mit ihren Nachrichten gelöscht.",
      "views": "Aufrufzahlen",
      "viewsWhy": "Aufrufe Ihrer Landingpages und Formulare, pro Tag. Ältere Tage werden jede Nacht gelöscht.",
      "visits": "Seiten, die ein Besucher sah",
      "visitsWhy": "Bei „Pro Besucher“ die Seiten, die ein Besucher sah. Ältere Besuche werden jede Nacht gelöscht, und alle mit der Person.",
      "viewsMonths": "{count, plural, one {# Monat} other {# Monate}}",
      "viewsKeptFor": "Aufbewahrt für: {what}",
      "viewsSave": "Speichern",
      "viewsSaved": "Gespeichert",
      "viewsSaveFailed": "Die Aufbewahrungsdauer wurde nicht gespeichert. Versuchen Sie es erneut.",
      "foundPeople": "Gefundene Personen — {addOn}",
      "foundPeopleYears": "{count, plural, one {# Jahr aufbewahrt} other {# Jahre aufbewahrt}}",
      "foundPeopleWhy": "Festgelegt in den Einstellungen von {addOn}, ab dem Fund oder ab dem Tag, an dem die Person zuletzt geschrieben hat. Wer bis zu seinem Stichtag nicht erfahren hat, woher seine Daten stammen, wird dann gelöscht."
    },
    "downloads": {
      "processing": "Wird erstellt…",
      "ready": "Bereit",
      "failed": "Fehlgeschlagen",
      "expired": "Abgelaufen",
      "heading": "Downloads",
      "sub": "Nur Sie können diese herunterladen. Jeder wird gelöscht, wenn er abläuft.",
      "asked": "Angefordert {when}",
      "until": "Bis {when}",
      "getLabel": "Die am {when} angeforderte Datei herunterladen",
      "get": "Herunterladen"
    },
    "hub": {
      "heading": "Datenschutz & öffentliche Seiten",
      "body": "Ihr Datenschutzhinweis, die Daten einer Person und wie lange etwas aufbewahrt wird.",
      "cta": "Datenschutz öffnen"
    },
    "websites": {
      "tab": "Ihre Websites",
      "listHeading": "Websites, die Ihre Formulare und den Chat zeigen dürfen",
      "addedBy": "Hinzugefügt von {name} · {date}",
      "addedOn": "Hinzugefügt am {date}",
      "remove": "Entfernen",
      "removeLabel": "{url} entfernen",
      "removed": "{url} entfernt",
      "removeFailed": "{url} wurde nicht entfernt. Versuchen Sie es erneut.",
      "none": "Noch keine. Ein Formular erscheint auf einer anderen Website erst, wenn diese Website auf dieser Liste steht.",
      "addLabel": "Website hinzufügen",
      "addHelp": "Eine Website pro Zeile, beginnend mit https://.",
      "add": "Hinzufügen",
      "added": "Hinzugefügt",
      "addFailed": "Die Websites wurden nicht hinzugefügt. Versuchen Sie es erneut.",
      "line": {
        "onePerLine": "Eine Website pro Zeile, kein *",
        "https": "Verwenden Sie https://",
        "address": "Keine Website-Adresse",
        "path": "Nur die Adresse, kein Pfad",
        "self": "Das ist die Adresse dieses Servers",
        "listed": "Steht schon auf der Liste",
        "ok": "Bereit zum Hinzufügen"
      },
      "tooMany": "Die Liste fasst höchstens {max} Websites. Entfernen Sie zuerst eine.",
      "note": "Eine aufgeführte Website kann Ihre Formulare und den Chat in einem Rahmen zeigen. Auf Ihre Daten hat sie nie Zugriff.",
      "embedHeading": "Auf Ihre Website setzen",
      "copy": "Kopieren",
      "copied": "Kopiert",
      "copyLabel": "Die Ladezeile kopieren",
      "embedLine": "Fügen Sie dann ein Formular oder den Chat dort ein, wo Sie ihn haben möchten. Jedes Formular hat im Tab „Teilen“ seine eigene Zeile.",
      "loadFailed": "Die Websites konnten nicht geladen werden. Versuchen Sie es erneut.",
      "reach": {
        "heading": "Können Besucher Ihre öffentlichen Seiten erreichen?",
        "checked": "Geprüft {when}",
        "ok": "Besucher können {origin} erreichen",
        "badge": {
          "reachable": "Erreichbar",
          "proxy": "Proxy-Einstellung",
          "noAddress": "Keine Adresse"
        },
        "proxy": "Dieser Server steht hinter einem Proxy, der die Adressen der Besucher verbirgt, daher können Limits für Formulare nicht greifen. Setzen Sie {setting}.",
        "ask": "Bitten Sie die Person, die diesen Server betreibt, es zu setzen und ihn neu zu starten.",
        "noAddress": "Dieser Server hat keine öffentliche https-Adresse. Formulare, Chat und Abmeldelinks brauchen eine.",
        "address": "Öffentliche Adresse dieses Servers:",
        "notSet": "(nicht gesetzt)",
        "setIt": "Festlegen",
        "checkAgain": "Erneut prüfen",
        "loadFailed": "Ob Besucher diesen Server erreichen, konnte nicht geprüft werden. Versuchen Sie es erneut."
      }
    },
    "reach": {
      "proxyUnchecked": "Wenn Besucher diesen Server über einen Proxy oder einen Load Balancer erreichen, sehen sie „nicht verfügbar“, bis der Server angewiesen wird, ihm zu vertrauen. Die Anleitung Ihres Hosters erklärt, wie das geht."
    },
    "counting": {
      "tab": "Besucherzählung",
      "loadFailed": "Die Besucherzählung konnte nicht geladen werden. Versuchen Sie es erneut.",
      "heading": "Wie Besucher gezählt werden",
      "sub": "Auf Ihren Landingpages und Formularen. Der Chat wird nicht gezählt.",
      "offTitle": "Aus",
      "offDesc": "Es wird nichts gezählt.",
      "countsTitle": "Nur Zahlen",
      "countsDesc": "Wie oft jede Seite und jeder Schritt angesehen wurde. Kein Cookie, kein Banner. Das sind Aufrufe, keine Personen; bekannte Bots werden nicht mitgezählt.",
      "visitorTitle": "Pro Besucher",
      "visitorDesc": "Merkt sich, welche Ihrer Seiten ein Besucher angesehen hat, und ordnet das ihm zu, wenn er ein Formular sendet. Fragt zuerst mit einem Banner; vor seinem Ja wird nichts gespeichert.",
      "default": "Standard",
      "needsNotice": "Legen Sie zuerst Ihre Datenschutzerklärung fest: Das Banner verlinkt darauf.",
      "setNotice": "Datenschutzerklärung festlegen",
      "since": "Die Zählung begann am {date}.",
      "offNow": "Die Zählung ist aus. Was gezählt wurde, bleibt bis zum Ende seiner Frist.",
      "keptCounts": "Aufbewahrt: Aufrufzahlen {counts, plural, one {# Monat} other {# Monate}}.",
      "keptVisitor": "Aufbewahrt: Aufrufzahlen {counts, plural, one {# Monat} other {# Monate}}; die Seiten eines Besuchers {visits, plural, one {# Monat} other {# Monate}}; gelöscht mit der Person.",
      "bannerHeading": "Das Banner",
      "bannerSub": "Wird auf Ihren Landingpages und Formularseiten gezeigt, bevor etwas über einen Besucher gespeichert wird.",
      "languageButton": "Sprache: {name}",
      "languages": "Sprachvarianten",
      "editingNow": "Wird bearbeitet",
      "ownWords": "Ihr Text",
      "defaultWords": "Standardtext",
      "fieldTitle": "Titel",
      "fieldMessage": "Nachricht",
      "fieldYes": "Ja-Schaltfläche",
      "fieldNo": "Nein-Schaltfläche",
      "equal": "Beide Schaltflächen sehen gleich aus, damit Nein so leicht ist wie Ja.",
      "preview": "Vorschau",
      "previewLabel": "Vorschau des Banners",
      "previewTag": "Formularseite",
      "privacyNotice": "Datenschutzerklärung",
      "save": "Speichern",
      "saved": "Gespeichert",
      "saveFailed": "Das konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "cancel": "Abbrechen",
      "downTitle": "Zählung pro Besucher beenden?",
      "downBody": "{count, plural, one {Dadurch wird der Seitenverlauf von # Besucher jetzt gelöscht.} other {Dadurch wird der Seitenverlauf von # Besuchern jetzt gelöscht.}}",
      "downConfirm": "Löschen und speichern",
      "downDone": "{count, plural, one {Gespeichert. Der Seitenverlauf von # Besucher wurde gelöscht.} other {Gespeichert. Der Seitenverlauf von # Besuchern wurde gelöscht.}}"
    },
    "sources": {
      "visits": "Seiten, die sie sahen",
      "visitsCount": "{count, plural, one {# Seitenaufruf} other {# Seitenaufrufe}}",
      "visitsGoes": "{count, plural, one {# Seitenaufruf} other {# Seitenaufrufe}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "Anderer Dienst",
      "signingKey": "Signaturschlüssel",
      "signingKeyPaste": "Signaturschlüssel aus {service} einfügen",
      "signingKeySaved": "Signaturschlüssel gespeichert.",
      "verificationKey": "Prüfschlüssel",
      "verificationKeyPaste": "Prüfschlüssel aus {service} einfügen",
      "verificationKeySaved": "Prüfschlüssel gespeichert.",
      "topicArn": "Topic-ARN",
      "topicArnPaste": "Topic-ARN aus {service} einfügen",
      "topicArnSaved": "Topic-ARN gespeichert.",
      "setOn": "Festgelegt am {date}",
      "failed": "Das wurde nicht gespeichert. Versuchen Sie es erneut.",
      "invalid": "Das wurde nicht gespeichert. Prüfen Sie, was Sie eingefügt haben, und versuchen Sie es erneut.",
      "replace": "Ersetzen",
      "copyThese": "Diese in {service} übernehmen",
      "user": "Benutzername",
      "copyUser": "Benutzernamen kopieren",
      "password": "Passwort",
      "copyPassword": "Passwort kopieren",
      "shownOnce": "Nur jetzt sichtbar. „Ersetzen“ erstellt neue und macht diese ungültig.",
      "save": "Speichern",
      "title": "Unzustellbare Mails und Spam-Meldungen",
      "body": "Ihr Mail-Dienst teilt Adminium mit, wenn eine Mail nicht zugestellt oder als Spam markiert wird, und diese Adresse kommt auf die Liste „Keine E-Mails“.",
      "service": "Ihr Mail-Dienst",
      "otherNote": "Mails, die beim Senden abgelehnt werden, werden trotzdem erfasst. Tragen Sie andere unzustellbare Adressen von Hand in die Liste „Keine E-Mails“ ein.",
      "paste": "Diese Adresse in {service} einfügen",
      "noOrigin": "Legen Sie zuerst die Adresse in E-Mail-Links fest: Ihr Mail-Dienst braucht sie, um diesen Server zu erreichen.",
      "setOrigin": "Adresse festlegen",
      "copyAddress": "Adresse kopieren",
      "nothingYet": "Bisher ist nichts angekommen",
      "lastNotice": "Letzte Meldung {ago}"
    },
    "copied": "In die Zwischenablage kopiert.",
    "dne": {
      "why": {
        "link": "Per Link abgemeldet",
        "spam": "Als Spam markiert",
        "bounce": "Unzustellbar",
        "hand": "Von Hand hinzugefügt",
        "relayUnsubscribe": "Über den Mail-Dienst abgemeldet",
        "oldMark": "Abgemeldet, bevor Aufzeichnungen geführt wurden",
        "leadFinder": "Widerspruch über Lead finder",
        "erased": "Auf Wunsch gelöscht"
      },
      "addedBy": "Hinzugefügt von {name}",
      "leadFinder": "Lead finder",
      "add": "Adressen hinzufügen",
      "title": "Liste „Keine E-Mails“",
      "loadFailed": "Die Liste konnte nicht geladen werden. Versuchen Sie es erneut.",
      "empty": "Noch niemand steht auf der Liste.",
      "search": "Adressen suchen",
      "whyLabel": "Grund",
      "whyAny": "Grund: alle",
      "count": "{count, plural, one {# Eintrag} other {# Einträge}}",
      "col": {
        "address": "Adresse",
        "why": "Grund",
        "when": "Wann",
        "from": "Herkunft",
        "actions": "Aktionen"
      },
      "noMatch": "Kein Eintrag passt.",
      "erased": "Gelöschte Person – aufbewahrt, damit sie nie wieder angeschrieben wird",
      "remove": "Entfernen",
      "more": "Mehr anzeigen",
      "added": "{added, plural, one {# Adresse hinzugefügt} other {# Adressen hinzugefügt}}",
      "notAddresses": "Keine Adressen, weggelassen: {list}",
      "already": "{count, plural, one {# stand bereits auf der Liste} other {# standen bereits auf der Liste}}",
      "removed": "{address} steht nicht mehr auf der Liste.",
      "addFailed": "Die Adressen wurden nicht hinzugefügt. Versuchen Sie es erneut.",
      "addresses": "Adressen",
      "onePerLine": "Eine Adresse pro Zeile",
      "removeFailed": "Die Adresse wurde nicht entfernt. Versuchen Sie es erneut.",
      "removeTitle": "Von der Liste entfernen?",
      "removeBody": "Diese Person erhält erst dann wieder Marketing-E-Mails, wenn sie erneut zustimmt."
    },
    "close": "Schließen",
    "cancel": "Abbrechen",
    "dkim": {
      "makeFailed": "Der Schlüssel konnte nicht erstellt werden. Versuchen Sie es erneut.",
      "checking": "{domain} wird im DNS geprüft …",
      "checkAgain": "Erneut prüfen",
      "label": "Marketing-E-Mails signieren (DKIM)",
      "unusable": "Dieser Schlüssel funktioniert auf diesem Server nicht mehr. Erstellen Sie einen neuen und veröffentlichen Sie seinen Eintrag.",
      "make": "Schlüssel erstellen",
      "copy": "DNS-Eintrag kopieren",
      "found": "Im DNS gefunden",
      "notFound": "Noch nicht gefunden – DNS kann eine Stunde brauchen"
    },
    "postal": {
      "label": "Postanschrift",
      "sub": "Für Marketing-E-Mails erforderlich.",
      "error": "Höchstens 300 Zeichen."
    },
    "replyTo": {
      "label": "Antworten auf Marketing-E-Mails gehen an",
      "error": "Geben Sie eine E-Mail-Adresse ein, z. B. hello@example.com."
    },
    "dns": {
      "unchecked": "DNS konnte nicht abgefragt werden",
      "asking": "DNS wird abgefragt …"
    },
    "heading": "Marketing-E-Mails",
    "freeMail": "Keine Marketing-E-Mails möglich: Verwenden Sie Ihre eigene Domain.",
    "dmarc": {
      "label": "DMARC",
      "found": "Gefunden:",
      "notFound": "Nicht gefunden",
      "howTo": "So fügen Sie einen DMARC-Eintrag hinzu"
    },
    "sheet": {
      "titlePlain": "E-Mail-Einstellungen",
      "refused": "Sie können die E-Mail-Einstellungen dieser Tabelle nicht ändern.",
      "loadFailed": "Diese Einstellungen konnten nicht geladen werden. Versuchen Sie es erneut.",
      "saved": "E-Mail-Einstellungen gespeichert.",
      "saveFailed": "Die Einstellungen wurden nicht gespeichert. Versuchen Sie es erneut.",
      "title": "E-Mail-Einstellungen für {table}",
      "subtitle": "{table} – {app}",
      "canEmail": "Kann über Kampagnen angeschrieben werden",
      "emailColumn": "E-Mail-Spalte",
      "nameColumn": "Namensspalte",
      "existingHeading": "Bestandskunden",
      "existing": "Bestandskunden dürfen Marketing-E-Mails erhalten, ohne ein Kästchen anzukreuzen",
      "existingBody": "Im Vereinigten Königreich, in der EU und in Kanada (zwei Jahre nach einem Kauf) dürfen Sie Ihren eigenen Kunden zu ähnlichen Dingen schreiben, wenn Sie beim Erfassen der Adresse und in jeder Mail eine Möglichkeit zum Widerspruch angeboten haben. Das gilt nicht überall:",
      "guide": "siehe Leitfaden",
      "customer": "Wer als Kunde gilt",
      "tick": "Ich habe beim Erfassen der Adresse eine Möglichkeit zum Widerspruch angeboten",
      "save": "Speichern"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "Adresse",
        "detail": "Details",
        "person": "Person",
        "state": "Status",
        "time": "Zeit"
      },
      "csv": "CSV herunterladen",
      "detail": {
        "afterSending": "Nach dem Versand",
        "otherService": "Ihr Mail-Dienst",
        "reportedBy": "Gemeldet von {service}",
        "willRetry": "{reason} — wird erneut versucht"
      },
      "empty": "Niemand in diesem Status.",
      "filter": {
        "all": "Alle",
        "bounced": "Unzustellbar",
        "failed": "Fehlgeschlagen",
        "sent": "Gesendet",
        "skipped": "Übersprungen",
        "spam": "Als Spam markiert",
        "unsubscribed": "Abgemeldet",
        "waiting": "Wartend",
        "notSent": "Nicht gesendet"
      },
      "filterLabel": "Nach Status filtern",
      "loadFailed": "Das Versandprotokoll konnte nicht geladen werden. Versuchen Sie es erneut.",
      "more": "Mehr anzeigen",
      "runOf": "Gesendet {when}",
      "search": "Personen oder Adressen suchen",
      "state": {
        "bounced": "Unzustellbar",
        "failed": "Fehlgeschlagen",
        "sent": "Gesendet",
        "skippedAddressChanged": "Übersprungen — Adresse geändert",
        "skippedErased": "Übersprungen — auf Wunsch gelöscht",
        "skippedList": "Übersprungen — Liste „Keine E-Mails“",
        "skippedMailOff": "Übersprungen — Kampagnen-E-Mails abgeschaltet",
        "skippedNotAgreed": "Übersprungen — nicht zugestimmt",
        "skippedNotMarked": "Übersprungen — keine Widerspruchsmöglichkeit angeboten",
        "skippedOutOfReach": "Übersprungen — nicht mehr erreichbar",
        "skippedNotTold": "Übersprungen — gefundene Person, noch nicht informiert",
        "skippedReserved": "Übersprungen — Testadresse",
        "skippedReview": "Übersprungen — wartet auf Prüfung",
        "skippedSample": "Übersprungen — Beispielzeile",
        "spam": "Als Spam markiert",
        "unsubscribed": "Abgemeldet",
        "waiting": "Wartend",
        "notSent": "Nicht gesendet — der Versand wurde gestoppt"
      },
      "summary": {
        "bounced": "Unzustellbar",
        "failed": "Fehlgeschlagen",
        "sent": "Gesendet",
        "skipped": "Übersprungen",
        "spam": "Als Spam markiert",
        "unsubscribed": "Abgemeldet",
        "waiting": "Wartend",
        "notSent": "Nicht gesendet"
      },
      "tab": "Versandprotokoll",
      "tabEdit": "Bearbeiten",
      "tabs": "Kampagne",
      "whichSend": "Welcher Versand"
    },
    "send": {
      "allRows": "Alle in {table}",
      "anHour": "pro Stunde",
      "atMost": "Höchstens",
      "breakdown": {
        "awaitingReview": "angehakt, bevor Aufzeichnungen geführt wurden — warten auf Prüfung",
        "consent": "dürfen für {purpose} angeschrieben werden",
        "doNotEmail": "auf der Liste „Keine E-Mails“ — übersprungen",
        "existing": "Bestandskunden",
        "noAddress": "ohne Adresse — übersprungen",
        "notAgreed": "nicht zugestimmt — übersprungen",
        "notMarked": "Kunden ohne angebotene Widerspruchsmöglichkeit — übersprungen",
        "reserved": "Testadressen — übersprungen",
        "sample": "Beispielzeilen — übersprungen",
        "title": "Aufschlüsselung"
      },
      "clicks": "Klicks auf Links zählen",
      "clicksHint": "Jeder Link läuft zuerst über diesen Server, damit das Versandprotokoll zeigt, wer geklickt hat. Aus, solange Sie es nicht einschalten.",
      "count": "{count, plural, one {# Empfänger} other {# Empfänger}} · {skipped} übersprungen",
      "estimate": "Etwa {hours, plural, one {# Stunde} other {# Stunden}} für {count, plural, one {# Person} other {# Personen}}.",
      "existing": "Auch Bestandskunden, die nicht angehakt haben",
      "existingByOther": "Wo das Gesetz es erlaubt. {name} hat dies am {date} für {table} eingeschaltet.",
      "existingByYou": "Wo das Gesetz es erlaubt. Sie haben dies am {date} für {table} eingeschaltet.",
      "existingSub": "Wo das Gesetz es erlaubt.",
      "fast": "So schnell Ihr Mailserver es zulässt",
      "fix": {
        "addAddress": "Adresse hinzufügen",
        "changeSender": "Absender ändern",
        "checkAgain": "Erneut prüfen",
        "howToAdd": "So fügen Sie einen hinzu",
        "makeKey": "Schlüssel erstellen",
        "setAddress": "Adresse festlegen"
      },
      "footer": {
        "business": "Ihr Unternehmen",
        "locked": "Wird jeder Marketing-E-Mail hinzugefügt. Sie können sie nicht entfernen.",
        "noPostal": "Ihre Postanschrift (noch nicht festgelegt: Marketing-E-Mails warten darauf)",
        "newsletter": "Newsletter von {business} abbestellen"
      },
      "marketingLine": "Dies ist eine Marketing-E-Mail. Jede Kopie enthält einen Abmeldelink, und die Liste „Keine E-Mails“ wird immer übersprungen.",
      "only": "Nur diese",
      "perHour": "E-Mails pro Stunde",
      "purpose": {
        "newsletter": "Newsletter",
        "surveys": "Umfragen"
      },
      "refusal": {
        "dnsUnchecked": "Das DNS von {domain} konnte nicht abgefragt werden, daher konnte der DMARC-Eintrag nicht geprüft werden. Versuchen Sie es gleich noch einmal.",
        "freeMail": "{address} kann keine Marketing-E-Mails senden. Verwenden Sie eine Adresse Ihrer eigenen Domain.",
        "noDmarc": "{domain} hat noch keinen DMARC-Eintrag, daher können noch keine Marketing-E-Mails versendet werden.",
        "noPostalAddress": "Fügen Sie dem Absender zuerst Ihre Postanschrift hinzu. In vielen Ländern verlangt das Gesetz sie in jeder Marketing-E-Mail.",
        "noPublicAddress": "Dieser Server hat keine öffentliche Adresse, daher würden Abmeldelinks nicht funktionieren.",
        "notAligned": "{domain} hat noch keinen Ihrer Signaturschlüssel (DKIM) im DNS, daher können noch keine Marketing-E-Mails versendet werden.",
        "yourDomain": "Ihre Domain",
        "yourSender": "Ihr Absender"
      },
      "refused": {
        "cannotRead": "Sie können {table} nicht mehr lesen und daher nicht dorthin senden.",
        "cannotSend": "Sie dürfen keine Kampagnen mehr senden.",
        "existingOff": "Bestandskunden sind für {table} nicht eingeschaltet.",
        "hidden": "Ihre Rolle zeigt die Adressen in {table} nicht an, daher können Sie nicht dorthin senden.",
        "masked": "Sie sehen die Adressen in {table} maskiert, daher können Sie nicht dorthin senden.",
        "notPeople": "{table} kann nicht über Kampagnen angeschrieben werden.",
        "viewGone": "Diese Ansicht gibt es nicht mehr. Wählen Sie eine andere.",
        "viewHiddenColumn": "Diese Ansicht filtert nach einer Spalte, die Ihre Rolle nicht sieht. Wählen Sie eine andere.",
        "viewSearch": "Diese Ansicht enthält eine Suche und würde daher mehr Personen anschreiben, als sie zeigt. Wählen Sie eine andere."
      },
      "review": {
        "back": "Zurück zu „Kampagne senden“",
        "card": "{count, plural, one {# Person sagt} other {# Personen sagen}} Ja, {count, plural, one {wurde} other {wurden}} aber angehakt, bevor Aufzeichnungen geführt wurden. Vor dem Senden bestätigen?",
        "confirm": "Bestätigen",
        "confirmed": "Bestätigt",
        "count": "{confirmed} bestätigt · {left} ausgelassen · {open} offen",
        "done": "Fertig",
        "failed": "Nicht alle Antworten wurden gespeichert. Versuchen Sie es erneut.",
        "forbidden": "Sie können {table} nicht ändern und daher nicht für die Personen darin antworten.",
        "leaveOut": "Auslassen",
        "leftOut": "Ausgelassen",
        "listLabel": "Zu prüfende Personen",
        "loadFailed": "Die Liste konnte nicht geladen werden. Versuchen Sie es erneut.",
        "more": "Die ersten {shown} von {total}: Beantworten Sie diese, dann folgen die übrigen.",
        "open": "Die {count} prüfen",
        "ticked": "Angehakt, bevor Aufzeichnungen geführt wurden",
        "tickedBy": "Angehakt von {name}",
        "tickedByOn": "Angehakt von {name} · {date}",
        "tickedOn": "Angehakt am {date}",
        "title": "Die {count} prüfen",
        "undo": "Rückgängig"
      },
      "run": {
        "frozen": "Änderungen, die Sie jetzt vornehmen, gelten für den nächsten Versand, nicht für diesen.",
        "keep": "Weiter senden",
        "of": "{done} von {total}",
        "pause": "Versand pausieren",
        "pauseFailed": "Der Versand konnte nicht pausiert werden. Versuchen Sie es erneut.",
        "paused": "Pausiert",
        "resume": "Versand fortsetzen",
        "resumeFailed": "Der Versand konnte nicht fortgesetzt werden. Versuchen Sie es erneut.",
        "sending": "Wird gesendet",
        "stop": "Versand stoppen",
        "stopBody": "{count, plural, one {# Person erhält} other {# Personen erhalten}} sie nicht. Ein gestoppter Versand kann nicht neu gestartet werden.",
        "stopFailed": "Der Versand konnte nicht gestoppt werden. Versuchen Sie es erneut.",
        "stopTitle": "Endgültig stoppen?",
        "stopped": "Gestoppt. {count, plural, one {# Person erhält} other {# Personen erhalten}} sie nicht.",
        "stoppedOther": "Der letzte Versand wurde vorzeitig beendet: Die Person, die ihn gesendet hat, darf diese Tabelle möglicherweise nicht mehr anschreiben.",
        "stoppedRefused": "Der letzte Versand wurde gestoppt: {reason}"
      },
      "scheduledCapped": "{name} geht am {day} um {time} raus, höchstens {rate} pro Stunde.",
      "settingsFor": "E-Mail-Einstellungen für {table}",
      "speed": "Sendegeschwindigkeit",
      "switchedOff": "Abgeschaltet",
      "switchedOffItem": "{table}: E-Mail-Einstellungen öffnen",
      "table": "Tabelle",
      "tableName": "{table} — {app}",
      "tablePeople": "Personen in einer Tabelle",
      "why": "Warum Sie schreiben",
      "withRecord": "An die {count} mit Nachweis senden",
      "dialog": {
        "cancelFailed": "Konnte nicht abgebrochen werden",
        "cancelSchedule": "Termin aufheben",
        "cancelled": "Termin aufgehoben",
        "chipScheduled": "Terminiert · {when}",
        "count": "{total, plural, one {# Empfänger} other {# Empfänger}}",
        "countFailed": "Empfänger konnten nicht gezählt werden",
        "counting": "Empfänger werden gezählt…",
        "done": "Fertig",
        "failed": "Die Kampagne konnte nicht gesendet werden.",
        "note": "Variablen werden je Empfänger gefüllt — aus {token} wird der Name der jeweiligen Person.",
        "now": "Jetzt",
        "pastTime": "Wählen Sie einen Zeitpunkt in der Zukunft.",
        "rolesHint": "Alle, oder nur die Inhaber der gewählten Rollen.",
        "schedule": "Terminieren",
        "scheduleAction": "Kampagne terminieren",
        "scheduleAt": "Senden am",
        "scheduledBody": "{name} geht am {when} raus.",
        "scheduledTitle": "Kampagne terminiert!",
        "send": "Kampagne senden",
        "sendTo": "Senden an",
        "sending": "Wird gesendet…",
        "sentBody": "{name} ist unterwegs an {count, plural, one {# Empfänger} other {# Empfänger}}.",
        "sentTitle": "Kampagne gesendet!",
        "title": "Kampagne senden",
        "unfilled": "Nichts füllt {names}: Alle Empfänger würden es so erhalten, wie es dasteht. Geben Sie ihm im Editor einen Ersatztext oder entfernen Sie es.",
        "when": "Wann",
        "workspaceUsers": "Benutzer auf diesem Server"
      }
    }
  },
  "workspaceSender": {
    "title": "Absender für {workspace}",
    "subtitle": "E-Mails zu Datensätzen in den Datenbanken dieses Arbeitsbereichs werden von diesem Absender verschickt.",
    "close": "Schließen",
    "loading": "Wird geladen",
    "accepted": {
      "title": "Adressen, von denen dieser Server senden kann",
      "domains": "Jede Adresse unter:",
      "addresses": "Oder genau:"
    },
    "noMail": {
      "title": "Dieser Server hat noch keinen Absender",
      "body": "Richten Sie zuerst E-Mail in den Einstellungen ein. Bis dahin kann ein Arbeitsbereich keinen eigenen Absender haben.",
      "action": "E-Mail-Einstellungen öffnen"
    },
    "name": {
      "label": "Absendername",
      "helper": "Von wem die E-Mail laut Absender kommt, zum Beispiel Kiln Street Pottery."
    },
    "from": {
      "label": "Absenderadresse",
      "helper": "Eine Adresse unter einer der oben genannten Angaben."
    },
    "replyTo": {
      "label": "Antwortadresse",
      "helper": "Wohin Antworten gehen. Leer lassen für die Absenderadresse."
    },
    "postal": {
      "label": "Postanschrift",
      "helper": "Steht am Ende der Marketing-E-Mails dieses Arbeitsbereichs. Leer lassen für die des Servers."
    },
    "sharedList": "Die Nicht-anschreiben-Liste gilt für den ganzen Server: Wer sich bei einem Unternehmen abmeldet, erhält von keinem Unternehmen auf diesem Server mehr Marketing-E-Mails.",
    "refusal": {
      "notSendingDomain": "Dieser Server kann nur von {accepted} senden. Verwenden Sie dort eine Adresse.",
      "noMail": "Dieser Server hat noch keinen Absender. Richten Sie zuerst E-Mail in den Einstellungen ein.",
      "notAnAddress": "Geben Sie eine E-Mail-Adresse ein, zum Beispiel hello@example.com."
    },
    "failed": "Der Absender konnte nicht gespeichert werden. Versuchen Sie es erneut.",
    "footer": {
      "own": "Seine E-Mails gehen von {from} aus.",
      "server": "Solange keine Absenderadresse gespeichert ist, gehen seine E-Mails vom Absender des Servers aus."
    },
    "clear": "Absender des Servers verwenden",
    "cancel": "Abbrechen",
    "save": "Absender speichern",
    "docsLink": "Welchen Absender eine E-Mail verwendet"
  },
  "saveApp": {
    "step": {
      "database": "Datenbank",
      "include": "Was hineinkommt",
      "about": "Über die App",
      "check": "Prüfen",
      "download": "Herunterladen"
    },
    "progress": "Fortschritt beim Speichern als App",
    "loading": "Datenbank wird gelesen…",
    "footerStep": "Schritt {n} von {total}",
    "footerStepKey": "Schritt {n} von {total} · {key}",
    "include": {
      "nothingChanges": "Das Speichern ändert nichts auf diesem Server.",
      "title": "Was hineinkommt",
      "body": "Entfernen Sie einen Haken, um etwas wegzulassen. Zeilen kommen nur dort hinein, wo Sie sie auswählen.",
      "searchLabel": "Durchsuchen, was hineinkommt",
      "search": "Tabellen, Seiten, Rollen suchen…",
      "nothing": "Nichts zum Aufnehmen",
      "showMore": "{count} weitere anzeigen",
      "paymentsBody": "Welche Tabellen Zahlungen annehmen und wie. Zahlungsschlüssel kommen nie in die Datei.",
      "instanceBody": "Das Aussehen, das Logo, die Sprachen, geänderte Texte und bearbeitete System-E-Mails. Der neue Server übernimmt sie nur, wenn die installierende Person sie anhakt.",
      "pageMade": "Wie Adminium sie erstellt hat",
      "pageChanged": "Von Hand geändert",
      "pagesNote": "{total, plural, one {# Seite} other {# Seiten}}: {made} wie von Adminium erstellt, {changed} von Hand geändert.",
      "brought": "Kommt mit: {names}",
      "columns": "{count, plural, one {# Spalte} other {# Spalten}}",
      "rows": "{count, plural, one {# Zeile} other {# Zeilen}}",
      "rowsAbout": "{count, plural, one {etwa # Zeile} other {etwa # Zeilen}}",
      "rowsFor": "Zeilen für {table}",
      "rowsNone": "Keine",
      "rowsStarting": "Startzeilen",
      "rowsSample": "Beispielzeilen",
      "leftOut": "Weggelassen",
      "rowsNotYours": "Sie können {table} nicht lesen, daher können ihre Zeilen nicht hinein. Ihre Struktur schon.",
      "chooseWhich": "{rows} Zeilen — wählen Sie, welche {cap}",
      "whichRows": "Welche {cap} Zeilen von {table}",
      "pageOrder": "Die Reihenfolge der Seite",
      "byView": "Gespeicherte Ansicht: {view}",
      "personal": "Persönlich:",
      "included": "— aufgenommen",
      "leftOutDash": "— weggelassen",
      "leaveThemOut": "Weglassen",
      "includeThem": "Aufnehmen",
      "secretLike": "{count, plural, one {sieht aus wie ein Schlüssel} other {sehen aus wie Schlüssel}}",
      "leaveItOut": "{count, plural, one {Weglassen} other {Alle weglassen}}",
      "includeIt": "{count, plural, one {Aufnehmen} other {Alle aufnehmen}}"
    },
    "done": "Fertig",
    "download": {
      "done": "{file} heruntergeladen",
      "failed": "Die Datei konnte nicht heruntergeladen werden",
      "button": "Herunterladen",
      "body": "{app} {version} ist als Datei gespeichert. Laden Sie sie herunter, um sie auf einem anderen Server zu installieren.",
      "fingerprint": "Fingerabdruck",
      "copied": "Fingerabdruck kopiert",
      "copyFailed": "Der Fingerabdruck konnte nicht kopiert werden",
      "copy": "Kopieren",
      "keep": "Bewahren Sie den Fingerabdruck zusammen mit der Datei auf. Der neue Server fragt danach, um zu prüfen, dass es die Datei ist, die Sie gespeichert haben."
    },
    "cancel": "Abbrechen",
    "back": "Zurück",
    "save": "Speichern",
    "continue": "Weiter",
    "database": {
      "title": "Datenbank",
      "body": "Eine App beschreibt eine Datenbank.",
      "none": "Mit diesem Server ist noch keine Datenbank verbunden.",
      "tables": "Tabellen: {count}",
      "other": "Andere Datenbanken"
    },
    "about": {
      "title": "Über die App",
      "body": "Wie die App dort heißt und angezeigt wird, wo sie installiert ist.",
      "name": "Name",
      "key": "Schlüssel",
      "keyFree": "Keine andere App verwendet {key}",
      "version": "Version",
      "lastSaved": "Zuletzt gespeichert: {last} am {date}. Diese: {next}.",
      "description": "Beschreibung",
      "label": "Erstellt bei",
      "labelHint": "Wird dort angezeigt, wo die App installiert ist. Verwenden Sie einen Namen, keine Adresse.",
      "labelPlaceholder": "Name dieses Servers",
      "nameMissing": "Geben Sie der App einen Namen.",
      "keyShape": "Ein Schlüssel besteht aus 2 bis 80 Kleinbuchstaben, Ziffern und -, beginnend mit einem Buchstaben.",
      "keyTaken": "Dieser Schlüssel gehört zu einer App auf adminium.dev. Wählen Sie einen anderen.",
      "keyElsewhere": "Dieser Schlüssel wurde aus einer anderen Datenbank gespeichert. Wählen Sie einen anderen.",
      "versionShape": "Eine Version besteht aus drei Zahlen, z. B. 1.2.0.",
      "versionSaved": "{version} wurde bereits gespeichert. Eine gespeicherte Version kann nicht erneut gespeichert werden.",
      "versionOlder": "{version} ist älter als {last}, die zuletzt gespeicherte. Verwenden Sie eine höhere Version.",
      "labelAddress": "Das sieht aus wie eine Adresse. Verwenden Sie einen Namen, keine Adresse.",
      "icon": "Symbol"
    },
    "group": {
      "tables": "Tabellen",
      "pages": "Seiten",
      "roles": "Rollen",
      "automations": "Automatisierungen",
      "emailTemplates": "E-Mail-Vorlagen",
      "documents": "Dokumente",
      "reports": "Berichte",
      "invoiceLayouts": "Rechnungslayouts",
      "scheduledReports": "Geplante Berichte",
      "publicEndpoints": "Öffentlicher Zugriff",
      "views": "Gespeicherte Ansichten",
      "payments": "Zahlungseinrichtung",
      "instance": "Aussehen und Texte dieses Servers"
    },
    "views": {
      "sharedOf": "{shared} von {total} geteilt",
      "isShared": "In der App geteilt",
      "notShared": "Nicht geteilt · siehe Prüfen",
      "shared": "{shared} von {total}"
    },
    "deps": {
      "title": "Andere Elemente verwenden {name}",
      "body": "Bleibt {name} draußen, verlieren diese, worauf sie verweisen.",
      "group": "{group} ({count})",
      "links": "Tabellen, die darauf verweisen ({count})",
      "leaveAll": "Alle weglassen",
      "keepColumns": "Spalten behalten, Verknüpfungen entfernen",
      "keep": "{name} behalten"
    },
    "check": {
      "noteProblems": "Beheben Sie, was das Speichern blockiert, um zu speichern.",
      "noteSecret": "Leeren Sie das gespeicherte Geheimnis oder lassen Sie es weg, um zu speichern.",
      "noteChoices": "{count, plural, one {Treffen Sie # Entscheidung, um zu speichern.} other {Treffen Sie # Entscheidungen, um zu speichern.}}",
      "body": "Was in die Datei kommt und was zuerst Sie braucht.",
      "blocks": "Blockiert das Speichern",
      "choices": "Braucht eine Entscheidung",
      "after": "Nach der Installation",
      "info": "Zu Ihrer Information",
      "checking": "Die Datei wird erneut geprüft…",
      "backToInclude": "Zurück zu „Was hineinkommt“",
      "afterNote": "Passwörter, Schlüssel und Adressen sind nie in der Datei. Der neue Server listet sie auf, bis sie erledigt sind.",
      "undo": "Rückgängig",
      "views": "{count, plural, one {# gespeicherte Ansicht gehört einer Person. Teilen Sie sie in der App, um sie mitzunehmen.} other {# gespeicherte Ansichten gehören Personen. Teilen Sie eine Ansicht in der App, um sie mitzunehmen.}}",
      "answer": {
        "makeShared": "Teilen",
        "carry": "Als Text übernehmen",
        "leaveOut": "Weglassen",
        "clear": "Dieses Feld leeren",
        "keep": "Das ist kein Schlüssel",
        "carryKey": "Gemeinsam eindeutig halten"
      },
      "done": {
        "clear": "Das Feld ist in der Datei leer. Auf diesem Server ändert sich nichts.",
        "leaveOutColumn": "Die Spalte wird aus der Datei weggelassen. Die Tabelle auf diesem Server bleibt unverändert.",
        "leaveOut": "Es wird aus der Datei weggelassen. Auf diesem Server ändert sich nichts.",
        "keep": "Als kein Schlüssel markiert. Es kommt so hinein, wie es geschrieben ist.",
        "carry": "Es kommt als Text hinein. Die Spalte auf diesem Server bleibt unverändert.",
        "makeShared": "Es kommt als geteilte Ansicht der App hinein. Hier bleibt es, wie es ist.",
        "carryKey": "Es kommt hinein, mit diesen Spalten gemeinsam eindeutig und ohne Schlüssel. Die Tabelle auf diesem Server bleibt unverändert."
      },
      "secret": "{kind} „{item}“ · {field} · enthält ein gespeichertes Geheimnis dieses Servers.",
      "secretLikely": "{kind} „{item}“ · {field} · sieht aus wie ein Schlüssel.",
      "noType": "{column} hat keinen passenden Typ. Übernehmen Sie die Spalte als Text oder lassen Sie sie weg.",
      "columnName": "{column} hat einen Namen, den eine App-Datei nicht aufnehmen kann. Lassen Sie die Spalte weg oder benennen Sie sie zuerst um.",
      "compositeKey": "{table} wird durch mehrere Spalten gemeinsam identifiziert. Übernehmen Sie sie als gemeinsam eindeutig oder lassen Sie die Tabelle weg.",
      "pageTable": "„{page}“ zeigt eine Tabelle, die nicht in der App ist. Lassen Sie die Seite weg oder nehmen Sie ihre Tabelle auf.",
      "emailEnglish": "„{email}“ hat keinen Text in US-Englisch, den die E-Mails einer App brauchen. Lassen Sie die Vorlage weg oder schreiben Sie zuerst einen.",
      "rowsPersonal": "{column} ist persönlich oder sieht aus wie ein Schlüssel, und jede Zeile braucht dort einen Wert. Nehmen Sie die Werte auf oder lassen Sie die Zeilen von {table} weg.",
      "rowsCycle": "Die Zeilen von {table} brauchen Zeilen einer anderen Tabelle, die sie wiederum brauchen. Lassen Sie die Zeilen einer der beiden weg.",
      "noPage": "Eine App braucht mindestens eine Seite. Nehmen Sie eine Seite dieser Datenbank auf.",
      "docsLink": "Was jede Gruppe bedeutet",
      "named": "{kind} „{item}“",
      "personalView": "„{view}“ ist die eigene Ansicht einer Person. Machen Sie sie zu einer geteilten Ansicht der App oder lassen Sie sie weg.",
      "ruleEmailEnglish": "„{rule}“ sendet eine E-Mail ohne Text in US-Englisch, den die E-Mails einer App brauchen. Lassen Sie die Regel weg oder schreiben Sie zuerst einen.",
      "ruleBuiltinEmail": "„{rule}“ sendet eine integrierte E-Mail, die nicht in einer App gespeichert wird. Lassen Sie die Regel weg oder ändern Sie sie zuerst.",
      "ruleAppEmail": "„{rule}“ sendet eine E-Mail einer installierten App, die nicht in dieser gespeichert wird. Lassen Sie die Regel weg oder ändern Sie sie zuerst.",
      "ruleTellsPeople": "„{rule}“ benachrichtigt Personen namentlich, eine App benachrichtigt aber Rollen. Lassen Sie die Regel weg oder ändern Sie sie zuerst so, dass sie eine Rolle benachrichtigt.",
      "ruleRoles": "„{rule}“ benachrichtigt nur Rollen, die nicht in der App sind (eine integrierte Rolle oder eine weggelassene). Lassen Sie die Regel weg oder ändern Sie sie zuerst so, dass sie eine andere Rolle benachrichtigt.",
      "rowsHidden": "{column} wird nie übertragen (ein Code, mit dem ein geteilter Link seine Zeile öffnet, oder eine Spalte, die Ihre Rolle nicht liest), und jede Zeile braucht dort einen Wert. Lassen Sie die Zeilen von {table} weg."
    },
    "planFailed": "Die Datei konnte nicht geprüft werden",
    "saveFailed": "Speichern nicht möglich. Es wurde nichts geschrieben. Versuchen Sie es erneut.",
    "tryAgain": "Erneut versuchen",
    "quick": {
      "title": "{database} als App speichern",
      "body": "Alles aus {database} kommt hinein, ohne Zeilen. Auf diesem Server ändert sich nichts.",
      "summary": "{tables, plural, one {# Tabelle} other {# Tabellen}}, {pages, plural, one {# Seite} other {# Seiten}}, {roles, plural, one {# Rolle} other {# Rollen}}, {automations, plural, one {# Automatisierung} other {# Automatisierungen}} und {more, plural, one {# weiteres Element} other {# weitere Elemente}}.",
      "hide": "Ausblenden",
      "show": "Anzeigen",
      "viewsNote": "Gespeicherte Ansichten gehören Personen, daher kommt keine hinein, bevor sie geteilt ist.",
      "checking": "Es wird geprüft, was die Datei enthalten würde…",
      "ready": "Bereit zum Speichern",
      "needs": "{count, plural, one {# Element braucht eine Entscheidung} other {# Elemente brauchen eine Entscheidung}}",
      "viewsNeed": "{count, plural, one {# gespeicherte Ansicht gehört einer Person} other {# gespeicherte Ansichten gehören Personen}}",
      "more": "Weitere Optionen",
      "review": "Entscheidungen prüfen"
    },
    "inventoryFailed": "Diese Datenbank konnte zum Speichern nicht gelesen werden",
    "saved": {
      "title": "Von hier gespeichert",
      "emptyTitle": "Noch nichts gespeichert",
      "empty": "„Als App speichern“ macht aus dem Dashboard einer Datenbank eine Datei, die Sie auf einem anderen Server installieren können.",
      "when": "gespeichert {date}",
      "by": "von {person}",
      "copy": "Fingerabdruck kopieren",
      "again": "Erneut herunterladen",
      "newer": "Neuere Version speichern",
      "docsLink": "Über gespeicherte Versionen",
      "notDownloadable": "„Erneut herunterladen“ steht Ihnen nicht zur Verfügung: Die Kopie ist nicht mehr da, oder die Datei enthält etwas, für das Ihnen die Rechte fehlen."
    },
    "entry": {
      "button": "Als App speichern",
      "which": "Welche Datenbank speichern?",
      "tables": "{count, plural, one {# Tabelle} other {# Tabellen}}"
    },
    "kind": {
      "table": "Tabelle",
      "column": "Spalte",
      "page": "Seite",
      "view": "Gespeicherte Ansicht",
      "role": "Rolle",
      "automation": "Automatisierung",
      "email": "E-Mail-Vorlage",
      "document": "Dokument",
      "report": "Bericht",
      "invoice": "Rechnungslayout",
      "schedule": "Geplanter Bericht",
      "public": "Öffentlicher Zugriff",
      "payments": "Zahlungseinrichtung",
      "rows": "Zeilen",
      "addOn": "Add-on",
      "optionList": "Optionsliste",
      "setting": "Einstellung",
      "instance": "Aussehen und Texte",
      "file": "Datei",
      "app": "App"
    },
    "after": {
      "webhook": "Die Webadresse von „{rule}“",
      "webhookHeader": "Die Header-Werte von „{rule}“",
      "addresses": "Die festen Adressen von „{rule}“",
      "systemGrant": "Die Konsolenrechte der Rolle {role} (sie werden nie übertragen)",
      "paymentKey": "Die Zahlungsschlüssel für {item}",
      "documentRecipient": "Wer „{document}“ erhält",
      "senders": "{count, plural, one {Die Absenderadresse für # E-Mail-Vorlage} other {Die Absenderadresse für # E-Mail-Vorlagen}}",
      "schedules": "{count, plural, one {Wer den # geplanten Bericht erhält} other {Wer die # geplanten Berichte erhält}}",
      "instanceSender": "Von wem die System-E-Mail „{email}“ gesendet wird",
      "addOnCredentials": "Die Schlüssel und Passwörter von {addOn}",
      "addOnSetting": "Die Einstellung {setting} von {addOn}",
      "bankAccount": "Das Bankkonto, auf das eine Überweisung geht (bis dahin bleibt die Zahlung per Überweisung aus)",
      "contact": "Die Kontaktadresse und Telefonnummer von „{item}“",
      "paymentLines": "Die Zahlungszeilen (wohin gezahlt wird) von „{item}“"
    },
    "info": {
      "wildcard": "{roles, plural, one {# Rolle darf jede Tabelle verwenden.} other {# Rollen dürfen jede Tabelle verwenden.}} {tables, plural, one {In der App decken sie nur diese # Tabelle ab.} other {In der App decken sie nur diese # Tabellen ab.}}",
      "builtinRoles": "{count, plural, one {Die # integrierte Rolle bleibt zurück.} other {Die # integrierten Rollen bleiben zurück.}}",
      "minVersion": "Benötigt Adminium {version} oder neuer.",
      "viewNotCarried": "{table} ist eine Ansicht der Datenbank, keine Tabelle: Eine App legt nur Tabellen an, daher wird sie weggelassen.",
      "tableNoColumns": "{table} hat keine Spalte, die eine App-Datei aufnehmen kann, daher wird sie weggelassen.",
      "keyFieldNotCarried": "Die Spalte, nach der {table} ihre Zeilen benennt, wird weggelassen, daher benennt der Zielserver sie auf eigene Weise.",
      "existingCustomers": "{table} lässt bestehende Kunden Marketing-E-Mails erhalten. Eine Installation schaltet das nie ein: Wer dort Kampagnen versendet, entscheidet es mit einem eigenen Häkchen.",
      "keyNotUnique": "{table} wird ohne ihren Schlüssel übernommen, und ihre Schlüsselspalten können nicht gemeinsam eindeutig gehalten werden.",
      "enumEmpty": "{column} erlaubt eine leere Antwort, die die Auswahl einer App-Datei nicht aufnehmen kann; sie wird nicht in die Liste übernommen.",
      "longText": "{column} hat eine Längenbegrenzung, die eine App-Datei nicht übernimmt; sie wird als Text beliebiger Länge übertragen.",
      "timestampZone": "{column} speichert eine Zeit ohne Zeitzone; eine App-Datei macht daraus eine Zeit mit Zeitzone.",
      "keyNumbered": "{column} ist ein Zahlenschlüssel, den die Datenbank nicht selbst hochzählt; eine Installation lässt ihn hochzählen.",
      "semanticNotCarried": "{column} wurde als eine Art von Wert markiert, die eine App-Datei nicht benennen kann; der Zielserver errät sie neu.",
      "uniqueTextWidth": "{column} ist eindeutig und beliebig lang; eine App-Datei gibt ihr eine Längenbegrenzung, damit jede Datenbank sie eindeutig halten kann.",
      "columnFieldNotCarried": "{column} behält eine Einstellung nur hier: Eine App-Datei kann sie so nicht aufnehmen.",
      "linkRemoval": "Bei {column} wurde eine von Adminium erratene Verknüpfung entfernt; der Zielserver errät seine Verknüpfungen neu.",
      "linkTableLeftOut": "{column} verweist auf eine Tabelle, die nicht in der App ist, daher wird sie als einfache Spalte übernommen.",
      "linkNotToKey": "{column} verweist auf eine Spalte, die nicht der einzige Schlüssel ihrer Tabelle ist; eine App-Datei verweist nur auf einen Schlüssel, daher wird sie als einfache Spalte übernommen.",
      "defaultNotCarried": "{column} hat einen Standardwert, den die Datenbank berechnet; eine App-Datei kann ihn nicht übernehmen, daher hat die Spalte auf dem Zielserver keinen.",
      "columnRule": "{column} behält eine Regel nur hier: Eine App-Datei kann sie so nicht übernehmen.",
      "tableRule": "{table} behält eine Regel oder Einstellung nur hier: Eine App-Datei kann sie so nicht übernehmen.",
      "uniqueNotCarried": "{table} hält einige Spalten auf eine Weise gemeinsam eindeutig, die eine App-Datei nicht aufnehmen kann; der Zielserver kommt ohne das aus.",
      "indexNotCarried": "{table} hat einen Index, den eine App-Datei nicht aufnehmen kann; der Zielserver kommt ohne ihn aus.",
      "stateRole": "Ein Statuswechsel von {table} ist einer Rolle vorbehalten, die nicht in der App ist; er behält die Rollen, die es sind, oder wird weggelassen, wenn keine es ist.",
      "listNotCarried": "Eine App-Datei kann diese Liste so nicht aufnehmen, daher wird sie weggelassen.",
      "appTableRenamed": "{table} ist eine Tabelle einer installierten App, unter einem anderen Namen gespeichert, daher konnte die Installation sie nicht finden.",
      "rowsTableLeftOut": "Die Zeilen von {table} bleiben zurück: Die Tabelle ist nicht in der App.",
      "rowsPrivate": "{table} ist privat: Nur die Personen, denen ihre Zeilen gehören, schreiben darin, daher startet sie leer.",
      "rowsViewGone": "Die für {table} gewählte Ansicht gibt es nicht mehr: Ihre Zeilen werden in Schlüsselreihenfolge ausgewählt.",
      "rowsViewUnread": "Die für {table} gewählte Ansicht filtert auf eine Weise, die das Speichern nicht lesen kann: Ihre Zeilen werden in Schlüsselreihenfolge ausgewählt.",
      "rowsFirst": "Nur die ersten Zeilen von {table} werden übertragen. Wählen Sie eine gespeicherte Ansicht, um andere auszuwählen.",
      "rowsPersonalEmpty": "{column} enthält persönliche Daten oder sieht aus wie ein Geheimnis: Die Werte bleiben zurück, und die Zeilen übernehmen die Spalte leer. Haken Sie sie an, um die Werte zu übernehmen.",
      "rowsPersonalLeftOut": "{column} enthält persönliche Daten oder sieht aus wie ein Geheimnis: Die Werte bleiben zurück, und der Zielserver setzt den Standardwert ein. Haken Sie die Spalte an, um die Werte zu übernehmen.",
      "rowsPeople": "{column} enthält oder nennt Mitarbeitende: Personen werden nie übertragen, daher übernehmen die Zeilen die Spalte leer.",
      "rowsFiles": "Einige Dateien in den Zeilen von {table} bleiben zurück (nur Bilder werden übertragen, und nur in Beispielzeilen); diese Zellen sind leer.",
      "rowsBytes": "Rohe Bytes in den Zeilen von {table} können nicht in einer App-Datei übertragen werden; diese Zellen sind leer.",
      "rowsJson": "Einige JSON-Werte in den Zeilen von {table} enthalten Schlüssel, die mit „@“ beginnen und die eine App-Datei als Anweisungen liest; diese Zellen sind leer.",
      "rowsParentEmpty": "Einige Zeilen von {table} übernehmen {column} leer: Die Zeilen, auf die die Spalte verweist, werden nicht mit übertragen.",
      "rowsParentLeftOut": "Einige Zeilen von {table} bleiben zurück: Sie brauchen {column}, und die Zeilen, auf die die Spalte verweist, werden nicht mit übertragen.",
      "rowsCycleEmpty": "Einige Beispielzeilen von {table} übernehmen {column} leer: Sie und die Zeilen, auf die sie verweisen, zeigen aufeinander, und Beispielzeilen werden in einem Durchgang geschrieben.",
      "rowsCode": "{column} ist ein Code, den Adminium erzeugt: Die Werte werden nie übertragen, egal was angehakt ist, und der Zielserver erzeugt neue.",
      "rowsLinkCode": "{column} ist der Code, mit dem ein geteilter Link seine Zeile öffnet: Die Werte werden nie übertragen, egal was angehakt ist.",
      "rowsUnreadable": "{column} wird Ihrer Rolle nicht angezeigt: Die Werte werden nie übertragen, egal was angehakt ist.",
      "widgetTable": "Eine Karte liest eine Tabelle, die nicht in der App ist, daher wurde die Karte weggelassen.",
      "columnTable": "Eine Spalte zählt Zeilen einer Tabelle, die nicht in der App ist, daher wurde die Spalte weggelassen.",
      "formField": "Ein Formularfeld wählt Zeilen einer Tabelle aus, die nicht in der App ist, daher wurde das Feld weggelassen.",
      "pageLink": "Ein Link öffnet eine Seite, die nicht in der App ist, daher führt er dort ins Leere.",
      "instanceValue": "Ein Eintrag nennt etwas, das es nur auf diesem Server gibt (eine Person, eine Rolle, einen eigenen Datensatz), daher wurde er weggelassen.",
      "destination": "Dateien landen im Standardspeicher des Servers, auf dem die App installiert wird.",
      "tabTable": "Ein verknüpfter Tab zeigt eine Tabelle, die nicht in der App ist, daher wurde der Tab weggelassen.",
      "measureTable": "Eine Seitensumme addiert eine Tabelle, die nicht in der App ist, daher wurde die Summe weggelassen.",
      "viewsTooMany": "Die Seite enthält schon so viele Ansichten, wie eine App-Datei aufnimmt, daher wurde diese weggelassen.",
      "pageUnreadable": "Die Seite hat kein Dokument, das Adminium lesen kann, daher wurde sie weggelassen.",
      "pageDisabled": "Die Seite ist hier ausgeschaltet; wo die App installiert wird, ist sie eingeschaltet.",
      "limitTable": "Eine Einschränkung nennt eine Tabelle, die nicht in der App ist, daher wird dieser Teil der Einschränkung weggelassen.",
      "addOnTableAction": "Export und Import für die Tabelle eines Add-ons werden nicht übernommen; die Rolle erhält sie von Hand.",
      "grantTable": "Eine Berechtigung für eine Tabelle, die nicht in der App ist, wird weggelassen.",
      "grantPage": "Eine Berechtigung für eine Seite, die nicht in der App ist, wird weggelassen.",
      "grantAddOn": "Eine Berechtigung für die Einstellungen eines Add-ons, das diese Datenbank nicht hat, wird weggelassen.",
      "appScreens": "Eine Berechtigung für die Bildschirme einer anderen App wird nicht übernommen.",
      "appScreensAll": "Eine Berechtigung für die Bildschirme aller Apps wird nicht übernommen.",
      "screensOnly": "Die App hat keine eigenen Bildschirme, daher öffnet die Rolle das Dashboard.",
      "builtinEmail": "Eine integrierte E-Mail wird nicht in einer App gespeichert.",
      "emailMissing": "Diese E-Mail hat keinen aktiven Text, daher wird sie weggelassen.",
      "emailNotSent": "Keine Regel der App sendet diese E-Mail, und sie ist keine Kampagne, daher wird sie weggelassen.",
      "emailNotOurs": "Diese E-Mail gehört zu einer installierten App, daher wird sie weggelassen.",
      "builtinEmailEdited": "Eine bearbeitete integrierte E-Mail wird mit Aussehen und Texten dieses Servers übertragen, nicht in dieser App.",
      "emailFileMissing": "Eine Datei, die diese E-Mail mitführt, konnte nicht gelesen werden, daher wird sie weggelassen.",
      "emailFileKind": "Eine Datei, die diese E-Mail mitführt, ist keine Art, die die E-Mails einer App mitführen dürfen, daher wird sie weggelassen.",
      "emailLanguageEmpty": "Eine Sprache dieser E-Mail hat keinen Betreff oder nichts mehr zu senden, daher wird diese Sprache weggelassen.",
      "emailHtml": "Die E-Mails einer App dürfen keinen HTML-Block enthalten, daher wird dieser Block weggelassen.",
      "emailLibraryPicture": "Ein Bild aus der Dateibibliothek wird im Text einer E-Mail nicht übertragen, daher wird dieser Block weggelassen.",
      "emailRowsTable": "Ein Block listet die Zeilen einer Tabelle auf, die nicht in der App ist, daher wird dieser Block weggelassen.",
      "emailBlockStyle": "Wie einige Blöcke aussehen (ihre Abstände, Farben und Rahmen), wird nicht in einer App gespeichert.",
      "emailDocument": "Ein für jede E-Mail erstelltes Dokument wird nicht übernommen; nur Dateien werden es.",
      "ruleNoDatabase": "Diese Regel ist an keine Datenbank gebunden, daher wird sie nicht in einer App gespeichert.",
      "ruleUnfinished": "Diese Regel ist nicht fertig, daher wird sie weggelassen.",
      "rulesTooMany": "Die App enthält schon so viele Regeln, wie eine Datei aufnimmt, daher wird diese weggelassen.",
      "ruleTable": "Diese Regel liest eine Tabelle, die nicht in der App ist, daher wird sie weggelassen.",
      "ruleRole": "Eine Rolle, die diese Regel benachrichtigt, ist nicht in der App (eine integrierte Rolle oder eine weggelassene), daher wird sie nicht benachrichtigt.",
      "ruleEmailLeftOut": "Diese Regel sendet eine E-Mail, die Sie weggelassen haben, daher wird sie auch weggelassen.",
      "ruleStep": "Diese Regel hat einen Schritt, den eine App nicht übernehmen kann, daher wird sie weggelassen.",
      "ruleDocument": "Diese Regel erstellt ein Dokument, das nicht in der App ist, daher wird sie weggelassen.",
      "documentTrigger": "Was es auslöst, lässt sich in einer Datei nicht ausdrücken: Es kommt so an, dass es nur von Hand erstellt wird.",
      "documentOff": "Es ist hier ausgeschaltet, daher wird es nicht gespeichert.",
      "cannotSay": "Es lässt sich so nicht in einer Datei ausdrücken, daher wird es nicht gespeichert.",
      "ownLanguage": "Das ist eine hier angelegte Sprache: Sie wird dort, wo die App installiert wird, nur eingeschaltet, wenn jener Server sie auch hat.",
      "defaultLanguageOff": "Die Sprache, mit der alle beginnen, ist hier ausgeschaltet, daher bleibt draußen, welche Sprache zuerst kommt.",
      "instanceLeft": "Eine gespeicherte App kann das so nicht übernehmen, daher bleibt es draußen.",
      "wordsCut": "Es gibt mehr geänderte Texte, als eine gespeicherte App übernimmt: Der Rest bleibt draußen.",
      "instanceEmailHtml": "Diese System-E-Mail enthält einen HTML-Block, den eine gespeicherte App nicht übernehmen kann: Sie bleibt draußen.",
      "instanceEmailLook": "Das Aussehen dieser System-E-Mail (Name, Zeichen und Farbe) bleibt hier: Sie wird mit dem Aussehen des Servers gesendet, auf dem sie installiert wird.",
      "instanceEmailStyle": "Die Blockstile dieser System-E-Mail bleiben hier: Ihre Blöcke werden im schlichten Stil übertragen.",
      "instanceEmailFiles": "Was diese System-E-Mail anhängt, bleibt so, wie der Server, auf dem sie installiert wird, es hat.",
      "secretSetting": "Eine geheime Einstellung wird nie übertragen: Sie wird auf dem Server, auf dem die App installiert wird, neu gesetzt, falls sie dort nötig ist.",
      "instanceNothing": "An Aussehen, Sprachen, Texten, System-E-Mails und Einstellungen dieses Servers wurde nichts geändert, daher wird nichts davon übertragen.",
      "instanceTicked": "Aussehen, Sprachen, Texte, System-E-Mails und Einstellungen dieses Servers werden übertragen. Sie überschreiben die des Servers, auf dem installiert wird, nur wenn die installierende Person sie anhakt.",
      "logoLeft": "Das Logo konnte nicht übernommen werden (es fehlt in der Dateibibliothek, lässt sich nicht lesen oder ist kein PNG-, JPEG-, WebP-, GIF- oder SVG-Bild), daher bleibt es draußen.",
      "faviconLeft": "Das Browser-Tab-Symbol konnte nicht übernommen werden (es fehlt in der Dateibibliothek, lässt sich nicht lesen oder ist kein PNG-, JPEG-, WebP-, GIF- oder SVG-Bild), daher bleibt es draußen.",
      "appFromFile": "Sie wurde aus einer Datei installiert. Ihre Tabellen, Seiten und Regeln bleiben bei ihr; speichern Sie sie dort erneut, wo sie erstellt wurde.",
      "appsTooMany": "Die Datei nennt schon so viele Apps, wie sie kann: Installieren Sie diese zuerst auf dem Zielserver.",
      "appRequired": "Sie muss zuerst in der Zieldatenbank installiert sein, in der Version, die sie hier hat, oder neuer.",
      "addOnNotHere": "Es wird von dem Gespeicherten genannt, ist hier aber nicht installiert, daher wird jede Version davon verlangt.",
      "addOnsTooMany": "Die Datei nennt schon so viele Add-ons, wie sie kann: Installieren Sie dieses von Hand auf dem Zielserver.",
      "payableLeftOut": "Sie wird nicht als zahlbar gespeichert: Ihre Tabelle, eine ihrer Spalten oder ihre Einrichtung kann nicht übertragen werden.",
      "paymentWayNarrowed": "Sie wird hier nur für einige zahlbare Tabellen angeboten; nach der Installation wird sie für alle angeboten, bis das erneut gewählt wird.",
      "payPageContacts": "Logo und Kontaktdaten der Bezahlseite werden nicht gespeichert: Sie werden nach der Installation neu festgelegt.",
      "paymentsLeftOut": "Die Zahlungseinrichtung lässt sich nicht in einer Datei ausdrücken, daher wird sie nicht gespeichert.",
      "publicScopeByHand": "Ein von Hand geschriebener öffentlicher Bereich lässt sich nicht in einer Datei ausdrücken, daher wird er nicht gespeichert.",
      "publicKeyLeftOut": "Dieser Schlüssel lässt sich so nicht in einer Datei ausdrücken, daher wird er nicht gespeichert. Erstellen Sie nach der Installation einen neuen, falls er nötig ist.",
      "publicShared": "Er wird auch über einen anderen Schlüssel bereitgestellt, was so nicht gespeichert wird: Nach der Installation wird er nur über einen Schlüssel bereitgestellt.",
      "publicUnused": "Kein gespeicherter Schlüssel stellt ihn bereit, daher wird er nicht gespeichert.",
      "publicNarrowed": "Wonach Fremde filtern, suchen oder sortieren dürfen, wird nicht gespeichert: Nach der Installation dürfen sie hier weniger.",
      "publicKeysNew": "Bei der Installation werden neue Schlüssel erstellt: Die Apps, die sie aufrufen, brauchen den neuen Schlüssel, und die erlaubten Ursprünge werden neu festgelegt.",
      "pictureLeftOut": "Ein von anderswo verlinktes Bild wird nicht gespeichert: Fügen Sie es nach der Installation erneut ein.",
      "customerLines": "Die Beispielzeilen für Kunde und Lieferung werden nicht gespeichert: Sie könnten eine echte Person nennen.",
      "scheduleLeftOut": "Die Seite, über die er berichtet, wird nicht gespeichert, daher wird er auch nicht gespeichert."
    },
    "icon": {
      "coffee": "Kaffee",
      "bean": "Bohne",
      "flame": "Flamme",
      "package": "Paket",
      "store": "Laden",
      "truck": "Lastwagen",
      "leaf": "Blatt",
      "sprout": "Spross",
      "shoppingBag": "Einkaufstasche",
      "receipt": "Beleg",
      "warehouse": "Lager",
      "cupSoda": "Becher"
    },
    "problem": {
      "instanceId": "Die Datei würde bei {place} eine ID dieses Servers enthalten und kann daher nicht erstellt werden. Lassen Sie weg, was die ID enthält, und prüfen Sie erneut.",
      "instanceIdNoPlace": "Die Datei würde eine ID dieses Servers enthalten und kann daher nicht erstellt werden. Lassen Sie weg, was die ID enthält, und prüfen Sie erneut.",
      "manifest": "Die Datei würde bei {place} die Prüfungen nicht bestehen, die jede App-Datei bestehen muss, und kann daher nicht erstellt werden. Lassen Sie weg, was dort genannt ist, und prüfen Sie erneut.",
      "manifestNoPlace": "Die Datei würde die Prüfungen nicht bestehen, die jede App-Datei bestehen muss, und kann daher nicht erstellt werden. Lassen Sie weg, was dort genannt ist, und prüfen Sie erneut.",
      "plan": "Die Installation der Datei würde bei {place} abgelehnt, daher kann sie nicht erstellt werden. Lassen Sie weg, was dort genannt ist, und prüfen Sie erneut.",
      "planNoPlace": "Die Installation der Datei würde abgelehnt, daher kann sie nicht erstellt werden. Lassen Sie weg, was dort genannt ist, und prüfen Sie erneut.",
      "other": "Die Datei kann so nicht erstellt werden. Lassen Sie weg, was zuletzt hinzugefügt wurde, und prüfen Sie erneut."
    },
    "error": {
      "snapshotMissing": "Diese Datenbank wurde noch nicht gelesen. Aktualisieren Sie ihr Schema und speichern Sie dann.",
      "keyElsewhere": "Eine App mit diesem Schlüssel wurde aus einer anderen Datenbank gespeichert. Geben Sie dieser App einen anderen Schlüssel.",
      "versionSaved": "Diese Version wurde schon gespeichert. Speichern Sie eine neuere Version.",
      "versionOlder": "Eine höhere Version wurde schon gespeichert. Speichern Sie eine Version darüber.",
      "instanceNotYours": "Zum Speichern von Aussehen, Sprachen, Texten und System-E-Mails müssen Sie Einstellungen verwalten dürfen.",
      "rowsNotYours": "Zum Speichern von Zeilen müssen Sie die ganze Tabelle lesen und exportieren dürfen, für persönliche Spalten müssen Sie diese lesen dürfen. Lassen Sie weg, was Sie nicht speichern dürfen.",
      "filesNotYours": "Die App enthält Dateien aus der Dateibibliothek, und zum Speichern müssen Sie Dateien verwalten dürfen.",
      "tableNotYours": "Sie dürfen keine Tabelle speichern, die Sie nicht lesen können, und auch keine Seite oder keinen öffentlichen Endpunkt davon. Lassen Sie sie weg und speichern Sie erneut.",
      "viewNotYours": "Sie dürfen nur Ihre eigenen Ansichten teilen. Lassen Sie eine Ansicht weg, die nicht Ihnen gehört, und speichern Sie erneut.",
      "refused": "Die Datei kann nicht erstellt werden. Beheben Sie unter „Prüfen“, was das Speichern blockiert, und speichern Sie erneut.",
      "needsAnswers": "Unter „Prüfen“ wartet noch etwas auf eine Antwort. Beantworten Sie es und speichern Sie erneut.",
      "downloadNotYours": "Sie dürfen diese Datei nicht erneut herunterladen: Sie enthält etwas, für das Ihnen die Rechte fehlen."
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "Datenbank wählen",
      "chooseWhere": "Wählen Sie, wohin {app} kommt.",
      "counts": {
        "after": "{count, plural, one {# Aufgabe nach der Installation} other {# Aufgaben nach der Installation}}",
        "choices": "{count, plural, one {# Entscheidung} other {# Entscheidungen}}",
        "outside": "{count, plural, one {# Adresse außerhalb} other {# Adressen außerhalb}}",
        "screens": "{count, plural, one {# Oberfläche} other {# Oberflächen}}",
        "tables": "{count, plural, one {# Tabelle} other {# Tabellen}}"
      },
      "hideReview": "Prüfung ausblenden",
      "installOn": "Installieren auf",
      "showReview": "Prüfung anzeigen",
      "update": "Diese Datei ist neuer. Jede Kopie von {app} wird aktualisiert: {databases}."
    },
    "cancel": "Abbrechen",
    "choice": {
      "addTo": "Zu {name} hinzufügen",
      "create": "Arbeitsbereich {name} anlegen",
      "createHint": "Die Datenbanken, in die die Apps kommen, werden ihm zugeordnet.",
      "existing": "Zu einem bestehenden Arbeitsbereich hinzufügen",
      "existingHint": "Wählen Sie ihn unten aus.",
      "existingLabel": "Bestehender Arbeitsbereich",
      "first": "Das Menü aller gruppiert sich ab jetzt nach Arbeitsbereichen. Datenbanken ohne Arbeitsbereich stehen unter „Andere Datenbanken“.",
      "none": "Kein Arbeitsbereich",
      "noneHint": "Die Datenbanken bleiben unter „Andere Datenbanken“.",
      "noneHintFirst": "Die Datenbanken bleiben im Menü, wie sie sind.",
      "noneYet": "Noch keine Arbeitsbereiche auf {server}",
      "title": "Arbeitsbereich"
    },
    "close": "Schließen",
    "copied": "Kopiert",
    "copy": "Kopieren",
    "done": {
      "chooseRest": "Datenbank für den Rest wählen",
      "inExisting": "Sie sind auf {server}, im Arbeitsbereich {workspace}.",
      "inNew": "Sie sind auf {server}, im neuen Arbeitsbereich {workspace}.",
      "installed": "Installiert",
      "notInstalled": "Nicht installiert",
      "notFinished": "nicht fertig",
      "on": "Sie sind auf {server}.",
      "onDatabase": "auf {database}",
      "openWorkspace": "Arbeitsbereich öffnen",
      "rest": "Den Rest installieren",
      "stoppedPartWay": "{done} von {total} installiert. {app} wurde mittendrin abgebrochen. Nichts wurde entfernt, und „Den Rest installieren“ macht dort weiter, wo es angehalten hat.",
      "title": "{done} von {total} Apps sind installiert",
      "waiting": "noch nicht installiert",
      "what": "Was passiert ist",
      "workspace": "Arbeitsbereich",
      "workspaceGone": "Sie sind auf {server}. Der Arbeitsbereich {workspace} wurde gelöscht, daher ist der Rest in keinem Arbeitsbereich."
    },
    "error": "Etwas ist schiefgelaufen",
    "install": {
      "apps": "{count, plural, one {# App} other {# Apps}}",
      "appsIntro": "Jede App wird auf ihrer eigenen Datenbank installiert. Wird eine abgelehnt, hält das die anderen nicht auf.",
      "appsTitle": "Apps in der Datei",
      "back": "Zurück",
      "badge": "Arbeitsbereich-Datei",
      "button": "{count, plural, one {# App installieren} other {# Apps installieren}}",
      "buttonBoth": "{installs, plural, one {# App installieren} other {# Apps installieren}}, {updates, plural, one {# aktualisieren} other {# aktualisieren}}",
      "buttonUpdate": "{count, plural, one {# App aktualisieren} other {# Apps aktualisieren}}",
      "checkIntro": "Die Apps in {workspace} kommen auf {server}. Nichts ändert sich, bevor Sie auf Installieren drücken.",
      "checkTitle": "Vor dem Installieren prüfen",
      "failed": "Die Installation lief nicht",
      "footer": "Schritt {n} von {total} · {file}",
      "noDatabases": {
        "body": "Apps kommen auf verbundene Datenbanken. Verbinden Sie zuerst eine Datenbank und kommen Sie dann zu dieser Datei zurück.",
        "title": "Hier gibt es noch keine Datenbank"
      },
      "progress": "Installationsfortschritt",
      "reading": "Die Arbeitsbereich-Datei wird gelesen…",
      "steps": {
        "bundle": "Paket",
        "done": "Fertig",
        "review": "Prüfen"
      },
      "summary": {
        "refused": "{apps} {count, plural, one {wird abgelehnt.} other {werden abgelehnt.}} Die anderen werden installiert.",
        "refusedAll": "{apps} {count, plural, one {wird abgelehnt.} other {werden abgelehnt.}}",
        "waiting": "{ready} {count, plural, one {wird jetzt installiert.} other {werden jetzt installiert.}} Treffen Sie die Entscheidungen für {apps}, um {others, plural, one {sie} other {sie}} hinzuzufügen.",
        "waitingAll": "Wählen Sie eine Datenbank für {apps} und beantworten Sie die Prüfung."
      },
      "title": "Arbeitsbereich-Datei installieren",
      "workspaceGone": {
        "title": "Der Arbeitsbereich wurde gelöscht",
        "body": "Der Arbeitsbereich {workspace} wurde gelöscht, nachdem die ersten Apps installiert waren. Der Rest wird ohne Arbeitsbereich installiert."
      }
    },
    "refusal": {
      "extra": "Die Datei enthält etwas, das ihre Liste der Apps nicht nennt.",
      "integrity": "Eine App darin ist nicht die Datei, die gespeichert wurde: Ihr Fingerabdruck stimmt nicht.",
      "mismatch": "Eine App darin ist nicht die App, für die die Datei sie ausgibt.",
      "missing": "Eine App, die die Datei nennt, ist nicht darin.",
      "nested": "Eine Arbeitsbereich-Datei in einer Arbeitsbereich-Datei wird nicht installiert.",
      "title": "Diese Arbeitsbereich-Datei kann nicht installiert werden",
      "twoInstances": "Zwei Apps darin bringen die Servereinstellungen mit. Eine Arbeitsbereich-Datei bringt sie mit höchstens einer App mit.",
      "app": "Diese App kann so nicht auf dieser Datenbank installiert werden.",
      "plan": "Diese App kann so nicht auf dieser Datenbank installiert werden. Öffnen Sie sie, um zu sehen, was im Weg steht."
    },
    "save": {
      "button": "Arbeitsbereich speichern",
      "include": "{database} einbeziehen",
      "intro": "Jede Datenbank wird zu einer App in einer einzigen Datei. Auf diesem Server ändert sich nichts.",
      "key": "Schlüssel",
      "lastSaved": "Zuletzt gespeichert {version}",
      "moreChoices": "Weitere Optionen",
      "choicesTitle": "Weitere Optionen für {database}",
      "name": "Name",
      "needChoice": "{count, plural, one {# Punkt braucht eine Entscheidung} other {# Punkte brauchen eine Entscheidung}}",
      "noneIncluded": "Haken Sie mindestens eine Datenbank an.",
      "ready": "Nichts braucht eine Entscheidung.",
      "save": "Speichern",
      "settings": {
        "from": "Aus {database}",
        "help": "Aussehen, Sprachen, Formulierungen und Systemmails dieses Servers reisen mit höchstens einer App.",
        "label": "Servereinstellungen",
        "none": "Keine"
      },
      "subtitle": "Arbeitsbereich · {count, plural, one {{n} Datenbank} other {{n} Datenbanken}}",
      "title": "{workspace} als eine Datei speichern",
      "tooBig": "Diese Arbeitsbereich-Datei wäre größer als {size}. Lassen Sie eine Datenbank oder ihre Beispielzeilen weg und versuchen Sie es erneut.",
      "useMoreChoices": "Nutzen Sie „Weitere Optionen“ bei einer App, um ihre Entscheidungen zu treffen.",
      "useChoices": "Diese Optionen übernehmen",
      "version": "Version",
      "leaks": "Die Arbeitsbereich-Datei würde in einem Namen eines Arbeitsbereichs, einer Datenbank oder einer Bezeichnung ein Geheimnis oder eine ID dieses Servers enthalten. Benennen Sie ihn um und speichern Sie erneut."
    },
    "saved": {
      "copyApp": "Fingerabdruck von {file} kopieren",
      "copyFile": "Fingerabdruck der Datei kopieren",
      "done": "Fertig",
      "download": "Herunterladen",
      "fingerprint": "Fingerabdruck",
      "inside": "Enthaltene Apps",
      "intro": "Laden Sie sie herunter, um sie auf einem anderen Server zu installieren.",
      "keep": "Bewahren Sie die Fingerabdrücke mit der Datei auf. Der neue Server fragt danach, um zu prüfen, dass die Datei die gespeicherte ist.",
      "title": "{workspace} ist als eine Datei gespeichert"
    },
    "saves": {
      "again": "Neuere Version speichern",
      "copy": "Fingerabdruck kopieren",
      "download": "Erneut herunterladen",
      "label": "Hier gespeicherte Arbeitsbereich-Dateien",
      "saved": "gespeichert {date} · {size}"
    },
    "status": {
      "checking": "Wird geprüft",
      "choice": "Braucht eine Entscheidung",
      "installed": "Installiert · {version}",
      "ready": "Bereit",
      "refused": "Abgelehnt",
      "stopped": "Abgebrochen",
      "update": "Aktualisierung · {from} → {to}",
      "updated": "Aktualisiert"
    },
    "waiting": {
      "discard": "Verwerfen",
      "label": "Wartende Arbeitsbereich-Dateien",
      "review": "Prüfen und installieren",
      "staged": "{workspace} ist hochgeladen und wartet auf die Installation.",
      "stopped": "{workspace}: {done} von {total} installiert. Die Installation wurde mittendrin abgebrochen."
    },
    "docsLink": "So funktionieren Arbeitsbereich-Dateien",
    "saveRefusal": {
      "changed": "Die Arbeitsbereich-Datei ist anders ausgefallen als die gespeicherte. Speichern Sie den Arbeitsbereich erneut.",
      "tooLarge": "Diese Arbeitsbereich-Datei wäre größer als 128 MB. Lassen Sie eine Datenbank oder ihre Beispielzeilen weg und versuchen Sie es erneut.",
      "appTooLarge": "Eine App wäre größer als 32 MB. Lassen Sie ihre Beispielzeilen weg und versuchen Sie es erneut.",
      "empty": "Wählen Sie mindestens eine Datenbank zum Speichern aus.",
      "tooMany": "Eine Arbeitsbereich-Datei würde zu viele Apps enthalten. Lassen Sie eine Datenbank weg.",
      "notMember": "Einige dieser Datenbanken sind nicht in diesem Arbeitsbereich.",
      "duplicate": "Jede Datenbank wird zu einer App: Nennen Sie sie nur einmal.",
      "duplicateKey": "Zwei Apps hätten denselben Schlüssel. Geben Sie jeder einen eigenen.",
      "instanceFrom": "Die Servereinstellungen werden mit einer der gespeicherten Apps übertragen."
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "E-Mail-Vorlagen",
      "nothing": "Noch nichts Eigenes.",
      "onlyHere": "Nur auf {database}.",
      "pages": "Seiten",
      "pagesOnly": "Nur Seiten. Diese App hat keine eigenen Bildschirme.",
      "roles": "Rollen",
      "scheduledReports": "Geplante Berichte",
      "title": "Was sie hinzugefügt hat"
    },
    "afterInstall": {
      "allSet": "Alles erledigt",
      "allSetBody": "Jeder Schritt nach der Installation ist erledigt.",
      "count": "{done} von {total} erledigt",
      "doneBy": "Erledigt von {name} {when}",
      "hidden": "„Nach der Installation“ ist ausgeblendet",
      "hide": "Ausblenden",
      "item": {
        "address": "Die E-Mail-Adresse in '{name}' eintragen",
        "bankAccount": "Das Bankkonto für '{name}' eintragen",
        "delivery": "Festlegen, wohin '{name}' geschickt wird",
        "document": "Das Dokument wählen, das '{name}' sendet",
        "other": "'{name}' ausfüllen",
        "paymentKey": "Die Schlüssel für '{name}' eintragen",
        "recipients": "{count, plural, one {Empfänger des geplanten Berichts wählen} other {Empfänger der # geplanten Berichte wählen}}",
        "sender": "{count, plural, one {Absenderadresse für # E-Mail-Vorlage festlegen} other {Absenderadresse für # E-Mail-Vorlagen festlegen}}",
        "systemGrant": "Der Rolle {name} ihre Konsolenrechte geben",
        "outbound": "Prüfen, was '{name}' nach außen sendet, dann einschalten",
        "webhook": "Die Webadresse in '{name}' eintragen",
        "webhookHeader": "Den Header-Wert in '{name}' ausfüllen",
        "paymentsSwitch": "Zahlungen für diese App unter Zahlungen einschalten"
      },
      "link": {
        "automation": "Regel öffnen",
        "documents": "Dokumente öffnen",
        "emailTemplates": "E-Mail-Einstellungen öffnen",
        "payments": "Zahlungen öffnen",
        "reports": "Berichte öffnen",
        "roles": "Rollen öffnen",
        "settings": "Einstellungen öffnen"
      },
      "needs": {
        "apps": "Braucht jemanden, der Apps verwaltet",
        "automations": "Braucht jemanden, der Automatisierungen verwaltet",
        "payments": "Braucht jemanden, der Zahlungen verwaltet",
        "reports": "Braucht jemanden, der Berichte verwaltet",
        "roles": "Braucht jemanden, der Rollen verwaltet",
        "settings": "Braucht jemanden, der Einstellungen verwaltet"
      },
      "seenDone": "Erledigt",
      "title": "Nach der Installation"
    },
    "copies": {
      "on": "auf {database}",
      "screensFirstOnly": "Die Bildschirme dieser App öffnen sich nur für ihre erste Installation. Ihre Seiten, Tabellen und Regeln funktionieren hier.",
      "screensFirstOnlyOn": "Die Bildschirme dieser App öffnen sich nur für ihre erste Installation, auf {database}. Ihre Seiten, Tabellen und Regeln funktionieren hier.",
      "uninstall": "{app} von {database} deinstallieren",
      "uninstallNote": "Entfernt {app} von {database}: ihre Seiten und Regeln dort. Die Tabellen und ihre Zeilen bleiben.",
      "updateEvery": "Jede Kopie aktualisieren",
      "docsLink": "So werden die Kopien einer App aktualisiert"
    },
    "editable": {
      "action": "Hier bearbeitbar machen",
      "after": "Öffnen Sie diesen Server mit dem Designer, um die Bildschirme zu ändern.",
      "body": "Die Datei enthält den Quellcode dieser Bildschirme. Kopieren Sie ihn in den Projektordner dieses Servers, um sie im Designer zu ändern.",
      "confirm": "Bearbeitbar machen",
      "confirmBody": "Der Quellcode wird nach {folder} kopiert, damit der Designer ihn ändern kann. Ab dann kommt die App aus diesem Ordner: neuere Dateien davon können hier nicht hochgeladen werden.",
      "confirmTitle": "{app} hier bearbeitbar machen?",
      "done": "{app} ist hier bearbeitbar",
      "folderExists": "{folder} gibt es hier schon. Benennen Sie diesen Ordner zuerst um oder entfernen Sie ihn.",
      "noProject": "Zum Bearbeiten von Bildschirmen braucht es einen Projektordner. Öffnen Sie diesen Server mit dem Designer, um einen anzulegen.",
      "severalInstalls": "{app} ist auf {count, plural, one {# Datenbank} other {# Datenbanken}} installiert. Entfernen Sie zuerst die anderen.",
      "title": "Diese Bildschirme bearbeiten"
    },
    "look": {
      "body": "Aus der Datei übernommen am {date}: {parts}.",
      "changedSince": "seitdem geändert, bleibt wie es ist",
      "confirmBody": "Diese wurden am {date} aus der Datei übernommen. Rückgängig stellt wieder her, was dieser Server vorher hatte.",
      "confirmSubtitle": "Aussehen und Sprachen · {app}",
      "confirmTitle": "Wiederherstellen, was vorher hier war?",
      "part": {
        "colours": "Farben",
        "languages": "{count, plural, one {# Sprache} other {# Sprachen}}",
        "logo": "Logo",
        "settings": "{count, plural, one {# Einstellung} other {# Einstellungen}}",
        "systemEmails": "{count, plural, one {# System-E-Mail} other {# System-E-Mails}}",
        "wordings": "{count, plural, one {# Formulierung} other {# Formulierungen}}"
      },
      "putBack": "Wiederherstellen",
      "row": {
        "colours": "Farben",
        "languages": "{count, plural, one {# Sprache · {names}} other {# Sprachen · {names}}}",
        "logo": "Logo",
        "settings": "{count, plural, one {# Einstellung} other {# Einstellungen}}",
        "systemEmails": "{count, plural, one {# System-E-Mail} other {# System-E-Mails}}",
        "wordings": "{count, plural, one {# Formulierung} other {# Formulierungen}}"
      },
      "title": "Aussehen und Sprachen",
      "undo": "Rückgängig",
      "undone": "Aussehen und Sprachen sind wieder wie vorher",
      "untouched": "Seiten, Regeln und Daten bleiben unberührt."
    },
    "own": {
      "badge": "Ihre eigene App",
      "madeAtList": "Erstellt bei {label} · {date}",
      "madeOn": "Erstellt am {date}"
    },
    "page": {
      "madeAt": "Version {version} · Ihre eigene App · erstellt bei {label} am {date}",
      "madeOn": "Version {version} · Ihre eigene App · erstellt am {date}",
      "ownVersion": "Version {version} · Ihre eigene App",
      "uninstallNote": "Entfernt die Seiten und Regeln der App. Die Tabellen und ihre Zeilen bleiben.",
      "uninstallNoteBefore": "Entfernt die Seiten und Regeln der App. Die Tabellen und ihre Zeilen bleiben – sie waren schon vor der App da.",
      "uploadNewer": "Neuere Version hochladen",
      "versionOnly": "Version {version}"
    },
    "data": {
      "before": "{count, plural, one {# Tabelle} other {# Tabellen}}. {before} davon waren schon vor der App da."
    }
  },
  "publicWider": {
    "title": "Zeigt Besuchern mehr",
    "intro": "Diese Version ändert {count, plural, one {einen öffentlichen Endpunkt} other {öffentliche Endpunkte}}, die Besucher schon nutzen, sodass sie mehr sehen oder tun könnten:",
    "columns": "zeigt {columns}",
    "methods": "nimmt {methods} an",
    "rows": "lässt mehr Zeilen durch",
    "more": "erreicht mehr",
    "allow": "Erlauben",
    "hold": "Setzen Sie das Häkchen bei „Erlauben“, damit Besucher mehr sehen, oder behalten Sie die laufende Version.",
    "notYours": "Nur wer API-Schlüssel verwalten darf, kann das erlauben."
  },
  "exportEverything": {
    "title": "Alles exportieren",
    "subtitle": "Eine Datei mit allem, was Sie in dieser Installation erstellt haben.",
    "superAdminOnly": "Nur ein Super-Admin kann alles exportieren.",
    "hub": {
      "heading": "Alles exportieren",
      "body": "Eine Datei mit allem, was Sie in dieser Installation erstellt haben, zum Aufbewahren oder zum Umzug zu einem anderen Host.",
      "cta": "Export öffnen"
    },
    "holds": {
      "title": "Was der Download enthält",
      "pages": "Seiten",
      "tables": "Einstellungen der Tabellen",
      "roles": "Rollen",
      "views": "Ansichten",
      "apps": "Einstellungen der Apps",
      "files": "Hochgeladene Dateien"
    },
    "inFile": "In der Datei",
    "leftOut": "Nicht enthalten",
    "out": {
      "passwords": "Passwörter der Personen",
      "secrets": "Geheimnisse und Schlüssel",
      "rows": "Die Zeilen der Datenbank, außer Sie {link}",
      "rowsLink": "exportieren die Datenbank"
    },
    "downloadEverything": "Alles herunterladen",
    "startFailed": "Der Export konnte nicht gestartet werden.",
    "expired": "Die Datei ist abgelaufen, bevor sie heruntergeladen wurde. Laden Sie alles erneut herunter.",
    "failed": "Die Datei konnte nicht erstellt werden.",
    "preparing": "Ihre Datei wird vorbereitet … {percent} %",
    "progressLabel": "Ihre Datei wird vorbereitet",
    "ready": "Bereit · {size}",
    "download": "Herunterladen",
    "copyLabel": "Befehl kopieren",
    "copied": "Kopiert",
    "copy": "Kopieren",
    "move": {
      "title": "Zu einem anderen Host umziehen",
      "server": "Auf Ihrem eigenen Server",
      "desktop": "In der Desktop-App",
      "desktopItem": "Projekt öffnen",
      "desktopLine": "Wählen Sie {item} und dann die Datei."
    },
    "putOnline": {
      "title": "Online stellen",
      "line": "Diese Installation unter einer eigenen öffentlichen Adresse betreiben."
    },
    "desktop": {
      "title": "Dieses Projekt exportieren …",
      "line": "Auf diesem Computer erstellt das Projekt seine eigene Datei: Öffnen Sie im Designer das Projektmenü (sein Name oben links) und wählen Sie „Dieses Projekt exportieren …“.",
      "open": "Designer öffnen"
    }
  },
  "ownCode": {
    "addOnsOff": "Hochladen ist auf diesem Server vom Betreiber abgeschaltet. Installiere Add-ons aus dem Katalog.",
    "appsOff": "Hochladen ist auf diesem Server vom Betreiber abgeschaltet. Installiere Apps aus dem Katalog."
  },
  "operatorHidden": {
    "title": "Ihre öffentlichen Seiten wurden vom Betreiber ausgeblendet.",
    "reason": "Grund: {reason}",
    "reply": "Antworten Sie auf die E-Mail des Betreibers, falls es sich um einen Irrtum handelt.",
    "chip": "Ausgeblendet"
  }
} as const;
