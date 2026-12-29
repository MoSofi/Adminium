// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/de-DE/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "Offener Betrag",
    "paid": "Bezahlt",
    "paidInFull": "Vollständig bezahlt",
    "copyLink": "Zahlungslink kopieren",
    "emailLink": "Zahlungslink per E-Mail senden",
    "record": "Zahlung erfassen",
    "revoke": "Widerrufen",
    "test": "Test",
    "refunded": "Erstattet",
    "linkLine": "Zahlungslink erstellt am {made} · gültig bis {until}",
    "waitingWith": "Zahlung per {way} begonnen am {date} · wartet auf die Bank",
    "waitingPlain": "Eine Online-Zahlung begann am {date} · wartet auf die Bank",
    "recordedBy": "erfasst von {name}",
    "online": "Online-Zahlung ({service})",
    "listLabel": "Zahlungen zu diesem Datensatz",
    "notice": {
      "draft": "Senden Sie die Rechnung zuerst. Eine Zahlung kann nur zu einer gesendeten Rechnung erfasst werden.",
      "private": "Die Kundschaft erreicht diesen Server nicht, daher sind Zahlungslinks aus. Zahlungen können Sie weiterhin erfassen.",
      "noAddress": "Dieser Server hat noch keine öffentliche Adresse, daher sind Zahlungslinks aus. Legen Sie sie unter Absender als „Adresse in E-Mail-Links“ fest. Zahlungen können Sie weiterhin erfassen.",
      "update": "Diese Rechnungstabelle braucht das Update ihrer App, um Online-Zahlungen anzunehmen.",
      "voided": "Diese Rechnung wurde storniert. Es kann keine Zahlung angenommen werden.",
      "noCurrency": "Dieser Datensatz hat keine Währung, daher kann keine Zahlung erfasst werden.",
      "unclear": "Der Betrag dieses Datensatzes ist in seiner Währung nicht exakt, daher kann keine Zahlung erfasst werden.",
      "notPayable": "Dieser Datensatz kann gerade keine Zahlung annehmen."
    },
    "by": {
      "bank-transfer": "per Banküberweisung",
      "cash": "in bar",
      "card": "per Karte am eigenen Terminal",
      "cheque": "per Scheck",
      "other": "auf anderem Weg",
      "online": "online"
    },
    "toast": {
      "copied": "Zahlungslink kopiert.",
      "replaced": "Ein neuer Zahlungslink ersetzt den vom {date}.",
      "revoked": "Zahlungslink widerrufen. Die alte Adresse funktioniert nicht mehr.",
      "recorded": "Zahlung über {amount} erfasst.",
      "copyFailed": "Der Zahlungslink ist erstellt, aber dieser Browser hat ihn nicht kopiert: {url}",
      "failed": "Das hat nicht geklappt: {message}",
      "emailed": "Der Zahlungslink ist unterwegs an {to}.",
      "refundRequested": "Erstattung von {amount} angefordert.",
      "refundFailed": "Die Erstattung von {amount} ist fehlgeschlagen: {reason}"
    },
    "moreFor": "Mehr zu {ref}",
    "menu": {
      "refund": "Erstatten…"
    },
    "why": {
      "pending": "Diese Zahlung wartet noch auf die Bank.",
      "full": "Diese Zahlung ist vollständig erstattet.",
      "offline": "Diese Zahlungsart lässt sich nicht online erstatten. Erstatten Sie dem Kunden den Betrag selbst.",
      "disputed": "Gegen diese Zahlung läuft eine Rückbuchung. Beantworten Sie sie zuerst im Dashboard von {service}.",
      "notTaken": "Für diese Zahlung wurde kein Geld eingezogen."
    },
    "disputed": "Rückbuchung",
    "disputeLine": "Rückbuchung — beantworten Sie sie im Dashboard von {service}",
    "disputeNote": "Geht die Rückbuchung verloren, bekommt der Kunde das Geld zurück. Die Rechnung ändert sich dadurch nicht von selbst.",
    "disputeClosed": "Die Rückbuchung ist abgeschlossen. Das Ergebnis steht im Dashboard von {service}.",
    "needsLook": "Bitte prüfen",
    "demoService": "Demo-Dienst",
    "refund": {
      "dispute": "Rückbuchung verloren — {amount} gingen an den Kunden zurück",
      "provider": "Erstattung von {amount} im Dashboard von {service}",
      "staff": "Erstattung von {amount} in Adminium",
      "member": "Widerruf durch das Mitglied: Erstattung von {amount}",
      "done": "Erledigt",
      "waitingCustomer": "Wartet auf den Kunden",
      "failed": "Fehlgeschlagen",
      "failedNext": "Wenden Sie sich an den Kunden und erfassen Sie, was Sie vereinbaren.",
      "unanswered": "Keine Antwort",
      "unansweredNext": "Der Zahlungsdienst hat nie geantwortet, die Erstattung kann also ausgeführt worden sein. Sehen Sie zuerst dort nach.",
      "cancelled": "Abgebrochen: Es wurde nichts erstattet",
      "requested": "Angefordert",
      "written": "Erstattung von {amount}",
      "disputeWon": "Rückbuchung gewonnen — {amount} kamen zurück",
      "undone": "Rückgängig gemacht",
      "by": "Von {person}"
    },
    "partlyRefunded": "Teilweise erstattet",
    "disputeWon": "Die Rückbuchung wurde zu Ihren Gunsten entschieden.",
    "disputeLost": "Die Rückbuchung wurde zugunsten des Kunden entschieden. {amount} gingen an den Kunden zurück.",
    "disputeLostPlain": "Die Rückbuchung wurde zugunsten des Kunden entschieden. Das Geld ging an den Kunden zurück."
  },
  "record": {
    "title": "Zahlung erfassen",
    "amount": "Betrag",
    "way": "Zahlungsweg",
    "wayPh": "Zahlungsweg wählen",
    "ways": {
      "bank-transfer": "Banküberweisung",
      "cash": "Bargeld",
      "card": "Karte am eigenen Terminal",
      "cheque": "Scheck",
      "other": "Anderer Weg",
      "till-receipt": "Kassenbon"
    },
    "date": "Datum",
    "note": "Notiz",
    "notePh": "Optional",
    "approval": "Genehmigungscode",
    "approvalHelp": "Bis zu 12 Buchstaben und Ziffern.",
    "approvalErr": "Nur Buchstaben und Ziffern, bis zu 12.",
    "last4": "Letzte vier Ziffern",
    "last4Err": "Geben Sie nur die letzten vier Ziffern ein.",
    "receipt": "Bonnummer",
    "receiptErr": "Geben Sie die Nummer auf dem Kassenbon ein.",
    "cardNumber": "Das sieht nach einer vollständigen Kartennummer aus. Schreiben Sie hier nie Kartennummern.",
    "amountErr": "Geben Sie einen Betrag über null ein.",
    "overDue": "Das ist mehr als die fälligen {amount}.",
    "dateErr": "Der Zahlungstag kann nicht in der Zukunft liegen.",
    "pendingWarn": "Eine Online-Zahlung wartet auf die Bank. Wenn Sie eine weitere erfassen, wird das Geld womöglich zweimal genommen.",
    "cancel": "Abbrechen",
    "submit": "Zahlung erfassen",
    "close": "Schließen",
    "failed": "Die Zahlung wurde nicht erfasst: {message}"
  },
  "notice": {
    "landed": {
      "title": "Zahlung eingegangen",
      "body": "{amount} für {label}",
      "bodyWith": "{amount} für {label} mit {paidWith}"
    },
    "look": {
      "title": "Eine Zahlung braucht einen Blick",
      "titleTest": "Eine Testzahlung braucht einen Blick",
      "notRecorded": "Bei {provider} bezahlt, nicht verbucht: {label}",
      "notYet": "Bei {provider} bezahlt, noch nicht verbucht: {label}",
      "amount": "Bei {provider} bezahlt, nicht der verlangte Betrag: {label}",
      "voided": "Bei {provider} bezahlt, nachdem es storniert wurde: {label}",
      "mode": "Bei {provider} im anderen Modus bezahlt, nicht anerkannt: {label}",
      "twice": "Zweimal bei {provider} bezahlt: {label}",
      "missing": "Die verbuchte Zahlung ist nicht mehr da: {label}",
      "refundOwed": "{amount} für {label} sind zurückzuzahlen, und nichts geht von selbst. Erstatten Sie den Betrag oder zahlen Sie ihn auf anderem Weg zurück.",
      "refundOwedTest": "Die Erstattung von {amount} für {label} wurde nicht ausgeführt. Es ist eine Testzahlung: Es ist kein Geld zurückzuzahlen.",
      "refundedThere": "Im Dashboard von {provider} erstattet: {amount} für {label}. Erfasst.",
      "refundOwedByHand": "{amount} für {label} sind zurückzuzahlen. Der Betrag wurde nicht online bezahlt: Geben Sie ihn selbst zurück.",
      "refundLimitTitle": "Eine Erstattung wurde nicht gesendet",
      "refundLimit": "Die Erstattung von {amount} für {label} wurde nicht gesendet. {paid} wurden online bezahlt, und {gone} davon gingen schon zurück, von Hand oder auf anderem Weg. Höchstens {fits} können noch zurückgehen. Erstatten Sie diesen Betrag, oder markieren Sie es als geprüft.",
      "refundLimitNone": "Die Erstattung von {amount} für {label} wurde nicht gesendet. {paid} wurden online bezahlt, und {gone} davon gingen schon zurück, von Hand oder auf anderem Weg. Mehr kann nicht zurückgehen. Prüfen Sie, ob der Kunde das Geld hat, und markieren Sie es als geprüft.",
      "refundLook": "{label} wurde storniert und seitdem geändert oder gelöscht. {amount} davon wurden online bezahlt, und nichts ging zurück. Prüfen Sie, ob das Geld noch zu erstatten ist: Erstatten Sie es, oder markieren Sie die Zahlung als geprüft.",
      "refundUnanswered": "Die Erstattung von {amount} für {label} wurde bei {provider} angefragt, und es kam keine Antwort. Sie kann ausgeführt worden sein. Sehen Sie zuerst dort nach: Hat der Kunde das Geld, markieren Sie die Zahlung als geprüft. Wenn nicht, erstatten Sie es.",
      "refundOwedBy": "{amount} für {label} sind bis {date} zurückzuzahlen, und nichts geht von selbst. Erstatten Sie den Betrag oder zahlen Sie ihn auf anderem Weg zurück.",
      "owedDisputed": "{amount} für {label} sind zurückzuzahlen. Die Zahlung ist strittig: Zahlen Sie den Betrag nicht auf anderem Weg zurück. Beantworten Sie die Rückbuchung: Wird sie gewonnen, sendet Adminium das Geld von selbst. Oder nehmen Sie sie bei {provider} an: Dann gibt die Bank das Geld zurück, und es ist nichts mehr offen.",
      "owedDisputedBy": "{amount} für {label} sind bis {date} zurückzuzahlen. Die Zahlung ist strittig: Zahlen Sie den Betrag nicht auf anderem Weg zurück. Beantworten Sie die Rückbuchung: Wird sie gewonnen, sendet Adminium das Geld von selbst. Oder nehmen Sie sie bei {provider} an: Dann gibt die Bank das Geld zurück, und es ist nichts mehr offen.",
      "owedDisputedTest": "Die Erstattung von {amount} für {label} wartet auf die Entscheidung einer Rückbuchung. Es ist eine Testzahlung: Es ist kein Geld zurückzuzahlen.",
      "owedThenDisputed": "{amount} für {label} sind zurückzuzahlen, und die Zahlung ist strittig. Zahlen Sie den Betrag nicht auf anderem Weg zurück, solange die Rückbuchung offen ist. Wird sie gewonnen, werden Sie erneut benachrichtigt. Wird sie verloren, gibt die Bank das Geld zurück, und es ist nichts mehr offen.",
      "owedDueTitle": "Eine Rückzahlung wird bald fällig",
      "owedDue": "{amount} für {label} sind bis {date} zurückzuzahlen, und die Zahlung ist noch strittig. Zahlen Sie den Betrag nicht auf anderem Weg zurück: Beantworten Sie die Rückbuchung, oder nehmen Sie sie bei {provider} an, dann gibt die Bank das Geld zurück.",
      "owedLongTitle": "Eine Rückbuchung ist noch offen",
      "owedLong": "{amount} für {label} sind noch zurückzuzahlen, und die Rückbuchung ist seit {days} Tagen offen. Sehen Sie bei {provider} nach, wie sie steht. Wurde sie gewonnen, erstatten Sie den Betrag dort. Wurde sie verloren, hat die Bank das Geld zurückgegeben, und es ist nichts mehr offen.",
      "paidTwiceTitle": "Eine Rückzahlung ging vielleicht doppelt hinaus",
      "paidTwice": "Die Rückzahlung von {amount} für {label} wurde als geprüft markiert, danach ging die Rückbuchung verloren: Die Bank hat der Kundschaft zusätzlich {back} zurückgegeben. Falls Sie auf anderem Weg zurückgezahlt haben, wurde beides gezahlt. Bitten Sie die Kundschaft, einen der Beträge zurückzugeben.",
      "paidTwiceTest": "Die Rückzahlung von {amount} für {label} wurde als geprüft markiert, danach ging die Rückbuchung verloren. Es ist eine Testzahlung: Es ist kein Geld geflossen."
    },
    "key": {
      "title": "{provider} hat den Schlüssel abgelehnt",
      "body": "Zahlungen sind angehalten, bis ein funktionierender Schlüssel gespeichert ist."
    },
    "webhook": {
      "title": "Der Webhook von {provider} schweigt",
      "body": "Kein Ereignis seit {date}. Zahlungen werden durch Nachfragen gefunden, langsamer.",
      "bodyNever": "Noch kein Live-Ereignis angekommen. Zahlungen werden durch Nachfragen gefunden, langsamer."
    },
    "reads": {
      "title": "Adminium fragt seltener bei {provider} nach",
      "body": "Die Hälfte der Abfragen, die {provider} diesen Monat erlaubt, ist verbraucht."
    },
    "keysRemoved": {
      "title": "Die Schlüssel für {provider} wurden entfernt",
      "body": "Von {by}. Keine Zahlung beginnt mit {provider}, bis neue Schlüssel gespeichert sind."
    },
    "redirect": {
      "account": "Ein Zahlungsschlüssel gehört jetzt zu einem anderen Konto",
      "bank": "Die Bankdaten für Überweisungen wurden geändert",
      "payAddress": "Die Zahlungsadresse wurde geändert",
      "body": "Vorher {from} · jetzt {to} · von {by}",
      "byTo": "Jetzt {to} · von {by}",
      "byOnly": "Von {by}"
    },
    "refundFailed": {
      "title": "Erstattung fehlgeschlagen",
      "titleTest": "Test-Erstattung fehlgeschlagen",
      "body": "{amount} an {paidWith}",
      "bodyUnanswered": "{amount} an {paidWith}. Der Zahlungsdienst hat nie geantwortet, die Erstattung kann also ausgeführt worden sein. Sehen Sie zuerst dort nach."
    },
    "dispute": {
      "title": "Rückbuchung eröffnet",
      "titleTest": "Test-Rückbuchung eröffnet",
      "body": "{label} · Antwort bis {date}",
      "bodyNoDate": "{label} · beantworten Sie sie im Dashboard von {provider}",
      "lostTitle": "Rückbuchung verloren",
      "lostTitleTest": "Test-Rückbuchung verloren",
      "lostBody": "{label} · {amount} gingen an den Kunden zurück"
    },
    "appPayablesChanged": {
      "title": "{app} wurde für Zahlungen ausgeschaltet",
      "body": "Sein Update hat geändert, wie Zahlungen angenommen werden. Prüfen Sie es unter Zahlungen und schalten Sie es wieder ein."
    },
    "appRecordByWider": {
      "title": "In {app} dürfen mehr Personen Zahlungen eintragen",
      "body": "Das Update hat geändert, wer eine Zahlung von Hand eintragen darf. Online-Zahlungen laufen weiter wie bisher. Prüfen Sie, wer welche Rolle hat, wenn das weniger Personen dürfen sollen."
    },
    "appMembershipsChanged": {
      "title": "Mitgliedschaften von {app} wurden ausgeschaltet",
      "body": "Sein Update hat geändert, wie die Mitgliedschaften geführt werden. Prüfen Sie sie unter Zahlungen und schalten Sie sie wieder ein."
    },
    "cardTesting": {
      "title": "Zahlungen aus Ihren Apps sind pausiert",
      "body": "Innerhalb einer Stunde wurden Karten von {count} verschiedenen Adressen abgelehnt. Das sieht danach aus, dass jemand gestohlene Karten testet. Zahlungen, die in Ihren Apps gestartet werden, sind für eine Stunde pausiert; Zahlungslinks, die Sie senden, funktionieren weiter. Sie können sie unter Zahlungen wieder aufnehmen."
    },
    "autoRefund": {
      "title": "Automatisch erstattet",
      "titleTest": "Testzahlung automatisch erstattet",
      "body": "{amount} für {label}, nach der kostenlosen Stornierung in {app}"
    },
    "memberships": {
      "title": "Mitgliedschaften brauchen einen Blick",
      "looks": "Mitgliedschaften von {app}, die einen Blick brauchen: {n}.",
      "prices": "Mitgliedschaften von {app} zu einem bei {provider} festgelegten Preis statt zu einem ihrer Tarife: {n}.",
      "pastDue": "Überfällige Mitgliedschaften von {app}: {n}.",
      "stuck": "Ereignisse zu Mitgliedschaften, die nicht verbucht werden konnten: {n}.",
      "chargedAfter": "Mitgliedschaften von {app}, für die PayPal nach der Kündigung weiter abgebucht hat: {n}. Sie sind jetzt endgültig gekündigt; erstattet wurde nichts. Sehen Sie unter Zahlungen → Mitgliedschaften nach und zahlen Sie zurück, was nach der jeweiligen Kündigung abgebucht wurde.",
      "selfDeleted": "Mitgliedschaften von {app}, für die weiter abgebucht wird, obwohl die zahlende Person ihre Daten selbst gelöscht hat: {n}. Sie kann sich nicht mehr anmelden, um zu kündigen. Es wurde nichts gekündigt oder erstattet. Sehen Sie unter Zahlungen → Mitgliedschaften nach, kündigen Sie jede davon und zahlen Sie zurück, was seitdem abgebucht wurde.",
      "refundOwedTitle": "Eine Rückzahlung steht aus",
      "refundOwed": "Ein Mitglied von {app} hat widerrufen, und der Zahlungsdienst hat {amount} nicht zurückgezahlt. Zahlen Sie den Betrag bis {date} auf anderem Weg zurück, etwa per Überweisung.",
      "refundOwedEnded": "Eine Mitgliedschaft von {app} wurde mit einer Rückzahlung beendet, und der Zahlungsdienst hat {amount} nicht zurückgezahlt. Erstatten Sie den Betrag später erneut unter Zahlungen oder zahlen Sie ihn auf anderem Weg zurück.",
      "noticeOwed": "Eine Mitgliedschaft von {app} endete durch Kündigung mit Frist, und der Zahlungsdienst hat {amount} für die Zeit danach nicht zurückgezahlt. Zahlen Sie den Betrag bis {date} auf anderem Weg zurück, etwa per Überweisung.",
      "noticeByHand": "Eine Mitgliedschaft von {app} endete durch Kündigung mit Frist. Für die Zeit danach wurden {amount} von Hand kassiert: Geben Sie den Betrag bis {date} auf demselben Weg zurück.",
      "refusedOwed": "Jemand, den {app} nicht mehr zulässt, hat eine Mitgliedschaft bezahlt, und der Zahlungsdienst hat {amount} nicht zurückgezahlt. Zahlen Sie den Betrag bis {date} auf anderem Weg zurück, etwa per Überweisung.",
      "turnedAwayTitle": "Eine Mitgliedschaft wurde abgewiesen",
      "turnedAway": "Jemand, den {app} nicht mehr zulässt, hat eine Mitgliedschaft bezahlt. Sie wurde nicht eröffnet, und das Geld geht von selbst zurück.",
      "turnedAwayBefore": "Eine Mitgliedschaft von {app} wurde vor der ersten Zahlung beendet, weil ihr Mitglied nicht mehr zugelassen ist. Es wurde nichts berechnet.",
      "noticeSumTitle": "Eine zugesagte Erstattung hat sich geändert",
      "noticeSum": "Ein Mitglied von {app} hat gekündigt, und ihm wurde gesagt, dass am {date} {before} zurückgehen. Nach einer Erstattung seitdem sind es {amount}. Das Mitglied wurde informiert.",
      "pauseFeeOwed": "Eine Pause bei {app} wurde vor ihrem Beginn zurückgenommen, und der Zahlungsdienst hat die Gebühr von {amount} nicht zurückgezahlt. Zahlen Sie sie auf anderem Weg zurück, etwa per Überweisung.",
      "pauseFeeByHand": "Eine Pause bei {app} wurde vor ihrem Beginn zurückgenommen. Die Gebühr von {amount} wurde von Hand kassiert: Geben Sie sie auf demselben Weg zurück.",
      "endedTalking": "Eine Mitgliedschaft wurde hier beendet, doch ihr Abonnement bei {provider} meldet sich weiter. Prüfen Sie, ob {provider} keine Zahlungen mehr einzieht.",
      "silent": "Bei {provider} wurden Mitgliedschaften verlängert, aber es kam keine Nachricht. Verlängerungen werden nun langsamer durch Nachfragen gefunden.",
      "putRight": "Mitgliederzeilen von {app}, die nicht mehr zu ihren Mitgliedschaften passten und korrigiert wurden: {n}.",
      "cancelForm": "Eine Kündigung über das Kündigungsformular von {app} passte von selbst zu keiner Mitgliedschaft. Suchen Sie {name} ({address}) und fragen Sie unter der hinterlegten Adresse beim Mitglied nach, bevor Sie handeln.",
      "cancelFormSerious": "{name} ({address}) hat die Mitgliedschaft bei {app} aus wichtigem Grund gekündigt: „{reason}“. Sie endet am {ends}, wenn Sie den Grund nicht anerkennen und sie früher beenden. Klären Sie es mit dem Mitglied über die hinterlegte Adresse und entscheiden Sie dann unter Zahlungen → Mitgliedschaften: Das Mitglied erhält Ihre Entscheidung per E-Mail.",
      "cancelFormSeriousWaiting": "Eine Kündigung bei {app} aus wichtigem Grund wartet auf die Entscheidung der Inhaberin oder des Inhabers.",
      "cancelLetterSerious": "Eine Kündigung von {app} aus wichtigem Grund, die per Brief oder E-Mail einging, wartet unter Zahlungen → Mitgliedschaften auf Ihre Entscheidung.",
      "turnedAwayTest": "Eine Testmitgliedschaft bei {app} wurde gestoppt, weil das Mitglied nicht mehr zugelassen ist. Es ist kein Geld geflossen.",
      "noticeSumTest": "Ein Mitglied mit einer Testmitgliedschaft bei {app} hat gekündigt und erfahren, dass am {date} {before} zurückgehen. Nach einer Testerstattung seitdem sind es {amount}. Es geht kein echtes Geld zurück.",
      "withdrewByHand": "Ein Mitglied von {app} hat widerrufen. Von dem von Hand Gezahlten gehen {amount} zurück: Geben Sie den Betrag bis {date} auf demselben Weg zurück, abzüglich dessen, was Sie bereits zurückgegeben haben.",
      "owedUnsentBy": "Einem Mitglied von {app} stehen bis {date} noch {amount} zu. Adminium hat den Betrag nicht von selbst gesendet, denn ein Teil davon könnte schon zurückgegeben worden sein. Sehen Sie zuerst beim Zahlungsdienst nach, und erstatten Sie dann, was fehlt, oder zahlen Sie es auf anderem Weg.",
      "owedUnsent": "Einem Mitglied von {app} stehen noch {amount} zu. Adminium hat den Betrag nicht von selbst gesendet, denn ein Teil davon könnte schon zurückgegeben worden sein. Sehen Sie zuerst beim Zahlungsdienst nach, und erstatten Sie dann, was fehlt, oder zahlen Sie es auf anderem Weg.",
      "everyEndedTitle": "Alle Mitgliedschaften enden",
      "everyEnded": "{app}: Jede Mitgliedschaft endet am Ende ihres bezahlten Zeitraums. Mitgliedschaften: {n}.",
      "everyEndedUntil": "{app}: Jede Mitgliedschaft endet am Ende ihres bezahlten Zeitraums. Mitgliedschaften: {n}. Rücknahme möglich bis {date}.",
      "everyUndoneTitle": "Mitgliedschaften verlängern sich wieder",
      "everyUndone": "{app}: Das Beenden aller Mitgliedschaften wurde zurückgenommen. Mitgliedschaften, die sich wie bisher verlängern: {n}.",
      "everyUndoneExcept": "{app}: Das Beenden aller Mitgliedschaften wurde zurückgenommen. Mitgliedschaften, die sich wie bisher verlängern: {n}. Enden weiterhin: vom Mitglied gekündigt: {own}; beim Zahlungsdienst beendet: {atOnce}; bezahlte Tage abgelaufen: {over}.",
      "everyStoppedTitle": "Einige Mitgliedschaften sind noch offen",
      "everyStopped": "{app}: Das Beenden aller Mitgliedschaften wurde nach mehreren Versuchen angehalten. Noch zu beenden: {n}. „Erneut versuchen“ im Studio unter Zahlungen macht damit weiter.",
      "everyUndoStopped": "{app}: Die Rücknahme wurde nach mehreren Versuchen angehalten. Noch nicht zurückgenommene Mitgliedschaften: {n}. „Erneut versuchen“ im Studio unter Zahlungen macht damit weiter."
    },
    "serviceSaid": "Der Zahlungsdienst meldete: „{said}“"
  },
  "refund": {
    "step1": "Schritt 1 von 2",
    "step2": "Schritt 2 von 2",
    "title": "Zahlung erstatten",
    "close": "Schließen",
    "amount": "Betrag",
    "full": "Voll",
    "part": "Teil",
    "upTo": "Bis zu {amount} können erstattet werden",
    "reason": "Grund",
    "reasons": {
      "requested_by_customer": "Auf Wunsch des Kunden",
      "duplicate": "Doppelt",
      "fraudulent": "Betrug",
      "other": "Anderer Grund"
    },
    "note": "Notiz",
    "notePh": "Optional",
    "goesBack": "Geht zurück an {paidWith}. Meist 5–10 Tage.",
    "goesBackPlain": "Geht auf dem Weg zurück, auf dem bezahlt wurde. Meist 5–10 Tage.",
    "cancel": "Abbrechen",
    "continue": "Weiter",
    "question": "{amount} an {paidWith} erstatten?",
    "questionPlain": "{amount} erstatten?",
    "cantUndo": "Das lässt sich nicht rückgängig machen.",
    "back": "Zurück",
    "submit": "Erstatten",
    "failed": "Die Erstattung wurde nicht angefordert: {message}",
    "lost": "Es kam keine Antwort. Drücken Sie erneut auf Erstatten: Es wird dieselbe Erstattung angefragt, nie eine zweite.",
    "refusal": {
      "inApp": "Erstatten Sie diese Zahlung in ihrer App, wo ihre Erstattungen geführt werden.",
      "owedGiven": "Diese Erstattung wurde schon gegeben oder ist unterwegs. Es ist nichts mehr offen.",
      "overLimit": "{paid} wurden online bezahlt, und {gone} davon gingen schon zurück, von Hand oder auf anderem Weg. Höchstens {fits} können noch zurückgehen. Es wurde nichts gesendet.",
      "overLimitNone": "{paid} wurden online bezahlt, und {gone} davon gingen schon zurück, von Hand oder auf anderem Weg. Mehr kann nicht zurückgehen. Es wurde nichts gesendet.",
      "changed": "Inzwischen wurde schon etwas von dieser Zahlung erstattet. Prüfen Sie, was übrig ist, bevor Sie mehr erstatten."
    },
    "given": "Bereits erstattet: {amount} am {day}"
  },
  "member": {
    "action": {
      "cancel": "Zum Ende des Zeitraums kündigen",
      "cancelNow": "Jetzt kündigen",
      "change": "Tarif zur Verlängerung wechseln",
      "desk": "Zahlung am Empfang annehmen",
      "endTrial": "Diese Testphase vorzeitig beenden",
      "movePrice": "Auf den neuen Tarifpreis umstellen",
      "pause": "Pausieren",
      "refund": "Einen Zeitraum erstatten",
      "resume": "Fortsetzen",
      "undoCancel": "Kündigung zurücknehmen",
      "undoPause": "Pause zurücknehmen",
      "upgrade": "Jetzt upgraden",
      "recordCancel": "Kündigung per Brief oder E-Mail erfassen"
    },
    "back": "Zurück",
    "cancel": {
      "body": "Die Mitgliedschaft endet am {date}. Das Mitglied behält den Zugang bis {last} und bekommt eine E-Mail.",
      "bodyPlain": "Die Mitgliedschaft endet am Ende des Zeitraums, den das Mitglied bezahlt hat. Das Mitglied bekommt eine E-Mail.",
      "done": "Die Mitgliedschaft endet am {date}.",
      "donePlain": "Die Mitgliedschaft endet am Ende ihres Zeitraums.",
      "submit": "Zum Ende kündigen"
    },
    "cancelNow": {
      "accessEnds": "Der Zugang endet sofort.",
      "amount": "Betrag",
      "amountErr": "Geben Sie einen Betrag über null und höchstens {amount} ein.",
      "done": "Die Mitgliedschaft ist beendet.",
      "doneOwed": "Die Mitgliedschaft ist beendet. Dem Mitglied steht eine Rückzahlung von {amount} zu: Der Zahlungsdienst hat sie nicht ausgeführt.",
      "doneNothingLeft": "Die Mitgliedschaft ist beendet. Es wurde nichts weiter erstattet: Das Gezahlte wurde bereits zurückgegeben.",
      "doneRefund": "Die Mitgliedschaft ist beendet. {amount} ist auf dem Weg zurück.",
      "keep": "Mitgliedschaft behalten",
      "nothingOnline": "Für den laufenden Zeitraum wurde nichts online bezahlt, daher wird hier nichts erstattet.",
      "of": "von {amount}, bezahlt für diesen Zeitraum",
      "question": "Diese Mitgliedschaft jetzt beenden? Es wird nichts erstattet.",
      "questionRefund": "Diese Mitgliedschaft jetzt beenden und {amount} erstatten?",
      "refund": "Den ungenutzten Teil erstatten",
      "title": "Diese Mitgliedschaft jetzt kündigen",
      "doneDisputed": "Die Mitgliedschaft ist beendet. Eine Rückzahlung von {amount} steht aus, und die Zahlung ist strittig. Zahlen Sie sie nicht auf anderem Weg: Wird die Rückbuchung gewonnen, sendet Adminium das Geld von selbst.",
      "doneWithdrew": "Das Mitglied hat im selben Moment widerrufen. Der Widerruf entscheidet, was zurückgeht.",
      "doneWithdrewRefund": "Das Mitglied hat im selben Moment widerrufen. Der Widerruf gibt {amount} zurück, und es kommt nichts hinzu."
    },
    "cantUndo": "Das lässt sich nicht rückgängig machen.",
    "change": {
      "done": "Der Wechsel zu {plan} ist gebucht.",
      "note": "Der neue Tarif gilt ab der Verlängerung am {date}, ob teurer oder günstiger. Nur „Auf den neuen Tarifpreis umstellen“ wartet 30 Tage nach einer E-Mail.",
      "notePlain": "Der neue Tarif gilt ab der nächsten Verlängerung, ob teurer oder günstiger. Nur „Auf den neuen Tarifpreis umstellen“ wartet 30 Tage nach einer E-Mail.",
      "plan": "Tarif",
      "submit": "Wechsel buchen",
      "title": "Tarif zur Verlängerung wechseln",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "Jetzt auf {plan} · {price}.",
      "nowPlain": "Jetzt auf {plan}.",
      "choose": "Tarif wählen"
    },
    "close": "Schließen",
    "continue": "Weiter",
    "desk": {
      "amount": "Betrag",
      "bank": "Überweisung",
      "bankHint": "Auf Ihrem Konto eingegangen",
      "card": "Kartenterminal",
      "cardHint": "Ihr eigenes Kartenterminal",
      "cash": "Bargeld",
      "till": "Kassenbon",
      "tillHint": "An Ihrer eigenen Kasse bezahlt: Die Bonnummer ist nötig",
      "cashHint": "Am Empfang gezählt",
      "done": "{amount} erfasst · Empfang · {way}",
      "fixed": "vom Tarif festgelegt",
      "reference": "Referenz",
      "receipt": "Bonnummer",
      "submit": "{amount} erfassen",
      "title": "Zahlung am Empfang annehmen",
      "way": "Zahlungsweg"
    },
    "dismiss": "Abbrechen",
    "endTrial": {
      "done": "Die Testphase endet am {date}.",
      "helper": "Frühestens 3 Tage ab heute.",
      "mail": "Das Mitglied bekommt eine E-Mail mit einem Link, um die Mitgliedschaft zu behalten.",
      "on": "Testphase endet am",
      "submit": "Testphase am {date} beenden",
      "submitPlain": "Testphase beenden",
      "title": "Diese Testphase vorzeitig beenden",
      "tooSoon": "Wählen Sie einen Tag frühestens 3 Tage ab heute."
    },
    "endedOn": "Beendet am {date}",
    "ends": "Endet am {date}: Zugang bis {last}.",
    "endsPlain": "Endet am Ende ihres Zeitraums.",
    "error": {
      "failed": "Das hat nicht geklappt: {message}",
      "notNow": "Das ist bei dieser Mitgliedschaft gerade nicht möglich. Sehen Sie noch einmal nach.",
      "notSupported": "Dieser Zahlungsdienst kann das nicht.",
      "notUpgrade": "Dieser Tarif ist kein Upgrade.",
      "needsMember": "Das Mitglied muss dem beim Zahlungsdienst zustimmen. Bitten Sie es, den Tarif auf seiner Mitgliedsseite zu ändern.",
      "plan": "Diesen Tarif gibt es nicht.",
      "samePlan": "Das Mitglied hat diesen Tarif bereits.",
      "samePrice": "Das Mitglied zahlt diesen Preis bereits.",
      "serviceAway": "Der Zahlungsdienst hat nicht geantwortet. Nichts wurde geändert. Versuchen Sie es später erneut.",
      "serviceRefused": "Der Zahlungsdienst hat das abgelehnt, und nichts wurde geändert. Er meldete: „{reason}“"
    },
    "kind": {
      "difference": "Upgrade-Differenz",
      "fee": "Aufnahmegebühr",
      "period": "Zeitraum",
      "trial": "Testphasen-Guthaben"
    },
    "label": "Mitgliedschaft",
    "lapsed": "Die Verlängerung ist fehlgeschlagen, und der Zahlungsdienst hat aufgegeben. Das Mitglied kann durch Bezahlen zurückkommen.",
    "look": {
      "amount": "Ein Zeitraum wurde mit einem anderen Betrag berechnet als dem Preis, den diese Mitgliedschaft behält.",
      "chargedAfter": "PayPal hat nach der Kündigung des Mitglieds weiter abgebucht. Die Mitgliedschaft ist jetzt endgültig gekündigt. Zahlen Sie zurück, was nach der Kündigung abgebucht wurde.",
      "selfDeleted": "Die zahlende Person hat ihre Daten selbst gelöscht, und der Zahlungsdienst hat weiter abgebucht. Sie kann sich nicht mehr anmelden, um zu kündigen. Kündigen Sie die Mitgliedschaft und zahlen Sie zurück, was seit diesem Tag abgebucht wurde: Der Tag steht im Aktivitätsprotokoll. Adminium hat nichts gekündigt oder erstattet.",
      "binding": "Das Abonnement beim Zahlungsdienst ist nicht das, mit dem diese Mitgliedschaft abgeschlossen wurde. Das Mitglied hat keinen Zugang, bis jemand nachsieht.",
      "discounted": "Beim Zahlungsdienst gilt ein Rabatt. Das Mitglied hat keinen Zugang, bis jemand nachsieht.",
      "foreign": "Das Abonnement wurde beim Zahlungsdienst auf eine Weise geändert, die Adminium nie vornimmt. Das Mitglied hat keinen Zugang, bis jemand nachsieht.",
      "mapping": "Die Mitgliedschaften der App konnten nicht gelesen werden.",
      "noMoney": "Ein Zeitraum ist beim Zahlungsdienst als bezahlt markiert, ohne dass eine Zahlung dahintersteht.",
      "other": "An dieser Mitgliedschaft muss jemand etwas prüfen.",
      "periodCount": "Dieser Tarif hat eine feste Zahl an Zahlungen, und das Mitglied hat zwischendurch den Tarif gewechselt. Adminium kann nicht sicher sagen, wie viele davon auf diesen Tarif entfielen, und hat die Mitgliedschaft nicht beendet. Zählen Sie nach und kündigen Sie sie, sobald die letzte bezahlt ist.",
      "price": "Der Zahlungsdienst berechnet einen anderen Preis als den, den diese Mitgliedschaft behält.",
      "second": "Beim Zahlungsdienst wurde ein zweites Abonnement für diese Mitgliedschaft gefunden: Es wurde gekündigt und das Abgebuchte erstattet."
    },
    "more": "Mehr",
    "movePrice": {
      "body": "Der neue Preis gilt ab der ersten Verlängerung des Mitglieds, die mindestens 30 Tage nach der heutigen E-Mail liegt.",
      "done": "Das Mitglied wechselt auf den neuen Tarifpreis.",
      "note": "Das Mitglied bekommt heute eine E-Mail mit einem Link zum Kündigen. Bei PayPal stimmt es bei PayPal zu; bis dahin behält es seinen Preis.",
      "submit": "Auf den neuen Preis umstellen",
      "offered": "Der neue Preis ist angeboten. Er gilt erst, wenn das Mitglied zustimmt.",
      "bodyConsent": "Ein höherer Preis wird angeboten: Er beginnt mit der ersten Verlängerung mindestens 30 Tage nach der heutigen E-Mail, und nur wenn das Mitglied zustimmt. Ein niedrigerer braucht keine Zustimmung.",
      "noteConsent": "Das Mitglied erhält heute eine E-Mail und stimmt angemeldet zu. Wer nie zustimmt, behält seinen Preis."
    },
    "nextPlan": "{plan} ab {date}, gebucht",
    "nextPlanPlain": "{plan} ab der nächsten Verlängerung, gebucht",
    "noPeriods": "Noch keine Zeiträume.",
    "notice": {
      "signup": "Eine Anmeldeseite ist offen. Es wird nichts berechnet, bis das Mitglied sie abschließt.",
      "signupUntil": "Eine Anmeldeseite ist bis {date} offen. Es wird nichts berechnet, bis das Mitglied sie abschließt.",
      "request": "Eine Kündigung aus wichtigem Grund wartet unter Zahlungen → Mitgliedschaften auf die Entscheidung eines Inhabers. Bis dahin gilt das ordentliche Ende."
    },
    "paidThrough": "Bezahlt bis {date}",
    "pastDue": "Die Verlängerung vom {date} ist fehlgeschlagen. Die Regel für fehlgeschlagene Zahlungen entscheidet, wie lange das Mitglied Zugang behält.",
    "pastDuePlain": "Die letzte Verlängerung ist fehlgeschlagen. Die Regel für fehlgeschlagene Zahlungen entscheidet, wie lange das Mitglied Zugang behält.",
    "pause": {
      "body": "Das Mitglied behält den Zugang bis {last}. Ab {from} wird nichts berechnet, bis Sie fortsetzen. Fortsetzen beginnt an dem Tag einen neuen bezahlten Zeitraum.",
      "bodyPlain": "Ab dem Ende des bezahlten Zeitraums wird nichts berechnet, bis Sie fortsetzen. Fortsetzen beginnt an dem Tag einen neuen bezahlten Zeitraum.",
      "done": "Die Mitgliedschaft pausiert ab {date}.",
      "donePlain": "Die Mitgliedschaft pausiert am Ende ihres Zeitraums.",
      "note": "Die Pause beginnt am Ende des Zeitraums, den das Mitglied bezahlt hat. Das Mitglied bekommt eine E-Mail.",
      "submit": "Ab {date} pausieren",
      "title": "Diese Mitgliedschaft pausieren"
    },
    "pausedSince": "Pausiert seit {date}",
    "pausesFrom": "Pausiert ab {date}. Es wird nichts berechnet, bis jemand fortsetzt.",
    "pausesUntil": "Pausiert vom {date} bis {until}, vom Mitglied gewünscht. Läuft danach von selbst weiter.",
    "periods": "Zeiträume",
    "periodsLabel": "Zeiträume dieser Mitgliedschaft",
    "priceMove": "Wechselt ab {date} auf den neuen Tarifpreis",
    "quantity": "{count} Plätze",
    "record": "Aufzeichnung von Adminium",
    "refund": {
      "ends": "Wird der ganze Zeitraum erstattet, endet er: Die Kurse daraus werden zurückgenommen.",
      "which": "Welcher Zeitraum"
    },
    "rehearse": {
      "band": "Test-Mitgliedschaft — nur Sie sehen das",
      "cancels": "Beim Zahlungsdienst kündigen",
      "cancelsLine": "Als hätte das Mitglied dort gekündigt: Die Mitgliedschaft endet am Ende ihres Zeitraums.",
      "dispute": "Einen Widerspruch zur letzten Zahlung eröffnen",
      "disputeLine": "Ein Test-Widerspruch wird zum zuletzt bezahlten Zeitraum eröffnet.",
      "done": "Erledigt: {step}. Das Mitgliederpanel zeigt den neuen Stand.",
      "endTrial": "Testphase jetzt beenden",
      "endTrialLine": "Die Testphase endet jetzt, so wie ihr letzter Tag sie beenden würde.",
      "fails": "Nächste Verlängerung fehlschlagen lassen",
      "failsLine": "Die Testkarte wird abgelehnt; die Regel für fehlgeschlagene Zahlungen greift.",
      "givesUp": "Den Zahlungsdienst aufgeben lassen",
      "givesUpLine": "Der Dienst versucht die fehlgeschlagene Verlängerung nicht mehr; die Mitgliedschaft verfällt.",
      "label": "Testpanel",
      "live": "Proben braucht den Testmodus. Ihre echten Mitglieder werden nie berührt.",
      "next": "Zur nächsten Verlängerung springen",
      "nextLine": "Die Verlängerung ist bezahlt; ein neuer Zeitraum beginnt.",
      "nextLinkLine": "Der nächste Zahlungslink-Zeitraum wird jetzt als fällig geschrieben.",
      "pay": "Fehlgeschlagenes bezahlen",
      "payLine": "Das Mitglied bezahlt die fehlgeschlagene Verlängerung mit einer funktionierenden Testkarte.",
      "sample": "Beispielmitglied",
      "title": "Proben"
    },
    "renews": "Verlängert sich am {date} · {amount} · {way}",
    "renewsLink": "Verlängert sich per Zahlungslink · {amount} · der Zeitraum ab {date}",
    "resume": {
      "body": "Ab heute beginnt ein neuer bezahlter Zeitraum. Das Mitglied bekommt eine E-Mail.",
      "done": "Die Mitgliedschaft läuft wieder.",
      "title": "Diese Mitgliedschaft fortsetzen"
    },
    "row": {
      "disputed": "Offener Widerspruch: entscheiden, wenn er abgeschlossen ist",
      "due": "Fällig ab {date}",
      "failed": "Die Verlängerung ist fehlgeschlagen",
      "failedWhy": "Die Verlängerung ist fehlgeschlagen: {message}",
      "disputedOn": "Widerspruch eingelegt am {date}: entscheiden, wenn er abgeschlossen ist"
    },
    "state": {
      "disputed": "Widersprochen",
      "due": "Fällig",
      "failed": "Fehlgeschlagen",
      "open": "Läuft",
      "paid": "Bezahlt",
      "refunded": "Erstattet",
      "void": "Ungültig"
    },
    "status": {
      "current": "Aktiv",
      "ended": "Beendet",
      "ending": "Endet",
      "firstPayment": "Wartet auf die erste Zahlung",
      "scheduled": "Beginnt später",
      "lapsed": "Verfallen",
      "pastDue": "Überfällig",
      "paused": "Pausiert",
      "pausing": "Pausiert bald",
      "signupClosed": "Anmeldung geschlossen",
      "signupOpen": "Anmeldung offen",
      "trial": "Testphase"
    },
    "step1": "Schritt 1 von 2",
    "step2": "Schritt 2 von 2",
    "test": "Test",
    "testBand": "Test-Mitgliedschaft — nur Beispieldaten",
    "trialCard": "Testphase endet am {date} · erste Abbuchung {amount} · {way}",
    "startsOn": "Beginnt am {date} · erste Zahlung {amount} · vorher wird nichts abgebucht und nichts freigeschaltet",
    "trialNoCard": "Testphase endet am {date} · noch keine Karte",
    "undoCancel": {
      "body": "Die Mitgliedschaft verlängert sich am {date} wie bisher.",
      "bodyPlain": "Die Mitgliedschaft verlängert sich wie bisher.",
      "done": "Die Kündigung ist zurückgenommen."
    },
    "undoPause": {
      "body": "Die ab {date} gebuchte Pause wird zurückgenommen. Die Mitgliedschaft verlängert sich wie bisher.",
      "done": "Die Pause ist zurückgenommen."
    },
    "way": {
      "desk": "Empfang",
      "link": "Zahlungslink",
      "online": "Online · {service}",
      "trial": "Ohne Karte"
    },
    "every": {
      "day": "{count, plural, one {Tag} other {# Tage}}",
      "week": "{count, plural, one {Woche} other {# Wochen}}",
      "month": "{count, plural, one {Monat} other {# Monate}}",
      "year": "{count, plural, one {Jahr} other {# Jahre}}"
    },
    "graceEnds": "Die Kulanzfrist endet am {date}: Bis dahin behält das Mitglied Zugang.",
    "upgrade": {
      "title": "Jetzt upgraden",
      "submit": "Jetzt upgraden",
      "dueNow": "Jetzt fällig",
      "until": "für die Tage bis {date}",
      "then": "Danach je Zeitraum",
      "note": "Was jetzt fällig ist, ist ein eigener Zeitraum, am Empfang oder per Zahlungslink bezahlt. Das Mitglied wechselt in den neuen Tarif, sobald er bezahlt ist.",
      "done": "Das Upgrade auf {plan} ist erfolgt. Das Mitglied wechselt, sobald der fällige Betrag bezahlt ist."
    },
    "letter": {
      "title": "Kündigung per Brief oder E-Mail erfassen",
      "day": "Eingegangen am",
      "late": "Sie kann nicht später als jetzt eingegangen sein.",
      "time": "Um",
      "kind": "Art der Kündigung",
      "ordinary": "Ordentlich",
      "ordinaryHint": "Zum Ende des Zeitraums, der bei Eingang lief, oder der Mindestlaufzeit.",
      "extraordinary": "Aus wichtigem Grund",
      "extraordinaryHint": "Das ordentliche Ende wird sofort gesetzt; ein Inhaber entscheidet über den Grund.",
      "reason": "Der Grund, wie das Mitglied ihn genannt hat",
      "reasonHelp": "Nur die Inhaber lesen ihn. Tragen Sie nie eine Krankheit ein, die das Mitglied nicht genannt hat.",
      "reasonMissing": "Nennen Sie den Grund.",
      "endsOn": "Gewünschtes Ende",
      "endsOnHelp": "Leer lassen für den frühestmöglichen Zeitpunkt.",
      "mail": "Das Mitglied erhält eine Bestätigung per E-Mail mit dem Eingangszeitpunkt und dem Ende der Mitgliedschaft.",
      "submit": "Kündigung erfassen",
      "doneSerious": "Erfasst. Das ordentliche Ende ist gesetzt, und ein Inhaber entscheidet über den wichtigen Grund.",
      "donePlain": "Die Kündigung ist erfasst.",
      "done": "Die Kündigung ist erfasst: Die Mitgliedschaft endet {date}."
    },
    "cancelledForm": "Über die Kündigungsseite ohne Anmeldung gekündigt am {date}. Das Mitglied erhält 3 Tage vor dem Ende eine E-Mail.",
    "cancelledLetter": "Gekündigt per Brief oder E-Mail, eingegangen am {date}.",
    "cancelledMember": "Vom Mitglied gekündigt am {date}.",
    "offer": {
      "waiting": "Neuer Preis {amount} ab {date} angeboten: Das Mitglied hat noch nicht zugestimmt und zahlt bis dahin {previous}.",
      "accepted": "Das Mitglied hat dem neuen Preis {amount} am {date} zugestimmt."
    },
    "serviceSaid": "Der Zahlungsdienst meldete: „{reason}“"
  }
} as const;
