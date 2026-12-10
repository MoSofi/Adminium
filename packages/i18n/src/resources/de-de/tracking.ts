// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/de-DE/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "Regel hinzufügen",
    "addCountry": "Land hinzufügen",
    "addGroup": "Gruppe hinzufügen:",
    "asSet": "Fragen: wie unter „Was gezählt wird“ festgelegt.",
    "asSetOption": "Wie unter „Was gezählt wird“ festgelegt",
    "asSetShort": "Wie unter „Was gezählt wird“ festgelegt",
    "asSetSo": "Fragen: wie unter „Was gezählt wird“ festgelegt, also {list}.",
    "askingFor": "Fragen für {measure} in dieser Region",
    "countries": "{count, plural, one {# Land} other {# Länder}}",
    "countriesHelp": "Ein Land in zwei Regeln: Die erste Regel gilt. Länder werden in der Sprache benannt, in der Sie Adminium nutzen.",
    "countriesLabel": "Länder",
    "done": "Fertig",
    "down": "{name} nach unten verschieben",
    "edit": "Bearbeiten",
    "editRule": "{name} bearbeiten",
    "editing": "Wird bearbeitet",
    "else": "Alle anderen",
    "elseSub": "Jedes andere Land. Immer zuletzt; kann nicht entfernt werden.",
    "empty": "Noch keine Regionsregeln: Jeder Besucher wird gefragt wie unter „Was gezählt wird“ festgelegt, und in der EU, im EWR, im Vereinigten Königreich und in der Schweiz wird nie weniger gefragt, als eine Messung zu Beginn fragt.",
    "euName": "EU und EWR",
    "floorHelp": "In der EU, im EWR, im Vereinigten Königreich und in der Schweiz sowie bei einem unbekannten Land wird bei einer Messung nie weniger gefragt als zu Beginn.",
    "groupCh": "Schweiz",
    "groupEu": "EU/EWR",
    "groupUk": "Vereinigtes Königreich",
    "groupUs": "USA",
    "heading": "Regionsregeln",
    "inRegion": "Fragen in dieser Region",
    "less": "Fragt weniger als in der EU",
    "lessEu": "Fragt weniger als in der EU · Ihr Unternehmen ist in der EU",
    "more": "und {count} weitere",
    "name": "Name",
    "nameTaken": "Eine andere Regel hat diesen Namen.",
    "none": "Zählt einfach",
    "notice": "Sagt es ihnen und lässt sie Nein sagen",
    "ownList": "Fragen, eigene Werte: {list}.",
    "ownShort": "Eigene Werte, pro Messung",
    "remove": "{name} entfernen",
    "removeCountry": "{country} entfernen",
    "strictDefault": "die EU, der EWR, das Vereinigte Königreich und die Schweiz",
    "strictNote": "Das kleine Skript und das Merken fragen hier immer zuerst.",
    "sub": "In dieser Reihenfolge geprüft: Die erste Regel, die zum Land eines Besuchers passt, gilt. Die Region wird aus der Adresse geschätzt; ein VPN kann sie täuschen.",
    "tooMany": "Eine Regel umfasst höchstens {max} Länder.",
    "unknown": "{region}. Das betrifft private Adressen, Adressen, die nicht in der Ländertabelle stehen, und einen Proxy, dem dieser Server nicht vertraut.",
    "unknownLead": "Ein unbekanntes Land zählt als Ihre strengste Region:",
    "up": "{name} nach oben verschieben",
    "usual": "Die üblichen Regeln hinzufügen: EU und EWR, Vereinigtes Königreich, Schweiz",
    "yes": "Fragt zuerst"
  },
  "check": {
    "asked": "{who} würde gefragt: {groups}.",
    "askedFirst": "Zuerst gefragt",
    "askedNothing": "{who} würde nichts gefragt.",
    "at": "Bei {place}.",
    "counted": "Ohne Fragen gezählt",
    "else": "Alle anderen.",
    "failed": "Das ließ sich nicht ermitteln. Versuchen Sie es erneut.",
    "from": "Ein Besucher aus",
    "heading": "Einen Besucher prüfen",
    "leftOut": "Nichts: ausgelassen",
    "place": "Ort",
    "rule": "Regel {at}, {name}.",
    "sub": "Was ein Besucher aus einem Land an jedem Ort gefragt würde.",
    "told": "nachdem es ihnen gesagt wurde: {list}",
    "unknownOption": "Unbekanntes Land",
    "unknownRule": "Zählt als {region}.",
    "unknownWho": "Ein Besucher aus einem unbekannten Land",
    "who": "Ein Besucher aus {country}",
    "working": "Wird ermittelt …",
    "you": "Ihr eigener Besuch gerade: {country}.",
    "youUnknown": "Ihr eigener Besuch gerade: Land unbekannt, er zählt also als {region}."
  },
  "common": {
    "cancel": "Abbrechen",
    "save": "Speichern"
  },
  "group": {
    "customer": {
      "name": "Mit einem Kunden verknüpft",
      "what": "Was ein angemeldeter Kunde angesehen hat, in seinem Datensatz."
    },
    "devices": {
      "name": "Geräte und Sprachen",
      "what": "Gelesen aus dem, was jeder Browser ohnehin sendet."
    },
    "from": {
      "name": "Woher Besucher kommen",
      "what": "Die Website oder der Link, der sie geschickt hat."
    },
    "remember": {
      "name": "Merkt sich einen Besucher",
      "what": "Ein Cookie hält die Seiten eines Besuchers über Besuche hinweg fest."
    },
    "script": {
      "name": "Braucht ein kleines Skript",
      "what": "Ein kleines Skript liest Bildschirm und Scrollen im Browser des Besuchers."
    },
    "visits": {
      "name": "Besuche",
      "what": "Wie oft Seiten gesehen wurden, und von ungefähr wie vielen Menschen."
    }
  },
  "keeping": {
    "days": "{count, plural, one {# Tag} other {# Tage}}",
    "detail": "Aufschlüsselung im Detail",
    "detailNote": "Tag für Tag, pro Seite. Dann zu Monaten zusammengefasst, die der Aufbewahrung jeder Messung oben folgen.",
    "forever": "Für immer aufbewahrt",
    "keptFor": "Aufbewahrt für",
    "months": "{count, plural, one {# Monat} other {# Monate}}",
    "note": "Hinweis",
    "noteCustomer": "Im Datensatz des Kunden; wird mit ihm gelöscht.",
    "noteDetail": "90 Tage lang Tag für Tag, dann pro Monat.",
    "notePerson": "Wird auch mit der Person gelöscht, wenn sie gelöscht wird.",
    "offCount": "{count, plural, one {# Messung ist aus. Ihre Aufbewahrung gilt, wenn Sie sie einschalten.} other {# Messungen sind aus. Ihre Aufbewahrung gilt, wenn Sie sie einschalten.}}",
    "showOff": "Zeigen",
    "sub": "Der eine Ort, an dem Sie festlegen, wie lange Zähldaten bleiben. Danach werden sie gelöscht. „Wie lange wir etwas aufbewahren“ verweist hierher.",
    "totals": "Monatssummen",
    "totalsNote": "Aufrufe, Besuchertage, Herkunft und Kampagnen, pro Monat. Namen mit weniger als 5 Aufrufen im Monat werden unter „(andere)“ zusammengefasst, sodass keine Person darin steckt.",
    "what": "Was"
  },
  "leave": {
    "add": "Hinzufügen",
    "addMine": "Meine aktuelle Adresse hinzufügen",
    "addParam": "Abfrageparameter hinzufügen",
    "addRange": "Adressbereich hinzufügen",
    "already": "Steht schon in der Liste.",
    "count": "{n} von {max}",
    "gpc": "Global Privacy Control und Do Not Track beachten",
    "gpcHelp": "Ein Browser, der eines davon sendet, bekommt ein „Nein“ für alles über einfache Seitenaufrufe hinaus, es sei denn, der Besucher sagt in Ihrem Banner Ja. Wer das ausschaltet, fragt weniger, deshalb müssen Sie zuerst einen Satz eintippen.",
    "paramError": "Der Name eines Abfrageparameters: Buchstaben, Ziffern und _ . - [ ], bis zu 64.",
    "params": "Abfrageparameter",
    "paramsHelp": "Ein Aufruf, dessen Adresse einen davon trägt, wird nicht gezählt, etwa ?preview oder ?internal=1. Bis zu {max}.",
    "places": "Orte",
    "placesHelp": "Hier gar nichts zählen.",
    "rangeError": "Kein Adressbereich. Schreiben Sie ihn wie 198.51.100.0/24: Ein IPv4-Bereich endet auf /0 bis /32.",
    "ranges": "Adressbereiche",
    "rangesHelp": "Das WLAN Ihres Ladens oder Büros. Bis zu {max}.",
    "removeItem": "{item} entfernen",
    "staff": "Angemeldete Mitarbeitende",
    "staffHelp": "Lässt jeden aus, der in diesem Browser bei Adminium angemeldet ist. Das wirkt nur, wo die öffentlichen Seiten die Adresse dieses Servers teilen; eine Website mit eigener Adresse sieht die Anmeldung nicht, fügen Sie also oben auch Ihr WLAN hinzu.",
    "sub": "Besuche von hier werden nie gezählt, und nichts davon wird festgehalten, nicht einmal kurz."
  },
  "loadFailed": "Was gezählt wird, konnte nicht geladen werden. Versuchen Sie es erneut.",
  "measure": {
    "appScreens": {
      "name": "App-Ansichten",
      "what": "Ansichten der Kundenseiten Ihrer Apps, nach Namen."
    },
    "campaign": {
      "name": "Kampagnen-Tags",
      "what": "Die utm_-Tags an Links, die Sie geteilt haben."
    },
    "clicks": {
      "name": "Klicks und Links nach außen",
      "what": "Schaltflächen, die Sie mit „Klicks zählen“ markiert haben, und Links zu anderen Websites."
    },
    "country": {
      "name": "Land",
      "what": "Aus der Adresse des Besuchers, die danach verworfen wird. Ein unbekanntes Land zählt als Ihre strengste Region."
    },
    "customer": {
      "name": "Was ein angemeldeter Kunde angesehen hat",
      "what": "Im Datensatz des Kunden als „Zuletzt angesehen“ gezeigt."
    },
    "device": {
      "name": "Gerät, Browser und System",
      "what": "Telefon, Tablet oder Computer; die Namen von Browser und System."
    },
    "language": {
      "name": "Sprache",
      "what": "Die erste Sprache des Browsers."
    },
    "measure": {
      "name": "Bildschirm, Zeit und Scrollen",
      "what": "Bildschirmbreite, Zeit auf einer Seite und wie weit nach unten gelesen wurde, in Bereichen."
    },
    "perVisitor": {
      "name": "Pro Besucher, über Besuche hinweg",
      "what": "Die Seiten, die ein Besucher gesehen hat, mit ihm verknüpft, wenn er ein Formular sendet. Setzt ein Cookie nach einem Ja."
    },
    "referrer": {
      "name": "Vollständige verweisende Adresse",
      "what": "Die Adresse der verlinkenden Seite, ihre ersten zwei Teile. Webmail und Suche behalten nur den Namen der Website."
    },
    "source": {
      "name": "Herkunftsseiten",
      "what": "Die Seite, die hierher verlinkt hat, als Name: Google, Instagram, ein Newsletter."
    },
    "views": {
      "name": "Seitenaufrufe",
      "what": "Jede gesehene Seite, pro Tag. Bekannte Bots werden nicht gezählt."
    },
    "visitors": {
      "name": "Verschiedene Besucher (ungefähr)",
      "what": "Eine Schätzung pro Tag aus Adresse und Browser, um Mitternacht vergessen. Nie gespeichert."
    }
  },
  "needsNotice": "Richten Sie zuerst Ihre Datenschutzerklärung ein: Besucher müssen lesen können, was gezählt wird.",
  "notice": {
    "changed": "Der Absatz hat sich inzwischen geändert. Kopieren Sie ihn erneut.",
    "changedOn": "Was gezählt wird, hat sich am {date} geändert.",
    "copied": "Kopiert. Der Absatz gilt als aktuell.",
    "copy": "Absatz kopieren",
    "copyFailed": "Der Absatz wurde nicht kopiert. Versuchen Sie es erneut.",
    "copyInto": "Kopieren Sie den neuen Absatz in Ihre Datenschutzerklärung.",
    "copyIntoAt": "Kopieren Sie den neuen Absatz in Ihre Datenschutzerklärung unter",
    "copyNote": "Beim Kopieren gilt der Absatz als aktuell.",
    "copyShort": "Kopieren",
    "download": "Als Text herunterladen",
    "heading": "Vorgeschlagener Absatz für die Datenschutzerklärung",
    "held": "Die Worte des Absatzes werden noch geprüft. Er erscheint hier, sobald sie es sind.",
    "language": "Sprache",
    "lastCopied": "Zuletzt kopiert am {date}.",
    "lastCopiedBy": "Zuletzt kopiert am {date} von {name}.",
    "neverCopied": "Noch nicht kopiert.",
    "notAdvice": "Ein Ausgangspunkt, keine Rechtsberatung. Lesen Sie ihn, bevor Sie ihn veröffentlichen.",
    "notReady": "Nennen Sie zuerst Ihr Unternehmen und die Adresse Ihrer Datenschutzerklärung: Der Absatz sagt, wer zählt.",
    "stale": "Ihr Absatz für die Datenschutzerklärung ist veraltet.",
    "sub": "Aus Ihren Schaltern, Orten und Regionen geschrieben."
  },
  "openNotice": "Datenschutzerklärung öffnen",
  "part": {
    "asking": "Fragen und Regionen",
    "keeping": "Aufbewahrung",
    "leave": "Auslassen",
    "notice": "Absatz für die Datenschutzerklärung",
    "places": "Orte",
    "presets": "Voreinstellungen",
    "what": "Was gezählt wird"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}: Kundenseite",
    "forms": "Formulare",
    "pages": "Landingpages",
    "site": "Ihre Website {name}"
  },
  "places": {
    "allBack": "Alles zurück zum Server",
    "askingFor": "Fragen für {measure} bei {place}",
    "close": "Schließen",
    "fromServer": "vom Server",
    "give": "Eigene Werte geben",
    "giveOne": "Einer Messung einen eigenen Wert geben",
    "itsOwn": "Eigener Wert",
    "kindApp": "Die Kundenseite einer App",
    "kindForms": "Formulare und Umfragen",
    "kindPages": "In Adminium erstellte Seiten",
    "kindSite": "Eine in Adminium erstellte Website",
    "leftOut": "Unter „Auslassen“ ausgelassen: Hier wird nichts gezählt.",
    "onWith": "An · {asking}",
    "open": "Öffnen",
    "own": "{count, plural, one {Eigene Werte · # Unterschied} other {Eigene Werte · # Unterschiede}}",
    "pick": "Messung, die einen eigenen Wert bekommt",
    "pickOne": "Messung wählen …",
    "same": "Wie der Server",
    "sameAsServer": "Wie der Server",
    "sub": "Wo Besucher ankommen. Jeder Ort folgt dem Server, solange Sie ihm keine eigenen Werte geben. Eine später hinzugefügte Website oder App folgt dem Server.",
    "switchFor": "{measure} bei {place}"
  },
  "preset": {
    "counts": {
      "name": "Zählen",
      "on": "Seitenaufrufe, verschiedene Besucher (ungefähr), Herkunftsseiten, Kampagnen-Tags, Land, Gerät, Browser und System, Sprache.",
      "sees": "Kein Banner, kein Cookie. Ein Link in der Fußzeile, um Nein zu sagen."
    },
    "countsAsBefore": {
      "name": "Zählen (wie bisher)",
      "on": "Seitenaufrufe, pro Seite und Tag.",
      "sees": "Kein Banner, kein Cookie."
    },
    "custom": {
      "name": "Eigene",
      "on": "Was Sie unter „Was gezählt wird“ einstellen.",
      "sees": "Hängt davon ab, was Sie einstellen."
    },
    "everything": {
      "name": "Alles",
      "on": "Jede Messung: die Zahlen oben, die vollständige verweisende Adresse, das kleine Skript, Klicks, App-Ansichten, pro Besucher und was ein angemeldeter Kunde angesehen hat.",
      "sees": "Ein Banner mit drei Wahlmöglichkeiten. Ein Cookie erst nach einem Ja."
    },
    "off": {
      "name": "Aus",
      "on": "Nichts.",
      "sees": "Kein Banner, kein Cookie."
    },
    "perVisitor": {
      "name": "Pro Besucher",
      "on": "Seitenaufrufe und die Seiten, die ein Besucher über Besuche hinweg gesehen hat, sobald er Ja sagt.",
      "sees": "Ein Banner fragt zuerst. Ein Cookie erst nach einem Ja."
    }
  },
  "presets": {
    "asksLess": "{name} (fragt außerhalb der EU weniger)",
    "back": "Zurück zu {preset}",
    "customOn": "{preset}, plus {count, plural, one {# weitere Messung} other {# weitere Messungen}}.",
    "customUnused": "Nicht in Gebrauch. Ändern Sie einen Schalter, und diese Karte nennt, was abweicht.",
    "everythingCaution": "Braucht zuerst Ihre Datenschutzerklärung. Fragt zuerst für das Skript, das Merken und Kunden.",
    "freshStart": "Neue Server beginnen hier",
    "heading": "Voreinstellungen",
    "kept": "Von vor dem Update übernommen",
    "oldName": "Was 0.3.95 „Nur Zahlen“ nannte",
    "plusLead": "{preset}, plus:",
    "saveNote": "Nichts ändert sich, bevor Sie speichern.",
    "sees": "Besucher sehen",
    "sub": "Eine Voreinstellung setzt jeden Schalter unter „Was gezählt wird“. Ändern Sie einen Schalter, wird daraus „Eigene“, die nennt, was abweicht.",
    "turnsOn": "Schaltet ein"
  },
  "saveFailed": "Was gezählt wird, wurde nicht gespeichert. Versuchen Sie es erneut.",
  "saved": "Gespeichert",
  "sentence": {
    "after": "Danach",
    "audit": "Im Audit-Log gespeichert, mit Ihrem Namen, der Uhrzeit und dem Vorher und Nachher.",
    "confirm": "Bestätigen",
    "copy": "Satz kopieren",
    "everywhere": "überall außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz",
    "floor": "Besucher in der EU, im EWR, im Vereinigten Königreich und in der Schweiz werden weiterhin zuerst gefragt, ebenso jeder Besucher, dessen Land unbekannt ist.",
    "gpc": "Global Privacy Control und Do Not Track",
    "matches": "Stimmt überein. Bestätigen ist an.",
    "measure": "Messung",
    "next": "Weiter",
    "notYet": "Stimmt noch nicht überein. Bestätigen bleibt aus, bis es passt.",
    "now": "Jetzt",
    "placeLabel": "Ort",
    "region": "für die Region {name}",
    "regionLabel": "Region",
    "server": "Der ganze Server",
    "step": "{at} von {all}",
    "subGpc": "Ausschließen › Global Privacy Control und Do Not Track",
    "titleGpc": "Global Privacy Control und Do Not Track nicht mehr als Nein lesen?",
    "titleNone": "{measure} zählen, ohne zuerst zu fragen?",
    "titleNotice": "{measure} zählen, nachdem Besucher informiert wurden, die Nein sagen können?",
    "type": "Tippen Sie diesen Satz zur Bestätigung ein"
  },
  "strip": {
    "asksFirst": "fragt zuerst bei {count}",
    "counting": "Zählen: {preset}",
    "kept": "bis zu {count, plural, one {# Monat} other {# Monate}} aufbewahrt",
    "label": "Was gerade gezählt wird",
    "measures": "{count, plural, one {# Messung} other {# Messungen}}",
    "places": "Orte mit eigenen Werten: {count}",
    "placesNone": "Orte mit eigenen Werten: keine",
    "regions": "Regionsregeln: {count}",
    "regionsNone": "Regionsregeln: keine",
    "stale": "Absatz der Datenschutzerklärung veraltet"
  },
  "update": {
    "before": "Dieser Server zählt weiterhin genau das, was er vorher gezählt hat.",
    "choose": "Auswählen, was eingeschaltet wird",
    "dismiss": "Diese Karte schließen",
    "help": "Diese sechs zählen nur: kein Cookie und kein Banner. Ihre Datenschutzerklärung muss sie nennen; Tracking schreibt den Absatz für Sie. Ebenfalls neu, und aus: die vollständige verweisende Adresse, die Messungen des kleinen Skripts, Klicks, App-Ansichten und was ein angemeldeter Kunde angesehen hat.",
    "notNow": "Nicht jetzt",
    "title": "Neue Messungen sind verfügbar – sie bleiben aus, bis Sie sie einschalten"
  },
  "what": {
    "alwaysAsks": "Fragt immer zuerst",
    "askingFor": "Fragen für {measure}",
    "colAsking": "Fragen",
    "colKeeping": "Aufbewahrung",
    "colMeasure": "Messung",
    "colSince": "Seit",
    "credit": "Ländertabelle: DB-IP Lite, CC BY 4.0,",
    "detail90": "Details 90 Tage",
    "floorCustomer": "Ein bekannter Kunde wird immer zuerst gefragt, überall",
    "floorStrict": "Besucher in der EU, im EWR, im Vereinigten Königreich und in der Schweiz werden weiterhin zuerst gefragt",
    "groupCount": "{on} von {all} an",
    "heading": "Was gezählt wird",
    "keepingFor": "Aufbewahrung für {measure}",
    "lowered": "Fragt weniger, als es anfangs tut",
    "loweredBy": "Gesenkt von {name} am {date}",
    "noTable": "Es wird keine Ländertabelle gelesen: Jedes Land ist unbekannt, also zählt jeder Besucher als Ihre strengste Region.",
    "off": "Aus",
    "on": "An",
    "onAtPlaces": "{count, plural, one {An an # Ort} other {An an # Orten}}",
    "readOnlyAsk": "Bitten Sie die Personen, die sich um den Datenschutz kümmern, das zu ändern.",
    "readOnlyLead": "Sie können sehen, was gezählt wird.",
    "saveNote": "Wer weniger fragt, muss zuerst einen Satz eintippen.",
    "scriptHint": "Lädt dafür ein kleines Skript (etwa 3 KB)",
    "since": "seit {date}",
    "sinceNow": "jetzt",
    "sub": "Gruppiert nach dem, was es für einen Besucher bedeutet. Jede Messung hat ihren eigenen Schalter, ihr Fragen und ihre Aufbewahrung.",
    "tableMonth": "Ländertabelle von {month}",
    "tableOld": "Die Ländertabelle ist älter als ein Jahr. Aktualisieren Sie Adminium für eine neuere."
  }
} as const;
