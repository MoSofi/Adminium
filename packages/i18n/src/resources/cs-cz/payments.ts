// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "Zbývá zaplatit",
    "paid": "Zaplaceno",
    "paidInFull": "Zaplaceno v plné výši",
    "copyLink": "Kopírovat platební odkaz",
    "emailLink": "Poslat platební odkaz e-mailem",
    "record": "Zaznamenat platbu",
    "revoke": "Zrušit",
    "test": "Test",
    "refunded": "Vráceno",
    "linkLine": "Platební odkaz vytvořen {made} · platí do {until}",
    "waitingWith": "Platba (způsob: {way}) zahájena {date} · čeká na banku",
    "waitingPlain": "Online platba zahájena {date} · čeká na banku",
    "recordedBy": "zaznamenal(a) {name}",
    "online": "Online platba ({service})",
    "listLabel": "Platby k tomuto záznamu",
    "notice": {
      "draft": "Nejdřív fakturu odešlete. Platbu lze zaznamenat jen k odeslané faktuře.",
      "private": "Zákazníci se k tomuto serveru nedostanou, proto jsou platební odkazy vypnuté. Platby můžete dál zaznamenávat.",
      "noAddress": "Tento server zatím nemá veřejnou adresu, proto jsou platební odkazy vypnuté. Nastavte ji jako „Adresa v odkazech v e-mailech“ v části Odesílatelé. Platby můžete dál zaznamenávat.",
      "update": "Tato tabulka faktur potřebuje aktualizaci své aplikace, aby přijímala online platby.",
      "voided": "Tato faktura byla stornována. Žádnou platbu nelze přijmout.",
      "noCurrency": "Tento záznam nemá měnu, proto nelze zaznamenat žádnou platbu.",
      "unclear": "Částka tohoto záznamu není ve své měně přesná, proto nelze zaznamenat žádnou platbu.",
      "notPayable": "Tento záznam teď nemůže přijmout platbu."
    },
    "by": {
      "bank-transfer": "bankovním převodem",
      "cash": "v hotovosti",
      "card": "kartou na vlastním terminálu",
      "cheque": "šekem",
      "other": "jiným způsobem",
      "online": "online"
    },
    "toast": {
      "copied": "Platební odkaz zkopírován.",
      "replaced": "Nový platební odkaz nahrazuje ten vytvořený {date}.",
      "revoked": "Platební odkaz zrušen. Stará adresa už nefunguje.",
      "recorded": "Platba {amount} zaznamenána.",
      "copyFailed": "Platební odkaz je vytvořen, ale tento prohlížeč ho nezkopíroval: {url}",
      "failed": "To se nepovedlo: {message}",
      "emailed": "Platební odkaz je na cestě na {to}.",
      "refundRequested": "Vrácení {amount} vyžádáno.",
      "refundFailed": "Vrácení {amount} se nezdařilo: {reason}"
    },
    "moreFor": "Další k {ref}",
    "menu": {
      "refund": "Vrátit peníze…"
    },
    "why": {
      "pending": "Tato platba stále čeká na banku.",
      "full": "Tato platba je vrácena celá.",
      "offline": "Tento způsob platby nelze vrátit online. Vraťte zákazníkovi peníze sami.",
      "disputed": "K této platbě je otevřen spor. Nejdřív na spor odpovězte v ovládacím panelu {service}.",
      "notTaken": "Za tuto platbu nebyly strženy žádné peníze."
    },
    "disputed": "Spor",
    "disputeLine": "Spor — odpovězte v ovládacím panelu {service}",
    "disputeNote": "Pokud se spor prohraje, peníze se vrátí zákazníkovi. Faktura se tím sama nezmění.",
    "disputeClosed": "Spor je uzavřen. Jeho výsledek najdete v ovládacím panelu {service}.",
    "needsLook": "Ke kontrole",
    "demoService": "ukázková služba",
    "refund": {
      "dispute": "Spor prohrán — {amount} se vrátilo zákazníkovi",
      "provider": "Vrácení {amount} provedené v ovládacím panelu {service}",
      "staff": "Vrácení {amount} provedené v aplikaci Adminium",
      "member": "Odstoupení člena: vrácení {amount}",
      "done": "Hotovo",
      "waitingCustomer": "Čeká na zákazníka",
      "failed": "Nezdařilo se",
      "failedNext": "Spojte se se zákazníkem a zaznamenejte, na čem se dohodnete.",
      "unanswered": "Bez odpovědi",
      "unansweredNext": "Platební služba neodpověděla, takže peníze už mohly být vráceny. Nejdřív se podívejte tam.",
      "cancelled": "Zrušeno: nic nebylo vráceno",
      "requested": "Vyžádáno",
      "written": "Vrácení {amount}",
      "disputeWon": "Spor vyhrán — {amount} se vrátilo",
      "undone": "Vráceno zpět",
      "by": "Provedl(a): {person}"
    },
    "partlyRefunded": "Částečně vráceno",
    "disputeWon": "Spor byl vyhrán.",
    "disputeLost": "Spor byl prohrán. {amount} se vrátilo zákazníkovi.",
    "disputeLostPlain": "Spor byl prohrán. Peníze se vrátily zákazníkovi."
  },
  "record": {
    "title": "Zaznamenat platbu",
    "amount": "Částka",
    "way": "Způsob platby",
    "wayPh": "Zvolte způsob platby",
    "ways": {
      "bank-transfer": "Bankovní převod",
      "cash": "Hotovost",
      "card": "Karta na vlastním terminálu",
      "cheque": "Šek",
      "other": "Jiný",
      "till-receipt": "Účtenka z pokladny"
    },
    "date": "Datum",
    "note": "Poznámka",
    "notePh": "Nepovinné",
    "approval": "Autorizační kód",
    "approvalHelp": "Až 12 písmen a číslic.",
    "approvalErr": "Jen písmena a číslice, nejvýše 12.",
    "last4": "Poslední čtyři číslice",
    "last4Err": "Zadejte jen poslední čtyři číslice.",
    "receipt": "Číslo účtenky",
    "receiptErr": "Zadejte číslo účtenky z pokladny.",
    "cardNumber": "Vypadá to jako celé číslo karty. Čísla karet sem nikdy nepište.",
    "amountErr": "Zadejte částku větší než nula.",
    "overDue": "To je víc než dlužná částka {amount}.",
    "dateErr": "Den platby nemůže být v budoucnosti.",
    "pendingWarn": "Online platba čeká na banku. Když zaznamenáte další, peníze se možná stáhnou dvakrát.",
    "cancel": "Zrušit",
    "submit": "Zaznamenat platbu",
    "close": "Zavřít",
    "failed": "Platba nebyla zaznamenána: {message}"
  },
  "notice": {
    "landed": {
      "title": "Platba přijata",
      "body": "{amount} za {label}",
      "bodyWith": "{amount} za {label} přes {paidWith}"
    },
    "look": {
      "title": "Platba potřebuje kontrolu",
      "titleTest": "Testovací platba potřebuje kontrolu",
      "notRecorded": "Zaplaceno přes {provider}, nezaznamenáno: {label}",
      "notYet": "Zaplaceno přes {provider}, zatím nezaznamenáno: {label}",
      "amount": "Zaplaceno přes {provider}, ale ne požadovaná částka: {label}",
      "voided": "Zaplaceno přes {provider} až po zrušení: {label}",
      "mode": "Zaplaceno přes {provider} v jiném režimu, neuznáno: {label}",
      "twice": "Zaplaceno dvakrát přes {provider}: {label}",
      "missing": "Zaznamenaná platba už tam není: {label}",
      "refundOwed": "Za {label} je třeba vrátit {amount} a nic se neodešle samo. Vraťte peníze, nebo je zaplaťte jinak.",
      "refundOwedTest": "Vrácení {amount} za {label} se neprovedlo. Jde o testovací platbu: žádné peníze vracet není třeba.",
      "refundedThere": "Vráceno v ovládacím panelu {provider}: {amount} u {label}. Zaznamenáno.",
      "refundOwedByHand": "Za {label} je třeba vrátit {amount}. Částka nebyla zaplacena online: vraťte ji sami.",
      "refundLimitTitle": "Vrácení peněz nebylo odesláno",
      "refundLimit": "Vrácení {amount} za {label} nebylo odesláno. Online bylo zaplaceno {paid} a {gone} z toho se už vrátilo, ručně nebo jinak. Vrátit lze ještě nejvýše {fits}. Vraťte tuto částku, nebo to označte jako zkontrolované.",
      "refundLimitNone": "Vrácení {amount} za {label} nebylo odesláno. Online bylo zaplaceno {paid} a {gone} z toho se už vrátilo, ručně nebo jinak. Víc už vrátit nelze. Podívejte se, zda zákazník peníze má, a označte to jako zkontrolované.",
      "refundLook": "{label} bylo zrušeno a od té doby změněno nebo smazáno. {amount} bylo zaplaceno online a nic se nevrátilo. Ověřte, zda se částka ještě dluží: vraťte ji, nebo platbu označte jako zkontrolovanou.",
      "refundUnanswered": "O vrácení {amount} za {label} jsme požádali službu {provider} a odpověď nepřišla. Peníze už mohly být vráceny. Nejdřív se podívejte tam: pokud je zákazník má, označte platbu jako zkontrolovanou. Pokud ne, vraťte je.",
      "refundOwedBy": "Za {label} je třeba vrátit {amount} do {date} a nic se neodešle samo. Vraťte peníze, nebo je zaplaťte jinak.",
      "owedDisputed": "Za {label} je třeba vrátit {amount}. Platba je předmětem sporu: neplaťte peníze jinak. Odpovězte na spor: pokud ho vyhrajete, Adminium peníze odešle samo. Nebo ho u služby {provider} přijměte: pak peníze vrátí banka a nic dalšího nedlužíte.",
      "owedDisputedBy": "Za {label} je třeba vrátit {amount} do {date}. Platba je předmětem sporu: neplaťte peníze jinak. Odpovězte na spor: pokud ho vyhrajete, Adminium peníze odešle samo. Nebo ho u služby {provider} přijměte: pak peníze vrátí banka a nic dalšího nedlužíte.",
      "owedDisputedTest": "Vrácení {amount} za {label} čeká na rozhodnutí sporu. Jde o testovací platbu: žádné peníze vracet není třeba.",
      "owedThenDisputed": "Za {label} je třeba vrátit {amount} a platba je předmětem sporu. Dokud spor trvá, neplaťte peníze jinak. Pokud ho vyhrajete, dáme vám znovu vědět. Pokud ho prohrajete, peníze vrátí banka a nic dalšího nedlužíte.",
      "owedDueTitle": "Blíží se termín vrácení peněz",
      "owedDue": "{amount} za {label} je třeba vrátit do {date} a platba je stále předmětem sporu. Neplaťte peníze jinak: odpovězte na spor, nebo ho u služby {provider} přijměte a peníze vrátí banka.",
      "owedLongTitle": "Spor je stále otevřený",
      "owedLong": "Za {label} je stále třeba vrátit {amount} a spor trvá už {days} dní. Podívejte se u služby {provider}, jak je na tom. Pokud byl vyhrán, vraťte peníze tam. Pokud byl prohrán, peníze vrátila banka a nic dalšího nedlužíte.",
      "paidTwiceTitle": "Peníze se možná vrátily dvakrát",
      "paidTwice": "Vrácení {amount} za {label} bylo označeno jako zkontrolované a pak byl spor prohrán: banka vrátila zákazníkovi také {back}. Pokud jste peníze vrátili jinak, dostal je zákazník dvakrát. Požádejte ho, aby jednu částku poslal zpět.",
      "paidTwiceTest": "Vrácení {amount} za {label} bylo označeno jako zkontrolované a pak byl spor prohrán. Jde o testovací platbu: žádné peníze se nevyplatily."
    },
    "key": {
      "title": "Služba {provider} odmítla klíč",
      "body": "Platby jsou pozastavené, dokud nebude uložen funkční klíč."
    },
    "webhook": {
      "title": "Webhook služby {provider} mlčí",
      "body": "Žádná událost od {date}. Platby se hledají dotazováním, pomaleji.",
      "bodyNever": "Zatím nedorazila žádná ostrá událost. Platby se hledají dotazováním, pomaleji."
    },
    "reads": {
      "title": "Adminium se službě {provider} ptá méně často",
      "body": "Tento měsíc je využita polovina dotazů, které {provider} povoluje."
    },
    "keysRemoved": {
      "title": "Klíče služby {provider} byly odstraněny",
      "body": "Odstranil(a): {by}. Žádná platba přes {provider} nezačne, dokud nebudou uloženy nové klíče."
    },
    "redirect": {
      "account": "Platební klíč teď patří jinému účtu",
      "bank": "Bankovní údaje pro převody se změnily",
      "payAddress": "Platební adresa se změnila",
      "body": "Dříve {from} · nyní {to} · změnil(a) {by}",
      "byTo": "Nyní {to} · změnil(a) {by}",
      "byOnly": "Změnil(a) {by}"
    },
    "refundFailed": {
      "title": "Vrácení peněz selhalo",
      "titleTest": "Testovací vrácení peněz selhalo",
      "body": "{amount} na {paidWith}",
      "bodyUnanswered": "{amount} na {paidWith}. Platební služba neodpověděla, takže peníze už mohly být vráceny. Nejdřív se podívejte tam."
    },
    "dispute": {
      "title": "Otevřen spor",
      "titleTest": "Otevřen testovací spor",
      "body": "{label} · odpovězte do {date}",
      "bodyNoDate": "{label} · odpovězte v ovládacím panelu {provider}",
      "lostTitle": "Spor prohrán",
      "lostTitleTest": "Testovací spor prohrán",
      "lostBody": "{label} · {amount} se vrátilo zákazníkovi"
    },
    "appPayablesChanged": {
      "title": "{app} má vypnuté platby",
      "body": "Její aktualizace změnila způsob přijímání plateb. Zkontrolujte ji v sekci Platby a znovu ji zapněte."
    },
    "appRecordByWider": {
      "title": "V aplikaci {app} smí zapisovat platby více lidí",
      "body": "Její aktualizace změnila, kdo smí zapsat platbu ručně. Online platby běží dál jako dosud. Pokud to má smět méně lidí, podívejte se, kdo má kterou roli."
    },
    "appMembershipsChanged": {
      "title": "Členství v {app} byla vypnuta",
      "body": "Její aktualizace změnila způsob vedení členství. Zkontrolujte je v sekci Platby a znovu je zapněte."
    },
    "cardTesting": {
      "title": "Platby z vašich aplikací jsou pozastavené",
      "body": "Během hodiny byly odmítnuty karty z {count} různých adres. Vypadá to, že někdo zkouší kradené karty. Platby zahájené na obrazovkách vašich aplikací jsou na hodinu pozastavené; platební odkazy, které posíláte, fungují dál. Obnovit je můžete v sekci Platby."
    },
    "autoRefund": {
      "title": "Automaticky vráceno",
      "titleTest": "Testovací platba automaticky vrácena",
      "body": "{amount} za {label} po bezplatném zrušení v aplikaci {app}"
    },
    "memberships": {
      "title": "Členství potřebují kontrolu",
      "looks": "Počet členství aplikace {app}, která potřebují kontrolu: {n}.",
      "prices": "Počet členství aplikace {app} s cenou nastavenou u {provider}, ne podle jejích plánů: {n}.",
      "pastDue": "Počet členství aplikace {app} po splatnosti: {n}.",
      "stuck": "Počet událostí o členstvích, které se nepodařilo vypořádat: {n}.",
      "chargedAfter": "Členství aplikace {app}, u nichž PayPal strhával platby i po zrušení: {n}. Teď jsou zrušena definitivně a nic nebylo vráceno. Podívejte se do Platby → Členství a vraťte, co bylo po každém zrušení strženo.",
      "selfDeleted": "Členství aplikace {app}, za která se dál strhávají platby, i když si platící osoba sama smazala své údaje: {n}. Už se nemůže přihlásit a členství zrušit. Nic nebylo zrušeno ani vráceno. Podívejte se do Platby → Členství, každé z nich zrušte a vraťte, co bylo od té doby strženo.",
      "refundOwedTitle": "Dluží se vrácení peněz",
      "refundOwed": "Člen aplikace {app} odstoupil od smlouvy a platební služba nevrátila {amount}. Vraťte částku jinak, například převodem, do {date}.",
      "refundOwedEnded": "Členství v {app} bylo ukončeno s vrácením peněz a platební služba {amount} nevrátila. Zkuste to později znovu v Platbách, nebo peníze vraťte jinak.",
      "noticeOwed": "Členství v aplikaci {app} skončilo výpovědí a platební služba nevrátila {amount} za dobu po jejím uplynutí. Vraťte částku jinak, například převodem, do {date}.",
      "noticeByHand": "Členství v aplikaci {app} skončilo výpovědí. Za dobu po jejím uplynutí bylo ručně přijato {amount}: vraťte částku stejným způsobem do {date}.",
      "refusedOwed": "Někdo, koho {app} už nepouští dovnitř, zaplatil členství a platební služba nevrátila {amount}. Vraťte částku jinak, například převodem, do {date}.",
      "turnedAwayTitle": "Členství bylo odmítnuto",
      "turnedAway": "Někdo, koho {app} už nepouští dovnitř, zaplatil členství. Nebylo otevřeno a zaplacená částka se vrací sama.",
      "turnedAwayBefore": "Členství v aplikaci {app} bylo zastaveno před první platbou, protože člen už není vpuštěn. Nic se neúčtovalo.",
      "noticeSumTitle": "Oznámená vratka se změnila",
      "noticeSum": "Člen aplikace {app} podal výpověď a bylo mu řečeno, že se dne {date} vrátí {before}. Po vratce provedené od té doby je to {amount}. Člen o tom ví.",
      "pauseFeeOwed": "Pauza v aplikaci {app} byla zrušena před začátkem a platební služba nevrátila její poplatek {amount}. Vraťte ho jinak, například převodem.",
      "pauseFeeByHand": "Pauza v aplikaci {app} byla zrušena před začátkem. Její poplatek {amount} byl přijat ručně: vraťte ho stejným způsobem.",
      "endedTalking": "Členství zde skončilo, ale jeho předplatné u {provider} stále posílá zprávy. Ověřte, že {provider} přestal účtovat platby.",
      "silent": "U {provider} se obnovila členství, ale nepřišla žádná zpráva. Obnovení se nyní zjišťují dotazováním, pomaleji.",
      "putRight": "Počet řádků členů aplikace {app}, které už neodpovídaly jejich členstvím a byly opraveny: {n}.",
      "cancelForm": "Výpověď přes formulář {app} sama nepasovala k žádnému členství. Vyhledejte {name} ({address}) a před dalším krokem si to ověřte u člena na uložené adrese.",
      "cancelFormSerious": "{name} ({address}) vypověděl(a) členství v {app} ze závažného důvodu: „{reason}“. Skončí {ends}, pokud důvod nepřijmete a neukončíte ho dříve. Ověřte to u člena na uložené adrese a pak rozhodněte v Platby → Členství: člen obdrží vaše rozhodnutí e-mailem.",
      "cancelFormSeriousWaiting": "Výpověď v {app} ze závažného důvodu čeká na rozhodnutí majitele.",
      "cancelLetterSerious": "Výpověď {app} ze závažného důvodu, doručená dopisem nebo e-mailem, čeká na vaše rozhodnutí v Platby → Členství.",
      "turnedAwayTest": "Testovací členství v {app} bylo zastaveno, protože jeho člen už není vpuštěn. Žádné peníze se nezaplatily.",
      "noticeSumTest": "Člen s testovacím členstvím v {app} dal výpověď a bylo mu sděleno, že {date} se vrátí {before}. Po testovacím vrácení peněz provedeném mezitím je to {amount}. Skutečné peníze se nevracejí.",
      "withdrewByHand": "Člen aplikace {app} odstoupil od smlouvy. Z částky, kterou zaplatil ručně, se vrací {amount}: vraťte je stejným způsobem do {date}, po odečtení toho, co jste už vrátili.",
      "owedUnsentBy": "Členovi aplikace {app} je třeba vrátit {amount} do {date}. Adminium částku samo neodeslalo, protože její část už mohla být vrácena. Nejprve se podívejte do platební služby a pak vraťte, co chybí, nebo to zaplaťte jinak.",
      "owedUnsent": "Členovi aplikace {app} je třeba vrátit {amount}. Adminium částku samo neodeslalo, protože její část už mohla být vrácena. Nejprve se podívejte do platební služby a pak vraťte, co chybí, nebo to zaplaťte jinak.",
      "everyEndedTitle": "Všechna členství končí",
      "everyEnded": "{app}: každé členství skončí na konci zaplaceného období. Členství: {n}.",
      "everyEndedUntil": "{app}: každé členství skončí na konci zaplaceného období. Členství: {n}. Lze vzít zpět do {date}.",
      "everyUndoneTitle": "Členství se znovu obnovují",
      "everyUndone": "{app}: ukončení všech členství bylo vzato zpět. Členství, která se obnovují jako dřív: {n}.",
      "everyUndoneExcept": "{app}: ukončení všech členství bylo vzato zpět. Členství, která se obnovují jako dřív: {n}. Přesto skončí: zrušeno členem: {own}; ukončeno u platební služby: {atOnce}; zaplacené dny vypršely: {over}.",
      "everyStoppedTitle": "Některá členství zbývají",
      "everyStopped": "{app}: ukončování všech členství se po několika pokusech zastavilo. Zbývá ukončit členství: {n}. „Zkusit znovu“ ve Studiu v části Platby s nimi pokračuje.",
      "everyUndoStopped": "{app}: vzetí ukončení zpět se po několika pokusech zastavilo. Členství, která ještě nejsou vzata zpět: {n}. „Zkusit znovu“ ve Studiu v části Platby s nimi pokračuje."
    },
    "serviceSaid": "Platební služba uvedla: „{said}“"
  },
  "refund": {
    "step1": "Krok 1 ze 2",
    "step2": "Krok 2 ze 2",
    "title": "Vrátit platbu",
    "close": "Zavřít",
    "amount": "Částka",
    "full": "Celá",
    "part": "Část",
    "upTo": "Vrátit lze až {amount}",
    "reason": "Důvod",
    "reasons": {
      "requested_by_customer": "Na žádost zákazníka",
      "duplicate": "Duplicitní",
      "fraudulent": "Podvodná",
      "other": "Jiný"
    },
    "note": "Poznámka",
    "notePh": "Nepovinné",
    "goesBack": "Vrátí se na {paidWith}. Obvykle za 5–10 dní.",
    "goesBackPlain": "Vrátí se stejnou cestou, jakou bylo zaplaceno. Obvykle za 5–10 dní.",
    "cancel": "Zrušit",
    "continue": "Pokračovat",
    "question": "Vrátit {amount} na {paidWith}?",
    "questionPlain": "Vrátit {amount}?",
    "cantUndo": "Tento krok nelze vrátit.",
    "back": "Zpět",
    "submit": "Vrátit",
    "failed": "Vrácení nebylo vyžádáno: {message}",
    "lost": "Nepřišla žádná odpověď. Stiskněte znovu Vrátit: požádá o stejné vrácení, nikdy o druhé.",
    "refusal": {
      "inApp": "Tuto platbu vraťte v její aplikaci, kde se vedou její refundace.",
      "owedGiven": "Tato částka už byla vrácena, nebo je na cestě. Nic dalšího se nedluží.",
      "overLimit": "Online bylo zaplaceno {paid} a {gone} z toho se už vrátilo, ručně nebo jinak. Vrátit lze ještě nejvýše {fits}. Nic nebylo odesláno.",
      "overLimitNone": "Online bylo zaplaceno {paid} a {gone} z toho se už vrátilo, ručně nebo jinak. Víc už vrátit nelze. Nic nebylo odesláno.",
      "changed": "Mezitím byla z této platby vrácena jiná částka. Než vrátíte víc, podívejte se, kolik zbývá."
    },
    "given": "Již vráceno: {amount}, {day}"
  },
  "member": {
    "action": {
      "cancel": "Zrušit ke konci období",
      "cancelNow": "Zrušit hned",
      "change": "Změnit tarif při obnovení",
      "desk": "Přijmout platbu na recepci",
      "endTrial": "Ukončit tuto zkušební dobu dřív",
      "movePrice": "Převést na novou cenu tarifu",
      "pause": "Pozastavit",
      "refund": "Vrátit peníze za období",
      "resume": "Obnovit",
      "undoCancel": "Vzít zrušení zpět",
      "undoPause": "Vzít pozastavení zpět",
      "upgrade": "Přejít na vyšší tarif hned",
      "recordCancel": "Zaznamenat výpověď dopisem nebo e-mailem"
    },
    "back": "Zpět",
    "cancel": {
      "body": "Členství končí {date}. Člen má přístup do {last} a dostane e-mail.",
      "bodyPlain": "Členství končí na konci období, které člen zaplatil. Člen dostane e-mail.",
      "done": "Členství končí {date}.",
      "donePlain": "Členství končí na konci svého období.",
      "submit": "Zrušit ke konci"
    },
    "cancelNow": {
      "accessEnds": "Přístup končí hned.",
      "amount": "Částka",
      "amountErr": "Zadejte částku větší než nula a nejvýš {amount}.",
      "done": "Členství skončilo.",
      "doneOwed": "Členství skončilo. Členovi dlužíte vrácení {amount}: platební služba peníze nevyplatila.",
      "doneNothingLeft": "Členství skončilo. Nic dalšího se nevrátilo: zaplacená částka už byla vrácena.",
      "doneRefund": "Členství skončilo. {amount} je na cestě zpět.",
      "keep": "Ponechat členství",
      "nothingOnline": "Za běžící období se nic neplatilo online, takže se tady nic nevrací.",
      "of": "z {amount} zaplacených za toto období",
      "question": "Ukončit toto členství hned? Nic se nevrací.",
      "questionRefund": "Ukončit toto členství hned a vrátit {amount}?",
      "refund": "Vrátit nevyužitou část",
      "title": "Zrušit toto členství hned",
      "doneDisputed": "Členství skončilo. Dlužíte vrácení {amount} a platba je předmětem sporu. Neplaťte peníze jinak: pokud spor vyhrajete, Adminium je odešle samo.",
      "doneWithdrew": "Člen ve stejné chvíli odstoupil od smlouvy. O tom, co se vrací, rozhoduje toto odstoupení.",
      "doneWithdrewRefund": "Člen ve stejné chvíli odstoupil od smlouvy. Tím se vrací {amount} a nic se nepřidává."
    },
    "cantUndo": "Tento krok nelze vrátit.",
    "change": {
      "done": "Změna na {plan} je zarezervovaná.",
      "note": "Nový tarif začne platit při obnovení {date}, ať je dražší, nebo levnější. Jen „Převést na novou cenu tarifu“ čeká 30 dní po e-mailu.",
      "notePlain": "Nový tarif začne platit při příštím obnovení, ať je dražší, nebo levnější. Jen „Převést na novou cenu tarifu“ čeká 30 dní po e-mailu.",
      "plan": "Tarif",
      "submit": "Zarezervovat změnu",
      "title": "Změnit tarif při obnovení",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "Teď na {plan} · {price}.",
      "nowPlain": "Teď na {plan}.",
      "choose": "Zvolte tarif"
    },
    "close": "Zavřít",
    "continue": "Pokračovat",
    "desk": {
      "amount": "Částka",
      "bank": "Bankovní převod",
      "bankHint": "Došlo na váš účet",
      "card": "Platební terminál",
      "cardHint": "Váš vlastní platební terminál",
      "cash": "Hotovost",
      "till": "Účtenka z pokladny",
      "tillHint": "Zaplaceno na vaší pokladně: je potřeba číslo účtenky",
      "cashHint": "Spočítáno na recepci",
      "done": "Zaznamenáno {amount} · Recepce · {way}",
      "fixed": "určuje tarif",
      "reference": "Reference",
      "receipt": "Číslo účtenky",
      "submit": "Zaznamenat {amount}",
      "title": "Přijmout platbu na recepci",
      "way": "Způsob"
    },
    "dismiss": "Zrušit",
    "endTrial": {
      "done": "Zkušební doba končí {date}.",
      "helper": "Nejméně 3 dny ode dneška.",
      "mail": "Člen dostane e-mail s odkazem, jak si členství ponechat.",
      "on": "Zkušební doba končí",
      "submit": "Ukončit zkušební dobu {date}",
      "submitPlain": "Ukončit zkušební dobu",
      "title": "Ukončit tuto zkušební dobu dřív",
      "tooSoon": "Zvolte den nejméně 3 dny ode dneška."
    },
    "endedOn": "Skončilo {date}",
    "ends": "Končí {date}: přístup do {last}.",
    "endsPlain": "Končí na konci svého období.",
    "error": {
      "failed": "Nepovedlo se: {message}",
      "notNow": "S tímto členstvím to teď nejde. Podívejte se znovu.",
      "notSupported": "Tato platební služba to neumí.",
      "notUpgrade": "Tento tarif není vyšší.",
      "needsMember": "Člen to musí schválit u platební služby. Požádejte ho, aby si tarif změnil na své stránce členství.",
      "plan": "Takový tarif neexistuje.",
      "samePlan": "Člen už tento tarif má.",
      "samePrice": "Člen už tuto cenu platí.",
      "serviceAway": "Platební služba neodpověděla. Nic se nezměnilo. Zkuste to později.",
      "serviceRefused": "Platební služba to odmítla a nic se nezměnilo. Uvedla: „{reason}“"
    },
    "kind": {
      "difference": "Rozdíl za vyšší tarif",
      "fee": "Vstupní poplatek",
      "period": "Období",
      "trial": "Kredity na zkoušku"
    },
    "label": "Členství",
    "lapsed": "Obnovení se nepovedlo a platební služba to vzdala. Člen se může vrátit zaplacením.",
    "look": {
      "amount": "Za období se účtovala jiná částka než cena, kterou si toto členství drží.",
      "chargedAfter": "PayPal strhával platby i poté, co člen členství zrušil. Členství je teď zrušeno definitivně. Vraťte, co bylo po zrušení strženo.",
      "selfDeleted": "Platící osoba si sama smazala své údaje a platební služba jí dál strhávala platby. Už se nemůže přihlásit a členství zrušit. Zrušte členství a vraťte, co bylo od toho dne strženo: den najdete v protokolu aktivity. Adminium nic nezrušilo ani nevrátilo.",
      "binding": "Předplatné u platební služby není to, se kterým se toto členství sjednalo. Člen nemá přístup, dokud se na to někdo nepodívá.",
      "discounted": "U platební služby platí sleva. Člen nemá přístup, dokud se na to někdo nepodívá.",
      "foreign": "Předplatné se u platební služby změnilo způsobem, jaký Adminium nikdy nedělá. Člen nemá přístup, dokud se na to někdo nepodívá.",
      "mapping": "Členství aplikace se nepodařilo načíst.",
      "noMoney": "Období je u platební služby označené jako zaplacené, ale žádná platba za ním není.",
      "other": "Na tomto členství je třeba něco prohlédnout.",
      "periodCount": "Tento tarif má pevný počet plateb a člen mezitím tarif změnil. Adminium neumí s jistotou určit, kolik jich připadlo na tento tarif, a členství proto neukončilo. Spočítejte je a členství zrušte, až bude zaplacena poslední.",
      "price": "Platební služba účtuje jinou cenu, než jakou si toto členství drží.",
      "second": "U platební služby se našlo druhé předplatné tohoto členství: bylo zrušeno a strženou částku jsme vrátili."
    },
    "more": "Další",
    "movePrice": {
      "body": "Nová cena platí od prvního obnovení člena, které je nejméně 30 dní po dnešním e-mailu.",
      "done": "Člen přechází na novou cenu tarifu.",
      "note": "Člen dostane dnes e-mail s odkazem na zrušení. U PayPalu ji schvaluje v PayPalu; do té doby si drží svou cenu.",
      "submit": "Převést na novou cenu",
      "offered": "Nová cena je nabídnuta. Platí až poté, co člen souhlasí.",
      "bodyConsent": "Vyšší cena se nabídne: začne při prvním obnovení alespoň 30 dní po dnešním e-mailu, a jen pokud člen souhlasí. Nižší cena souhlas nepotřebuje.",
      "noteConsent": "Člen dnes dostane e-mail a souhlasí po přihlášení. Kdo nikdy nesouhlasí, ponechá si svou cenu."
    },
    "nextPlan": "{plan} od {date}, zarezervováno",
    "nextPlanPlain": "{plan} od příštího obnovení, zarezervováno",
    "noPeriods": "Zatím žádná období.",
    "notice": {
      "signup": "Stránka s přihláškou je otevřená. Nic se neúčtuje, dokud ji člen nedokončí.",
      "signupUntil": "Stránka s přihláškou je otevřená do {date}. Nic se neúčtuje, dokud ji člen nedokončí.",
      "request": "Výpověď ze závažného důvodu čeká v Platby → Členství na rozhodnutí vlastníka. Do té doby platí řádný konec."
    },
    "paidThrough": "Zaplaceno do {date}",
    "pastDue": "Obnovení z {date} se nepovedlo. Pravidlo pro nezdařená obnovení určuje, jak dlouho člen přístup má.",
    "pastDuePlain": "Poslední obnovení se nepovedlo. Pravidlo pro nezdařená obnovení určuje, jak dlouho člen přístup má.",
    "pause": {
      "body": "Člen má přístup do {last}. Od {from} se nic neúčtuje, dokud členství neobnovíte. Obnovením začne ten den nové zaplacené období.",
      "bodyPlain": "Od konce zaplaceného období se nic neúčtuje, dokud členství neobnovíte. Obnovením začne ten den nové zaplacené období.",
      "done": "Členství se pozastaví od {date}.",
      "donePlain": "Členství se pozastaví na konci svého období.",
      "note": "Pozastavení začne na konci období, které člen zaplatil. Člen dostane e-mail.",
      "submit": "Pozastavit od {date}",
      "title": "Pozastavit toto členství"
    },
    "pausedSince": "Pozastaveno od {date}",
    "pausesFrom": "Pozastaví se od {date}. Nic se neúčtuje, dokud ho někdo neobnoví.",
    "pausesUntil": "Pozastaveno od {date} do {until} na žádost člena. Pak se samo obnoví.",
    "periods": "Období",
    "periodsLabel": "Období tohoto členství",
    "priceMove": "Přechází na novou cenu tarifu od {date}",
    "quantity": "Míst: {count}",
    "record": "Záznam Adminium",
    "refund": {
      "ends": "Vrácením celého období se období ukončí: lekce z něj se vezmou zpět.",
      "which": "Které období"
    },
    "rehearse": {
      "band": "Testovací členství — vidíte ho jen vy",
      "cancels": "Zrušit u platební služby",
      "cancelsLine": "Jako by člen zrušil tam: členství skončí na konci svého období.",
      "dispute": "Otevřít spor k poslední platbě",
      "disputeLine": "K poslednímu zaplacenému období se otevře testovací spor.",
      "done": "Hotovo: {step}. Panel člena ukazuje nový stav.",
      "endTrial": "Ukončit zkušební dobu hned",
      "endTrialLine": "Zkušební doba končí hned, jako by ji ukončil její poslední den.",
      "fails": "Nechat příští obnovení selhat",
      "failsLine": "Testovací karta je zamítnuta; uplatní se pravidlo pro nezdařená obnovení.",
      "givesUp": "Nechat platební službu vzdát to",
      "givesUpLine": "Služba přestane opakovat neúspěšné obnovení; členství propadne.",
      "label": "Testovací panel",
      "live": "Zkouška potřebuje testovací režim. Vašich skutečných členů se nikdy nedotkne.",
      "next": "Přejít na příští obnovení",
      "nextLine": "Obnovení je zaplacené; začíná nové období.",
      "nextLinkLine": "Další období s platebním odkazem se teď zapíše jako splatné.",
      "pay": "Zaplatit, co selhalo",
      "payLine": "Člen zaplatí nezdařené obnovení funkční testovací kartou.",
      "sample": "Ukázkový člen",
      "title": "Zkouška"
    },
    "renews": "Obnovuje se {date} · {amount} · {way}",
    "renewsLink": "Obnovuje se platebním odkazem · {amount} · období od {date}",
    "resume": {
      "body": "Dnes začíná nové zaplacené období. Člen dostane e-mail.",
      "done": "Členství zase běží.",
      "title": "Obnovit toto členství"
    },
    "row": {
      "disputed": "Otevřený spor: rozhodněte, až se uzavře",
      "due": "Splatné od {date}",
      "failed": "Obnovení se nepovedlo",
      "failedWhy": "Obnovení se nepovedlo: {message}",
      "disputedOn": "Spor otevřen {date}: rozhodněte, až se uzavře"
    },
    "state": {
      "disputed": "Ve sporu",
      "due": "Splatné",
      "failed": "Nezdařilo se",
      "open": "Běží",
      "paid": "Zaplaceno",
      "refunded": "Vráceno",
      "void": "Neplatné"
    },
    "status": {
      "current": "Aktivní",
      "ended": "Skončilo",
      "ending": "Končí",
      "firstPayment": "Čeká na první platbu",
      "scheduled": "Začíná později",
      "lapsed": "Propadlé",
      "pastDue": "Po splatnosti",
      "paused": "Pozastaveno",
      "pausing": "Brzy pozastaveno",
      "signupClosed": "Přihláška uzavřená",
      "signupOpen": "Přihláška otevřená",
      "trial": "Zkušební doba"
    },
    "step1": "Krok 1 ze 2",
    "step2": "Krok 2 ze 2",
    "test": "Test",
    "testBand": "Testovací členství — jen ukázková data",
    "trialCard": "Zkušební doba končí {date} · první platba {amount} · {way}",
    "startsOn": "Začíná {date} · první platba {amount} · předtím se nic nestrhne ani neotevře",
    "trialNoCard": "Zkušební doba končí {date} · zatím bez karty",
    "undoCancel": {
      "body": "Členství se obnoví {date} jako dřív.",
      "bodyPlain": "Členství se obnovuje jako dřív.",
      "done": "Zrušení je vzato zpět."
    },
    "undoPause": {
      "body": "Pozastavení zarezervované od {date} se bere zpět. Členství se obnovuje jako dřív.",
      "done": "Pozastavení je vzato zpět."
    },
    "way": {
      "desk": "Recepce",
      "link": "Platební odkaz",
      "online": "Online · {service}",
      "trial": "Bez karty"
    },
    "every": {
      "day": "{count, plural, one {den} few {# dny} many {# dne} other {# dní}}",
      "week": "{count, plural, one {týden} few {# týdny} many {# týdne} other {# týdnů}}",
      "month": "{count, plural, one {měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}",
      "year": "{count, plural, one {rok} few {# roky} many {# roku} other {# let}}"
    },
    "graceEnds": "Lhůta odkladu končí {date}: do té doby má člen přístup.",
    "upgrade": {
      "title": "Přejít na vyšší tarif hned",
      "submit": "Přejít na vyšší tarif hned",
      "dueNow": "Splatné hned",
      "until": "za dny do {date}",
      "then": "Pak za každé období",
      "note": "To, co je splatné hned, je samostatné období, zaplacené na recepci nebo platebním odkazem. Člen přejde na nový tarif, jakmile je zaplaceno.",
      "done": "Přechod na {plan} je hotový. Člen na něj přejde, jakmile zaplatí, co je splatné."
    },
    "letter": {
      "title": "Zaznamenat výpověď dopisem nebo e-mailem",
      "day": "Doručeno dne",
      "late": "Nemohla být doručena později než teď.",
      "time": "V",
      "kind": "Druh výpovědi",
      "ordinary": "Řádná",
      "ordinaryHint": "Ke konci období, které běželo při doručení, nebo minimální doby.",
      "extraordinary": "Ze závažného důvodu",
      "extraordinaryHint": "Řádný konec se nastaví hned; o důvodu rozhodne vlastník.",
      "reason": "Důvod, jak ho člen uvedl",
      "reasonHelp": "Čtou ho jen vlastníci. Nikdy nezapisujte nemoc, kterou člen neuvedl.",
      "reasonMissing": "Uveďte důvod.",
      "endsOn": "Požadovaný konec",
      "endsOnHelp": "Nechte prázdné pro nejbližší možný termín.",
      "mail": "Člen dostane e-mailem potvrzení s okamžikem doručení a koncem členství.",
      "submit": "Zaznamenat výpověď",
      "doneSerious": "Zaznamenáno. Řádný konec je nastaven a o závažném důvodu rozhodne vlastník.",
      "donePlain": "Výpověď je zaznamenána.",
      "done": "Výpověď je zaznamenána: členství končí {date}."
    },
    "cancelledForm": "Vypovězeno přes stránku výpovědi bez přihlášení dne {date}. Člen dostane e-mail 3 dny před koncem.",
    "cancelledLetter": "Vypovězeno dopisem nebo e-mailem doručeným {date}.",
    "cancelledMember": "Vypovězeno členem dne {date}.",
    "offer": {
      "waiting": "Nová cena {amount} nabídnuta od {date}: člen zatím nesouhlasil a do té doby platí {previous}.",
      "accepted": "Člen souhlasil s novou cenou {amount} dne {date}."
    },
    "serviceSaid": "Platební služba uvedla: „{reason}“"
  }
} as const;
