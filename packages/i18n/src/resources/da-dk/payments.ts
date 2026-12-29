// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "Udestående beløb",
    "paid": "Betalt",
    "paidInFull": "Betalt fuldt ud",
    "copyLink": "Kopiér betalingslink",
    "emailLink": "Send betalingslink på e-mail",
    "record": "Registrér en betaling",
    "revoke": "Tilbagekald",
    "test": "Test",
    "refunded": "Refunderet",
    "linkLine": "Betalingslink lavet {made} · virker til {until}",
    "waitingWith": "Betaling med {way} startet {date} · venter på banken",
    "waitingPlain": "En onlinebetaling startede {date} · venter på banken",
    "recordedBy": "registreret af {name}",
    "online": "Onlinebetaling ({service})",
    "listLabel": "Betalinger på denne post",
    "notice": {
      "draft": "Send fakturaen først. En betaling kan kun registreres på en sendt faktura.",
      "private": "Kunder kan ikke nå denne server, så betalingslinks er slået fra. Du kan stadig registrere betalinger.",
      "noAddress": "Denne server har endnu ingen offentlig adresse, så betalingslinks er slået fra. Angiv den som »Adresse i e-maillinks« under Afsendere. Du kan stadig registrere betalinger.",
      "update": "Denne fakturatabel skal have sin apps opdatering for at tage imod onlinebetalinger.",
      "voided": "Denne faktura er annulleret. Der kan ikke tages imod betaling.",
      "noCurrency": "Denne post har ingen valuta, så der kan ikke registreres en betaling.",
      "unclear": "Beløbet på denne post er ikke nøjagtigt i sin valuta, så der kan ikke registreres en betaling.",
      "notPayable": "Denne post kan ikke tage imod en betaling lige nu."
    },
    "by": {
      "bank-transfer": "via bankoverførsel",
      "cash": "kontant",
      "card": "med kort på vores egen terminal",
      "cheque": "med check",
      "other": "på en anden måde",
      "online": "online"
    },
    "toast": {
      "copied": "Betalingslink kopieret.",
      "replaced": "Et nyt betalingslink erstatter det, der blev lavet {date}.",
      "revoked": "Betalingslink tilbagekaldt. Den gamle adresse virker ikke længere.",
      "recorded": "Betaling på {amount} registreret.",
      "copyFailed": "Betalingslinket er lavet, men denne browser ville ikke kopiere det: {url}",
      "failed": "Det virkede ikke: {message}",
      "emailed": "Betalingslinket er på vej til {to}.",
      "refundRequested": "Refundering af {amount} anmodet.",
      "refundFailed": "Refunderingen af {amount} mislykkedes: {reason}"
    },
    "moreFor": "Mere for {ref}",
    "menu": {
      "refund": "Refundér…"
    },
    "why": {
      "pending": "Denne betaling venter stadig på banken.",
      "full": "Denne betaling er refunderet fuldt ud.",
      "offline": "Denne betalingsmåde kan ikke refunderes online. Refundér kunden selv.",
      "disputed": "Der er gjort indsigelse mod denne betaling. Besvar først indsigelsen i {service}-dashboardet.",
      "notTaken": "Der blev ikke trukket penge for denne betaling."
    },
    "disputed": "Indsigelse",
    "disputeLine": "Indsigelse — besvar den i {service}-dashboardet",
    "disputeNote": "Tabes indsigelsen, går pengene tilbage til kunden. Fakturaen ændres ikke af sig selv.",
    "disputeClosed": "Indsigelsen er lukket. Udfaldet står i {service}-dashboardet.",
    "needsLook": "Skal tjekkes",
    "demoService": "demotjenesten",
    "refund": {
      "dispute": "Indsigelsen tabt — {amount} gik tilbage til kunden",
      "provider": "Refundering af {amount} foretaget i {service}-dashboardet",
      "staff": "Refundering af {amount} foretaget i Adminium",
      "member": "Fortrydelse fra medlemmet: refundering af {amount}",
      "done": "Gennemført",
      "waitingCustomer": "Venter på kunden",
      "failed": "Mislykkedes",
      "failedNext": "Kontakt kunden, og registrér det, I aftaler.",
      "unanswered": "Intet svar",
      "unansweredNext": "Betalingstjenesten svarede aldrig, så refusionen kan være gennemført. Se efter dér først.",
      "cancelled": "Annulleret: intet blev refunderet",
      "requested": "Anmodet",
      "written": "Refundering af {amount}",
      "disputeWon": "Indsigelsen vundet — {amount} kom tilbage",
      "undone": "Fortrudt",
      "by": "Af {person}"
    },
    "partlyRefunded": "Delvist refunderet",
    "disputeWon": "Indsigelsen blev vundet.",
    "disputeLost": "Indsigelsen blev tabt. {amount} gik tilbage til kunden.",
    "disputeLostPlain": "Indsigelsen blev tabt. Pengene gik tilbage til kunden."
  },
  "record": {
    "title": "Registrér en betaling",
    "amount": "Beløb",
    "way": "Betalingsmåde",
    "wayPh": "Vælg en betalingsmåde",
    "ways": {
      "bank-transfer": "Bankoverførsel",
      "cash": "Kontant",
      "card": "Kort på vores egen terminal",
      "cheque": "Check",
      "other": "Andet",
      "till-receipt": "Kassebon"
    },
    "date": "Dato",
    "note": "Note",
    "notePh": "Valgfrit",
    "approval": "Godkendelseskode",
    "approvalHelp": "Op til 12 bogstaver og cifre.",
    "approvalErr": "Kun bogstaver og cifre, op til 12.",
    "last4": "Sidste fire cifre",
    "last4Err": "Indtast kun de sidste fire cifre.",
    "receipt": "Bonnummer",
    "receiptErr": "Indtast nummeret på kassebonen.",
    "cardNumber": "Det ligner et fuldt kortnummer. Skriv aldrig kortnumre her.",
    "amountErr": "Indtast et beløb over nul.",
    "overDue": "Det er mere end de {amount}, der skal betales.",
    "dateErr": "Betalingsdagen kan ikke ligge i fremtiden.",
    "pendingWarn": "En onlinebetaling venter på banken. Registrerer du en til, kan pengene blive taget to gange.",
    "cancel": "Annullér",
    "submit": "Registrér betaling",
    "close": "Luk",
    "failed": "Betalingen blev ikke registreret: {message}"
  },
  "notice": {
    "landed": {
      "title": "Betaling modtaget",
      "body": "{amount} for {label}",
      "bodyWith": "{amount} for {label} med {paidWith}"
    },
    "look": {
      "title": "En betaling skal ses efter",
      "titleTest": "En testbetaling skal ses efter",
      "notRecorded": "Betalt hos {provider}, ikke registreret: {label}",
      "notYet": "Betalt hos {provider}, ikke registreret endnu: {label}",
      "amount": "Betalt hos {provider}, ikke det beløb der blev bedt om: {label}",
      "voided": "Betalt hos {provider} efter den blev annulleret: {label}",
      "mode": "Betalt hos {provider} i den anden tilstand, ikke godtaget: {label}",
      "twice": "Betalt to gange hos {provider}: {label}",
      "missing": "Den registrerede betaling er der ikke længere: {label}",
      "refundOwed": "{amount} skal betales tilbage for {label}, og intet sender det af sig selv. Refundér beløbet, eller betal det på en anden måde.",
      "refundOwedTest": "Refusionen af {amount} for {label} blev ikke gennemført. Det er en testbetaling: Der skal ikke betales penge tilbage.",
      "refundedThere": "Refunderet i {provider}-dashboardet: {amount} på {label}. Registreret.",
      "refundOwedByHand": "{amount} skal betales tilbage for {label}. Beløbet blev ikke betalt online: giv det tilbage selv.",
      "refundLimitTitle": "En refundering blev ikke sendt",
      "refundLimit": "Refunderingen af {amount} for {label} blev ikke sendt. {paid} blev betalt online, og {gone} af det er allerede givet tilbage, i hånden eller på en anden måde. Højst {fits} kan stadig gives tilbage. Refundér det beløb, eller markér det som tjekket.",
      "refundLimitNone": "Refunderingen af {amount} for {label} blev ikke sendt. {paid} blev betalt online, og {gone} af det er allerede givet tilbage, i hånden eller på en anden måde. Mere kan ikke gives tilbage. Se efter, om kunden har pengene, og markér det som tjekket.",
      "refundLook": "{label} blev annulleret og er siden ændret eller slettet. {amount} var betalt online, og intet er sendt tilbage. Se, om beløbet stadig skyldes: refundér det, eller markér betalingen som tjekket.",
      "refundUnanswered": "Refunderingen af {amount} for {label} blev sendt til {provider}, og der kom intet svar. Den kan være gennemført. Se efter dér først: har kunden fået pengene, så markér betalingen som tjekket. Hvis ikke, så refundér beløbet.",
      "refundOwedBy": "{amount} skal betales tilbage for {label} senest {date}, og intet sender det af sig selv. Refundér beløbet, eller betal det på en anden måde.",
      "owedDisputed": "{amount} skal betales tilbage for {label}. Der er gjort indsigelse mod betalingen: betal ikke beløbet på en anden måde. Besvar indsigelsen: vindes den, sender Adminium selv pengene. Eller acceptér den hos {provider}: så giver banken pengene tilbage, og der skyldes ikke mere.",
      "owedDisputedBy": "{amount} skal betales tilbage for {label} senest {date}. Der er gjort indsigelse mod betalingen: betal ikke beløbet på en anden måde. Besvar indsigelsen: vindes den, sender Adminium selv pengene. Eller acceptér den hos {provider}: så giver banken pengene tilbage, og der skyldes ikke mere.",
      "owedDisputedTest": "Refusionen af {amount} for {label} venter på, at en indsigelse afgøres. Det er en testbetaling: Der skal ikke betales penge tilbage.",
      "owedThenDisputed": "{amount} skal betales tilbage for {label}, og der er gjort indsigelse mod betalingen. Betal ikke beløbet på en anden måde, mens indsigelsen er åben. Vindes den, får du besked igen. Tabes den, giver banken pengene tilbage, og der skyldes ikke mere.",
      "owedDueTitle": "En refundering skal snart betales",
      "owedDue": "{amount} for {label} skal betales tilbage senest {date}, og indsigelsen mod betalingen er stadig åben. Betal ikke beløbet på en anden måde: besvar indsigelsen, eller acceptér den hos {provider}, så giver banken pengene tilbage.",
      "owedLongTitle": "En indsigelse er stadig åben",
      "owedLong": "{amount} skal stadig betales tilbage for {label}, og indsigelsen har været åben i {days} dage. Se hos {provider}, hvordan den står. Er den vundet, så refundér beløbet dér. Er den tabt, har banken givet pengene tilbage, og der skyldes ikke mere.",
      "paidTwiceTitle": "En refundering er måske betalt to gange",
      "paidTwice": "Refusionen af {amount} for {label} blev markeret som tjekket, og derefter blev indsigelsen tabt: banken gav også kunden {back}. Har du betalt refusionen på en anden måde, er begge betalt. Bed kunden om at sende det ene beløb tilbage.",
      "paidTwiceTest": "Refusionen af {amount} for {label} blev markeret som tjekket, og derefter blev indsigelsen tabt. Det er en testbetaling: Der er ikke betalt penge."
    },
    "key": {
      "title": "{provider} afviste nøglen",
      "body": "Betalinger er sat på pause, indtil en nøgle, der virker, er gemt."
    },
    "webhook": {
      "title": "Webhooken hos {provider} er tavs",
      "body": "Ingen hændelse siden {date}. Betalinger findes ved at spørge, langsommere.",
      "bodyNever": "Der er ikke kommet nogen live-hændelse endnu. Betalinger findes ved at spørge, langsommere."
    },
    "reads": {
      "title": "Adminium spørger {provider} sjældnere",
      "body": "Halvdelen af de opslag, {provider} tillader denne måned, er brugt."
    },
    "keysRemoved": {
      "title": "Nøglerne til {provider} blev fjernet",
      "body": "Af {by}. Ingen betaling starter med {provider}, før nye nøgler er gemt."
    },
    "redirect": {
      "account": "En betalingsnøgle hører nu til en anden konto",
      "bank": "Bankoplysningerne til bankoverførsler er ændret",
      "payAddress": "Betalingsadressen er ændret",
      "body": "Før {from} · nu {to} · af {by}",
      "byTo": "Nu {to} · af {by}",
      "byOnly": "Af {by}"
    },
    "refundFailed": {
      "title": "Refusion mislykkedes",
      "titleTest": "Testrefusion mislykkedes",
      "body": "{amount} til {paidWith}",
      "bodyUnanswered": "{amount} til {paidWith}. Betalingstjenesten svarede aldrig, så refusionen kan være gennemført. Se efter dér først."
    },
    "dispute": {
      "title": "Indsigelse åbnet",
      "titleTest": "Testindsigelse åbnet",
      "body": "{label} · svar senest {date}",
      "bodyNoDate": "{label} · besvar den i {provider}-dashboardet",
      "lostTitle": "Indsigelsen tabt",
      "lostTitleTest": "Testindsigelsen tabt",
      "lostBody": "{label} · {amount} gik tilbage til kunden"
    },
    "appPayablesChanged": {
      "title": "{app} er slået fra for betalinger",
      "body": "Opdateringen har ændret, hvordan betalinger modtages. Se den i Betalinger, og slå den til igen."
    },
    "appRecordByWider": {
      "title": "Flere kan registrere betalinger i {app}",
      "body": "Opdateringen har ændret, hvem der må registrere en betaling manuelt. Onlinebetalinger fortsætter som før. Se, hvem der har hvilken rolle, hvis færre skal kunne gøre det."
    },
    "appMembershipsChanged": {
      "title": "Medlemskaber i {app} er slået fra",
      "body": "Opdateringen har ændret, hvordan medlemskaberne føres. Se dem i Betalinger, og slå dem til igen."
    },
    "cardTesting": {
      "title": "Betalinger fra dine apps er sat på pause",
      "body": "Kort blev afvist fra {count} forskellige adresser inden for en time. Det ligner, at nogen tester stjålne kort. Betalinger, der startes fra dine apps' egne skærme, er sat på pause i en time; betalingslinks, du sender, virker stadig. Du kan genoptage dem i Betalinger."
    },
    "autoRefund": {
      "title": "Refunderet automatisk",
      "titleTest": "Testbetaling refunderet automatisk",
      "body": "{amount} for {label} efter den gratis annullering i {app}"
    },
    "memberships": {
      "title": "Medlemskaber skal ses efter",
      "looks": "Medlemskaber i {app}, der skal ses efter: {n}.",
      "prices": "Medlemskaber i {app} med en pris sat hos {provider}, ikke en af appens planer: {n}.",
      "pastDue": "Forfaldne medlemskaber i {app}: {n}.",
      "stuck": "Hændelser om medlemskaber, der ikke kunne afregnes: {n}.",
      "chargedAfter": "Medlemskaber i {app}, som PayPal blev ved med at opkræve efter opsigelsen: {n}. De er nu endeligt opsagt, og intet er refunderet. Se Betalinger → Medlemskaber, og betal det tilbage, der er opkrævet efter hver opsigelse.",
      "selfDeleted": "Medlemskaber i {app}, der stadig opkræves, selv om den, der betaler, selv har slettet sine oplysninger: {n}. Personen kan ikke længere logge ind og opsige. Intet er opsagt eller refunderet. Se Betalinger → Medlemskaber, opsig hvert af dem, og betal det tilbage, der er opkrævet siden.",
      "refundOwedTitle": "Der skyldes en refundering",
      "refundOwed": "Et medlem af {app} har fortrudt, og betalingstjenesten gav ikke {amount} tilbage. Betal beløbet på en anden måde, f.eks. ved bankoverførsel, senest {date}.",
      "refundOwedEnded": "Et medlemskab af {app} blev afsluttet med en refusion, og betalingstjenesten gav ikke {amount} tilbage. Refundér igen senere under Betalinger, eller betal beløbet på en anden måde.",
      "noticeOwed": "Et medlemskab af {app} sluttede efter opsigelse med varsel, og betalingstjenesten gav ikke {amount} tilbage for tiden derefter. Betal beløbet på en anden måde, f.eks. ved bankoverførsel, senest {date}.",
      "noticeByHand": "Et medlemskab af {app} sluttede efter opsigelse med varsel. {amount} blev taget manuelt for tiden derefter: giv beløbet tilbage på samme måde, senest {date}.",
      "refusedOwed": "En person, som {app} ikke længere lukker ind, betalte for et medlemskab, og betalingstjenesten gav ikke {amount} tilbage. Betal beløbet på en anden måde, f.eks. ved bankoverførsel, senest {date}.",
      "turnedAwayTitle": "Et medlemskab blev afvist",
      "turnedAway": "En person, som {app} ikke længere lukker ind, betalte for et medlemskab. Det blev ikke åbnet, og beløbet går tilbage af sig selv.",
      "turnedAwayBefore": "Et medlemskab af {app} blev stoppet før den første betaling, fordi medlemmet ikke længere lukkes ind. Der blev intet opkrævet.",
      "noticeSumTitle": "En lovet refusion er ændret",
      "noticeSum": "Et medlem af {app} har opsagt med varsel og fik at vide, at {before} går tilbage den {date}. Efter en refusion siden da er det {amount}. Medlemmet har fået besked.",
      "pauseFeeOwed": "En pause hos {app} blev taget tilbage, før den begyndte, og betalingstjenesten gav ikke gebyret på {amount} tilbage. Betal det på en anden måde, f.eks. ved bankoverførsel.",
      "pauseFeeByHand": "En pause hos {app} blev taget tilbage, før den begyndte. Gebyret på {amount} blev taget manuelt: giv det tilbage på samme måde.",
      "endedTalking": "Et medlemskab er afsluttet her, men dets abonnement hos {provider} sender stadig nyt. Tjek, at {provider} er holdt op med at trække betaling.",
      "silent": "Medlemskaber blev fornyet hos {provider}, men der kom ingen besked. Fornyelser findes nu ved at spørge, langsommere.",
      "putRight": "Medlemsrækker i {app}, der ikke længere svarede til deres medlemskaber, nu rettet: {n}.",
      "cancelForm": "En opsigelse via opsigelsesformularen i {app} passede ikke af sig selv til noget medlemskab. Slå {name} ({address}) op, og tjek med medlemmet på den registrerede adresse, før du handler.",
      "cancelFormSerious": "{name} ({address}) har opsagt sit medlemskab af {app} af væsentlig grund: “{reason}”. Det ophører den {ends}, medmindre du accepterer grunden og afslutter det før. Tjek med medlemmet på den registrerede adresse, og afgør det så under Betalinger → Medlemskaber: medlemmet får din afgørelse pr. e-mail.",
      "cancelFormSeriousWaiting": "En opsigelse af {app} af en væsentlig grund venter på ejerens afgørelse.",
      "cancelLetterSerious": "En opsigelse af {app} af væsentlig grund, modtaget pr. brev eller e-mail, venter på din afgørelse under Betalinger → Medlemskaber.",
      "turnedAwayTest": "Et testmedlemskab i {app} blev stoppet, fordi medlemmet ikke længere lukkes ind. Der er ikke betalt penge.",
      "noticeSumTest": "Et medlem med et testmedlemskab i {app} sagde op og fik at vide, at {before} går tilbage den {date}. Efter en testrefusion siden da er det {amount}. Der går ingen rigtige penge tilbage.",
      "withdrewByHand": "Et medlem af {app} har fortrudt. {amount} af det, der blev betalt manuelt, går tilbage: giv beløbet tilbage på samme måde senest {date}, minus det, du allerede har givet tilbage.",
      "owedUnsentBy": "Et medlem af {app} har {amount} til gode senest {date}. Adminium har ikke sendt beløbet af sig selv, for noget af det kan allerede være givet tilbage. Se først i betalingstjenesten, og refunder så det, der mangler, eller betal det på en anden måde.",
      "owedUnsent": "Et medlem af {app} har {amount} til gode. Adminium har ikke sendt beløbet af sig selv, for noget af det kan allerede være givet tilbage. Se først i betalingstjenesten, og refunder så det, der mangler, eller betal det på en anden måde.",
      "everyEndedTitle": "Alle medlemskaber slutter",
      "everyEnded": "{app}: hvert medlemskab slutter ved udgangen af sin betalte periode. Medlemskaber: {n}.",
      "everyEndedUntil": "{app}: hvert medlemskab slutter ved udgangen af sin betalte periode. Medlemskaber: {n}. Kan fortrydes indtil {date}.",
      "everyUndoneTitle": "Medlemskaber fornyes igen",
      "everyUndone": "{app}: afslutningen af alle medlemskaber er fortrudt. Medlemskaber, der fornyes som før: {n}.",
      "everyUndoneExcept": "{app}: afslutningen af alle medlemskaber er fortrudt. Medlemskaber, der fornyes som før: {n}. Ophører stadig: opsagt af medlemmet: {own}; afsluttet hos betalingstjenesten: {atOnce}; betalte dage udløbet: {over}.",
      "everyStoppedTitle": "Nogle medlemskaber mangler",
      "everyStopped": "{app}: afslutningen af alle medlemskaber er standset efter flere forsøg. Medlemskaber, der stadig skal afsluttes: {n}. \"Prøv igen\" i Studio under Betalinger fortsætter med dem.",
      "everyUndoStopped": "{app}: fortrydelsen af afslutningen er standset efter flere forsøg. Medlemskaber, der endnu ikke er fortrudt: {n}. \"Prøv igen\" i Studio under Betalinger fortsætter med dem."
    },
    "serviceSaid": "Betalingstjenesten svarede: “{said}”"
  },
  "refund": {
    "step1": "Trin 1 af 2",
    "step2": "Trin 2 af 2",
    "title": "Refundér en betaling",
    "close": "Luk",
    "amount": "Beløb",
    "full": "Fuld",
    "part": "Delvis",
    "upTo": "Op til {amount} kan refunderes",
    "reason": "Årsag",
    "reasons": {
      "requested_by_customer": "Kunden har bedt om det",
      "duplicate": "Dublet",
      "fraudulent": "Svindel",
      "other": "Andet"
    },
    "note": "Note",
    "notePh": "Valgfri",
    "goesBack": "Går tilbage til {paidWith}. Normalt 5–10 dage.",
    "goesBackPlain": "Går tilbage samme vej, som der blev betalt. Normalt 5–10 dage.",
    "cancel": "Annullér",
    "continue": "Fortsæt",
    "question": "Refundér {amount} til {paidWith}?",
    "questionPlain": "Refundér {amount}?",
    "cantUndo": "Det kan ikke fortrydes.",
    "back": "Tilbage",
    "submit": "Refundér",
    "failed": "Der blev ikke anmodet om refunderingen: {message}",
    "lost": "Der kom intet svar. Tryk på Refundér igen: Det beder om den samme refusion, aldrig en ny.",
    "refusal": {
      "inApp": "Refundér denne betaling i dens app, hvor dens refunderinger føres.",
      "owedGiven": "Denne refundering er allerede givet eller er på vej. Der skyldes ikke mere.",
      "overLimit": "{paid} blev betalt online, og {gone} af det er allerede givet tilbage, i hånden eller på en anden måde. Højst {fits} kan stadig gives tilbage. Intet blev sendt.",
      "overLimitNone": "{paid} blev betalt online, og {gone} af det er allerede givet tilbage, i hånden eller på en anden måde. Mere kan ikke gives tilbage. Intet blev sendt.",
      "changed": "Der er i mellemtiden lavet en anden refundering af denne betaling. Se, hvad der er tilbage, før du refunderer mere."
    },
    "given": "Allerede refunderet: {amount} den {day}"
  },
  "member": {
    "action": {
      "cancel": "Opsig ved periodens slutning",
      "cancelNow": "Opsig nu",
      "change": "Skift plan ved fornyelse",
      "desk": "Tag imod en betaling i skranken",
      "endTrial": "Afslut denne prøveperiode før tid",
      "movePrice": "Flyt til planens nye pris",
      "pause": "Sæt på pause",
      "refund": "Refundér en periode",
      "resume": "Genoptag",
      "undoCancel": "Fortryd opsigelsen",
      "undoPause": "Fortryd pausen",
      "upgrade": "Opgrader nu",
      "recordCancel": "Registrér en opsigelse pr. brev eller e-mail"
    },
    "back": "Tilbage",
    "cancel": {
      "body": "Medlemskabet slutter {date}. Medlemmet har adgang indtil {last} og får en e-mail.",
      "bodyPlain": "Medlemskabet slutter ved udgangen af den periode, medlemmet har betalt for. Medlemmet får en e-mail.",
      "done": "Medlemskabet slutter {date}.",
      "donePlain": "Medlemskabet slutter ved udgangen af sin periode.",
      "submit": "Opsig ved slutningen"
    },
    "cancelNow": {
      "accessEnds": "Adgangen ophører nu.",
      "amount": "Beløb",
      "amountErr": "Angiv et beløb over nul og højst {amount}.",
      "done": "Medlemskabet er afsluttet.",
      "doneOwed": "Medlemskabet er afsluttet. Medlemmet har en refusion på {amount} til gode: betalingstjenesten udbetalte den ikke.",
      "doneNothingLeft": "Medlemskabet er afsluttet. Intet mere blev refunderet: det betalte er allerede givet tilbage.",
      "doneRefund": "Medlemskabet er afsluttet. {amount} er på vej tilbage.",
      "keep": "Behold medlemskabet",
      "nothingOnline": "Der er ikke betalt noget online for den igangværende periode, så intet refunderes her.",
      "of": "af {amount} betalt for denne periode",
      "question": "Afslut dette medlemskab nu? Intet refunderes.",
      "questionRefund": "Afslut dette medlemskab nu og refundér {amount}?",
      "refund": "Refundér den ubrugte del",
      "title": "Opsig dette medlemskab nu",
      "doneDisputed": "Medlemskabet er afsluttet. Der skyldes en refusion på {amount}, og der er gjort indsigelse mod betalingen. Betal den ikke på en anden måde: vindes indsigelsen, sender Adminium selv pengene.",
      "doneWithdrew": "Medlemmet fortrød i samme øjeblik. Fortrydelsen afgør, hvad der går tilbage.",
      "doneWithdrewRefund": "Medlemmet fortrød i samme øjeblik. Fortrydelsen giver {amount} tilbage, og der lægges ikke noget til."
    },
    "cantUndo": "Det kan ikke fortrydes.",
    "change": {
      "done": "Skiftet til {plan} er booket.",
      "note": "Den nye plan starter ved fornyelsen {date}, dyrere eller billigere. Kun “Flyt til planens nye pris” venter 30 dage efter en e-mail.",
      "notePlain": "Den nye plan starter ved næste fornyelse, dyrere eller billigere. Kun “Flyt til planens nye pris” venter 30 dage efter en e-mail.",
      "plan": "Plan",
      "submit": "Book skiftet",
      "title": "Skift plan ved fornyelse",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "Nu på {plan} · {price}.",
      "nowPlain": "Nu på {plan}.",
      "choose": "Vælg en plan"
    },
    "close": "Luk",
    "continue": "Fortsæt",
    "desk": {
      "amount": "Beløb",
      "bank": "Bankoverførsel",
      "bankHint": "Modtaget på jeres konto",
      "card": "Kortterminal",
      "cardHint": "Jeres egen kortterminal",
      "cash": "Kontanter",
      "till": "Kassebon",
      "tillHint": "Betalt ved jeres egen kasse: bonnummeret er nødvendigt",
      "cashHint": "Talt op i skranken",
      "done": "{amount} registreret · Skranke · {way}",
      "fixed": "fastsat af planen",
      "reference": "Reference",
      "receipt": "Bonnummer",
      "submit": "Registrér {amount}",
      "title": "Tag imod en betaling i skranken",
      "way": "Betalingsmåde"
    },
    "dismiss": "Annuller",
    "endTrial": {
      "done": "Prøveperioden slutter {date}.",
      "helper": "Mindst 3 dage fra i dag.",
      "mail": "Medlemmet får en e-mail med et link til at beholde medlemskabet.",
      "on": "Prøveperioden slutter",
      "submit": "Afslut prøveperioden {date}",
      "submitPlain": "Afslut prøveperioden",
      "title": "Afslut denne prøveperiode før tid",
      "tooSoon": "Vælg en dag mindst 3 dage fra i dag."
    },
    "endedOn": "Afsluttet {date}",
    "ends": "Slutter {date}: adgang indtil {last}.",
    "endsPlain": "Slutter ved udgangen af sin periode.",
    "error": {
      "failed": "Det virkede ikke: {message}",
      "notNow": "Det kan ikke gøres ved dette medlemskab lige nu. Se efter igen.",
      "notSupported": "Denne betalingstjeneste kan ikke gøre det.",
      "notUpgrade": "Den plan er ikke en opgradering.",
      "needsMember": "Medlemmet skal godkende dette hos betalingstjenesten. Bed medlemmet om at skifte plan på sin medlemsside.",
      "plan": "Den plan findes ikke.",
      "samePlan": "Medlemmet har allerede denne plan.",
      "samePrice": "Medlemmet betaler allerede denne pris.",
      "serviceAway": "Betalingstjenesten svarede ikke. Intet er ændret. Prøv igen senere.",
      "serviceRefused": "Betalingstjenesten afviste det, og intet er ændret. Den svarede: “{reason}”"
    },
    "kind": {
      "difference": "Opgraderingsdifference",
      "fee": "Indmeldelsesgebyr",
      "period": "Periode",
      "trial": "Prøvekreditter"
    },
    "label": "Medlemskab",
    "lapsed": "Fornyelsen mislykkedes, og betalingstjenesten gav op. Medlemmet kan komme tilbage ved at betale.",
    "look": {
      "amount": "En periode blev opkrævet et andet beløb end den pris, dette medlemskab beholder.",
      "chargedAfter": "PayPal blev ved med at opkræve, efter at medlemmet havde opsagt. Medlemskabet er nu endeligt opsagt. Betal det tilbage, der er opkrævet efter opsigelsen.",
      "selfDeleted": "Den, der betaler, har selv slettet sine oplysninger, og betalingstjenesten blev ved med at opkræve. Personen kan ikke længere logge ind og opsige. Opsig medlemskabet, og betal det tilbage, der er opkrævet siden den dag: Dagen står i aktivitetsloggen. Adminium har hverken opsagt eller refunderet noget.",
      "binding": "Abonnementet hos betalingstjenesten er ikke det, dette medlemskab blev tegnet med. Medlemmet har ingen adgang, før nogen har set på det.",
      "discounted": "Der gælder en rabat hos betalingstjenesten. Medlemmet har ingen adgang, før nogen har set på det.",
      "foreign": "Abonnementet blev ændret hos betalingstjenesten på en måde, Adminium aldrig gør. Medlemmet har ingen adgang, før nogen har set på det.",
      "mapping": "Appens medlemskaber kunne ikke læses.",
      "noMoney": "En periode er markeret som betalt hos betalingstjenesten uden en betaling bag.",
      "other": "Noget ved dette medlemskab skal ses efter.",
      "periodCount": "Denne plan har et fast antal betalinger, og medlemmet har skiftet plan undervejs. Adminium kan ikke se, hvor mange der er betalt på denne plan, og har derfor ikke afsluttet medlemskabet. Tæl dem, og opsig det, når den sidste er betalt.",
      "price": "Betalingstjenesten opkræver en anden pris end den, dette medlemskab beholder.",
      "second": "Der blev fundet et andet abonnement for dette medlemskab hos betalingstjenesten: Det blev opsagt, og det trukne beløb refunderet."
    },
    "more": "Mere",
    "movePrice": {
      "body": "Den nye pris gælder fra medlemmets første fornyelse mindst 30 dage efter dagens e-mail.",
      "done": "Medlemmet flyttes til planens nye pris.",
      "note": "Medlemmet får i dag en e-mail med et link til at opsige. Hos PayPal godkender de det hos PayPal; indtil da beholder de deres pris.",
      "submit": "Flyt til den nye pris",
      "offered": "Den nye pris er tilbudt. Den gælder først, når medlemmet accepterer.",
      "bodyConsent": "En højere pris tilbydes: den starter ved medlemmets første fornyelse mindst 30 dage efter dagens e-mail, og kun hvis medlemmet accepterer. En lavere kræver intet ja.",
      "noteConsent": "Medlemmet får en e-mail i dag og accepterer, når det er logget ind. Den, der aldrig accepterer, beholder sin pris."
    },
    "nextPlan": "{plan} fra {date}, booket",
    "nextPlanPlain": "{plan} fra næste fornyelse, booket",
    "noPeriods": "Ingen perioder endnu.",
    "notice": {
      "signup": "En tilmeldingsside er åben. Der opkræves intet, før medlemmet gør den færdig.",
      "signupUntil": "En tilmeldingsside er åben til {date}. Der opkræves intet, før medlemmet gør den færdig.",
      "request": "En opsigelse af væsentlig grund venter på en ejers afgørelse under Betalinger → Medlemskaber. Den almindelige afslutning gælder indtil da."
    },
    "paidThrough": "Betalt til {date}",
    "pastDue": "Fornyelsen {date} mislykkedes. Reglen for mislykkede fornyelser afgør, hvor længe medlemmet har adgang.",
    "pastDuePlain": "Den seneste fornyelse mislykkedes. Reglen for mislykkede fornyelser afgør, hvor længe medlemmet har adgang.",
    "pause": {
      "body": "Medlemmet har adgang indtil {last}. Fra {from} opkræves intet, før du genoptager. Genoptagelse starter en ny betalt periode den dag.",
      "bodyPlain": "Fra udgangen af den betalte periode opkræves intet, før du genoptager. Genoptagelse starter en ny betalt periode den dag.",
      "done": "Medlemskabet holder pause fra {date}.",
      "donePlain": "Medlemskabet holder pause fra udgangen af sin periode.",
      "note": "Pausen starter ved udgangen af den periode, medlemmet har betalt for. Medlemmet får en e-mail.",
      "submit": "Sæt på pause fra {date}",
      "title": "Sæt dette medlemskab på pause"
    },
    "pausedSince": "På pause siden {date}",
    "pausesFrom": "Sættes på pause fra {date}. Der opkræves intet, før nogen genoptager.",
    "pausesUntil": "På pause fra {date} til {until} efter medlemmets ønske. Fortsætter af sig selv.",
    "periods": "Perioder",
    "periodsLabel": "Dette medlemskabs perioder",
    "priceMove": "Flyttes til planens nye pris fra {date}",
    "quantity": "{count} pladser",
    "record": "Adminiums registrering",
    "refund": {
      "ends": "Refunderes hele perioden, slutter den: hold fra den tages tilbage.",
      "which": "Hvilken periode"
    },
    "rehearse": {
      "band": "Testmedlemskab — kun du kan se det",
      "cancels": "Opsig hos betalingstjenesten",
      "cancelsLine": "Som om medlemmet opsagde der: medlemskabet slutter ved udgangen af sin periode.",
      "dispute": "Åbn en indsigelse mod den seneste betaling",
      "disputeLine": "En testindsigelse åbnes mod den senest betalte periode.",
      "done": "Udført: {step}. Medlemspanelet viser den nye tilstand.",
      "endTrial": "Afslut prøveperioden nu",
      "endTrialLine": "Prøveperioden slutter nu, som dens sidste dag ville afslutte den.",
      "fails": "Lad næste fornyelse mislykkes",
      "failsLine": "Testkortet afvises; reglen for mislykkede fornyelser træder i kraft.",
      "givesUp": "Få betalingstjenesten til at give op",
      "givesUpLine": "Tjenesten holder op med at prøve den mislykkede fornyelse igen; medlemskabet bortfalder.",
      "label": "Testpanel",
      "live": "Prøvekørsel kræver testtilstand. Dine rigtige medlemmer berøres aldrig.",
      "next": "Gå til næste fornyelse",
      "nextLine": "Fornyelsen er betalt; en ny periode starter.",
      "nextLinkLine": "Den næste betalingslink-periode skrives som forfalden nu.",
      "pay": "Betal det mislykkede",
      "payLine": "Medlemmet betaler den mislykkede fornyelse med et testkort, der virker.",
      "sample": "Eksempelmedlem",
      "title": "Prøvekør"
    },
    "renews": "Fornyes {date} · {amount} · {way}",
    "renewsLink": "Fornyes via betalingslink · {amount} · perioden fra {date}",
    "resume": {
      "body": "En ny betalt periode starter i dag. Medlemmet får en e-mail.",
      "done": "Medlemskabet kører igen.",
      "title": "Genoptag dette medlemskab"
    },
    "row": {
      "disputed": "Åben indsigelse: beslut, når den lukkes",
      "due": "Forfalder fra {date}",
      "failed": "Fornyelsen mislykkedes",
      "failedWhy": "Fornyelsen mislykkedes: {message}",
      "disputedOn": "Indsigelse åbnet {date}: beslut, når den lukkes"
    },
    "state": {
      "disputed": "Indsigelse",
      "due": "Forfalden",
      "failed": "Mislykket",
      "open": "I gang",
      "paid": "Betalt",
      "refunded": "Refunderet",
      "void": "Ugyldig"
    },
    "status": {
      "current": "Aktiv",
      "ended": "Afsluttet",
      "ending": "Slutter",
      "firstPayment": "Venter på første betaling",
      "scheduled": "Starter senere",
      "lapsed": "Bortfaldet",
      "pastDue": "Forfalden",
      "paused": "På pause",
      "pausing": "Pause booket",
      "signupClosed": "Tilmelding lukket",
      "signupOpen": "Tilmelding åben",
      "trial": "Prøveperiode"
    },
    "step1": "Trin 1 af 2",
    "step2": "Trin 2 af 2",
    "test": "Test",
    "testBand": "Testmedlemskab — kun eksempeldata",
    "trialCard": "Prøveperioden slutter {date} · første opkrævning {amount} · {way}",
    "startsOn": "Starter {date} · første betaling {amount} · intet opkræves eller åbnes før",
    "trialNoCard": "Prøveperioden slutter {date} · intet kort endnu",
    "undoCancel": {
      "body": "Medlemskabet fornyes {date} som før.",
      "bodyPlain": "Medlemskabet fornyes som før.",
      "done": "Opsigelsen er fortrudt."
    },
    "undoPause": {
      "body": "Pausen booket fra {date} fortrydes. Medlemskabet fornyes som før.",
      "done": "Pausen er fortrudt."
    },
    "way": {
      "desk": "Skranke",
      "link": "Betalingslink",
      "online": "Online · {service}",
      "trial": "Intet kort"
    },
    "every": {
      "day": "{count, plural, one {dag} other {# dage}}",
      "week": "{count, plural, one {uge} other {# uger}}",
      "month": "{count, plural, one {måned} other {# måneder}}",
      "year": "{count, plural, one {år} other {# år}}"
    },
    "graceEnds": "Henstanden slutter {date}: medlemmet har adgang indtil da.",
    "upgrade": {
      "title": "Opgrader nu",
      "submit": "Opgrader nu",
      "dueNow": "Forfalder nu",
      "until": "for dagene til {date}",
      "then": "Derefter hver periode",
      "note": "Det, der forfalder nu, er en periode for sig, betalt i skranken eller via betalingslink. Medlemmet skifter til den nye plan, når den er betalt.",
      "done": "Opgraderingen til {plan} er lavet. Medlemmet skifter, når det forfaldne er betalt."
    },
    "letter": {
      "title": "Registrér en opsigelse pr. brev eller e-mail",
      "day": "Modtaget den",
      "late": "Den kan ikke være modtaget senere end nu.",
      "time": "Kl.",
      "kind": "Type af opsigelse",
      "ordinary": "Almindelig",
      "ordinaryHint": "Ved udgangen af den periode, der løb, da den blev modtaget, eller af bindingsperioden.",
      "extraordinary": "Af væsentlig grund",
      "extraordinaryHint": "Den almindelige afslutning sættes med det samme; en ejer afgør grunden.",
      "reason": "Grunden, som medlemmet angav den",
      "reasonHelp": "Kun ejerne læser den. Skriv aldrig en sygdom, medlemmet ikke selv har nævnt.",
      "reasonMissing": "Angiv grunden.",
      "endsOn": "Ønsket ophør",
      "endsOnHelp": "Lad stå tomt for det tidligst mulige.",
      "mail": "Medlemmet får en kvittering pr. e-mail med tidspunktet for modtagelsen og hvornår medlemskabet ophører.",
      "submit": "Registrér opsigelsen",
      "doneSerious": "Registreret. Den almindelige afslutning er sat, og en ejer afgør den væsentlige grund.",
      "donePlain": "Opsigelsen er registreret.",
      "done": "Opsigelsen er registreret: medlemskabet ophører {date}."
    },
    "cancelledForm": "Opsagt via opsigelsessiden uden at logge ind den {date}. Medlemmet får en e-mail 3 dage før ophør.",
    "cancelledLetter": "Opsagt pr. brev eller e-mail modtaget den {date}.",
    "cancelledMember": "Opsagt af medlemmet den {date}.",
    "offer": {
      "waiting": "Ny pris {amount} tilbudt fra {date}: medlemmet har ikke accepteret endnu og beholder {previous} indtil da.",
      "accepted": "Medlemmet accepterede den nye pris {amount} den {date}."
    },
    "serviceSaid": "Betalingstjenesten svarede: “{reason}”"
  }
} as const;
