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
      "namesLeftBody": "Einige Termine im Kalender {calendar} konnten nicht entfernt werden, bevor diese Verbindung endete. Bitte {person}, sie dort zu löschen.",
      "accessTitle": "Beenden Sie den Zugriff bei {provider} selbst",
      "accessBody": "Die Verbindung von {account} ist hier gelöscht, aber {provider} hat nicht bestätigt, dass der Zugriff beendet ist. Melden Sie sich dort an, öffnen Sie die Liste der verbundenen Apps und entfernen Sie diese App.",
      "accessBodyAt": "Die Verbindung von {account} ist hier gelöscht, aber {provider} hat nicht bestätigt, dass der Zugriff beendet ist. Melden Sie sich unter {url} an und entfernen Sie diese App dort."
    }
  },
  "answers": {
    "refused": {
      "title": "Ein Datensatz konnte nicht aus {addOn} aktualisiert werden",
      "body": "{table}, Datensatz {row}: Die Datenbank hat abgelehnt, was {addOn} gemeldet hat. {addOn} selbst ist auf dem neuesten Stand. Im Audit-Log steht jeder betroffene Datensatz.",
      "bodyReason": "{table}, Datensatz {row}: {reason} {addOn} selbst ist auf dem neuesten Stand. Im Audit-Log steht jeder betroffene Datensatz."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Im Moment geht nichts an {company}",
      "holdSignIn": "Jemand muss sich beim Buchhaltungsdienst neu anmelden. Was wartet, bleibt erhalten und geht danach von selbst.",
      "holdSetup": "Der Buchhaltungsdienst hat die App dieses Servers abgelehnt. Prüfen Sie Client-ID und Geheimnis in der Anleitung.",
      "holdPermission": "Die Anmeldung hat in Ihrer Buchhaltung nicht mehr die nötigen Rechte. Geben Sie sie dort zurück, oder melden Sie sich mit einem anderen Konto an.",
      "holdCompany": "Das angemeldete Konto erreicht diese Firma nicht. Melden Sie sich mit einem an, das sie erreicht. An eine andere Firma wird nichts gesendet.",
      "holdSetting": "Zuerst muss in Ihrem Buchhaltungsdienst eine Einstellung geändert werden. Welche, steht auf den Buchhaltungsseiten. Was wartet, geht danach von selbst.",
      "holdSwitchedOff": "Das Buchhaltungs-Add-on ist ausgeschaltet. Was wartet, bleibt erhalten, bis es wieder an ist.",
      "holdCopied": "Das sieht nach einer Kopie des verbundenen Servers aus. Nur einer von beiden darf senden. Öffnen Sie die Buchhaltung und sagen Sie, welcher.",
      "holdRestored": "Eine Sicherung wurde zurückgespielt. Sehen Sie durch, was wartet, bevor wieder etwas gesendet wird.",
      "holdAway": "Dieser Server stand mehr als einen Tag still, und es ließ sich nicht herausfinden, was inzwischen an Ihre Buchhaltung gesendet wurde. Sehen Sie dort nach und sagen Sie dann, ob dieser Server weitermachen darf.",
      "holdOther": "Dieser Server stand still, und inzwischen wurde in seinem Namen etwas gesendet: {number} steht in Ihrer Buchhaltung, und dieser Server weiß nichts davon. Vielleicht ist er eine alte Kopie. Nur einer von beiden darf senden. Öffnen Sie die Buchhaltung und sagen Sie, welcher.",
      "holdStopped": "In der Buchhaltung stehen andere Beträge als die gesendeten. Alles wartet, bis Sie es angesehen haben.",
      "holdPaused": "Das Senden wurde von Hand angehalten. Es geht weiter, wenn es jemand wieder einschaltet.",
      "slowTitle": "{company} hat seit sechs Stunden nichts angenommen",
      "slowBody": "Der Buchhaltungsdienst ist überlastet oder nicht erreichbar. Was wartet, bleibt erhalten und geht von selbst. Nichts wird doppelt gesendet.",
      "slowGapBody": "Dieser Server stand mehr als einen Tag still und kann nicht herausfinden, was inzwischen an Ihre Buchhaltung gesendet wurde. Bis dahin wird nichts gesendet. Gelingt es einen Tag lang nicht, werden Sie gefragt.",
      "slowAppTitle": "Einige Datensätze konnten für die Buchhaltung nicht gelesen werden",
      "slowAppBody": "Seit sechs Stunden konnte nicht alles gesammelt werden, was zu {company} gehört. Es wird alle zehn Minuten neu versucht. Prüfen Sie die Verbindung zu Ihrer Datenbank.",
      "needsTitle": "{count, plural, one {Ein Eintrag für die Buchhaltung braucht Sie} other {# Einträge für die Buchhaltung brauchen Sie}}",
      "needsBody": "Sie sind nicht an {company} gegangen. Öffnen Sie die Buchhaltung: Dort steht, warum, und was zu tun ist.",
      "unsureTitle": "{count, plural, one {Ein Eintrag für die Buchhaltung hat noch keine Antwort} other {# Einträge für die Buchhaltung haben noch keine Antwort}}",
      "unsureBody": "Sie warten seit Stunden. Wir sehen weiter in {company} nach und senden nichts doppelt. Sie müssen noch nichts tun.",
      "changedTitle": "{count, plural, one {Ein Eintrag steht in der Buchhaltung nicht mehr so da} other {# Einträge stehen in der Buchhaltung nicht mehr so da}}",
      "changedBody": "Sie wurden in {company} geändert, storniert, gelöscht oder doppelt angelegt, oder hier nach dem Senden geändert. Wir ändern dort nichts.",
      "asksTitle": "Die Buchhaltung wartet auf eine Antwort von Ihnen",
      "asksBody": "Ein Schalter für {company} ist an, aber eine Frage dazu ist offen. Davon wird nichts gesendet, bis sie beantwortet ist.",
      "personTitle": "Für {company} meldet sich jetzt ein anderes Konto an",
      "personBody": "{account} wurde anstelle des bisherigen verbunden. Wenn Sie es nicht kennen, trennen Sie es unter Add-ons.",
      "lookTitle": "Was an {company} ging, wurde seit Tagen nicht geprüft",
      "lookBody": "Jede Nacht sehen wir nach, ob das Gesendete dort noch gleich ist. Das gelingt seit drei Tagen nicht. Eine Änderung, eine Löschung oder ein doppelter Eintrag fiele also nicht auf.",
      "clockTitle": "Nichts geht an {company}: Die Uhr dieses Servers geht falsch",
      "clockBody": "Die Uhren dieses Servers und seiner Datenbank gehen um mehr als zwei Minuten auseinander. Das Senden wartet, bis sie übereinstimmen, damit nichts doppelt gesendet wird."
    },
    "refused": {
      "gone": "Das gibt es hier nicht mehr. Laden Sie die Seite neu.",
      "closed": "Diese Buchhaltung ist hier geschlossen. Öffnen Sie sie zuerst wieder.",
      "down": "Der Buchhaltungsdienst ist gerade nicht erreichbar. Versuchen Sie es in ein paar Minuten noch einmal.",
      "busy": "Gerade wird etwas gesendet oder erstellt. Versuchen Sie es in einer Minute noch einmal.",
      "settings": "In den Einstellungen des Add-ons fehlt noch etwas: {settings}. Tragen Sie es ein, und versuchen Sie es dann noch einmal.",
      "otherCompanyOpen": "Hier ist noch eine andere Buchhaltung offen. Schließen Sie diese zuerst.",
      "noAccount": "Das Konto für die Buchhaltung ist nicht mehr verbunden. Verbinden Sie es unter Add-ons neu.",
      "badDay": "Dieses Datum geht hier nicht. Wählen Sie ein anderes.",
      "beforeStart": "Die Buchhaltung beginnt hier am {day}. Wählen Sie diesen Tag oder einen späteren.",
      "nameDiffers": "Die Firma heißt inzwischen anders, als Sie es gesehen haben. Laden Sie die Seite neu, und sehen Sie noch einmal nach.",
      "customerFields": "Diese Datei braucht etwas von Ihren Kunden: {fields}. Sehen Sie sich diese Liste an, stimmen Sie ihr zu, und öffnen Sie die Buchhaltung dann noch einmal.",
      "customerFieldsNone": "Diese Datei braucht nichts mehr von Ihren Kunden. Laden Sie die Seite neu, und öffnen Sie die Buchhaltung dann noch einmal.",
      "notByFile": "Diese Buchhaltung geht an einen Dienst. Eine Datei gibt es hier nicht.",
      "monthNotOver": "{month} ist noch nicht vorbei. Die Datei lässt sich erstellen, wenn der Monat zu Ende ist.",
      "monthNotIn": "Das Ende von {month} ist noch nicht eingesammelt, und zwar aus: {apps}. Das geschieht von selbst, wenn der letzte Tag dort vorbei ist. Versuchen Sie es in einer Stunde noch einmal.",
      "openProblems": "{count, plural, one {Ein Eintrag von {month} wartet noch auf Sie: {numbers}. Kümmern Sie sich zuerst darum, oder erstellen Sie die Datei ohne ihn.} other {# Einträge von {month} warten noch auf Sie: {numbers}. Kümmern Sie sich zuerst darum, oder erstellen Sie die Datei ohne sie.}}",
      "nothingToWrite": "Für {month} gibt es nichts Neues zu schreiben. Was gehen konnte, steht schon in einer Datei.",
      "noFileMade": "Die Datei für {month} ließ sich nicht schreiben. Es ist nichts verloren: Alle Einträge warten, und eine Datei von vorher bleibt erhalten. Prüfen Sie die Einstellungen des Add-ons, und versuchen Sie es dann noch einmal.",
      "held": "Das Senden ist gerade angehalten. Öffnen Sie die Buchhaltung, um den Grund zu sehen, und lassen Sie es zuerst weitergehen.",
      "handedAlready": "Diese Datei ist schon als übergeben markiert. Was neu ist, kommt in die nächste.",
      "noAnswerYet": "{count, plural, one {Zu einem Eintrag fehlt noch die Antwort des Buchhaltungsdienstes. Warten Sie darauf, oder schließen Sie trotzdem und sehen dort selbst nach.} other {Zu # Einträgen fehlt noch die Antwort des Buchhaltungsdienstes. Warten Sie darauf, oder schließen Sie trotzdem und sehen dort selbst nach.}}",
      "noSuchAccount": "Das für „{line}“ gewählte Konto gibt es in Ihrer Buchhaltung nicht. Wählen Sie ein anderes.",
      "noTaxHere": "„{line}“ bekommt keinen Steuerschlüssel. Lassen Sie ihn leer.",
      "noSuchTaxCode": "Den für „{line}“ gewählten Steuerschlüssel gibt es in Ihrer Buchhaltung nicht. Wählen Sie einen anderen.",
      "otherRate": "Der für „{line}“ gewählte Steuerschlüssel hat einen anderen Satz. Wählen Sie einen mit demselben Satz.",
      "noRate": "Der Steuersatz von „{line}“ ist nicht bekannt. Wählen Sie einen Steuerschlüssel, der seinen Satz nennt.",
      "needsAnswer": "Zu diesem Schalter ist noch eine Frage offen. Beantworten Sie sie zuerst, und schalten Sie ihn dann ein.",
      "wentAlready": "Ab dem {day} steht schon etwas in der Buchhaltung, oder jemand hat darüber entschieden. Deshalb bleibt dieser erste Tag. Es wurde nichts geändert.",
      "changed": "Das hat sich inzwischen geändert. Laden Sie die Seite neu, sehen Sie es sich noch einmal an, und entscheiden Sie dann.",
      "cardsWent": "Gutscheine stehen schon so in der Buchhaltung, wie Sie es vorher gewählt haben. Deshalb bleibt diese Antwort. Mit einer anderen würde ihre Steuer fehlen oder doppelt zählen. Fragen Sie Ihre Steuerberatung, wenn es sich ändern muss.",
      "notClosed": "Nur ein Eintrag, dessen Monat in der Buchhaltung abgeschlossen ist, kann an einem anderen Tag gehen.",
      "noReason": "Schreiben Sie dazu, warum.",
      "noTestPayment": "Dieser Eintrag wurde nicht wegen einer Testzahlung ausgelassen. Es gibt nichts aufzunehmen.",
      "endsByItself": "Diese Pause endet von selbst, sobald ihr Grund weg ist. Sie müssen nichts tun.",
      "stuck": "So kann dieser Eintrag nicht gehen. Öffnen Sie ihn, um zu sehen, was nicht stimmt und was zu tun ist.",
      "cannot": "Das geht mit diesem Eintrag nicht. Laden Sie ihn neu, und sehen Sie ihn sich noch einmal an.",
      "goesByItself": "Hier ist nichts von Hand zu erledigen. Es geht von selbst in die Buchhaltung, oder es wartet auf Ihr Ja.",
      "seenInComparison": "Das wurde in der App geändert, nicht im Buchhaltungsdienst. Öffnen Sie den Vergleich des Monats und haken Sie es dort ab."
    },
    "stuck": {
      "noMatch": "Für „{line}“ ist kein Konto gewählt. Wählen Sie eines unter Zuordnung, dann geht {number} weiter.",
      "notMatched": "Die Buchhaltung kennt ein Konto oder einen Steuerschlüssel nicht mehr, den {number} verwendet. Wählen Sie unter Zuordnung neu, dann geht {number} weiter.",
      "targetMissing": "Die Rechnung, zu der {number} gehört, ist nicht mehr in der Buchhaltung. Holen Sie sie dort zurück und senden Sie {number} noch einmal, oder lassen Sie es aus.",
      "refused": "Der Buchhaltungsdienst hat {number} nicht angenommen. Suchen Sie dort nach dem Grund, und senden Sie dann noch einmal. Oder tragen Sie es dort von Hand ein und lassen es hier aus.",
      "noNumber": "Hier fehlt eine Nummer, und die Buchhaltung braucht eine. Vergeben Sie sie in der App, und senden Sie dann.",
      "tooLong": "Die Nummer {number} ist zu lang für die Buchhaltung. Kürzen Sie sie in der App, oder tragen Sie es dort von Hand ein und lassen es hier aus.",
      "zeroDay": "Die Buchhaltung nimmt keinen Tag an, der null ergibt. Tragen Sie {number} dort von Hand ein, wenn Sie es brauchen, und lassen Sie es hier aus.",
      "baseMissing": "{number} gehört zu einem Eintrag, der nicht in der Buchhaltung steht. Senden Sie zuerst diesen, oder lassen Sie auch {number} aus.",
      "rowTaken": "Ein Teil davon steht schon in einem anderen Eintrag. Lassen Sie einen der beiden aus.",
      "changedSince": "{number} wurde geändert, nachdem jemand Ja gesagt hatte. Sehen Sie es sich noch einmal an, und senden Sie es dann.",
      "noAnswer": "Der Buchhaltungsdienst hat nie geantwortet, ob er {number} angenommen hat. Suchen Sie dort danach. Sagen Sie dann hier, dass es da ist, oder lassen Sie noch einmal danach suchen.",
      "notThere": "{number} ist von vor Ihrem ersten Tag hier und wurde in der Buchhaltung nicht gefunden. Es wird nicht angelegt. Tragen Sie es dort von Hand ein, oder lassen Sie es aus.",
      "differs": "{number} steht mit anderen Beträgen in der Buchhaltung. Berichtigen Sie sie dort, oder sagen Sie hier, dass es dasselbe ist.",
      "twice": "{number} steht zweimal in der Buchhaltung. Löschen Sie dort eines davon, und lassen Sie dann noch einmal danach suchen.",
      "void": "{number} wurde in der Buchhaltung storniert. Holen Sie es dort zurück, oder lassen Sie es hier aus.",
      "numberUsed": "Die Nummer {number} gehört in der Buchhaltung zu etwas anderem. Ändern Sie eine der beiden, oder sagen Sie hier, dass es dasselbe ist.",
      "notInFile": "Die Datei kann {number} nicht aufnehmen. Ändern Sie es in der App, oder tragen Sie es von Hand ein und lassen es hier aus.",
      "sums": "Die Beträge von {number} gehen nicht auf, deshalb wurde es nicht gesendet. Prüfen Sie Positionen und Zahlungen in der App.",
      "planLimit": "Ihr Tarif beim Buchhaltungsdienst lässt im Moment nicht mehr davon zu, darum wurde {number} nicht angenommen. Nehmen Sie dort einen größeren oder warten Sie auf den nächsten Monat, und senden Sie dann noch einmal. Oder tragen Sie es dort von Hand ein und lassen es hier aus."
    },
    "check": {
      "someOrders": "Eine oder mehrere Bestellungen",
      "orderTotal": "{orders}: Die Teile der Bestellung ergeben nicht ihre Summe. Berichtigen Sie sie in der App, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "orderPaid": "{orders}: Die App zählt einen anderen Betrag als bezahlt, als die Zahlungen ergeben. Prüfen Sie die Zahlungen, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "refundTotal": "{orders}: Was laut einer Erstattung von jedem Teil zurückkam, ergibt nicht den ausgezahlten Betrag. Berichtigen Sie sie in der App, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "orderState": "{orders}: Die Bestellung hat einen Status, den die App der Buchhaltung nicht erklärt. Ändern Sie den Status, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "orderRate": "{orders}: Auf der Bestellung steht Steuer, aber ihr Steuersatz fehlt. Tragen Sie den Satz in der App ein, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "currency": "{orders}: In einer Bestellung stehen zwei Währungen. Berichtigen Sie sie in der App, oder nehmen Sie die Bestellung aus dem Tag heraus.",
      "dayPayments": "{orders}: Eine Zahlung wurde an diesem Tag gezählt, aber nicht bei ihrer Bestellung gefunden, oder umgekehrt. Prüfen Sie die Zahlungen der Bestellung, oder nehmen Sie sie aus dem Tag heraus.",
      "daySales": "{orders}: Ein Verkauf wurde an diesem Tag gezählt, aber nicht gefunden, oder umgekehrt. Prüfen Sie die Bestellung, oder nehmen Sie sie aus dem Tag heraus.",
      "daySides": "{orders}: Verkauftes und Bezahltes ergeben nicht dieselbe Summe. Prüfen Sie die Bestellung, oder nehmen Sie sie aus dem Tag heraus.",
      "sample": "{orders}: Das sind Beispieldaten oder ein Test. So etwas geht nie in die Buchhaltung. Nehmen Sie es aus dem Tag heraus.",
      "invoiceLines": "{orders}: Die Positionen der Rechnung ergeben nicht ihre Summen. Berichtigen Sie sie in der App, oder lassen Sie sie aus.",
      "invoiceTotal": "{orders}: Netto und Steuer der Rechnung ergeben nicht ihre Summe. Berichtigen Sie sie in der App, oder lassen Sie sie aus.",
      "party": "{orders}: Die Rechnung nennt keinen Kunden. Tragen Sie einen in der App ein, dann geht sie weiter. Wurde der Kunde entfernt, senden Sie sie an den Sammelkontakt, oder tragen Sie sie von Hand in die Buchhaltung ein und lassen Sie sie hier aus.",
      "customerRemoved": "{orders}: Der Kunde wurde in der App entfernt, bevor dies in die Buchhaltung ging. Von selbst geht es nicht mehr. Senden Sie es an den Sammelkontakt, oder tragen Sie es von Hand in die Buchhaltung ein und lassen Sie es hier aus.",
      "creditCustomerRemoved": "{orders}: Der Kunde wurde in der App entfernt, bevor diese Gutschrift in die Buchhaltung ging. Von selbst geht sie nicht mehr. Senden Sie sie ohne den Namen, zu der Rechnung, die schon in der Buchhaltung steht. Oder tragen Sie sie von Hand ein und lassen Sie sie hier aus."
    },
    "refund": {
      "unnamed": "{order}: {sum} der Erstattung gehören zu Teilen, für die sie keinen Betrag nennt, etwa eine Lieferung oder ein Gutschein. Sie wurden dort gebucht.",
      "more": "{order}: Die Erstattung hat {sum} mehr ausgezahlt, als laut ihr zurückkam. Das wurde auf die übrigen Teile der Bestellung gebucht.",
      "less": "{order}: Die Erstattung hat {sum} weniger ausgezahlt, als laut ihr zurückkam. Der Betrag je Steuersatz wurde entsprechend gesenkt."
    },
    "why": {
      "dayNotOver": "Der Tag ist noch nicht vorbei. Danach geht es von selbst in die Buchhaltung.",
      "nextDay": "Es geht von selbst mit dem nächsten Tag in die Buchhaltung.",
      "nextLook": "Dieser Tag wird noch eingesammelt. Es geht von selbst.",
      "onItsWay": "Es ist auf dem Weg in die Buchhaltung. Sie müssen nichts tun.",
      "needsYes": "Es wartet auf Ihr Ja. Sehen Sie es sich an, und senden Sie es dann oder lassen Sie es aus.",
      "needsYou": "Es hängt fest und braucht Sie. Öffnen Sie den Eintrag, um den Grund zu sehen.",
      "closedMonth": "Sein Monat ist in der Buchhaltung abgeschlossen. Senden Sie es an einem Tag eines offenen Monats, oder lassen Sie es aus.",
      "correctionsOff": "Es wurde geändert, nachdem es übertragen war, und Korrekturen sind ausgeschaltet. Schalten Sie sie ein. Oder berichtigen Sie es von Hand in der Buchhaltung und sagen Sie dann hier, dass es erledigt ist.",
      "rowGone": "Es steht in der Buchhaltung, wurde hier aber gelöscht. Berichtigen Sie es dort von Hand, wenn es falsch war, und sagen Sie dann hier, dass es erledigt ist.",
      "sample": "Es steht in der Buchhaltung, gilt hier aber als Beispieldaten. Nehmen Sie es dort von Hand zurück und sagen Sie dann hier, dass es erledigt ist.",
      "tooOld": "Es liegt zu weit zurück, um noch abgeholt zu werden. Tragen Sie es von Hand in die Buchhaltung ein und sagen Sie dann hier, dass es erledigt ist.",
      "changed": "Es wurde hier geändert, nachdem es übertragen war. Berichtigen Sie es von Hand in der Buchhaltung und sagen Sie dann hier, dass es erledigt ist.",
      "changedSums": "Es wurde hier geändert, nachdem es übertragen war. Übertragen wurden {before}, jetzt sind es {after}. Sorgen Sie dafür, dass in der Buchhaltung {after} stehen, und sagen Sie dann hier, dass es erledigt ist.",
      "leftOut": "Jemand hat es weggelassen. Nehmen Sie es wieder auf, wenn es in die Buchhaltung soll. Wenn nicht, sagen Sie hier, dass es erledigt ist.",
      "testPayment": "Dafür gab es nur eine Testzahlung, deshalb steht es nicht in der Buchhaltung. War es ein echter Verkauf, dann sagen Sie das, und es geht mit dem nächsten Tag mit. Sie können das zurücknehmen. War es nur ein Versuch, sagen Sie hier, dass es erledigt ist.",
      "open": "Es steht in der Buchhaltung, aber Verkauftes und Bezahltes sind noch nicht gleich.",
      "incomplete": "Hier fehlt das Datum oder die Währung. Tragen Sie es nach, dann geht es von selbst in die Buchhaltung.",
      "noOrder": "Diese Zahlung nennt keine Bestellung, deshalb weiß niemand, wofür sie ist. Verknüpfen Sie sie mit ihrer Bestellung. Oder tragen Sie sie von Hand in die Buchhaltung ein und sagen Sie dann hier, dass es erledigt ist.",
      "notSent": "Die Rechnung wurde nie verschickt. Verschicken Sie sie, oder nehmen Sie die Zahlung davon weg.",
      "otherCurrency": "Es steht in der Buchhaltung in einer anderen Währung als hier. Berichtigen Sie es dort von Hand und sagen Sie dann hier, dass es erledigt ist.",
      "byHand": "Sie haben die Buchhaltung von Hand berichtigt, und seitdem wurde es hier geändert. Vergleichen Sie beides und sagen Sie dann hier noch einmal, dass es erledigt ist.",
      "byHandSums": "Sie haben die Buchhaltung von Hand berichtigt, und seitdem wurde es hier geändert. Übertragen wurden {before}, jetzt sind es {after}. Sorgen Sie dafür, dass in der Buchhaltung {after} stehen, und sagen Sie dann hier noch einmal, dass es erledigt ist.",
      "realSale": "Dafür gab es nur eine Testzahlung. Es steht in der Buchhaltung, weil jemand gesagt hat, dass es ein echter Verkauf war.",
      "noWay": "Bei dieser Gutscheinbuchung steht nicht, wie bezahlt wurde. Deshalb wurde sie nicht gesendet. Tragen Sie sie von Hand in die Bücher ein und bestätigen Sie hier, dass Sie sich darum gekümmert haben.",
      "beforeStart": "Es trägt ein Datum aus der Zeit vor dem Beginn der Buchhaltung und wird deshalb nie von selbst gebucht. Kam das Geld erst später, tragen Sie den Tag ein, an dem es kam. Dann geht es von selbst in die Buchhaltung. Stimmt das Datum, sorgen Sie dafür, dass es in der Buchhaltung steht, und sagen Sie dann hier, dass es erledigt ist.",
      "notAsThen": "Es war beim Beginn der Buchhaltung schon da und wurde seitdem hier gelöscht oder geändert. Wurde es mit einem späteren Datum neu eingegeben, steht das Geld vielleicht doppelt in der Buchhaltung. Berichtigen Sie es dort von Hand, wenn es falsch ist, und sagen Sie dann hier, dass es erledigt ist.",
      "notEntered": "In der App wurde nicht das ganze Geld dafür eingetragen. Dieser Teil des Verkaufs steht nicht in den Büchern, so wie Sie es gewählt haben.",
      "cardsDiffer": "Auf den Gutscheinen ist nicht so viel übrig, wie die Bücher darauf schulden, und keine andere Zeile hier sagt, warum. Vergleichen Sie den Verlauf der Gutscheine mit den Einträgen dieser Tage, tragen Sie den Unterschied von Hand ein und bestätigen Sie hier, dass Sie sich darum gekümmert haben."
    },
    "leftOut": {
      "gone": "Es wurde in der App zurückgenommen, bevor es ging. Es ist nichts zu tun.",
      "beforeStart": "Es ist von vor Ihrem ersten Tag hier. Es wird nicht gesendet, denn das tragen Sie selbst ein.",
      "opening": "Das war am Abend vor Ihrem ersten Tag noch offen. Es ist nur zum Vergleichen da und wird nie gesendet.",
      "nothing": "Alles darin ergibt null. Es gibt nichts zu senden.",
      "less": "Das wurde vor Ihrem ersten Tag zurückgegeben. Es wird hier nur festgehalten und nie gesendet.",
      "nothingOpen": "Am Abend vor Ihrem ersten Tag war nichts offen. Es ist nichts zu tun.",
      "changed": "Sie haben diesen Tag ausgelassen, und seine Zahlen wurden hier seitdem geändert. Senden Sie den Unterschied, oder lassen Sie ihn aus, wenn die Buchhaltung schon stimmt.",
      "changedSums": "Sie haben diesen Tag ausgelassen, und seine Zahlen wurden hier seitdem geändert. Er ergab {before}, davon {taxBefore} Steuer, und ergibt jetzt {after}, davon {taxAfter} Steuer. Senden Sie den Unterschied, oder lassen Sie ihn aus, wenn die Buchhaltung schon stimmt.",
      "changedSplit": "Sie haben diesen Tag ausgelassen, und seine Zahlen wurden hier seitdem geändert. Er ergibt weiterhin {after}, davon {taxAfter} Steuer, aber Verkäufe oder Zahlungsarten sind anders aufgeteilt. Senden Sie den Unterschied, oder lassen Sie ihn aus, wenn die Buchhaltung schon stimmt."
    },
    "line": {
      "atRate": "{line} zu {rate}",
      "sales": "Verkäufe",
      "delivery": "Lieferung",
      "packs": "Pakete",
      "memberships": "Mitgliedschaften",
      "cards": "Gutscheine",
      "open": "Vorausbezahlt oder noch offen",
      "tips": "Trinkgeld",
      "rounding": "Rundung",
      "over": "Kassendifferenz",
      "cash": "Bar",
      "card": "Karte",
      "transfer": "Überweisung",
      "online": "Online-Zahlungen",
      "exempt": "Steuerfreie Verkäufe",
      "reverseCharge": "Umkehr der Steuerschuld",
      "cardsOther": "Gutscheine berichtigt oder beendet"
    },
    "collectiveContact": "Diverse Kunden",
    "customer": {
      "name": "Name",
      "email": "E-Mail-Adresse",
      "address": "Anschrift",
      "taxNumber": "Steuernummer",
      "country": "Land"
    },
    "proof": {
      "equal": "Gleich: In der Buchhaltung steht alles, was die App sagt.",
      "equalSeen": "{count, plural, one {Gleich. Eine Zeile davon wurde von Hand erledigt.} other {Gleich. # Zeilen davon wurden von Hand erledigt.}}",
      "differs": "Noch nicht gleich. Die Listen sagen, was fehlt und was als Nächstes kommt.",
      "undated": "{count, plural, one {Eine Zeile hat kein Datum. Sie steht neben den Monaten.} other {# Zeilen haben kein Datum. Sie stehen neben den Monaten.}}",
      "undatedMore": "Mehr als {count} Zeilen haben kein Datum. Die neuesten davon stehen neben den Monaten.",
      "cardsNotSent": "In {app} verkaufte Gutscheine werden nicht gesendet: {count} im {month}, {sum}. Tragen Sie sie von Hand in die Bücher ein.",
      "cardsEqual": "Die Gutscheine stimmen: Die Bücher schulden darauf so viel, wie noch übrig ist.",
      "cardsDiffer": "Die Gutscheine und die Bücher stimmen noch nicht überein: {sum} Unterschied, bei {apps}. Vergleichen Sie den Verlauf der Gutscheine mit den Einträgen dieser Tage.",
      "cardsNotAll": "Die Gutscheine stimmen mit dem überein, was gesendet wurde. In {apps} wurden aber Gutscheine verkauft oder eingelöst, während die Tage nicht gesendet wurden: {sum}. Tragen Sie das von Hand in die Bücher ein.",
      "cardsWait": "Die Gutscheine sind noch nicht verglichen: Die Tage von {apps} wurden noch nicht durchgesehen."
    }
  },
  "dataKit": {
    "partFailed": "Dieser Teil der Seite konnte nicht geladen werden. Laden Sie die Seite neu, um es erneut zu versuchen."
  },
  "offline": {
    "name": "Ohne Empfang",
    "made": "Gemacht {time}",
    "refused": "Nicht angenommen: {reason}",
    "old": "Es ist einige Tage alt und wird deshalb nicht von selbst gesendet.",
    "sending": "Wird gerade gesendet",
    "waits": "Geht von selbst, sobald es Empfang gibt",
    "sure": "Von diesem Handy nehmen? Es wird nicht gesendet.",
    "takeOff": "Entfernen",
    "keep": "Behalten",
    "tell": "Dem Büro sagen",
    "sendOld": "Trotzdem senden",
    "nothing": "Auf diesem Handy ist gerade nichts behalten.",
    "nothingMore": "Ohne Empfang geht diese Seite hier nicht auf.",
    "memory": "Was Sie ohne Empfang speichern, geht verloren, wenn diese Seite geschlossen wird.",
    "asOf": "Keine Antwort vom Server. Sie sehen den Stand von {time}.",
    "newerWaits": "Eine neuere Version dieser Seite geht auf, sobald alles gesendet ist.",
    "newer": "Eine neuere Version dieser Seite ist da.",
    "openNewer": "Öffnen",
    "count": "{count, plural, =0 {Nichts muss mehr gesendet werden} one {# Eintrag wartet auf das Senden} other {# Einträge warten auf das Senden}}",
    "countRefused": "{count, plural, one {# wurde nicht angenommen} other {# wurden nicht angenommen}}",
    "title": "Wartet auf das Senden"
  },
  "kept": {
    "away": "Kein Empfang. Diese Seite kommt von Ihrem Handy, Stand {time}.",
    "back": "Der Empfang ist wieder da.",
    "whole": "Ganz Adminium öffnen",
    "refused": {
      "title": "Bitte neu anmelden",
      "body": "Was auf diesem Handy behalten war, ist gelöscht. Nicht Gesendetes ist noch da und geht, sobald Sie als dieselbe Person angemeldet sind.",
      "open": "Anmelden"
    },
    "elsewhere": {
      "title": "Diese Seite braucht eine Verbindung",
      "body": "Gerade gibt es keinen Empfang. Was auf diesem Handy behalten wurde, geht auch ohne auf.",
      "open": "Behaltenes öffnen"
    },
    "noAnswer": "Es gibt keinen Empfang, und dafür ist auf Ihrem Handy nichts behalten.",
    "stranded": {
      "title": "Einiges kann nicht mehr gesendet werden",
      "body": "{count, plural, one {# Eintrag auf diesem Gerät stammt} other {# Einträge auf diesem Gerät stammen}} von einer Seite, die nicht mehr in Ihrem Menü steht. Gesendet wird davon nichts mehr. Beim Abmelden wird es gelöscht."
    }
  },
  "rowsLeft": {
    "title": "{name} hat etwas offen gelassen",
    "body": "Zeilen, die ohne seine Antwort gespeichert wurden, warten noch, und Adminium fragt nicht mehr von selbst: {rows}. Öffnen Sie Add-ons, um sie zu sehen und verbuchen zu lassen oder zu schließen."
  },
  "ruleStops": {
    "title": "{name} kann zu {table} nicht gefragt werden",
    "switchedOff": "Es ist für die App ausgeschaltet, die {table} führt. Dort gespeicherte Zeilen warten: {rows}. Schalten Sie es für diese App ein, dann werden sie verbucht, oder schließen Sie sie unter Add-ons.",
    "notConnected": "Es ist nicht mehr mit der App verbunden, die {table} führt. Dort gespeicherte Zeilen warten: {rows}. Verbinden Sie es wieder, dann werden sie verbucht, oder schließen Sie sie unter Add-ons.",
    "ruleOff": "Seine Regel für {table} ist ausgeschaltet. Vorher dort gespeicherte Zeilen warten: {rows}. Schalten Sie die Regel ein, dann werden sie verbucht, oder schließen Sie sie unter Add-ons.",
    "invalid": "Seine Regel für {table} nennt etwas, das das Add-on nicht hat. Dort gespeicherte Zeilen warten: {rows}. Aktualisieren Sie die App oder das Add-on, oder ändern Sie die Regel, dann werden sie verbucht. Sie können sie auch unter Add-ons schließen."
  }
} as const;
