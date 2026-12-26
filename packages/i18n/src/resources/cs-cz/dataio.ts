// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "Zpět",
  "import": {
    "stepUpload": "Nahrát",
    "stepMap": "Namapovat sloupce",
    "stepValidate": "Ověřit",
    "stepRun": "Importovat a zkontrolovat",
    "targetLabel": "Cílová tabulka",
    "targetPlaceholder": "Vyberte stránku tabulky…",
    "notATable": "Tato stránka není tabulka — vyberte stránku tabulky, do které se má importovat.",
    "dropTitle": "Přetáhněte sem soubor CSV k importu",
    "dropHint": "CSV do 32 MB — první řádek musí být hlavička",
    "skipTarget": "Neimportovat",
    "mapHint": "{count} datových řádků v {file} — vyberte cíl pro každý sloupec.",
    "validating": "Ověřování…",
    "toValidate": "Ověřit",
    "validateFailed": "Ověření se nezdařilo.",
    "validationSummary": "{valid} z {total} řádků připraveno k importu — {invalid} bude přeskočeno.",
    "allValid": "Všechny řádky prošly ověřením",
    "run": "Spustit import",
    "runSkipping": "Importovat {valid} řádků (přeskočit {invalid})",
    "progressLabel": "Průběh importu",
    "running": "Importuje se…",
    "kpiTotal": "Řádků v souboru",
    "kpiCreated": "Vytvořeno",
    "kpiUpdated": "Aktualizováno",
    "kpiSkipped": "Přeskočeno",
    "inconsistent": "Čísla importu nesedí — celkem se musí rovnat vytvořeno + aktualizováno + přeskočeno.",
    "downloadErrors": "Stáhnout report přeskočených řádků (CSV)",
    "runFailed": "Import se nezdařil.",
    "pasteLabel": "Nebo vložte řádky zkopírované z tabulky",
    "pasteFirstRow": "První řádek obsahuje názvy sloupců",
    "pasteUse": "Použít tyto řádky",
    "matchLabel": "Párovat podle",
    "matchNone": "Ničeho: každý řádek je nový",
    "matchHint": "Řádek, jehož hodnota v tomto sloupci už v tabulce je, se nepřidá podruhé.",
    "matchUnmapped": "Řádky nelze párovat podle sloupce {column}: není na něj namapován žádný sloupec souboru.",
    "whenHereLabel": "Řádky, které už tu jsou",
    "whenHereSkip": "Nechat je, jak jsou",
    "whenHereUpdate": "Aktualizovat je",
    "previewNew": "Nový",
    "previewHere": "Už tu je",
    "previewRefused": "Odmítnuto",
    "previewLine": "Řádek {row}",
    "previewEarlier": "Stejné jako řádek {line}",
    "previewCapped": "Prošlo se jen prvních {judged} z {total} řádků. Ostatní se posoudí při spuštění importu.",
    "previewHooksNotRun": "Řádky této tabulky kontroluje i vlastní kód tohoto projektu. Spouští se až při importu, takže může zde zobrazený řádek ještě odmítnout.",
    "previewShowMore": "Zobrazit další",
    "previewFailed": "Řádky se před importem nepodařilo projít.",
    "nothingToBring": "Nic odsud by se neimportovalo.",
    "reviewAlreadyHere": "Už tu byly a zůstaly beze změny: {count}",
    "targetFailed": "Tuto stránku se nepodařilo otevřít.",
    "noImportRight": "Nemáte právo importovat do tabulky {table}. Požádejte o něj správce.",
    "noReadToMatch": "Porovnání řádků s těmi, které už v tabulce jsou, vyžaduje právo číst tabulku {table}. Neporovnávejte podle ničeho, nebo o právo požádejte správce.",
    "noUpdateRight": "Nemáte právo měnit řádky v tabulce {table}. Ponechte řádky, které už tu jsou, beze změny, nebo o ně požádejte správce.",
    "tooLarge": "To je víc, než import přijme: nejvýše 32 MB.",
    "issueRequired": "{column}: prázdné, ale hodnota je povinná",
    "issueBadNumber": "{column}: není číslo",
    "issueBadBoolean": "{column}: není ano ani ne",
    "issueBadDate": "{column}: není datum",
    "issueBadJson": "{column}: není platný JSON",
    "issueOther": "{column}: {message}",
    "issueExample": "Například „{value}“ na řádku {row}.",
    "issueExampleLine": "Například na řádku {row}.",
    "summaryNew": "{count, plural, one {Importuje se # nový řádek.} few {Importují se # nové řádky.} many {Importuje se # nového řádku.} other {Importuje se # nových řádků.}}",
    "summaryNewAndUpdate": "{created, plural, one {Importuje se # nový řádek} few {Importují se # nové řádky} many {Importuje se # nového řádku} other {Importuje se # nových řádků}} a {updated, plural, one {# stávající se aktualizuje.} few {# stávající se aktualizují.} many {# stávajícího se aktualizuje.} other {# stávajících se aktualizuje.}}",
    "summaryUpdateOnly": "{count, plural, one {Aktualizuje se # řádek, který tu už je.} few {Aktualizují se # řádky, které tu už jsou.} many {Aktualizuje se # řádku, které tu už jsou.} other {Aktualizuje se # řádků, které tu už jsou.}}",
    "restHere": "{count} už tu je a zůstane beze změny",
    "restRefused": "{count} odmítnuto",
    "runNew": "{count, plural, one {Importovat # nový řádek} few {Importovat # nové řádky} many {Importovat # nového řádku} other {Importovat # nových řádků}}",
    "runNewAndUpdate": "Importovat {created, plural, one {# nový řádek} few {# nové řádky} many {# nového řádku} other {# nových řádků}} a aktualizovat {updated}",
    "runUpdateOnly": "{count, plural, one {Aktualizovat # řádek} few {Aktualizovat # řádky} many {Aktualizovat # řádku} other {Aktualizovat # řádků}}"
  },
  "exports": {
    "tableLabel": "Tabulka",
    "tablePlaceholder": "Vyberte tabulku…",
    "notATable": "Tato stránka není tabulka — vyberte stránku tabulky k exportu.",
    "formatLabel": "Formát",
    "create": "Exportovat",
    "createFailed": "Export se nepodařilo vyžádat.",
    "retention": "Exporty se uchovávají 30 dní, poté vyprší.",
    "statusProcessing": "Zpracovává se…",
    "statusReady": "Hotovo — {rows} řádků · stáhnete klepnutím",
    "statusFailed": "Nezdařilo se — {error}",
    "statusCancelled": "Zrušeno",
    "statusExpired": "Vypršelo",
    "emptyTitle": "Zatím žádné exporty",
    "emptyBody": "Vyžádejte si jeden výše — artefakty se zde objeví se svým stavem.",
    "new": "Nový export",
    "leaveReport": {
      "sampleSkipped": "{count, plural, one {Vynechán # řádek o ukázkové osobě. V souboru jsou jen skuteční zaměstnanci.} few {Vynechány # řádky o ukázkových osobách. V souboru jsou jen skuteční zaměstnanci.} many {Vynecháno # řádku o ukázkových osobách. V souboru jsou jen skuteční zaměstnanci.} other {Vynecháno # řádků o ukázkových osobách. V souboru jsou jen skuteční zaměstnanci.}}"
    }
  },
  "builder": {
    "title": "Nový export",
    "subtitle": "Vyberte tabulku, zvolte sloupce, zkontrolujte soubor, exportujte.",
    "cancel": "Zrušit",
    "backToExports": "Zpět na Exporty dat",
    "basedOn": "Podle {name}",
    "noAccess": {
      "title": "Zatím není co exportovat",
      "body": "Nemáte právo exportu k žádné tabulce tohoto připojení. Požádejte správce, aby ho udělil v sekci {link}.",
      "link": "Role a přístup"
    },
    "step": "Krok {n} ze 3",
    "steps": {
      "source": "Zdroj",
      "columns": "Sloupce",
      "preview": "Náhled"
    },
    "continue": "Pokračovat",
    "export": "Exportovat",
    "back": "Zpět",
    "hint": {
      "chooseTable": "Pro pokračování vyberte tabulku.",
      "fromAll": "Začíná se všemi sloupci tabulky {table}.",
      "fromPage": "Začíná se stránkou vázanou na {table}.",
      "noColumns": "Pro pokračování přidejte alespoň jeden sloupec.",
      "dupes": "Dva sloupce mají stejné záhlaví. Pro pokračování jeden přejmenujte.",
      "order": "{n} sloupců bude zapsáno v tomto pořadí.",
      "readSample": "Před exportem si přečtěte ukázku.",
      "downloads": "Soubor se stáhne z Exportů dat, jakmile bude hotový."
    },
    "source": {
      "title": "Která tabulka?",
      "search": "Hledat tabulky…",
      "meta": "{rows} řádků · {cols} sloupců",
      "metaNoRows": "{cols} sloupců",
      "usedBy": "Používá {n, plural, one {# stránka} few {# stránky} other {# stránek}}",
      "locked": "Bez práva exportu",
      "lockedToast": "Nemáte právo exportu k tabulce {table}"
    },
    "startFrom": {
      "title": "Začít od",
      "body": "Zvolte, kde seznam sloupců začíná. V dalším kroku můžete vše změnit.",
      "all": "Všechny sloupce tabulky {table}",
      "page": "Sloupce stránky — {page}",
      "pageMeta": "{page} · {n} sloupců · {linked} propojených · {totals, plural, one {# součet} few {# součty} other {# součtů}}",
      "none": "Na tuto tabulku není vázána žádná stránka"
    },
    "columns": {
      "title": "Co bude v souboru.",
      "add": "Přidat sloupce",
      "inFile": "Ve vašem souboru",
      "summary": "{n} sloupců · {linked} propojených · {totals, plural, one {# součet} few {# součty} other {# součtů}}",
      "reset": "Obnovit sloupce tabulky",
      "removeAll": "Odebrat vše",
      "empty": {
        "title": "Zatím žádné sloupce",
        "body": "Přidejte sloupce z panelu, nebo obnovte vlastní sloupce tabulky."
      },
      "dragTitle": "Přetáhněte pro změnu pořadí, nebo použijte šipky",
      "reorder": "Přesunout {header}",
      "headerLabel": "Záhlaví v souboru",
      "masked": "Exportuje se jako •••••, pokud nemáte právo odkrytí",
      "dupe": "Toto záhlaví používá jiný sloupec",
      "removeTitle": "Odebrat ze souboru",
      "remove": "Odebrat {header}"
    },
    "browser": {
      "search": "Hledat sloupce…",
      "broken": "Tento odkaz už nelze přeložit — začněte znovu.",
      "brokenBack": "Zpět na všechny tabulky",
      "suggested": "Doporučeno",
      "fromTable": "Z tabulky {table}",
      "fromTheTable": "Z tabulky",
      "readOnly": "Sloupec jen pro čtení",
      "noMatch": "Hledání neodpovídá žádný sloupec.",
      "allIn": "Všechny sloupce této tabulky už jsou ve vašem souboru.",
      "linked": "Z propojených tabulek",
      "budget": "{used} z {max}",
      "inbound": "Tabulky, které sem odkazují",
      "via": "přes {column}",
      "count": "Počet",
      "aggregate": "Agregace",
      "add": "Přidat",
      "singleNote": "Min a Max berou jeden sloupec.",
      "limit": "Limit dosažen — odeberte jeden, abyste mohli přidat další",
      "fourMax": "Nejvýše čtyři sloupce",
      "pickNumeric": "Nejprve vyberte číselný sloupec",
      "already": "{header} už je ve vašem souboru",
      "added": "{header} přidáno",
      "calculated": "Vypočítané",
      "hop": "Přidejte sloupec, nebo sledujte další odkaz dál.",
      "hopLimit": "Tři skoky jsou limit. Přidejte sloupec zde, nebo se vraťte.",
      "addName": "Přidat {name}",
      "noRead": "Bez práva čtení"
    },
    "calc": {
      "arith": "Sečíst nebo odečíst dva sloupce",
      "first": "První sloupec",
      "op": "Operátor",
      "second": "Druhý sloupec",
      "pct": "Procento z jednoho sloupce",
      "pctLabel": "Procento",
      "pctOf": "% z",
      "column": "Sloupec",
      "rule": "Pravidlo s prahem",
      "if": "Pokud",
      "isOver": "je nad",
      "then": "pak",
      "else": "jinak",
      "threshold": "Práh",
      "whenOver": "Hodnota při překročení",
      "otherwise": "Hodnota jinak",
      "needTwo": "Nejprve přidejte dva číselné sloupce",
      "needOne": "Nejprve přidejte číselný sloupec"
    },
    "gen": {
      "count": "Počet {table}",
      "countSrc": "počet {table} přes {column}",
      "foldSrc": "{fn} z {table}.{cols}",
      "linkedSrc": "{table}.{column} přes {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{pct}% z {a}",
      "ruleHeader": "{then} nebo {else}",
      "ruleSrc": "pokud {a} je nad {threshold}, pak {then}, jinak {else}",
      "sumOf": "Součet",
      "average": "Průměr",
      "min": "Min",
      "max": "Max"
    },
    "badge": {
      "key": "Klíč",
      "linked": "Propojeno",
      "count": "Počet",
      "sum": "Součet",
      "avg": "Průměr",
      "min": "Min",
      "max": "Max",
      "calculated": "Vypočítané",
      "masked": "Maskováno"
    },
    "fold": {
      "sum": "Součet",
      "avg": "Průměr",
      "min": "Min",
      "max": "Max"
    },
    "preview": {
      "title": "Zkontrolujte soubor a pak exportujte.",
      "fileName": "Název souboru",
      "format": "Formát",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "Řádky",
      "allRows": "Všechny řádky · {n}",
      "allRowsUnknown": "Všechny řádky",
      "viewRows": "Řádky uloženého pohledu",
      "savedView": "Uložený pohled",
      "viewLabel": "{name} · {filters} filtrů · {rows} řádků",
      "viewLabelNoRows": "{name} · {filters} filtrů",
      "headerRow": "Řádek záhlaví",
      "tabTable": "Tabulka",
      "tabRaw": "Surový soubor",
      "sample": "Ukázka {n} řádků · obnoveno {when}",
      "justNow": "právě teď",
      "minutesAgo": "{n, plural, one {před # minutou} few {před # minutami} other {před # minutami}}",
      "refresh": "Obnovit",
      "failed": "Ukázku se nepodařilo načíst.",
      "failedTimeout": "Připojení odpovídalo příliš pomalu. Samotný export neproběhl.",
      "retry": "Zkusit znovu",
      "headerOnly": "Soubor bude obsahovat jen řádek záhlaví."
    },
    "summary": {
      "title": "Soubor",
      "columns": "Sloupce",
      "rows": "Řádky",
      "size": "Odhadovaná velikost",
      "retention": "Uchování",
      "kept": "Uchováno 30 dní",
      "fileName": "Název souboru"
    },
    "warn": {
      "title": "Dobré vědět",
      "masked": "{n, plural, one {# sloupec se exportuje} few {# sloupce se exportují} other {# sloupců se exportuje}} maskovaně",
      "search": "Tento pohled má hledaný výraz, který export nemůže přenést",
      "noRows": "Tato tabulka teď nemá žádné řádky"
    },
    "started": {
      "preparing": "Připravuje se {file} · {rows} řádků",
      "ready": "Hotovo · {rows} řádků",
      "noteBusy": "Objeví se v Exportech dat a odtud půjde stáhnout, jakmile bude hotový.",
      "noteReady": "Hotovo. Najdete ho i v Exportech dat, pokud se k němu chcete vrátit později.",
      "download": "Stáhnout {format}",
      "busy": "Připravuje se soubor…",
      "another": "Exportovat další",
      "failed": "Export selhal."
    },
    "toast": {
      "started": "Export spuštěn"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, one {# hodina} few {# hodiny} many {# hodiny} other {# hodin}}",
      "days": "{count, plural, one {# den} few {# dny} many {# dne} other {# dní}}",
      "months": "{count, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}",
      "years": "{count, plural, one {# rok} few {# roky} many {# roku} other {# let}}"
    },
    "keep": {
      "from": "{period} od {column}",
      "while": "Dokud osobu drží něco z toho ({tables}), potom {period} od konce posledního, nebo od {column}, je-li to později. Řádky o někom, koho nic z toho nikdy nedrželo, zůstávají",
      "untilDeleted": "Dokud to někdo nesmaže",
      "untilRead": "Do přečtení, potom ještě {period}",
      "session": "Dokud se neodhlásíte, nejvýše {period}",
      "floor": "{period}, a nikdy méně než rok, dokud se záznamy zapisují do protokolu"
    },
    "then": {
      "delete": "Potom smazáno",
      "empty": "Potom se vyprázdní {columns} a zbytek zůstane",
      "bundle": "Potom smazáno spolu s rokem dovolené"
    },
    "law": {
      "tax": "Tyto záznamy vyžaduje daňový zákon: výmaz je ponechá až do konce lhůty.",
      "health": "Tyto záznamy vyžaduje zdravotnický zákon: výmaz je ponechá až do konce lhůty.",
      "contract": "Tyto záznamy vyžaduje smluvní právo: výmaz je ponechá až do konce lhůty.",
      "safety": "Tyto záznamy vyžaduje zákon o bezpečnosti: výmaz je ponechá až do konce lhůty.",
      "workingTime": "Tyto záznamy vyžadují předpisy o pracovní době: výmaz je ponechá až do konce lhůty."
    },
    "readers": {
      "qualified": "{role} ({limits})",
      "none": "Žádná role to nečte",
      "private": "Jen osoba, které se to týká",
      "you": "Vy",
      "maker": "Ten, kdo soubor vytvořil"
    },
    "limits": {
      "own": "vlastní záznamy",
      "team": "záznamy svého týmu",
      "some": "některé záznamy",
      "columns": "některé sloupce"
    },
    "table": {
      "named": "Číst ji může jen role, která tuto tabulku výslovně jmenuje.",
      "logged": "Každé otevření se zapíše do protokolu čtení."
    },
    "server": {
      "activity-log": "Protokol aktivit: kdo změnil záznam a kdy",
      "read-log": "Protokol čtení: kdo otevřel sledovaný záznam a kdy",
      "sign-ins": "Přihlášení na obrazovky aplikace: kdy, bez adresy a zařízení",
      "notifications": "Oznámení, která vám přišla, a kdy jste je přečetli",
      "sessions": "Vaše přihlášené relace",
      "exports": "Soubory, které zaměstnanci exportují z tabulky"
    },
    "always": {
      "top-administrator": "Osoba, která provozuje tento server, může technicky otevřít cokoli. Pokaždé, když přes Adminium otevře sledovaný záznam, zapíše se to do protokolu čtení.",
      "outside-the-log": "Kdo má přímý přístup k databázi nebo k disku serveru, je mimo to, co může jakákoli aplikace zaznamenat.",
      "holds": "Záznam pod blokací se uchová i po své lhůtě, dokud se blokace nezruší.",
      "away-colleagues": "Když jste nepřítomni, kolegové vidí jen to, že nejste přítomni, a jen do dneška. Důvod nevidí nikdy.",
      "away-planned": "Volno, které ještě nezačalo, vidí kolegové jako „Nepřítomen“.",
      "away-managers": "Váš vedoucí a personální oddělení vidí celá data i druh.",
      "account-number": "Vedoucí vidí na záznamech svých podřízených interní číslo účtu. Nikoho nejmenuje a nic neotevírá.",
      "exports-name-no-row": "Export nejmenuje žádný záznam, takže se při výmazu neprohledává. Smaže se, když skončí jeho lhůta."
    }
  },
  "myData": {
    "about": "Tento soubor obsahuje to, co je uloženo pod e-mailovou adresou, kterou jste se přihlásili.",
    "alone": "Tyto záznamy byly nalezeny jen podle adresy. Nic na nich neříká, čí jsou. Pokud adresu používá i někdo jiný, mohou být jeho:",
    "entries": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}",
    "others": "Záznamy se jménem někoho jiného zde nejsou. Zda je o vás uloženo ještě něco, vám řekne firma."
  }
} as const;
