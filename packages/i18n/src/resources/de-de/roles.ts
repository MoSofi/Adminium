// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/roles.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "action": {
    "delete": "Löschen",
    "rename": "Umbenennen"
  },
  "builtinLocked": "Integrierte Rollen können nicht gelöscht werden.",
  "category": {
    "access": "Zugriff",
    "data": "Daten",
    "operations": "Betrieb",
    "workspace": "Server",
    "records": "Seiten & Datensätze",
    "apps": "Apps"
  },
  "column": {
    "actions": "Aktionen",
    "members": "Mitglieder",
    "name": "Rolle"
  },
  "create": {
    "descriptionLabel": "Beschreibung",
    "description": "Eine neue Rolle startet ganz ohne Berechtigungen.",
    "failed": "Die Rolle konnte nicht erstellt werden",
    "namePlaceholder": "z. B. Support-Mitarbeiter",
    "name": "Name",
    "submit": "Rolle erstellen",
    "title": "Neue Rolle"
  },
  "createButton": "Neue Rolle",
  "delete": {
    "confirm": "Rolle löschen",
    "description": "Die Rolle und ihre Berechtigungszeilen werden entfernt.",
    "failed": "Die Rolle konnte nicht gelöscht werden",
    "hasMembers": "„{name}“ hat weiterhin {count, plural, one {# Mitglied} other {# Mitglieder}}. Wählen Sie die Rolle, in die sie wechseln — Adminium lässt kein Konto ohne Rolle zurück.",
    "noMembers": "Niemand hat „{name}“, es wird also nichts verschoben.",
    "reassignPlaceholder": "Rolle wählen…",
    "reassignTo": "Mitglieder verschieben nach",
    "title": "Rolle löschen"
  },
  "list": {
    "title": "Rollen"
  },
  "loadFailed": {
    "body": "Die Matrix unten ist unvollständig — beim Speichern würden Berechtigungen entfernt, die lediglich nicht geladen wurden. Laden Sie neu, bevor Sie Änderungen vornehmen.",
    "title": "Einige Berechtigungen konnten nicht gelesen werden"
  },
  "matrix": {
    "discard": "Verwerfen",
    "empty": {
      "body": "Diese Instanz hat überhaupt keine vergebbaren Berechtigungen gemeldet, was nicht passieren sollte — laden Sie neu, und prüfen Sie das Server-Log, falls es bestehen bleibt.",
      "title": "Keine Berechtigungen anzuzeigen"
    },
    "label": "Rollenberechtigungen",
    "noChanges": "Keine ausstehenden Änderungen",
    "pending": "{count, plural, one {# ausstehende Änderung} other {# ausstehende Änderungen}}",
    "rowHeader": "Berechtigung",
    "title": "Berechtigungen"
  },
  "memberCount": "{count, plural, one {# Benutzer} other {# Benutzer}}",
  "permission": {
    "apiKeysManage": "API-Schlüssel verwalten",
    "auditRead": "Audit-Log lesen",
    "connectionsManage": "Datenbankverbindungen verwalten",
    "exportsManage": "Exporte aller Benutzer verwalten",
    "importsManage": "Importe aller Benutzer verwalten",
    "jobsManage": "Hintergrundjobs starten und abbrechen",
    "manifestsManage": "Apps und Add-ons installieren und verwalten",
    "jobsRead": "Alle Hintergrundjobs sehen",
    "llmRun": "KI-Assistenz ausführen",
    "pagesManage": "Seiten erstellen und ordnen",
    "projectRead": "Seiten- und Schemaänderungen für einen Projekt-Pull lesen",
    "reportsManage": "Geplante Berichte verwalten",
    "rolesManage": "Rollen und Berechtigungen verwalten",
    "schemaRemap": "Schema-Bezeichnungen und -Überschreibungen bearbeiten",
    "schemaDdl": "Tabellen erstellen, bearbeiten und löschen",
    "settingsManage": "Server-Einstellungen verwalten",
    "usersManage": "Benutzer verwalten",
    "filesManage": "Dateien aller Benutzer verwalten",
    "storageManage": "Speicherziele verwalten",
    "designerUse": "Apps mit Adminium Designer erstellen",
    "paymentsManage": "Zahlungen einrichten",
    "paymentsRefund": "Erstattungen geben",
    "paymentsView": "Zahlungsaktivität sehen und exportieren",
    "smsManage": "Textnachrichten einrichten",
    "textsRead": "Textnachrichten von Kunden lesen",
    "textsReply": "Textnachrichten von Kunden beantworten",
    "shippingManage": "Versand einrichten",
    "privacyManage": "Daten einer Person finden, herunterladen und verwalten",
    "privacyPeople": "Daten einer Person finden, herunterladen und löschen",
    "privacyRecords": "Aufbewahrung und Zugriffe einsehen und Löschsperren setzen",
    "analyticsView": "Besucher sehen und was gezählt wird",
    "translationsManage": "Übersetzungen bearbeiten, importieren und exportieren",
    "translationsAi": "Übersetzungen mit KI füllen",
    "reviewsDelete": "Bewertungen endgültig löschen",
    "aiMake": "Inhalte mit KI erstellen",
    "booksRead": "Sehen, was in die Buchhaltung geht",
    "booksManage": "Zuordnen, senden und auslassen, was in die Buchhaltung geht"
  },
  "rename": {
    "failed": "Die Rolle konnte nicht umbenannt werden",
    "title": "Rolle umbenennen"
  },
  "saveFailed": {
    "title": "Es konnten nicht alle Rollen gespeichert werden"
  },
  "subtitle": "Was jede Rolle darf. Ein Benutzer erhält die Vereinigung aller Rollen, die er innehat.",
  "title": "Rollen & Berechtigungen",
  "data": {
    "pagesView": "Alle Seiten sehen",
    "read": "Datensätze lesen",
    "readPii": "Personenbezogene Daten in Datensätzen sehen",
    "history": "Sehen, wer einen Datensatz geändert hat, wo eine Tabelle das zurückhält",
    "create": "Datensätze anlegen",
    "update": "Datensätze bearbeiten",
    "delete": "Datensätze löschen",
    "export": "Datensätze exportieren",
    "import": "Datensätze importieren",
    "pagesEdit": "Seitenlayouts ändern",
    "narrow": "{count, plural, one {# Berechtigung} other {# Berechtigungen}} für eine einzelne Seite oder Tabelle gelten zusätzlich zu den Zeilen unten. Beim Speichern bleiben sie erhalten."
  },
  "apps": {
    "every": "Mitarbeiterbildschirme aller Apps öffnen",
    "one": "Mitarbeiterbildschirme von {app} öffnen",
    "shippingBook": "{app}: Etiketten kaufen, innerhalb der von Ihnen festgelegten Grenzen",
    "shippingCancel": "{app}: die Erstattung eines Etiketts beantragen",
    "shippingCustoms": "{app}: Zoll deklarieren"
  },
  "rows": {
    "locked": "Super Admin erreicht jede Zeile.",
    "saveFirst": "Speichern oder verwerfen Sie zuerst die Änderungen an den Berechtigungen.",
    "action": "Zeilen",
    "actionLabel": {
      "read": "Lesen",
      "update": "Ändern",
      "delete": "Löschen"
    },
    "way": {
      "person": "die Person in {column}",
      "listingDated": "alle, die am jeweiligen Tag in {table} dafür eingetragen sind",
      "listing": "alle, die in {table} dafür eingetragen sind",
      "parent": "wer {table} dazu erreicht",
      "whileIn": "solange {column} {values} ist",
      "whileEmpty": "solange {column} leer ist",
      "whileSet": "solange {column} ausgefüllt ist"
    },
    "follows": "Folgt: {table}",
    "belongs": "Eine Zeile gehört {ways}.",
    "sentence": {
      "all": "Jede Zeile von {table}.",
      "allWhile": "Jede Zeile von {table}",
      "team": "Nur Zeilen, die dieser Person gehören oder jemandem in einem Team, das sie leitet",
      "own": "Nur Zeilen, die dieser Person gehören",
      "unowned": "und Zeilen, die noch niemandem gehören",
      "while": "nur solange {column} {values} ist",
      "by": "und nur die, in denen {column} sie nennt",
      "notThrough": "aber nicht als jemand, der in {listings} eingetragen ist",
      "listedWhile": "und als jemand, der in {listing} eingetragen ist, nur solange dort {column} {values} ist",
      "listedWhileEmpty": "und als jemand, der in {listing} eingetragen ist, nur solange dort {column} leer ist",
      "listedWhileSet": "und als jemand, der in {listing} eingetragen ist, nur solange dort {column} ausgefüllt ist",
      "viaOwn": "Nur Zeilen von {table}, deren {via} sie in {column} nennt",
      "viaTeam": "Nur Zeilen von {table}, deren {via} in {column} sie oder jemanden in einem Team nennt, das sie leitet",
      "allWho": "Jede Zeile von {table}, gleich wer {column} ist.",
      "only": "Nur Zeilen von {table}, bei denen {ways}",
      "onlyTeam": "Nur Zeilen von {table}, bei denen {ways} – oder jemand in einem Team, das sie leitet",
      "onlyTeamWays": "Nur Zeilen von {table}, bei denen {ways} – oder dasselbe für jemanden in einem Team, das sie leitet"
    },
    "title": "Welche Zeilen „{role}“ erreicht",
    "intro": "Eine Rolle erreicht jede Zeile einer Tabelle, die sie öffnen darf, sofern sie hier nicht eingeschränkt wird. Eine Einschränkung gilt für eine Person nur, wenn jede Rolle, die ihr die Tabelle gibt, eingeschränkt ist.",
    "loadFailed": "Die Tabellen konnten nicht gelesen werden.",
    "empty": {
      "title": "Nichts einzuschränken",
      "body": "Keine Tabelle, die diese Rolle öffnen darf, sagt, wem ihre Zeilen gehören."
    },
    "tryAs": "Ausprobieren als",
    "tryAsNone": "Niemand",
    "samplePerson": "{name} (Beispiel)",
    "failed": "Die Zeileneinschränkungen konnten nicht gespeichert werden",
    "private": "Wird von den Personen gelesen, denen die jeweilige Zeile gehört, und von niemandem sonst. Hier gibt es nichts zu wählen.",
    "reachLabel": "{action}: welche Zeilen",
    "reach": {
      "all": "Alle Zeilen",
      "own": "Die eigenen",
      "team": "Die ihres Teams",
      "allWhile": "Jede Zeile, nur solange …"
    },
    "unowned": "und Zeilen, die noch niemandem gehören",
    "widened": "Diese Rolle öffnet die Tabelle über eine weiter gefasste Berechtigung. Beim Speichern einer Einschränkung erhält sie die Tabelle zusätzlich namentlich.",
    "count": "{name} würde {reached} von {total} Zeilen von {table} sehen.",
    "capped": "Diese Person leitet mehr Personen, als eine Reichweite fasst; es wird nicht ihr ganzes Team gezählt.",
    "lifted": "{name} hat außerdem {roles}, was jede Zeile gibt. Diese Einschränkung gilt für diese Person nicht.",
    "several": "Eine davon genügt. Die App hat sie festgelegt, und sie bleiben so, wie sie sie geschrieben hat.",
    "wayIs": {
      "person": "{column} diese Person ist",
      "listing": "diese Person in {table} eingetragen ist",
      "listingDated": "diese Person am jeweiligen Tag in {table} eingetragen ist",
      "parent": "diese Person {table} dazu erreicht"
    }
  },
  "partsOff": "Sein Teil der App ist ausgeschaltet: Die Rolle gewährt nichts, bis dieser Teil eingeschaltet ist.",
  "people": {
    "unnamed": "Unbenannte Person"
  },
  "limits": {
    "note": "Sie können nur Berechtigungen vergeben, die Sie selbst haben. Alles andere wird angezeigt, lässt sich aber nicht ändern.",
    "notHeld": "Sie haben diese Berechtigung nicht und können sie daher nicht vergeben.",
    "roleAbove": "Diese Rolle hat Berechtigungen, die Sie nicht haben, daher können Sie sie nicht ändern.",
    "refused": "Sie können nur Berechtigungen vergeben, die Sie selbst haben, und keine Rolle ändern, die mehr Berechtigungen hat als Sie.",
    "noTargets": "Es gibt keine Rolle, die Sie vergeben können und zu der diese Mitglieder wechseln könnten. Diese Rolle kann daher noch nicht gelöscht werden.",
    "fullAccess": "„Apps und Add-ons installieren und verwalten“ entspricht Vollzugriff: Apps und Add-ons führen Code auf diesem Server aus. Vergeben Sie dies nur an jemanden, den Sie auch zum Super Admin machen würden."
  },
  "aiLimit": {
    "tokens": "Tokens",
    "bad": "Eine ganze Zahl von {min} bis {max}, oder leer für den Standard.",
    "failed": "Das Limit konnte nicht gespeichert werden.",
    "title": "KI-Limit pro Lauf (Tokens)",
    "help": "Was eine Füllung einer Rolle ohne „KI-Assistenz ausführen“ verbrauchen darf. Sie nutzt die Standardverbindung. Leer bedeutet den Standard, {n} Tokens.",
    "none": "Keine Rolle füllt Übersetzungen mit KI ohne „KI-Assistenz ausführen“: Eine Rolle mit beidem wählt ihre eigene Obergrenze."
  }
} as const;
