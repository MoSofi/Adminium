// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "Schließen",
    "notifications": "Benachrichtigungen",
    "retry": "Erneut versuchen",
    "undo": "Rückgängig",
    "close": "Schließen",
    "cancel": "Abbrechen",
    "back": "Zurück",
    "loading": "Wird geladen",
    "clearSearch": "Suche löschen",
    "clear": "Leeren",
    "save": "Speichern",
    "supabasePoolerUser": "Beim Pooler von Supabase besteht der Benutzer aus der Rolle, einem Punkt und Ihrer Projekt-Ref – zum Beispiel adminium_rw.abcdefghijklmnop –, und das Passwort ist das dieser Rolle."
  },
  "auth": {
    "headline": "Machen Sie aus jeder Datenbank ein Dashboard.",
    "description": "Verbinden Sie PostgreSQL, und Adminium erzeugt eine gestaltbare, rechtebewusste Admin-App — ganz ohne Code.",
    "trust": "Open Source · Selbst gehostet · Ihre Daten bleiben Ihre",
    "signIn": {
      "title": "Willkommen zurück",
      "subtitle": "Melden Sie sich bei Ihrem Adminium-Server an.",
      "passwordSetTitle": "Passwort gespeichert",
      "passwordSetSubtitle": "Melde dich mit deiner E-Mail-Adresse und dem gerade gewählten Passwort an.",
      "email": "E-Mail",
      "emailInvalid": "Geben Sie eine gültige E-Mail-Adresse ein.",
      "password": "Passwort",
      "passwordRequired": "Geben Sie Ihr Passwort ein.",
      "showPassword": "Passwort anzeigen",
      "hidePassword": "Passwort verbergen",
      "remember": "Angemeldet bleiben",
      "forgot": "Vergessen?",
      "submit": "Anmelden",
      "invalid": "E-Mail oder Passwort ist ungültig.",
      "rateLimited": "Zu viele Versuche — versuchen Sie es in einer Minute erneut.",
      "failed": "Anmeldung fehlgeschlagen. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
      "identifier": "E-Mail oder Anmeldename",
      "identifierInvalid": "Geben Sie Ihre E-Mail-Adresse oder Ihren Anmeldenamen ein.",
      "invalidIdentifier": "Anmeldename oder E-Mail und Passwort passen nicht zusammen.",
      "passwordSetSubtitleName": "Melden Sie sich mit Ihrer E-Mail-Adresse oder Ihrem Anmeldenamen und dem soeben gewählten Passwort an.",
      "haveCode": "Haben Sie einen Code?",
      "idle": "Sie wurden abgemeldet, weil eine Weile nichts getan wurde. Auf dem Bildschirm ist nichts geblieben.",
      "kept": "Sie sind abgemeldet, aber auf diesem Gerät liegen noch Eingaben, die nie gesendet wurden. Schließen Sie alle anderen Tabs dieser Seite, um sie zu löschen."
    },
    "forgot": {
      "title": "Passwort zurücksetzen",
      "email": "E-Mail",
      "emailInvalid": "Geben Sie eine gültige E-Mail-Adresse ein.",
      "submit": "Link zum Zurücksetzen senden",
      "sentTitle": "Prüfen Sie Ihr E-Mail-Postfach",
      "resend": "Erneut senden",
      "back": "Zurück zur Anmeldung",
      "done": "Zurück zur Anmeldung",
      "rateLimited": "Zu viele Anfragen — versuchen Sie es später erneut.",
      "failed": "Etwas ist schiefgelaufen. Versuchen Sie es erneut.",
      "smtpUnconfigured": "Für dieses Adminium ist kein E-Mail-Server konfiguriert, daher kann kein Link zum Zurücksetzen gesendet werden. Bitten Sie eine Administratorin oder einen Administrator, Ihr Passwort zurückzusetzen.",
      "subtitle": "Geben Sie Ihre E-Mail-Adresse ein, und wir senden Ihnen einen Link zum Zurücksetzen.",
      "sentBody": "Wir haben einen Link zum Zurücksetzen an {email} gesendet. Er ist 15 Minuten lang gültig.",
      "resendHint": "Nicht erhalten?",
      "subtitleName": "Geben Sie Ihre E-Mail-Adresse oder Ihren Anmeldenamen ein.",
      "nameSentTitle": "So geht es weiter",
      "nameSentBody": "Wenn dieses Konto eine E-Mail-Adresse hat, ist ein Link zum Zurücksetzen unterwegs. Wenn Sie sich mit einem Namen anmelden und keine E-Mail-Adresse haben, bitten Sie Ihren Arbeitgeber um einen neuen Anmeldelink."
    },
    "reset": {
      "title": "Passwort wählen",
      "subtitle": "Mindestens {min} Zeichen.",
      "password": "Passwort",
      "confirm": "Passwort bestätigen",
      "showPassword": "Passwort anzeigen",
      "hidePassword": "Passwort verbergen",
      "strength": "Passwortstärke",
      "weak": "Schwach",
      "fair": "Ausreichend",
      "good": "Gut",
      "strong": "Stark",
      "tooShort": "Verwenden Sie mindestens {min} Zeichen.",
      "submit": "Passwort speichern",
      "failed": "Das wurde nicht gespeichert. Versuchen Sie es erneut.",
      "mismatch": "Die Passwörter stimmen nicht überein."
    },
    "otp": {
      "title": "Zwei-Faktor-Authentifizierung",
      "subtitle": "Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App ein.",
      "code": "Einmalcode",
      "recoveryCode": "Wiederherstellungscode",
      "useRecovery": "Gerät verloren? Wiederherstellungscode verwenden",
      "useAuthenticator": "Stattdessen die Authenticator-App verwenden",
      "submit": "Bestätigen",
      "invalid": "Dieser Code hat nicht funktioniert. Versuchen Sie es erneut.",
      "failed": "Bestätigung fehlgeschlagen. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut."
    },
    "staff": {
      "subtitle": "{app} · Anmeldung für Mitarbeitende",
      "shared": "Geteiltes Tablet? Alle melden sich mit ihrem eigenen Konto an.",
      "remember": "Auf diesem Tablet angemeldet bleiben",
      "invalid": "Die Anmeldung hat nicht geklappt. Prüfen Sie E-Mail und Passwort und versuchen Sie es erneut.",
      "rateLimited": "Zu viele Versuche. Versuchen Sie es in einer Minute erneut.",
      "offline": "{app} ist nicht erreichbar. Prüfen Sie das Netzwerk.",
      "opening": "{app} wird geöffnet…",
      "openingApp": "Die App wird geöffnet…",
      "signedInAs": "Angemeldet als {name}",
      "codeInvalid": "Dieser Code hat nicht funktioniert. Versuchen Sie den neuesten aus Ihrer App."
    }
  },
  "slipCode": {
    "title": "Code eingeben",
    "subtitle": "Er steht auf dem Zettel, den Ihr Arbeitgeber Ihnen gegeben hat.",
    "label": "Code",
    "invalid": "Geben Sie den Code von Ihrem Zettel ein.",
    "submit": "Weiter",
    "back": "Zurück zur Anmeldung",
    "failedTitle": "Dieser Code funktioniert nicht",
    "failedBody": "Vergleichen Sie ihn mit Ihrem Zettel. Wenn er weiterhin nicht funktioniert, bitten Sie Ihren Arbeitgeber um einen neuen."
  },
  "confirmPerson": {
    "title": "Ist das Ihr Mitarbeiterdatensatz?",
    "checking": "Es wird geprüft, wer angemeldet ist…",
    "signedOutBody": "Melden Sie sich mit Ihrem eigenen Konto an, um zu antworten. Bis dahin ändert sich nichts.",
    "signIn": "Anmelden",
    "signedInBody": "Sie sind als {name} angemeldet. Mit „Ja“ verknüpfen Sie einen Mitarbeiterdatensatz Ihres Arbeitgebers mit diesem Konto. Tun Sie das nur, wenn Ihr Arbeitgeber Sie darum gebeten hat.",
    "confirm": "Ja, das bin ich",
    "otherAccount": "Anderes Konto verwenden",
    "doneTitle": "Sie sind verknüpft",
    "doneBody": "Ihr Mitarbeiterdatensatz gehört jetzt zu diesem Konto.",
    "deadTitle": "Dieser Link funktioniert nicht",
    "deadBody": "Er ist möglicherweise abgelaufen, wurde bereits verwendet, durch einen neueren ersetzt oder ist für ein anderes Konto bestimmt. Bitten Sie Ihren Arbeitgeber um einen neuen Link oder melden Sie sich mit einem anderen Konto an.",
    "failed": "Das hat nicht geklappt. Versuchen Sie es erneut.",
    "retry": "Erneut versuchen",
    "continue": "Weiter"
  },
  "nav": {
    "home": "Start",
    "primary": "Hauptbereich",
    "account": "Konto",
    "signOut": "Abmelden",
    "empty": "Sobald eine Datenbank verbunden ist, erscheinen hier Seiten.",
    "connection": {
      "shared": "Gemeinsam",
      "unnamed": "Verbindung"
    },
    "imports": "Daten importieren",
    "exports": "Datenexporte",
    "emailTemplates": "E-Mail-Vorlagen",
    "invoices": "Rechnungen",
    "reportBuilder": "Berichts-Builder",
    "automations": "Automatisierungen",
    "translations": "Übersetzungen",
    "workflowLogs": "Ablaufprotokolle",
    "notificationSettings": "Benachrichtigungseinstellungen",
    "scheduledReports": "Geplante Berichte",
    "group": {
      "workspace": "Seiten",
      "library": "Bibliothek",
      "planning": "Planung",
      "people": "Personen",
      "account": "Konto"
    },
    "back": "Zurück",
    "team": "Personen",
    "roles": "Rollen & Berechtigungen",
    "audit": "Audit-Log",
    "security": "Passwort & Sitzungen",
    "files": "Dateien",
    "addOnSettings": "Einstellungen: {name}",
    "emptyWithheld": "Mit Ihrer Rolle wurden noch keine Seiten geteilt. Bitten Sie eine Administratorin oder einen Administrator um Zugriff.",
    "emptyConnected": "Seiten erscheinen hier, sobald sie aus der verbundenen Datenbank erstellt wurden.",
    "app": {
      "openStaff": "Mitarbeiterbildschirme öffnen",
      "openStaffInstance": "Mitarbeiterbildschirme öffnen · {instance}"
    },
    "drawerTitle": "Navigation",
    "emptyPartsOff": "Für Sie ist gerade nichts eingeschaltet. Fragen Sie einen Administrator.",
    "teams": "Teams",
    "otherDatabases": "Weitere Datenbanken",
    "recordKeeping": "Aufbewahrung",
    "texts": "SMS",
    "legalTexts": "Rechtstexte",
    "analytics": "Analysen",
    "mailboxes": "Postfächer"
  },
  "apps": {
    "frame": {
      "noFrames": "Diese App benötigt einen Browser, der Frames unterstützt."
    }
  },
  "topbar": {
    "search": "Suchen…",
    "notifications": "Benachrichtigungen",
    "notificationsUnread": "Benachrichtigungen, {count} ungelesen",
    "notificationsLoading": "Benachrichtigungen werden geladen",
    "notificationsError": "Benachrichtigungen konnten nicht geladen werden.",
    "notificationsEmpty": "Alles erledigt.",
    "theme": "Hell / Dunkel umschalten",
    "userMenu": "Kontomenü",
    "profile": "Profil",
    "preferences": "Einstellungen",
    "studio": "Verwaltung",
    "dataConnections": "Datenverbindungen",
    "workspaceSettings": "Server-Einstellungen",
    "help": "Hilfe-Center",
    "askForHelp": "Hilfe anfragen",
    "changelog": "Neuerungen",
    "signOut": "Abmelden",
    "toggleSidebar": "Seitenleiste umschalten",
    "payments": "Zahlungen",
    "putOnline": "Online stellen…",
    "shipping": "Versand"
  },
  "palette": {
    "dialog": "Befehlspalette",
    "placeholder": "Befehl eingeben oder suchen…",
    "navigate": "Navigation",
    "actions": "Aktionen",
    "askAi": "KI fragen",
    "shortcuts": "Tastaturkürzel",
    "signOut": "Abmelden",
    "themeDark": "Dunkler Modus",
    "themeLight": "Heller Modus",
    "footerNavigate": "navigieren",
    "footerOpen": "auswählen",
    "footerClose": "schließen",
    "recent": "Zuletzt verwendet",
    "searching": "Datensätze werden durchsucht…",
    "records": "Datensätze",
    "empty": "Keine Ergebnisse für „{query}“",
    "apps": "Apps"
  },
  "shortcuts": {
    "title": "Tastaturkürzel",
    "subtitle": "Schneller arbeiten in ganz Adminium",
    "close": "Schließen",
    "dismiss": "Schließen oder verwerfen",
    "palette": "Befehlspalette öffnen",
    "panel": "Kürzel-Übersicht anzeigen",
    "search": "Suche fokussieren",
    "sidebar": "Seitenleiste umschalten",
    "studio": "Zur Verwaltung wechseln",
    "theme": "Hell / Dunkel umschalten",
    "then": "dann",
    "footerPre": "Drücken Sie",
    "footerPost": ", um diese Übersicht jederzeit zu öffnen."
  },
  "states": {
    "checked": "vor 8 s geprüft",
    "diagnostics": "Diagnose",
    "reference": {
      "label": "Referenz",
      "copy": "Referenz kopieren",
      "copied": "Kopiert",
      "hint": "Geben Sie sie an, wenn Sie das Problem melden — Ihr Server-Log enthält dieselbe ID."
    },
    "notFound": {
      "title": "Seite nicht gefunden",
      "body": "Wir konnten diese Seite nicht finden. Möglicherweise wurde sie verschoben oder der Link ist ungültig.",
      "primary": "Zurück zum Dashboard",
      "secondary": "Support kontaktieren"
    },
    "forbidden": {
      "title": "Sie haben keinen Zugriff",
      "body": "Diese Seite ist eingeschränkt. Bitten Sie eine Administratorin oder einen Administrator, Ihnen Zugriff zu gewähren.",
      "primary": "Zugriff anfordern",
      "secondary": "Zurück"
    },
    "error": {
      "title": "Etwas ist schiefgelaufen",
      "body": "Adminium ist bei der Verarbeitung dieser Anfrage auf einen unerwarteten Fehler gestoßen. Die Details stehen im Server-Log.",
      "primary": "Erneut versuchen"
    },
    "dbUnreachable": {
      "title": "Datenbank nicht erreichbar",
      "body": "Wir konnten keine Verbindung zu prod-db herstellen. Ihre Dashboards laufen weiter, sobald die Verbindung wiederhergestellt ist.",
      "primary": "Verbindung erneut versuchen",
      "secondary": "Verbindung bearbeiten",
      "diag": {
        "status": "keine Verbindung (Timeout 10s)",
        "hint": "52.9.14.2 freigeben, dann erneut versuchen"
      }
    },
    "maintenance": {
      "title": "Geplante Wartung",
      "body": "Adminium wird gerade gewartet und ist in Kürze wieder da. Danke für Ihre Geduld.",
      "primary": "Status ansehen"
    },
    "rateLimited": {
      "title": "Anfragelimit erreicht",
      "body": "Zu viele Anfragen in kurzer Zeit. Warten Sie ein paar Minuten und versuchen Sie es erneut.",
      "primary": "Erneut versuchen",
      "secondary": "Zurück"
    },
    "offline": {
      "title": "Sie sind offline",
      "body": "Prüfen Sie Ihre Internetverbindung. Adminium verbindet sich automatisch wieder, sobald Sie online sind.",
      "primary": "Jetzt erneut versuchen",
      "banner": "Sie sind offline — Wiederverbindung läuft…"
    },
    "expiredLink": {
      "title": "Dieser Link ist abgelaufen",
      "body": "Magic-Links zur Anmeldung laufen nach 10 Minuten ab. Fordern Sie einen neuen an, um fortzufahren.",
      "primary": "Neuen Link senden",
      "secondary": "Zurück zur Anmeldung"
    },
    "expiredSession": {
      "title": "Ihre Sitzung ist abgelaufen",
      "body": "Zu Ihrer Sicherheit wurden Sie nach einer Zeit ohne Aktivität abgemeldet. Melden Sie sich an, um dort weiterzumachen, wo Sie aufgehört haben.",
      "primary": "Erneut anmelden"
    },
    "emptyNoSources": {
      "title": "Noch keine Datenquellen",
      "body": "Verbinden Sie eine Datenbank und Adminium generiert Ihr erstes Admin-Dashboard.",
      "primary": "Datenbank verbinden",
      "secondary": "Beispieldaten importieren"
    },
    "emptyNoPages": {
      "title": "Noch keine Seiten",
      "body": "Eine Datenbank ist verbunden, aber daraus wurden noch keine Seiten erstellt. Erstellen Sie sie in der Verwaltung oder installieren Sie eine App."
    },
    "emptyWithheld": {
      "title": "Noch keine Seiten mit Ihnen geteilt",
      "body": "Mit Ihrer Rolle wurden noch keine Seiten geteilt. Bitten Sie eine Administratorin oder einen Administrator um Zugriff."
    },
    "readOnly": {
      "title": "Nur-Lese-Modus",
      "body": "Sie haben Viewer-Zugriff auf diesen Server. Sie können Dashboards erkunden, Bearbeiten und löschende Aktionen sind jedoch deaktiviert.",
      "primary": "Bearbeitungszugriff anfordern",
      "secondary": "Verstanden"
    },
    "suspended": {
      "title": "Dieser Server ist gesperrt",
      "body": "Dieser Server wurde von einer Administratorin oder einem Administrator gesperrt. Ihre Daten bleiben erhalten — wenden Sie sich an die Inhaberin oder den Inhaber des Servers, um den Zugriff wiederherzustellen.",
      "primary": "Inhaber kontaktieren",
      "secondary": "Zurück"
    },
    "connectionPaused": {
      "title": "Diese Verbindung ist pausiert",
      "body": "Ein Administrator hat die Datenbank hinter dieser Seite pausiert, deshalb werden gerade keine Daten geladen. Es wurde nichts gelöscht – alles ist wieder da, sobald die Verbindung unter Verwaltung → Datenverbindungen fortgesetzt wird.",
      "secondary": "Zurück"
    },
    "appDisabled": {
      "title": "Diese App ist ausgeschaltet",
      "body": "Die App wurde ausgeschaltet. Nichts wurde gelöscht – schalten Sie sie unter Verwaltung → Apps ein.",
      "secondary": "Zurück"
    },
    "screensOff": {
      "title": "Diese Bildschirme sind ausgeschaltet",
      "body": "Die Mitarbeiterbildschirme dieser App wurden ausgeschaltet. Nichts wurde gelöscht – schalten Sie sie unter Verwaltung → Apps ein.",
      "secondary": "Zurück"
    },
    "appExternal": {
      "title": "Diese App öffnet sich eigenständig",
      "body": "Sie öffnet unter ihrer eigenen Adresse, nicht im Dashboard.",
      "primary": "Öffnen"
    },
    "partOff": {
      "title": "Dieser Teil der App ist ausgeschaltet",
      "body": "Ein Admin hat diesen Teil der App ausgeschaltet. Es wurde nichts gelöscht — schalten Sie ihn unter Verwaltung → Apps im Bereich „Teile“ wieder ein.",
      "secondary": "Zurück"
    },
    "partsOff": {
      "title": "Für Sie ist nichts eingeschaltet",
      "body": "Jede Ihrer Rollen gehört zu einem Teil einer App, der gerade ausgeschaltet ist. Es wurde nichts gelöscht. Bitten Sie einen Administrator, diesen Teil einzuschalten oder Ihnen eine andere Rolle zu geben."
    },
    "outdated": {
      "title": "Diese Seite ist veraltet",
      "body": "Vermutlich wurde Adminium aktualisiert, während diese Seite offen war, und ein Teil der Seite ist nicht mehr da. Laden Sie die Seite neu, um weiterzumachen.",
      "primary": "Neu laden"
    }
  },
  "notFound": {
    "title": "Diese Seite ist verschwunden",
    "body": "Die gesuchte Seite existiert nicht oder wurde verschoben. Prüfen Sie die URL oder kehren Sie zu Ihrem Dashboard zurück.",
    "errorLine": "Fehler 404",
    "searchPlaceholder": "Nach einer Seite suchen…",
    "matches": "Passende Seiten",
    "popular": "Beliebte Ziele",
    "goBack": "Zurück",
    "backToDashboard": "Zurück zum Dashboard",
    "noMatches": "Keine Seiten entsprechen „{query}“"
  },
  "page": {
    "emptyLayout": {
      "title": "Diese Seite hat noch nichts anzuzeigen",
      "board": "Verknüpfen Sie sie mit einer Tabelle mit Statusspalte, dann werden deren Zeilen zu Karten in Spalten.",
      "calendar": "Verknüpfen Sie sie mit einer Tabelle mit Datumsspalte, dann werden deren Zeilen zu Terminen im Monatsraster.",
      "scheduler": "Verknüpfen Sie sie mit einer Tabelle mit Datumsspalte und der eingeplanten Person, dann werden deren Zeilen zu Schichten auf einer Zeitleiste.",
      "action": "Seiteneinstellungen öffnen",
      "askAdmin": "Bitten Sie einen Administrator, die Einrichtung abzuschließen."
    },
    "invalid": {
      "title": "Die Konfiguration dieser Seite ist ungültig",
      "body": "Das gespeicherte Seitendokument hat die Validierung nicht bestanden und kann nicht dargestellt werden."
    },
    "renderError": {
      "title": "Diese Seite konnte nicht dargestellt werden"
    },
    "tooNew": {
      "title": "Diese Seite benötigt ein neueres Adminium",
      "body": "Diese Seite wurde mit Konfigurationsversion {version} gespeichert, dieser Build versteht aber höchstens Version {latest}. Aktualisieren Sie Adminium, um sie zu öffnen."
    },
    "unknownTemplate": {
      "title": "Unbekannte Seitenvorlage",
      "body": "Diese Seite verwendet eine Vorlage, die dieser Build nicht kennt. Sie stammt womöglich aus einem neueren Adminium oder aus einer nicht installierten Erweiterung."
    },
    "linkFilters": {
      "pending": "Die Filter des Links werden angewendet",
      "failedTitle": "Die Filter dieses Links konnten nicht angewendet werden",
      "failedBody": "Die Liste wird nicht angezeigt, damit sie nicht mit der gefilterten verwechselt wird.",
      "showAll": "Ganze Liste anzeigen",
      "group": "Filter aus dem Link"
    },
    "settingsLoading": "Die Einstellungen werden geladen"
  },
  "mutation": {
    "created": "Datensatz erstellt",
    "updated": "Datensatz aktualisiert",
    "deleted": "Datensatz gelöscht"
  },
  "undo": {
    "done": "Änderung rückgängig gemacht",
    "failed": "Diese Änderung konnte nicht rückgängig gemacht werden"
  },
  "projectAction": {
    "done": "{label}: erledigt",
    "failed": "{label} wurde nicht abgeschlossen",
    "menu": "Aktionen",
    "run": "Ausführen",
    "selected": "{count, plural, one {# Datensatz} other {# Datensätze}}"
  },
  "prefs": {
    "theme": {
      "label": "Design",
      "light": "Hell",
      "dark": "Dunkel",
      "system": "System"
    },
    "accent": {
      "label": "Akzentfarbe",
      "indigo": "Indigo",
      "blue": "Blau",
      "teal": "Petrol",
      "violet": "Violett",
      "rose": "Rosé",
      "red": "Rot",
      "orange": "Orange",
      "black": "Schwarz"
    },
    "density": {
      "label": "Dichte",
      "comfortable": "Komfortabel",
      "compact": "Kompakt"
    },
    "locale": {
      "label": "Sprache",
      "directionNote": "Textrichtung: rechts nach links (wird automatisch durch die Sprache festgelegt)",
      "communityDraft": "Diese Übersetzung ist ein Community-Entwurf — sie wurde noch nicht von einem Muttersprachler geprüft."
    }
  },
  "account": {
    "title": "Konto",
    "subtitle": "Die Identität Ihrer aktuellen Sitzung. Anzeigeeinstellungen und Benachrichtigungen verwalten Sie auf ihren eigenen Seiten.",
    "preferencesLink": "Einstellungen",
    "notificationsLink": "Benachrichtigungseinstellungen",
    "name": "Name",
    "email": "E-Mail",
    "roles": "Rollen",
    "twoFactor": "Zwei-Faktor",
    "on": "Aktiviert",
    "off": "Aus",
    "nameRequired": "Geben Sie Ihren Namen ein.",
    "confirmPassword": "Aktuelles Passwort",
    "confirmPasswordHelper": "Bestätigen Sie, dass Sie es sind, bevor sich Ihre Anmeldeadresse ändert.",
    "save": "Änderungen speichern",
    "saveFailed": "Ihr Profil konnte nicht gespeichert werden",
    "saved": "Profil aktualisiert",
    "accessTitle": "Zugriff",
    "accessSubtitle": "Was dieses Konto darf und wie es seine Identität nachweist.",
    "rolesHelper": "Rollen werden von einer Administratorin oder einem Administrator vergeben und lassen sich nicht im eigenen Konto ändern.",
    "manageTwoFactor": "Verwalten",
    "setUpTwoFactor": "Einrichten",
    "securityLink": "Passwort & Sitzungen",
    "preferences": {
      "title": "Einstellungen",
      "subtitle": "Wie Adminium für Sie aussieht und sich liest — auf diesem und jedem anderen Gerät, an dem Sie sich anmelden.",
      "workspaceDefault": "Server-Standard",
      "personal": "Persönlich",
      "usingDefault": "Server-Standard wird verwendet ({value})",
      "reset": "Auf den Server-Standard zurücksetzen",
      "resetFailed": "Diese Einstellung konnte nicht zurückgesetzt werden. Versuchen Sie es erneut.",
      "appliesInstantly": "Änderungen gelten sofort und werden in Ihrem Profil gespeichert."
    },
    "emailHelperLink": "Wird für die Anmeldung verwendet. Zum Ändern brauchst du dein Passwort und einen Link, der an die neue Adresse gesendet wird.",
    "savedProfileBody": "Deine neuen Angaben gelten jetzt auf diesem Server.",
    "emailPendingTitle": "Prüfe deine neue Adresse",
    "emailPendingBody": "Wir haben einen Link an {email} gesendet. Bis du ihn öffnest, meldest du dich weiter mit {current} an.",
    "confirmEmail": {
      "action": "Adresse bestätigen",
      "back": "Zurück zu deinem Konto",
      "body": "Damit wird die Adresse aus deiner E-Mail zur Anmeldeadresse dieses Kontos.",
      "doneBody": "Melde dich ab jetzt mit deiner neuen Adresse an.",
      "doneTitle": "Adresse geändert",
      "failedBody": "Er ist vielleicht abgelaufen, wurde durch einen neueren ersetzt oder gehört zu einem anderen Konto. Auf deiner Kontoseite kannst du einen neuen anfordern.",
      "failedTitle": "Dieser Link funktioniert nicht",
      "takenBody": "Diese Adresse gehört inzwischen zu einem anderen Konto. Wähle auf deiner Kontoseite eine andere.",
      "title": "Neue Adresse bestätigen"
    }
  },
  "settings": {
    "defaults": {
      "title": "Globale Standards",
      "subtitle": "Serverweite Standards für Darstellung und Sprache.",
      "explainer": "Diese Standards gelten für alle Benutzer, sofern sie sie nicht überschreiben. Jeder kann unter Profil → Einstellungen eigene Werte festlegen — persönliche Einstellungen haben für diesen Benutzer immer Vorrang.",
      "appearanceHeading": "Darstellungs-Standards",
      "languageHeading": "Standards für Sprache & Region",
      "adoption": "{following, number} von {total, plural, one {# Benutzer} other {# Benutzern}} folgen diesem Standard.",
      "weekStartNote": "Wochenbeginn und Zahlenformate richten sich nach der Sprache.",
      "save": "Standards speichern",
      "saved": "Server-Standards aktualisiert",
      "saveFailed": "Die Server-Standards konnten nicht gespeichert werden. Versuchen Sie es erneut.",
      "liveNote": "Beim Speichern wird die Änderung live übertragen — angemeldete Benutzer, die einem Standard folgen, sehen sie ohne Neuladen.",
      "workspaceView": {
        "label": "Arbeitsbereiche im Menü"
      }
    },
    "notifications": {
      "subtitle": "Wählen Sie, worüber und wie Sie benachrichtigt werden",
      "matrixLabel": "Benachrichtigen bei",
      "rowHeader": "Ereignis",
      "saving": "Wird gespeichert…",
      "saved": "Gespeichert",
      "unavailable": "Noch nicht verfügbar",
      "loading": "Einstellungen werden geladen",
      "errorTitle": "Diese Einstellungen konnten nicht geladen werden",
      "emptyTitle": "Noch nichts zu konfigurieren",
      "emptyBody": "Benachrichtigungsereignisse erscheinen hier, sobald ihre Produzenten ausgeliefert werden.",
      "saveFailed": "Diese Änderung konnte nicht gespeichert werden."
    },
    "translations": {
      "locales": {
        "heading": "Verfügbare Sprachen",
        "help": "Schalten Sie eine Sprache aus, um sie aus allen Sprachauswahlen zu entfernen. Wer sie bereits nutzt, behält sie, bis er eine andere wählt."
      },
      "locale": {
        "builtin": "Eingebaut",
        "custom": "Eigene",
        "overrides": "{count, plural, =0 {kein eigener Text} one {# eigener Text} other {# eigene Texte}}",
        "enable": "Einschalten",
        "disable": "Ausschalten",
        "delete": "Löschen",
        "deleted": "Sprache entfernt",
        "deletedDetail": "{users, plural, one {# Person wurde} other {# Personen wurden}} auf den Server-Standard zurückgesetzt; {strings, plural, one {# Übersetzung} other {# Übersetzungen}} gelöscht.",
        "deleteFailed": "Diese Sprache konnte nicht entfernt werden",
        "add": "Sprache hinzufügen",
        "added": "Sprache hinzugefügt",
        "create": "Sprache anlegen",
        "id": "Sprachcode",
        "intlTag": "Formatierungsregeln von",
        "native": "Name in der Sprache selbst",
        "english": "Name auf Englisch",
        "dir": "Textrichtung",
        "ltr": "Links nach rechts",
        "rtl": "Rechts nach links",
        "font": "Schrift",
        "latin": "Lateinisch",
        "arabic": "Arabisch",
        "cjk": "Chinesisch / Japanisch / Koreanisch",
        "intlHelp": "Die Formatierungsregeln bestimmen, wie Zahlen, Datumsangaben und Pluralformen behandelt werden. Wählen Sie die nächstliegende Sprache, die sie bereits hat — sie muss nicht zu Ihrem Sprachcode passen."
      },
      "legal": {
        "lockedIn": "Gesperrt auf {language}.",
        "lockedWhy": "Das sind die Texte des Rechtsbausteins, für jede seiner 8 Sprachen geprüft. Hier lassen sie sich nicht ändern; eine neue Version des Rechtsbausteins ändert sie, und die Apps lesen sie aus dem Baustein.",
        "write": "Schreiben…",
        "writeTitle": "Gesperrten Text auf {language} schreiben",
        "wording": "Rechtlicher Wortlaut",
        "why": "Das ist der Wortlaut des Gesetzes. Der Rechtsbaustein liefert ihn geprüft in 8 Sprachen; {language} gehört nicht dazu, also schreiben Sie ihn einmal und erklären, dass Sie dafür einstehen.",
        "english": "Englisch",
        "model": "die Vorlage",
        "checked": "geprüft",
        "whyLocked": "Warum gesperrt",
        "whyLockedText": "Was ein Unternehmen seinen Kunden sagen muss, in am Gesetz geprüften Worten.",
        "never": "Mit KI füllen schreibt nie gesperrte Texte, und Export für Adminium bietet sie nie an.",
        "type": "Diesen Satz zur Bestätigung eingeben",
        "copy": "Satz kopieren",
        "matches": "Stimmt überein. Speichern ist an.",
        "notYet": "Stimmt noch nicht überein. Speichern bleibt aus, bis er passt.",
        "audit": "Im Audit-Log gespeichert, mit Ihrem Namen, der Zeit, dem Satz und dem Text.",
        "cancel": "Abbrechen",
        "save": "Gesperrten Text speichern",
        "saved": "Gesperrter Text gespeichert"
      }
    }
  },
  "onboarding": {
    "title": "Erste Schritte",
    "subtitle": "Ein paar Schritte, um Ihren Server einzurichten.",
    "loading": "Setup-Checkliste wird geladen…",
    "welcome": "Willkommen bei Adminium, {name} 👋",
    "progressBody": "Sie haben {done} von {total} Einrichtungsschritten abgeschlossen. Schließen Sie die übrigen ab, um alles freizuschalten.",
    "completeBody": "Alles erledigt — Ihr Server ist vollständig eingerichtet.",
    "ringLabel": "{done} von {total} Schritten abgeschlossen",
    "done": "Erledigt",
    "skip": "Später",
    "goToWorkspace": "Zum Dashboard",
    "help": {
      "title": "Brauchen Sie Hilfe?",
      "body": "Wir helfen Ihnen gern beim schnellen Einrichten."
    },
    "steps": {
      "connectDatabase": {
        "title": "Datenbank verbinden",
        "desc": "Verbinden Sie Adminium mit Ihrer Postgres-, MySQL- oder SQLite-Datenbank — eine Nur-Lese-Rolle genügt.",
        "time": "5 Min.",
        "action": "Verbinden"
      },
      "chooseTables": {
        "title": "Tabellen auswählen",
        "desc": "Wählen Sie, welche Tabellen zu Seiten werden — PII wird standardmäßig maskiert.",
        "time": "2 Min.",
        "action": "Auswählen"
      },
      "inviteTeammates": {
        "title": "Teammitglieder einladen",
        "desc": "Holen Sie Ihr Team zum Erkunden und Zusammenarbeiten dazu.",
        "time": "2 Min.",
        "action": "Einladen"
      },
      "workspaceDefaults": {
        "title": "Server-Standards festlegen",
        "desc": "Design, Akzent, Dichte und Sprache für alle.",
        "time": "1 Min.",
        "action": "Festlegen"
      }
    },
    "entry": {
      "wayBack": "Erste Schritte · {done}/{total}",
      "dismiss": "Setup-Checkliste ausblenden",
      "continue": "Setup fortsetzen",
      "banner": "Richten Sie Ihren Server fertig ein — {done} von {total} Schritten erledigt."
    },
    "timeZone": {
      "question": "Die Uhr Ihres Servers steht auf {zone}. Welche Zeit lesen Ihre Kunden?",
      "desc": "E-Mails und Erinnerungen nennen ihre Uhrzeiten in dieser Zeitzone.",
      "label": "Zeitzone",
      "noMatch": "Keine passende Zeitzone",
      "save": "Speichern",
      "failed": "Die Zeitzone konnte nicht gespeichert werden. Versuchen Sie es noch einmal.",
      "choose": "Auswählen"
    },
    "desktopSetup": {
      "title": "Willkommen bei Adminium",
      "subtitle": "Vier kurze Schritte und Adminium hat aus Ihrer Datenbank eine Admin-App gebaut. Alles bleibt auf diesem Computer.",
      "progress": "Einrichtungsfortschritt",
      "back": "Zurück",
      "continue": "Weiter",
      "createAccount": "Konto erstellen und fortfahren",
      "step": {
        "location": "Willkommen",
        "database": "Ihre erste Datenbank",
        "account": "Ihr Konto",
        "generate": "Generieren"
      },
      "dataDir": {
        "heading": "Wo soll Adminium Ihre Daten speichern?",
        "description": "Ihre Datenbanken, Einstellungen und Backups liegen alle in diesem Ordner. Alles bleibt auf diesem Computer — nichts wird irgendwohin hochgeladen.",
        "label": "Datenordner",
        "loading": "Aktueller Speicherort wird gelesen…",
        "pending": "Adminium startet beim Fortfahren neu, um in diesen Ordner zu wechseln.",
        "change": "Ändern…",
        "revert": "Rückgängig",
        "dialogTitle": "Wählen Sie, wo Adminium Ihre Daten speichert",
        "cloudSyncTitle": "Dieser Ordner wird mit der Cloud synchronisiert",
        "cloudSyncWarning": "Adminium speichert seine Daten in SQLite-Dateien. {provider} synchronisiert Dateien in „{folder}“, indem es sie im Hintergrund kopiert — das kann eine geöffnete Datenbank beschädigen und ohne Warnung Daten vernichten. Wählen Sie einen Ordner außerhalb von {provider}.",
        "chooseAnother": "Anderen Ordner wählen",
        "useAnyway": "Trotzdem verwenden — ich akzeptiere das Risiko",
        "unusableTitle": "Adminium kann diesen Ordner nicht verwenden",
        "failed": "Adminium konnte diesen Ordner nicht verwenden."
      },
      "source": {
        "heading": "Woraus soll Adminium bauen?",
        "description": "Adminium liest das Schema einer Datenbank und generiert daraus eine Admin-App. Weitere Datenbanken können Sie später hinzufügen.",
        "groupLabel": "Datenbankquelle",
        "local": {
          "title": "Neue lokale Datenbank erstellen",
          "description": "Beginnen Sie bei null oder mit einer Schemadatei, die Sie bereits haben. Die Datenbank wird in Ihrem Datenordner angelegt.",
          "name": "Datenbankname",
          "namePlaceholder": "Betrieb",
          "nameUnusable": "Verwenden Sie mindestens einen Buchstaben oder eine Ziffer — daraus wird der Dateiname gebildet.",
          "fileHelper": "Erstellt {file}",
          "schemaLabel": "Beginnen mit",
          "blank": "Leer",
          "fromFile": "Einer Schemadatei",
          "schemaFile": "Schemadatei",
          "schemaFileHelper": ".sql, pg_dump, Prisma, Drizzle, TypeORM, Sequelize, schema.rb, Django oder Adminium-JSON. Adminium übersetzt es nach SQLite.",
          "placeholder": "Platzhaltereinträge automatisch erzeugen",
          "placeholderHelper": "Sie haben ein Schema ohne Zeilen importiert. Befüllen Sie jede Tabelle mit realistischen Beispieldaten, damit Ihre Dashboards und Diagramme sofort etwas anzeigen."
        },
        "openSqlite": {
          "title": "Vorhandene SQLite-Datei öffnen",
          "description": "Richten Sie Adminium auf eine .sqlite-Datei auf diesem Computer. Sie wird dort geöffnet, wo sie liegt — nichts wird kopiert oder verschoben.",
          "browse": ".sqlite-Datei auswählen…",
          "change": "Andere Datei auswählen…",
          "networkTitle": "Diese Datei liegt auf einer Netzwerkfreigabe",
          "networkBody": "Die Sperrmechanik von SQLite ist über Netzwerkfreigaben unzuverlässig, und eine abbrechende Verbindung mitten im Schreibvorgang kann die Datenbank beschädigen. Eine Kopie auf der lokalen Festplatte dieses Computers ist sicherer."
        },
        "remote": {
          "title": "Mit einer Server-Datenbank verbinden",
          "description": "PostgreSQL oder MySQL. Erfordert eine erreichbare Netzwerkdatenbank; Adminiums eigene Tabellen bleiben trotzdem auf diesem Computer.",
          "networkNote": "Erfordert eine erreichbare Netzwerkdatenbank",
          "metaNote": "Adminiums eigene Tabellen — Ihre Seiten, Einstellungen und Anmeldung — bleiben in jedem Fall im Datenordner auf diesem Computer.",
          "engine": "Engine",
          "name": "Verbindungsname",
          "namePlaceholder": "Produktion",
          "dsn": "Verbindungszeichenfolge",
          "dsnHelper": "Adminium testet dies beim Verbinden. Verwenden Sie eine Nur-Lese-Rolle, wenn Sie nur Dashboards möchten."
        },
        "demo": {
          "title": "Demo-Datenbank erkunden",
          "description": "Eine fertige Team-Betriebsdatenbank, damit Sie sehen, was Adminium baut, bevor Sie es auf Ihre eigenen Daten richten. Löschen Sie sie, wann immer Sie möchten.",
          "unavailable": "Dieses Build enthält die Demodaten nicht, es gibt also nichts zu laden. Wählen Sie eine der Optionen oben."
        }
      },
      "account": {
        "heading": "Konto erstellen",
        "description": "Dies ist das Administratorkonto für diese Adminium-Installation. Das Passwort schützt Ihre Backups und alle, mit denen Sie im Netzwerk teilen — bei jedem Start wird es nicht abgefragt.",
        "name": "Ihr Name",
        "email": "E-Mail",
        "password": "Passwort",
        "passwordHelper": "Mindestens {min} Zeichen.",
        "confirm": "Passwort bestätigen",
        "strength": "Passwortstärke",
        "strengthLevels": {
          "weak": "Schwach",
          "fair": "Mittel",
          "good": "Gut",
          "strong": "Stark"
        },
        "singleUser": "Anmeldung auf diesem Computer überspringen",
        "singleUserHelper": "Adminium meldet Sie hier automatisch an. Schalten Sie dies aus, wenn andere Personen diesen Computer nutzen. Sie können es später unter Einstellungen → Desktop ändern.",
        "locale": "Sprache",
        "theme": "Darstellung",
        "alreadyExists": "Diese Adminium-Installation hat bereits ein Konto. Melden Sie sich stattdessen damit an.",
        "failed": "Adminium konnte dieses Konto nicht erstellen."
      },
      "generate": {
        "checking": "Verbindung wird geprüft…",
        "creating": "Ihre Datenbank wird eingerichtet…",
        "introspecting": "Ihr Schema wird gelesen — Tabellen, Spalten und Beziehungen…",
        "working": "Wird ausgeführt…",
        "offlineNote": "All dies geschieht auf diesem Computer.",
        "failedTitle": "Adminium konnte diese Datenbank nicht einrichten",
        "refusedTitle": "Adminium konnte keine Verbindung zu dieser Datenbank herstellen",
        "failedBody": "Etwas ist schiefgelaufen. Versuchen Sie es erneut.",
        "retry": "Erneut versuchen",
        "changeConnection": "Verbindung ändern",
        "connectRefused": "Die Datenbank hat die Verbindung abgelehnt.",
        "readFailed": "Adminium konnte die Tabellen dieser Datenbank nicht lesen."
      }
    },
    "connectProvider": {
      "or": "oder",
      "supabase": {
        "title": "Supabase verbinden",
        "body": "Bei Supabase anmelden und ein Projekt wählen.",
        "action": "Supabase verbinden",
        "again": "Supabase erneut verbinden",
        "expired": "Die Supabase-Verbindung ist abgelaufen.",
        "failed": "Supabase konnte nicht verbunden werden.",
        "connecting": "Ihr Supabase-Projekt wird verbunden…",
        "picked": "Ausgewählt. Sie melden sich bei Supabase an, sobald Ihr Konto besteht."
      },
      "existing": {
        "title": "Ein vorhandenes Projekt verwenden",
        "change": "Ändern",
        "label": "Datenbankpasswort für das Projekt {project} eingeben",
        "labelNoName": "Datenbankpasswort für dieses Projekt eingeben",
        "help": "Der Betreiber sieht es nie: Es geht direkt an diese Installation.",
        "connect": "Verbinden",
        "back": "Zurück",
        "failed": "Mit diesem Passwort klappte die Verbindung nicht. Prüfen Sie es und versuchen Sie es erneut."
      }
    }
  },
  "views": {
    "baseView": "Alle Datensätze",
    "menuLabel": "Gespeicherte Ansichten",
    "saveAs": "Aktuelle als Ansicht speichern…",
    "updateActive": "„{name}“ aktualisieren",
    "rename": "Umbenennen…",
    "setDefault": "Als Standard festlegen",
    "delete": "Löschen…",
    "saveTitle": "Ansicht speichern",
    "save": "Ansicht speichern",
    "renameTitle": "Ansicht umbenennen",
    "saveName": "Namen speichern",
    "nameLabel": "Ansichtsname",
    "namePlaceholder": "z. B. Diesen Monat aktiv",
    "nameRequired": "Geben Sie einen Namen für diese Ansicht ein.",
    "saveFailed": "Ansicht konnte nicht gespeichert werden.",
    "deleteTitle": "Ansicht löschen",
    "deleteBody": "Dies entfernt die gespeicherte Ansicht. Ihre Daten sind nicht betroffen.",
    "deletePrompt": "Zum Bestätigen den Ansichtsnamen eingeben",
    "deleteConfirm": "Ansicht löschen",
    "savedToast": "Ansicht „{name}“ gespeichert.",
    "updatedToast": "Ansicht „{name}“ aktualisiert.",
    "defaultToast": "„{name}“ ist jetzt die Standardansicht.",
    "deletedToast": "Ansicht „{name}“ gelöscht."
  },
  "builder": {
    "view": "Ansicht",
    "edit": "Bearbeiten",
    "done": "Fertig",
    "addWidget": "Widget hinzufügen",
    "saveLayout": "Layout speichern",
    "saving": "Wird gespeichert …",
    "savedShort": "Gespeichert",
    "options": "Dashboard-Optionen",
    "resetLayout": "Layout zurücksetzen",
    "resetTitle": "Auf das geteilte Layout zurücksetzen?",
    "resetBody": "Dadurch werden deine persönlichen Änderungen entfernt und das Dashboard wiederhergestellt, das alle sehen. Deine Daten sind nicht betroffen.",
    "resetConfirm": "Layout zurücksetzen",
    "resetDone": "Layout auf die geteilte Standardansicht zurückgesetzt.",
    "sharedNote": "Du bearbeitest das geteilte Dashboard, das alle sehen.",
    "personalNote": "Du bearbeitest dein persönliches Layout – nur du siehst diese Änderungen.",
    "sampleNote": "Die Karten zeigen beim Bearbeiten Beispielzahlen. Deine Daten erscheinen wieder, sobald du mit dem Bearbeiten fertig bist.",
    "savedShared": "Dashboard für alle mit Zugriff gespeichert.",
    "empty": "Dieses Dashboard enthält noch keine Widgets.",
    "emptyAction": "Widget hinzufügen",
    "palette": {
      "title": "Widget hinzufügen",
      "count": "{count} Widgets",
      "searchLabel": "Widgets durchsuchen",
      "searchPlaceholder": "Widgets durchsuchen …",
      "clear": "Suche löschen",
      "noResults": "Keine Widgets passen zu „{query}“.",
      "add": "{name} hinzufügen",
      "added": "{name} hinzugefügt."
    },
    "inspector": {
      "title": "Widget konfigurieren",
      "empty": "Dieses Widget hat keine konfigurierbaren Optionen.",
      "locked": "Gesperrt",
      "lockedHint": "Dieses Feld wird von der Quelle festgelegt und kann hier nicht bearbeitet werden.",
      "selectPlaceholder": "Auswählen …",
      "increment": "Erhöhen",
      "decrement": "Verringern",
      "done": "Fertig"
    },
    "item": {
      "configure": "{name} konfigurieren",
      "duplicate": "{name} duplizieren",
      "remove": "{name} entfernen",
      "removed": "{name} entfernt.",
      "duplicated": "{name} dupliziert.",
      "unboundHint": "Dieses Widget zeigt hier und auf der Live-Seite Beispieldaten. Öffnen Sie „Konfigurieren“, um es mit einer Tabelle zu verbinden.",
      "unbound": "Beispieldaten"
    },
    "families": {
      "kpi": "Kennzahlen",
      "charts": "Diagramme",
      "tables": "Tabellen",
      "feeds": "Feeds",
      "calendar": "Kalender",
      "boards": "Boards",
      "geo": "Karten",
      "media": "Medien",
      "communication": "Kommunikation",
      "forms": "Formulare",
      "chrome": "Navigation",
      "system": "System",
      "domain": "Domäne"
    },
    "versions": "Versionen",
    "versionsEmpty": "Noch keine gespeicherten Versionen",
    "saveAsVersion": "Als Version speichern",
    "saveVersionTitle": "Version speichern",
    "saveVersionBody": "Erstellt einen Schnappschuss des aktuellen Dokuments. Über „Versionen“ jederzeit wiederherstellbar.",
    "versionName": "Versionsname",
    "versionNamePlaceholder": "z. B. Vor der Q3-Preisänderung",
    "discard": "Änderungen verwerfen",
    "discardTitle": "Änderungen verwerfen?",
    "discardBody": "Das Dashboard sieht wieder so aus wie beim Öffnen des Editors. Deine Daten sind nicht betroffen.",
    "discardConfirm": "Änderungen verwerfen",
    "keepEditing": "Weiter bearbeiten",
    "discarded": "Änderungen verworfen.",
    "binding": {
      "addFilter": "Filter hinzufügen",
      "brokenBody": "Sie entspricht keiner Abfrage mehr, die diese Version versteht — das Widget zeigt auf der Live-Seite einen Fehler.",
      "brokenTitle": "Die Abfrage dieses Widgets ist fehlerhaft",
      "bucketColumn": "Datumsspalte",
      "bucketRequired": "Wählen Sie die Spalte, die das Datum enthält.",
      "bucketUnit": "Zeit gruppieren nach",
      "columnNone": "Keine",
      "columnPlaceholder": "Spalte wählen …",
      "connect": "Mit Daten verbinden",
      "edit": "Abfrage bearbeiten",
      "event": {
        "category": "Kategoriespalte (optional)",
        "date": "Startdatum-Spalte",
        "end": "Enddatum-Spalte (optional)",
        "title": "Titelspalte"
      },
      "filterColumnRequired": "Wählen Sie eine Spalte.",
      "filterColumn": "Spalte",
      "filterListHelper": "Werte durch Kommas trennen.",
      "filterOp": "Bedingung",
      "filterValue": "Wert",
      "fn": {
        "avg": "Durchschnitt",
        "countDistinct": "Anzahl eindeutiger Werte",
        "count": "Anzahl der Zeilen",
        "max": "Maximum",
        "median": "Median",
        "min": "Minimum",
        "sum": "Summe"
      },
      "groupByColumns": "Spalten",
      "groupByRequired": "Diese Ansicht benötigt eine Spalte für die Aufschlüsselung.",
      "groupByRows": "Zeilen",
      "groupBy": "Gruppieren nach",
      "incompleteBody": "Füllen Sie die hervorgehobenen Felder aus — eine halbfertige Abfrage würde auf dem Live-Dashboard fehlschlagen.",
      "incompleteTitle": "Diese Abfrage ist nicht fertig",
      "limit": "Maximal abzurufende Zeilen",
      "loadingSchema": "Tabellen werden geladen …",
      "lossyBody": "Teile davon — zusätzliche Messwerte, Sortierungen oder Verknüpfungen mit Seitenfiltern — werden hier nicht angezeigt und gehen beim Speichern verloren.",
      "lossyTitle": "Diese Abfrage geht über diesen Editor hinaus",
      "measureColumnRequired": "Diese Berechnung benötigt eine Spalte.",
      "measureColumn": "Über Spalte",
      "measureFn": "Berechnen",
      "noConnectionBody": "Widgets lassen sich nur auf einer Seite binden, die zu einer Verbindung gehört.",
      "noConnectionTitle": "Diese Seite hat keine Datenbankverbindung",
      "noDateColumns": "Diese Tabelle hat keine Datums- oder Zeitstempelspalte.",
      "noFilters": "Keine Filter — jede Zeile der Tabelle wird gezählt.",
      "noSnapshotBody": "Tabellen und Spalten stammen aus der letzten Introspektion der Verbindung. Führen Sie die Introspektion in der Verwaltung aus und öffnen Sie diesen Editor dann erneut.",
      "noSnapshotTitle": "Kein Schema-Schnappschuss für diese Verbindung",
      "op": {
        "between": "liegt zwischen",
        "ilike": "enthält (Groß-/Kleinschreibung egal)",
        "in": "ist eines von",
        "isNull": "ist leer",
        "like": "enthält",
        "notNull": "ist nicht leer"
      },
      "orderAsc": "Älteste / niedrigste zuerst",
      "orderBy": "Sortieren nach",
      "orderDesc": "Neueste / höchste zuerst",
      "orderDir": "Richtung",
      "orderNone": "Datenbankreihenfolge",
      "pickTableFirst": "Wählen Sie eine Tabelle, um ihre Spalten auszuwählen.",
      "removeFilter": "Filter entfernen",
      "remove": "Datenquelle entfernen",
      "save": "Diese Abfrage verwenden",
      "sectionBreakdown": "Aufschlüsselung",
      "sectionColumns": "Spalten",
      "sectionFilters": "Filter",
      "sectionMeasure": "Messwert",
      "sectionRows": "Zeilen",
      "sectionSource": "Quelle",
      "sectionTime": "Zeitachse",
      "sectionWindow": "Zeitraum",
      "selectColumns": "Anzuzeigende Spalten",
      "selectRequired": "Wählen Sie mindestens eine Spalte zum Anzeigen.",
      "shape": {
        "calendarEvents": "Termine mit Datum",
        "categorical": "Ein Wert je Kategorie",
        "distribution": "Die Verteilung einer Spalte",
        "matrix": "Ein Raster aus Zeilen und Spalten",
        "metricDelta": "Eine Zahl, verglichen mit dem Zeitraum davor",
        "multiTimeseries": "Eine Linie pro Kategorie im Zeitverlauf",
        "recordList": "Eine Liste von Zeilen",
        "record": "Eine Zeile",
        "singleMetric": "Eine einzelne Zahl",
        "stream": "Ein Live-Feed aktueller Zeilen",
        "timeseries": "Ein Wert im Zeitverlauf",
        "tree": "Ein Wert je Kategorie, auf zwei Ebenen aufgeteilt",
        "geoPoints": "Ein Wert je Ort oder Region",
        "flows": "Wie viel von einer Kategorie in eine andere fließt",
        "ohlc": "Eröffnung, Hoch, Tief und Schluss je Zeitraum",
        "booleanMap": "Ein An/Aus-Kennzeichen je Schlüssel"
      },
      "shapeHelper": "Eine Änderung hier ändert, welche Abfrageoptionen gelten.",
      "shapeLabel": "Was dieses Widget zeigt",
      "summaryColumns": "{count, plural, one {# Spalte} other {# Spalten}}",
      "summaryFilters": "{count, plural, one {# Filter} other {# Filter}}",
      "tableEmpty": "Keine passende Tabelle.",
      "tablePlaceholder": "Tabellen durchsuchen …",
      "tableRequired": "Wählen Sie eine Tabelle für die Abfrage.",
      "table": "Tabelle oder View",
      "title": "Datenquelle",
      "unbindableBody": "Es zeigt eine Datenform, die die Abfrage-Engine noch nicht erzeugt, und stellt deshalb eigene Beispielinhalte dar.",
      "unbindableTitle": "Dieses Widget kann noch keine Daten abfragen",
      "unboundBody": "Es zeigt Beispielzahlen hier UND auf der Live-Seite. Verbinden Sie es mit einer Tabelle, um echte Daten zu zeigen.",
      "unboundTitle": "Nicht mit Ihren Daten verbunden",
      "unit": {
        "day": "Täglich",
        "hour": "Stündlich",
        "month": "Monatlich",
        "quarter": "Vierteljährlich",
        "week": "Wöchentlich",
        "year": "Jährlich"
      },
      "valueColumnRequired": "Wählen Sie die Spalte, die gemessen werden soll.",
      "valueColumn": "Wertspalte",
      "windowColumn": "Datumsspalte",
      "windowLast": "Letzte",
      "windowNone": "Gesamter Zeitraum",
      "windowRequired": "Für den Vergleich mit dem vorherigen Zeitraum wird eine Datumsspalte benötigt.",
      "windowUnit": {
        "day": "Tage",
        "hour": "Stunden",
        "month": "Monate",
        "quarter": "Quartale",
        "week": "Wochen",
        "year": "Jahre"
      },
      "windowUnitLabel": "Einheit",
      "role": {
        "flagKey": "Schlüsselspalte",
        "flagValue": "An/Aus-Spalte"
      },
      "roleColumnsRequired": "Füllen Sie jede erforderliche Spalte aus und lassen Sie keine Lücke vor einer bereits gefüllten Spalte — diese Spalten werden der Reihe nach gelesen.",
      "readKind": "Was gelesen wird",
      "kind": {
        "query": "Zeilen der Tabelle",
        "cohort": "Wer wiederkommt (eine Kohorte)",
        "funnel": "Wie weit Zeilen kommen (ein Trichter)"
      },
      "lossyPeriodBody": "Der feste Zeitraum wird hier nicht angezeigt und geht beim Speichern verloren.",
      "sectionCohort": "Wer wiederkommt",
      "cohort": {
        "first": "Erstes Datum",
        "firstHelper": "Jede Zeile gehört zur Gruppe der Woche oder des Monats dieses Datums.",
        "firstRequired": "Wählen Sie das Datum, an dem jede Zeile beginnt.",
        "returns": "Kommt wieder in",
        "returnsHelper": "Eine Tabelle mit einer Spalte, die auf diese Zeilen verweist.",
        "noReturns": "Keine Tabelle verweist auf diese.",
        "returnsRequired": "Wählen Sie die Tabelle, in der Zeilen wiederkommen.",
        "returnsPlaceholder": "Tabelle wählen …",
        "link": "Verknüpft über",
        "linkRequired": "Wählen Sie die Spalte, die auf diese Tabelle verweist.",
        "returnsDate": "Datum der Wiederkehr",
        "returnsDateRequired": "Wählen Sie das Datum, an dem eine Zeile wiederkam.",
        "unit": "Gruppieren nach",
        "periods": "Angezeigte Zeiträume",
        "periodsHelper": "2 bis 12, der aktuelle eingeschlossen.",
        "value": "Jede Zelle zeigt",
        "percent": "Den Anteil der Gruppe",
        "count": "Wie viele wiederkamen"
      },
      "sectionFunnel": "Wie weit Zeilen kommen",
      "funnel": {
        "by": "Schritte",
        "byStages": "Die Stufen einer Auswahlspalte",
        "byDates": "Datumsspalten, der Reihe nach",
        "stageColumn": "Auswahlspalte",
        "noChoices": "Diese Tabelle hat keine Auswahlspalte.",
        "stageColumnRequired": "Wählen Sie eine Auswahlspalte.",
        "steps": "Schritte, der Reihe nach",
        "stepsHelper": "Eine Zeile auf einem späteren Schritt zählt bei jedem Schritt davor mit.",
        "stepsRequired": "Wählen Sie 2 bis 12 Schritte.",
        "dates": "Eine Zeile hat einen Schritt erreicht, wenn ihr Datum und jedes davor ausgefüllt sind.",
        "step": "Schritt {n}",
        "removeStep": "Schritt {n} entfernen",
        "addStep": "Schritt hinzufügen",
        "datesRequired": "Wählen Sie 2 bis 6 verschiedene Datumsspalten, ohne leeren Schritt.",
        "follows": "Nur Zeilen im Zeitraum des Boards",
        "on": "Zeitraum gelesen auf",
        "onFirst": "Das Datum des ersten Schritts",
        "onRequired": "Wählen Sie das Datum, auf dem der Zeitraum gelesen wird."
      }
    }
  },
  "setup": {
    "title": "Adminium einrichten",
    "subtitle": "Legen Sie den ersten Administrator an. Das geschieht nur einmal.",
    "progress": "Einrichtungsfortschritt",
    "steps": {
      "account": "Administratorkonto",
      "consent": "Datenschutz"
    },
    "account": {
      "name": "Ihr Name",
      "email": "E-Mail",
      "emailInvalid": "Geben Sie eine gültige E-Mail-Adresse ein.",
      "password": "Passwort",
      "passwordHelper": "Mindestens {min} Zeichen.",
      "passwordTooShort": "Verwenden Sie mindestens {min} Zeichen.",
      "confirm": "Passwort bestätigen",
      "passwordMismatch": "Die Passwörter stimmen nicht überein.",
      "continue": "Weiter",
      "strength": "Passwortstärke",
      "strengthLevels": {
        "weak": "Schwach",
        "fair": "Mittel",
        "good": "Gut",
        "strong": "Stark"
      }
    },
    "consent": {
      "telemetry": {
        "title": "Anonyme Nutzungsdaten teilen",
        "description": "Hilft uns zu erkennen, welche Datenbank-Engines Priorität haben. Standardmäßig aus, bis Sie es aktivieren."
      },
      "updates": {
        "title": "Nach neuen Versionen suchen",
        "description": "Zeigt einen Hinweis, wenn eine neue Version — auch ein Sicherheitsfix — verfügbar ist. Dabei wird GitHub nach dem neuesten Release gefragt, wodurch GitHub die IP-Adresse und Version dieser Instanz erfährt. Mehr wird nicht gesendet."
      },
      "sentTitle": "Genau das wird gesendet:",
      "sent": {
        "instanceId": "Eine zufällige Instanz-ID (eine hier erzeugte UUID; nicht aus Ihrem Namen, Host oder Ihrer Datenbank abgeleitet)",
        "version": "Die Adminium-Version dieser Instanz",
        "engines": "Welche Datenbank-Engine-Typen verbunden sind (z. B. „postgres“) — nur die Typen"
      },
      "neverTitle": "Wird niemals gesendet:",
      "never": {
        "schema": "Ihr Schema — keine Tabellen-, Spalten- oder Enum-Namen",
        "rows": "Ihre Daten — niemals auch nur eine Zeile",
        "connections": "Verbindungszeichenfolgen, Hostnamen oder Zugangsdaten",
        "people": "E-Mail-Adressen, Namen oder IDs von Benutzern",
        "llm": "KI-Prompts oder Lauf-Inhalte"
      },
      "reversible": "Beides ist standardmäßig aus und lässt sich später jederzeit in den Einstellungen ändern.",
      "back": "Zurück",
      "finish": "Administratorkonto anlegen"
    },
    "error": {
      "alreadyCompleted": "Diese Instanz wurde bereits eingerichtet. Melden Sie sich mit dem vorhandenen Administratorkonto an.",
      "rejected": "Der Server hat diese Angaben abgelehnt. Prüfen Sie E-Mail und Passwort und versuchen Sie es erneut.",
      "failed": "Einrichtung fehlgeschlagen. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut."
    }
  },
  "about": {
    "title": "Über Adminium",
    "subtitle": "Version, Lizenz und wo der Quellcode dieser Instanz liegt.",
    "version": "Version",
    "license": "Lizenz",
    "metaStore": "Meta-Speicher",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "Frei und quelloffen",
      "body": "Adminium ist Open Source unter der MIT-Lizenz. Sie dürfen es frei nutzen, untersuchen, verändern und weitergeben, verkaufen oder für andere hosten; der Urheberrechts- und Lizenzhinweis bleibt dabei im Code."
    },
    "viewLicense": "Lizenz lesen",
    "viewSource": "Quellcode herunterladen",
    "updates": {
      "title": "Aktualisierungen",
      "description": "Ob diese Instanz nach neuen Versionen sucht."
    },
    "update": {
      "disabled": "Die Update-Prüfung ist aus, daher kontaktiert diese Instanz GitHub nie. Aktivieren Sie sie in den Einstellungen, um von neuen Versionen zu erfahren.",
      "current": "Sie nutzen die neueste Version.",
      "available": "Adminium {version} ist verfügbar",
      "availableBody": "Sie nutzen derzeit {version}.",
      "viewRelease": "Release-Notes ansehen"
    },
    "desktop": {
      "unknown": "Unbekannt",
      "appVersion": "App-Version",
      "serverVersion": "Server-Version",
      "migration": "Meta-Store-Migration",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Node-Laufzeit",
      "system": {
        "title": "System"
      },
      "dataDir": "Datenverzeichnis",
      "reveal": "Im Ordner anzeigen",
      "secret": {
        "title": "Geheimnisspeicher",
        "safe": "Von Ihrem Betriebssystem verschlüsselt",
        "plainWarning": "Auf diesem Computer ist kein System-Schlüsselbund verfügbar, daher wird Ihr Adminium-Geheimnis unverschlüsselt auf der Festplatte gespeichert. Jeder, der die Dateien dieses Rechners lesen kann, kann es lesen. Richten Sie einen Anmelde-Schlüsselbund (oder einen Linux-Secret-Service) ein und starten Sie Adminium neu, um es zu schützen."
      },
      "updates": {
        "title": "Updates",
        "mode": {
          "notify": "Über neue Versionen benachrichtigen",
          "manual": "Nur wenn ich prüfe",
          "disabled": "Aus (offline)"
        },
        "disabledBody": "Automatische Updates sind aus (offline). Installieren Sie neue Versionen manuell.",
        "check": "Nach Updates suchen",
        "checking": "Wird geprüft…",
        "lastChecked": "Zuletzt geprüft {when}",
        "available": "Version {version} ist verfügbar",
        "none": "Sie verwenden die neueste Version.",
        "unavailable": "Updates sind in dieser Installation deaktiviert.",
        "error": "Nach Updates konnte nicht gesucht werden.",
        "download": "Update herunterladen",
        "downloading": "Wird heruntergeladen… {percent} %",
        "downloaded": "Version {version} ist installationsbereit",
        "restart": "Zum Installieren neu starten",
        "downloadError": "Der Download wurde nicht abgeschlossen. Sie können es erneut versuchen.",
        "toast": {
          "available": "Eine neue Version von Adminium ist verfügbar",
          "view": "Anzeigen",
          "downloading": "Das Update wird im Hintergrund heruntergeladen",
          "downloaded": "Update installationsbereit",
          "downloadedBody": "Starten Sie Adminium neu, um das Update abzuschließen.",
          "restart": "Jetzt neu starten",
          "failed": "Das Update konnte nicht heruntergeladen werden"
        }
      },
      "legal": {
        "title": "Lizenzen",
        "agpl": "Adminium Desktop ist Open Source unter der MIT-Lizenz.",
        "viewLicense": "Lizenz anzeigen",
        "licenseTitle": "MIT-Lizenz",
        "licenseUnavailable": "Die mitgelieferte Lizenzdatei ist in diesem Build nicht verfügbar.",
        "viewNotices": "Drittanbieter-Lizenzen",
        "noticesTitle": "Drittanbieter-Hinweise",
        "noticesUnavailable": "Drittanbieter-Hinweise werden beim Paketieren der App erzeugt und sind in diesem Build nicht verfügbar.",
        "source": "Quellcode",
        "close": "Schließen"
      },
      "telemetry": {
        "title": "Anonyme Nutzungsdaten",
        "label": "Anonyme Nutzungsdaten teilen",
        "description": "Hilft uns zu entscheiden, welche Datenbank-Engines wir priorisieren. Aus, sofern Sie es nicht aktivieren; es werden niemals Schema, Daten oder personenbezogene Informationen gesendet.",
        "saveFailed": "Diese Einstellung konnte nicht gespeichert werden. Bitte erneut versuchen."
      },
      "diagnostics": {
        "title": "Diagnose",
        "description": "Details, die bei einer Problemmeldung helfen. Kein Schema und keine Daten sind enthalten.",
        "copy": "Diagnoseinfo kopieren",
        "copied": "Kopiert",
        "showLogs": "Protokolle anzeigen",
        "dataSize": "Datengröße: {size}"
      }
    },
    "putOnline": {
      "title": "Online stellen",
      "body": "Diese Installation unter einer eigenen öffentlichen Adresse betreiben.",
      "cta": "Online stellen…"
    },
    "countryCredit": {
      "before": "Länder der Besucher:",
      "after": "({licence}), Daten vom {month}."
    }
  },
  "changelog": {
    "title": "Änderungsprotokoll",
    "subtitle": "Produkt-Updates & Releases.",
    "allReleases": "Alle Releases",
    "tag": {
      "new": "Neu",
      "improved": "Verbessert",
      "fixed": "Behoben",
      "security": "Sicherheit"
    },
    "filter": {
      "all": "Alle",
      "label": "Änderungen nach Typ filtern"
    },
    "empty": {
      "title": "Nichts unter diesem Filter",
      "body": "Bisher enthielt kein Release eine Änderung dieser Art.",
      "clear": "Alle Änderungen anzeigen"
    }
  },
  "kb": {
    "title": "Wissensdatenbank",
    "subtitle": "{count, plural, one {# Anleitung} other {# Anleitungen}} · vollständige Doku unter docs.adminium.dev",
    "openDocs": "Doku öffnen",
    "browse": "Nach Thema stöbern",
    "hero": {
      "title": "Wie können wir helfen?",
      "subtitle": "Anleitungen, API-Doku und Fehlerbehebung durchsuchen.",
      "placeholder": "Wissensdatenbank durchsuchen…",
      "label": "Wissensdatenbank durchsuchen",
      "clear": "Suche leeren"
    },
    "category": {
      "start": "Erste Schritte",
      "connect": "Daten verbinden",
      "api": "API & Entwicklung",
      "security": "Sicherheit & Zugriff",
      "selfhost": "Self-Hosting",
      "trouble": "Fehlerbehebung",
      "count": "{count, plural, one {# Artikel} other {# Artikel}}",
      "selected": "Gefiltert"
    },
    "list": {
      "all": "Alle Anleitungen",
      "clear": "Filter zurücksetzen"
    },
    "empty": {
      "title": "Keine Anleitung passt zu Ihrer Suche",
      "body": "Versuchen Sie ein anderes Wort oder durchsuchen Sie die vollständige Dokumentation auf docs.adminium.dev.",
      "openDocs": "Doku öffnen"
    },
    "article": {
      "apiKeys": {
        "title": "Authentifizierung mit API-Schlüsseln",
        "excerpt": "Schlüssel erstellen und widerrufen — und warum ein Schlüssel Ihnen nur ein einziges Mal gezeigt wird."
      },
      "audit": {
        "title": "Das Audit-Log lesen",
        "excerpt": "Wer hat was geändert, wann und von wo."
      },
      "backup": {
        "title": "Eine Instanz sichern und umziehen",
        "excerpt": "export-zip bündelt Ihre Serverkonfiguration; beim Import wird dieselbe Einrichtung andernorts nachgespielt."
      },
      "columnRules": {
        "title": "Regeln für eine Spalte",
        "excerpt": "Was eine Spalte füllt, was sie akzeptiert und welche Grenzen gelten — bei jedem Schreibvorgang, nicht nur in einem Formular."
      },
      "connectDb": {
        "title": "Ihre erste Datenbank verbinden",
        "excerpt": "Adminium auf PostgreSQL, MySQL oder SQLite richten und eine Admin-App generieren."
      },
      "connectionFails": {
        "title": "Eine Datenbankverbindung schlägt fehl",
        "excerpt": "Lesen Sie die Diagnosekarte: Host, Port, TLS — und die IP, die Ihre Datenbank zulassen muss."
      },
      "createDialog": {
        "title": "Die Dialoge „Neu“ und „Bearbeiten“",
        "excerpt": "Woher jedes Feld kommt und wie Sie statt des generierten Formulars ein eigenes entwerfen."
      },
      "docker": {
        "title": "Self-Hosting mit Docker",
        "excerpt": "Das offizielle Image, docker-compose und der Betrieb einer separaten Meta-Datenbank."
      },
      "firstAdmin": {
        "title": "Ersten Super-Admin anlegen",
        "excerpt": "Was der Ersteinrichtungs-Assistent abfragt und warum er nur einmal laufen kann."
      },
      "install": {
        "title": "Adminium installieren",
        "excerpt": "Mit einem Befehl ein Projekt anlegen – oder Adminium per docker run oder aus einem Quell-Checkout starten."
      },
      "lineItems": {
        "title": "Positionen und Buchungen",
        "excerpt": "Tabellen mit Unterzeilen und laufenden Summen, Kalender, die bereits Gebuchtes kennen, und ein Datensatz je Chip."
      },
      "manifest": {
        "title": "Das Seiten-Manifest",
        "excerpt": "Wie eine Seite als Konfiguration beschrieben wird und wie Sie eine von Hand bearbeiten."
      },
      "missingTables": {
        "title": "Nach der Introspektion fehlen Tabellen",
        "excerpt": "Schema-Sichtbarkeit, ausgeschlossene Tabellen und ein erneuter Generierungslauf."
      },
      "readOnly": {
        "title": "Eine Nur-Lese-Rolle verwenden",
        "excerpt": "Die Introspektion liest nur Schema-Metadaten. Geben Sie Adminium so wenig Rechte wie möglich."
      },
      "rest": {
        "title": "REST-API-Referenz",
        "excerpt": "Jeder Endpunkt der generierten App, mit Request- und Response-Formaten."
      },
      "publicApi": {
        "title": "Endpunkte und Schlüssel für Ihre Seiten",
        "excerpt": "Lassen Sie eine Seite oder einen anderen Server ausgewählte Tabellen aufrufen – mit Schlüsseln, die auf Endpunkte und Methoden beschränkt sind."
      },
      "apiDocsPage": {
        "title": "Die API-Dokumentationsseite",
        "excerpt": "Veröffentlichen Sie /api-docs, damit alle, die Ihre API aufrufen, sie durchsuchen und eine Anfrage ausprobieren können."
      },
      "roles": {
        "title": "Rollen & Berechtigungen",
        "excerpt": "Viewer, Editor und Admin vergeben — und eigene Rollen aus der Berechtigungsmatrix bauen."
      },
      "schemaFile": {
        "title": "Aus einer Schemadatei generieren",
        "excerpt": "Ein Prisma-Schema, eine Django-models.py, eine Rails-schema.rb oder einen .sql-Dump hochladen — ganz ohne Verbindung."
      },
      "secrets": {
        "title": "Wie Adminium Ihre Geheimnisse speichert",
        "excerpt": "Verbindungsdaten werden mit ADMINIUM_SECRET verschlüsselt gespeichert. API-Schlüssel werden gehasht."
      },
      "tableFilters": {
        "title": "Eine Tabelle filtern",
        "excerpt": "Die sechs Filterarten, die zwei, die eine Seite von selbst erhält, und ihr Platz in einer gespeicherten Ansicht."
      },
      "telemetry": {
        "title": "Telemetrie und Update-Prüfungen",
        "excerpt": "Beides ist opt-in und standardmäßig aus. Was gesendet wird, wenn Sie es einschalten."
      },
      "saveAsApp": {
        "title": "Eine Datenbank als App speichern",
        "excerpt": "Machen Sie aus dem, was Sie auf einer Datenbank gebaut haben, eine App-Datei, mit Prüfung, Fingerabdruck und jeder gespeicherten Version."
      },
      "installOwnApp": {
        "title": "Eine gespeicherte App installieren",
        "excerpt": "Die Prüfung vor dem Installieren einer App-Datei, wie sie aktualisiert wird, und jede Ablehnung in klaren Worten."
      },
      "appsPerDatabase": {
        "title": "Eine App auf mehreren Datenbanken",
        "excerpt": "Installieren Sie dieselbe App einmal pro Datenbank: was jede Kopie für sich behält, und eine Version für alle Kopien."
      },
      "workspaces": {
        "title": "Arbeitsbereiche",
        "excerpt": "Fassen Sie die Datenbanken eines Servers in Arbeitsbereichen zusammen, einen pro Unternehmen, und wählen Sie, wie das Menü sie zeigt."
      },
      "workspaceSenders": {
        "title": "Ein E-Mail-Absender pro Arbeitsbereich",
        "excerpt": "Geben Sie jedem Arbeitsbereich einen eigenen Absendernamen, eine eigene Absenderadresse und Postanschrift, und wählen Sie, als wer eine Vorlage sendet."
      },
      "workspaceFiles": {
        "title": "Arbeitsbereich-Dateien",
        "excerpt": "Speichern Sie alle Datenbanken eines Arbeitsbereichs als eine Datei, installieren Sie sie auf einem anderen Server und schließen Sie eine abgebrochene Installation ab."
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "Diese Einstellungen gelten nur für die Adminium-App auf diesem Computer. Sie werden auf diesem Gerät gespeichert, nicht in den Einstellungen des Servers.",
      "title": "Desktop-Einstellungen"
    },
    "security": {
      "heading": "Anmeldung"
    },
    "requireLogin": {
      "label": "Anmeldung auf diesem Gerät verlangen",
      "description": "Adminium meldet Sie auf diesem Computer normalerweise automatisch an. Aktivieren Sie diese Option, um bei jedem Start nach Ihrem Passwort zu fragen — sinnvoll, wenn andere Personen diesen Computer nutzen können. Die Änderung gilt ab dem nächsten Start von Adminium.",
      "savedOn": "Beim nächsten Start ist eine Anmeldung erforderlich",
      "savedOff": "Adminium überspringt die Anmeldung auf diesem Computer",
      "saveFailed": "Einstellung konnte nicht gespeichert werden. Bitte erneut versuchen."
    },
    "chip": {
      "local": "Lokal",
      "lanShare": "Lokal · Im Netzwerk freigegeben",
      "remoteDb": "Lokal + Remote-Datenbank",
      "remoteDbOffline": "Remote-Datenbank offline",
      "remoteDbOfflineDetail": "{names} ist nicht erreichbar. Seiten dieser Verbindungen zeigen einen Wiederverbindungs-Status."
    },
    "lan": {
      "heading": "Im lokalen Netzwerk freigeben",
      "label": "Anderen Geräten in diesem Netzwerk die Nutzung von Adminium erlauben",
      "description": "Andere Computer, Tablets und Telefone im selben Netzwerk können Adminium im Browser öffnen und sich mit ihrem eigenen Konto anmelden. Adminium muss auf diesem Computer geöffnet bleiben, damit sie es erreichen.",
      "savedOn": "Im lokalen Netzwerk freigegeben",
      "savedOff": "Freigabe beendet — Adminium läuft wieder nur auf diesem Computer",
      "saveFailed": "Netzwerkfreigabe konnte nicht geändert werden",
      "noUsers": "Sie sind die einzige Person mit einem Konto, deshalb kann sich sonst noch niemand anmelden. Die Freigabe funktioniert trotzdem — Sie müssen nur Personen einladen, bevor sie sie nutzen können.",
      "usersUnknown": "Adminium konnte nicht prüfen, wer sonst noch ein Konto auf diesem Computer hat. Die Freigabe funktioniert weiterhin, und jede Person mit einem Konto kann sich anmelden — nur diese Prüfung ist fehlgeschlagen.",
      "acknowledge": "Verstanden — ich lade als Nächstes Personen ein",
      "port": "Port",
      "portHelper": "Standard {port}",
      "portInvalid": "Verwenden Sie eine Zahl zwischen 1024 und 65535.",
      "applyPort": "Port ändern",
      "portInUse": "Port {port} wird bereits von einem anderen Programm verwendet.",
      "portInUseHint": "Es wurde nichts geändert — die Freigabe ist weiterhin aus.",
      "portInUseNoSuggestion": "Es wurde nichts geändert. Versuchen Sie einen anderen Port.",
      "tryPort": "{port} versuchen",
      "urlsHeading": "Auf einem anderen Gerät öffnen",
      "noUrls": "Dieser Computer ist gerade mit keinem Netzwerk verbunden, deshalb gibt es keine Adresse zum Teilen. Verbinden Sie sich mit dem WLAN oder stecken Sie ein Kabel ein, dann füllt sich diese Liste.",
      "copyUrl": "Kopieren",
      "sessions": "{count, plural, =0 {Keine Geräte aus diesem Netzwerk angemeldet} one {# Gerät aus diesem Netzwerk angemeldet} other {# Geräte aus diesem Netzwerk angemeldet}}",
      "sessionsUnknown": "Verbundene Geräte werden geprüft…",
      "pending": "Freigabe wird gestartet…",
      "mismatch": "Adminium ist in diesem Netzwerk weiterhin erreichbar",
      "mismatchBody": "Die Freigabe ist ausgeschaltet, aber der Server hat das Netzwerk noch nicht freigegeben. Starten Sie Adminium neu, um sie zu schließen.",
      "transportTitle": "Der Datenverkehr in Ihrem lokalen Netzwerk ist nicht verschlüsselt.",
      "transportBody": "Geben Sie nur in Netzwerken frei, denen Sie vertrauen. Nutzen Sie für den Fernzugriff Adminium self-host hinter HTTPS.",
      "firewall": "Beim ersten Freigeben fragt Ihr Betriebssystem, ob eingehende Verbindungen erlaubt werden sollen — wählen Sie Zulassen, sonst können andere Geräte Adminium nicht erreichen.",
      "manageTeam": "Benutzer & Rollen verwalten"
    },
    "stop": {
      "turn": "Der Designer ist mitten in einem Durchgang.",
      "start": "Diesem Projekt wird gerade eine App hinzugefügt.",
      "save": "Ihre Änderungen werden gespeichert.",
      "restore": "Eine frühere Version wird wiederhergestellt.",
      "style": "Der Stil wird geändert.",
      "other": "Dieses Projekt wird gerade geändert.",
      "quitDetail": "Wenn Sie jetzt beenden, wird es an dieser Stelle angehalten. Was bereits geschrieben wurde, bleibt.",
      "closeDetail": "Wenn Sie das Projekt jetzt schließen, wird es an dieser Stelle angehalten. Was bereits geschrieben wurde, bleibt.",
      "quitAnyway": "Trotzdem beenden",
      "closeAnyway": "Trotzdem schließen",
      "keepWorking": "Weiterarbeiten",
      "shareDetail": "Wenn Sie jetzt teilen, wird es an dieser Stelle angehalten. Was bereits geschrieben wurde, bleibt.",
      "shareAnyway": "Anhalten und teilen"
    },
    "shared": {
      "banner": "Dieses Projekt wird in Ihrem Netzwerk geteilt. Der Designer ist währenddessen aus.",
      "details": "Details zum Teilen"
    }
  },
  "capabilities": {
    "heading": "App-Berechtigungen",
    "description": "Von Ihnen installierte Apps können den Zugriff auf die Hardware dieses Computers anfordern. Sie genehmigen jede einzeln und können den Zugriff jederzeit widerrufen.",
    "grantedTo": "Erlaubt für {app}",
    "status": {
      "available": "Verfügbar",
      "stub": "Noch nicht verfügbar",
      "unavailable": "Nicht verfügbar"
    },
    "allow": {
      "action": "Erlauben…"
    },
    "revoke": {
      "action": "Widerrufen",
      "saved": "Zugriff widerrufen",
      "failed": "Zugriff konnte nicht widerrufen werden. Bitte erneut versuchen."
    },
    "grant": {
      "saved": "Zugriff erlaubt",
      "failed": "Zugriff konnte nicht erlaubt werden. Bitte erneut versuchen."
    },
    "catalog": {
      "printerEscpos": {
        "name": "Bondrucker (ESC/POS)",
        "scope": "Auf Bondruckern drucken und eine angeschlossene Kassenschublade öffnen"
      }
    },
    "consent": {
      "title": "{app} erlauben?",
      "subtitle": "{app} möchte die Hardware dieses Computers verwenden.",
      "willAllow": "Dies erlaubt {app}:",
      "revokeNote": "Sie können dies jederzeit unter Einstellungen → Desktop widerrufen. Erlauben Sie nur Apps, denen Sie vertrauen.",
      "deny": "Nicht jetzt",
      "approve": "Erlauben"
    }
  },
  "board": {
    "addCard": "Karte hinzufügen",
    "compose": {
      "placeholder": "Kartentitel…",
      "add": "Hinzufügen",
      "cancel": "Abbrechen"
    },
    "empty": {
      "title": "Keine Board-Spalten",
      "body": "Fügen Sie ein Statusfeld hinzu, um Karten in Spalten zu gruppieren.",
      "noRowsTitle": "Noch keine Karten",
      "noRowsBody": "Karten erscheinen hier, sobald die Tabelle Zeilen hat."
    }
  },
  "calendar": {
    "dateRange": "Zeitraum",
    "compose": {
      "placeholder": "Termintitel…",
      "add": "Hinzufügen",
      "cancel": "Abbrechen",
      "open": "Termin hinzufügen",
      "choose": "Wofür dieser Termin ist",
      "choosePlaceholder": "Auswählen…"
    },
    "agenda": {
      "empty": "Nichts geplant"
    }
  },
  "scheduler": {
    "prevWeek": "Vorherige Woche",
    "nextWeek": "Nächste Woche",
    "week": "Woche",
    "month": "Monat",
    "resource": "Ressource",
    "coverage": "Abdeckung",
    "addShift": "Schicht hinzufügen",
    "shiftCount": "{n} Schichten"
  },
  "planning": {
    "drawer": {
      "close": "Schließen",
      "loading": "Datensatz wird geladen",
      "error": "Dieser Datensatz konnte nicht geladen werden."
    }
  },
  "chat": {
    "messageSent": "Nachricht gesendet",
    "sendFailed": "Die Nachricht konnte nicht gesendet werden."
  },
  "templates": {
    "crud": {
      "title": "Datensätze",
      "description": "Eine durchsuchbare Tabelle mit Anlegen, Bearbeiten und Löschen."
    },
    "dashboard": {
      "title": "Dashboard",
      "description": "Ein Raster aus Diagrammen und Kennzahlen, das Sie selbst anordnen."
    },
    "board": {
      "title": "Board",
      "description": "Karten in Spalten nach Status, per Drag-and-drop verschiebbar."
    },
    "calendar": {
      "title": "Kalender",
      "description": "Datensätze nach Datum in einem Monats- oder Wochenraster."
    },
    "scheduler": {
      "title": "Dienstplan",
      "description": "Wer was tut – als Zeitleiste pro Person."
    },
    "logViewer": {
      "title": "Protokolle",
      "description": "Dichte, filterbare Ereigniszeilen mit Detail-Trace."
    },
    "files": {
      "title": "Dateien",
      "description": "Dateien und Ordner als durchsuchbare Bibliothek."
    },
    "chat": {
      "title": "Chat",
      "description": "Unterhaltungen in Threads mit Nachrichtenverlauf."
    },
    "builder": {
      "title": "Editor",
      "description": "Eine Drag-and-drop-Fläche für Dokumente und Vorlagen."
    },
    "wizard": {
      "title": "Assistent",
      "description": "Eine geführte Schrittfolge für eine Aufgabe."
    },
    "settings": {
      "title": "Einstellungen",
      "description": "Die Einstellungen eines Datensatzes, als Formular."
    },
    "directory": {
      "title": "Verzeichnis",
      "searchPlaceholder": "Personen suchen…",
      "allFilter": "Alle",
      "clearFilters": "Filter zurücksetzen",
      "detailTitle": "Person",
      "emptyTitle": "Noch keine Personen",
      "emptyBody": "Personen erscheinen hier, sobald Zeilen in der Tabelle ankommen.",
      "noMatchesTitle": "Keine passenden Personen",
      "noMatchesBody": "Versuchen Sie eine andere Suche oder entfernen Sie einen Filter.",
      "errorTitle": "Dieses Verzeichnis konnte nicht geladen werden",
      "loading": "Personen werden geladen",
      "memberCount": "{count} Personen",
      "description": "Personen als Karten, mit Organigramm der Berichtswege."
    },
    "masterDetail": {
      "title": "Liste & Detail",
      "allFilter": "Alle",
      "clearFilters": "Filter zurücksetzen",
      "emptyTitle": "Noch nichts vorhanden",
      "emptyBody": "Datensätze erscheinen hier, sobald Zeilen in der Tabelle ankommen.",
      "noMatchesTitle": "Keine passenden Datensätze",
      "noMatchesBody": "Entfernen Sie einen Filter.",
      "errorTitle": "Diese Liste konnte nicht geladen werden",
      "loading": "Datensätze werden geladen",
      "selectPrompt": "Datensatz auswählen",
      "description": "Eine Liste links, der gewählte Datensatz daneben."
    },
    "queueInbox": {
      "title": "Warteschlange",
      "approve": "Genehmigen",
      "reject": "Ablehnen",
      "allSegment": "Alle",
      "approvedToast": "{count} genehmigt.",
      "rejectedToast": "{count} abgelehnt.",
      "undoneToast": "Entscheidung rückgängig gemacht.",
      "failedToast": "Entscheidung fehlgeschlagen.",
      "bulkFailed": "{failed} von {total} ausgewählten Zeilen konnten nicht aktualisiert werden.",
      "undoFailedToast": "Diese Entscheidung konnte nicht rückgängig gemacht werden.",
      "rejectTitle": "Anfragen ablehnen",
      "rejectCount": "Ausgewählt · {count}",
      "rejectNote": "Der Antragsteller wird mit Ihrer Notiz benachrichtigt.",
      "rejectPlaceholder": "Notiz für den Antragsteller hinzufügen…",
      "rejectConfirm": "Ablehnen",
      "emptyTitle": "Nichts in der Warteschlange",
      "emptyBody": "Neue Anfragen erscheinen hier, sobald sie eintreffen.",
      "caughtUpTitle": "Alles erledigt",
      "caughtUpBody": "Derzeit keine Anfragen in diesem Tab.",
      "errorTitle": "Diese Warteschlange konnte nicht geladen werden",
      "loading": "Warteschlange wird geladen",
      "selectPrompt": "Anfrage auswählen",
      "daysUnit": "{count} Tage",
      "description": "Eine Arbeitsliste mit Genehmigen und Ablehnen je Eintrag."
    }
  },
  "reports": {
    "title": "Geplante Berichte",
    "subtitle": "Wiederkehrende Daten-Schnappschüsse einer Seite, zugestellt als In-App-Benachrichtigungen.",
    "new": "Neuer Bericht",
    "loadFailed": "Geplante Berichte konnten nicht geladen werden.",
    "saveFailed": "Dieser Bericht konnte nicht gespeichert werden.",
    "nextRun": "Nächste Ausführung",
    "emptyTitle": "Noch keine geplanten Berichte",
    "emptyBody": "Erstellen Sie einen, um wiederkehrende Daten-Schnappschüsse einer Tabellenseite zu erhalten.",
    "createTitle": "Neuer geplanter Bericht",
    "editTitle": "Geplanten Bericht bearbeiten",
    "nameLabel": "Name",
    "namePlaceholder": "z. B. Wöchentlicher Umsatz",
    "pageLabel": "Seite",
    "pagePlaceholder": "Seite wählen…",
    "frequencyLabel": "Häufigkeit",
    "frequency": {
      "daily": "Täglich",
      "weekly": "Wöchentlich",
      "monthly": "Monatlich"
    },
    "dayOfWeekLabel": "Tag",
    "dayOfMonthLabel": "Tag im Monat",
    "timeLabel": "Uhrzeit",
    "timezoneLabel": "Zeitzone",
    "formatLabel": "Zustellung",
    "formatHint": "Daten-Schnappschuss (PDF/PNG-Rendering folgt in einer späteren Version) — jede Ausführung erzeugt einen CSV-Schnappschuss und eine In-App-Benachrichtigung.",
    "recipientsLabel": "Empfänger",
    "recipientsHint": "Wird mit dem Bericht gespeichert. E-Mail-Zustellung folgt in einer späteren Version — Ausführungen benachrichtigen vorerst in der App.",
    "deliveryBadge": "CSV-Schnappschuss",
    "delete": "Löschen",
    "create": "Erstellen",
    "cadence": {
      "daily": "Täglich um {time} ({zone})",
      "weekly": "Wöchentlich · {day} um {time} ({zone})",
      "monthly": "Monatlich · Tag {day} um {time} ({zone})"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "In der App",
      "email": "E-Mail",
      "push": "Push"
    },
    "event": {
      "reportReady": "Geplanter Bericht fertig",
      "reportFailed": "Geplanter Bericht fehlgeschlagen",
      "backupCompleted": "Sicherung abgeschlossen",
      "ruleNotice": "Eine Meldung einer Regel",
      "mention": "Jemand hat mich erwähnt",
      "formsAnswer": "Ein Formular hat eine neue Antwort",
      "formsLimit": "Ein Formular hat sein Limit erreicht",
      "chatBudget": "Die automatischen Antworten eines Chats sind für heute beendet",
      "chatWaiting": "Ein Website-Chat wartet auf eine Person",
      "chatPaused": "Neue Website-Chats wurden pausiert",
      "translationsFilled": "Eine Füllung mit KI ist beendet",
      "mailMailbox": "Ein Postfach empfängt keine E-Mails mehr",
      "mailSending": "E-Mails gehen nicht mehr über eine Anmeldung hinaus",
      "deskReplyUndelivered": "Eine Antwort hat den Kunden nicht erreicht",
      "deskMailHeld": "Eine E-Mail wurde am Helpdesk angehalten",
      "deskAssigned": "Ein Ticket ist Ihnen zugewiesen",
      "deskAtRisk": "Das Ziel eines Tickets ist in Gefahr",
      "deskWeek": "Die Woche Ihres Teams im Helpdesk",
      "pinTablet": "An einem gemeinsamen Tablet wurden viele falsche PINs eingegeben",
      "pinNewCode": "Jemand hat Ihnen einen neuen Startcode für ein gemeinsames Tablet erstellt"
    }
  },
  "theme": {
    "toLight": "Heller Modus",
    "toDark": "Dunkler Modus"
  },
  "audit": {
    "action": {
      "view": "Anzeigen"
    },
    "actor": {
      "apiKey": "API-Schlüssel",
      "automation": "Automatisierung",
      "system": "System",
      "user": "Benutzer"
    },
    "category": {
      "auth": "Anmeldung & Konten",
      "automation": "Automatisierungen",
      "connection": "Verbindungen",
      "data": "Datensätze",
      "export": "Importe & Exporte",
      "llm": "KI-Assistenz",
      "rbac": "Rollen & Berechtigungen",
      "schema": "Schema",
      "settings": "Einstellungen",
      "system": "System",
      "addOn": "Add-ons",
      "app": "Apps",
      "payments": "Zahlungen",
      "leads": "Firmensuche"
    },
    "column": {
      "action": "Aktion",
      "actor": "Akteur",
      "category": "Kategorie",
      "details": "Details",
      "when": "Zeitpunkt"
    },
    "drawer": {
      "actorId": "Akteur-ID",
      "actorKind": "Akteurstyp",
      "after": "Nachher",
      "before": "Vorher",
      "category": "Kategorie",
      "changes": "Änderungen",
      "connection": "Verbindung",
      "field": "Feld",
      "ip": "IP-Adresse",
      "noChanges": "Für diese Aktion wurden keine Vorher-/Nachher-Stände erfasst.",
      "none": "Keine",
      "requestId": "Anfrage-ID",
      "resource": "Ressource",
      "subtitle": "{actor} · {when}",
      "truncated": "Bei 16 KB abgeschnitten",
      "userAgent": "User-Agent",
      "subtitleVia": "{actor}, über {name} · {when}"
    },
    "empty": {
      "body": "Änderungen an Daten, Schema, Einstellungen und Berechtigungen erscheinen hier, sobald sie geschehen.",
      "filtered": {
        "body": "Erweitern Sie den Zeitraum oder setzen Sie den Kategoriefilter zurück.",
        "title": "Nichts entspricht diesen Filtern"
      },
      "title": "Es wurde noch nichts protokolliert"
    },
    "filterActor": "Akteur-ID",
    "filterCategoryAny": "Beliebige Kategorie",
    "filterCategory": "Nach Kategorie filtern",
    "filterFrom": "Von",
    "filterTo": "Bis",
    "listFailed": {
      "title": "Das Audit-Log konnte nicht geladen werden"
    },
    "loadMore": "Ältere Einträge laden",
    "subtitle": "Jede Änderung auf diesem Server, wer sie vorgenommen hat und was sie geändert hat.",
    "title": "Audit-Log",
    "via": "über {name}"
  },
  "security": {
    "password": {
      "changedBody": "Verwenden Sie das neue Passwort bei Ihrer nächsten Anmeldung. Andere Geräte bleiben angemeldet — beenden Sie diese Sitzungen, wenn Sie das nicht möchten.",
      "changed": "Passwort geändert",
      "confirm": "Neues Passwort bestätigen",
      "current": "Aktuelles Passwort",
      "failed": "Ihr Passwort konnte nicht geändert werden",
      "helper": "Mindestens {min} Zeichen.",
      "mismatch": "Die beiden Passwörter stimmen nicht überein.",
      "new": "Neues Passwort",
      "submit": "Passwort ändern",
      "title": "Passwort"
    },
    "sessions": {
      "expires": "Läuft {at} ab",
      "failedBody": "Diese Liste ist die einzige Stelle, die zeigt, wo Ihr Konto angemeldet ist — behandeln Sie eine leere Liste daher als unbekannt und nicht als „nirgendwo angemeldet“.",
      "failed": "Ihre Sitzungen konnten nicht gelesen werden",
      "ip": "IP {ip}",
      "loading": "Es wird nach anderen angemeldeten Geräten gesucht…",
      "noIp": "Keine IP erfasst",
      "revokeBody": "Die Sitzung endet sofort, und wer sie gerade nutzt, muss sich erneut anmelden.",
      "revokeFailed": "Dieses Gerät konnte nicht abgemeldet werden",
      "revokeTitle": "Dieses Gerät abmelden",
      "revoke": "Abmelden",
      "seenUnknown": "Zuletzt aktiv: unbekannt",
      "seen": "Zuletzt aktiv {since}",
      "thisDevice": "Dieses Gerät",
      "title": "Angemeldet",
      "unknownDevice": "Unbekanntes Gerät"
    },
    "subtitle": "Ihr Passwort, Ihr zweiter Faktor und überall dort, wo Sie angemeldet sind.",
    "title": "Sicherheit",
    "twoFactor": {
      "activateFailed": "Dieser Code wurde nicht akzeptiert",
      "activate": "Zwei-Faktor aktivieren",
      "body": "Eine Authenticator-App erzeugt einen 6-stelligen Code, nach dem Adminium nach Ihrem Passwort fragt.",
      "code": "Code aus Ihrer App",
      "copyKey": "Einrichtungsschlüssel kopieren",
      "copyLink": "Einrichtungslink kopieren",
      "disableBody": "Ihr Konto verwendet dann wieder nur das Passwort, und Ihre Wiederherstellungscodes funktionieren nicht mehr.",
      "disableConfirm": "Deaktivieren",
      "disableFailed": "Zwei-Faktor konnte nicht deaktiviert werden",
      "disablePassword": "Ihr Passwort",
      "disableTitle": "Zwei-Faktor-Authentifizierung deaktivieren",
      "disable": "Zwei-Faktor deaktivieren",
      "enrollFailed": "Die Einrichtung konnte nicht gestartet werden",
      "enroll": "Zwei-Faktor einrichten",
      "hide": "Einrichtungsschlüssel verbergen",
      "off": "Aus",
      "on": "An",
      "recovery": {
        "body": "Jeder Code meldet Sie einmal an, falls Sie Ihren Authenticator verlieren. Sie werden nur jetzt angezeigt.",
        "copy": "Codes kopieren",
        "title": "Speichern Sie Ihre Wiederherstellungscodes"
      },
      "reveal": "Einrichtungsschlüssel anzeigen",
      "secretHelper": "Scannen nicht möglich? Fügen Sie den Einrichtungslink in Ihre Authenticator-App ein oder tippen Sie den Schlüssel von Hand ein.",
      "qr": "QR-Code zum Scannen mit Ihrer Authenticator-App",
      "scan": "Scannen Sie diesen Code mit einer Authenticator-App auf Ihrem Telefon und geben Sie dann den angezeigten Code ein. Er wird nur jetzt angezeigt.",
      "secret": "Einrichtungsschlüssel",
      "title": "Zwei-Faktor-Authentifizierung"
    },
    "figma": {
      "title": "Figma",
      "none": "Nicht verbunden. Verbinde Figma im Designer über das Menü „Anhängen“, „Aus Figma…“.",
      "connectedAs": "Mit Figma verbunden als {handle}",
      "kept": "Verschlüsselt auf diesem Server nur für dich gespeichert. Nur deine eigenen Importe verwenden es.",
      "environment": "Es wird das Figma-Token aus der Umgebung dieses Projekts verwendet.",
      "changeToken": "Token ändern",
      "disconnect": "Trennen",
      "newToken": "Neues Token",
      "saveToken": "Token speichern",
      "cancel": "Abbrechen",
      "close": "Schließen",
      "refused": "Figma hat dieses Token nicht akzeptiert. Prüfe es und füge es erneut ein.",
      "off": "Figma ist auf diesem Server aus: Netzwerkfunktionen sind ausgeschaltet.",
      "unreachable": "Figma hat nicht geantwortet. Versuche es gleich noch einmal.",
      "disconnectTitle": "Figma trennen?",
      "disconnectBody": "Deine Importe, die schon im Designer sind, bleiben."
    }
  },
  "team": {
    "action": {
      "reactivate": "Reaktivieren",
      "remove": "Löschen",
      "resend": "Neuer Link",
      "roles": "Rollen",
      "suspend": "Sperren",
      "handOn": "Zeilen übergeben"
    },
    "column": {
      "actions": "Aktionen",
      "lastSeen": "Zuletzt aktiv",
      "person": "Person",
      "roles": "Rollen",
      "status": "Status",
      "teams": "Teams"
    },
    "counts": "{active} aktiv · {invited} eingeladen · {suspended} gesperrt",
    "empty": {
      "body": "Laden Sie ein Teammitglied ein, damit es eine eigene Anmeldung und Rolle erhält.",
      "filtered": {
        "body": "Setzen Sie die Filter zurück, um das ganze Verzeichnis zu sehen.",
        "title": "Niemand entspricht diesen Filtern"
      },
      "title": "Nur Sie haben ein Konto"
    },
    "filterRoleAny": "Beliebige Rolle",
    "filterRole": "Nach Rolle filtern",
    "filterStatusAny": "Beliebiger Status",
    "filterStatus": "Nach Status filtern",
    "invite": {
      "copied": "Kopiert",
      "copyLink": "Link kopieren",
      "created": {
        "body": "Senden Sie diesen Link selbst an {email}. Er wird nur ein einziges Mal angezeigt — Adminium speichert davon nur einen Hash, und wenn Sie ihn verlieren, müssen Sie die Einladung löschen und eine neue ausstellen.",
        "title": "Einladung erstellt",
        "bodyEmailed": "Adminium hat diesen Link per E-Mail an {email} gesendet. Er steht auch hier, falls die E-Mail nicht ankommt, und wird nur einmal angezeigt – Adminium speichert nur einen Hash davon."
      },
      "emailIt": "Einladung per E-Mail senden",
      "expiresRelative": "Der Link läuft {at} ab ({relative}).",
      "expires": "Der Link läuft {at} ab.",
      "noEmail": {
        "smtp": "Für diese Instanz ist kein SMTP-Server konfiguriert, es gibt also nichts, womit E-Mails versendet werden könnten. Teilen Sie den Link über einen Kanal, dem Sie bereits vertrauen.",
        "title": "Adminium hat diesen Link nicht per E-Mail versendet",
        "unknown": "Adminium konnte nicht prüfen, ob diese Instanz E-Mails versenden kann. Teilen Sie den Link über einen Kanal, dem Sie bereits vertrauen."
      },
      "emailed": {
        "title": "Adminium hat diesen Link per E-Mail gesendet",
        "body": "Die Einladung ist unterwegs an {email}. Ist sie in ein paar Minuten nicht angekommen, geben Sie den Link oben über einen Kanal weiter, dem Sie bereits vertrauen."
      }
    },
    "inviteButton": "Teammitglied einladen",
    "inviteDialog": {
      "description": "Adminium erstellt das Konto und gibt Ihnen einen einmaligen Aktivierungslink zum Weitergeben.",
      "emailPlaceholder": "name@example.com",
      "email": "E-Mail",
      "failed": "Die Einladung konnte nicht erstellt werden",
      "namePlaceholder": "z. B. Dana Osei",
      "name": "Name",
      "rolesHelper": "Wählen Sie die Rolle mit den geringsten Rechten, die für die Arbeit ausreicht. Sie können das später ändern.",
      "roles": "Rollen",
      "submit": "Einladung erstellen",
      "title": "Teammitglied einladen"
    },
    "listFailed": {
      "title": "Das Verzeichnis konnte nicht geladen werden"
    },
    "loadMore": "Mehr laden",
    "neverSignedIn": "Nie angemeldet",
    "noRoles": "Keine Rollen",
    "remove": {
      "body": "Dies löscht das Konto von {name} samt Einstellungen und Anmeldesitzungen und entfernt den Namen aus dem Nachweis der von dieser Person geänderten Einstellungen. Ein Sperren behält all das und verhindert lediglich die Anmeldung. Das lässt sich nicht rückgängig machen.",
      "confirm": "Endgültig löschen",
      "prompt": "Geben Sie „{email}“ zur Bestätigung ein",
      "title": "Konto endgültig löschen",
      "failed": "Das Konto wurde nicht gelöscht",
      "rows": {
        "needed": "Wähle zuerst, wer die Zeilen übernimmt.",
        "line": "{table}: {count}",
        "to": "Übergeben an",
        "choose": "Person wählen …",
        "kept": "Zeilen privater Tabellen bleiben, wie sie sind: Niemand sonst darf sie lesen.",
        "unreadable": "{names} konnte nicht geprüft werden. Dort können Zeilen diese Person noch nennen."
      }
    },
    "roles": {
      "unavailable": "Rollen sind für Ihr Konto nicht sichtbar, daher können hier keine zugewiesen werden.",
      "above": "Rollen mit Berechtigungen, die Sie nicht haben, können hier weder vergeben noch entzogen werden.",
      "refused": "Sie können nur Rollen vergeben, deren Berechtigungen Sie selbst haben, und keine Rolle entziehen, die mehr Berechtigungen hat als Sie.",
      "accountRefused": "Diese Person hat Berechtigungen oder Zeilen, auf die Sie keinen Zugriff haben. Sie können daher weder ihre E-Mail-Adresse ändern noch ihr einen neuen Anmeldelink senden.",
      "reachRefused": "Dadurch kämen Zeilen in Ihre Reichweite, die Ihre Rolle Ihnen nicht gibt.",
      "signInLocked": "Diese Person hat Berechtigungen oder Zeilen, auf die Sie keinen Zugriff haben. Einen neuen Link kann daher nur jemand senden, der Zugriff darauf hat."
    },
    "rolesDialog": {
      "description": "Ein Benutzer erhält die Vereinigung aller Rollen, die er innehat.",
      "failed": "Die Rollen konnten nicht geändert werden",
      "title": "Rollen für {name}",
      "invitedNote": "Wenn Sie dieser Person eine weitere Rolle geben, endet ihre aktuelle Einladung: Senden Sie ihr danach einen neuen Link."
    },
    "rolesLocked": "Zum Ändern von Rollen wird die Berechtigung „Rollen verwalten“ benötigt.",
    "search": "Name oder E-Mail suchen",
    "sampleNote": "{count} Beispielpersonen stammen aus den Beispieldaten einer App. Sie können sich nicht anmelden und verschwinden, wenn die Beispieldaten entfernt werden.",
    "status": {
      "active": "Aktiv",
      "invited": "Eingeladen",
      "sample": "Beispielperson",
      "suspended": "Gesperrt"
    },
    "subtitle": "Alle, die sich anmelden können, mit ihren Rollen und Teams.",
    "title": "Personen",
    "twoFactorOn": "Zwei-Faktor-Authentifizierung ist aktiviert",
    "twoFactorShort": "2FA",
    "actionFailed": "Diese Änderung wurde nicht vorgenommen",
    "teams": {
      "title": "Teams",
      "failed": "Das Team wurde nicht geändert",
      "over": "{name} leitet mehr als {max} Personen. Nur die ersten {max} werden erreicht.",
      "empty": "Noch keine Teams",
      "deleteTitle": "„{name}“ löschen?",
      "deleteBody": "Die Leitung erreicht die Zeilen der Mitglieder nicht mehr. Kein Konto und keine Zeile wird angetastet.",
      "delete": "Team löschen",
      "memberCount": "{count, plural, one {# Person} other {# Personen}}",
      "noMembers": "In diesem Team ist noch niemand.",
      "leads": "Leitet",
      "removeLabel": "{name} aus {team} entfernen",
      "addMember": "Person wählen …",
      "sample": "{name} (Beispiel)",
      "add": "Hinzufügen",
      "pageSubtitle": "Gruppen von Personen, jede mit jemandem, der sie leitet.",
      "notice": "Ein Team entscheidet, wessen Datensätze eine Person öffnen kann, wenn ihre Rolle „die ihres Teams“ sagt.",
      "rolesLink": "Rollen & Zugriff",
      "newTeam": "Neues Team",
      "summary": "{teams, plural, one {# Team} other {# Teams}} · {people, plural, one {# Person} other {# Personen}} in mindestens einem",
      "loadFailed": "Die Teams ließen sich nicht lesen.",
      "caption": "Teams, wer sie leitet und wer dazugehört",
      "colTeam": "Team",
      "colLead": "Leitung",
      "colMembers": "Mitglieder",
      "noLead": "Niemand leitet es",
      "onlyLead": "Nur die Leitung",
      "inAll": "{names} · {count, plural, one {# Person} other {# Personen}} insgesamt",
      "emptyBody": "Solange es keines gibt, öffnet eine Rolle mit „die ihres Teams“ dieselben Zeilen wie mit „die eigenen“.",
      "untitled": "Team ohne Namen",
      "sheetEyebrow": "Team",
      "nameLabel": "Name",
      "namePlaceholder": "z. B. Nord",
      "people": "Personen",
      "peopleHint": "Haken Sie an, wer leitet. „Die ihres Teams“ umfasst bei einer Leitung alle hier.",
      "addLabel": "Person hinzufügen",
      "save": "Team speichern",
      "needName": "Geben Sie dem Team zuerst einen Namen."
    },
    "teamLeads": "{team} (leitet)",
    "handOver": {
      "title": "{count, plural, one {Ihre # Zeile} other {Ihre # Zeilen}} übergeben an …",
      "remove": "Sie gehören {name}. Endgültig entfernt, gehörten sie niemandem mehr: Wählen Sie, wer sie übernimmt.",
      "suspend": "Sie gehören {name}. Nach dem Sperren bleiben sie bei {name}, bis jemand sie übernimmt.",
      "later": "{name} ist gesperrt, und sie gehören weiterhin {name}. Wählen Sie, wer sie übernimmt.",
      "keep": "Vorerst niemand",
      "laterTitle": "Zeilen von {name} übergeben",
      "unknown": "Welche Zeilen {name} nennen, ließ sich nicht lesen.",
      "none": "Keine Zeile nennt {name}.",
      "failed": "Die Zeilen wurden nicht übergeben",
      "confirm": "Übergeben"
    },
    "suspend": {
      "title": "{name} sperren?",
      "body": "{name} kann sich nicht mehr anmelden und wird überall abgemeldet. Konto, Rollen und Verlauf bleiben erhalten, und Sie können die Sperre aufheben.",
      "failed": "Das Konto wurde nicht gesperrt",
      "confirmHand": "Übergeben und sperren"
    },
    "apiKeys": {
      "revokedOnSuspend": "Alle API-Schlüssel, die {name} erstellt hat, werden jetzt widerrufen. Eine Reaktivierung von {name} bringt sie nicht zurück.",
      "revokedOnRemove": "Alle API-Schlüssel, die {name} erstellt hat, werden widerrufen."
    },
    "statusLinks": {
      "end": "{count, plural, one {# Link zu einer Statusseite} other {# Links zu Statusseiten}} beenden, die {name} kopiert hat",
      "why": "{name} könnte sie weiter öffnen. Auch in schon gesendeten Nachrichten funktionieren sie dann nicht mehr; die nächste Nachricht erstellt einen neuen Link.",
      "confirm": "Links beenden",
      "endAny": "Links zu Statusseiten beenden, die {name} kopiert hat"
    }
  },
  "invoices": {
    "copySuffix": "{name} (Kopie)",
    "untitled": {
      "invoice": "Unbenannte Rechnung",
      "template": "Unbenannte Vorlage"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name} (Kopie)",
    "untitled": {
      "report": "Unbenannter Bericht",
      "template": "Unbenannte Vorlage"
    }
  },
  "shell": {
    "assistant": {
      "open": "{name} fragen",
      "working": "{name} arbeitet",
      "unread": "1 ungelesene Antwort",
      "proposal": "Eine Änderung wartet auf dich"
    }
  },
  "quietHours": {
    "title": "Ruhezeiten",
    "leadOn": "In diesen Zeiten erscheint eine Meldung weiterhin in der Glocke, ohne Ton. Nur ihre E-Mail wartet und geht, wenn sie enden. Was eine Regel als dringend markiert, wird sofort gesendet.",
    "leadOff": "Aus. Meldungen und ihre E-Mails kommen an, sobald sie entstehen.",
    "on": "An",
    "off": "Aus",
    "zone": "Ihre Zeitzone",
    "zoneDefault": "Die des Unternehmens ({zone})",
    "days": "Tage und Zeiten",
    "fromShort": "Von",
    "toShort": "bis",
    "from": "Ruhe ab, {day}",
    "to": "Ruhe bis, {day}",
    "endsOn": "endet {day}",
    "copy": "Zeiten von {day} für jeden Tag verwenden",
    "example": "Eine E-Mail, die am {day} um {from} kommt, wird am {endDay} um {to} gesendet, es sei denn, ihre Art ist unten angehakt.",
    "always": "Trotzdem sofort melden bei …",
    "alwaysNote": "Übersichten behalten ihren eigenen Tag und ihre eigene Zeit, siehe unten.",
    "summariesTitle": "Übersichten",
    "summariesLead": "E-Mails, die eine Regel Ihnen mit Ihren eigenen Zeilen sendet, etwa eine Wochenübersicht. Jede ist eine E-Mail: In Ihren Ruhezeiten wartet sie wie jede andere.",
    "summariesOff": "Aus. Keine Regel sendet Ihnen eine Übersicht. Ihr Tag und Ihre Zeit bleiben gespeichert, bis Sie sie wieder einschalten.",
    "digestDay": "Tag",
    "digestWhenRun": "Am Tag, an dem sie erstellt werden",
    "digestTime": "Uhrzeit"
  },
  "consent": {
    "panel": {
      "title": "E-Mail-Einwilligung",
      "replied": "Geantwortet",
      "repliedHint": "Die Person hat auf eine Marketing-E-Mail geantwortet. Das stoppt ihre E-Mail-Serien.",
      "record": "Einwilligung erfassen…",
      "saidNo": "Hat abgelehnt",
      "loadFailed": "Die E-Mail-Einwilligung konnte nicht geladen werden.",
      "retry": "Erneut versuchen",
      "loading": "E-Mail-Einwilligung wird geladen…",
      "banner": "Seit {date} auf der Liste „Keine E-Mails“ ({why}). Marketing-E-Mails überspringen diese Person; Service-E-Mails wie Angebote und Belege erreichen sie weiterhin.",
      "erased": "Diese Person wurde gelöscht. Ihre Adresse bleibt auf der Liste „Keine E-Mails“, damit sie nie wieder angeschrieben wird. Sonst wird nichts über sie aufbewahrt.",
      "noAddress": "Dieser Datensatz hat noch keine E-Mail-Adresse.",
      "history": "Verlauf der Einwilligung",
      "historyNote": "Neueste zuerst. So aufbewahrt, wie es geschah; Einträge lassen sich nicht ändern.",
      "historyEmpty": "Noch nichts erfasst."
    },
    "purpose": {
      "newsletter": "Newsletter",
      "surveys": "Umfragen"
    },
    "state": {
      "yes": "Darf angeschrieben werden",
      "notAsked": "Nicht gefragt",
      "unsubscribed": "Abgemeldet",
      "no": "Abgelehnt"
    },
    "why": {
      "link": "abgemeldet",
      "spam": "als Spam markiert",
      "bounce": "Mail unzustellbar",
      "hand": "von Hand hinzugefügt",
      "relayUnsubscribe": "über den Mail-Dienst abgemeldet",
      "oldMark": "abgemeldet, bevor Aufzeichnungen geführt wurden",
      "leadFinder": "Widerspruch über Lead finder",
      "erased": "auf Wunsch gelöscht"
    },
    "how": {
      "inPerson": "Persönlich",
      "phone": "Telefonisch",
      "email": "Per E-Mail",
      "paper": "Auf Papier"
    },
    "line": {
      "form": "Im Formular „{form}“ zugestimmt",
      "formVersion": "Im Formular „{form}“ zugestimmt (Wortlaut {version})",
      "confirmed": "Per E-Mail bestätigt",
      "confirmedOn": "per E-Mail bestätigt {date}",
      "recorded": {
        "inPerson": "Persönlich zugestimmt, erfasst von {name}",
        "phone": "Telefonisch zugestimmt, erfasst von {name}",
        "email": "Per E-Mail zugestimmt, erfasst von {name}",
        "paper": "Auf Papier zugestimmt, erfasst von {name}"
      },
      "ticked": "Angehakt von {name}",
      "unticked": "Haken entfernt von {name}",
      "reviewYes": "Bestätigt von {name}",
      "reviewYesExtra": "(angehakt, bevor Aufzeichnungen geführt wurden)",
      "reviewNo": "Bei der Versandprüfung ausgelassen von {name}",
      "import": "Aus einer Datei übernommen",
      "importNo": "Aus einer Datei als Nein übernommen",
      "ownPageYes": "Auf der eigenen Seite zugestimmt",
      "ownPageNo": "Auf der eigenen Seite abgelehnt",
      "forget": "Bat darum, die eigenen Daten zu vergessen",
      "ruleYes": "Von einer Automatisierung auf Ja gesetzt",
      "ruleNo": "Von einer Automatisierung auf Nein gesetzt",
      "apiYes": "Über die API auf Ja gesetzt",
      "apiNo": "Über die API auf Nein gesetzt",
      "systemYes": "Auf Ja gesetzt",
      "systemNo": "Auf Nein gesetzt",
      "unsubscribed": {
        "newsletter": "Vom Newsletter über den E-Mail-Link abgemeldet",
        "surveys": "Von Umfragen über den E-Mail-Link abgemeldet"
      },
      "unsubscribedAll": "Von allen Marketing-E-Mails über den E-Mail-Link abgemeldet",
      "oneClick": "Mit der Abmeldetaste des eigenen Mailprogramms abgemeldet",
      "mailService": "Vom Mail-Dienst gestoppt",
      "replied": "Geantwortet – E-Mail-Serien gestoppt",
      "by": "von {name}",
      "from": "von {ip}",
      "note": "„{note}“"
    },
    "toast": {
      "recorded": "Einwilligung erfasst: {purpose}.",
      "replied": "Als geantwortet markiert. Die E-Mail-Serien stoppen.",
      "saidNo": "Die Person steht jetzt auf der Liste „Keine E-Mails“.",
      "already": "Die Person stand bereits auf der Liste „Keine E-Mails“.",
      "failed": "Das wurde nicht gespeichert. Versuchen Sie es erneut.",
      "erased": "Diese Person wurde gelöscht: Über sie wird nichts mehr erfasst."
    },
    "confirm": {
      "repliedTitle": "Als geantwortet markieren?",
      "repliedConfirm": "Als geantwortet markieren",
      "saidNoTitle": "Auf die Liste „Keine E-Mails“ setzen?",
      "saidNoBody": "Marketing-E-Mails überspringen diese Person ab jetzt; Service-E-Mails wie Angebote und Belege erreichen sie weiterhin. Nur ein Super Admin kann sie wieder von der Liste nehmen.",
      "saidNoConfirm": "Auf die Liste setzen",
      "cancel": "Abbrechen"
    },
    "dialog": {
      "title": "Einwilligung erfassen",
      "purpose": "Zweck",
      "how": "Wie wurde zugestimmt?",
      "note": "Notiz",
      "stamp": "Ihr Name und das heutige Datum werden dazu gespeichert.",
      "cancel": "Abbrechen",
      "save": "Einwilligung erfassen",
      "close": "Schließen"
    }
  },
  "shownIn": {
    "label": "Angezeigt in",
    "all": "Alle Arbeitsbereiche",
    "chosen": "Nur diese Arbeitsbereiche",
    "none": "Kein Arbeitsbereich",
    "noneHint": "In keinem Arbeitsbereich aufgeführt. Haken Sie einen an, um es dort aufzuführen. Was es bereits verwendet, versendet es weiterhin.",
    "unseen": "{count, plural, one {Auch in # Arbeitsbereich angezeigt, den Sie nicht sehen.} other {Auch in # Arbeitsbereichen angezeigt, die Sie nicht sehen.}}",
    "unseenChip": "{count, plural, one {# weiterer Arbeitsbereich} other {# weitere Arbeitsbereiche}}",
    "filter": {
      "label": "Arbeitsbereich",
      "other": "Andere Datenbanken"
    },
    "hidden": {
      "here": "Nicht in {workspace} aufgeführt. Was es verwendet, versendet es weiterhin.",
      "other": "Hier nicht aufgeführt. Was es verwendet, versendet es weiterhin."
    },
    "kind": {
      "emailTemplate": "E-Mail-Vorlage",
      "report": "Berichtslayout",
      "invoice": "Rechnungslayout"
    },
    "deletePlan": {
      "lead": "{count, plural, one {# Element ist nur hier aufgeführt. Nach dem Löschen ist es in keinem Arbeitsbereich aufgeführt:} other {# Elemente sind nur hier aufgeführt. Nach dem Löschen sind sie in keinem Arbeitsbereich aufgeführt:}}",
      "after": "Sie bleiben bestehen, und was sie verwendet, versendet sie weiterhin. Sie können später neue Arbeitsbereiche für sie wählen."
    },
    "saveFailed": "Konnte nicht ändern, wo es aufgeführt ist",
    "docsLink": "So funktioniert „Angezeigt in“"
  },
  "appCopies": {
    "retired": {
      "body": "Sie ist nicht mehr unter dieser Adresse. Öffnen Sie die Kopie, die Sie meinten:",
      "open": "Auf {database} öffnen",
      "title": "{app} ist auf {databases} installiert"
    }
  },
  "appFiles": {
    "download": {
      "action": "Herunterladen",
      "again": "Erneut herunterladen",
      "appLabel": "{name} herunterladen",
      "body": "Die Datei enthält die Bildschirme und ihren Quellcode, damit ein anderer Server sie weiter bearbeiten kann. Build-Einstellungen und Skripte bleiben draußen.",
      "buildFailed": "Die Bildschirme ließen sich nicht bauen, daher kann die App nicht gepackt werden. {message}",
      "cancel": "Abbrechen",
      "catalog": "Diese App stammt aus dem Katalog. Ihre Bildschirme werden hier nie neu gepackt.",
      "checkFailed": "Die App hat ihre Prüfung nicht bestanden, daher kann sie nicht gepackt werden.",
      "close": "Fertig",
      "closeLabel": "Schließen",
      "copied": "Kopiert",
      "copy": "Kopieren",
      "downloading": "{file} wird heruntergeladen",
      "fingerprint": "Fingerabdruck",
      "fingerprintHint": "Wer sie installiert, kann die Datei damit prüfen.",
      "hitId": "{file}, Zeile {line}: eine ID dieses Servers",
      "hitSecret": "{file}, Zeile {line}: ein Geheimnis, das dieser Server aufbewahrt",
      "leaks": "Die Datei würde etwas enthalten, das auf diesem Server bleiben muss, daher wurde sie nicht erstellt. Nehmen Sie es aus diesen Dateien heraus und laden Sie dann erneut herunter.",
      "noVersions": "Es ist noch nichts gebaut, also gibt es nichts herunterzuladen.",
      "notInstalled": "Diese App ist noch nicht aus ihrem Ordner installiert, daher gibt es keine Version als Ausgangspunkt.",
      "notYet": "Wird erstellt, wenn Sie auf Herunterladen drücken",
      "packing": "Prüfen, bauen und packen …",
      "title": "{app} herunterladen",
      "tooLarge": "Die Datei wäre {size} groß, und ein Upload darf höchstens 32 MB haben. Meist liegt es an großen Bildern in den Bildschirmen oder Beispielzeilen.",
      "version": "Version",
      "versionBelow": "Sie darf nicht niedriger sein als {version}, die Version der App.",
      "versionShape": "Eine Version besteht aus drei Zahlen, etwa 1.2.0."
    }
  },
  "workspaces": {
    "filter": {
      "label": "Arbeitsbereich",
      "all": "Alle Arbeitsbereiche"
    },
    "column": "Arbeitsbereiche",
    "alsoIn": "auch in {workspace}",
    "section": {
      "addOn": "Add-on"
    },
    "serverNav": "Server",
    "card": {
      "server": "Server",
      "notInOne": "In keinem Arbeitsbereich",
      "workspace": "Arbeitsbereich"
    },
    "menu": {
      "title": "Arbeitsbereiche auf {server}",
      "manage": "Arbeitsbereiche verwalten"
    },
    "databases": "{count, plural, one {# Datenbank} other {# Datenbanken}}",
    "view": {
      "label": "Arbeitsbereiche anzeigen",
      "one": "Einzeln",
      "all": "Alle in einem Menü",
      "caption": "Gilt für alle auf diesem Server.",
      "docsLink": "So unterscheiden sich die beiden Ansichten"
    },
    "switched": "Zu {name} gewechselt"
  },
  "operatorLock": {
    "chip": "Vom Betreiber festgelegt",
    "lockedOff": "Der Betreiber hat dies für diese Installation ausgeschaltet."
  },
  "operatorSwitches": {
    "sqlite": "Diese Installation öffnet keine SQLite-Dateien: Der Betreiber erlaubt nur Datenbankserver.",
    "unlistedHost": "Diese Installation verbindet sich nur mit den Datenbank-Hosts, die ihr Betreiber erlaubt.",
    "otherLogin": "Auf diesem Datenbank-Host funktionieren nur die Anmeldung und die Datenbank, die der Betreiber dieser Installation gegeben hat.",
    "metaFixed": "Der Betreiber legt fest, wo diese Installation ihre eigenen Daten speichert.",
    "storage": "Der Betreiber speichert die Dateien dieser Installation auf seinem eigenen Datenträger, daher kann kein anderes Ziel hinzugefügt oder getestet werden.",
    "webhooks": "Der Betreiber hat Webhook-Schritte für diese Installation ausgeschaltet.",
    "aiProvider": "Der Betreiber erlaubt in dieser Installation nur deinen eigenen Schlüssel für Anthropic, OpenAI oder Google.",
    "aiAddress": "Der Betreiber erlaubt in dieser Installation keine eigene KI-Adresse.",
    "payments": "Der Betreiber hat Zahlungsdienste für diese Installation ausgeschaltet.",
    "smsProviders": "Der Betreiber hat Textnachrichten für diese Installation ausgeschaltet.",
    "askOperator": "Nur wer diese Installation betreibt, kann das ändern.",
    "dataOverCap": "Diese Datenbank liegt über dem Größenlimit des Tests und ist daher schreibgeschützt. Löschen Sie einige Zeilen, um weiterzumachen.",
    "storageOverCap": "Die Dateien dieser Installation liegen über dem Limit des Tests, daher kann nichts mehr gespeichert werden. Löschen Sie einige Dateien, um weiterzumachen.",
    "extraSources": "Ein Test verbindet höchstens 3 Datenbanken. Entfernen Sie eine, um eine andere zu verbinden.",
    "sizeCapNotice": "Diese Datenbank liegt über dem Limit des Tests von {limit} MB und ist daher schreibgeschützt. Löschen Sie einige Zeilen, um weiterzumachen.",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "Limit {limit} MB",
    "sizeCapReadOnly": "Schreibgeschützt: Die Datenbank liegt über dem Limit des Tests",
    "packageUploads": "Der Betreiber installiert Add-ons und Apps in dieser Installation nur aus dem Katalog, daher sind Uploads ausgeschaltet.",
    "serverCodeUploads": "Diese Installation nimmt nur hochgeladene Pakete ohne Servercode an. Dieses Paket hat einen Teil, der auf dem Server laufen würde.",
    "uploadLimit": "Diese Installation nimmt {limit} Paket-Uploads pro Tag an, und sie sind aufgebraucht. Versuchen Sie es später erneut.",
    "packageUnderReview": "Der Betreiber prüft dieses Paket. Es kann installiert werden, sobald die Prüfung bestanden ist; das dauert meist nur wenige Minuten.",
    "packageRefused": "Die Prüfung des Betreibers hat dieses Paket abgelehnt: {reason}",
    "designerUploads": "Der Betreiber hat Uploads in den Designer für diese Installation ausgeschaltet.",
    "designerCode": "Der Betreiber hat eigenen Code für diese Installation ausgeschaltet: Der Designer baut nur aus Einstellungen.",
    "ownBuilds": "Der Betreiber hat eigene Builds für diese Installation ausgeschaltet.",
    "designerNetwork": "Der Betreiber hat die Bildersuche und Figma für diese Installation ausgeschaltet.",
    "userMail": "Dieser Test ist beendet, daher sendet diese Installation keine E-Mails mehr.",
    "testBudget": "Diese Installation hat in der letzten Minute {limit} Datenbankverbindungen getestet. Warten Sie {seconds, plural, one {# Sekunde} other {# Sekunden}} und versuchen Sie es erneut.",
    "payPages": "Der Betreiber hat Bezahlseiten für diese Installation ausgeschaltet.",
    "paymentWebhooks": "Der Betreiber lässt Zahlungsdienste diese Installation nicht aufrufen.",
    "mappedDomains": "Nur die Domains, die der Betreiber aufgeführt hat, können auf diese Installation zeigen.",
    "marketingCampaigns": "Der Betreiber hat Marketingkampagnen für diese Installation ausgeschaltet.",
    "liftMailHold": "In dieser Installation bleiben die heutigen Bounces und Spam-Meldungen bis morgen auf der Nicht-anschreiben-Liste.",
    "customerScreens": "Die KI, die mit dieser Installation kommt, baut nur Dashboards. Für Kundenseiten brauchst du deinen eigenen KI-Schlüssel.",
    "reasonOperatorAiOnly": "In dieser Installation läuft KI über die Verbindung des Betreibers, außer du fügst deinen eigenen Schlüssel für Anthropic, OpenAI oder Google hinzu.",
    "reasonOperatorAiScope": "Die KI, die mit dieser Installation kommt, baut nur Dashboards.",
    "reasonNotAllowed": "Der Betreiber erlaubt das in dieser Installation nicht."
  },
  "demo": {
    "accounts": {
      "title": "Das ist eine Demo",
      "lead": "Wählen Sie ein Konto und sehen Sie sich um. Sie bekommen eine eigene Kopie: Ändern Sie, was Sie möchten, niemand sonst sieht es, und sie wird innerhalb eines Tages gelöscht.",
      "signInAs": "Als {label} anmelden"
    },
    "locked": {
      "title": "Die Einrichtung ist in dieser Demo gesperrt",
      "body": "Alle, die diese Demo ausprobieren, beginnen mit derselben Einrichtung, deshalb lässt sie sich hier nicht ändern. Datensätze schon: Legen Sie an, bearbeiten und löschen Sie, was Sie möchten. In Ihrem eigenen Adminium ist all das offen.",
      "primary": "Zurück zur App"
    },
    "refused": {
      "full": "Diese Demo ist gerade voll. Versuchen Sie es in ein paar Minuten erneut.",
      "limit": "Aus diesem Netzwerk wurden zu viele Demos gestartet. Versuchen Sie es in einer Stunde erneut.",
      "notReady": "Diese Demo wird gerade aktualisiert. Versuchen Sie es in ein paar Minuten erneut.",
      "size": "Ihre Kopie dieser Demo ist voll, deshalb lässt sich darin nichts mehr speichern.",
      "setup": "Das ist eine Demo, deshalb lässt sich die Einrichtung nicht ändern. Datensätze schon.",
      "off": "Das ist in der Demo ausgeschaltet."
    }
  },
  "trial": {
    "noBackups": "Testzeiträume werden nicht gesichert. Exportieren Sie alles, was Sie behalten möchten.",
    "daysLeft": "{count, plural, one {Noch # Tag} other {Noch # Tage}}",
    "exportEverything": "Alles exportieren",
    "upgrade": "Upgrade",
    "ended": "Dieser Testzeitraum ist beendet.",
    "readOnly": "Nur lesen: Dieser Testzeitraum ist beendet",
    "readOnlyChip": "Nur lesen",
    "upgradeLine": "Diese Installation behalten: Alles bleibt, wie es ist.",
    "ownDatabase": "Ihre Datenbank auf {host} wird verwendet",
    "ownDatabaseNoHost": "Ihre eigene Datenbank wird verwendet",
    "ownDatabaseDown": "Ihre Datenbank auf {host} ist nicht erreichbar: {reason}",
    "ownDatabaseDownNoHost": "Ihre Datenbank ist nicht erreichbar: {reason}",
    "ownDatabaseChange": "Ändern",
    "ownDatabaseReason": {
      "auth": "Benutzername oder Passwort wurde abgelehnt",
      "unreachable": "sie antwortet nicht",
      "dns": "ihre Adresse wurde nicht gefunden",
      "tls": "die sichere Verbindung ist fehlgeschlagen",
      "refusedByUs": "dieser Server verbindet sich nicht mit dieser Adresse",
      "locked": "die Anmeldung wurde zu oft abgelehnt, daher wird bis zu einer Stunde gewartet",
      "ipv6Only": "sie ist nur über IPv6 erreichbar",
      "noDatabase": "die Datenbank existiert nicht",
      "noPermission": "diese Anmeldung darf sie nicht lesen",
      "empty": "sie hat keine Tabellen"
    }
  },
  "analytics": {
    "title": "Analysen",
    "subtitle": "Zahlen aus Ihren Tabellen und von Ihren Besuchern, an einem Ort.",
    "tab": {
      "overview": "Übersicht",
      "boards": "Boards",
      "visitors": "Besucher"
    },
    "period": {
      "menu": "Zeitraum",
      "today": "Heute",
      "days7": "7 Tage",
      "days30": "30 Tage",
      "month": "Dieser Monat",
      "lastMonth": "Letzter Monat",
      "custom": "Eigener…",
      "customShort": "Eigener",
      "zoneNote": "„Dieser Monat“ wird in der Zeitzone des Unternehmens gezählt ({zone}).",
      "applies": "Gilt für {n} von {m} Zahlen"
    },
    "compare": {
      "label": "Vergleichen mit:",
      "menu": "Vergleichen mit",
      "prior": "Vorheriger Zeitraum",
      "year": "Gleicher Zeitraum im Vorjahr",
      "note": "Eine Zahl ohne Daten im Vergleichszeitraum zeigt keine Änderung statt +100 %."
    },
    "custom": {
      "title": "Eigener Zeitraum",
      "from": "Von",
      "to": "Bis",
      "note": "Bis zu {n} Tage.",
      "apply": "Übernehmen",
      "order": "Der erste Tag muss vor dem letzten liegen.",
      "future": "Wählen Sie Tage bis heute.",
      "long": "Wählen Sie höchstens {n} Tage."
    },
    "reach": {
      "title": "Besucher erreichen diesen Server noch nicht",
      "body": "Dieser Server hat keine öffentliche Adresse, die Besucher öffnen können, daher wird nichts gezählt. Sobald er eine hat, erscheinen Besuche hier innerhalb einer Minute.",
      "check": "Erreichen Besucher Ihre öffentlichen Seiten?",
      "desktopTitle": "Dieser Computer stellt keine öffentlichen Seiten bereit",
      "desktopBody": "Adminium Desktop läuft nur auf diesem Computer, daher kann niemand von außen ihn besuchen und nichts wird gezählt. Bringen Sie Ihre App auf einen Server, um Besucher zu zählen. Ihre Boards und Zahlen funktionieren wie gewohnt.",
      "desktopLink": "So ziehen Sie auf einen Server um"
    },
    "overview": {
      "connection": "Verbindung",
      "automatic": "Ein automatisches Board aus Ihren Tabellen",
      "savedNote": "Als Board gespeichert",
      "firstEdit": "Ihre erste Änderung speichert es als Board",
      "edit": "Board bearbeiten",
      "saveFailed": "Das Board konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "visitorsTitle": "Besucher",
      "visitorsWhere": "Ihre Website und Ihr Shop",
      "vsPrior": "ggü. dem vorherigen Zeitraum",
      "vsYear": "ggü. dem gleichen Zeitraum im Vorjahr",
      "allVisitors": "Alle Besucher",
      "allTime": "Gesamter Zeitraum (fest)",
      "fixedMonths": "Letzte {n} Monate (fest)",
      "fixedDays": "Letzte {n} Tage (fest)",
      "fixedOwn": "Eigener Zeitraum (fest)",
      "dayOne": {
        "title": "Die Zählung hat heute begonnen.",
        "body": "Besuche erscheinen hier, sobald Menschen Ihre Website und Ihren Shop öffnen.",
        "link": "Ihre öffentlichen Seiten"
      },
      "reachable": "Besucher erreichen diesen Server",
      "off": {
        "title": "Die Zählung ist aus.",
        "ask": "Bitten Sie die Personen, die sich um den Datenschutz kümmern, sie einzuschalten.",
        "none": "Auf diesem Server wird nichts über Besucher gezählt.",
        "turnOn": "In Tracking einschalten"
      },
      "held": "Einige Zahlen sind ausgeblendet, weil Sie nur einige Zeilen lesen dürfen.",
      "nothing": {
        "title": "Noch keine Zahlen",
        "body": "Sobald eine Datenbank mit Tabellen verbunden ist, die Sie lesen dürfen, erscheinen ihre Zahlen hier."
      },
      "none": {
        "title": "Hier gibt es noch nichts zu zählen",
        "body": "Diese Datenbank hat keine Tabelle mit Datumsangaben, aus der sich Zahlen zeichnen lassen. Boards, die Sie erstellen, erscheinen im Tab Boards."
      }
    },
    "boards": {
      "figure": "1 Zahl",
      "figures": "{n} Zahlen",
      "fromApp": "Aus der App {app}",
      "savedFromOverview": "Aus der Übersicht gespeichert am {date}",
      "edited": "Bearbeitet {when}",
      "editedBy": "Bearbeitet {when} von {name}",
      "more": "{name}: mehr",
      "open": "Öffnen",
      "edit": "Im Builder bearbeiten",
      "toPages": "Nach Seiten verschieben",
      "toAnalytics": "Nach Analysen verschieben",
      "history": "Verlauf",
      "inAnalytics": "Analysen",
      "inPages": "Seiten",
      "madeHere": "Hier erstellt",
      "fromApps": "Aus Apps",
      "all": "Alle",
      "show": "Anzeigen",
      "new": "Neues Board",
      "newNote": "Es öffnet sich im Builder und liegt in Analysen.",
      "name": "Name",
      "newFailed": "Das Board konnte nicht erstellt werden. Versuchen Sie es erneut.",
      "make": "Board erstellen",
      "none": "Noch keine Boards",
      "noneBody": "Ein Board ist eine Seite mit Zahlen Ihrer Wahl. Erstellen Sie eines im Builder, oder bearbeiten Sie die Übersicht – dann wird sie als Ihr erstes Board gespeichert.",
      "countOne": "1 Board, das Sie öffnen dürfen",
      "count": "{n} Boards, die Sie öffnen dürfen",
      "note": "Ein Board ist eine Dashboard-Seite. Es erscheint an einer Stelle in der Seitenleiste: unter Analysen oder Seiten.",
      "moveFailed": "Das Board konnte nicht verschoben werden. Versuchen Sie es erneut."
    },
    "board": {
      "gone": "Dieses Board gibt es nicht",
      "goneBody": "Es wurde entfernt, oder Sie dürfen es nicht öffnen.",
      "back": "Alle Boards",
      "breadcrumb": "Brotkrumen",
      "edit": "Bearbeiten",
      "menu": "Board-Menü",
      "asPage": "Als Seite öffnen",
      "share": "Teilen…",
      "duplicate": "Duplizieren",
      "copyName": "{name} (Kopie)",
      "shareButton": "Teilen"
    },
    "history": {
      "title": "Verlauf · letzte 10 Versionen",
      "made": "Hat das Board erstellt",
      "period": "Hat den Zeitraum geändert",
      "added": "Hat „{title}“ hinzugefügt",
      "removed": "Hat „{title}“ entfernt",
      "movedOne": "Hat „{title}“ verschoben",
      "moved": "Hat {n} Zahlen verschoben",
      "changedOne": "Hat „{title}“ geändert",
      "changed": "Hat das Board geändert",
      "someone": "Jemand, der nicht mehr da ist",
      "milo": "Milo, auf Bitte von {name}",
      "none": "Noch keine Versionen. Jede Änderung am Board wird hier aufbewahrt, die letzten 10.",
      "restore": "Wiederherstellen",
      "restored": "Zurückgesetzt",
      "refused": "Das lässt sich nicht zurücksetzen: Das Board wurde seitdem geändert.",
      "note": "Eine Version öffnen zeigt sie; „Wiederherstellen“ holt sie als neue Version zurück.",
      "now": "Jetzt",
      "preview": "Diese Version: {list}",
      "restoredVersion": "Eine frühere Version zurückgeholt"
    },
    "alert": {
      "title": "Benachrichtige mich",
      "onOverview": "{figure} · in der Übersicht",
      "onBoard": "{figure} · auf {board}",
      "when": "Sag mir Bescheid, wenn",
      "is": "ist",
      "direction": "Richtung",
      "above": "über",
      "below": "unter",
      "change": "sich ändert um %",
      "line": "Grenze",
      "checked": "Geprüft alle",
      "often": "Wie oft",
      "every15": "15 Minuten",
      "everyHour": "Stunde",
      "everyDay": "Tag",
      "by": "Benachrichtige mich per",
      "notice": "Mitteilung in Adminium",
      "email": "E-Mail an {email}",
      "ruleAbove": "Sie löst bei jedem Überschreiten einmal aus und wartet dann, bis die Zahl wieder unter {line} liegt. Höchstens 10 Benachrichtigungen am Tag.",
      "ruleBelow": "Sie löst bei jedem Überschreiten einmal aus und wartet dann, bis die Zahl wieder über {line} liegt. Höchstens 10 Benachrichtigungen am Tag.",
      "ruleChange": "Sie löst jedes Mal einmal aus, wenn sich die Zahl gegenüber dem Vorzeitraum um {line} % oder mehr ändert, und wartet dann, bis sie wieder darunter liegt. Höchstens 10 Benachrichtigungen am Tag.",
      "failed": "Die Benachrichtigung konnte nicht gespeichert werden. Versuchen Sie es erneut.",
      "savedIn": "In Ihrem Namen gespeichert: Analysen › Ihre Benachrichtigungen",
      "save": "Benachrichtigung speichern"
    },
    "email": {
      "title": "Wöchentlich per E-Mail senden",
      "from": "{board} · über Teilen",
      "every": "Jeden",
      "at": "Um",
      "period": "Zeitraum in der E-Mail",
      "sevenDays": "Die 7 Tage davor",
      "thirtyDays": "Die 30 Tage davor",
      "monthBefore": "Der Monat davor",
      "recipients": "Empfänger · nur Mitarbeitende mit Konto",
      "add": "Person hinzufügen",
      "addPlaceholder": "Person hinzufügen…",
      "matches": "Gefundene Personen",
      "remove": "{name} entfernen",
      "all": "Sieht alle {count} Zahlen",
      "some": "{name} sieht {shown} von {count} Zahlen — {left} brauchen Tabellen, die {name} nicht lesen darf",
      "none": "{name} darf keine der {count} Zahlen lesen: wird nicht gesendet",
      "noBoard": "{name} kann dieses Board nicht öffnen",
      "gone": "{name} hat kein aktives Konto: wird nicht gesendet",
      "shareWith": "Board mit {name} teilen",
      "preview": "Vorschau",
      "previewAs": "Vorschau als {name}",
      "mayNot": "Nur wer geplante Berichte verwaltet, kann eine Board-E-Mail starten.",
      "note": "Jede Person erhält die Zahlen, die ihr eigener Zugriff erlaubt, bei jedem Versand neu ermittelt. Wer den Zugriff verliert, wird übersprungen, und Sie erfahren es im Ausführungsprotokoll.",
      "theirFigures": "Ihre Zahlen werden beim Versand mit ihrem eigenen Zugriff gelesen.",
      "leftOut": "Für Sie ausgelassen: {list}. Sie brauchen Tabellen, die Sie nicht lesen dürfen.",
      "openBoard": "Board öffnen",
      "failed": "Die E-Mail konnte nicht gestartet werden. Versuchen Sie es erneut.",
      "listed": "Erscheint in geplanten Berichten als „Board · {board}“.",
      "reportName": "Board · {board}",
      "start": "Versand starten"
    },
    "addTo": {
      "title": "Zu einem Board hinzufügen",
      "which": "Welches Board",
      "new": "Ein neues Board",
      "none": "Es gibt kein Board, das Sie ändern dürfen, und Sie dürfen keines erstellen.",
      "add": "Zum Board hinzufügen",
      "done": "Unten auf dem Board hinzugefügt.",
      "open": "Board öffnen",
      "close": "Fertig",
      "failed": "Die Zahl konnte nicht hinzugefügt werden. Versuchen Sie es erneut."
    },
    "alerts": {
      "title": "Ihre Benachrichtigungen",
      "subtitle": "In Ihrem Namen gespeichert. Jede liest ihre Zahl mit Ihren Rechten.",
      "above": "Über {line}",
      "below": "Unter {line}",
      "change": "Ändert sich um {line} %",
      "every15": "alle 15 Minuten geprüft",
      "everyHour": "stündlich geprüft",
      "everyDay": "täglich um 09:00 geprüft",
      "byBoth": "Mitteilung in Adminium und E-Mail",
      "byEmail": "E-Mail",
      "byNotice": "Mitteilung in Adminium",
      "pausedLostRead": "Pausiert: Sie können diese Zahl nicht mehr lesen",
      "pausedFailures": "Pausiert: Sie konnte dreimal hintereinander nicht gelesen werden",
      "paused": "Pausiert",
      "loadFailed": "Ihre Benachrichtigungen konnten nicht geladen werden. Versuchen Sie es erneut.",
      "none": "Noch keine Benachrichtigungen. Wählen Sie im ⋯-Menü einer Zahl „Benachrichtige mich“, um eine einzurichten.",
      "never": "Hat Sie noch nicht benachrichtigt",
      "lastFired": "Zuletzt benachrichtigt: {when}",
      "deleteLabel": "Benachrichtigung „{figure}“ löschen",
      "delete": "Löschen",
      "deleteFailed": "Die Benachrichtigung konnte nicht gelöscht werden. Versuchen Sie es erneut."
    }
  },
  "statusLink": {
    "title": "Statusseite",
    "intro": "Wer den privaten Link hat, sieht ohne Konto, wie weit das hier ist.",
    "copy": "Link kopieren",
    "renew": "Neuer Link…",
    "end": "Link beenden…",
    "copied": "Kopiert. Der Link funktioniert längstens bis {date}.",
    "byHand": "Kopieren Sie diesen Link. Er funktioniert längstens bis {date}.",
    "link": "Privater Link",
    "ended": "Der Link ist beendet. Wird er noch einmal kopiert oder geht die nächste Nachricht hinaus, entsteht ein neuer.",
    "copiedBy": "Kopiert von {people}",
    "somebodyGone": "ein entferntes Konto",
    "failed": "Das hat nicht geklappt",
    "renewTitle": "Neuen Link erstellen?",
    "renewBody": "Der alte Link funktioniert ab sofort nicht mehr, auch nicht in schon gesendeten Nachrichten. Der neue wird für Sie kopiert.",
    "renewConfirm": "Neuen Link erstellen",
    "endTitle": "Diesen Link beenden?",
    "endBody": "Er funktioniert ab sofort nicht mehr, auch nicht in schon gesendeten Nachrichten.",
    "endConfirm": "Link beenden",
    "copiedOnly": "Kopiert.",
    "byHandOnly": "Kopieren Sie diesen Link.",
    "moved": "Der zuvor weitergegebene Link funktioniert nicht mehr, weil dieser Datensatz jetzt zu jemand anderem gehört. Beim Kopieren entsteht ein neuer Link."
  },
  "signOutKept": {
    "title": "Abmelden und nicht Gesendetes verlieren?",
    "body": "{count, plural, one {# Eintrag wurde} other {# Einträge wurden}} ohne Netz gespeichert und nie gesendet oder abgelehnt. Beim Abmelden werden sie mit ihren Fotos von diesem Gerät gelöscht. Um sie zu behalten, bleiben Sie angemeldet und öffnen Sie die Seite, auf der sie entstanden sind.",
    "stay": "Angemeldet bleiben",
    "confirm": "Abmelden und löschen"
  }
} as const;
