// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "Pravidla automatizace",
    "subtitle": "Spouštějte pracovní postupy automaticky, když se něco stane.",
    "new": "Nové pravidlo",
    "empty": {
      "title": "Zatím žádná pravidla",
      "body": "Vytvořte pravidlo, aby se kroky spouštěly automaticky, když se něco stane."
    },
    "none": "Vyberte pravidlo a uvidíte jeho postup"
  },
  "kpi": {
    "activeRules": "Aktivní pravidla",
    "runsToday": "Dnešní běhy",
    "successRate": "Úspěšnost",
    "timeSaved": "Ušetřený čas (měs.)"
  },
  "filter": {
    "all": "Vše",
    "active": "Aktivní",
    "paused": "Pozastavená"
  },
  "card": {
    "runs": "běhů",
    "success": "úspěšnost",
    "never": "Nikdy neběželo",
    "toggle": "Přepnout"
  },
  "status": {
    "active": "Aktivní",
    "paused": "Pozastaveno"
  },
  "flow": {
    "steps": "{count, plural, one {# krok} few {# kroky} many {# kroku} other {# kroků}}",
    "saves": "ušetří {time} / běh",
    "runs30d": "běhů za 30 d",
    "success": "úspěšnost",
    "test": "Otestovat",
    "running": "Běží",
    "noSample": "Není na čem testovat — nejdřív přidejte záznam",
    "menu": "Akce pravidla"
  },
  "menu": {
    "rename": "Přejmenovat",
    "duplicate": "Duplikovat",
    "delete": "Smazat"
  },
  "delete": {
    "title": "Smazat {name}?",
    "body": "Historie běhů zmizí s ním. Tuto akci nelze vrátit zpět.",
    "confirm": "Smazat",
    "cancel": "Zrušit"
  },
  "save": {
    "unsaved": "Neuložené změny",
    "saving": "Ukládání…",
    "saved": "Vše uloženo",
    "action": "Uložit"
  },
  "guard": {
    "title": "Odejít bez uložení?",
    "body": "Vaše změny tohoto pravidla se ztratí.",
    "stay": "Pokračovat v úpravách",
    "leave": "Odejít"
  },
  "toast": {
    "saved": "Pravidlo uloženo",
    "enabled": "{name} je zapnuté",
    "paused": "{name} je pozastavené",
    "incomplete": "Nejdřív dokončete „{step}“, pak pravidlo zapněte",
    "duplicated": "{name} duplikováno",
    "deleted": "{name} smazáno",
    "failed": "Neuložilo se — {reason}",
    "unfilled": "„{step}“ odešle {names} tak, jak je napsáno — nic to nevyplní"
  },
  "canvas": {
    "insert": "Vložit krok sem",
    "addStep": "Přidat krok",
    "remove": "Odebrat krok"
  },
  "kind": {
    "trigger": "SPOUŠTĚČ",
    "condition": "FILTR",
    "branch": "KDYŽ / JINAK",
    "wait": "PRODLEVA",
    "action": "AKCE"
  },
  "branch": {
    "ifMatches": "Když odpovídá",
    "otherwise": "Jinak"
  },
  "picker": {
    "title": "Přidat krok",
    "before": "Před · {title}",
    "end": "Na konec postupu",
    "inBranch": "Do větve · {label}",
    "actions": "Akce",
    "logic": "Logika",
    "close": "Zavřít",
    "addOns": "Z doplňků",
    "addOnStep": "{addOn}: {step}"
  },
  "pick": {
    "email": "Odeslat e-mail",
    "emailDesc": "Z uložené šablony",
    "notification": "Odeslat oznámení",
    "notificationDesc": "Dát vědět lidem na tomto serveru",
    "create": "Vytvořit záznam",
    "createDesc": "Přidat řádek do tabulky",
    "update": "Aktualizovat pole",
    "updateDesc": "Zapsat zpět do záznamu",
    "webhook": "Zavolat webhook",
    "webhookDesc": "Odeslat data kamkoli",
    "slack": "Zpráva do Slacku",
    "slackDesc": "Publikovat do kanálu",
    "branch": "Větev když / jinak",
    "branchDesc": "Rozdělit na dvě cesty",
    "filter": "Pokračovat jen když",
    "filterDesc": "Zastavit, když neodpovídá",
    "wait": "Počkat / prodleva",
    "waitDesc": "Pozastavit před dalším krokem",
    "stop": "Zastavit postup",
    "stopDesc": "Ukončit tento běh zde",
    "document": "Vytvořit dokument",
    "digest": "Poslat každému souhrn",
    "digestDesc": "Každému jeden e-mail s jeho řádky",
    "text": "Odeslat SMS",
    "textDesc": "Krátká SMS ze šablony SMS"
  },
  "node": {
    "email": {
      "sub": "Šablona · vyberte",
      "summary": "Šablona · {template} → {to}"
    },
    "notification": {
      "sub": "Vyberte, komu dát vědět",
      "summary": "Komu · {who}"
    },
    "create": {
      "sub": "Tabulka · vyberte",
      "summary": "{table} · {count} hodnot"
    },
    "update": {
      "sub": "Nastavit hodnotu",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON payload",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "Kanál · přidejte URL webhooku",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "Počkat / prodleva",
      "sub": "Pauza {duration}"
    },
    "stop": {
      "title": "Zastavit postup",
      "sub": "Ukončí běh"
    },
    "condition": {
      "empty": "Nastavte podmínku"
    },
    "trigger": {
      "record": "Když je záznam v {table} {event}",
      "interval": "Každých {minutes} minut",
      "daily": "Denně v {time}",
      "weekly": "Týdně v {day} v {time}",
      "monthly": "Měsíčně {day}. dne v {time}",
      "sub": "Spouštěč · {event}",
      "figure": "Když {figure} překročí hranici"
    },
    "document": {
      "summary": "Vytvoří dokument"
    },
    "digest": {
      "summary": "{template} · {count, plural, one {# oddíl} few {# oddíly} many {# oddílu} other {# oddílů}}"
    },
    "text": {
      "sub": "Šablona · vyberte",
      "summary": "SMS · {template} → {to}"
    }
  },
  "event": {
    "created": "vytvořen",
    "updated": "aktualizován",
    "deleted": "smazán"
  },
  "insp": {
    "stepName": "Název kroku",
    "description": "Popis",
    "condition": "Podmínka",
    "lookAt": "Zaměřit na",
    "thisRecord": "Tento záznam",
    "related": "Související záznamy",
    "field": "Pole",
    "value": "Hodnota",
    "countOf": "Počet z",
    "where": "kde",
    "isThisRecords": "se rovná poli tohoto záznamu",
    "andWhere": "a kde",
    "branchLabels": "Popisky větví",
    "onError": "Pokračovat při chybě",
    "onErrorBody": "Spustit další kroky, i když tento selže",
    "moveUp": "Nahoru",
    "moveDown": "Dolů",
    "duplicate": "Duplikovat",
    "delete": "Smazat",
    "close": "Zavřít",
    "settings": "Nastavení",
    "documentNote": "Tento krok patří k mapování dokumentu. Co vytváří a komu se posílá, změníte v Administraci › Mapování dokumentů.",
    "wordsIs": "{link}: {addOn} hlásí {state}",
    "wordsNot": "{link}: {addOn} nehlásí {state}",
    "wordsIn": "skladem",
    "wordsLow": "dochází",
    "wordsOut": "vyprodáno",
    "wordsNote": "Na tuto podmínku odpovídá doplněk. Dokud je doplněk vypnutý nebo nemůže odpovědět, neplatí."
  },
  "op": {
    "is": "je",
    "isNot": "není",
    "contains": "obsahuje",
    "gt": "je větší než",
    "lt": "je menší než",
    "isEmpty": "je prázdné",
    "notEmpty": "není prázdné",
    "withinNext": "je během následujících",
    "withinLast": "je během posledních",
    "moreThanAgo": "bylo před více než …",
    "moreThanAhead": "je za více než …"
  },
  "unit": {
    "minutes": "{count, plural, one {minuta} few {minuty} many {minuty} other {minut}}",
    "hours": "{count, plural, one {hodina} few {hodiny} many {hodiny} other {hodin}}",
    "days": "{count, plural, one {den} few {dny} many {dne} other {dnů}}"
  },
  "trig": {
    "title": "Spouštěč",
    "kind": "Kdy",
    "record": "Záznam je {event}",
    "schedule": "Podle plánu",
    "table": "Tabulka",
    "changed": "Jen když se změní tento sloupec",
    "anyColumn": "Kterýkoli sloupec",
    "watch": {
      "on": "Sleduje i řádky zapsané mimo Adminium · každou minutu · přes {column}",
      "off": "Sledování je vypnuté: tabulka nemá sloupec typu „{shape}“ ani rostoucí klíč, takže pravidlo spustí jen zápisy přes Adminium",
      "deleted": "Smazané řádky nelze sledovat; pravidlo spustí jen mazání přes Adminium",
      "fromNow": "Řádky od této chvíle"
    },
    "when": "Jen když",
    "every": "Každých",
    "at": "V",
    "timezone": "Časové pásmo",
    "forEach": "Pro každý záznam z",
    "forEachWhere": "kde",
    "noTable": "Žádná tabulka — jedno spuštění na tik",
    "once": "Jednou na záznam",
    "onceBody": "Záznam, který už odpovídal, se znovu nespustí",
    "timeSaved": "Ušetřený čas na běh",
    "timeSavedBody": "Minuty, které by člověk strávil — u pravidla se zobrazí jako „ušetří“",
    "addCondition": "Přidat podmínku",
    "connection": "Připojení",
    "perSpell": "Znovu, když začne opět vyhovovat",
    "perSpellBody": "Záznam, který přestane vyhovovat a později vyhoví znovu, se spustí znovu: jednou za každé takové období"
  },
  "sched": {
    "interval": "Interval",
    "daily": "Denně",
    "weekly": "Týdně",
    "monthly": "Měsíčně"
  },
  "email": {
    "template": "Šablona",
    "to": "Komu",
    "toField": "E-mail tohoto záznamu",
    "toFixed": "Adresy",
    "column": "Sloupec",
    "addresses": "Přidat adresu…",
    "placeholders": "Zástupné symboly",
    "ph": {
      "appOwned": "Tato šablona patří aplikaci, která je při odesílání vyplňuje sama. Pravidlo vyplní jen to, co je zde označeno.",
      "hint": "Co šablona čte a co každý symbol vyplní.",
      "record": "Z tohoto záznamu",
      "rule": "Vyplní pravidlo",
      "mapped": "Vyplní tento krok",
      "backup": "Má vlastní náhradní text",
      "unfilled": "Nevyplněno",
      "fillWith": "Vyplnit {token} hodnotou",
      "text": "Text",
      "textFor": "Text pro {token}"
    },
    "notAddress": "{column} není adresa. Vyberte sloupec, který ji obsahuje.",
    "templatesOff": "{count, plural, one {# šablona je vypnutá a není zobrazena} few {# šablony jsou vypnuté a nejsou zobrazeny} other {# šablon je vypnutých a není zobrazeno}}.",
    "templatesOffLink": "Otevřít e-mailové šablony",
    "findColumn": "Najít sloupec…",
    "noColumn": "Žádný sloupec neodpovídá.",
    "addressColumns": "Sloupce s adresami",
    "thisTable": "Tato tabulka · {table}",
    "fromLink": "Přes {link} · {table}.{column}",
    "toStaff": "Osoba u tohoto záznamu"
  },
  "notif": {
    "to": "Odeslat komu",
    "roles": "Všem s rolí",
    "users": "Konkrétním lidem",
    "title": "Nadpis",
    "body": "Zpráva",
    "column": "Osoba u tohoto záznamu",
    "columnPick": "Která osoba",
    "columnChoose": "Vyberte sloupec…",
    "columnNone": "Tato tabulka nemá sloupec, který obsahuje pracovníka.",
    "columnEmpty": "Záznam, který v tom sloupci nikoho nemá, nikoho neupozorní a běh to uvede.",
    "urgent": "Naléhavé",
    "urgentBody": "Oznámí se ihned, i v době klidu dané osoby",
    "languages": "Napsáno také v jazycích {languages}: každý ji dostane ve svém jazyce. Změnou názvu nebo zprávy zde ji všichni dostanou v jednom jazyce."
  },
  "rec": {
    "table": "Tabulka",
    "values": "Hodnoty",
    "addValue": "Přidat hodnotu",
    "column": "Sloupec",
    "value": "Hodnota",
    "now": "Teď",
    "fromSetting": "Z nastavení: {column}",
    "dayCount": "{count, plural, one {# den} few {# dny} many {# dne} other {# dní}}",
    "daysAfter": "{days} po {from}",
    "remove": "Odebrat tuto hodnotu",
    "tokenHint": "Použijte {token} pro převzetí hodnoty ze záznamu",
    "name": "Název nového řádku pro další kroky (nepovinné)",
    "nameHint": "Další krok jej čte jako {token}"
  },
  "hook": {
    "url": "URL",
    "method": "Metoda",
    "body": "Tělo",
    "bodyJson": "JSON (událost, pravidlo, záznam)",
    "bodyText": "Vlastní text",
    "header": "Hlavička",
    "headerName": "Název",
    "headerValue": "Hodnota",
    "slackUrl": "URL webhooku Slacku",
    "slackText": "Zpráva"
  },
  "wait": {
    "for": "Počkat",
    "max": "Až 30 dnů",
    "amount": "Počet",
    "unit": "Jednotka"
  },
  "modal": {
    "title": "Nové pravidlo",
    "subtitle": "Spouštějte pracovní postupy automaticky, když se něco stane.",
    "name": "Název pravidla",
    "namePlaceholder": "např. Přivítat nové registrace",
    "when": "Když (spouštěč)",
    "then": "Pak (akce)",
    "enable": "Ihned zapnout",
    "enableBody": "Začne běžet hned po vytvoření pravidla",
    "cancel": "Zrušit",
    "create": "Vytvořit pravidlo",
    "doneTitle": "Pravidlo vytvořeno",
    "doneBody": "Vaše pravidlo je aktivní a spustí se, až bude příště vyvoláno.",
    "savedTitle": "Pravidlo uloženo",
    "savedBody": "Dokončete jeho kroky a pak ho zapněte.",
    "done": "Hotovo",
    "trigger": {
      "recordCreated": "Záznam je vytvořen",
      "recordUpdated": "Záznam je aktualizován",
      "recordDeleted": "Záznam je smazán",
      "schedule": "Podle plánu",
      "figure": "Číslo překročí hranici"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "Hledat tabulky…",
    "tableEmpty": "Žádná odpovídající tabulka",
    "figure": {
      "board": "Nástěnka",
      "pickBoard": "Vyberte nástěnku",
      "card": "Číslo",
      "pick": "Vyberte číslo",
      "none": "Tato nástěnka nemá žádná samostatná čísla",
      "direction": "Směr",
      "above": "nad",
      "below": "pod",
      "change": "změní o %",
      "line": "Hranice"
    }
  },
  "logs": {
    "title": "Protokoly postupů",
    "subtitle": "Historie spuštění vašich automatizací.",
    "refresh": "Obnovit",
    "kpi": {
      "runsToday": "Dnešní běhy",
      "success": "Úspěšnost",
      "failed": "Selhalo",
      "avgDuration": "Prům. trvání"
    },
    "filter": {
      "all": "Vše",
      "success": "Úspěšné",
      "failed": "Selhané",
      "running": "Běžící"
    },
    "status": {
      "success": "Úspěch",
      "failed": "Selhalo",
      "running": "Běží",
      "pending": "Začne {when}",
      "waiting": "Čeká · pokračuje {when}",
      "skipped": "Přeskočeno",
      "cancelled": "Zrušeno"
    },
    "trigger": "Spouštěč",
    "duration": "Trvání",
    "started": "Začátek",
    "trace": "Průběh spuštění",
    "loadOlder": "Načíst starší",
    "empty": {
      "title": "Zatím žádné běhy",
      "filtered": "Za posledních 7 dnů žádné běhy „{status}“"
    },
    "select": "Vyberte běh a uvidíte jeho průběh",
    "justNow": "právě teď"
  },
  "trace": {
    "trigger": "záznam = {label} · {summary}",
    "scheduleTick": "tik · {stamp}",
    "evaluated": "vyhodnoceno → {result}",
    "stopped": "vyhodnoceno → false · zastaveno",
    "branch": "zvolena větev „{label}“",
    "wait": "pokračuje {stamp}",
    "wouldWait": "Čekalo by {duration}",
    "email": {
      "ok": "{smtp} · doručeno na {to}",
      "fail": "CHYBA · {reason}",
      "would": "Odeslalo by „{subject}“ na {to}",
      "noSmtp": "SMTP není nastaveno — Nastavení → E-mail",
      "noRecipient": "Bez příjemce: {column} je prázdné",
      "unfilled": "nic nevyplnilo {names}"
    },
    "notif": {
      "ok": "upozorněno {count, plural, one {# člověk} few {# lidé} many {# lidí} other {# lidí}}"
    },
    "create": {
      "ok": "vytvořeno {label}"
    },
    "update": {
      "ok": "nastaveno {pairs}"
    },
    "write": {
      "would": "Nastavilo by {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} ms",
      "fail": "{method} {path} → {status}",
      "would": "Provedlo by {method} {url}"
    },
    "stop": "Zastaveno zde",
    "undone": "Vráceno zpět, než se spustilo",
    "gone": "Záznam už neexistuje",
    "ruleOff": "Pravidlo bylo během čekání vypnuto",
    "skipped": "—",
    "document": {
      "ok": "doklad nakreslen · {number}",
      "skipped": "žádný doklad nenakreslen · {reason}",
      "would": "Nakreslil by {kind} · {name}",
      "off": "přiřazení je vypnuté · {name}"
    },
    "text": {
      "queued": "SMS zařazena do fronty pro {to}",
      "held": "SMS pro {to} pozdržena do {at}: mimo časy odesílání",
      "would": "Odeslalo by SMS na {to}",
      "wouldHold": "Pozdrželo by SMS pro {to} do {at}: mimo časy odesílání",
      "notSent": "SMS nebyla odeslána: {reason}",
      "reason": {
        "number": "číslo nelze přečíst",
        "cannotReceive": "toto číslo nemůže přijímat SMS",
        "country": "do této země se SMS neposílají",
        "kind": "tento druh SMS odtud nelze odeslat",
        "stopped": "tato osoba si nepřeje další SMS",
        "noConsent": "tato osoba nesouhlasila se SMS",
        "template": "šablonu nebo hodnotu v ní nelze odeslat",
        "unfilled": "zástupný znak nemá hodnotu",
        "optOut": "pro tohoto odesílatele nelze uvést způsob odhlášení",
        "notConnected": "není připojen žádný poskytovatel SMS",
        "off": "SMS jsou na tomto serveru vypnuté",
        "limit": "dnešní limit SMS je vyčerpán",
        "hours": "časy odesílání by ji pozdržely příliš dlouho",
        "sample": "toto je ukázkový řádek",
        "open": "dřívější odeslání tohoto kroku je stále otevřené"
      }
    }
  },
  "dur": {
    "ms": "{ms} ms",
    "s": "{s} s",
    "none": "—"
  },
  "saved": {
    "h": "{h} h",
    "m": "{m} min"
  },
  "shipped": {
    "addOns": "Z vašich doplňků",
    "apps": "Z vašich aplikací",
    "partOff": "Tato část je vypnutá, takže se její pravidla nespouštějí.",
    "edited": "Změněno vámi",
    "copy": "Upravit kopii",
    "readOnly": "Toto pravidlo přišlo s {name}. Zde jej zapnete nebo vypnete; chcete-li změnit, co dělá, upravte kopii."
  },
  "heldBack": {
    "note": "Aktualizace toto pravidlo vypnula. Nikdy předtím nefungovalo, protože hledá text s podtržítkem, znakem procenta nebo zpětným lomítkem. Při vypnutí {count, plural, one {odpovídal # záznam} few {odpovídaly # záznamy} many {odpovídalo # záznamu} other {odpovídalo # záznamů}}. Zapněte je, pokud se má pro odpovídající záznamy spustit."
  },
  "addOn": {
    "gone": "Doplněk {name} už není nainstalován.",
    "goneNote": "Krok si ponechá své nastavení. Když se doplněk vrátí, krok bude znovu fungovat; do té doby pravidlo nelze zapnout.",
    "noRight": "Vaše role nesmí přidávat řádky pro {name}, takže vaše pravidlo tento krok použít nemůže.",
    "optional": "{label} (volitelné)",
    "choose": "Vyberte…",
    "fillWith": "Vyplnit „{label}“ čím",
    "fromColumn": "Sloupec záznamu",
    "typedAddress": "Zadaná adresa",
    "typedNumber": "Zadané číslo",
    "noRows": "Tabulka doplňku tu není, není z čeho vybírat.",
    "findRow": "Najít…",
    "noRow": "Nic neodpovídá.",
    "personRecord": "Samotný záznam {record}",
    "personLink": "{link} záznamu {record}",
    "noPerson": "Z tohoto záznamu se nedostanete k nikomu: jeho tabulka neobsahuje osoby a žádný z jeho odkazů nevede do tabulky osob."
  },
  "assistant": {
    "changed": "{name} změnil toto pravidlo.",
    "undo": "Vrátit změnu, kterou provedl {name}",
    "addedBy": "Přidal {name}"
  },
  "digest": {
    "help": "Jeden e-mail pro každého, jen s řádky, které jsou jeho a které smí číst. Odešle se v čase, který si dotyčný zvolil pro souhrny, jinak při běhu pravidla.",
    "sectionKey": "Název oddílu (uvádí jej blok řádků v šabloně)",
    "chooseTable": "Vyberte tabulku…",
    "owner": "Řádky, kde je tato osoba jako",
    "readable": "Každý řádek, ke kterému se osoba dostane, ať patří komukoli. Ponecháno, jak je.",
    "conditions": "{count, plural, one {A # další podmínka, ponechaná beze změny.} few {A # další podmínky, ponechané beze změny.} many {A # další podmínky, ponechané beze změny.} other {A # dalších podmínek, ponechaných beze změny.}}",
    "withinYear": "Jen řádky z letošního roku podle {column}, podle kalendáře firmy. Ponecháno beze změny.",
    "withinDays": "{count, plural, one {Jen řádky z dneška podle {column}, podle kalendáře firmy. Ponecháno beze změny.} few {Jen řádky z posledních # dnů podle {column}, podle kalendáře firmy. Ponecháno beze změny.} many {Jen řádky z posledních # dne podle {column}, podle kalendáře firmy. Ponecháno beze změny.} other {Jen řádky z posledních # dnů podle {column}, podle kalendáře firmy. Ponecháno beze změny.}}",
    "limit": "Nejvýše tolik řádků",
    "removeSection": "Odebrat tento oddíl",
    "addSection": "Přidat oddíl",
    "sendEmpty": "Odeslat, i když není co vypsat",
    "sendEmptyBody": "Vypnuto: kdo nemá v žádném oddílu řádek, nedostane e-mail",
    "readAt": "Údaje načteny: {when}."
  },
  "appFilter": {
    "note": "Zobrazují se jen pravidla aplikace {app}.",
    "clear": "Zobrazit všechna pravidla"
  },
  "listed": {
    "summary": "lidé uvedení v {table}",
    "option": "Lidé uvedení u tohoto záznamu",
    "pick": "Uvedeni v",
    "choose": "Vyberte tabulku…",
    "help": "Z uvedených lidí dostanou zprávu jen ti, kdo se mohou přihlásit a tento záznam otevřít. Záznam, u kterého nikdo uveden není, nikoho neupozorní a běh to uvede."
  },
  "mailClass": {
    "label": "Druh e-mailu",
    "marketing": "Marketingový e-mail",
    "service": "Servisní e-mail",
    "help": "Servisní e-mail (nabídka, účtenka, rezervace) dojde i lidem na seznamu „Neposílat e-maily“. Marketingový nikdy.",
    "why": "Proč píšete",
    "newsletter": "Newsletter",
    "surveys": "Průzkumy",
    "subMarketing": "Marketingový e-mail · {purpose}",
    "subService": "Servisní e-mail",
    "recheck": "Při odeslání znovu ověří souhlas a seznam „Neposílat e-maily“.",
    "older": "Uloženo dřív, než e-maily měly druh: odejde jako servisní, dokud nevyberete."
  },
  "companyFill": {
    "label": "Doplnit firmu",
    "desc": "Prázdné údaje z bezplatných rejstříků",
    "title": "Doplnit firmu · {addOn}",
    "by": "Hledat podle",
    "byValue": "Čísla firmy, jinak názvu a města",
    "registers": "Rejstříky",
    "registersOnly": "Pravidla používají jen bezplatné rejstříky. Weby, placené zdroje a hledání lidí se čtou jen tehdy, když někdo klikne na Doplnit.",
    "emptyOnly": "Vyplní jen prázdná pole. Nic, co někdo napsal, se nezmění.",
    "budget": "Pravidla smí denně hledat nejvýše 50krát v každém rejstříku.",
    "pick": "Rejstříky · vyberte jeden",
    "summary": "Prázdné údaje z {registers}"
  },
  "text": {
    "characters": "znaků",
    "checked": "Při odesílání se kontroluje souhlas, seznam bez SMS, doba odesílání a dnešní limit. SMS, která nesmí odejít, se přeskočí a běh pokračuje.",
    "estimate": "odhad pro ukázkový záznam",
    "fillWith": "Text, nebo sloupec záznamu",
    "noMoment": "Bez okamžiku: odeslat, kdykoli to doba odesílání dovolí",
    "noProvider": "Nejdřív připojte poskytovatele v části SMS.",
    "noTemplates": "Žádná aplikace zatím nenainstalovala šablonu SMS.",
    "notAfter": "Nikdy neodesílat po",
    "openTexts": "Otevřít SMS",
    "segments": "segmentů",
    "standard": "Standardní",
    "template": "Šablona SMS",
    "to": "Sloupec s telefonním číslem",
    "unicode": "Unicode"
  }
} as const;
