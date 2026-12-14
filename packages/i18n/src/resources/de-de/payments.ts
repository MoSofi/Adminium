// SPDX-License-Identifier: AGPL-3.0-only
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
      "done": "Erledigt",
      "waitingCustomer": "Wartet auf den Kunden",
      "failed": "Fehlgeschlagen",
      "failedNext": "Wenden Sie sich an den Kunden und erfassen Sie, was Sie vereinbaren.",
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
      "other": "Anderer Weg"
    },
    "date": "Datum",
    "note": "Notiz",
    "notePh": "Optional",
    "approval": "Genehmigungscode",
    "approvalHelp": "Bis zu 12 Buchstaben und Ziffern.",
    "approvalErr": "Nur Buchstaben und Ziffern, bis zu 12.",
    "last4": "Letzte vier Ziffern",
    "last4Err": "Geben Sie nur die letzten vier Ziffern ein.",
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
      "refundedThere": "Im Dashboard von {provider} erstattet: {amount} für {label}. Erfasst."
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
      "body": "{amount} an {paidWith}"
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
      "body": "{amount} für {label}, nach der kostenlosen Stornierung in {app}"
    },
    "memberships": {
      "title": "Mitgliedschaften brauchen einen Blick",
      "looks": "Mitgliedschaften von {app}, die einen Blick brauchen: {n}.",
      "prices": "Mitgliedschaften von {app} zu einem bei {provider} festgelegten Preis statt zu einem ihrer Tarife: {n}.",
      "pastDue": "Überfällige Mitgliedschaften von {app}: {n}.",
      "stuck": "Ereignisse zu Mitgliedschaften, die nicht verbucht werden konnten: {n}.",
      "endedTalking": "Eine Mitgliedschaft wurde hier beendet, doch ihr Abonnement bei {provider} meldet sich weiter. Prüfen Sie, ob {provider} keine Zahlungen mehr einzieht.",
      "silent": "Bei {provider} wurden Mitgliedschaften verlängert, aber es kam keine Nachricht. Verlängerungen werden nun langsamer durch Nachfragen gefunden.",
      "putRight": "Mitgliederzeilen von {app}, die nicht mehr zu ihren Mitgliedschaften passten und korrigiert wurden: {n}."
    }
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
      "inApp": "Erstatten Sie diese Zahlung in ihrer App, wo ihre Erstattungen geführt werden."
    }
  }
} as const;
