// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/studio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "addOns": {
    "browse": {
      "all": "Vše",
      "bundled": "Na tomto serveru",
      "categories": "Kategorie",
      "discard": "Discard",
      "download": "Download",
      "emptyBody": "This build shipped none, and the online catalogue is off.",
      "emptyOnlineBody": "Online katalog je zapnutý, ale poslední kontrola nic nenašla. Zkuste vyhledat novinky.",
      "emptyTitle": "No add-ons available",
      "install": "Install",
      "missing": "Chybí",
      "missingBody": "Jeho soubory na tomto serveru nejsou, takže se z něj nenačte nic.",
      "needsNewer": "Vyžaduje Adminium {version} nebo novější",
      "noMatchBody": "Tomuto hledání a kategorii neodpovídá žádný doplněk.",
      "noMatchTitle": "Žádná shoda",
      "offline": "Zobrazují se doplňky, které už jsou na tomto serveru. Procházení online je vypnuté a nic zde nekontaktovalo internet.",
      "online": "Includes add-ons from the online catalogue. Checking for newer versions is a separate action.",
      "refresh": "Check for newer",
      "search": "Hledat doplňky",
      "title": "Available",
      "toggle": "Browse the online catalogue",
      "upgrade": "v{version} available",
      "upgradeAction": "Aktualizovat",
      "getting": "Stahuji…",
      "onlineList": "Co nabízí adminium.dev a co už na tomto serveru je. Instalace doplněk stáhne a zeptá se, než cokoli přidá.",
      "offLine": "Seznam z adminium.dev je na tomto serveru vypnutý. Jeho zobrazení požádá adminium.dev o seznam, čímž se dozví adresu tohoto serveru, čas a verzi Adminium. Instalace doplňku ten doplněk jmenuje.",
      "showAvailable": "Zobrazit, co je k dispozici",
      "fetchingTitle": "Načítám seznam",
      "fetchingBody": "Ptám se adminium.dev, co je k dispozici. Chvíli to potrvá."
    },
    "card": {
      "needsApiKey": "Vyžaduje API klíč",
      "needsOauth": "Připojuje se přes OAuth",
      "by": "od {author}",
      "comingSoon": "Již brzy",
      "notYet": "Zatím není k dispozici",
      "updated": "Aktualizováno {date}"
    },
    "category": {
      "artwork": "Grafika",
      "data": "Data",
      "delivery": "Doprava",
      "email": "E-mail",
      "marketing": "Marketing",
      "payments": "Platby"
    },
    "confirm": {
      "cancel": "Cancel",
      "close": "Close",
      "discard": "Discard",
      "discardBody": "The downloaded files are deleted. Nothing was installed, so nothing else changes — you can download it again whenever you like.",
      "discardTitle": "Discard this download",
      "disconnect": "Disconnect",
      "disconnectBody": "Its keys are deleted and it stops making calls. Every table and every row it created stays exactly as it is, and you can reconnect at any time.",
      "disconnectTitle": "Disconnect this add-on",
      "uninstall": "Uninstall",
      "uninstallBody": "Its keys are deleted and its files are removed from this server. Every table and every row it created stays exactly as it is. You can install it again later.",
      "uninstallTitle": "Uninstall this add-on",
      "updateTitle": "Aktualizovat na {version}",
      "updateBody": "Tato verze mění vlastní tabulky doplňku. Nic z toho, co máte, se neodebere; dokud aktualizace neskončí, doplněk nic nedělá.",
      "update": "Aktualizovat",
      "updatePublicBody": "Tato verze by veřejnosti otevřela z doplňku víc. Aktualizujte bez zaškrtnutí a nic nového se neotevře.",
      "updateRolesBody": "Tato verze umožní rolím aplikací víc s tabulkami doplňku. Před aktualizací zkontrolujte, co která získá.",
      "updateCopyTitle": "Aktualizovat {addOn} na {database} na {version}",
      "updateCopyOf": "Kopie {n} z {total}. Každá kopie běží ve stejné verzi, proto se aktualizují jedna po druhé.",
      "updateWiderBody": "Tato verze ukazuje návštěvníkům víc přes endpointy, které už používají. Před aktualizací zkontrolujte, co každý ukazuje."
    },
    "connect": {
      "apiKey": "API key",
      "submit": "Connect"
    },
    "consent": {
      "cancel": "Cancel",
      "close": "Close",
      "confirm": "Install",
      "hosts": "Attach to",
      "loading": "Working out what this would do…",
      "subtitle": "What this add-on will do, before it can do it.",
      "title": "Install {name}",
      "database": "Která databáze?",
      "databaseHelp": "Tento doplněk má vlastní tabulky a všechny jsou v jedné databázi. Později ho nelze přesunout.",
      "databasePick": "Vyberte databázi"
    },
    "error": "Something went wrong",
    "incomplete": {
      "tables": "při vytváření jeho tabulek",
      "seeds": "při přidávání řádků, kterými jeho tabulky začínají",
      "writers": "při přidávání jeho stránek, rolí a pravidel",
      "finish": "při dokončování",
      "body": "Instalace se zastavila {stage}. Nic nebylo vráceno zpět a nic se neztratilo: nainstalujte ho znovu a instalace se dokončí.",
      "update": "Aktualizace se zastavila v polovině. Nic nebylo vráceno zpět a dokud nebude dokončena, doplněk nic nedělá: aktualizujte ho znovu a dokončí se."
    },
    "installed": {
      "connected": "Connected",
      "disconnect": "Disconnect",
      "egress": "May contact: {hosts}",
      "emptyBody": "Install an add-on above and it will appear here with its hosts and connection.",
      "emptyTitle": "Nothing installed yet",
      "missing": "Chybí",
      "missingBody": "Jeho soubory na tomto serveru nejsou, takže se z něj nenačte nic. Nainstalujte jej znovu, nebo jej odeberte.",
      "untrusted": "Jeho kód se nenačetl: Adminium neví, kdo tento balíček vytvořil (není to balíček dodaný s touto verzí ani balíček z katalogu). Chcete-li ho používat, nainstalujte ho z katalogu.",
      "notLoaded": "Část jeho kódu se nenačetla. Důvod uvádí protokol serveru.",
      "notConnected": "Not connected",
      "off": "off",
      "on": "on",
      "title": "Installed",
      "uninstall": "Uninstall",
      "setUpInPayments": "Nastavit v Platbách",
      "paymentsWho": "Nastaví ho v Platbách někdo s oprávněním „Nastavit platby“.",
      "sourcesWhere": "Zdroje nastavte na jeho obrazovce Zdroje.",
      "sourceEgress": "{source} smí kontaktovat: {hosts}",
      "sourceWebsite": "{source}: Adminium čte web každé firmy samo"
    },
    "job": {
      "body": "Fetching and verifying. Nothing is installed until you say so.",
      "failed": "The download did not finish. Nothing was installed.",
      "title": "Downloading"
    },
    "plan": {
      "blocked": "This cannot be installed here",
      "needsColumns": "This add-on needs columns you do not have",
      "needsColumnsBody": "Adminium will not add columns to tables you already own. Add them yourself, then install.",
      "noData": "This add-on reads and writes no tables of its own.",
      "reuse": "This add-on will use tables you already have:",
      "willCreate": "This will create tables in your database",
      "willCreateBody": "Installing creates these tables. Uninstalling later leaves them, and their data, alone.",
      "database": "Jeho tabulky budou v databázi „{name}“.",
      "pages": "Stránky: {names}.",
      "roles": "Role: {names}. První dostanete vy, abyste mohli otevřít jeho stránky.",
      "lists": "Seznamy voleb: {names}.",
      "documents": "Rozvržení dokumentů: {count}.",
      "seeds": "Jeho tabulky začínají s několika vlastními řádky, které můžete změnit.",
      "makesTitle": "Instalace také přidá"
    },
    "settings": {
      "badJson": "Toto není platný JSON, takže se nic neuložilo.",
      "fillFailed": "Vlastní ovládací prvek nastavení tohoto doplňku se nepodařilo načíst. Nic z něj nebylo spuštěno.",
      "fillSaveFailed": "Tuto změnu se nepodařilo uložit. Nic se nezměnilo.",
      "notHere": "Tento doplněk není nainstalován",
      "notHereBody": "Tento doplněk zde není nainstalován, nebo jeho nastavení nespravujete. Správce ho může nainstalovat nebo svěřit jeho nastavení vaší roli.",
      "pageNamed": "Nastavení: {name}",
      "pageTitle": "Nastavení doplňku",
      "save": "Uložit nastavení",
      "title": "Nastavení"
    },
    "sideload": {
      "file": "Package file (.tgz)",
      "hint": "For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.",
      "sha": "Integrity (sha512-…)",
      "shaHint": "The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.",
      "submit": "Upload",
      "title": "Upload a package",
      "uploaded": {
        "title": "Nahráno: {name} {version}",
        "body": "Nainstalujte ho ze seznamu výše."
      },
      "untrusted": "Balíček je uložen a lze ho nainstalovat, ale Adminium neví, kdo ho vytvořil: jeho část, která rozhoduje při ukládání záznamu, se nespustí.",
      "untrustedCode": "Balíček je uložen a lze ho nainstalovat, ale Adminium neví, kdo ho vytvořil: kód, který spouští uvnitř Adminium, se nespustí. Chcete-li ho používat, nainstalujte ho z katalogu."
    },
    "subtitle": "Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "Stále se používá",
      "inUsePosting": "Pravidlo na tabulce „{table}“ mu předává řádky.",
      "inUsePrice": "Cenové pravidlo na tabulce „{table}“ se ho ptá na ceny.",
      "inUseFeature": "{app} ho používá pro „{feature}“. Nejprve ho pro {app} vypněte.",
      "pages": "Jeho stránky se odeberou: {names}.",
      "pagesKept": "Stránky, které jste upravili, zůstanou jako vaše vlastní: {names}.",
      "roles": "Jeho role se odeberou: {names}. Kdo některou má, přijde o ni ({count}).",
      "tables": "Jeho tabulky zůstanou, se všemi řádky: {names}.",
      "drop": "Smazat také jeho tabulky a vše, co v nich je. Tuto akci nelze vrátit zpět.",
      "type": "Chcete-li smazat jeho tabulky, zadejte {key}"
    },
    "upgradeNote": "Aktualizace zachová aplikace, ke kterým je doplněk připojen, i jeho stávající připojení.",
    "veto": {
      "body": "The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.",
      "title": "This deployment cannot browse online"
    },
    "public": {
      "title": "Veřejný přístup",
      "through": "Vaši zákazníci se k němu dostanou přes veřejný klíč aplikace, ke které je připojen: {refs}.",
      "link": "Vytvoří si vlastní klíč pro odkazy: kdo má odkaz, otevře právě ten jeden záznam a může ho jen číst.",
      "ownLink": "Vytvoří vlastní klíč odkazu: kdo má vlastní odkaz záznamu, otevře právě tento záznam a smí změnit jeho část, dokud je ve stavu, který doplněk uvádí.",
      "ownLinkRemove": "Vytvoří vlastní klíč odkazu: kdo má vlastní odkaz záznamu, otevře právě tento záznam a smí změnit jeho část nebo ho smazat, dokud je ve stavu, který doplněk uvádí.",
      "allow": "Povolit veřejný přístup",
      "allowHelp": "Bez zaškrtnutí se veřejnosti nic neotevře. Povolit to můžete později.",
      "cannot": "Povolit to může jen ten, kdo smí spravovat klíče API.",
      "askTitle": "Povolit veřejný přístup?",
      "askBody": "{name} je pro {app} zapnutý a nic z něj zatím není veřejně otevřeno. Povolením se na veřejný klíč aplikace {app} přidá: {refs}.",
      "askLater": "Teď ne",
      "askConfirm": "Povolit"
    },
    "forms": {
      "notVouched": "Balíček je uložen a lze ho nainstalovat, ale Adminium neví, kdo ho vytvořil: jeho formuláře se návštěvníkům neotevřou. Chcete-li je používat, nainstalujte ho z katalogu."
    },
    "copyFailed": "{database}, kopie {n} z {total}: {message}",
    "copiesDone": "{count, plural, one {Kopie před ní je aktualizovaná.} few {# kopie před ní jsou aktualizované.} many {# kopie před ní je aktualizovaných.} other {# kopií před ní je aktualizovaných.}} Pokračujte kliknutím na Aktualizovat."
  },
  "capability": {
    "importNoLiveHealth": "Bez živého databázového připojení — kontroly stavu a detekce driftu schématu nejsou pro tento zdroj dostupné.",
    "importNoRowCounts": "Soubory se schématem neobsahují počty řádků — seznam tabulek zobrazuje — místo smyšlených čísel.",
    "mysqlApproxRows": "Počty řádků v MySQL jsou odhady úložného enginu (odchylka až ±40 %) — zobrazují se se znakem ≈.",
    "mysqlFkEnum": "Metadata cizích klíčů a enumů jsou v MySQL slabší: tabulky MyISAM nedeklarují cizí klíče, enumy jsou sloupcové typy enum(…) a omezení CHECK vyžadují MySQL 8.0.16+ / MariaDB 10.2+.",
    "rowsApproximate": "Odhad úložného enginu — u InnoDB se může lišit až o ±40 %.",
    "rowsNoEstimate": "Engine pro tuto tabulku nenahlásil žádný odhad.",
    "rowsRunAnalyze": "Zatím žádný odhad — spusťte na databázi ANALYZE, aby se počty řádků doplnily.",
    "rowsUnavailable": "Soubory se schématem nemají živou databázi — počty řádků zůstanou neznámé, dokud nějakou nepřipojíte.",
    "sqliteCheckEnums": "SQLite nemá nativní typ enum — enumy se syntetizují z omezení CHECK (col IN (…)).",
    "sqliteNoComments": "SQLite nepodporuje komentáře sloupců — popisky přidejte v editoru přemapování schématu."
  },
  "design": {
    "adopt": {
      "action": "Přidat do aplikace",
      "done": "Vytvořeno {created} stránek, aktualizováno {updated}, {unchanged} už bylo aktuálních.",
      "everything": "Toto připojení už zobrazuje všechny tabulky, nebylo tedy třeba nic zahrnout.",
      "forbidden": "Vaše role může měnit schéma, ale ne generovat stránky. Požádejte správce se správou připojení, aby tyto tabulky přidal do aplikace.",
      "grants": "Žádná role nezíská přístup automaticky — udělte jej v Nastavení → Role.",
      "offer": "Nová tabulka nic nedělá, dokud nemá stránku. Přidat {tables} do aplikace?",
      "skippedEdited": "Ponechány beze změny, protože jste je upravili: {pages}."
    },
    "apply": "Použít",
    "brokenEnumValues": "Každá povolená hodnota u {columns} musí být vyplněná a odlišná od ostatních.",
    "ceiling": {
      "authorise": "Autorizovat tento přepis",
      "body": "{table} má přes {rows} řádků — víc, než Adminium přepisuje samo. Autorizovat to může jen Super Admin a tabulka bude po celou dobu přepisu zamčená.",
      "hint": "Napište název tabulky přesně tak, jak je uveden výše.",
      "notYours": "{table} má přes {rows} řádků. Přepis takového rozsahu může autorizovat jen Super Admin — požádejte ho, nebo změnu proveďte v servisním okně vlastními nástroji.",
      "prompt": "Pro autorizaci přepisu napište {table} znovu"
    },
    "column": {
      "default": "Výchozí hodnota",
      "defaultValue": "Hodnota",
      "help": "Co tato nastavení znamenají?",
      "length": "Délka",
      "link": "Odkazuje na",
      "linkHelp": "Propojte to s řádkem v jiné tabulce.",
      "linkTypeNote": "Typ odpovídá klíči propojené tabulky.",
      "name": "Název",
      "namePlaceholder": "client_id",
      "noLink": "Nic",
      "onDelete": "Když je propojený řádek smazán",
      "precision": "Přesnost",
      "primaryKey": "Primární klíč",
      "remove": "Odebrat {name}",
      "required": "Povinné",
      "type": "Typ",
      "unique": "Jedinečné"
    },
    "confirm": {
      "body": "Tato změna zahodí data nebo odstraní objekt. Adminium ji nedokáže vrátit zpět.",
      "cancel": "Zrušit",
      "close": "Zavřít",
      "confirm": "Použít změny",
      "prompt": "Pro potvrzení napište {word}",
      "title": "Použít destruktivní změnu"
    },
    "default": {
      "autoincrement": "Číslovat dál od posledního řádku",
      "false": "Ne",
      "literal": "Určitá hodnota",
      "none": "Nic",
      "now": "Aktuální datum a čas",
      "true": "Ano",
      "uuid": "Nové jedinečné id"
    },
    "designer": "Návrhář tabulek",
    "discard": "Zahodit změny",
    "discardTable": "Zahodit tuto novou tabulku",
    "dropping": "Označeno ke smazání",
    "empty": {
      "body": "Vytvořte tabulku nebo vyberte jednu k úpravě. Do vaší databáze se nic nedostane, dokud si příkazy neprohlédnete a nepoužijete je.",
      "title": "Navrhněte své schéma"
    },
    "error": {
      "atColumn": "Sloupec {n}, {field}",
      "atTable": "Tabulka {field}",
      "empty": "Název je povinný.",
      "identifier": "Použijte malá písmena, číslice a podtržítka, začněte písmenem.",
      "tooLong": "Příliš dlouhé — {dialect} povoluje {max} znaků.",
      "unsafeDefault": "Tento výchozí výraz nelze použít: obsahuje středník, komentář, zpětné lomítko, znak dolaru nebo neuzavřenou uvozovku či závorku. Upravte ho a zkuste to znovu.",
      "unsafeType": "Tento typ sloupce nelze použít: obsahuje víc než typ, například středník, komentář, omezení nebo neuzavřenou uvozovku či závorku. Upravte ho a zkuste to znovu.",
      "unsafeCheck": "Tuto kontrolu nelze použít: obsahuje středník, komentář, zpětné lomítko, znak dolaru nebo neuzavřenou uvozovku či závorku. Upravte ji a zkuste to znovu."
    },
    "existing": "Existující tabulky",
    "hazard": {
      "irreversible": "Nelze vrátit zpět",
      "locking": "Drží zámek",
      "lossy": "Zahodí data",
      "refused": "Odmítnuto",
      "rewrite": "Přepíše tabulku",
      "safe": "Bezpečné"
    },
    "help": {
      "close": "Zavřít",
      "default": {
        "example": "Pole „vytvořeno“, které začíná aktuálním datem a časem, nikdo nemusí psát a nemůže být špatně.",
        "term": "Výchozí hodnota",
        "what": "Co je v poli, když ho nikdo nevyplní. Hodnotu tam vloží sama databáze, tedy i u řádků vzniklých mimo Adminium."
      },
      "keyGeneration": {
        "example": "Jedinečné id umí vygenerovat a hned vrátit jen PostgreSQL, na ostatních databázích se klíč čísluje.",
        "term": "Jak se vyplní klíč",
        "what": "Odkud se bere id každého řádku. Číslování od posledního řádku dá 1, 2, 3 a vyhovuje většině tabulek; jedinečné id je dlouhé a náhodné — hůř se hádá a hůř se předčítá."
      },
      "link": {
        "example": "Rezervace se váže na klienta. Adminium pak u rezervace zobrazí klienta a u klienta jeho rezervace.",
        "term": "Vazba na jinou tabulku",
        "what": "Propojí tento řádek s řádkem v jiné tabulce a nechá databázi hlídat, aby vazba držela — nemůžete ukázat na něco, co neexistuje."
      },
      "primaryKey": {
        "example": "Bez primárního klíče umí Adminium řádky vypsat, ale nemůže jednotlivý řádek upravit ani smazat.",
        "term": "Primární klíč",
        "what": "Pole, které identifikuje každý řádek — to, podle kterého Adminium rozezná jeden řádek od druhého. Každá tabulka by měla mít právě jedno a téměř vždy je to pole „id“, které za vás vzniklo."
      },
      "required": {
        "example": "Objednávka potřebuje zákazníka, takže to pole je povinné. Poznámka k doručení je volitelná, takže povinná není.",
        "term": "Povinné",
        "what": "Pole musí být vyplněné. Dokud je prázdné, řádek nejde uložit."
      },
      "subtitle": "Srozumitelný popis každého nastavení a toho, co mění pro lidi, kteří vaši aplikaci používají.",
      "title": "Co tato pole znamenají",
      "type": {
        "example": "Telefonní číslo je obvykle text, ne číslo — u čísel se ztrácejí úvodní nuly.",
        "term": "Typ",
        "what": "Jaký druh informace pole obsahuje — text, celá čísla, peníze, datum, odpověď ano/ne. Právě díky správné volbě umí Adminium zobrazit výběr data místo textového pole a sečíst sloupec s penězi."
      },
      "unique": {
        "example": "Dva zákazníci by neměli sdílet stejnou e-mailovou adresu — označte ji jako jedinečnou a nepůjde to.",
        "term": "Jedinečné",
        "what": "Žádné dva řádky nesmějí mít stejnou hodnotu. Ten druhý databáze odmítne."
      },
      "values": {
        "example": "Stav: nový, probíhá nebo hotovo. Nikdo nemůže napsat „probíhaá“ a omylem vytvořit čtvrtý stav.",
        "term": "Povolené hodnoty",
        "what": "Úplný seznam odpovědí, které pole přijme. Cokoli jiného databáze odmítne a Adminium seznam zobrazí jako tlačítka nebo nabídku místo textového pole."
      }
    },
    "keepTable": "Ponechat {table}",
    "newTable": "Nová tabulka",
    "onDelete": {
      "cascade": "Smazat i tento řádek",
      "restrict": "Zabránit smazání",
      "setNull": "Ponechat pole prázdné"
    },
    "plan": "Zkontrolovat změny",
    "result": {
      "applied": "Použito. Adminium znovu načetlo vaše schéma.",
      "failed": "Nic nebylo použito — vaše databáze je beze změny. {error}",
      "partial": "Částečně použito: proběhlo {done} z {total} kroků. Opětovné použití stejných změn je dokončí.",
      "repaired": "Přejmenování se promítlo do {pages, plural, one {# stránky} few {# stránek} many {# stránky} other {# stránek}}, {grants, plural, one {# oprávnění role} few {# oprávnění rolí} many {# oprávnění role} other {# oprávnění rolí}} a {overrides, plural, one {# přepisu schématu} few {# přepisů schématu} many {# přepisu schématu} other {# přepisů schématu}}."
    },
    "review": {
      "noChanges": "Zatím žádné změny schématu.",
      "pending": "Zkontrolujte své změny a uvidíte přesné příkazy, které Adminium spustí.",
      "steps": "Plánované kroky",
      "superAdmin": "Super administrátor",
      "unfinished": "Předchozí použití na tomto připojení nikdy neohlásilo výsledek. Jeho schéma může být na půli cesty mezi dvěma podobami — před dalším použitím zkontrolujte historii změn."
    },
    "reviewPane": "Kontrola",
    "table": {
      "addColumn": "Přidat sloupec",
      "columns": "Sloupce",
      "drop": "Smazat tuto tabulku",
      "dropHelp": "Tabulka i všechny její řádky budou zničeny. Než se cokoli spustí, uvidíte přesně, co se rozbije.",
      "keyCounted": "Číslovat dál od posledního řádku",
      "keyGeneration": "Jak se vyplní klíč",
      "keyGenerationHelp": "Adminium podle tohoto klíče načte nový řádek po každém vložení.",
      "keyGenerationOne": "V {dialect} musí být klíč počítané celé číslo: id vygenerované databází nelze po vložení načíst zpět.",
      "keyUnique": "Nové jedinečné id",
      "name": "Název tabulky",
      "nameHelp": "Malá písmena, číslice a podtržítka.",
      "namePlaceholder": "reservations",
      "noKey": "Tato tabulka nemá primární klíč, takže s ní Adminium bude zacházet jen pro čtení — řádky lze vypsat, ale ne upravovat.",
      "renameHelp": "Změna přejmenuje tabulku ve vaší databázi."
    },
    "unnamed": "Pojmenujte každou tabulku a sloupec, abyste mohli změny zkontrolovat.",
    "unrepresentableDefaults": "Tyto sloupce si ponechávají výchozí hodnotu generovanou databází, kterou zde Adminium nemůže upravit, a zůstává beze změny: {columns}",
    "valuelessEnum": "Přidejte {columns} alespoň jednu povolenou hodnotu, abyste mohli změny zkontrolovat.",
    "values": {
      "add": "Přidat hodnotu",
      "addOnly": "Tento seznam je typ ve vaší databázi a Postgres už existující hodnotu neumí odebrat ani přejmenovat. Přidávat další můžete.",
      "down": "Posunout {value} dolů",
      "empty": "Sloupec s výběrem potřebuje alespoň jednu hodnotu, než půjde změnu zkontrolovat.",
      "label": "Povolené hodnoty",
      "placeholder": "in_progress",
      "remove": "Odebrat {value}",
      "up": "Posunout {value} nahoru",
      "value": "Hodnota {n}"
    }
  },
  "diagram": {
    "ceiling": "Zobrazuje se {shown} nejvíce propojených tabulek. Dalších {omitted} je skrytých — vyhledejte je a přidejte.",
    "legend": {
      "declared": "Cizí klíč",
      "inferred": "Odvozeno",
      "virtual": "Přidáno v Adminiu"
    },
    "legendLabel": "Legenda",
    "node": {
      "foreignKey": "Cizí klíč",
      "more": "+{count} dalších",
      "primaryKey": "Primární klíč"
    },
    "outline": {
      "intro": "{tables} tabulek a {relations} vztahů jako seznam.",
      "more": " a {count} dalších",
      "referencedBy": "Odkazuje sem: {list}",
      "references": "Odkazuje na: {list}"
    },
    "saveLayout": "Uložit rozvržení",
    "search": "Najít tabulku nebo sloupec",
    "showDiagram": "Zobrazit diagram",
    "showList": "Zobrazit jako seznam"
  },
  "documents": {
    "cancel": "Zrušit",
    "connectionLabel": "Připojení",
    "delete": "Smazat",
    "delivery": {
      "email": "Odeslat na",
      "noEmail": "Nikomu — jen ponechat u záznamu",
      "noEmailSlot": "Tento druh dokladu nemá pole s adresou, a nelze jej tedy odeslat.",
      "noSmtp": "Toto Adminium zatím nemá nastavený e-mailový server, takže nelze nic odeslat. Nastavte jej v Studio → Nastavení → E-mail.",
      "stored": "Zůstává vždy u záznamu."
    },
    "disabled": "vypnuto",
    "edit": "Upravit",
    "empty": "Zatím žádná přiřazení.",
    "grants": {
      "refused": "Toto přiřazení čte {tables}, což nesmíte číst. Doklady z něj vám budou selhávat.",
      "title": "Nesmíte číst všechno z toho"
    },
    "intro": "Přiřazení říká, které sloupce které tabulky tvoří jeden druh dokladu, co jej vyvolá a kam jde.",
    "name": "Pojmenovat toto přiřazení",
    "newFrom": "Nové přiřazení na:",
    "noProvider": "Zatím žádný nainstalovaný add-on neumí kreslit doklady. Nainstalujte jej v Add-onech a možná přiřazení se objeví zde.",
    "pickTable": "Vyberte tabulku…",
    "prefix": "Předčíslí",
    "render": {
      "failedRow": "Nic se nenakreslilo: {reason}",
      "intro": "Nakreslete jeden teď, z řádku, který si vyberete. Nic se nikam neposílá — zůstane u záznamu jako každý jiný.",
      "noRows": "Zatím žádné řádky, ze kterých kreslit.",
      "open": "Otevřít",
      "pending": "Kreslí se…",
      "pick": "Nakreslit tento",
      "ready": "Nakresleno.",
      "saveFirst": "Nejprve přiřazení uložte. Doklad se kreslí z uloženého, takže uvidíte, co udělá, dřív než kdokoli jiný.",
      "search": "Hledat v řádcích",
      "slow": "Zatím se neobjevil žádný doklad. Možná ještě čeká, nebo tato instalace neběží s úlohami na pozadí — dokud neběží, nic se nenakreslí.",
      "slowTitle": "Stále nic"
    },
    "save": "Uložit přiřazení",
    "slot": {
      "byDefault": "Vyplní Adminium",
      "lineColumnOf": "{column} každé položky",
      "lineColumns": "Co vyplňuje každý sloupec položky",
      "looksLikeLines": "vypadá jako položky",
      "noChildren": "Nic ve vaší databázi neukazuje na tuto tabulku, takže není co kreslit jako položky. Doklad potřebuje podřízenou tabulku s cizím klíčem zpět na tuto.",
      "noLines": "Žádné položky",
      "pii": "skrytá data",
      "typed": "Hodnota, kterou zadám",
      "typedHint": "Zadáno zde, nečte se z vašich dat — každý doklad z tohoto přiřazení dostane stejnou hodnotu.",
      "typedValue": "Hodnota pro {slot}",
      "unmapped": "Nevyplněno"
    },
    "step": {
      "delivery": "Kam jde",
      "kind": "Druh",
      "mapping": "Co plní každé pole",
      "mappingHelp": "Každé pole čte sloupec — nebo bere hodnotu, kterou zde zadáte.",
      "render": "Vyzkoušet na řádku",
      "table": "Připojení a tabulka",
      "trigger": "Co jej vyvolá"
    },
    "tableLabel": "Tabulka",
    "title": "Přiřazení dokladů",
    "trigger": {
      "created": "Když přibude řádek",
      "manual": "Jen na vyžádání",
      "manualShort": "na vyžádání",
      "note": "Řádky z importu nebo zapsané rovnou do databáze nic nevyvolají — jen zápisy přes Adminium.",
      "noteTitle": "Co se počítá jako změna",
      "updated": "Když se řádek změní",
      "whenColumn": "Jen když se změní tento sloupec",
      "anyColumn": "Kterýkoli sloupec",
      "whenValue": "…a nabude této hodnoty",
      "whenValuePlaceholder": "Jakákoli hodnota",
      "whenHelp": "Při volbě „Kterýkoli sloupec“ každá úprava řádku vytvoří dokument znovu – a znovu ho odešle e-mailem, pokud se odesílá. Zvolte sloupec a hodnotu, například stav a zaplaceno, aby se vytvořil jen jednou."
    },
    "unbound": "Ještě vyplnit: {slots}",
    "deleteConfirm": {
      "title": "Smazat toto mapování?",
      "body": "Smaže se i pravidlo, které ho spouští, a dokumenty z něj již vytvořené ztratí zpětný odkaz. Tuto akci nelze vrátit.",
      "prompt": "Pro potvrzení napište {name}",
      "confirm": "Smazat mapování"
    },
    "deleteFailed": "Mapování nebylo smazáno",
    "loadFailed": "Mapování se nepodařilo načíst"
  },
  "enrich": {
    "byo": {
      "cardDescription": "Zkopírujte samostatný prompt do Claude Code, ChatGPT, čehokoli — a poté vložte JSON zpět. Není potřeba klíč, nic tento počítač automaticky neopouští.",
      "cardTitle": "Zkopírovat prompt do vlastního nástroje AI",
      "cardTitleRecommended": "Zkopírovat prompt do vlastního AI nástroje — doporučeno",
      "chunkTab": "Prompt {index}",
      "chunkTabs": "Části promptu",
      "chunkValid": "Část {index} ověřena",
      "continueReview": "Pokračovat ke kontrole",
      "copyErrors": "Kopírovat chyby pro váš nástroj AI",
      "copyErrorsDone": "Chyby zkopírovány",
      "copyErrorsHint": "Vložte to zpět do svého nástroje AI a získejte opravenou odpověď.",
      "copyPrompt": "Kopírovat prompt",
      "copyPromptDone": "Prompt zkopírován",
      "download": "Stáhnout .md",
      "droppedItems": "{count} návrhů bylo při ověření vyřazeno — kontrola zobrazuje zbytek.",
      "errorsTitle": "Ověření našlo {count} problémů",
      "guidance": "Spusťte to v jakémkoli nástroji AI — Claude Code, ChatGPT, cokoli. Vložte vrácený JSON níže.",
      "mergedBody": "Návrhy jsou připraveny ke kontrole vůči heuristickému základu.",
      "mergedTitle": "Všech {count} částí ověřeno a sloučeno",
      "mergedTitleSingle": "Odpověď ověřena",
      "pasteLabel": "Vložte odpověď JSON",
      "pastePlaceholder": "Sem vložte odpověď JSON…",
      "pendingBody": "Vložte odpověď JSON výše a ověřte ji, abyste mohli pokračovat ke kontrole.",
      "pendingBodyChunked": "Každá část musí být ověřena, než se návrhy sloučí. Vložte a ověřte každý prompt výše.",
      "pendingTitle": "Pokračujte ověřením každého promptu",
      "promptLabel": "Prompt obohacení",
      "promptLabelN": "Prompt obohacení {index} z {total}",
      "requestFailed": "Server nebyl pro ověření dostupný — zkuste to znovu.",
      "tokenChip": "≈ {tokens} tokenů",
      "valid": "Odpověď ověřena",
      "validate": "Ověřit",
      "wholeDocument": "celý dokument"
    },
    "copied": "Zkopírováno",
    "createFailed": "Prompt pro obohacení se nepodařilo sestavit — zkuste to znovu.",
    "createFailedTitle": "Nelze spustit",
    "direct": {
      "back": "Zpět na možnosti",
      "building": "Sestavování promptu…",
      "cancel": "Zrušit",
      "continueReview": "Pokračovat ke kontrole",
      "done": "Obohacení dokončeno — zkontrolujte návrhy.",
      "errorTitle": "Obohacení selhalo",
      "failed": "Běh poskytovatele selhal. Zkontrolujte nastavení AI a zkuste to znovu.",
      "jobFailed": "Běh obohacení nebyl dokončen.",
      "logLabel": "Protokol obohacení",
      "retry": "Zkusit znovu",
      "startFailed": "Běh se nepodařilo spustit — zkuste to znovu.",
      "subtitle": "Odesílání vašeho schématu do",
      "title": "Obohacování pomocí AI"
    },
    "fileBody": "Zdroje ze souboru se schématem zatím nemají snímek k obohacení. Připojte živou databázi pro obohacení pomocí AI, nebo pokračujte — heuristický základ i tak vygeneruje kompletní aplikaci.",
    "fileTitle": "Obohacení pomocí AI vyžaduje živou databázi",
    "noTablesBody": "Tato databáze zatím nemá žádné tabulky, takže AI nemá co popsat ani seskupit. Pokračujte — jakmile tabulky budou existovat, můžete obohacení pomocí AI kdykoli spustit v Nastavení → AI.",
    "noTablesTitle": "Žádné tabulky k obohacení",
    "generatePrompt": "Vygenerovat prompt",
    "intentLabel": "Jak chcete obohatit?",
    "localeLocked": "(povinné)",
    "localesLegend": "Přeložit popisky do",
    "noSections": "Vyberte alespoň jednu skupinu rozhodnutí k obohacení.",
    "provider": {
      "configError": "Nastavení poskytovatele se nepodařilo načíst — nakonfigurujte ho v Nastavení → AI a vraťte se k tomuto kroku.",
      "description": "Spusťte obohacení nyní s nakonfigurovaným poskytovatelem. Každý návrh zkontrolujete jako rozdíl.",
      "networkDisabled": "Toto Adminium nemá odchozí přístup k internetu, takže nemůže oslovit API poskytovatele. Použijte místo toho kolečko kopírovat-vložit — stejný prompt, stejná kontrola.",
      "readyBody": "Vyberte výše „Použít mého poskytovatele AI“ a spusťte obohacení tohoto připojení hned teď.",
      "readyTitle": "Poskytovatel AI nakonfigurován",
      "setUpHere": "Nastavit poskytovatele zde",
      "setUpHide": "Skrýt nastavení poskytovatele",
      "settingsHint": "Chcete jej spustit přímo?",
      "settingsLink": "Nakonfigurujte poskytovatele v Nastavení → AI",
      "title": "Použít mého poskytovatele AI",
      "unconfigured": "Zatím není nakonfigurován žádný poskytovatel AI — nastavte ho níže, nebo zkopírujte prompt do vlastního AI nástroje."
    },
    "providerFallback": "váš poskytovatel AI",
    "samplingHint": "Do promptu zahrne až 20 skutečných hodnot na sloupec bez PII.",
    "samplingPreviewBody": "Až 20 nejčastějších hodnot na sloupec bez PII, plus min/max u číselných a datumových sloupců. Sloupce označené jako PII se nikdy nevzorkují. Vše ostatní zůstává pouze agregované. Před kopírováním (BYO) zkontrolujte přesný prompt — bez vaší akce se nic neodešle.",
    "samplingPreviewTitle": "Co opouští tento počítač",
    "samplingTitle": "Zahrnout ukázkové hodnoty",
    "section": {
      "enums": "Sémantika výčtů",
      "groups": "Navigační skupiny",
      "icons": "Ikony",
      "keys": "Klíčové sloupce",
      "labels": "Popisky a popisy",
      "microcopy": "Mikrotexty",
      "pii": "PII a maskování",
      "relations": "Vztahy",
      "templates": "Šablony stránek",
      "widgets": "Widgety nástěnky"
    },
    "sectionsLegend": "O čem má AI rozhodovat?",
    "skip": {
      "confirmBody": "Vygenerovaná aplikace použije heuristické popisky, skupiny a nástěnky. Pokračujte v generování — obohacení pomocí AI můžete kdykoli spustit v Nastavení → AI.",
      "confirmTitle": "Pokračování s heuristikou",
      "description": "Generovat z heuristického základu. Obohatit můžete později v Nastavení → AI — přeskočení není nikdy penalizováno.",
      "title": "Přeskočit — použít pouze heuristiku"
    },
    "startOver": "Začít znovu",
    "startProvider": "Spustit obohacení",
    "subtitle": "Volitelně vylepšete vygenerované popisky, skupiny, výčty a nástěnky pomocí LLM. Heuristický základ funguje i bez toho — toto pouze přidává návrhy, které před použitím zkontrolujete.",
    "title": "Obohatit pomocí AI"
  },
  "generate": {
    "errorTitle": "Generování se nezdařilo",
    "failed": "Generování se nezdařilo — zkuste to znovu, nebo nejprve znovu spusťte introspekci.",
    "fileBody": "Vaše schéma se zpracovalo čistě a náhled výše je skutečný. Generování běžící aplikace přímo ze souboru schématu (se zástupnými řádky) zatím není k dispozici — připojte živou databázi a generujte hned.",
    "fileTitle": "Soubor schématu zpracován — generování vyžaduje živou databázi",
    "log": {
      "classifying": "Klasifikace schématu…",
      "composing": "Skládání šablon…",
      "done": "Vygenerováno {pages} stránek v {groups} navigačních skupinách",
      "writing": "Zapisování stránek…"
    },
    "logLabel": "Protokol generování",
    "openApp": "Otevřít aplikaci",
    "run": "Vygenerovat nástěnku",
    "subtitle": "Jedna stránka na zahrnutou tabulku plus nástěnky podle domény — záměr:",
    "successBody": "{pages} stránek v {groups} navigačních skupinách — vygenerováno z vašeho schématu, upravitelné ve Studiu.",
    "successTitle": "Vaše nástěnka je připravena",
    "title": "Vygenerujte svou aplikaci",
    "blankBody": "Nic se nevygenerovalo, přesně jak jste chtěli. První stránku z tohoto připojení vytvořte, až budete připraveni.",
    "blankTitle": "Vaše připojení je připraveno",
    "createPage": "Vytvořit stránku"
  },
  "hostedApps": {
    "browse": {
      "title": "Aplikace k instalaci",
      "subtitle": "Hotové aplikace dodané s tímto buildem. Instalace vytvoří potřebné tabulky a začne servírovat obrazovky — dokud plán nepotvrdíte, nic se nestane.",
      "search": "Hledat aplikace…",
      "clear": "Vymazat hledání",
      "all": "Vše",
      "by": "od {publisher}",
      "install": "Nainstalovat",
      "installed": "Nainstalováno",
      "missing": "Chybí",
      "noMatch": "Hledání neodpovídá žádná aplikace",
      "noMatchBody": "Zkuste jiný výraz nebo jinou kategorii.",
      "emptyTitle": "Není k dispozici žádná aplikace",
      "emptyBody": "Aplikace dodané s tímto buildem se objeví zde. Nasměrujte ADMINIUM_BUNDLED_APPS na adresář s balíčky, nebo nějaký nahrajte.",
      "unreadable": "Manifest tohoto balíčku nelze přečíst. Nelze jej nainstalovat — níže jej zahoďte.",
      "subtitleOnline": "Aplikace dodané s tímto buildem a k tomu ty z online katalogu. Instalace aplikaci v případě potřeby stáhne a vytvoří potřebné tabulky — dokud plán nepotvrdíte, nic se nestane.",
      "neverChecked": "Online katalog je zapnutý, ale ještě nebyl zkontrolován. Vyhledejte novinky a zobrazí se jeho aplikace.",
      "refresh": "Vyhledat novinky",
      "toggle": "Procházet online katalog aplikací",
      "emptyOnlineBody": "Online katalog je zapnutý, ale zatím v něm nic není. Vyhledejte novinky a načtěte ho.",
      "fromCatalog": "Online",
      "needsNewer": "Vyžaduje Adminium {version} nebo novější",
      "comingSoon": "Již brzy",
      "notYet": "Zatím není k dispozici",
      "updated": "Aktualizováno {date}",
      "needsAddOns": "Vyžaduje {names}",
      "fetching": "Ptám se adminium.dev, co je k dispozici. Chvíli to potrvá.",
      "offLine": "Seznam z adminium.dev je na tomto serveru vypnutý. Jeho zobrazení požádá adminium.dev o seznam, čímž se dozví adresu tohoto serveru, čas a verzi Adminium. Instalace aplikace tu aplikaci jmenuje.",
      "showAvailable": "Zobrazit, co je k dispozici"
    },
    "domains": {
      "add": "Připojit doménu",
      "docsLink": "Jak nastavit doménu",
      "hostLabel": "Host",
      "instanceLabel": "Instance",
      "instanceOwn": "Samotná aplikace",
      "issuesTitle": "Mapa domén byla odmítnuta",
      "none": "Žádné domény nejsou připojeny.",
      "remove": "Odebrat",
      "save": "Uložit domény",
      "savedBody": "Přiřazení se projeví během několika sekund. Host odpovídá, až když jeho DNS a váš proxy server tuto instanci skutečně dosáhnou.",
      "savedTitle": "Uloženo",
      "stepDns": "Nasměrujte hosta na tento server ve svém DNS — stejný typ záznamu a cíl jako u adresy, přes kterou otevíráte tento přehled.",
      "stepProxy": "Dejte hostovi vlastní blok webu na reverzním proxy serveru, který beze změny předá hlavičku Host — a proxy poté znovu načtěte. Úprava konfiguračního souboru neovlivní už běžící proces.",
      "stepSignIn": "Personální plochy vyžadují nové přihlášení: cookies relace patří jedinému hostovi, takže přiřazený host vás nejdřív pošle na svou vlastní přihlašovací stránku.",
      "subtitle": "Nasměrujte DNS domény na svůj proxy server, předávejte hlavičku Host do Adminia a připojte ji zde — tento host pak obsluhuje plochu místo tohoto dashboardu. Certifikáty zůstávají na vašem proxy serveru.",
      "surfaceLabel": "Plocha",
      "title": "Domény",
      "pages": "Formuláře a stránky",
      "homeLabel": "Úvodní stránka",
      "homeNone": "Zatím žádný zveřejněný formulář ani stránka",
      "homeOff": "Tato stránka už není zveřejněná: návštěvníci {host} tam nic nenajdou.",
      "homeMissing": "Nejdřív zveřejněte formulář nebo stránku: tento host potřebuje zveřejněnou úvodní stránku.",
      "invalidHome": "Úvodní stránka hostu {host} musí být adresa zveřejněného formuláře nebo stránky pod /x/."
    },
    "emptyBody": "Nasměrujte ADMINIUM_SURFACES_DIR na adresář sestavených ploch — složka pro každou aplikaci a stranu, každá se svým index.html — a restartujte. Poté se obsluhují pod /apps/ a objeví se zde.",
    "emptyTitle": "Žádné aplikační plochy se neobsluhují",
    "error": "Něco se pokazilo",
    "install": {
      "steps": {
        "bundle": "Balíček",
        "database": "Databáze",
        "plan": "Plán schématu",
        "done": "Hotovo"
      },
      "progress": "Průběh instalace",
      "failed": "Instalace selhala",
      "bundle": {
        "title": "Nahrát balíček aplikace",
        "file": "Soubor balíčku (.tgz)",
        "fileHint": "Dokud nepotvrdíte krok s plánem schématu, nic se nevytvoří.",
        "fileOnly": "Soubor aplikace (.tgz)."
      },
      "database": {
        "title": "Do které databáze instalovat?",
        "hint": "Vyberte zapisovatelné připojení. Tam se vytvoří tabulky a odtud aplikace následně čte.",
        "tables": "Tabulky: {count}",
        "readOnly": "Jen pro čtení",
        "writable": "Zapisovatelné",
        "noWritable": "Žádné zapisovatelné připojení",
        "allReadOnly": "Všechna zdejší připojení používají roli jen pro čtení, takže žádná aplikace nemůže vytvořit své tabulky. Připojte nejdřív takové, které smí spouštět DDL.",
        "version": "Instaluje se {app} {version}.",
        "ownCopy": "Každá databáze může mít vlastní kopii aplikace {app}.",
        "noneTitle": "Zatím žádná databáze",
        "none": "Nejdřív připojte databázi. Aplikace se instaluje do databáze, kterou tento server už má.",
        "installed": "Nainstalováno · {version}",
        "notTouched": "Tato kopie dostane vlastní nastavení, role a e-mailové šablony. {app} na {databases} zůstane nedotčena."
      },
      "plan": {
        "title": "Zkontrolujte plán schématu",
        "hint": "Přesně to, co se ve vaší databázi vytvoří. Zatím se nic nezapsalo.",
        "refused": "Tuto aplikaci sem nelze nainstalovat",
        "create": "Vytvořit",
        "reuse": "Použít stávající",
        "toggleDdl": "Zobrazit náhled DDL",
        "ddl": "Náhled DDL",
        "ddlNote": "Orientační. Server vytvoří přesný příkaz pro váš stroj včetně cizích klíčů.",
        "summary": "{created} vytvořeno · {reused} znovu použito",
        "ruleWarnings": "Některá pravidla této aplikace by ukázala, co vaše tabulka skrývá, a proto se vynechají",
        "pageWarnings": "Některé stránky této aplikace dorazí bez tabulky",
        "oneVersion": "{database} má {app} {version} a každá kopie aplikace běží ve stejné verzi. Nejdřív aktualizujte kopie a pak tuto nainstalujte sem."
      },
      "done": {
        "body": "{key} se už servíruje. Níže vyberte, kde se má objevit její část pro personál.",
        "titleApp": "{app} je nainstalována",
        "tablesCreated": "Tabulky vytvořené v {connection}",
        "tablesKept": "Tabulky použité tak, jak byly",
        "pages": "Vygenerované stránky",
        "sampleNotAdded": "nepřidána",
        "sampleAdding": "přidávají se…",
        "sampleAdded": "přidána",
        "sampleLater": "Můžete je přidat později na stránce aplikace.",
        "titleOn": "{app} {version} je nainstalována na {database}",
        "rulesOff": "Pravidla, která posílají data ven",
        "rulesOffValue": "{count}, vypnuto",
        "toDo": "{count, plural, one {# věc k udělání} few {# věci k udělání} many {# věci k udělání} other {# věcí k udělání}}",
        "openPage": "Otevřít stránku aplikace"
      },
      "cancel": "Zrušit",
      "back": "Zpět",
      "upload": "Nahrát",
      "continue": "Pokračovat",
      "confirm": "Nainstalovat",
      "finish": "Spravovat aplikace",
      "staged": "Rozbalené soubory: {files}",
      "footerStep": "Krok {n} z {total}",
      "chosen": {
        "title": "Nainstalovat {app}",
        "hint": "Tato aplikace přišla s vaším buildem a už je na disku. Dokud nepotvrdíte plán schématu, nic se nevytvoří."
      },
      "downloaded": {
        "hint": "Staženo z online katalogu aplikací a ověřeno podle zveřejněného otisku. Dokud nepotvrdíte plán schématu, nic se nevytvoří."
      },
      "uploaded": {
        "hint": "Načteno ze souboru manifest.json v balíčku, který jste nahráli. Dokud nepotvrdíte plán schématu, nic se nevytvoří.",
        "replace": "Nahrát jiný balíček"
      },
      "check": {
        "title": "Zkontrolujte tabulky",
        "hint": "{app} je vytvoří v {connection}. Dokud nestisknete Instalovat, nic se nezmění.",
        "hintUse": "{app} je v {connection} použije a žádnou novou nevytvoří. Dokud nestisknete Instalovat, nic se nezmění.",
        "hintSome": "{app} některé z nich v {connection} vytvoří a ostatní použije. Dokud nestisknete Instalovat, nic se nezmění.",
        "summaryNew": "Nové: {count}",
        "summaryEarlier": "Z vaší dřívější instalace: {count}",
        "summaryShared": "Sdílené s jinou aplikací: {count}",
        "summaryTaken": "{count, plural, one {# obsazený název} few {# obsazené názvy} many {# obsazeného názvu} other {# obsazených názvů}}",
        "altPrefixInUse": "Zkontrolováno s předponou {prefix}.",
        "usualPrefix": "Použít obvyklou předponu",
        "badgeNew": "Nová",
        "badgeEarlier": "Vaše z dřívější instalace",
        "badgeShared": "Sdílená s {app}",
        "badgeTaken": "Název obsazen",
        "columns": "{count, plural, one {# sloupec} few {# sloupce} many {# sloupce} other {# sloupců}}",
        "keep": "Použít ji a ponechat její data",
        "sharedNote": "Tuto tabulku používá i {app}. Obě aplikace dál čtou a zapisují stejné řádky.",
        "earlierNote": "Adminium tuto tabulku vytvořil při dřívější instalaci {app}.",
        "createPreview": "Náhled vytvoření",
        "addsColumns": "{count, plural, one {Přidá # sloupec:} few {Přidá # sloupce:} many {Přidá # sloupce:} other {Přidá # sloupců:}}",
        "widens": "Rozšíří {column} z {from} na {to}.",
        "setIdentity": "{column} čísluje nové řádky sám.",
        "enumValues": "{column} přijímá také {values}.",
        "addUnique": "{column} už nesmí obsahovat stejnou hodnotu dvakrát.",
        "addUniqueWith": "{column} už nesmí obsahovat stejnou hodnotu dvakrát pro jeden {with}.",
        "addLink": "{column} se propojí s {to}: smí odkazovat jen na řádek, který existuje.",
        "noLoss": "Žádný sloupec se neodstraní a žádná data se neztratí.",
        "reuseNote": "Aplikace čte a zapisuje řádky, které tam už jsou.",
        "renameTitle": "Přejmenovat stávající tabulku, aby uvolnila místo",
        "renameNote": "Pro aplikaci se vytvoří nová {table}.",
        "renameField": "Nový název stávající tabulky",
        "renameFieldNote": "Adminium opraví své vlastní stránky a pravidla, která odkazovala na starý název.",
        "prefixTitle": "Použít pro tuto aplikaci jinou předponu",
        "prefixNote": "Platí pro všechny tabulky aplikace najednou.",
        "prefixField": "Předpona",
        "prefixFieldNote": "{count, plural, one {Tabulka bude znovu zkontrolována.} few {Všechny # tabulky budou znovu zkontrolovány.} many {Všech # tabulky bude znovu zkontrolováno.} other {Všech # tabulek bude znovu zkontrolováno.}}",
        "takenIntro": "{table} už existuje a byla vytvořena ručně. Vyberte, co s ní udělat.",
        "takenIntroShort": "Co udělat s {table}",
        "pickFirst": "Před instalací vyberte, co udělat s {table}.",
        "checkFirst": "Před instalací tabulky zkontrolujte znovu.",
        "nothingYet": "Dokud nestisknete Instalovat, nic se nezmění.",
        "again": "Zkontrolovat znovu",
        "adoptedNote": "Dřívější instalace {app} použila tuto tabulku tak, jak ji našla.",
        "share": {
          "useMenu": "Použít menu aplikace {app}",
          "useTables": "Použít tabulky aplikace {app}",
          "useMenuNote": "Obě aplikace čtou a zapisují stejná jídla.",
          "useTablesNote": "Obě aplikace čtou a zapisují stejné řádky.",
          "addsColumns": "{count, plural, one {Přidá # sloupec do tabulek aplikace {app}:} few {Přidá # sloupce do tabulek aplikace {app}:} many {Přidá # sloupce do tabulek aplikace {app}:} other {Přidá # sloupců do tabulek aplikace {app}:}}",
          "nothingChanges": "Nic, co aplikace {app} čte, se nemění.",
          "separateMenu": "Mít vlastní menu",
          "separateTables": "Mít vlastní tabulky",
          "separateNote": "{app} si vytvoří {count, plural, one {vlastní tabulku} few {# vlastní tabulky} many {# vlastní tabulky} other {# vlastních tabulek}}.",
          "introMenu": "Aplikace {app} tu už má menu. {self} ho může použít, nebo mít vlastní.",
          "introTables": "Aplikace {app} tu už tyto tabulky má. {self} je může použít, nebo mít vlastní.",
          "labelMenu": "Které menu používá {app}",
          "labelTables": "Které tabulky používá {app}",
          "recommended": "Doporučeno"
        },
        "summaryUsed": "{count, plural, one {# použita tak, jak je} few {# použity tak, jak jsou} many {# použito tak, jak jsou} other {# použito tak, jak jsou}}",
        "badgeUsed": "Použita tak, jak je"
      },
      "running": {
        "title": "Instaluje se {app}",
        "hint": "Zapisuje se do {connection}.",
        "tables": "Tabulky",
        "pages": "Stránky"
      },
      "stopped": {
        "failed": "selhalo",
        "notStarted": "nezahájeno",
        "atTables": "Vytvoření tabulek selhalo, takže nic dalšího neproběhlo.",
        "atIntrospect": "Tabulky byly vytvořeny. Jejich zpětné načtení selhalo, takže nic dalšího neproběhlo.",
        "atPages": "Tabulky byly vytvořeny. Vytvoření stránek selhalo, takže nic dalšího neproběhlo.",
        "atFinish": "Tabulky i stránky byly vytvořeny. Dokončení instalace selhalo.",
        "title": "Instalace se zastavila v půlce",
        "created": "Vytvořeno: {count}",
        "made": "vytvořeno",
        "said": "Co odpověděla databáze",
        "saidAbout": "Co databáze odpověděla k {table}",
        "resume": "Nic nebylo odstraněno. Nový pokus pokračuje tam, kde se zastavila.",
        "retry": "Zkusit znovu",
        "back": "Zpět na plán schématu"
      },
      "madeHere": "Vytvořeno na této instalaci. Nepochází z adminium.dev a nikdo jiný ji nezkontroloval. Instalujte ji, jen pokud důvěřujete jejímu původu.",
      "quick": {
        "title": "Nainstalovat {app}",
        "into": "Nainstaluje se do vaší databáze „{database}“. Nic se nepřidá, dokud nestisknete Nainstalovat.",
        "manyDatabases": "Tento server má více databází a aplikace jde do jedné z nich. Další volby otevřou kroky, kde si vyberete.",
        "noDatabase": "Tento server zatím nemá připojenou žádnou databázi. Další volby otevřou kroky, kde se vybere.",
        "reading": "Zjišťuji, co by přidala…",
        "more": "Další volby",
        "tables": "{count, plural, one {Přidá # novou tabulku do {database}. Zobrazit ji} few {Přidá # nové tabulky do {database}. Zobrazit je} many {Přidá # nové tabulky do {database}. Zobrazit je} other {Přidá # nových tabulek do {database}. Zobrazit je}}",
        "getting": "Získávám {addOn}, který {app} potřebuje…",
        "brings": "Nainstalovat nejprve stáhne {addOn}, který {app} potřebuje, z adminium.dev.",
        "readFirst": "{addOn} je teď na tomto serveru. Přečtěte si výše, co přidá, a pak stiskněte Nainstalovat."
      },
      "privacyGrants": {
        "title": "Role může mazat osoby",
        "body": "{roles} může na stránce soukromí najít, stáhnout a vymazat vše, co tento server o osobě uchovává."
      },
      "footerStepVersion": "Krok {n} z {total} · {app} {version}",
      "refundGrants": {
        "title": "Kdo smí vracet online platby",
        "body": "Tyto role smí vracet peníze, které zákazníci zaplatili online za záznamy této aplikace. Odškrtněte roli, která to dělat nemá."
      }
    },
    "installed": {
      "title": "Nainstalované aplikace",
      "install": "Nainstalovat aplikaci",
      "emptyTitle": "Zatím není nainstalována žádná aplikace",
      "emptyBody": "Nahrajte sestavený balíček rozhraní a nainstalujte ji. Aplikace nainstalované zde se servírují okamžitě — bez restartu, na rozdíl od adresáře.",
      "emptyHere": "Na databázích tohoto pracovního prostoru není nainstalována žádná aplikace",
      "uninstall": "Odinstalovat",
      "stagedTitle": "Nahráno, ale nenainstalováno",
      "stagedHint": "Zahoďte ten, který jste zavrhli, nebo nahrajte stejný klíč znovu a nahraďte jej.",
      "discard": "Zahodit",
      "installedAt": "nainstalováno {when}",
      "updatesAvailable": "{count, plural, one {# dostupná aktualizace} few {# dostupné aktualizace} many {# dostupné aktualizace} other {# dostupných aktualizací}}",
      "updateTo": "Aktualizovat na v{version}",
      "needsNewer": "v{version} vyžaduje Adminium {minimum} nebo novější",
      "cannotUpdate": "v{version} nemůže tuto verzi aktualizovat na místě. Nejprve ji odinstalujte a poté nainstalujte v{version}.",
      "missing": "Chybí",
      "missingBody": "Její soubory na tomto serveru nejsou, takže se neservíruje. Nainstalujte stejnou verzi znovu, nebo ji odinstalujte.",
      "update": "Aktualizovat",
      "discardFailed": "Nahraný soubor nebyl zahozen",
      "renamed": "Tabulky přejmenovány na {prefix}…",
      "oldNames": "Tato instalace používá staré názvy tabulek.",
      "oldNamesWhy": "Vznikly před zavedením předpon.",
      "renameTo": "Přejmenovat na {prefix}…",
      "madeHere": "Vytvořeno na této instalaci",
      "fromFolder": "Ze složky {folder}",
      "folderGone": "Složka chybí",
      "folderGoneBody": "apps/{key}/ už v tomto projektu není. Aplikace zůstane nainstalovaná se svými tabulkami a stránkami, dokud ji neodinstalujete.",
      "notApplied": "Nepoužito",
      "notAppliedBody": "Poslední změna v apps/{key}/ nebyla použita a aplikace běží jako dosud. {message}",
      "removalsTitle": "apps/{key}/ už je nedeklaruje a obsahují data. Nic nebylo odstraněno.",
      "removalTable": "Tabulka {table} s {rows, plural, one {# řádkem} few {# řádky} many {# řádku} other {# řádky}}",
      "removalColumn": "Sloupec {column}: {rows, plural, one {# řádek obsahuje} few {# řádky obsahují} many {# řádku obsahuje} other {# řádků obsahuje}} hodnotu",
      "removalNarrow": "{column} pojme méně než dříve: {rows, plural, one {# řádek nevyhovuje} few {# řádky nevyhovují} many {# řádku nevyhovuje} other {# řádků nevyhovuje}} a zůstávají beze změny",
      "removalKeep": "Ponechat data",
      "removalRemove": "Odstranit je",
      "removalConfirm": "Ano, odstranit je i s daty",
      "removalCancel": "Zrušit"
    },
    "instances": {
      "add": "Přidat instanci",
      "appLabel": "Aplikace",
      "body": "Poskytujte stejnou aplikaci nad více databázemi. Každá instance je dostupná na /apps/<app>/<segment>/<side>/ a čte jen připojení, které jí dáte.",
      "empty": "Žádné další instance.",
      "failed": "Instance se nepodařilo uložit",
      "readsLabel": "Čte",
      "remove": "Odebrat",
      "save": "Uložit instance",
      "slugLabel": "Segment URL",
      "title": "Instance"
    },
    "job": {
      "refreshTitle": "Kontrola online katalogu aplikací",
      "downloadTitle": "Stahuje se {app}",
      "body": "Stahování a ověřování. Nic se nenainstaluje ani nezmění, dokud to neschválíte.",
      "failed": "Úloha nebyla dokončena. Nic se nenainstalovalo ani nezměnilo."
    },
    "names": {
      "label": "Název pro {app}",
      "save": "Uložit název",
      "subtitle": "Jak se která aplikace jmenuje — na svých vlastních obrazovkách i v postranním panelu tohoto přehledu. Nechte prázdné, chcete-li použít název, se kterým byla aplikace sestavena.",
      "title": "Názvy aplikací"
    },
    "subtitle": "Aplikační plochy, které tato instance obsluhuje — kde se každá zobrazuje a které domény na ně míří.",
    "surfaces": {
      "boundKey": "Obsluhuje klíč",
      "connectionLabel": "Čte",
      "connectionUnset": "Kterékoli aktivní",
      "customer": "Zákazník",
      "mintLink": "Vytvořit ve Veřejném API",
      "noKey": "Není navázán žádný klíč — dokud se pro tuto plochu nevytvoří, nemůže číst data.",
      "noNav": "Interní umístění není dostupné — sestavte tuto plochu znovu aktuálním toolkitem, aby vydávala surface.json.",
      "placementExternal": "Externí (jen vlastní URL)",
      "placementInternal": "V bočním panelu (vsazená)",
      "placementLabel": "Umístění",
      "staff": "Tým",
      "subtitle": "Plocha pro tým se může vsadit do bočního panelu tohoto dashboardu, nebo stát samostatně; zákaznická plocha je veřejná a čte přes svůj navázaný klíč.",
      "title": "Plochy"
    },
    "title": "Hostované aplikace",
    "update": {
      "title": "Aktualizovat {app} na v{version}",
      "subtitle": "Tato verze potřebuje tabulky, které nainstalovaná verze neměla.",
      "body": "Vytvoří se v databázi, kterou tato aplikace už používá. Existující tabulky se nemění.",
      "cancel": "Zrušit",
      "confirm": "Aktualizovat",
      "close": "Zavřít",
      "done": "{app} aktualizováno na v{version}",
      "missingColumns": "Chybí: {tables}.",
      "accessSubtitle": "Zkontrolujte, co tato verze umožní zákazníkům aplikace.",
      "checkSubtitle": "Zkontrolujte tabulky, které tato verze používá.",
      "pickFirst": "Před aktualizací vyberte, co udělat s {table}.",
      "checkFirst": "Před aktualizací tabulky zkontrolujte znovu.",
      "nothingYet": "Dokud nestisknete Aktualizovat, nic se nezmění.",
      "rolesSubtitle": "Zkontrolujte, co smějí role této verze dělat s tabulkami doplňků.",
      "grantsSubtitle": "Zkontrolujte, co role této verze nově dostávají.",
      "grantsAdded": {
        "title": "Tato verze dává svým rolím víc",
        "addOnSettings": "{roles} může měnit nastavení doplňku {addOn}, která sdílejí všechny aplikace, jimž slouží.",
        "refund": "{roles} smí vracet peníze, které zákazníci zaplatili online za záznamy této aplikace."
      },
      "stopped": {
        "pages": "Aktualizace na {to} se zastavila při zápisu stránek. Nic se neztratilo; stránky verze {from} tu stále jsou.",
        "other": "Aktualizace na {to} se zastavila v půli. Nic se neztratilo a dokončení naváže tam, kde se zastavila.",
        "seeds": "Aktualizace na {to} se zastavila při přidávání počátečních řádků. Nic se neztratilo a dokončení přidá zbytek.",
        "instance": "Aktualizace na {to} se zastavila při použití vzhledu a jazyků. Nic se neztratilo a dokončení je použije."
      },
      "titleOn": "Aktualizovat {app} na {database} na v{version}",
      "copyOf": "Kopie {n} z {total} · {from} → {to}",
      "reviewSubtitle": "Zkontrolujte, co tato verze přináší.",
      "onlyThis": "V tomto dialogu se mění jen {app} na {database}. Její nastavení, role a e-mailové šablony tam zůstanou.",
      "finish": "Dokončit aktualizaci",
      "instanceRestore": {
        "title": "Vzhled serveru se vrátí",
        "body": "{count, plural, one {Tato verze už nenese vzhled a jazyky serveru. # hodnota, kterou nastavila, se vrátí na původní stav: vzhled, texty a systémové e-maily.} few {Tato verze už nenese vzhled a jazyky serveru. # hodnoty, které nastavila, se vrátí na původní stav: vzhled, texty a systémové e-maily.} many {Tato verze už nenese vzhled a jazyky serveru. # hodnoty, které nastavila, se vrátí na původní stav: vzhled, texty a systémové e-maily.} other {Tato verze už nenese vzhled a jazyky serveru. # hodnot, které nastavila, se vrátí na původní stav: vzhled, texty a systémové e-maily.}}",
        "manager": "Tuto aktualizaci může spustit jen ten, kdo smí měnit nastavení serveru.",
        "locked": "Tuto aktualizaci může spustit jen ten, kdo smí měnit nastavení serveru: požádejte někoho s tímto oprávněním."
      },
      "everyCopy": {
        "title": "Nejdřív aktualizujte doplněk na každé databázi",
        "body": "{addOns, plural, one {{names} běží} few {{names} běží} many {{names} běží} other {{names} běží}} i na jiné databázi a každá kopie běží ve stejné verzi. Aktualizujte každou kopii na stránce Doplňky a pak tuto aplikaci.",
        "link": "Otevřít doplňky"
      },
      "addOnsSubtitle": "Zkontrolujte doplňky, které tato verze potřebuje.",
      "widerSubtitle": "Zkontrolujte, co tato verze ukazuje návštěvníkům."
    },
    "veto": {
      "title": "Toto nasazení nemůže procházet online",
      "body": "Nastavení je uložené, ale síťové funkce jsou na tomto serveru vypnuté a to má přednost. Nainstalované aplikace dál fungují a stále můžete aplikaci nahrát sami."
    },
    "columns": {
      "title": "Aktualizovat {app} na v{version}",
      "subtitle": "Tato verze potřebuje sloupce, které tabulky ve vaší databázi zatím nemají.",
      "body": "Adminium je může přidat za vás. Než se cokoli spustí, uvidíte přesný příkaz, nic se neodstraní a aplikace se aktualizuje až poté, co sloupce existují.",
      "alsoCreates": "Aktualizace také vytvoří tyto tabulky:",
      "noDdl": "Adminium zde tyto sloupce nemůže přidat",
      "failed": "Sloupce se nepodařilo přidat",
      "valuesFailed": "Sloupce byly přidány, ale jejich povolené hodnoty se nepodařilo uložit",
      "confirm": "Přidat sloupce a aktualizovat"
    },
    "rename": {
      "title": "Přejmenovat tabulky na {prefix}…",
      "subtitle": "{count, plural, one {# tabulka v {connection}} few {# tabulky v {connection}} many {# tabulky v {connection}} other {# tabulek v {connection}}}",
      "close": "Zavřít",
      "body": "Tato instalace vznikla před zavedením předpon. Přejmenování dá každé tabulce předponu aplikace, aby {app} poznala své vlastní tabulky.",
      "planFailed": "Přejmenování se nepodařilo naplánovat",
      "refused": "Tyto tabulky zde nelze přejmenovat",
      "failed": "Tabulky nebyly přejmenovány",
      "repair": "Adminium také aktualizuje své vlastní stránky a pravidla, která odkazují na staré názvy.",
      "cancel": "Zrušit",
      "confirm": "Přejmenovat tabulky"
    },
    "review": {
      "source": {
        "title": "Odkud pochází",
        "badge": "Vlastní aplikace",
        "madeOn": "Vytvořeno {date} · Adminium {version}",
        "madeAt": "Vytvořeno na {label} dne {date} · Adminium {version}",
        "publisher": "Vydal {publisher}",
        "warning": "Byla uložena na jiném serveru Adminium, ne na adminium.dev. Instalujte ji, jen pokud víte, kdo ji uložil."
      },
      "fingerprint": {
        "label": "Porovnat s otiskem zobrazeným při uložení",
        "labelRelease": "Porovnat s otiskem zveřejněným s vydáním",
        "check": "Ověřit",
        "ok": "Shoduje se. Je to soubor, který byl uložen.",
        "okRelease": "Shoduje se. Je to soubor, který byl zveřejněn.",
        "bad": "Neshoduje se. Není to soubor, který byl uložen.",
        "badRelease": "Neshoduje se. Není to soubor, který byl zveřejněn.",
        "none": "Neověřeno",
        "hold": "Otisk se neshoduje. Vymažte pole, nebo vložte ten, který byl zobrazen při uložení."
      },
      "existing": {
        "title": "{count, plural, one {# tabulka s tímto názvem tu už existuje.} few {# tabulky s těmito názvy tu už existují.} many {# tabulky s těmito názvy tu už existuje.} other {# tabulek s těmito názvy tu už existuje.}}",
        "use": "Použít existující tabulky",
        "useNote": "Použije je tak, jak jsou, i s jejich řádky. Nikdy je nepřejmenuje.",
        "used": "{count, plural, one {# použita tak, jak je · 0 změn} few {# použity tak, jak jsou · 0 změn} many {# použito tak, jak jsou · 0 změn} other {# použito tak, jak jsou · 0 změn}}",
        "cannot": "{table} nelze použít tak, jak je.",
        "cannotHelp": "Přejmenujte tabulku zde, nebo aplikaci uložte znovu bez ní.",
        "whyRename": "Použití existujících tabulek nikdy žádnou nepřejmenuje, aby uvolnilo místo.",
        "whyRequired": "Vyžaduje sloupce, které aplikace nikdy nevyplní, takže každý řádek, který by tam aplikace uložila, by byl odmítnut.",
        "whyRequiredColumns": "Vyžaduje {columns}, které aplikace nikdy nevyplní, takže každý řádek, který by tam aplikace uložila, by byl odmítnut.",
        "whyNotOffered": "Není nabízena k použití tak, jak je.",
        "whyChanges": "Její použití by změnilo tyto sloupce: {columns}. Použití existujících tabulek žádnou z nich nemění."
      },
      "change": "Změnit",
      "pages": {
        "title": "{count, plural, one {# stránka má název, který se tu už používá} few {# stránky mají názvy, které se tu už používají} many {# stránky má názvy, které se tu už používají} other {# stránek má názvy, které se tu už používají}}",
        "untouched": "— stránka tady je taková, jak ji Adminium vytvořil.",
        "changed": "— tady změněná.",
        "replace": "Nahradit ji",
        "rename": "Přejmenovat stránku tady",
        "skip": "Přeskočit ji",
        "replaced": "Nahrazena stránkou aplikace.",
        "skipped": "Přeskočeno. Stránka tady zůstane.",
        "renamed": "Stránka tady se přesune na {address}.",
        "renameField": "Nová adresa stránky tady",
        "hold": "Vyberte, co udělat se stránkami {pages}."
      },
      "outside": {
        "title": "Tato pravidla by posílala data ven",
        "bodyUpdate": "Nové přijde vypnuté a prázdné. To, které tu už je, si ponechá svou adresu.",
        "body": "Přijdou vypnutá a prázdná. Zapnout je může ten, kdo spravuje automatizace.",
        "webhook": "posílá na webovou adresu · adresa ponechána prázdná",
        "address": "posílá e-mail na pevnou adresu · adresa ponechána prázdná",
        "outbound": "posílá ven tím, co zapisuje nebo na co odkazuje · nejdřív ho zkontrolujte",
        "off": "Vypnuto"
      },
      "instance": {
        "title": "Vzhled a jazyky",
        "tick": "Použít také vzhled a jazyky",
        "locked": "Požádejte někoho, kdo spravuje nastavení, aby tuto část použil.",
        "what": "Co obsahuje",
        "languagesOn": "Zapnuté jazyky: {languages}",
        "languagesOff": "Vypnuté jazyky: {languages}",
        "wording": "{count, plural, one {# upravený text} few {# upravené texty} many {# upraveného textu} other {# upravených textů}}",
        "emails": "Změněné systémové e-maily: {count}",
        "left": "Zde nepřevzato:",
        "caption": "Hesla, klíče a nastavení poštovního serveru v souboru nikdy nejsou. Tuto část můžete vrátit na stránce aplikace.",
        "hideChanges": "Skrýt změny",
        "showChanges": "Zobrazit změny",
        "noLinks": "Nemá žádné odkazy, takže se použije s touto částí.",
        "links": "Odkazy v tomto e-mailu vedou na:",
        "carries": "Odkaz na {host} nese {names}, doplněné při odeslání e-mailu.",
        "subject": "Předmět: {from} → {to}",
        "blocks": "Bloky: přidáno {added} · odebráno {removed} · změněno {changed}",
        "preheader": "Text náhledu změněn",
        "footer": "Zápatí změněno"
      },
      "screens": {
        "title": "Obrazovky",
        "lead": "Tato aplikace má vlastní obrazovky.",
        "body": "Běží s právy toho, kdo je otevře. Instalujte ji, jen pokud důvěřujete tomu, kdo ji uložil."
      },
      "after": {
        "webhook": "Webová adresa pravidla {item}",
        "address": "Komu pravidlo {item} posílá e-mail",
        "document": "Dokument, který pravidlo {item} vytváří",
        "delivery": "Kam se dokument {item} posílá",
        "paymentKey": "Klíče platební služby {item}",
        "bankAccount": "Bankovní účet pro {item}",
        "recipients": "{count, plural, one {Kdo dostává plánovaný přehled {item}} few {Kdo dostává # plánované přehledy} many {Kdo dostává # plánovaného přehledu} other {Kdo dostává # plánovaných přehledů}}",
        "sender": "{count, plural, one {Adresa odesílatele e-mailu {item}} few {Adresa odesílatele pro # e-mailové šablony} many {Adresa odesílatele pro # e-mailové šablony} other {Adresa odesílatele pro # e-mailových šablon}}",
        "systemGrant": "Práva konzole role {item}",
        "outbound": "Co pravidlo {item} posílá ven",
        "title": "Po instalaci",
        "note": "Zůstanou na stránce aplikace, dokud nebudou hotové.",
        "paymentsSwitch": "Platby: vypnuto. Zapněte je v sekci Platby, až budete chtít, aby zákazníci v této aplikaci platili."
      },
      "title": "Před instalací zkontrolujte",
      "intro": "{app} se nainstaluje do {database}. Dokud nestisknete Instalovat, nic se nezmění.",
      "docsLink": "Co kontrola prověřuje"
    },
    "refusal": {
      "back": "Zpět",
      "older": {
        "copy": "{database} už má {version}",
        "title": "Starší soubor",
        "body": "{copies}. Soubor je starší verze {version}."
      },
      "lineage": {
        "title": "Jiná aplikace s tímto klíčem",
        "body": "Tento server už má jinou {key}, na {database}. Uložte tuto pod jiným klíčem."
      },
      "newer": {
        "title": "Vyžaduje novější Adminium",
        "body": "Tento soubor vyžaduje Adminium {needed} nebo novější. Tento server běží na {running}."
      },
      "savedHere": {
        "title": "Uloženo z této databáze",
        "body": "Tento soubor byl uložen z {database} na tomto serveru. Instalace tam by spustila každou automatizaci dvakrát. Vyberte jinou databázi, nebo ho vyzkoušejte na testovacím serveru."
      },
      "everywhere": {
        "title": "Nainstalováno v každé databázi",
        "body": "{app} {version} je už nainstalována v každé databázi tady."
      },
      "docsLink": "Proč je soubor odmítnut"
    },
    "route": {
      "update": {
        "button": "Aktualizovat každou kopii ({databases})",
        "rest": "Aktualizovat zbytek ({databases})",
        "also": "Nainstalovat také do jiné databáze",
        "title": "Aktualizovat {app} na {version}",
        "body": "Tento soubor je novější než každá kopie na tomto serveru. Každá kopie běží ve stejné verzi, takže se aktualizuje každá, s vlastní kontrolou.",
        "updated": "Aktualizováno",
        "waiting": "Zatím neaktualizováno",
        "done": "{app} běží ve verzi {version} v každé databázi."
      },
      "another": {
        "button": "Nainstalovat do jiné databáze",
        "title": "Nainstalovat {app} do jiné databáze",
        "body": "{app} {version} je nainstalována na {databases}. Každá databáze může mít vlastní kopii."
      }
    }
  },
  "hub": {
    "action": {
      "delete": "Smazat",
      "pause": "Pozastavit",
      "pausedHint": "Toto připojení je pozastavené – obnovte ho, abyste se dostali k databázi.",
      "regional": "Místní nastavení",
      "reintrospect": "Znovu introspektovat",
      "reintrospectFile": "Zdroje ze souboru se schématem nemají živou databázi — nahrajte soubor znovu.",
      "remap": "Přemapovat schéma",
      "rename": "Přejmenovat",
      "resume": "Obnovit",
      "test": "Otestovat",
      "saveAsApp": "Uložit jako aplikaci",
      "changeOwnDatabase": "Změnit ve vašem účtu"
    },
    "card": {
      "lastIntrospected": "Poslední introspekce",
      "latency": "Latence",
      "latencyMs": "{latency, number} ms",
      "never": "Nikdy",
      "pages": "Stránky",
      "paused": "Adminium se k této databázi nepřipojuje. Její stránky se znovu načtou, jakmile ji obnovíte.",
      "pausedSince": "Pozastaveno {when} – Adminium se k této databázi nepřipojuje. Její stránky se znovu načtou, jakmile ji obnovíte.",
      "readOnly": "Jen pro čtení",
      "tables": "Tabulky",
      "timezone": "Časové pásmo",
      "timezoneGuessed": "z tohoto serveru",
      "timezoneNone": "nenastaveno — data se zobrazují v {zone}, což je pásmo tohoto serveru"
    },
    "connectNew": "Nové připojení",
    "delete": {
      "body": "Tímto smažete „{name}“ a z něj vygenerované stránky. Vaší databáze se to nijak nedotkne.",
      "cancel": "Zrušit",
      "close": "Zavřít",
      "confirm": "Smazat připojení",
      "failed": "Připojení se nepodařilo smazat. Zkuste to znovu.",
      "prompt": "Potvrďte zadáním {name}",
      "success": "Připojení „{name}“ smazáno",
      "title": "Smazat připojení",
      "forbidden": "Vaše role nezahrnuje správu připojení, proto toto připojení nebylo smazáno.",
      "liveKeys": {
        "body": "Stránky postavené na těchto klíčích by přestaly fungovat. Nejprve je zrušte na stránce Veřejné API a potom připojení smažte.",
        "title": "Toto připojení stále používají publikovatelné klíče"
      }
    },
    "empty": {
      "body": "Připojte databázi a Adminium z jejího schématu vygeneruje váš administrační panel.",
      "cta": "Připojit databázi",
      "title": "Zatím žádné zdroje dat"
    },
    "hostedApps": "Hostované aplikace",
    "introspect": {
      "failed": "Introspekce selhala. Zkuste to znovu.",
      "masksProposed": "{count, plural, one {# sloupec navržen} few {# sloupce navrženy} other {# sloupců navrženo}} k maskování — zkontrolujte v editoru přemapování.",
      "noChanges": "Schéma beze změn — žádný nový snímek.",
      "updated": "Schéma znovu introspektováno"
    },
    "pause": {
      "body": "Adminium přestane otevírat jakékoli připojení k „{name}“. {pages, plural, one {# stránka} few {# stránky} many {# stránky} other {# stránek}}, naplánované reporty a hostované aplikace přestanou načítat data, dokud připojení neobnovíte.",
      "confirm": "Pozastavit připojení",
      "keeps": "Nic se nemaže – připojení, jeho schéma i {pages, plural, one {jeho # stránka} few {jeho # stránky} many {jeho # stránky} other {jeho # stránek}} zůstávají zachovány a jedním kliknutím je vrátíte zpět.",
      "pauseFailed": "Připojení se nepodařilo pozastavit. Zkuste to znovu.",
      "pausedToast": "Připojení „{name}“ pozastaveno",
      "resumeFailed": "Připojení se nepodařilo obnovit. Zkuste to znovu.",
      "resumedToast": "Připojení „{name}“ obnoveno",
      "title": "Pozastavit toto připojení?"
    },
    "regional": {
      "currency": "Měna",
      "currencyHelper": "Slouží k formátování částek. Nepovinné — bez ní se změní jen formátování.",
      "currencyPlaceholder": "Kód ISO-4217",
      "failed": "Místní nastavení se nepodařilo uložit",
      "guessedBody": "Adminium je převzalo ze stroje, na kterém běží — nikdo je zde nezvolil. Uložením ho potvrdíte, nebo vyberte pásmo, ve kterém firma skutečně pracuje.",
      "guessedTitle": "Toto pásmo pochází ze serveru",
      "intro": "Popisují firmu, které tato databáze patří, nikoli toho, kdo ji čte. Aplikace servírované Adminiem je čtou odsud.",
      "noMatch": "Žádné odpovídající pásmo",
      "noMatchCurrency": "Žádná odpovídající měna",
      "notSet": "Nenastaveno",
      "save": "Uložit",
      "saved": "Místní nastavení bylo aktualizováno",
      "timezone": "Časové pásmo",
      "timezoneHelper": "Datum a čas se zobrazují v tomto pásmu. Bez něj aplikace hostované Adminiem přejdou na UTC a napíší to na obrazovku.",
      "timezonePlaceholder": "Oblast/Město",
      "title": "Místní nastavení"
    },
    "rename": {
      "failed": "Připojení se nepodařilo přejmenovat",
      "helper": "Jak se tato databáze jmenuje v celém Adminiu — karta, skupina v postranním panelu nad jejími stránkami a každý výběr, který ji nabízí. Samotná databáze se nepřejmenuje.",
      "label": "Název",
      "save": "Přejmenovat",
      "saved": "Připojení přejmenováno",
      "title": "Přejmenovat připojení"
    },
    "stats": {
      "connections": "Připojení",
      "healthy": "V pořádku",
      "pages": "Vygenerované stránky",
      "tables": "Zahrnuté tabulky"
    },
    "status": {
      "connected": "Připojeno",
      "error": "Chyba",
      "paused": "Pozastaveno",
      "testing": "Testuje se…",
      "unconfigured": "Koncept"
    },
    "subtitle": "{healthy, number} z {total, plural, one {# připojení} few {# připojení} other {# připojení}} v pořádku",
    "subtitlePaused": "{healthy, number} z {total, plural, one {# připojení} few {# připojení} other {# připojení}} v pořádku · {paused, number} pozastaveno",
    "test": {
      "failed": "Test připojení selhal",
      "ok": "Připojení v pořádku · {latency, number} ms"
    },
    "title": "Datová připojení",
    "workspaces": {
      "title": "Pracovní prostory",
      "subtitle": "Databáze jedné firmy sdílejí jednu nabídku. Databáze může být ve více prostorech.",
      "new": {
        "title": "Nový pracovní prostor",
        "name": "Název",
        "nameHint": "Jeho dlaždice ukazuje první písmena názvu.",
        "databases": "Databáze, které do něj patří",
        "tables": "{engine} · {count, plural, one {# tabulka} few {# tabulky} many {# tabulky} other {# tabulek}}",
        "first": "Od teď se nabídka všech řadí podle pracovních prostorů. Databáze mimo ně se zobrazí v části Ostatní databáze.",
        "create": "Vytvořit pracovní prostor"
      },
      "error": {
        "nameRequired": "Zadejte název pracovního prostoru.",
        "nameLong": "Název může mít nejvýše 80 znaků.",
        "nameTaken": "Pracovní prostor s tímto názvem už existuje.",
        "noDatabase": "Zaškrtněte alespoň jednu databázi.",
        "saveFailed": "Pracovní prostor se nepodařilo uložit. Zkuste to znovu.",
        "deleteFailed": "Pracovní prostor se nepodařilo smazat. Zkuste to znovu."
      },
      "created": "Pracovní prostor „{name}“ vytvořen",
      "deleted": "Pracovní prostor „{name}“ smazán",
      "rename": {
        "title": "Přejmenovat pracovní prostor",
        "save": "Přejmenovat"
      },
      "delete": {
        "title": "Smazat {name}?",
        "body": "Jeho databáze zůstanou. Jen z tohoto prostoru odejdou.",
        "last": "Je to poslední pracovní prostor: nabídka všech se vrátí k jednomu seznamu.",
        "confirm": "Smazat"
      },
      "connection": {
        "title": "Pracovní prostory pro {name}",
        "newInline": "Nový pracovní prostor…",
        "note": "Jeho stránky a aplikace se zobrazí v každém zaškrtnutém prostoru. Nikomu se nemění přístup.",
        "saved": "Pracovní prostory uloženy",
        "action": "Pracovní prostory…"
      },
      "reorderFailed": "Pořadí se nepodařilo uložit. Zkuste to znovu.",
      "moved": "{name} přesunut na {position}. místo z {total}.",
      "move": "Přesunout {name}. Přetáhněte, nebo použijte šipky.",
      "otherLock": "Vždy poslední. Nelze přejmenovat ani smazat.",
      "sender": "Odesílatel",
      "empty": {
        "title": "Zatím žádné pracovní prostory",
        "body": "Dokud žádný není, nabídka všech ukazuje stránky všech databází pohromadě."
      },
      "youAreIn": "Pracovní prostor, ve kterém jste",
      "tickNone": "Nezaškrtnete-li nic, bude v Ostatních databázích.",
      "docsLink": "Jak fungují pracovní prostory"
    }
  },
  "intent": {
    "analytics": {
      "description": "Nástěnky, grafy a mřížky jen pro čtení. Žádné formuláře, žádné zápisy — každá role omezena na Prohlížejícího.",
      "title": "Analytika jen pro čtení"
    },
    "crud": {
      "description": "Jedna editační stránka na tabulku plus vyhledávání a import/export — minimální domov, žádné nástěnky.",
      "title": "CRUD tabulky"
    },
    "fullAdmin": {
      "description": "Nástěnky, CRUD stránky, vyhledávání, importy a exporty — vše, co vaše schéma podporuje.",
      "title": "Kompletní administrace"
    },
    "subtitle": "Záměr určuje, které stránky se vygenerují. Později ho můžete změnit — změna navrhne regeneraci, nikdy tiché přepsání.",
    "support": {
      "description": "Nejprve fronty, stránky tiketů a detailů zákazníků. Mazání ve výchozím stavu vypnuto. (Šablony front přijdou v M7 — sada stránek v1 odpovídá kompletní administraci.)",
      "title": "Konzole podpory"
    },
    "title": "Co potřebujete?",
    "trust": "Čteme pouze vaše schéma — během nastavení nikdy vaše řádková data.",
    "blank": {
      "description": "Negenerovat nic. Připojte databázi a stavte stránky, které chcete, jednu po druhé.",
      "title": "Prázdné plátno"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "Přijaté návrhy níže jsou pouze ke čtení.",
        "title": "Tento běh byl použit"
      },
      "apply": {
        "confirm": "Použít změny",
        "empty": "Není vybráno nic k použití.",
        "subtitle": "Tyto změny se zapíší v jedné transakci a lze je vrátit zpět.",
        "title": "Použít {n} návrhů"
      },
      "applyFailed": "Nic nebylo použito",
      "applyUnknown": "Server neuvedl proč.",
      "bulk": {
        "acceptAll": "Přijmout vše ≥ {pct}%",
        "clear": "Zrušit výběr",
        "thresholdAria": "Práh spolehlivosti pro „Přijmout vše“",
        "thresholdLabel": "Práh spolehlivosti"
      },
      "cat": {
        "copy": "mikrotext",
        "dashboard": "nástěnka",
        "enum": "výčet",
        "group": "navigační skupina",
        "key": "klíčové sloupce",
        "label": "popisek",
        "pii": "osobní údaje",
        "relation": "vztah",
        "template": "šablona stránky",
        "widget": "widget"
      },
      "empty": {
        "body": "Tento běh nevytvořil žádné návrhy ke kontrole.",
        "title": "Žádné návrhy"
      },
      "error": {
        "title": "Tento běh se nepodařilo načíst"
      },
      "footer": {
        "apply": "Použít {n} přijatých návrhů",
        "count": "Vybráno {n} návrhů",
        "failed": "Použití selhalo"
      },
      "group": {
        "dashboards": "Nástěnky a widgety",
        "enums": "Sémantika výčtů",
        "icons": "Ikony",
        "keys": "Klíčové sloupce",
        "labels": "Popisky a překlady",
        "microcopy": "Mikrotexty",
        "navigation": "Navigace a domény",
        "pii": "Osobní údaje a maskování",
        "relations": "Vztahy",
        "templates": "Šablony stránek"
      },
      "header": {
        "agree": "{n} shodných",
        "byo": "BYO",
        "conflict": "{n} konfliktů",
        "countsAria": "Počty návrhů",
        "model": "Model",
        "new": "{n} nových",
        "pathByo": "Kopírovat a vložit",
        "pathDirect": "Přímé API",
        "rejects": "{n} zamítnutí",
        "snapshot": "Snímek",
        "title": "Zkontrolovat návrhy AI"
      },
      "notReady": {
        "body": "Běh musí být ověřen, než bude možné jeho návrhy zkontrolovat. Nejprve vygenerujte nebo vložte odpověď.",
        "title": "Tento běh zatím nemá návrhy ke kontrole"
      },
      "row": {
        "acceptAria": "Přijmout návrh {noun} pro {target}",
        "confidenceAria": "Spolehlivost {pct}%",
        "hideTranslations": "Skrýt překlady",
        "keptEdited": "ponecháno – upraveno vámi",
        "noAi": "Žádný návrh AI",
        "rejectsCallout": "AI zamítá heuristické rozhodnutí – před přijetím potvrďte.",
        "showTranslations": "Zobrazit překlady"
      },
      "section": {
        "acceptedCount": "{n} přijato",
        "selectAllAria": "Vybrat vše v {group}"
      },
      "status": {
        "agree": "Souhlasí",
        "conflict": "Konflikt",
        "heuristicOnly": "Pouze heuristika",
        "locked": "Uzamčeno",
        "new": "Nový",
        "rejects": "Zamítá heuristiku"
      },
      "toast": {
        "applied": "Použito {n} návrhů",
        "appliedPartial": "Použito {n} návrhů (některé přeskočeny)",
        "applyFailed": "Návrhy se nepodařilo použít",
        "undoFailed": "Tuto změnu se nepodařilo vrátit zpět"
      },
      "value": {
        "absent": "Žádná",
        "dash": "—",
        "description": "Popis",
        "display": "Zobrazení",
        "enumCategory": "Kategorie",
        "enumWorkflow": "Pracovní postup",
        "guidance": "Pokyn prázdného stavu",
        "headline": "Nadpis prázdného stavu",
        "key": "Klíč",
        "label": "Popisek",
        "none": "Žádná hodnota",
        "notPii": "Nejsou osobní údaje",
        "rank": "pořadí {n}",
        "span": "šířka {n}",
        "subtitle": "Podtitul stránky",
        "tableCount": "{n} tabulek",
        "widgetCount": "{n} widgetů"
      }
    }
  },
  "meta": {
    "checking": "Zjišťuje se, kde má Adminium své tabulky…",
    "keep": {
      "description": "Tam, kde má Adminium své tabulky teď. Nic se nepřesouvá a do vaší databáze se nezapisuje.",
      "title": "Ponechat v souboru na tomto počítači"
    },
    "move": {
      "copying": "Přesouvání tabulek Adminia…",
      "copyingBody": "Kopírují se všechny tabulky adminium_ do nové databáze. Vašich zdrojových dat se to nedotkne a k přepnutí dojde až po ověření kopie.",
      "failed": "Tabulky Adminia se nepodařilo přesunout — zkuste to znovu.",
      "restarting": "Restartování…",
      "restartingBody": "Kopie je hotová. Adminium se restartuje na novou databázi — tato stránka bude za pár sekund pokračovat sama.",
      "timeout": "Adminium své tabulky přesunulo, ale zatím se nevrátilo. Vaše data jsou v nové databázi v bezpečí — za chvíli stránku načtěte znovu.",
      "title": "Přesouvání tabulek Adminia"
    },
    "sameDb": {
      "description": "Tabulky adminium_* se vytvoří vedle vašich zdrojových tabulek. Nejjednodušší nastavení — vyžaduje roli s právy zápisu a CREATE TABLE.",
      "disabledFile": "Soubor schématu nemá živou databázi — zvolte pro vlastní tabulky Adminia samostatnou databázi.",
      "disabledNoDdl": "Tato role nemůže spouštět DDL — migrace Adminia vyžadují CREATE TABLE. Zvolte pro vlastní tabulky Adminia samostatnou databázi.",
      "disabledReadOnly": "Vaše role je jen pro čtení — Adminium do této databáze nikdy nezapisuje. Zvolte pro vlastní tabulky Adminia samostatnou databázi.",
      "title": "Stejná databáze"
    },
    "separate": {
      "description": "Adminium drží své tabulky v jiné databázi. Váš zdroj zůstává nedotčen — vyžadováno pro zdroje jen pro čtení.",
      "dsn": "Připojovací řetězec meta databáze",
      "errorTitle": "Meta úložiště není kompatibilní",
      "helper": "Vyžaduje práva zápisu + DDL — Adminium tam spouští vlastní migrace.",
      "insufficient": "Tato role nemůže hostit meta úložiště — Adminium tam potřebuje práva zápisu a CREATE TABLE.",
      "ok": "Kompatibilní — zápis ✓ · DDL ✓",
      "test": "Otestovat připojení",
      "title": "Samostatná databáze"
    },
    "settled": {
      "body": "Adminium má své tabulky tam, kde jsou teď, a tento krok je nepřesouvá. Není zde co vybírat."
    },
    "subtitle": "Stránky, role, auditní log a nastavení žijí v tabulkách s předponou adminium_ — nikdy se nemíchají s vašimi daty.",
    "testFailed": "Připojení se nezdařilo.",
    "title": "Kde má Adminium uchovávat své vlastní tabulky?",
    "v1Note": {
      "body": "Tento server už drží své vlastní tabulky v nakonfigurované databázi a tento krok je nepřesouvá. Ověřuje, že je vaše volba kompatibilní s tímto připojením — server vynucuje stejné pravidlo nezávisle (409 META_PLACEMENT_INVALID).",
      "title": "O této instalaci"
    },
    "willMove": {
      "body": "Adminium nyní používá vestavěné úložiště SQLite. Tlačítko Pokračovat zkopíruje toto úložiště do zvolené databáze a restartuje se na ni — účty, stránky i nastavení jdou s ním, takže zůstanete přihlášeni.",
      "title": "Tento krok přesune tabulky Adminia"
    }
  },
  "pages": {
    "action": {
      "delete": "Smazat stránku",
      "duplicate": "Duplikovat",
      "edit": "Upravit stránku",
      "hide": "Skrýt z postranního panelu",
      "show": "Zobrazit v postranním panelu"
    },
    "attachments": {
      "accept": "Povolené typy souborů",
      "acceptHint": "Když nevyberete žádný, přijme se vše, co tento server povoluje. Volba zde může seznam jen zúžit, nikdy rozšířit.",
      "column": {
        "adoptHint": "Tato tabulka už tento sloupec má, takže se nic nevytváří — použije se tak, jak je.",
        "bound": "Soubory jsou uloženy ve sloupci {column} této tabulky.",
        "boundHint": "Pozdější vypnutí tuto stránku odpojí. Sloupec ani soubory v něm se nezmění.",
        "confirm": "Spustit",
        "create": "Vytvořit sloupec",
        "createHint": "Adminium přidá do této tabulky jeden textový sloupec. Přesný příkaz uvidíte dřív, než se cokoli spustí.",
        "createdHint": "Sloupec teď existuje. Uložte tuto stránku a propojení bude hotové.",
        "failed": "Tohle nevyšlo",
        "invalid": "Název sloupce musí začínat písmenem a smí obsahovat jen malá písmena, číslice a podtržítka.",
        "label": "Sloupec, který obsahuje soubory",
        "required": "Pojmenujte sloupec.",
        "tooLong": "Tento název je pro sloupec příliš dlouhý.",
        "use": "Použít tento sloupec",
        "wrongType": "Tato tabulka už sloupec s tímto názvem má a nemůže obsahovat odkaz na soubor. Zvolte jiný název."
      },
      "destination": "Kam soubory míří",
      "destinationDefault": "Výchozí cíl úložiště",
      "destinationHint": "Ponechte výchozí, pokud soubory této tabulky nepatří jinam.",
      "destinationIsDefault": "{name} (výchozí)",
      "destinationLocal": "Disk tohoto serveru",
      "enable": "Každý záznam si může uchovávat seznam souborů",
      "enableHint": "Soubory se propojují na straně Adminia, takže tato tabulka nepotřebuje nový sloupec — funguje to i na připojení jen pro čtení a na tabulce, kterou raději neměníte.",
      "enableHintColumn": "Soubory se ukládají do jednoho sloupce této tabulky, takže se objeví v dialozích Nový a Upravit i u každého záznamu.",
      "enableHintSidecar": "Soubory se místo toho propojí na straně Adminia. Objeví se na stránce každého záznamu, ne v dialogu Nový.",
      "maxBytes": "Největší soubor (MB)",
      "maxBytesHint": "Nechte prázdné a bude se řídit limitem serveru. Číslo zde ho může jen snížit.",
      "maxCount": "Nejvíc souborů na záznam",
      "maxCountHint": "Nechte prázdné a přijme se jich tolik, kolik záznam potřebuje.",
      "sidecar": {
        "noPrivilege": "Role tohoto připojení nemůže měnit tabulky, takže do něj Adminium nemůže přidat sloupec.",
        "readOnlyIntent": "Toto připojení je nastavené jen pro čtení a analýzu, takže do něj Adminium nemůže přidat sloupec.",
        "readOnlyRole": "Toto připojení se přihlašuje rolí jen pro čtení, takže do něj Adminium nemůže přidat sloupec.",
        "schemaFile": "Toto připojení vzniklo ze souboru se schématem, takže do něj Adminium nemůže přidat sloupec."
      },
      "type": {
        "office": "Dokumenty Office",
        "text": "Prostý text"
      },
      "pictureHint": "Pro vlastní obrázek položky nastavte v části Sloupce sloupec na Obrázek."
    },
    "columns": {
      "addFromLinked": "Z propojených tabulek",
      "addFromTable": "Z tabulky {table}",
      "addLinkedFrom": "Tabulky, které sem odkazují",
      "addLinkedFromHelp": "Spočítejte řádky odkazující na každý záznam nebo sečtěte jedno z jejich čísel.",
      "addLinkedHelp": "Zobrazí hodnotu z tabulky, na kterou odkazuje propojovací sloupec.",
      "addNoMatches": "Dotazu „{query}“ neodpovídají žádné sloupce.",
      "addOpen": "Přidat sloupec",
      "addSearch": "Hledat sloupce…",
      "addTitle": "Přidat sloupec",
      "addVia": "přes {column}",
      "avatar": "Iniciály",
      "avatarToggle": "Zobrazit iniciály vedle {name}",
      "countBadge": "Počet",
      "dragHandle": "Přesunout {name}",
      "empty": "Zatím žádné sloupce — přidejte je níže.",
      "file": {
        "acceptHelp": "Nechte všechny typy vypnuté a sloupec přijme vše, co přijímá tento server. Výběrem typů lze seznam jen zúžit — sloupec nikdy nepřijme typ, který server odmítá.",
        "acceptLabel": "Povolené typy",
        "badge": "Soubor",
        "destinationDefault": "Výchozí cíl úložiště",
        "destinationHelp": "Kam se ukládají data nahraná přes tento sloupec.",
        "destinationLabel": "Cíl úložiště",
        "inlineHelp": "V buňce se vykreslí jen obrázky. Vše ostatní zůstane štítkem s názvem a velikostí, ať je toto nastaveno jakkoli.",
        "inlineLabel": "Zobrazit v tabulce",
        "maxCountHelp": "Nechte prázdné, aby se přijalo tolik souborů, kolik záznam potřebuje.",
        "maxCountLabel": "Nejvíce souborů na záznam",
        "maxCountToggle": "Nejvíce souborů pro {name}",
        "maxHelp": "Nechte prázdné a použije se limit serveru. Sloupec může chtít jen méně.",
        "maxLabel": "Největší soubor (MB)",
        "maxToggle": "Největší soubor, který {name} přijme, v MB",
        "multipleHelp": "Sloupec ukládá seznam souborů místo jednoho. Stávající jednotlivé hodnoty fungují dál — čtou se jako seznam s jednou položkou.",
        "multipleLabel": "Pojmout více souborů",
        "ref": {
          "id": "ID souboru v Adminiu",
          "key": "Klíč v cíli úložiště",
          "url": "Odkaz na soubor"
        },
        "refHelp": "Co se do tohoto sloupce zapíše při nahrání souboru. Už uložené hodnoty fungují dál — mění se jen ta příští.",
        "refLabel": "Uložená hodnota",
        "refTooNarrow": "Tento sloupec je příliš krátký, než aby takovou hodnotu pojal. Vyberte takovou, kterou pojme, nebo sloupec v databázi rozšiřte.",
        "refWidth": "{shape} — potřebuje {needs} znaků, tento sloupec pojme {holds}",
        "switch": "Soubor",
        "switchToggle": "{name} ukládá soubor",
        "type": {
          "3mf": "3D model 3MF",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "3D model GLB",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "Zvuk MP3",
          "mp4": "Video MP4",
          "office": "Dokumenty Office",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "3D model STL",
          "svg": "SVG",
          "text": "Prostý text",
          "wav": "Zvuk WAV",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "Písmo WOFF2",
          "zip": "ZIP"
        },
        "acceptPictures": "Pouze obrázky. Zrušte zaškrtnutí druhů, které má tento sloupec odmítat."
      },
      "fold": {
        "avg": "Průměr",
        "max": "Max",
        "min": "Min",
        "sum": "Součet"
      },
      "foldAdd": "Přidat",
      "foldLabel": "Agregace",
      "followColumn": "Sledovat {name}",
      "header": "Záhlaví pro {name}",
      "help": "Přetažením změňte pořadí sloupců, přejmenujte jejich záhlaví a vyberte, které se v tabulce zobrazí.",
      "lookupBack": "Zpět",
      "lookupBadge": "Propojený",
      "lookupBroken": "Toto propojení už nelze vyhodnotit",
      "lookupBrokenBody": "Schéma se mezitím změnilo. Začněte propojení znovu.",
      "lookupBrowse": "Vyberte, co zobrazit z tabulky {table}",
      "mask": "Maskovat",
      "maskHelp": "Maskování skryje hodnotu za tlačítko pro zobrazení těm, kdo ji smí vidět. To, zda data vůbec opustí databázi, se nastavuje u připojení, ne zde.",
      "maskToggle": "Skrýt {name} za tlačítko pro zobrazení",
      "masked": "Maskováno",
      "none": {
        "body": "Sloupce se při generování stránky načtou z tabulky. Připojte tuto stránku k tabulce a vygenerujte ji znovu.",
        "title": "Tato stránka zatím nemá sloupce"
      },
      "pk": "Klíč",
      "remove": "Odebrat {name}",
      "schemaUnavailable": "Sloupce databáze se nepodařilo načíst, takže zde nelze sloupce přidat.",
      "shown": "Zobrazeno",
      "toggle": "Zobrazit {name} v tabulce",
      "avatarPicture": {
        "name": "Obrázek vedle názvu",
        "it": "Obrázek vedle",
        "toggle": "Zobrazit obrázek řádku vedle {column}, nebo jeho iniciály",
        "none": "Zatím žádný sloupec neobsahuje obrázek, proto se zobrazí iniciály.",
        "from": "Obrázek ze sloupce"
      },
      "holds": {
        "label": "Obsahuje",
        "name": "Co obsahuje {name}",
        "text": "Text",
        "picture": "Obrázek",
        "file": "Soubor",
        "app": "Tento sloupec nastavuje aplikace {app}: obsahuje {kind, select, picture {obrázky} other {soubory}} do velikosti {size}. Zde ho nelze změnit.",
        "appUnnamed": "Tento sloupec nastavuje aplikace: obsahuje {kind, select, picture {obrázky} other {soubory}} do velikosti {size}. Zde ho nelze změnit.",
        "toText": "Již uložené hodnoty ve sloupci zůstanou. Formulář je zobrazí jako text.",
        "hint": "Tento sloupec zřejmě obsahuje odkazy na obrázky. Nastavte ho na Obrázek, abyste zde mohli obrázky nahrávat nebo vybírat. Odkazy, které už obsahuje, zůstanou."
      }
    },
    "create": {
      "failed": "Stránku se nepodařilo vytvořit",
      "submit": "Vytvořit stránku",
      "subtitle": "Vyberte, co stránka zobrazuje a jak vypadá. Náhled sleduje vaše volby.",
      "title": "Nová stránka"
    },
    "createButton": "Nová stránka",
    "delete": {
      "body": "Tuto akci nelze vrátit zpět. Uložená zobrazení i osobní rozvržení této stránky budou smazána všem.",
      "bodyGenerated": "Tato stránka vznikla generováním ze schématu, takže se při dalším generování vrátí. Uložená zobrazení a osobní rozvržení budou smazána všem.",
      "confirm": "Smazat stránku",
      "prompt": "Pro potvrzení napište {slug}",
      "title": "Smazat tuto stránku?",
      "failed": "Stránka nebyla smazána"
    },
    "derived": {
      "add": "Přidat sloupec",
      "atLeast": "je alespoň",
      "cancel": "Zrušit",
      "emptyBody": "Nejdřív shrňte propojenou tabulku v kartě Sloupce — pravidla zde se staví z těchto čísel.",
      "emptyTitle": "Zatím žádná vypočtená čísla",
      "fieldBadge": "Vypočteno",
      "foldBadge": "Souhrn",
      "help": "Vypočítejte čísla ze souhrnů výše a z vlastních sloupců tohoto záznamu. Počítají se při načtení stránky a nelze je řadit.",
      "label": "Záhlaví sloupce",
      "minus": "minus",
      "numberHelp": "Čísla jsou prostá desetinná — 500 nebo 12.50, nikdy 1,000 nebo 5e3.",
      "operandA": "Číslo",
      "operandB": "Číslo",
      "operator": "Operátor",
      "otherwise": "jinak",
      "percentOf": "procent z tohoto záznamu",
      "plus": "plus",
      "preset": {
        "combine": "Sečíst nebo odečíst dvě čísla",
        "percent": "Procento z čísla",
        "rule": "Pravidlo s prahem"
      },
      "previewHelp": "Ukázkové hodnoty, spočítané stejným kódem, jaký používá stránka.",
      "previewTitle": "Náhled",
      "remove": "Odebrat {name}",
      "thenShow": "pak zobrazit"
    },
    "duplicate": {
      "failed": "Stránku se nepodařilo duplikovat",
      "submit": "Duplikovat",
      "title": "Duplikovat stránku"
    },
    "editor": {
      "appearance": "Vzhled",
      "attachments": "Soubory u každého záznamu",
      "columns": "Sloupce",
      "contentInvalid": "Konfiguraci této stránky nelze přečíst",
      "contentInvalidBody": "Pochází z novější verze, nebo je poškozená. Vygenerujte stránku znovu, nebo ji smažte.",
      "contentUnavailable": "Obsah stránky se nepodařilo načíst",
      "contentUnavailableBody": "Údaje výše lze i tak uložit.",
      "data": "Data",
      "derived": "Odvozená čísla",
      "details": "Podrobnosti",
      "generated": {
        "body": "Vaše změny při dalším generování zůstanou – stránka se označí jako upravená a nechá se být. Smazání ale vydrží jen do chvíle, než ji další generování znovu vytvoří.",
        "title": "Tato stránka byla vygenerována z vašeho schématu"
      },
      "itemsPending": "Nejprve uložte změnu výše – obsah stránky se znovu sestaví z nové šablony a tabulky.",
      "missing": "Tato stránka už neexistuje",
      "missingBody": "Mohla být smazána nebo odstraněna generováním.",
      "notBindable": "Tato šablona není vázaná na jednu tabulku",
      "notBindableBody": "Její obsah se skládá z widgetů. Otevřete stránku a přidejte je tlačítkem „Upravit“.",
      "openPage": "Otevřít stránku",
      "recompose": "Tato stránka bude znovu sestavena",
      "recomposeBody": "Uložení nahradí její obsah novým rozvržením pro šablonu a tabulku výše. Úpravy sloupců a widgetů na této stránce budou ztraceny.",
      "save": "Uložit změny",
      "saveFailed": "Změny se nepodařilo uložit",
      "schemaFailed": "Tabulky se nepodařilo načíst",
      "schemaFailedBody": "Toto připojení možná ještě nebylo analyzováno. Spusťte introspekci ve Studiu → Datová připojení.",
      "title": "Upravit stránku"
    },
    "empty": {
      "body": "Připojte databázi a stránky se vygenerují automaticky, nebo si jednu vytvořte ručně.",
      "title": "Zatím žádné stránky"
    },
    "field": {
      "connection": "Zdroj dat",
      "connectionNone": "Žádný",
      "group": "Skupina v panelu",
      "groupHint": "Ve které části postranního panelu se objeví.",
      "icon": "Ikona",
      "iconHint": "Zobrazuje se vedle názvu stránky v postranním panelu.",
      "iconPick": "Vyberte ikonu stránky",
      "newRowLabel": "Tlačítko pro přidání",
      "newRowLabelHint": "Co je napsáno na tlačítku, které přidává záznam. Ponechte prázdné pro výchozí popisek, který je přeložený.",
      "padding": "Okraje stránky",
      "slug": "Adresa stránky",
      "slugHint": "Malá písmena, číslice a pomlčky. Jen poslední část – zbytek adresy doplníme za vás.",
      "slugTaken": "Tuto adresu už používá jiná stránka.",
      "slugWarning": "Změna adresy rozbije stávající odkazy a záložky na tuto stránku.",
      "table": "Tabulka",
      "tableChoose": "Vyberte tabulku…",
      "tableCreateHint": "Tabulka, ze které stránka čte.",
      "tableNeedsConnection": "Nejprve vyberte zdroj dat.",
      "tableNoConnection": "Nejprve připojte databázi — tato stránka se sestavuje z jedné z jejích tabulek.",
      "tableNone": "Nepřipojeno",
      "template": "Šablona",
      "templateHint": "Určuje, co stránka může obsahovat. Lze změnit později.",
      "title": "Název",
      "titleHint": "Zobrazuje se v postranním panelu a v hlavičce stránky.",
      "visible": "Zobrazit v postranním panelu",
      "visibleHint": "Skrytá stránka zůstává dostupná na své URL každému, kdo má odkaz.",
      "width": "Šířka obsahu",
      "widthHint": "Jak široký může být sloupec s obsahem stránky na velké obrazovce.",
      "groupApp": "Ve vlastní sekci své aplikace"
    },
    "filters": {
      "add": "Přidat filtr",
      "control": "Ovládací prvek pro {column}",
      "down": "Posunout {column} dolů",
      "empty": "Tato stránka nemá žádné filtry. Přidejte jeden níže.",
      "full": "Stránka zobrazí nejvýše {max} filtrů.",
      "name": "Název pro {column}",
      "remove": "Odebrat filtr {column}",
      "reset": "Zpět k navrženým filtrům",
      "subtitle": "Otázky, které může panel nástrojů klást o této tabulce. Bez úprav sleduje tabulku.",
      "title": "Filtry",
      "up": "Posunout {column} nahoru"
    },
    "fit": {
      "alternatives": {
        "title": "Použít tabulku, která už vyhovuje",
        "help": "Do vaší databáze se nic nezapisuje — stránka se jen nasměruje na tabulku, která už má, co je potřeba.",
        "use": "Použít tuto tabulku"
      },
      "checkFailed": "Adminium nemohlo tuto tabulku zkontrolovat",
      "checkFailedBody": "Stránku můžete přesto vytvořit. Pokud ji tabulka neunese, vytvoření to oznámí.",
      "columns": {
        "title": "Přidat do této tabulky, co chybí",
        "help": "Adminium přidá do vaší tabulky tyto sloupce. Přesný příkaz uvidíte dříve, než se cokoli spustí, a nic se neodstraňuje.",
        "review": "Zobrazit změnu",
        "confirm": "Spustit",
        "failed": "To se nepovedlo",
        "partial": "Jednu věc, kterou tato stránka potřebuje, za vás přidat nelze — zůstane tedy nekompletní.",
        "cannot": "Tohle za vás Adminium přidat nemůže",
        "cannotBody": "Tato stránka potřebuje odkaz na jinou tabulku, který je třeba nastavit v Studio → Schéma.",
        "halfDone": "Sloupce byly přidány, ale Adminium nemohlo zaznamenat jejich význam",
        "halfDoneBody": "Nic není třeba spouštět znovu — sloupce existují. Nastavte jejich význam v Studio → Schéma, nebo o to požádejte správce."
      },
      "needs": "Aby šla stránka sestavit, tabulka potřebuje:",
      "noDdl": "Adminium nemůže tuto tabulku změnit za vás",
      "role": {
        "eventDate": "datum u každého řádku",
        "title": "textový sloupec, který se zobrazí jako název řádku",
        "status": "stavový sloupec, jehož hodnoty odpovídají krokům postupu",
        "personFk": "odkaz na tabulku osob",
        "shiftType": "sloupec určující, o jaký typ směny jde"
      },
      "slotOnly": "Nic v této tabulce nedokáže naplnit oblast „{slot}“.",
      "tag": {
        "title": "Použít sloupec, který už máte",
        "help": "Zaznamená se pouze význam sloupce. Vaše databáze se nemění a v Studio → Schéma to lze vrátit zpět.",
        "action": "Použít tento sloupec",
        "failed": "Tento sloupec se nepodařilo označit"
      },
      "title": "Tato tabulka zatím nemůže tuto stránku naplnit",
      "table": {
        "title": "Založit pro tuto stránku novou tabulku",
        "help": "Adminium vytvoří tabulku se vším, co tato stránka potřebuje. Než se cokoli spustí, uvidíte přesný příkaz, a vaše ostatní tabulky zůstanou beze změny.",
        "open": "Nebo pro tuto stránku založit novou tabulku",
        "name": "Název tabulky",
        "nameTaken": "Tabulka s tímto názvem už existuje.",
        "nameInvalid": "Použijte malá písmena, číslice a podtržítka a začněte písmenem.",
        "people": "Každý řádek přiřadit někomu z",
        "peopleNew": "Nové tabulky osob",
        "peopleCreated": "Vytvoří také „{table}“, malou tabulku osob, kterým se řádky přiřazují.",
        "noCompose": "Tabulka s tímto názvem by pro tuto stránku nefungovala. Zkuste jiný název.",
        "confirm": "Vytvořit tabulku",
        "noDdl": "Adminium zde nemůže vytvořit tabulku",
        "halfDone": "Tabulka byla vytvořena, ale Adminium nemohlo uložit význam jejích sloupců",
        "halfDoneBody": "Nic není třeba spouštět znovu — tabulka existuje. Nastavte význam jejích sloupců ve Studio → Schéma, nebo o to požádejte administrátora.",
        "notReread": "Tabulka byla vytvořena, ale Adminium ji zatím nemohlo znovu načíst",
        "notRereadBody": "Nic není třeba spouštět znovu. Obnovte schéma ve Studio → Datová připojení a pak zde vyberte novou tabulku."
      },
      "related": {
        "title": "Použít data propojené tabulky",
        "help": "Do vaší databáze se nic nezapisuje. Stránka se sestaví nad tabulkou propojenou s touto a každá položka zobrazí název z této tabulky.",
        "reason": "Data z „{date}“, každá s názvem „{title}“ přes „{via}“",
        "chosen": "Sestaveno nad {table}, každá položka s názvem „{title}“ z {from}",
        "undo": "Zpět na {table}"
      }
    },
    "form": {
      "addLines": "{label} jako řádky",
      "dialog": {
        "cta": "Tlačítko",
        "ctaIcon": "Ikona tlačítka",
        "iconDefault": "Výchozí",
        "subtitle": "Podtitul",
        "title": "Název dialogu",
        "titleHelp": "Prázdné použije vygenerovaná slova."
      },
      "field": {
        "availability": "Obsazeno, když",
        "availabilityAny": "Jakýkoli řádek má tento čas",
        "availabilityHelp": "Jiný řádek má stejný čas. Vyberte sloupec pro zúžení na jednu místnost, osobu či stroj. Bez něj se nic nezobrazí jako obsazené.",
        "availabilityOff": "Nekontrolovat",
        "control": "Ovládací prvek",
        "down": "Posunout {name} dolů",
        "drag": "Přeskupit {name}",
        "help": "Text nápovědy",
        "initial": "Počáteční hodnota",
        "initialHelp": "S čím začíná NOVÝ záznam. Při úpravě se nikdy nepoužije.",
        "initialLiteral": "Pevná hodnota",
        "initialNone": "Nic",
        "initialNow": "Aktuální datum a čas",
        "initialToday": "Dnes",
        "initialUser": "Kdo je přihlášen",
        "initialValue": "Hodnota",
        "label": "Popisek",
        "placeholder": "Zástupný text",
        "recap": "Shrnutí",
        "recapHelp": "Shrnující pole. Jeho text se zatím upravuje v JSON stránky.",
        "remove": "Odebrat {name}",
        "required": "Vyžádat si to",
        "requiredHelp": "Formulář bez toho neuloží. Co vyžaduje DATABÁZE, se nastavuje ve Schématu.",
        "ruleChecks": "platí další kontroly",
        "ruleDatabase": "vyplňuje to databáze",
        "ruleFilled": "vyplňuje to Adminium",
        "ruleList": "jen hodnoty ze seznamu {key}",
        "ruleRequired": "databáze to vyžaduje",
        "ruleValues": "jen pevná množina hodnot",
        "rules": "Tento sloupec: {rules}.",
        "rulesLink": "Změnit ve Schématu",
        "settings": "Nastavení pro {name}",
        "slotsEnd": "do",
        "slotsEvery": "po",
        "slotsHelp": "Nechte časy prázdné pro pouhý výběr dne.",
        "slotsStart": "Časy od",
        "span": "Šířka",
        "spanHelp": "Kolik sloupců sekce toto pole zabírá.",
        "up": "Posunout {name} nahoru"
      },
      "gallery": {
        "choice": {
          "body": "Vybíratelné karty voleb, přepínač a posuvník.",
          "title": "Karty voleb"
        },
        "multi": {
          "body": "E-maily jako štítky, výběr role, seznam oprávnění.",
          "title": "Hromadné zadání"
        },
        "quick": {
          "body": "Jedno pole s názvem a štítky v řádku. Bez členění na sekce.",
          "title": "Rychlé vytvoření"
        },
        "repeater": {
          "body": "Reference, opakovatelné položky a průběžné součty.",
          "title": "Opakovač a součty"
        },
        "sectioned": {
          "body": "Dlouhý záznam rozdělený do pojmenovaných sekcí s rolovatelným tělem.",
          "title": "Sekce"
        },
        "segmented": {
          "body": "Segmentovaná priorita, dlouhý popis, seznam souborů, přiřazená osoba.",
          "title": "Segmenty a soubory"
        },
        "split": {
          "body": "Dva panely: první sekce vedle zbytku. Určeno pro kalendář.",
          "title": "Rozdělený panel"
        },
        "upload": {
          "body": "Plocha pro média, měnová pole, štítky a přepínač publikování.",
          "title": "Nahrávání a štítky"
        },
        "wizard": {
          "body": "Průvodce krok za krokem s ukazatelem postupu a patičkou Zpět / Další.",
          "title": "Průvodce"
        }
      },
      "missing": {
        "title": "Není v tomto formuláři. Sloupec, který databáze vyžaduje, se při otevření dialogu doplní sám."
      },
      "preview": "Náhled",
      "previewEntity": "záznam",
      "reset": "Vrátit na vygenerovaný",
      "section": {
        "add": "Přidat sekci",
        "columnCount": "{count} sloupců",
        "columns": "Sloupce",
        "empty": "Zatím tu nejsou žádná pole — přesuňte sem nějaké nebo je přidejte níže.",
        "label": "Název sekce",
        "remove": "Odebrat tuto sekci",
        "unnamed": "Nepojmenovaná sekce"
      },
      "subtitle": "Co ukazují dialogy Nový a Upravit. Dokud se nezmění, řídí se tabulkou.",
      "title": "Formulář pro vytvoření"
    },
    "icon": {
      "noMatches": "Tomuto hledání neodpovídají žádné ikony.",
      "none": "Vyberte ikonu",
      "search": "Hledat ikony"
    },
    "list": {
      "count": "{count, plural, one {# stránka} few {# stránky} many {# stránky} other {# stránek}}",
      "title": "Stránky"
    },
    "loadFailed": {
      "body": "Správa stránek vyžaduje oprávnění „Spravovat stránky“. Požádejte správce, aby ho přidal některé z vašich rolí.",
      "title": "Stránky se nepodařilo načíst"
    },
    "origin": {
      "generated": "Vygenerovaná",
      "llm": "Asistent",
      "manifest": "Doplněk",
      "project": "Kód projektu",
      "system": "Systémová",
      "user": "Vlastní"
    },
    "padding": {
      "custom": "Vlastní…",
      "default": "Výchozí pro tuto šablonu",
      "none": "Žádné",
      "standard": "Standardní (28 × 24)",
      "x": "Po stranách (px)",
      "y": "Nahoře a dole (px)"
    },
    "preview": {
      "note": "Nákres rozvržení, nikoli vašich dat. Skutečná stránka se naplní po uložení.",
      "untitled": "Nepojmenovaná stránka"
    },
    "project": {
      "badge": {
        "changed": "Změněno na serveru",
        "conflict": "Konflikt",
        "outside": "Mimo projekt"
      },
      "changed": {
        "body": "Stáhněte změny do projektu a nasaďte ho, jinak zůstanou jen na tomto serveru:",
        "title": "{count, plural, one {# stránka byla změněna na tomto serveru} few {# stránky byly změněny na tomto serveru} many {# stránky bylo změněno na tomto serveru} other {# stránek bylo změněno na tomto serveru}}"
      },
      "conflicts": {
        "body": "Tento server si ponechá svou verzi, dokud jednu nevyberete.",
        "title": "{count, plural, one {# stránka byla změněna zde i v projektu} few {# stránky byly změněny zde i v projektu} many {# stránky bylo změněno zde i v projektu} other {# stránek bylo změněno zde i v projektu}}"
      },
      "fromCode": "Tato stránka pochází z {source}. Změňte ji tam.",
      "invalid": {
        "body": "Opravte tyto soubory. Do té doby zůstává v platnosti poslední platná verze.",
        "title": "{count, plural, one {# soubor projektu nebyl použit} few {# soubory projektu nebyly použity} many {# souboru projektu nebylo použito} other {# souborů projektu nebylo použito}}"
      },
      "keepServer": "Ponechat verzi serveru",
      "notConfigured": "Některé z nich patří k databázi, kterou projekt neuvádí. Přidejte ji do adminium.config.ts, aby její stránky zůstaly v projektu.",
      "outside": {
        "body": "Existují jen na tomto serveru. Stáhněte je do projektu, abyste je zachovali:",
        "title": "{count, plural, one {# stránka není v projektu} few {# stránky nejsou v projektu} many {# stránky není v projektu} other {# stránek není v projektu}}"
      },
      "resolveFailed": "Tuto změnu nelze provést.",
      "useProject": "Použít verzi projektu"
    },
    "row": {
      "menu": "Akce pro {title}"
    },
    "sidebar": {
      "discard": "Zahodit",
      "emptyGroup": "V této skupině nejsou žádné stránky.",
      "help": "Změňte pořadí stránek uvnitř skupiny, nebo některou přesuňte do jiné skupiny. Změny platí pro všechny.",
      "moveDown": "Posunout {title} dolů",
      "moveTo": "Přesunout {title} do skupiny",
      "moveUp": "Posunout {title} nahoru",
      "save": "Uložit pořadí",
      "saveFailed": "Nové pořadí se nepodařilo uložit",
      "ungrouped": {
        "body": "Tyto stránky na své URL fungují, ale v postranním panelu se nikde neobjeví. Otevřete každou z nich a vyberte skupinu.",
        "title": "Některé stránky nepatří do žádné skupiny"
      },
      "apps": {
        "title": "V sekcích nainstalovaných aplikací",
        "body": "Každá aplikace má své stránky ve vlastní sekci postranního panelu."
      }
    },
    "status": {
      "hidden": "Skrytá",
      "live": "Aktivní"
    },
    "subtitle": "Přidávejte, upravujte a uspořádejte stránky své aplikace i jejich pořadí v postranním panelu.",
    "tab": {
      "pages": "Všechny stránky",
      "sidebar": "Pořadí v panelu"
    },
    "title": "Stránky",
    "width": {
      "content": "Obsah (900 px)",
      "dash": "Dashboard (1320 px)",
      "default": "Výchozí pro tuto šablonu",
      "full": "Celá šířka (bez omezení)",
      "narrow": "Úzká (720 px)",
      "page": "Stránka (1080 px)",
      "wide": "Široká (1800 px)"
    },
    "toggleFailed": "Stránka nebyla změněna"
  },
  "project": {
    "actions": {
      "bulk": "Jeden nebo více záznamů",
      "empty": "Žádné akce. Soubor ve složce actions/ přidá k záznamům tlačítko.",
      "needs": "Vyžaduje: {permission}",
      "single": "Jeden záznam",
      "title": "Akce"
    },
    "changes": {
      "empty": "Všechny soubory stránek a schématu odpovídají tomuto serveru.",
      "open": "Vyřešit ve Stránkách",
      "title": "Změněno na tomto serveru"
    },
    "code": {
      "disabled": "Nenačteno: desktopová aplikace kód projektu nikdy nespouští",
      "label": "Kód projektu",
      "loaded": "Načteno {when}",
      "none": "Nic nenačteno"
    },
    "failures": {
      "empty": "Od spuštění serveru žádný hook neselhal.",
      "title": "Chyby hooků"
    },
    "files": {
      "count": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}",
      "pages": "Soubory stránek",
      "schema": "Soubory schématu",
      "title": "Soubory"
    },
    "folder": "Složka",
    "hooks": {
      "empty": "Žádné hooky. Soubor ve složce hooks/ spouští kód při změně záznamů.",
      "onImport": "Také pro importy CSV",
      "title": "Hooky"
    },
    "loadFailed": "Projekt se nepodařilo načíst",
    "mode": {
      "dev": "Vývoj: složka a Studio zůstávají v souladu",
      "label": "Běží jako",
      "server": "Server: složka se mění jen nasazením"
    },
    "none": {
      "body": "Projekt je složka vytvořená příkazem `npx @adminiumjs/adminium new`. Jeho stránky, hooky a akce se zde zobrazí, když ho server spouští.",
      "title": "Tento server nespouští žádný projekt"
    },
    "pages": {
      "empty": "Žádné stránky. Soubor .tsx ve složce pages/ přidá vlastní stránku.",
      "hidden": "Není v postranním panelu",
      "title": "Stránky"
    },
    "permission": {
      "create": "Přidat",
      "delete": "Smazat",
      "read": "Zobrazit",
      "update": "Upravit"
    },
    "problems": {
      "body": "Opravte tyto soubory. Zbytek kódu projektu běží.",
      "title": "{count, plural, one {# soubor se nenačetl} few {# soubory se nenačetly} many {# souboru se nenačetlo} other {# souborů se nenačetlo}}"
    },
    "status": {
      "changed": "Změněno na tomto serveru",
      "conflict": "Konflikt",
      "invalid": "Neplatné",
      "outside": "Mimo projekt",
      "pending": "Zatím nepoužito"
    },
    "subtitle": "Složka projektu, kterou tento server spouští, a kód, který načetl.",
    "superAdminOnly": "Projekt, který tento server spouští, může vidět jen superadministrátor.",
    "title": "Projekt",
    "version": "Adminium",
    "widgets": {
      "card": "Karta nástěnky",
      "cell": "Buňka tabulky",
      "empty": "Žádné widgety. Soubor ve složce widgets/ přidá buňku tabulky nebo kartu nástěnky.",
      "title": "Widgety"
    }
  },
  "publicApi": {
    "cancel": "Zrušit",
    "close": "Zavřít",
    "error": "Něco se pokazilo",
    "keys": {
      "appHint": "Zákaznická plocha aplikace pak tento klíč obsluhuje sama — jeho rotace nevyžaduje rebuild.",
      "appLabel": "Navázat na hostovanou aplikační plochu (volitelné)",
      "appNone": "Nenavázán",
      "create": "Vytvořit klíč",
      "emptyBody": "Nejprve vytvořte rozsah a pak pro něj vytvořte klíč.",
      "emptyTitle": "Zatím žádné klíče",
      "formLabel": "Vytvoření klíče",
      "nameLabel": "Název",
      "reveal": "Zobrazit klíč",
      "revoke": "Odvolat",
      "rotate": "Rotovat",
      "scopeIsAuthBody": "Klíč se dostane přesně k tomu, co uvádí jeho rozsah, a k ničemu jinému. Nepoužívá role ani oprávnění k tabulkám a přes zbytek API nepřečte nic.",
      "scopeIsAuthTitle": "Jediným oprávněním je rozsah",
      "scopeLabel": "Rozsah",
      "scopePlaceholder": "Vyberte rozsah",
      "subtitle": "Vkládají se do JavaScriptu vaší stránky, takže je může kdokoli přečíst. Tak to má být — klíč nikdy nezmůže víc, než co dovoluje jeho rozsah.",
      "title": "Klíče"
    },
    "notRegistered": {
      "body": "Nastavte ADMINIUM_PUBLIC_API_ORIGINS na přesné adresy původu, které smějí volat, a poté restartujte. Do té doby se tyto cesty vůbec neobsluhují.",
      "title": "Na tomto serveru není zapnuto"
    },
    "origins": {
      "label": "Adresy původu, které smějí volat"
    },
    "scopes": {
      "connectionLabel": "ID připojení",
      "create": "Vytvořit rozsah",
      "delete": "Smazat",
      "deleteConfirm": "Smazat rozsah",
      "deletePrompt": "Pro potvrzení napište název rozsahu",
      "deleteTitle": "Smazat tento rozsah",
      "documentHint": "Při uložení se zkompiluje proti vašemu schématu. Každý sloupec, ke kterému se volající dostane, je uvedený zde a nikde jinde. Výchozí hodnotou může být '{'\"$generate\": \"uuid\"'}' nebo '{'\"$generate\": \"now\"'}' — server je při vytváření doplní sám, takže návštěvník může přidat řádek, aniž by volil jeho id.",
      "documentLabel": "Dokument rozsahu",
      "emptyBody": "Vytvořte si jeden níže. Před uložením se ověří proti vašemu živému schématu.",
      "emptyTitle": "Zatím žádné rozsahy",
      "formLabel": "Vytvoření rozsahu",
      "issuesTitle": "Tento rozsah se nepodařilo zkompilovat",
      "keyCount": "{count, plural, =0 {žádné klíče} one {# klíč} few {# klíče} many {# klíče} other {# klíčů}}",
      "nameLabel": "Název",
      "subtitle": "Rozsah je vše, k čemu klíč smí sáhnout — tabulky, přesné sloupce a filtr, který volající smí zúžit, ale nikdy odstranit.",
      "title": "Rozsahy",
      "deleteBodyKeys": "Rozsah s aktivními klíči nelze smazat. Nejprve jeho klíče odvolejte. Klíče, které jsou již odvolané nebo vypršely, se smažou spolu s rozsahem.",
      "liveKeys": {
        "body": "Stránky postavené na těchto klíčích by přestaly fungovat. Nejprve je odvolejte v seznamu klíčů a potom rozsah smažte.",
        "title": "Tento rozsah stále používají publikovatelné klíče"
      }
    },
    "status": {
      "heading": "Stav"
    },
    "subtitle": "Umožněte svým zákaznickým nebo zaměstnaneckým stránkám číst tuto databázi prostřednictvím rozsahu, který určíte.",
    "title": "Veřejné API",
    "toggle": {
      "hint": "Vypnutím se okamžitě zastaví každý veřejný požadavek. Nic se nemaže — klíče, rozsahy i data zůstávají zachovány.",
      "label": "Obsluhovat veřejné API"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "Maskováno",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIQUE"
    },
    "column": {
      "currency": "Měna",
      "currencyHelper": "Kód ISO 4217 použitý při formátování peněžních částek.",
      "enum": "Sémantika výčtu",
      "enumCategory": "Kategorie",
      "enumHelper": "Výčty typu pracovní postup řídí stavové štítky a sloupce kanbanu; tóny mapují hodnoty na škálu sémantických odstínů.",
      "enumKind": "Druh výčtu",
      "enumLabelFor": "Popisek pro {value}",
      "enumToneAuto": "automaticky",
      "enumToneFor": "Tón pro {value}",
      "enumWorkflow": "Pracovní postup",
      "labelHelper": "Odvozeno: {name}",
      "labelOverride": "Zobrazovaný popisek",
      "logicalType": "Logický typ",
      "logicalTypeHelper": "Odvozeno: {type} (z {dbType}) — mapuje adaptér; ve v1 nelze přepsat.",
      "nullable": "může být NULL",
      "pii": "Ve výchozím stavu maskovat",
      "piiHelper": "Maskované hodnoty se zobrazují skryté; odmaskování vyžaduje oprávnění data.unmask_pii a zaznamenává se do auditního logu.",
      "semantic": "Sémantický typ",
      "semanticHelper": "Klasifikátor: {tag} · spolehlivost {confidence}% · zdroj: {source}",
      "semanticInferred": "odvozeno: {tag}",
      "unclassified": "Zatím neklasifikováno."
    },
    "diff": {
      "count": "Změny: {count}",
      "one": "1 změna",
      "regenerate": "Znovu vygenerovat stránky",
      "revertAll": "Vrátit vše zpět",
      "revertOne": "Vrátit {change} zpět",
      "save": "Uložit úpravy",
      "saved": "Úpravy uloženy."
    },
    "empty": {
      "description": "Vyberte něco ve stromu schématu a přemapujte jeho popisek, typ, vztahy nebo maskování.",
      "title": "Vyberte tabulku nebo sloupec"
    },
    "inspector": "Inspektor",
    "loadFailed": "Schéma pro toto připojení se nepodařilo načíst.",
    "mode": {
      "design": "Návrh",
      "diagram": "Diagram",
      "remap": "Popisky a vztahy"
    },
    "modeLabel": "Režim editoru",
    "noDesign": {
      "noPrivilege": "Role tohoto připojení nemůže vytvářet ani měnit tabulky. Udělte jí oprávnění ke schématu, nebo připojte roli, která je má.",
      "readOnlyIntent": "Toto připojení bylo nastaveno pro analytiku jen pro čtení. Chcete-li upravit jeho schéma, změňte v Nastavení jeho účel.",
      "readOnlyRole": "Toto připojení se přihlašuje rolí jen pro čtení, takže Adminium nemůže měnit jeho schéma.",
      "schemaFile": "Toto připojení vzniklo ze souboru se schématem, takže není co měnit. Popisky a vztahy fungují dál."
    },
    "relations": {
      "accept": "Přijmout",
      "accepted": "Přijato",
      "add": "Přidat virtuální vztah",
      "addButton": "Přidat vztah",
      "cardinality": "Kardinalita",
      "confidence": "odvozeno · {pct}%",
      "declared": "Deklarované cizí klíče",
      "fromColumn": "Ze sloupce",
      "fromPlaceholder": "customer_id",
      "inferred": "Odvozené vztahy",
      "noColumns": "Žádný odpovídající sloupec",
      "noTables": "Žádná odpovídající tabulka",
      "noneDeclared": "Této tabulky se nedotýkají žádné deklarované cizí klíče.",
      "noneInferred": "Pro tuto tabulku nebylo nic odvozeno.",
      "overrideBadge": "úprava",
      "overrides": "Úpravy vztahů (použité)",
      "suppress": "Potlačit",
      "suppressed": "Potlačeno",
      "toColumn": "Do sloupce",
      "toTable": "Do tabulky"
    },
    "rules": {
      "fill": "Výchozí hodnota",
      "fillDb": "Vyplní to databáze (trigger)",
      "fillDefault": "Nechat na databázi",
      "fillHelp": "Co sem Adminium vloží, když to nikdo nevyplní.",
      "fillImplicit": "Adminium to vyplňuje automaticky.",
      "fillLiteral": "Pevná hodnota",
      "fillNone": "Nic — nechat prázdné",
      "fillNow": "Aktuální datum a čas",
      "fillText": "Hodnota",
      "fillUser": "Kdo je přihlášen",
      "fillUuid": "Nové jedinečné id",
      "format": "Formát",
      "formatAny": "Cokoli",
      "formatEmail": "E-mailová adresa",
      "formatPhone": "Telefonní číslo",
      "formatUrl": "Webová adresa",
      "help": "Platí všude, kde vzniká řádek — ve formulářích, importech, automatizacích i v API —, nejen v této aplikaci.",
      "max": "Největší",
      "maxLength": "Nejdelší",
      "min": "Nejmenší",
      "minLength": "Nejkratší",
      "onUpdate": "Vyplnit znovu při každé změně",
      "optionsFromDatabase": "Povolené hodnoty tohoto sloupce určuje vaše databáze. Změňte je v Návrhu.",
      "optionsHelp": "Jedna na řádek. Prázdné pole přijímá cokoli.",
      "required": "Musí být vyplněno",
      "requiredAlready": "Vaše databáze tento sloupec už vyžaduje.",
      "requiredHelp": "Formulář se na to ptá a zápis bez toho je odmítnut.",
      "title": "Pravidla",
      "optionsAnything": "Cokoli",
      "optionsInline": "Tyto hodnoty",
      "optionsList": "Seznam",
      "optionsListHelp": "Samotné seznamy upravíte ve Studiu → Seznamy.",
      "optionsListLabel": "Seznam",
      "optionsListUnavailable": "Seznamy se nepodařilo načíst.",
      "optionsMissingList": "{key} (není na tomto serveru)",
      "optionsPickList": "Vyberte seznam…",
      "optionsSource": "Povolené hodnoty",
      "optionsSourceHelp": "Seznam se napíše jednou ve Studiu a použije jej každý sloupec, který jej pojmenuje.",
      "optionsValues": "Hodnoty",
      "decided": {
        "title": "Určuje Adminium",
        "help": "Adminium toto vyplní při každém zápisu a veřejný endpoint nikdy nedovolí návštěvníkovi to nastavit.",
        "copy": "Zkopírováno z {from} řádku, na který odkazuje {via}",
        "copyAlways": "vždy, bez ohledu na to, co zapisující zadá",
        "copyDefault": "pokud zapisující nezadá hodnotu",
        "sequence": "Další číslo v pořadí, od {start}",
        "code": "Náhodný kód jako {example}",
        "remove": "Odebrat toto pravidlo",
        "rollup": "Součet {sum} přes jeho řádky v {from}",
        "rollupTimes": "Součet {sum} × {times} přes jeho řádky v {from}",
        "stampCreate": "Při vytvoření řádku se nastaví na {what}",
        "stampChange": "Nastaví se na {what}, když {column} přejde na {values}",
        "stampNow": "čas",
        "stampUserName": "jméno toho, kdo to udělá",
        "stampUserId": "ID toho, kdo to udělá",
        "stampByOrigin": "„{public}“ z veřejné strany, „{staff}“ od personálu",
        "rollupWhere": "počítají se jen řádky, kde {column} je {value}",
        "rollupBalance": "a udržuje {balance} = {of} − {minus} − tento součet",
        "rollupCap": "Zápis, který by snížil zůstatek pod nulu, je odmítnut.",
        "rollupCapUnless": "Zápis, který by snížil zůstatek pod nulu, je odmítnut, pokud není u řádku zapnuto {column}.",
        "rollupLatest": "{of} z nejnovějšího řádku v {from}, podle {by}",
        "rollupLatestRow": "a klíč toho řádku drží v {row}",
        "stampToday": "datum",
        "stampClaim": "{column} přihlášené osoby",
        "stampAddDays": "{date} plus {days} dní",
        "stampAddDaysColumn": "{date} plus počet dní podle {column}",
        "stampAddWorkingDays": "{from} plus {days} pracovních dnů",
        "stampHashOf": "otisk řádku",
        "stampFilled": "Nastaví se na {what}, když se {column} poprvé vyplní",
        "sequenceGapless": "Další číslo v pořadí, bez mezer a bez opakování",
        "sequenceScope": "počítá se zvlášť pro každé {scope}",
        "formula": "Vypočítá se z {columns} při každém zápisu",
        "format": "Zapisuje se jako {example} podle čísla v {from}",
        "scale": "Zaokrouhleno na {places} desetinných míst",
        "scaleCurrency": "Zaokrouhleno na desetinná místa své měny",
        "stampByOriginOwn": "„{public}“ z veřejné strany a z personálu to, co zvolí",
        "stampCopy": "hodnota {column}",
        "normalizeEmail": "Ukládá se bez okrajových mezer a malými písmeny",
        "normalizeTrim": "Ukládá se bez mezer na začátku a na konci",
        "states": "Mění se jen kroky, které jeho pravidla dovolují",
        "statesLock": "řádek je zamčený, dokud je {states}",
        "priced": "Zapisuje cenové pravidlo tabulky {table}: počítá se při každém uložení a nikdo jiný ho nenastavuje."
      },
      "venueLocal": "Čas zapsaný sem bez časového pásma je místním časem provozovny.",
      "fillFromCurrency": "Měna připojení",
      "fillFromSetting": "Nastavení: {setting}",
      "shape": {
        "setBy": "Nastaveno doplňkem {addOn}",
        "confirmTitle": "Vypnout pravidlo nastavené doplňkem {addOn}?",
        "numbers": "Čísla se mohou opakovat nebo chybět.",
        "totals": "Součty budou takové, jaké kdo napíše.",
        "edits": "Odeslané faktury bude možné upravovat.",
        "kept": "{addOn} to přestane vyplňovat.",
        "confirmHelp": "Jakmile ho změníte, pravidlo je vaše: žádná aktualizace aplikace ani doplňku ho nevrátí.",
        "keep": "Ponechat",
        "switchOff": "Vypnout"
      },
      "bounds": {
        "notAfter": "Nikdy později než dnes",
        "notAfterColumn": "Nikdy po {column}",
        "notAfterDays": "Nejvýše {days} dní po {column}",
        "notBefore": "Nikdy před {column}",
        "notBeforeNow": "Nikdy dříve než teď, u nového řádku"
      }
    },
    "saveFailed": "Uložení se nezdařilo: {message}",
    "subtitle": "{tables} tabulek · použito {applied} úprav",
    "table": {
      "hierarchy": "Hierarchie",
      "icon": "Ikona",
      "iconPicker": "Ikona tabulky",
      "include": "Zahrnout do vygenerované aplikace",
      "includeHelper": "Vyloučené tabulky nedostanou žádné stránky a zmizí z navigace.",
      "kind": "Druh",
      "labelHelper": "Odvozeno: {name}",
      "labelOverride": "Zobrazovaný popisek",
      "navGroup": "Navigační skupina",
      "navGroupHelper": "Umístění v navigaci určuje generátor — úprava table.navGroup není ve slovníku v1.",
      "polymorphic": "Polymorfní dvojice",
      "role": "Role",
      "rows": "Odhad počtu řádků",
      "selfFk": "Odkaz na sebe přes {column}",
      "shape": "Tvar tabulky (klasifikovaný)",
      "shapeHelper": "Klasifikace se přepočítává při každé introspekci; úpravy se vrství navrch a přežijí regeneraci.",
      "system": "Systémová",
      "unclassified": "Neklasifikováno"
    },
    "tabs": {
      "details": "Podrobnosti",
      "relations": "Vztahy"
    },
    "title": "Schéma",
    "toast": {
      "regenerateFailed": "Regenerace se nezdařila",
      "regenerated": "{created} vytvořeno · {updated} aktualizováno · {unchanged} beze změny",
      "regeneratedDetail": "Ručně upravené stránky zůstávají zachovány — na místě byly znovu vygenerovány pouze stránky s nedotčeným generated_hash.",
      "saved": "Úpravy schématu uloženy",
      "savedDetail": "Použité schéma níže odráží vaše změny."
    },
    "tree": {
      "collapse": "Sbalit tabulku",
      "excluded": "Vyloučeno",
      "expand": "Rozbalit tabulku",
      "label": "Schéma",
      "noMatches": "Vašemu hledání neodpovídají žádné tabulky.",
      "search": "Hledat tabulky a sloupce",
      "searchPlaceholder": "Hledat tabulky…",
      "unsaved": "Neuložená změna"
    },
    "unavailableBody": "Tento build zatím editor přemapování neobsahuje. Až přibude, spusťte generování znovu a přemapujte popisky, typy a vztahy.",
    "unavailableTitle": "Editor přemapování schématu není k dispozici"
  },
  "review": {
    "unavailableBody": "Tento build zatím obrazovku kontroly obohacení neobsahuje. Přijde s tokem rozdílu a použití.",
    "unavailableTitle": "Obrazovka kontroly není k dispozici"
  },
  "settings": {
    "globalDefaultsNav": "Globální výchozí nastavení",
    "title": "Nastavení",
    "workspaceSection": "Server"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "Jméno asistenta",
        "hint": "Zobrazuje se na tlačítku dotazu a v okně asistenta."
      },
      "rowData": {
        "label": "Povolit {name} číst řádky tabulek",
        "hint": "Když je zapnuto, {name} smí poslat nakonfigurovanému poskytovateli řádky, které tvoje role může číst — maskované, nejvýše 50 na požadavek a vypsané pod „Přečtené zdroje“. Když je vypnuto, pracuje jen s dokumenty a schématem."
      },
      "save": "Uložit",
      "saveFailed": "Nastavení asistenta se nepodařilo uložit. Zkuste to znovu.",
      "saved": "Nastavení asistenta uloženo",
      "subtitle": "Jak se tu jmenuje a co smí číst.",
      "title": "Asistent"
    },
    "byo": {
      "body": "Studio umí z vašeho schématu vygenerovat samostatný prompt. Spusťte jej v Claude Code, ChatGPT nebo libovolném nástroji a vrácené JSON vložte zpět do průvodce připojením. Stejná validace, stejná kontrola, stejný výsledek jako přímá cesta.",
      "guarantee1": "Prompt nese jen vaše schéma a agregované statistiky — ve výchozím stavu nikdy data řádků.",
      "guarantee2": "Nejsou vloženy žádné přihlašovací údaje, URL instance ani identifikátory.",
      "guarantee3": "Běhy BYO nedělají žádné síťové volání.",
      "guaranteeTitle": "Záruka bez telemetrie",
      "heading": "Bez klíče? Použijte svůj vlastní nástroj AI",
      "headingRecommended": "Použijte vlastní AI nástroj — klíč není potřeba",
      "promptVersion": "Prompt {version}",
      "recommended": "Doporučeno",
      "schemaVersion": "Schéma {version}",
      "subtitle": "Okruh kopírovat-vložit — nic neopouští tento počítač."
    },
    "configure": {
      "heading": "Nastavit {provider}"
    },
    "field": {
      "baseUrl": "Základní URL",
      "baseUrlHelper": "Kořen koncového bodu, který obsluhuje /chat/completions.",
      "baseUrlOptional": "Ponechte beze změny, pokud Ollama neběží na jiném hostiteli.",
      "key": "Klíč API",
      "keyMask": "sk-…{last4}",
      "keyOptional": "Volitelné — některé koncové body žádný klíč nepotřebují.",
      "keyReplace": "Nahradit klíč",
      "keyStored": "Uloženo zašifrované. Nahraďte jej, chcete-li použít jiný klíč.",
      "keyWriteOnly": "Pouze pro zápis: po uložení se už nikdy nezobrazí.",
      "model": "Model",
      "modelFreeText": "Zadejte přesné ID modelu, který váš koncový bod obsluhuje.",
      "modelLive": "Načteno živě od poskytovatele.",
      "modelLoading": "Načítání…",
      "modelPlaceholder": "Vyberte model…",
      "modelStatic": "Ověřený seznam; po uložení zadejte vlastní ID pro obnovení.",
      "noKeyBody": "Ollama běží lokálně, takže nic neopouští tento počítač.",
      "noKeyRemoteBody": "Toto je cloudový model Ollama: Ollama ho spouští na vlastních serverech, takže to, co model dostane, opouští tento počítač.",
      "noKeyTitle": "Klíč API není potřeba"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "Bloky",
      "colDate": "Datum",
      "colSource": "Zdroj",
      "colStatus": "Stav",
      "connection": "Připojení",
      "directPath": "Přímá",
      "empty": "Zatím žádné běhy obohacení. Obohaťte schéma z průvodce připojením a historie se zobrazí zde.",
      "errorBody": "Zkuste to znovu obnovením stránky.",
      "errorTitle": "Běhy se nepodařilo načíst",
      "heading": "Historie běhů",
      "noConnections": "Nejprve připojte databázi — běhy obohacení se zaznamenávají u každého připojení.",
      "openReview": "Otevřít kontrolu běhu z {date}",
      "subtitle": "Předchozí běhy obohacení. Otevřete některý pro kontrolu jeho návrhů.",
      "tableLabel": "Běhy obohacení"
    },
    "provider": {
      "active": "Aktivní",
      "anthropic": {
        "desc": "Modely Claude přes API Anthropic.",
        "label": "Anthropic"
      },
      "heading": "Poskytovatel AI",
      "networkDisabledBody": "Toto Adminium je nastaveno bez odchozího přístupu k internetu, takže nemůže oslovit API poskytovatele. Použijte níže kolečko kopírovat-vložit — nepotřebuje klíč ani síť.",
      "networkDisabledTitle": "Přímí AI poskytovatelé jsou v této instalaci vypnuti",
      "ollama": {
        "desc": "Modely spouštěné přes vaši vlastní Ollamu — bez klíče.",
        "label": "Ollama (lokálně)"
      },
      "openai": {
        "desc": "Modely GPT přes API OpenAI.",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "Jakýkoli koncový bod ve formátu OpenAI — Groq, Together, vLLM, LM Studio.",
        "label": "Kompatibilní s OpenAI"
      },
      "requiresNetwork": "Vyžaduje internet a API klíč",
      "subtitle": "Vyberte, jak Adminium osloví model pro obohacení vašeho schématu. Klíče se ukládají zašifrované a už se nikdy nezobrazí."
    },
    "runStatus": {
      "applied": "Použito",
      "awaitingResponse": "Čeká na odpověď",
      "discarded": "Zahozeno",
      "draft": "Koncept",
      "failed": "Selhalo",
      "partiallyApplied": "Částečně použito",
      "running": "Probíhá",
      "validated": "Ověřeno"
    },
    "save": "Uložit poskytovatele",
    "saveFailed": "Poskytovatele AI se nepodařilo uložit. Zkuste to znovu.",
    "saved": "Poskytovatel AI uložen",
    "subtitle": "Připojte model, aby Adminium navrhoval popisky, skupiny, vztahy a další — vždy zkontrolováno jako rozdíl, než se cokoli použije.",
    "test": "Otestovat připojení",
    "testError": "Test selhal",
    "testErrorBody": "Poskytovatele se nepodařilo kontaktovat. Zkontrolujte klíč a základní URL.",
    "testHintDirty": "Před testem uložte změny.",
    "testOk": "Připojeno k {model} za {latency} ms",
    "testUnknownModel": "poskytovateli",
    "testing": "Kontaktuji poskytovatele…",
    "title": "Obohacení pomocí AI",
    "designer": {
      "title": "Adminium Designer",
      "lead": "Umožní lidem s oprávněním popsat aplikaci, kterou model zapíše do tohoto projektu: tabulky, stránky, obrazovky a po každém výslovném souhlasu i serverový kód. Každý krok se zaznamená do auditního protokolu.",
      "local": "Adminium Designer běží na tomto počítači (adminium design).",
      "switch": "Adminium Designer na tomto serveru",
      "switchLine": "Co postaví, se vašim zaměstnancům nabízí jako každá jiná aplikace: obrazovky napsané modelem běží v jejich prohlížečích s tím, co smějí jejich role.",
      "notAllowed": "Provozovatel serveru to nepovolil. Nastavuje ADMINIUM_DESIGNER=live v prostředí serveru.",
      "noProject": "Designer staví aplikace do složky projektu a tento server běží bez ní.",
      "diskNotKept": "Byl vypnut: složka projektu se po restartu nevrátila, takže to, co zde Designer postaví, by se ztratilo. Mějte složku na disku, který zůstává.",
      "noBundler": "Projekt nemá esbuild, kterým Designer sestavuje obrazovky. Nainstalujte ho v projektu: npm install --save-dev esbuild",
      "notWritable": "Do složky projektu nelze zapisovat.",
      "password": "Vaše heslo, abyste ho zapnuli",
      "switchOn": "Zapnout",
      "open": "Otevřít Designer",
      "failed": "Přepínač se nepodařilo změnit."
    },
    "assistantTest": {
      "button": "Otestovat asistenta {name} s tímto modelem",
      "running": "Žádáme model, aby použil jeden z nástrojů asistenta {name}…",
      "ok": "Tento model zvládne asistenta {name}. {rounds, plural, one {# kolo} few {# kola} many {# kola} other {# kol}}, {latency} ms.",
      "format": "Tento model odpovídá, ale ne tak, jak asistent {name} potřebuje. Vyberte jiný model.",
      "noTool": "Tento model odpověděl, aniž použil nástroj, který dostal. Asistent {name} by hádal, místo aby četl vaše data. Vyberte jiný model.",
      "wrongValue": "Tento model nástroj použil a pak ohlásil něco jiného. Vyberte jiný model.",
      "provider": "Model neodpověděl: {message}",
      "error": "Test se nepodařilo spustit. Zkuste to znovu.",
      "unreachable": "Na adrese modelu nic neodpovídá. Zkontrolujte, že běží. ({message})",
      "noModel": "Model tam není: poskytovatel ho nemá. Vyberte jiný model. ({message})"
    },
    "allowance": {
      "title": "Denní příděl",
      "subtitle": "Kolik smí jeden člověk za den využít asistenta {name}.",
      "field": "Tokeny, které smí jeden člověk za den využít",
      "hint": "0 znamená bez omezení. Den se počítá v UTC, takže všem začíná znovu ve stejný okamžik: v {time} vašeho času.",
      "save": "Uložit",
      "saved": "Příděl uložen",
      "saveFailed": "Příděl se nepodařilo uložit. Zkuste to znovu.",
      "today": "Dnes",
      "person": "Osoba",
      "questions": "Otázky",
      "tokens": "Tokeny",
      "empty": "Asistenta {name} dnes nikdo nepoužil.",
      "atLimit": "Na limitu",
      "roles": "Role, které smějí používat asistenta {name}",
      "rolesHint": "Nastavuje se v oprávněních každé role.",
      "rolesNone": "Asistenta {name} smí používat jen Super Admin."
    },
    "abilities": {
      "title": "Co {name} smí dělat",
      "onlyRead": "{name} může jen číst.",
      "can": "{name} může: {list}.",
      "cannot": "Nemůže: {list}.",
      "verb": {
        "read": "číst",
        "create": "vytvářet",
        "change": "měnit",
        "send": "odesílat",
        "delete": "mazat"
      },
      "create": "Vytvářet",
      "createWhat": "Přidat řádek nebo uložit novou šablonu, sestavu či pravidlo. Každou akci potvrzujete.",
      "change": "Měnit",
      "changeWhat": "Upravit řádek nebo uložený dokument. Každou akci potvrzujete.",
      "send": "Odesílat",
      "sendWhat": "Odeslat existující e-mailovou šablonu lidem na tomto serveru. Každé odeslání potvrzujete.",
      "delete": "Mazat",
      "deleteWhat": "Odstranit řádek nebo dokument. Každou akci potvrzujete.",
      "rows": "Řádků v jednom potvrzení",
      "rowsHint": "1 až {max}",
      "staffAddresses": "Na adresách vašich aplikací určených personálu",
      "staffAddressesWhat": "Zobrazí tlačítko {name} na vlastních obrazovkách aplikace určených personálu, a to lidem, jejichž role smí {name} používat. Zákaznická strana je nemá nikdy.",
      "save": "Uložit",
      "saveFailed": "Nepodařilo se uložit. Zkuste to znovu.",
      "never": "{name} nikdy nemění oprávnění, osoby, připojení, strukturu databáze ani tato nastavení."
    },
    "voice": {
      "title": "Hlas",
      "speak": "Mluvit s {name}",
      "speakProvider": "To, co člověk řekne, se odesílá k zapsání vašemu poskytovateli AI. Nic se neuchovává.",
      "speakBrowser": "Váš poskytovatel AI řeč nezapisuje, proto to dělá prohlížeč každého člověka, pokud to umí. Nic se neuchovává.",
      "minutes": "Počet minut, které může člověk za den nadiktovat",
      "minutesHint": "0 znamená bez omezení",
      "save": "Uložit",
      "saveFailed": "To se nepodařilo uložit. Zkuste to znovu.",
      "aloud": "{name} čte své odpovědi nahlas",
      "aloudWhat": "Používá hlasy prohlížeče. Každý si to zapíná sám pro sebe."
    },
    "pictures": {
      "saveFailed": "To se nepodařilo uložit. Zkuste to znovu.",
      "perDay": "Počet obrázků, které může člověk vytvořit za den",
      "perDayAll": "Počet obrázků, které mohou všichni dohromady vytvořit za den",
      "perTurn": "Počet obrázků, které může vytvořit jedno kolo chatu Designeru",
      "title": "Obrázky vytvořené pomocí AI",
      "what": "Každý obrázek, který Designer vytvoří, se účtuje na účet klíče, se kterým byl vytvořen. Služba se vybírá v dialogu obrázků v Designeru.",
      "zero": "0 vytváření obrázků vypne",
      "save": "Uložit"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "Procházejte, instalujte a připojujte doplňky — další bloky, datové balíčky a integrace — nebo si jeden nahrajte sami.",
      "cta": "Otevřít doplňky",
      "heading": "Doplňky"
    },
    "aiCard": {
      "body": "Nastavte poskytovatele AI (nebo okruh kopírovat-vložit) k obohacení popisků, skupin a vztahů.",
      "cta": "Otevřít nastavení AI",
      "heading": "Obohacení pomocí AI"
    },
    "apiCard": {
      "api": {
        "helper": "Obsluhuje koncové body, na které jsou vaše klíče omezeny. Po vypnutí přestanou okamžitě fungovat všechny klíče; nic se nemaže.",
        "label": "Veřejné API"
      },
      "docs": {
        "helper": "Veřejná stránka na /api-docs, která komukoli, kdo se dostane k tomuto serveru, vypíše koncové body, jež mohou volat vaše aktivní klíče — včetně těch na úrovni zaměstnanců — s jejich cestami, metodami a názvy sloupců. Nezobrazuje žádná data ani klíče.",
        "label": "Stránka s dokumentací API"
      },
      "failed": "Přepínač se nezměnil. Zkuste to znovu.",
      "heading": "Veřejné API",
      "notRegistered": {
        "body": "Nastavte ADMINIUM_PUBLIC_API_ORIGINS a restartujte. Do té doby tyto přepínače nic nezmění.",
        "title": "Na tomto serveru není zapnuto"
      }
    },
    "danger": {
      "deleteCta": "Smazat připojení",
      "deleteDesc": "Smaže připojení a z něj vygenerované stránky. Vaší databáze se to nedotkne. Nelze vzít zpět.",
      "empty": "Není co mazat — zatím žádná připojení.",
      "heading": "Nebezpečná zóna",
      "subtitle": "Nevratné akce."
    },
    "defaultsCard": {
      "body": "Motiv, akcentovou barvu, hustotu a jazyk pro celý server najdete v Globálním výchozím nastavení.",
      "cta": "Otevřít globální výchozí nastavení",
      "heading": "Výchozí vzhled a jazyk"
    },
    "email": {
      "attachmentCap": {
        "error": "Mezi {min, number} a {max, number} MB.",
        "helper": "Největší velikost příloh, kterou může jedna zpráva nést.",
        "label": "Limit příloh (MB)"
      },
      "from": {
        "error": "Zadejte e-mailovou adresu.",
        "helper": "Samotná adresa, nebo zobrazované jméno před ní.",
        "label": "Adresa odesílatele"
      },
      "heading": "E-mail (SMTP)",
      "host": {
        "error": "Pouze název hostitele nebo IP adresa — bez schématu, portu a přihlašovacích údajů.",
        "label": "Server SMTP"
      },
      "linkOrigin": {
        "error": "Zadejte adresu jako https://admin.example.com bez cesty.",
        "helper": "Odkazy pro obnovení hesla a z pozvánek otevírají tuto adresu. Pokud je prázdná, Adminium ji převezme od dalšího správce, který se přihlásí nebo uloží změnu, pokud nepracuje přes localhost.",
        "label": "Adresa v odkazech v e-mailech",
        "operator": "Tuto adresu nastavil provozovatel serveru. Odkazy pro obnovení hesla a z pozvánek vždy otevírají ji."
      },
      "pass": {
        "error": "K tomuto uživatelskému jménu patří heslo.",
        "helper": "Uloženo šifrovaně a už se nikdy nezobrazí. Ponechte prázdné, chcete-li zachovat stávající.",
        "label": "Heslo"
      },
      "port": {
        "error": "Mezi {min, number} a {max, number}.",
        "label": "Port"
      },
      "remove": "Odebrat poštovní server",
      "review": {
        "password": "Nahrazeno",
        "removed": "Odebráno"
      },
      "secure": {
        "helper": "Zapnuto pro port 465. Vypnuto začíná nešifrovaně a přejde na STARTTLS, což očekává port 587.",
        "label": "Implicitní TLS"
      },
      "senders": {
        "add": "Přidat odesílatele",
        "address": "Adresa",
        "error": "Zadejte e-mailovou adresu.",
        "heading": "Odesílatelé",
        "helper": "Adresy, ze kterých lze e-mail odeslat. Adresa odesílatele SMTP je vždy k dispozici.",
        "implicit": "Adresa odesílatele SMTP",
        "name": "Zobrazované jméno",
        "remove": "Odebrat odesílatele",
        "review": "Odesílatelé"
      },
      "unconfigured": "Není nastaven žádný poštovní server, takže Adminium nemůže odesílat obnovení hesla, pozvánky ani naplánované reporty.",
      "user": {
        "helper": "Nechte prázdné, pokud relay nevyžaduje přihlášení.",
        "label": "Uživatelské jméno"
      },
      "relay": {
        "title": "E-maily se odesílají přes poštovní službu provozovatele",
        "from": "Adresa odesílatele",
        "fromLine": "{from}, odpovědi jdou na {replyTo}",
        "noRelay": "Provozovatel pro tuto instalaci nenastavil poštovní službu, proto se žádné e-maily neodesílají.",
        "use": "Dnešní využití",
        "useLine": "{today, number} z {perDay, number} e-mailů dnes · {hour, number} z {perHour, number} tuto hodinu",
        "people": "{people, number} z {max, number} lidí, kterým se dnes psalo",
        "dayBar": "E-maily dnes",
        "hourBar": "E-maily tuto hodinu",
        "limitDay": "Denní limit e-mailů je vyčerpán. {count, plural, one {# e-mail čeká a odejde zítra.} few {# e-maily čekají a odejdou zítra.} many {# e-mailu čeká a odejde zítra.} other {# e-mailů čeká a odejde zítra.}}",
        "limitDayOnly": "Denní limit e-mailů je vyčerpán.",
        "limitHour": "Hodinový limit e-mailů je vyčerpán. {count, plural, one {# e-mail čeká a odejde v {time}.} few {# e-maily čekají a odejdou od {time}.} many {# e-mailu čeká a odejde od {time}.} other {# e-mailů čeká a odejde od {time}.}}",
        "limitHourOnly": "Hodinový limit e-mailů je vyčerpán.",
        "limitPeople": "Dnešní limit {max, number} lidí je vyčerpán. E-maily novým lidem počkají do zítřka.",
        "limitBounces": "Odesílání je pozastaveno do zítřka: dnes se vrátilo nebo bylo nahlášeno jako spam příliš mnoho e-mailů.",
        "waiting": "{count, plural, one {# e-mail čeká a odejde v {time}.} few {# e-maily čekají; první odejde v {time}.} many {# e-mailu čeká; první odejde v {time}.} other {# e-mailů čeká; první odejde v {time}.}}",
        "open": "Otevřít odchozí poštu",
        "outboxTitle": "Čekající e-maily",
        "outboxHelp": "Odejdou samy, jakmile to limity e-mailů dovolí. Nic zde nelze změnit.",
        "to": "Komu",
        "subject": "Předmět",
        "queued": "Zařazeno",
        "goesOut": "Odejde",
        "empty": "Žádné e-maily nečekají.",
        "failed": "Čekající e-maily se nepodařilo načíst.",
        "close": "Zavřít",
        "operatorTitle": "E-maily zatím odcházejí přes poštovní službu provozovatele",
        "operatorUseLine": "Dnes {today, number} z {perDay, number} e-mailů",
        "operatorOwn": "Obnovení hesla, pozvánky a další e-maily k účtu se nepočítají. Níže přidejte vlastní poštovní server a všechny e-maily půjdou přes něj, bez denního limitu."
      },
      "microsoft": {
        "title": "Microsoft 365 mění přihlašování heslem pro e-mail",
        "body": "Tento server se k odesílání e-mailů přihlašuje do Microsoft 365 heslem. Microsoft plánuje tento způsob koncem prosince 2026 ve výchozím nastavení vypnout a přesný den zatím neuvedl. Po vypnutí přestane Adminium odesílat e-maily, včetně obnovení hesla a účtenek.",
        "options": "Co můžete udělat už dnes: správce Microsoft 365 může SMTP AUTH pro tuto schránku zatím ponechat zapnuté, nebo můžete v polích níže přejít na jiný poštovní relay. Microsoft uvádí, že konečné datum odstranění oznámí ve druhé polovině roku 2027.",
        "guide": "Jak se připravit"
      }
    },
    "identity": {
      "appName": {
        "error": "Zadejte název o délce nejvýše 60 znaků.",
        "helper": "Zobrazuje se v postranním panelu, v titulku prohlížeče a v e-mailech.",
        "label": "Název aplikace"
      },
      "heading": "Identita serveru",
      "logo": {
        "badType": "Vyberte obrázek PNG, JPEG, WebP, GIF nebo SVG.",
        "drop": "Přetáhněte sem obrázek",
        "helper": "PNG, JPEG, WebP, GIF nebo SVG do 1 MB. Nahradí vestavěnou značku všude.",
        "label": "Logo",
        "remove": "Odebrat",
        "removed": "Logo odebráno",
        "replace": "Nahradit logo",
        "tooLarge": "Tento obrázek je větší než 1 MB.",
        "undo": "Zpět",
        "upload": "Nahrát logo",
        "uploaded": "Logo aktualizováno"
      },
      "showVersion": {
        "helper": "Číslo sestavení vedle loga. Vypnuté skryje, jakou verzi provozujete.",
        "label": "Verze v postranním panelu"
      }
    },
    "pagesCard": {
      "body": "Přidávejte, upravujte a mažte stránky, měňte jejich obsah a přeuspořádejte postranní panel.",
      "cta": "Spravovat stránky",
      "heading": "Stránky"
    },
    "projectCard": {
      "body": "Složka projektu, kterou tento server spouští: její hooky, akce a soubory stránek.",
      "cta": "Otevřít projekt",
      "heading": "Projekt"
    },
    "publicApiCard": {
      "body": "Vytvářejte koncové body a klíče, které je smějí volat.",
      "cta": "Otevřít API klíče",
      "heading": "API klíče"
    },
    "review": {
      "cancel": "Zrušit",
      "change": "{before} → {after}",
      "close": "Zavřít",
      "confirm": "Uložit změny",
      "hidden": "Skryto",
      "off": "Vypnuto",
      "on": "Zapnuto",
      "shown": "Zobrazeno",
      "subtitle": "Před uložením zkontrolujte změny.",
      "title": "Uložit nastavení serveru"
    },
    "save": "Uložit změny",
    "saveFailed": "Nastavení serveru se nepodařilo uložit. Zkuste to znovu.",
    "saved": "Nastavení serveru aktualizováno",
    "security": {
      "allowSignup": {
        "desc": "Účet si může založit kdokoli — při vypnutí zůstává server jen na pozvánky.",
        "label": "Povolit samoregistraci"
      },
      "heading": "Zabezpečení",
      "passwordMin": {
        "error": "Mezi {min, number} a {max, number} znaky.",
        "label": "Minimální délka hesla"
      },
      "require2fa": {
        "desc": "Každý člen musí mít pro přihlášení zapnuté 2FA.",
        "label": "Vyžadovat dvoufaktorové ověření",
        "note": "Jen doporučení, ne zábrana: členové bez 2FA jsou nasměrováni k jejímu nastavení a už ji nemohou vypnout, jejich přihlášení se ale nikdy neblokuje a klíčů API se to netýká."
      },
      "sessionTtl": {
        "error": "Mezi {min, number} a {max, number} hodinami.",
        "label": "Životnost relace (hodiny)"
      }
    },
    "storageCard": {
      "body": "Zvolte, kde žijí nahrané soubory, exporty a další uložená data — tento server, bucket, nebo váš vlastní server.",
      "cta": "Otevřít úložiště",
      "heading": "Úložiště"
    },
    "subtitle": "Identita, zabezpečení a destruktivní akce tohoto serveru.",
    "superAdminOnly": "Identitu a zabezpečení serveru může měnit pouze super admin.",
    "superAdminOnlyTitle": "Vyžadován super admin",
    "title": "Nastavení serveru",
    "translationsCard": {
      "body": "Přeformulujte v Adminiu cokoli, vyberte, které jazyky si lidé mohou zvolit, a přidejte vlastní.",
      "cta": "Otevřít překlady",
      "heading": "Jazyky a překlady"
    },
    "listsCard": {
      "body": "Odpovědi, které sloupec přijímá — země, fáze, oddělení — pojmenované jednou a použitelné odkudkoli.",
      "cta": "Otevřít seznamy",
      "heading": "Seznamy"
    },
    "documentsCard": {
      "heading": "Mapování dokumentů",
      "body": "Určete, ze které tabulky se vytváří faktura, stvrzenka nebo výpis, co je spouští a komu se posílají e-mailem.",
      "cta": "Otevřít mapování dokumentů"
    },
    "mapsCard": {
      "heading": "Mapy",
      "body": "Zda se zobrazují mapy, kterých serverů se systém ptá a co se každý z nich dozví.",
      "cta": "Otevřít mapy"
    },
    "paymentsCard": {
      "heading": "Platby",
      "body": "Nechte zákazníky zaplatit, co dluží: platební odkazy, platební stránka, Stripe a PayPal a ruční způsoby platby.",
      "cta": "Otevřít platby"
    },
    "localDatabases": {
      "heading": "Připojení",
      "subtitle": "Databáze, které tato instalace čte a zapisuje.",
      "label": "Povolit databáze na tomto serveru",
      "help": "Umožní připojením dosáhnout databází, které běží na tomto serveru, například {example}. Jen pro databáze, které jste zde sami nastavili.",
      "alwaysHere": "Tento server už databáze na tomto počítači dosáhne, takže tento přepínač zde nic nemění.",
      "lockedHosts": "Provozovatel povoluje jen tyto hostitele:",
      "lockedNone": "Provozovatel nepovoluje na tomto serveru žádné databáze.",
      "turnedOn": "Zapnul(a) {name}, {date}",
      "password": "Vaše heslo, abyste ho zapnuli",
      "switchOn": "Zapnout",
      "wrongPassword": "To není vaše heslo.",
      "lockedRefused": "Provozovatel serveru toto zamkl.",
      "failed": "Přepínač se nepodařilo změnit. Zkuste to znovu."
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://uzivatel:heslo@host:5432/databaze — fungují také mysql:// a sqlite:.",
      "incomplete": "Doplňte hostitele a databázi, např. postgres://user@host:5432/db",
      "invalidScheme": "Nerozpoznané schéma — očekává se postgres://, mysql://, mariadb:// nebo sqlite:",
      "label": "Připojovací řetězec",
      "quickFill": "Rychlé vyplnění:"
    },
    "engine": {
      "label": "Databázový engine",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "Databáze",
      "host": "Hostitel",
      "password": "Heslo",
      "port": "Port",
      "preview": "Náhled připojovacího řetězce:",
      "ssl": "Režim SSL",
      "user": "Uživatel"
    },
    "file": {
      "columns": "sloupců",
      "detectedAs": "Rozpoznáno: {format}",
      "dropHint": "SQL DDL / pg_dump, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, modely Django, Adminium JSON",
      "dropTitle": "Přetáhněte sem soubor schématu, nebo procházejte",
      "errorTitle": "Soubor se nepodařilo zpracovat",
      "moreWarnings": "+{count} dalších varování — úplný seznam se zobrazí v kroku analýzy.",
      "parseFailed": "Tento soubor se nepodařilo zpracovat. Pokud automatická detekce odhadla špatně, zvolte formát ručně a zkuste to znovu.",
      "parsing": "Načítání nahraného souboru schématu…",
      "pitch": "Není potřeba připojení k databázi — zpracujeme váš soubor schématu a postavíme stejné nástěnky.",
      "requestFailed": "Nahrání se nezdařilo — zkontrolujte připojení a zkuste to znovu.",
      "tables": "tabulek",
      "unsupported": "Tento formát nebyl rozpoznán — podporovány jsou SQL DDL, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, modely Django a Adminium JSON. Zvolte jeden ručně a zkuste to znovu.",
      "warnings": "varování"
    },
    "format": {
      "auto": "Rozpoznat automaticky",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "Ponechte automatickou detekci, pokud se nemýlí.",
      "json": "Adminium JSON",
      "label": "Formát schématu",
      "prisma": "Schéma Prisma",
      "rails": "Rails schema.rb",
      "sequelize": "Modely Sequelize",
      "sql": "SQL DDL / pg_dump",
      "typeorm": "Entity TypeORM"
    },
    "mode": {
      "dsn": "Připojovací řetězec",
      "fields": "Jednotlivá pole",
      "file": "Soubor schématu"
    },
    "modeLabel": "Režim zadání zdroje",
    "name": "Název připojení",
    "namePlaceholder": "Produkční Postgres",
    "readOnlyRole": {
      "body": "Při nastavení čte Adminium pouze metadata schématu — nikdy vaše řádky. Doporučujeme vyhrazeného uživatele s právy pouze pro SELECT; kde bude Adminium uchovávat vlastní tabulky, určíte v kroku úložiště metadat.",
      "title": "Použijte roli jen pro čtení"
    },
    "sqlite": {
      "file": "Cesta k souboru databáze",
      "helper": "SQLite je soubor, ne server — zadejte absolutní cestu na stroji, kde běží Adminium."
    },
    "subtitle": "Nasměrujte Adminium na databázi a my z jejího schématu vygenerujeme administrační nástěnku.",
    "title": "Připojte svou databázi"
  },
  "storage": {
    "actionFailed": "To se nepovedlo",
    "add": "Přidat cíl úložiště",
    "availableOnDisk": "{size} k dispozici na tomto disku",
    "default": "Výchozí",
    "defaultBlockedByDisabled": "Vypnutý cíl nemůže být výchozí. Nejprve ho zapněte.",
    "delete": {
      "blockedBody": "{name} stále obsahuje {count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}. Nejprve je přesuňte do jiného cíle a pak ho smažte.",
      "blockedTitle": "Tento cíl stále obsahuje soubory",
      "body": "Adminium zapomene {name} i jeho přihlašovací údaje. Ničeho, co je v něm uloženo, se to nedotkne — bucket nebo server patří vám, a dokud jsou u něj evidované nějaké soubory, smazání se odmítne.",
      "confirm": "Smazat cíl",
      "title": "Smazat tento cíl"
    },
    "deleteButton": "Smazat",
    "disable": "Vypnout",
    "disabled": "Vypnutý",
    "driver": {
      "local": "Cesta na tomto stroji",
      "s3": "Bucket kompatibilní s S3",
      "webdav": "Server WebDAV"
    },
    "edit": "Upravit",
    "editor": {
      "createTitle": "Přidat cíl úložiště",
      "editTitle": "Upravit cíl úložiště",
      "subtitle": "Adminium přes tento cíl čte a zapisuje vaším jménem; je to infrastruktura, kterou ovládáte vy."
    },
    "enable": "Zapnout",
    "field": {
      "accessKeyId": "ID přístupového klíče",
      "bucket": "Bucket",
      "driver": "Druh",
      "driverLocked": "Změna druhu u cíle, který už obsahuje soubory, by tyto soubory znepřístupnila.",
      "endpoint": "Koncový bod",
      "endpointDerived": "Pro samotné AWS nechte prázdné — koncový bod vyplyne z regionu.",
      "name": "Název",
      "namePlaceholder": "Bucket pro nahrané soubory",
      "password": "Heslo",
      "pathStyle": "Adresování cestou",
      "pathStyleToggle": "Adresovat bucket cestou místo názvem hostitele",
      "prefix": "Předpona",
      "prefixHelper": "Složka uvnitř cíle. Dva cíle nad jedním bucketem, které se liší jen zde, sdílejí bucket, ale ne jmenný prostor.",
      "preset": "Poskytovatel",
      "presetHelper": "Vyplní koncový bod, region a způsob adresování. Co poskytovatel o vašem účtu vědět nemůže, zůstane prázdné, abyste to doplnili.",
      "publicBaseUrl": "Veřejná základní URL",
      "publicBaseUrlHelper": "Nepovinné. Kde jsou tyto objekty čitelné bez Adminia — CDN před veřejným bucketem. Použije se, jen když sloupec ukládá odkaz.",
      "region": "Region",
      "root": "Adresář",
      "rootHelper": "Absolutní cesta, do které tento server smí zapisovat — připojený svazek nebo síťové sdílení. Ne výchozí adresář, ten je v seznamu už jako první položka.",
      "secretAccessKey": "Tajný přístupový klíč",
      "secretKept": "Klíč je uložen. Chcete-li ho zachovat, nechte obě pole prázdná; chcete-li ho nahradit, vyplňte obě.",
      "url": "URL kolekce",
      "urlHelper": "Kolekce, do které Adminium zapisuje, tak jak ji publikuje váš server.",
      "username": "Uživatelské jméno"
    },
    "fileCount": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}",
    "kind": {
      "archive": "Archivované dávky auditního logu",
      "branding": "Logo serveru",
      "export": "Soubory z exportů dat",
      "import": "Nahrané soubory CSV a jejich chybové reporty",
      "schema": "Importované soubory schématu",
      "upload": "Soubory uložené u záznamů"
    },
    "list": {
      "subtitle": "Nové soubory míří do výchozího cíle. Stávající soubory zůstávají tam, kde jsou, dokud je nepřesunete.",
      "title": "Cíle úložiště"
    },
    "loadFailed": {
      "forbidden": "Změna místa, kam se soubory ukládají, vyžaduje oprávnění „Spravovat úložiště“. Požádejte správce, aby ho přidal některé z vašich rolí.",
      "title": "Cíle úložiště se nepodařilo načíst"
    },
    "localDisk": "Disk tohoto serveru",
    "move": {
      "from": "Odkud",
      "kinds": "Omezit na",
      "kindsHelp": "Nechte vše nezaškrtnuté, chcete-li přesunout všechny. Nahrané soubory jsou ty, které lidé přikládají; zbytek jsou artefakty, které vytvořilo Adminium.",
      "open": "Přesunout soubory…",
      "start": "Spustit přesun",
      "startedBody": "Běží na pozadí jako úloha {jobId} a pokračuje, i když tuto stránku opustíte. Počty níže se s přibývajícími soubory mění — načtěte stránku znovu, abyste je viděli.",
      "startedTitle": "Přesun byl zahájen",
      "subtitle": "Zkopíruje každý soubor z jednoho cíle do druhého a pak na starou kopii zapomene. Stahování po celou dobu funguje dál.",
      "title": "Přesunout soubory",
      "to": "Kam"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO nebo jiný server kompatibilní s S3",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "Uložit cíl",
    "secret": {
      "partialBody": "Vyplňte obě pole, chcete-li uložené přihlašovací údaje nahradit, nebo obě vymažte, chcete-li je zachovat. Uložení jen jednoho z nich by tiše ponechalo ty staré.",
      "partialTitle": "Neúplné přihlašovací údaje nejsou přihlašovací údaje"
    },
    "setDefault": "Nastavit jako výchozí",
    "status": {
      "error": "Nedostupný",
      "ok": "Dostupný",
      "untested": "Neotestovaný"
    },
    "subtitle": "Kam tato instance ukládá nahrané soubory, exporty a další uložená data.",
    "test": {
      "button": "Otestovat",
      "failed": "Tento cíl se nepodařilo kontaktovat",
      "ok": "Dostupný za {ms} ms",
      "unreachable": "Test se nepodařilo spustit"
    },
    "title": "Úložiště",
    "usedBytes": "{size} využito"
  },
  "tables": {
    "emptyBody": "Tato databáze zatím nemá žádné tabulky. Přesto můžete pokračovat — jakmile tabulky vytvoříte, načtěte je pomocí „Znovu introspektovat“ u tohoto připojení.",
    "emptyFileBody": "Tento soubor schématu nedefinuje žádné tabulky. Vraťte se a nahrajte jiný soubor, nebo přesto pokračujte.",
    "emptyFilter": "Žádné tabulky neodpovídají filtru.",
    "emptyTitle": "Nenalezeny žádné tabulky",
    "highVolume": "velký objem",
    "highVolumeNote": "Tabulky s více než 100 000 řádky začínají odškrtnuté — provozní tabulky do nástěnky patří jen zřídka.",
    "importNoCounts": "Soubory se schématem neobsahují počty řádků — sloupec zobrazuje —, dokud nepřipojíte živou databázi.",
    "joinHidden": "{count} spojovacích/systémových tabulek je předem skryto — vztahy M:N ale stále zajišťují.",
    "listLabel": "Tabulky k zahrnutí",
    "pii": "PII",
    "search": "Filtrovat tabulky…",
    "subtitle": "Zvolte, které zahrnout. Kdykoli to můžete změnit.",
    "title": "Vyberte tabulky"
  },
  "test": {
    "errorTitle": "Připojení se nezdařilo",
    "hint": {
      "auth": "Ověření se nezdařilo — zkontrolujte uživatelské jméno a heslo v DSN.",
      "hostUnreachable": "Hostitel je nedostupný — zkontrolujte název hostitele a port a že databáze přijímá připojení z tohoto stroje (povolte naše IP adresy).",
      "metaPlacement": "Tento zdroj nemůže hostit meta tabulky Adminia — pokračujte se samostatnou meta databází.",
      "permission": "Role se připojila, ale nemá oprávnění číst schéma — udělte introspekční roli právo USAGE na schéma.",
      "timeout": "Databáze neodpověděla včas — zkontrolujte síťovou cestu a zátěž a zkuste to znovu.",
      "tls": "Vyjednávání TLS se nezdařilo — zkuste sslmode=require, nebo nahrajte certifikát CA, který váš server očekává.",
      "unknown": "Připojení se nezdařilo — ověřte DSN a zkuste to znovu."
    },
    "log": {
      "connectFailed": "Připojení se nezdařilo.",
      "connected": "Připojeno ({latency} ms) · introspekce jen pro čtení",
      "connecting": "Navazuje se zabezpečené připojení…",
      "detected": "Zjištěno {tables} tabulek · {columns} sloupců",
      "found": "Nalezeno {tables} tabulek · {columns} sloupců",
      "jobFailed": "Introspekce se nezdařila.",
      "mapping": "Mapování typů sloupců → vstupní widgety",
      "moreWarnings": "+{count} dalších varování parseru",
      "networkFailed": "Požadavek se nezdařil — zkontrolujte připojení a zkuste to znovu.",
      "parsingFile": "Zpracovává se {file}…",
      "piiDone": "Kontrola PII dokončena — {count} sloupců ve výchozím stavu maskováno",
      "piiDoneUnknown": "Kontrola PII dokončena",
      "piiScan": "Vyhledávání sloupců s PII…",
      "readingFile": "Načítání nahraného souboru schématu…",
      "readingSchema": "Čtení schématu: public",
      "ready": "Připraveno",
      "relations": "Zjišťování vztahů…",
      "handoff": "Připojeno přes Supabase · schéma se jen čte"
    },
    "logLabel": "Protokol introspekce",
    "retry": "Zkusit znovu",
    "subtitle": "Probíhá introspekce tabulek, sloupců a vztahů. Zabere to pár sekund.",
    "title": "Analýza vašeho schématu",
    "trust": "Vaše schéma a data pouze čteme. Nic se nemění."
  },
  "title": "Studio",
  "wizard": {
    "back": "Zpět",
    "bridgeAppliedBody": "Předán z adminium.dev vaším prohlížečem — putoval přímo do tohoto počítače a nikdy nebyl nahrán na server. Zkontrolujte jej níže a pokračujte.",
    "bridgeAppliedTitle": "Připojovací řetězec přijat",
    "bridgeFailedBody": "Už bylo použito nebo vypršelo. Vložte svůj připojovací řetězec níže ručně.",
    "bridgeFailedTitle": "Toto předání se nepodařilo použít",
    "continue": "Pokračovat",
    "persistFailed": "Výběr tabulek se nepodařilo uložit — zkuste to znovu.",
    "persistFailedTitle": "Uložení se nezdařilo",
    "progress": "Průběh nastavení",
    "startOver": {
      "action": "Začít znovu",
      "body": "Vše zde zadané se smaže a průvodce se vrátí na první krok.",
      "bodyCreated": "Vše zde zadané se smaže a průvodce se vrátí na první krok. Připojení, které už Adminium vytvořilo, se nesmaže — zůstane v Datových připojeních.",
      "confirm": "Začít znovu",
      "keep": "Pokračovat",
      "title": "Začít tohoto průvodce znovu?"
    },
    "step": {
      "enrich": "Obohatit",
      "generate": "Generovat",
      "intent": "Záměr",
      "meta": "Úložiště metadat",
      "source": "Zdroj",
      "tables": "Tabulky",
      "test": "Analyzovat",
      "finish": "Dokončit"
    },
    "title": "Nové připojení"
  },
  "lists": {
    "addValue": "Přidat hodnotu",
    "andMore": "a dalších {count}",
    "builtin": "Vestavěný",
    "builtinCount": "{count} hodnot",
    "builtinSubtitle": "Seznam, který Adminium dodává. Je stejný na každém serveru a jeho názvy se zobrazují v jazyce každého čtenáře.",
    "cancel": "Zrušit",
    "close": "Zavřít",
    "copiedFrom": "kopie seznamu {key}",
    "copyTitle": "Kopie seznamu {name}",
    "create": "Vytvořit seznam",
    "delete": "Smazat",
    "deleteBody": "Seznam zmizí. Hodnoty už uložené ve vašich řádcích zůstanou přesně tak, jak jsou — seznam říká, co formulář nabízí, ne co sloupec obsahuje.",
    "deleteTitle": "Smazat {name}?",
    "edit": "Upravit",
    "editSubtitle": "Odpovědi, které sloupec s tímto seznamem přijímá, v pořadí, v jakém je formulář nabízí.",
    "editTitle": "Upravit {name}",
    "emptyBody": "Seznam je sada odpovědí, které sloupec přijímá.",
    "emptyTitle": "Zatím žádné seznamy",
    "errorUnknown": "Nepovedlo se. Zkuste to znovu.",
    "inUseBody": "Nejprve jej odeberte z {columns}.",
    "inUseNone": "Nejprve jej odeberte ze sloupců, které jej používají.",
    "inUseTitle": "{name} používá jeden ze sloupců",
    "issueBlank": "Jedna z hodnot je prázdná. Vyplňte ji, nebo řádek odeberte.",
    "issueDuplicate": "„{value}“ je v seznamu dvakrát.",
    "issueEmpty": "Seznam potřebuje alespoň jednu hodnotu.",
    "issueName": "Pojmenujte seznam.",
    "key": "Klíč",
    "keyFixed": "Pravidla tento seznam nazývají",
    "keyHelper": "Jméno, kterým tento seznam nazývají pravidla a soubory projektu. Později je nelze změnit.",
    "labelAt": "Popisek {n}",
    "labelPlaceholder": "Co lidé čtou",
    "makeCopy": "Vytvořit kopii, kterou mohu upravit",
    "moveDown": "Posunout {value} dolů",
    "moveUp": "Posunout {value} nahoru",
    "name": "Název",
    "namePlaceholder": "Oddělení",
    "new": "Nový seznam",
    "removeValue": "Odebrat {value}",
    "save": "Uložit změny",
    "storeLabel": "Ukládat místo toho popisek",
    "storeLabelHelp": "Kopie ukládá kód, například DE. „Ukládat místo toho popisek“ ukládá, jak se zde jmenuje, například Německo — v jazyce tohoto serveru, od této chvíle.",
    "subtitle": "Odpovědi, které sloupec přijímá — pojmenované jednou a použitelné odkudkoli.",
    "title": "Seznamy",
    "valueAt": "Hodnota {n}",
    "valueCount": "{count} hodnot",
    "values": "Hodnoty",
    "view": "Zobrazit"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "Zkopírujte si ho hned — později už ho neuvidíte. Omezen na {summary}.",
      "bodyRevealable": "Zkopírujte si ho hned — znovu ho můžete zobrazit v seznamu níže. Omezen na {summary}.",
      "copied": "Zkopírováno",
      "copy": "Kopírovat",
      "titleNamed": "{name} vytvořen"
    },
    "builder": {
      "auth": {
        "anon": "Anon",
        "authenticated": "Přihlášený",
        "label": "Požadované ověření",
        "service": "Servisní role"
      },
      "cancel": "Zrušit",
      "columns": {
        "all": "Vše",
        "label": "Zpřístupněné sloupce",
        "none": "Žádné"
      },
      "create": "Vytvořit koncový bod",
      "delete": "Smazat koncový bod",
      "deleteRefused": "Tento koncový bod stále {count, plural, one {používá # klíč} few {používají # klíče} many {používá # klíče} other {používá # klíčů}}: {names}.",
      "filters": {
        "add": "Přidat",
        "empty": "Žádné filtry — dostupný je každý řádek zdroje.",
        "label": "Výchozí filtry",
        "remove": "Odebrat filtr",
        "value": "hodnota"
      },
      "footer": {
        "applyFirst": "Nejprve upravenou definici použijte, nebo vraťte zpět."
      },
      "methodUnsupported": "Tento zdroj nemůže podporovat {method}: nemá primární klíč.",
      "methods": "Metody",
      "op": {
        "between": "mezi",
        "eq": "rovná se",
        "gt": "větší než",
        "gte": "alespoň",
        "ilike": "obsahuje (bez ohledu na velikost písmen)",
        "in": "v seznamu",
        "is_null": "je prázdné",
        "like": "obsahuje",
        "lt": "menší než",
        "lte": "nejvýše",
        "neq": "nerovná se",
        "not_null": "není prázdné",
        "today": "je dnes",
        "fromToday": "od dneška"
      },
      "paging": {
        "asc": "Vzestupně",
        "defaultLimit": "Výchozí limit",
        "desc": "Sestupně",
        "label": "Stránkování a řazení",
        "maxLimit": "Maximální limit",
        "orderBy": "Řadit podle"
      },
      "pane": {
        "apply": "Použít ve formuláři",
        "dirty": "upraveno — nepoužito",
        "format": "Formátovat",
        "label": "Definice cesty, JSON",
        "more": "{first} (+{n} dalších)",
        "revert": "Vrátit zpět",
        "synced": "synchronizováno s formulářem",
        "title": "Definice cesty"
      },
      "rate": {
        "hour": "hodinu",
        "label": "Limit požadavků a odpověď",
        "minute": "minutu",
        "per": "Za",
        "requests": "Požadavky",
        "second": "sekundu"
      },
      "refused": {
        "keys": "Uložením byste znefunkčnili {count, plural, one {# klíč} few {# klíče} many {# klíče} other {# klíčů}}: {names}."
      },
      "route": "Cesta",
      "routePlaceholder": "customers",
      "routeRename": "Volající musí přejít na novou cestu.",
      "save": "Uložit změny",
      "shape": {
        "array": "Holé pole",
        "label": "Tvar odpovědi",
        "single": "Jeden objekt",
        "wrapped": "Zabaleno v '{' data '}'"
      },
      "source": "Zdrojová tabulka nebo pohled",
      "subtitle": "Nastavte ho vizuálně — definici cesty za vás napíše Adminium",
      "titleEdit": "Upravit koncový bod",
      "titleNew": "Nový koncový bod"
    },
    "connection": {
      "label": "Připojení"
    },
    "create": "Vytvořit klíč",
    "endpoints": {
      "col": {
        "auth": "Ověření",
        "methods": "Metody",
        "rate": "Limit požadavků",
        "route": "Cesta"
      },
      "custom": "VLASTNÍ",
      "edit": "Upravit koncový bod",
      "explore": "Prozkoumat API",
      "new": "Nový koncový bod",
      "subtitle": "Vygenerováno z vašeho schématu. Klíče jsou omezeny na tyto koncové body.",
      "title": "Koncové body",
      "unavailable": "NEDOSTUPNÉ"
    },
    "keys": {
      "col": {
        "access": "Přístup",
        "actions": "Akce",
        "key": "Klíč",
        "lastUsed": "Naposledy použit",
        "name": "Název"
      },
      "count": "{n, plural, one {# klíč} few {# klíče} many {# klíče} other {# klíčů}}",
      "empty": "Žádné aktivní klíče. Začněte vytvořením prvního.",
      "hide": "Skrýt klíč",
      "kind": {
        "browser": "PROHLÍŽEČ",
        "server": "SERVER",
        "app": "APLIKACE PRO TELEFON"
      },
      "never": "Nikdy",
      "reveal": "Zobrazit klíč",
      "revoke": "Odvolat",
      "revokeConfirm": {
        "body": "Vše, co tento klíč používá, okamžitě přestane fungovat. Tuto akci nelze vrátit zpět.",
        "confirm": "Odvolat klíč",
        "prompt": "Pro potvrzení napište „{name}“",
        "title": "Odvolat {name}?"
      },
      "revokeFailed": "Tento klíč se nepodařilo odvolat. Je stále aktivní.",
      "title": "Aktivní klíče",
      "untitled": "Klíč bez názvu",
      "staffOnly": "Jen obrazovka personálu",
      "staffOnlyHint": "Odpovídá jen na obrazovce, kde je přihlášen zaměstnanec s rolí {role}.",
      "peak": "Špička {reads}/{writes}",
      "peakHint": "Ve špičce své aplikace tento klíč čte až {reads} a zapisuje až {writes} za minutu; každý návštěvník dostane dvanáctinu."
    },
    "method": {
      "BATCH": {
        "desc": "Hromadné vložení nebo upsert, až 500 řádků",
        "title": "Dávka"
      },
      "DELETE": {
        "desc": "Odebrání řádku podle primárního klíče",
        "title": "Smazání"
      },
      "GET": {
        "desc": "Výpis řádků a načtení jednoho záznamu",
        "title": "Čtení"
      },
      "PATCH": {
        "desc": "Částečná úprava řádku podle primárního klíče",
        "title": "Úprava"
      },
      "POST": {
        "desc": "Vložení nového řádku",
        "title": "Vytvoření"
      },
      "PUT": {
        "desc": "Nahrazení celého řádku podle primárního klíče",
        "title": "Nahrazení"
      }
    },
    "note": {
      "notRegistered": "Veřejné API není na tomto serveru zapnuto. Nastavte ADMINIUM_PUBLIC_API_ORIGINS a restartujte — klíče vytvořené zde budou od té chvíle fungovat.",
      "off": "Veřejné API je vypnuté, takže teď nefunguje žádný klíč.",
      "offLink": "Otevřít nastavení serveru"
    },
    "quick": {
      "body": "Požadavky ověřujte klíčem v hlavičce Authorization.",
      "title": "Rychlý start"
    },
    "sheet": {
      "allMethods": "Vybrat všechny metody",
      "app": {
        "label": "Aplikace",
        "none": "Žádná"
      },
      "cancel": "Zrušit",
      "clear": "Vymazat",
      "close": "Zavřít",
      "count": "{permissions, plural, one {oprávnění} few {oprávnění} many {oprávnění} other {oprávnění}} pro {endpoints, plural, one {# koncový bod} few {# koncové body} many {# koncového bodu} other {# koncových bodů}}",
      "deselectAll": "Zrušit výběr všech",
      "edit": "Upravit koncový bod",
      "expires": {
        "d30": "30 dní",
        "d90": "90 dní",
        "label": "Platnost vyprší",
        "never": "Nikdy"
      },
      "filter": "Filtrovat koncové body",
      "focusMeta": "{source} · řádky: {rows} · limit {limit}, řazení {order}",
      "focusMetaNoRows": "{source} · limit {limit}, řazení {order}",
      "footer": {
        "empty": "Pro vytvoření klíče vyberte alespoň jednu metodu.",
        "more": "+{n} dalších",
        "refused": "Tento klíč zatím nelze vytvořit: {issue}",
        "summary": "Tento klíč bude moci volat {paths}"
      },
      "kind": {
        "browser": "Prohlížeč",
        "label": "Používán z",
        "server": "Server"
      },
      "layout": {
        "label": "Rozvržení",
        "list": "Seznam",
        "panes": "Panely"
      },
      "name": {
        "label": "Název klíče",
        "placeholder": "např. Worker pro synchronizaci objednávek"
      },
      "newEndpoint": "Nový koncový bod",
      "readOnly": "Předvolba jen pro čtení",
      "rowMeta": "{source} · řádky: {rows}",
      "rowMetaNoRows": "{source}",
      "selectAll": "Vybrat vše",
      "selectAllShort": "Vybrat vše",
      "submit": "Vytvořit klíč",
      "subtitle": "Vyberte koncové body a metody, které tento klíč smí volat",
      "title": "Vytvořit klíč API",
      "toggleAll": "Přepnout všechny metody",
      "unsupported": "{count, plural, one {{methods} není na této cestě zpřístupněna. Upravte koncový bod a povolte ji.} few {{methods} nejsou na této cestě zpřístupněny. Upravte koncový bod a povolte je.} many {{methods} nejsou na této cestě zpřístupněny. Upravte koncový bod a povolte je.} other {{methods} nejsou na této cestě zpřístupněny. Upravte koncový bod a povolte je.}}"
    },
    "stats": {
      "endpoints": "Koncové body",
      "keys": "Aktivní klíče",
      "requests": "Požadavky · 24 h"
    },
    "subtitle": "Spravujte programový přístup ke svému serveru",
    "summary": "{endpoints, plural, one {# koncový bod} few {# koncové body} many {# koncového bodu} other {# koncových bodů}} · {methods, plural, one {# metoda} few {# metody} many {# metody} other {# metod}}",
    "title": "Klíče API a tokeny"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} teď není k dispozici.",
      "body": "Zkuste to prosím později."
    },
    "staff": {
      "appOff": "{app} je zatím vypnutá.",
      "sideOff": "Obrazovky pro personál aplikace {app} jsou vypnuté.",
      "advice": "Požádejte vedoucího, aby ji zapnul v {app} → Nastavení.",
      "signOut": "Odhlásit se",
      "noAccess": "Tento účet nemůže otevřít {app}.",
      "noAccessAdvice": "Požádejte svého vedoucího o roli, která otevírá {app}.",
      "partsOff": "V aplikaci {app} pro vás není nic zapnuto.",
      "partsOffAdvice": "Každá vaše role patří k vypnuté části aplikace {app}. Požádejte nadřízeného, aby ji zapnul nebo vám přidělil jinou roli."
    },
    "notFound": {
      "title": "Stránka nenalezena",
      "body": "Na této adrese nic není. Zkontrolujte odkaz a zkuste to znovu."
    },
    "moved": {
      "one": "{app} je nainstalovaná v databázi {database}.",
      "other": "{app} je nainstalovaná v jiných databázích.",
      "body": "Tato adresa patřila kopii, která byla odebrána.",
      "open": "Otevřít {app} v databázi {database}",
      "hidden": "Aplikace {app} se přesunula.",
      "signIn": "Tato adresa se přesunula; přihlaste se a uvidíte kam.",
      "signInLink": "Přihlásit se",
      "noCopy": "Tato adresa se přesunula ke kopii, kterou tento účet nemůže otevřít.",
      "guest": "Tato adresa se přesunula."
    },
    "hidden": {
      "title": "Tato stránka není dostupná."
    }
  },
  "appSettings": {
    "notInstalled": "Tato aplikace není nainstalována",
    "backToApps": "Zpět na aplikace",
    "statusDisabled": "Vypnuto",
    "statusUpdate": "Dostupná aktualizace · {version}",
    "statusActive": "Aktivní",
    "version": "Verze {version} · od {publisher}",
    "open": "Otevřít aplikaci",
    "upToDate": "Aktuální",
    "update": "Aktualizovat",
    "saveFailed": "Změna nebyla uložena",
    "screens": "Sady obrazovek",
    "sideStaff": "Obrazovky pro personál",
    "sideCustomer": "Obrazovky pro zákazníky",
    "sideAppOff": "Celá aplikace je vypnutá.",
    "staffOnHelp": "Váš tým se sem přihlašuje vlastními účty.",
    "customerOnHelp": "Tyto stránky používají zákazníci. Jsou veřejné.",
    "staffOffHelp": "Tyto obrazovky se neposkytují. Nic nebylo smazáno.",
    "customerOffHelp": "Zákazníci vidí „není k dispozici“. Nic nebylo smazáno.",
    "sideSwitch": "{side}, zapnuto nebo vypnuto",
    "on": "Zapnuto",
    "off": "Vypnuto",
    "whereItLives": "Kde běží",
    "ownAddress": "Na vlastní adrese",
    "insideDashboard": "Uvnitř dashboardu",
    "copyAddress": "Kopírovat adresu",
    "copied": "Zkopírováno",
    "copy": "Kopírovat",
    "addDomain": "Přidat doménu",
    "preview": "Náhled",
    "domainField": "Doména",
    "addDomainSave": "Přidat",
    "data": "Data",
    "noTables": "Tato aplikace nepoužívá žádné tabulky.",
    "rows": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}}",
    "activity": {
      "staged": "Nahrál(a) {actor}",
      "installed": "Nainstaloval(a) {actor}",
      "updated": "Aktualizoval(a) {actor}",
      "disabled": "Vypnul(a) {actor}",
      "enabled": "Zapnul(a) {actor}",
      "settings": "Nastavení změnil(a) {actor}",
      "domains": "Domény změnil(a) {actor}",
      "instances": "Instance změnil(a) {actor}",
      "renamed": "Tabulky přejmenoval(a) {actor}",
      "title": "Aktivita",
      "none": "Zatím nic.",
      "sampleAdded": "Ukázková data přidal(a) {actor}",
      "sampleRemoved": "Ukázková data odstranil(a) {actor}",
      "addOn": "{name} – nastavil(a) {actor}",
      "addOnUnnamed": "Doplněk – nastavil(a) {actor}",
      "installFailed": "Instalace od {actor} se nedokončila",
      "updateFailed": "Aktualizace od {actor} se nedokončila",
      "other": "Změnil(a) {actor}"
    },
    "danger": "Nebezpečná zóna",
    "disabledNote": "Aplikace je vypnutá. Zapnutí vrátí přesně to, co tam bylo.",
    "disableNote": "Skryje aplikaci všude a zastaví její koncové body. Nic se nesmaže.",
    "enable": "Zapnout",
    "disable": "Vypnout",
    "uninstallNote": "Odstraní soubory a stránky aplikace. Tabulky a data zůstanou.",
    "uninstall": "Odinstalovat",
    "disableTitle": "Vypnout {app}?",
    "close": "Zavřít",
    "nothingDeleted": "Nic se nesmaže.",
    "enableBrings": "Zapnutí vrátí přesně to, co tam bylo.",
    "cancel": "Zrušit",
    "disableLine1": "Její sekce se všem skryje.",
    "disableLine2": "Její obrazovky a vlastní koncové body přestanou odpovídat.",
    "disableLine3": "Tabulky, záznamy a nastavení zůstanou, jak jsou.",
    "crumb": "Aplikace",
    "sampleLedger": "Seznam ukázkových záznamů Adminia",
    "customerApiOff": "Tyto stránky se otevřou, ale nemohou nic číst ani ukládat: veřejné API je vypnuté. Zapněte ho ve Studiu › Klíče API.",
    "customerNoAccess": "Tyto stránky se otevřou, ale nemohou nic číst ani ukládat: aplikace byla nainstalována bez veřejného přístupu. Aktualizujte ji a přístup povolte.",
    "phone": "Aplikace pro telefon",
    "phoneLine": "Tato aplikace má aplikaci pro telefon určenou zákazníkům. Adminium ji nikomu neposkytuje: běží v telefonu a s vlastním klíčem se dostane k tomu, k čemu smějí hosté. Vypnutím zákaznických obrazovek se zastaví i ona.",
    "phoneBuild": "Aplikace pro telefon sestavená pro obchod potřebuje od tohoto serveru dvě věci: jeho adresu, jak se na ni telefon dostane, a klíč aplikace „aplikace pro telefon“.",
    "phoneKeys": "Otevřít klíče API"
  },
  "uninstall": {
    "files": "Soubory aplikace",
    "pages": "{count, plural, one {# stránka} few {# stránky} many {# stránky} other {# stránek}}",
    "keys": "{count, plural, one {Její klíč prohlížeče} few {Její # klíče prohlížeče} many {Jejích # klíče prohlížeče} other {Jejích # klíčů prohlížeče}}",
    "settings": "Její nastavení",
    "instance": "Vzhled a jazyky, které použila, se vrátí, jak byly",
    "instanceLocked": "Změnila vzhled a jazyky celého serveru. Vrátit je zpět vyžaduje oprávnění měnit nastavení serveru: požádejte někoho, kdo ho má, aby tuto aplikaci odinstaloval.",
    "hosts": "{count, plural, one {Její doména} few {Její # domény} many {Jejích # domény} other {Jejích # domén}}",
    "tables": "{count, plural, one {# tabulka a všechny její záznamy} few {# tabulky a všechny jejich záznamy} many {# tabulky a všechny jejich záznamy} other {# tabulek a všechny jejich záznamy}}",
    "editedPages": "Stránky, které jste upravili, zůstanou jako běžné stránky",
    "audit": "Její záznamy v auditním logu",
    "title": "Odinstalovat {app}?",
    "close": "Zavřít",
    "planFailed": "Co by bylo odstraněno, se nepodařilo načíst",
    "removed": "Odstraněno",
    "kept": "Ponecháno",
    "roleCascade": "Odstraněním této role ji ztratí {members, plural, one {# osoba} few {# osoby} many {# osoby} other {# osob}} a smaže se {keys, plural, one {# navázaný klíč API} few {# navázané klíče API} many {# navázaného klíče API} other {# navázaných klíčů API}}. Tyto klíče okamžitě přestanou fungovat.",
    "dropTitle": "Smazat i její tabulky a data",
    "dropBody": "{count, plural, one {Smaže # tabulku, kterou vytvořila, se všemi záznamy.} few {Smaže # tabulky, které vytvořila, se všemi záznamy.} many {Smaže # tabulky, které vytvořila, se všemi záznamy.} other {Smaže # tabulek, které vytvořila, se všemi záznamy.}} Nelze vrátit zpět.",
    "typeKey": "Pro potvrzení zadejte klíč aplikace {key}.",
    "failed": "Aplikace nebyla odinstalována",
    "cancel": "Zrušit",
    "confirmDrop": "Odinstalovat a smazat data",
    "confirm": "Odinstalovat",
    "rules": "{count, plural, one {Její pravidlo sloupce} few {Její # pravidla sloupců} many {Jejích # pravidla sloupců} other {Jejích # pravidel sloupců}}",
    "sharedTables": "Aplikace {app} používá i {count, plural, one {# tabulku} few {# tabulky} many {# tabulky} other {# tabulek}}, nikdy se nesmažou: {tables}",
    "sharedSample": "Její ukázkové řádky ve sdílených tabulkách zůstanou. Chcete-li je odebrat, nejprve odeberte ukázková data."
  },
  "sampleData": {
    "title": "Ukázková data",
    "add": "Přidat ukázková data",
    "installNote": "několik ukázkových záznamů v tabulkách aplikace, abyste ji měli na čem vyzkoušet. Odstraníte je jedním kliknutím.",
    "installAddOns": "Doplněk nainstalovaný spolu s ní dostane také svá ukázková data, pokud nějaká má. Doplněk, který tu už byl, zůstane beze změny: jeho ukázková data přidáte v Doplňcích.",
    "remove": "Odstranit ukázková data",
    "keptNotice": "{count, plural, one {# ukázkový záznam zůstává: používají ho vaše vlastní záznamy, nebo jste ho změnili.} few {# ukázkové záznamy zůstávají: používají je vaše vlastní záznamy, nebo jste je změnili.} many {# ukázkového záznamu zůstává: používají ho vaše vlastní záznamy, nebo jste ho změnili.} other {# ukázkových záznamů zůstává: používají je vaše vlastní záznamy, nebo jste je změnili.}}",
    "notLoaded": "Nenačteno",
    "loadedCount": "Načteno · {count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}",
    "loaded": "Načteno · {count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}} · {date}",
    "addSubtitle": "Do {connection}",
    "close": "Zavřít",
    "addBodyNoConnection": "Několik ukázkových záznamů v tabulkách aplikace. Nic jiného se nezmění.",
    "addBody": "Několik ukázkových záznamů v tabulkách aplikace. Nic jiného v {connection} se nezmění.",
    "images": "Obrázky, přidané do Souborů",
    "total": "Celkem",
    "records": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}",
    "none": "Tato aplikace nemá žádná ukázková data",
    "adding": "Přidávají se ukázková data",
    "addFailed": "Ukázková data nebyla přidána",
    "addFailedBody": "Ukázková data nebyla přidána. Nic nebylo zapsáno.",
    "cancel": "Zrušit",
    "removeSubtitle": "{count, plural, one {# záznam přidaný {date}} few {# záznamy přidané {date}} many {# záznamu přidaného {date}} other {# záznamů přidaných {date}}}",
    "removeBody": "Adminium si vedlo seznam všech záznamů, které přidalo, takže odstraní přesně ty.",
    "planFailed": "Nepodařilo se načíst, co by se odstranilo",
    "removes": "Odstraní se",
    "kept": "Zůstane",
    "usedBy": "{count, plural, one {používá ho # z vašich vlastních záznamů} few {používají ho # z vašich vlastních záznamů} many {používá ho # z vašich vlastních záznamů} other {používá ho # z vašich vlastních záznamů}}",
    "keepChanged": "Ponechat ty, které jsem změnil(a)",
    "changedList": "{count, plural, one {# ukázkový záznam, který jste upravili: {names}.} few {# ukázkové záznamy, které jste upravili: {names}.} many {# ukázkového záznamu, které jste upravili: {names}.} other {# ukázkových záznamů, které jste upravili: {names}.}}",
    "removeFailed": "Ukázková data nebyla odstraněna",
    "removeConfirm": "Odstranit",
    "banner": "Ukázková data jsou načtena",
    "bannerRemove": "Odstranit je",
    "addOnAddBody": "Několik ukázkových záznamů ve vlastních tabulkách doplňku. Ničeho jiného se to nedotkne.",
    "addOnNone": "Tento doplněk neobsahuje žádná ukázková data"
  },
  "appPublicAccess": {
    "title": "Veřejný přístup",
    "intro": "Zákaznické obrazovky aplikace potřebují:",
    "availability": "Číst volné nebo obsazené časy v {table}",
    "claim": "Vyhledat své vlastní {table} podle {fields}",
    "claimByLink": "Vyhledat své vlastní {table} přes odkaz, který jim přijde",
    "create": "Přidávat do {table}",
    "update": "Měnit {table}",
    "read": "Číst {table}",
    "later": "přijde v pozdější verzi",
    "allow": "Povolit tento veřejný přístup",
    "helper": "Později jej můžete omezit na stránce Klíče API.",
    "cannotGrant": "Povolit jej může jen ten, kdo smí spravovat klíče API, proto se aplikace nainstaluje bez něj.",
    "opensWithoutStaff": "Umožnit komukoli s odkazem otevřít, co čte klíč {key}, bez přihlášeného pracovníka",
    "warning": {
      "apiOff": "Veřejné API je vypnuté, takže nic z toho neodpoví, dokud nebude zapnuté.",
      "originSelf": "Povolené původy neobsahují „self“, takže vlastní stránky aplikace na tomto serveru je nemohou volat.",
      "timeZone": "Tato databáze nemá nastavené časové pásmo, které veřejné API potřebuje pro data a časy.",
      "noEmail": "E-mail není nastaven, takže hosté nedostanou potvrzení.",
      "noEmailSignIn": "E-mail není nastaven, takže nikomu nelze poslat přihlašovací odkaz.",
      "noPublicAddress": "Tato aplikace nemá veřejnou adresu, takže nelze poslat přihlašovací odkaz. Přiřaďte doménu její zákaznické části, nebo nastavte veřejnou adresu serveru.",
      "currency": "Tato databáze nemá nastavenou měnu, takže částky aplikace se v přehledu zobrazují v amerických dolarech a v jejích e-mailech bez měny. Nastavte ji ve Studiu › Připojení › Regionální nastavení."
    },
    "createConfirmed": "Přidávat do {table} a dostat potvrzovací e-mail",
    "phoneKey": "Dát aplikaci pro telefon vlastní klíč k tomu, k čemu už hosté smějí. Funguje z aplikace v telefonu, nikdy z webové stránky."
  },
  "addOnNeeded": {
    "appDisabled": "Vypnutá – stále ho potřebuje",
    "appInstalling": "Instalace není dokončená – stále ho potřebuje",
    "close": "Zavřít",
    "confirm": {
      "switchOff": "Přesto vypnout",
      "uninstall": "Přesto odinstalovat"
    },
    "lead": {
      "feature": "{features} v aplikaci {app} se vypne.",
      "switchOff": "{addOn} nelze pro {app} vypnout. {app} ho potřebuje.",
      "uninstall": "{addOn} nelze odinstalovat. {count, plural, one {{apps} ho potřebuje.} few {{apps} ho potřebují.} many {{apps} ho potřebují.} other {{apps} ho potřebují.}}"
    },
    "note": {
      "feature": "Zbytek aplikace {apps} funguje i bez něj.",
      "switchOff": "Chcete-li ho vypnout, nejprve odinstalujte {app}.",
      "uninstall": "Chcete-li ho odinstalovat, nejprve odinstalujte {apps}."
    },
    "openApp": "Otevřít {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "Vypnout pro {app}",
      "switchOffAsk": "Vypnout pro {app}?",
      "uninstall": "Odinstalovat {addOn}",
      "uninstallAsk": "Odinstalovat {addOn}?"
    },
    "useFeature": "{app} (Potřebné pro: {features})",
    "useRequired": "{app} (Povinné)",
    "useSuggested": "{app} (Doporučené)",
    "usedBy": "Používá",
    "usedByLine": "Používá: {apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "Používá ho také: {apps}",
    "block": {
      "download": "Nejprve stáhněte {addOn}: je v katalogu doplňků, ale na tomto serveru zatím není.",
      "noVersion": "{app} potřebuje {addOn} {version} a žádná taková verze tu není k dispozici.",
      "problem": "{addOn} nelze nainstalovat s {app}. Důvod je uveden v jeho řádku.",
      "tooOld": "{app} potřebuje {addOn} {version}.",
      "unavailable": "{app} potřebuje {addOn}, který tu není k dispozici.",
      "untick": "{addOn} tu nelze s {app} použít. Zrušte jeho zaškrtnutí a nainstalujte {app} bez něj."
    },
    "card": {
      "connect": "Připojit",
      "connected": "{addOn} připojen k {app}",
      "consentConnect": "Bude připojen k {app}.",
      "featureOff": "{features} je vypnuto: jeho stránky nejsou v postranním panelu, dokud nebude {addOn} nainstalován a připojen.",
      "install": "Nainstalovat",
      "installed": "{addOn} nainstalován a připojen k {app}",
      "metaAbsent": "Nenainstalováno · v{version} · {source}",
      "metaInstalled": "Nainstalováno · v{version} · {source}",
      "metaOld": "Nainstalováno · v{version}",
      "metaUnavailable": "Nenainstalováno · {source}",
      "notConnected": "Nepřipojeno k {app}",
      "openSettings": "Otevřít jeho nastavení"
    },
    "done": {
      "installed": "Nainstalováno také: {names}. {count, plural, one {Jeho nastavení najdete} few {Jejich nastavení najdete} many {Jejich nastavení najdete} other {Jejich nastavení najdete}} v sekci {addOns}.",
      "updated": "Aktualizováno také: {names}. {count, plural, one {Jeho nastavení najdete} few {Jejich nastavení najdete} many {Jejich nastavení najdete} other {Jejich nastavení najdete}} v sekci {addOns}."
    },
    "download": "Stáhnout",
    "downloading": "Stahování… {pct} %",
    "grant": "{roles} bude moci měnit jeho nastavení, které sdílejí všechny aplikace, jimž slouží.",
    "howTo": "Jak přidat doplněk",
    "intro": "{app} spolupracuje s {count, plural, one {tímto doplňkem} few {těmito doplňky} many {těmito doplňky} other {těmito doplňky}}.",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} potřebuje verzi {version} nebo novější",
    "needsRange": "{app} potřebuje {range}",
    "orLater": "{version} nebo novější",
    "pill": {
      "feature": "Potřebné pro: {features}",
      "required": "Povinné",
      "suggested": "Doporučené"
    },
    "plan": {
      "creates": "Vytvoří {count, plural, one {# tabulku} few {# tabulky} many {# tabulky} other {# tabulek}} v {connection}: {tables}"
    },
    "running": {
      "attach": "Připojuje se {addOn}",
      "connected": "připojeno",
      "install": "Instaluje se {addOn}",
      "update": "Aktualizuje se {addOn}"
    },
    "shared": "Doplňky jsou sdílené. Může je používat i každá další aplikace, kterou nainstalujete.",
    "source": {
      "bundled": "Dodává se s Adminiem",
      "catalog": "Z katalogu doplňků",
      "none": "Nedodává se s tímto Adminiem a katalog doplňků nemá žádnou použitelnou verzi",
      "off": "Nedodává se s tímto Adminiem a katalog doplňků je vypnutý",
      "upload": "Nahráno do tohoto Adminia"
    },
    "status": {
      "attached": "Už je připojen k {app}",
      "downloadFirst": "Nainstaluje se, jakmile se stáhne z katalogu doplňků",
      "tooOld": "Nainstalováno v{installed} – {need}",
      "unavailable": "{addOn} není v tomto Adminiu k dispozici",
      "willConnect": "Nainstalováno · v{version} · bude připojen k {app}",
      "willInstall": "Bude nainstalován",
      "wontConnect": "Nainstalováno · v{version} · nebude připojen"
    },
    "stopped": {
      "atAddOns": "Instalace potřebných doplňků selhala, takže nic dalšího neproběhlo."
    },
    "title": "Doplňky",
    "uninstall": {
      "kept": "{addOn} zůstane nainstalován. Pokud ho nic jiného nepoužívá, odinstalujte ho v sekci Doplňky.",
      "link": "Jeho propojení s {addOn}"
    },
    "updateToo": "Aktualizovat také",
    "roleTables": {
      "summary": "Role aplikace {app} získají přístup k {count, plural, one {# jeho tabulce} few {# jeho tabulkám} many {# jeho tabulkám} other {# jeho tabulkám}}. Podívejte se, co čtou a mění.",
      "unchecked": "{addOn} na tomto serveru zatím není, proto vidíte, co žádá {app}. Doplněk může povolit méně.",
      "everyColumn": "každý sloupec",
      "reads": "Čte {columns}",
      "readsAll": "Čte každý sloupec",
      "changes": "Mění {columns}",
      "changesAll": "Mění každý sloupec",
      "adds": "Přidává řádky a vyplňuje {columns}",
      "addsAll": "Přidává řádky a vyplňuje libovolný sloupec",
      "notOffered": "Neuděleno: {addOn} tuto tabulku nesdílí s žádnou aplikací.",
      "keptBack": "Neuděleno: {addOn} si tuto tabulku nechává pro sebe.",
      "unknown": "Neuděleno: {addOn} takovou tabulku ani sloupec nemá.",
      "allowsLess": "Neuděleno: {addOn} povoluje méně.",
      "notGiven": "Požadováno, neuděleno: {what}",
      "wider": "Nové v této verzi: {what}",
      "updateTitle": "Role získají víc z tabulek doplňků",
      "updateBody": "Tato verze umožní těmto rolím víc s tabulkami, které patří doplňkům. Aktualizací to povolíte.",
      "action": {
        "read": "číst",
        "create": "přidávat řádky",
        "update": "měnit řádky",
        "readPii": "vidět osobní údaje",
        "delete": "odebírat řádky"
      },
      "keyShown": "Čtení zobrazí také klíč každého řádku. Odkaz na jiný řádek se zobrazí jen tam, kde je uveden.",
      "othersTitle": "Role aplikací získají víc z tabulek doplňku",
      "othersBody": "Nová verze doplňku umožní těmto rolím víc s jeho tabulkami. Pokračováním to povolíte.",
      "appRoles": "Role aplikace {app}",
      "seesPii": "Vidí osobní údaje v tom, co čte",
      "removes": "Odebírá řádky"
    }
  },
  "featurePage": {
    "ask": "Může ho nainstalovat někdo, kdo spravuje aplikace.",
    "body": "Tato stránka funguje jen s {count, plural, one {doplňkem} few {doplňky} many {doplňky} other {doplňky}}, který tu aplikace zatím nemá, proto není v postranním panelu. Vrátí se, jakmile bude {count, plural, one {nainstalován a připojen} few {nainstalovány a připojeny} many {nainstalovány a připojeny} other {nainstalovány a připojeny}} k aplikaci.",
    "open": "Otevřít nastavení aplikace",
    "title": "{page} potřebuje doplněk"
  },
  "appParts": {
    "title": "Části",
    "help": "Vypněte části, které tato firma nepoužívá. Vypnutá část nemá stránky, pravidla ani role; její záznamy zůstávají.",
    "onePage": "1 stránka",
    "pages": "Stránek: {n}",
    "oneRule": "1 zapnuté pravidlo",
    "rules": "Zapnutých pravidel: {n}",
    "roles": "Role: {roles}",
    "leftOut": "Zatím není nastavena. Připojte {addOns} v oddílu Doplňky a část se doplní.",
    "waiting": "Vypnuto, dokud nebude v oddílu Doplňky připojeno: {addOns}.",
    "always": "Vždy zapnuto",
    "needs": "Vyžaduje doplněk",
    "switch": "{part}, zapnuto nebo vypnuto",
    "on": "Zap.",
    "off": "Vyp.",
    "dialogClose": "Zavřít",
    "cancel": "Zrušit",
    "onDialog": {
      "title": "Zapnout část {part}?",
      "back": "Její stránky, pravidla a role jsou ihned zpět. Není potřeba aktualizace ani restart.",
      "noCatchUp": "Co se stalo, když byla vypnutá, se nedohání: její pravidla neběžela a pro zmeškané se nespustí ani teď.",
      "confirm": "Zapnout"
    },
    "offDialog": {
      "title": "Vypnout část {part}?",
      "stops": "Její stránky zmizí z nabídky, pravidla se zastaví a role nic neudělují, dokud ji znovu nezapnete.",
      "stays": "Její záznamy zůstávají. Role jiné části, která je čte, je čte dál.",
      "open": "Právě v ní otevřeno:",
      "openRows": "Nedokončeno v {table}: {n}",
      "oneRule": "1 zapnuté pravidlo se zastaví",
      "rules": "Zastaví se zapnutá pravidla: {n}",
      "oneStranded": "1 osoba nebude mít nic zapnuto",
      "stranded": "Osob, které nebudou mít nic zapnuto: {n}",
      "nothingOpen": "Právě v ní není nic otevřeno.",
      "confirm": "Vypnout"
    },
    "installHelp": "Vyberte části aplikace {app}, se kterými začnete. Každou lze později zapnout nebo vypnout v nastavení aplikace.",
    "installTick": "Začít s částí {part}",
    "installAlways": "vždy zapnuto",
    "installWaiting": "Čeká na doplněk {addOns}.",
    "installCount": "{count, plural, one {# část.} few {# části.} other {# částí.}}",
    "installCountFixed": "{count, plural, one {# část.} few {# části.} other {# částí.}} {fixed} {always, plural, one {je} few {jsou} other {jsou}} vždy součástí aplikace.",
    "groupAddOn": "doplněk",
    "groupTicked": "Zaškrtnuto v oddílu Doplňky: části níže přijdou s ním.",
    "groupWaiting": "V oddílu Doplňky nezaškrtnuto: části níže na něj čekají. Zaškrtněte jej tam, nebo jej připojte později a doplní se.",
    "groupConnected": "Připojeno: části níže s ním pracují.",
    "groupNotConnected": "Nepřipojeno: části níže na něj čekají. Připojte jej v oddílu Doplňky a doplní se.",
    "installStranded": "{roles} {count, plural, one {nemá} few {nemají} other {nemají}} s těmito částmi co otevřít.",
    "willMake": "Vytvoří",
    "willMakeCounts": "{tables, plural, one {# tabulka} few {# tabulky} other {# tabulek}}, {roles, plural, one {# role} few {# role} other {# rolí}}, {rules, plural, one {# pravidlo} few {# pravidla} other {# pravidel}}"
  },
  "installMaps": {
    "title": "Mapy",
    "tick": "Zobrazovat mapy (používá OpenFreeMap)",
    "note": "prohlížeč každého člověka stahuje obrázky mapy z mapového serveru. Ten se dozví, na jakou oblast se díváte, a nic o vašich záznamech. Je to jeden přepínač pro všechny zdejší aplikace.",
    "tickHost": "Zobrazovat mapy (používá {host})"
  },
  "settingsMaps": {
    "title": "Mapy",
    "subtitle": "Zda se zobrazují mapy a kterých serverů se systém ptá.",
    "saveFailed": "Nepodařilo se uložit. Zkuste to znovu.",
    "loadFailed": "Toto nastavení se nepodařilo načíst. Načtěte stránku znovu.",
    "reload": {
      "title": "Mapy jsou zapnuté. Načtěte stránku znovu, abyste je viděli.",
      "body": "Stránka, která byla otevřená, když byly mapy vypnuté, se mapového serveru ptát nesmí. Načtěte ji znovu, tady i na dalších otevřených kartách.",
      "cta": "Načíst stránku znovu"
    },
    "maps": {
      "heading": "Zobrazovat mapy",
      "sees": "Mapa se kreslí z obrázků té části světa, která je právě na obrazovce. Prohlížeč každého člena týmu je stahuje z mapového serveru, který se dozví internetovou adresu této osoby a oblast, na kterou se dívala. Nikdy se mu neposílá záznam, jméno ani poloha vašich značek.",
      "server": "Mapový server: {host}. Nastavuje ho provozovatel tohoto serveru pomocí ADMINIUM_MAP_SERVER. Tady ho změnit nelze.",
      "serverNone": "Mapový server: žádný.",
      "off": "Když jsou mapy vypnuté, místo mapy se zobrazí seznam stejných míst a žádného vnějšího serveru se systém neptá.",
      "whyDesktop": "Desktopová aplikace funguje bez internetu a žádnou vnější mapu nezobrazuje. Místo mapy se zobrazí seznam.",
      "whyEnvOff": "Provozovatel tohoto serveru na něm mapy vypnul (ADMINIUM_MAP_SERVER=off), takže tento přepínač nic nedělá."
    },
    "routes": {
      "heading": "Trasy po silnicích",
      "sees": "Dokud je to zapnuté, ptá se tento server směrovacího serveru na cestu mezi zastávkami trasy a posílá mu polohy zastávek v pořadí. Směrovací server se dozví adresu tohoto serveru, nikdy adresu člena týmu, jméno ani záznam.",
      "server": "Směrovací server: {host}. Nastavuje ho provozovatel tohoto serveru pomocí ADMINIUM_ROUTING_SERVER.",
      "serverNone": "Směrovací server: žádný.",
      "off": "Když je to vypnuté, vzdálenosti jsou přímé čáry spočítané na tomto serveru a označené „asi“. Nikoho venku se systém neptá.",
      "whyEnvOff": "Provozovatel tohoto serveru směrovací server vypnul (ADMINIUM_ROUTING_SERVER=off, nebo všechna volání ven pomocí ADMINIUM_NETWORK_FEATURES=off), takže tento přepínač nic nedělá."
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "Připojuje se ke Stripe",
      "connectsPaypal": "Připojuje se k PayPal",
      "connectsSquare": "Připojuje se k Square",
      "notLoaded": "Tento doplněk se nenačetl, takže jeho klíče nelze ověřit.",
      "notLoadedBody": "Platební služba se načte jen z balíčku, za který se Adminium může zaručit: z balíčku dodaného s tímto sestavením, nebo staženého z katalogu.",
      "paypalOnce": "PayPal se zobrazí jen jednou: přes tuto kartu, ne na stránce Stripe.",
      "fixAddressFirst": "Nejdřív opravte adresu výše: do té doby zůstanou online platby vypnuté.",
      "readersOnly": "Pro čtečky karet u vaší pokladny. Uložte zde jeho klíče a pak spárujte každou čtečku v části Čtečky karet, v testovacím nebo ostrém režimu."
    },
    "reach": {
      "badge": {
        "networkOff": "Funguje offline",
        "thisComputer": "Jen tento počítač",
        "notSet": "Nenastaveno",
        "private": "Soukromá síť",
        "https": "Vyžaduje https",
        "proxy": "Nastavení proxy",
        "reachable": "Dostupný"
      },
      "problem": {
        "networkOff": "Tento server je nastaven na práci bez internetu, takže nemůže přijímat online platby.",
        "thisComputer": "Tento server běží jen na tomto počítači. Zákazníci se k němu nedostanou.",
        "notSet": "Tento server zatím nemá veřejnou adresu.",
        "private": "Tuto adresu mohou otevřít jen lidé ve vaší vlastní síti.",
        "https": "Platební stránky vyžadují https. Nejdřív dejte tento server za HTTPS.",
        "proxy": "Tento server je za proxy, která skrývá adresy vašich zákazníků. Zapněte ADMINIUM_TRUST_PROXY."
      },
      "fix": {
        "networkOff": "Nastavte na serveru ADMINIUM_NETWORK_FEATURES=on, restartujte ho a pak to zkontrolujte znovu.",
        "thisComputer": "Spusťte Adminium na serveru s veřejnou adresou https a platby nastavte tam.",
        "notSet": "Přidejte adresu, kterou lidé otevírají tento server. Je to „Adresa v odkazech v e-mailech“ na kartě Odesílatelé.",
        "private": "Dejte tomuto serveru veřejnou adresu https a nastavte ji v Odesílatelích jako „Adresa v odkazech v e-mailech“.",
        "https": "Až HTTPS funguje, změňte v Odesílatelích adresu na tu s https.",
        "proxy": "Nastavte na serveru ADMINIUM_TRUST_PROXY=on, restartujte ho a pak to zkontrolujte znovu."
      },
      "heading": "Dostanou se zákazníci k tomuto serveru?",
      "ok": "Zákazníci se k tomuto serveru dostanou.",
      "address": "Veřejná adresa tohoto serveru:",
      "change": "Změnit",
      "current": "Aktuální hodnota",
      "notSetValue": "nenastaveno",
      "still": "Tady dál funguje: ruční způsoby platby, zaznamenávání plateb, záznam z platebního terminálu.",
      "setAddress": "Nastavit adresu",
      "checkAgain": "Zkontrolovat znovu",
      "portTitle": "Adresa obsahuje port",
      "portBody": "PayPal posílá webhooky jen na port 443. Použijte adresu bez portu.",
      "fixLabel": "Řešení:"
    },
    "step": {
      "paypal": {
        "testKey": "Aplikace sandbox",
        "testWebhook": "Webhook sandbox",
        "liveKey": "Ostrá aplikace"
      },
      "path": "Vyberte, jak vytvoříte klíč pro Stripe",
      "testKey": "Testovací klíč",
      "testWebhook": "Testovací webhook",
      "testPayment": "Odeslat testovací platbu",
      "liveKey": "Ostrý klíč",
      "liveWebhook": "Ostrý webhook",
      "livePayment": "Přišla první ostrá platba"
    },
    "field": {
      "testKey": "Testovací klíč",
      "liveKey": "Ostrý klíč",
      "signingSecret": "Podpisový tajný klíč",
      "clientId": "ID klienta",
      "secret": "Tajný klíč",
      "webhookId": "ID webhooku",
      "testKeyPrompt": "Vložte klíč, který začíná rk_test_",
      "liveKeyPrompt": "Vložte klíč, který začíná rk_live_",
      "signingSecretPrompt": "Vložte podpisový tajný klíč ze stránky koncového bodu ve Stripe. Začíná whsec_.",
      "webhookIdPrompt": "PayPal ho zobrazuje na stránce webhooku. Adminium ho potřebuje k ověření, že zpráva opravdu přišla od PayPal.",
      "savedWhen": "Uloženo {when}",
      "replace": "Nahradit",
      "save": "Uložit",
      "checkAndSave": "Zkontrolovat a uložit",
      "cancel": "Zrušit",
      "notSet": "Nenastaveno",
      "saving": "Ukládá se…",
      "checking": "Ověřuje se u {provider}…"
    },
    "refused": {
      "secretKey": "Toto je tajný klíč (sk_). Stripe žádá pluginy, aby je nepoužívaly. Vytvořte místo něj omezený klíč.",
      "publishableKey": "Toto je publikovatelný klíč (pk_). Vložte místo něj omezený klíč (rk_).",
      "webhookSecretInKey": "Toto je tajný klíč webhooku (whsec_). Patří do karty webhooku níže.",
      "keyInSecret": "Toto je klíč, ne podpisový tajný klíč. Vložte tajný klíč začínající whsec_ ze stránky koncového bodu.",
      "liveInTest": "Toto je ostrý klíč. Toto pole je pro testovací klíč.",
      "testInLive": "Toto je testovací klíč. Toto pole je pro ostrý klíč.",
      "notRestricted": "Toto není omezený klíč. Začíná rk_test_ nebo rk_live_.",
      "notSigningSecret": "Toto není podpisový tajný klíč. Začíná whsec_.",
      "hasSpaces": "V tom, co jste vložili, je mezera nebo zalomení řádku. Vložte jen jednu hodnotu.",
      "empty": "Nejdřív vložte hodnotu.",
      "networkOff": "Tento server je nastaven na práci bez internetu, takže nelze připojit žádnou platební službu.",
      "desktop": "Desktopová aplikace přijímá platby jen ručně: zákazníci se k tomuto počítači nedostanou."
    },
    "error": {
      "unknown": "To se nepovedlo. Zkuste to znovu."
    },
    "copied": "Zkopírováno",
    "copy": "Kopírovat",
    "check": {
      "missing": "{provider} hlásí, že tomuto klíči chybí: {list}. Upravte klíč u {provider} a vložte ho znovu.",
      "ok": "{provider} tento klíč přijal. Ověřeno {when}.",
      "failed": "{provider} tento klíč nemohl ověřit.",
      "again": "Zkontrolovat",
      "liveInTest": "Tento klíč je pro ostré platby a toto pole je pro testovací klíč.",
      "testInLive": "Tento klíč je pro testovací platby a toto pole je pro ostrý klíč."
    },
    "webhook": {
      "noAddress": "Tento server nejdřív potřebuje veřejnou adresu.",
      "copyAddress": "Zkopírovat adresu webhooku",
      "events": "Zaškrtněte tyto události u {provider}",
      "copyEvent": "Zkopírovat {event}",
      "snapshot": "Zvolte datovou část Snapshot.",
      "stripeListen": "Tajný klíč, který vypíše stripe listen, je jiný.",
      "arrived": "První událost dorazila {when}, ověřeno.",
      "noLiveEvent": "Zatím nedorazila žádná ostrá událost.",
      "nothing": "Na tuto adresu zatím nic nedorazilo. Pokud jste koncový bod vytvořili, ověřte, že ho vaše proxy propouští.",
      "last": "Poslední událost {when}, zkontrolováno.",
      "badLive": "Za poslední hodinu {count, plural, one {přišla # událost} few {přišly # události} many {přišlo # události} other {přišlo # událostí}}, ale podpis nesouhlasil. Je to tajný klíč ze stránky endpointu, pro ostrý režim?",
      "badTest": "Za poslední hodinu {count, plural, one {přišla # událost} few {přišly # události} many {přišlo # události} other {přišlo # událostí}}, ale podpis nesouhlasil. Je to tajný klíč ze stránky endpointu, pro testovací režim?",
      "caught": "Adminium {when} našlo platbu, kterou neohlásil žádný webhook. Webhook se k tomuto serveru nedostává.",
      "slowed": "Adminium se tento měsíc ptá {provider} méně často: spotřebovalo polovinu dotazů, které {provider} povoluje.",
      "moved": "Adresa webhooku se změnila. Aktualizujte ji u služby {provider}:",
      "headingTestStripe": "Testovací webhook (Stripe mu říká koncový bod webhooku)",
      "headingLiveStripe": "Ostrý webhook (Stripe mu říká koncový bod webhooku)",
      "headingTest": "Testovací webhook",
      "headingLive": "Ostrý webhook",
      "headingSandbox": "Webhook sandbox",
      "addressTest": "Adresa testovacího webhooku",
      "addressLive": "Adresa ostrého webhooku",
      "addressSandbox": "Adresa webhooku sandbox"
    },
    "mode": {
      "test": "Test",
      "live": "Ostrý"
    },
    "access": {
      "sessionsWrite": "Zahájit platbu a ukončit tu, která už není potřeba",
      "sessionsRead": "Vidět, jak platba skončila",
      "intentsRead": "Vidět stržené částky",
      "refundsWrite": "Vracet peníze (ve Stripe tento přístup umožňuje i měnit platby)",
      "eventsRead": "Zachytit platbu, jejíž webhook se ztratil",
      "disputesRead": "Zobrazit spory",
      "methodsRead": "Vidět, které způsoby platby jste zapnuli",
      "accountRead": "Ukázat, ke kterému účtu Stripe klíč patří",
      "webhooksRead": "Zkontrolovat ostrý webhook",
      "heading": "Přístup, který klíč potřebuje",
      "note": "Oba způsoby dají klíči přesně tento přístup. Vše ostatní nechte na Žádný.",
      "access": "Přístup",
      "why": "Proč",
      "where": "Kde ve Stripe",
      "optional": "(volitelné)"
    },
    "path": {
      "app": {
        "step1": "Nainstalovat Node.js 22 nebo novější",
        "step2": "Nainstalovat Stripe CLI",
        "title": "S vlastní aplikací Stripe App (tak to doporučuje Stripe)",
        "desc": "Jednou nahrajete malou aplikaci do svého účtu Stripe pomocí nástroje příkazové řádky Stripe. Vytvoří klíč přesně s přístupem uvedeným níže.",
        "download": "Stáhnout šablonu aplikace",
        "note": "Nahrajte jednou do testovacího účtu a jednou do ostrého účtu.",
        "create": "Spusťte {command} a na jeho otázky odpovězte čímkoli",
        "copy": "Zkopírujte {file} ze stažené šablony do složky {folder} a nahraďte soubor, který tam je",
        "upload": "Spusťte {first} a potom {second}",
        "install": "Nainstalujte aplikaci v nástěnce Stripe, otevřete View API keys a zkopírujte klíč, který začíná na {prefix}"
      },
      "hand": {
        "step1": "V nástěnce Stripe otevřete Vývojáři → Klíče API",
        "step2": "Zvolte „Vytvořit omezený klíč“",
        "step3": "Pojmenujte ho Adminium",
        "step4": "Nastavte přístup podle seznamu níže. Vše ostatní nechte na Žádný.",
        "step5": "Vytvořte klíč a zkopírujte ho",
        "title": "Ručně v nástěnce Stripe (bez terminálu)",
        "desc": "Vytvořte si sami omezený klíč s přístupem níže. Stripe dává přednost aplikaci, ale funguje i tohle."
      }
    },
    "alarm": {
      "refused": "{provider} klíč odmítl. Možná byl zrušen nebo byla aplikace odinstalována.",
      "permission": "{provider} klíč odmítl: chybí mu oprávnění.",
      "paused": "Platby jsou pozastaveny, dokud nebude uložen funkční klíč.",
      "account": "Účet u {provider} se {when} změnil z {from} na {to}, provedl(a) {by}.",
      "bank": "Bankovní údaje pro převody se změnily {when}, provedl(a) {by}.",
      "address": "Vaše platební adresa se {when} změnila z {from} na {to}, provedl(a) {by}. Změňte adresu webhooku u Stripe a PayPal.",
      "heading": "Změnilo se, kam jdou peníze",
      "emailed": "Všem, kdo spravují platby, byl poslán e-mail.",
      "gotIt": "Rozumím"
    },
    "stop": {
      "label": "Zastavit nové platby",
      "desc": "Žádné nové platby nezačnou. Adminium si klíč ponechá, aby dokončil čekající platby a mohl vracet peníze.",
      "confirmTitle": "Zastavit nové platby?",
      "confirmBody": "Zákazníci nemohou zahájit platbu přes {service}, dokud to znovu nevypnete. Platby, které už probíhají, se dokončí a vracení peněz dál funguje.",
      "cancel": "Dál přijímat platby",
      "confirm": "Zastavit nové platby",
      "badge": "Nové platby zastaveny"
    },
    "close": "Zavřít",
    "checklist": {
      "heading": "Kontrolní seznam nastavení",
      "progress": "Hotovo {done} z {total} · váš postup zůstane uložen",
      "done": "hotovo"
    },
    "title": "Platby",
    "subtitle": "Přijímejte platby za faktury a další záznamy. Peníze jdou přímo na váš vlastní účet Stripe nebo PayPal; Adminium je nikdy nedrží.",
    "tab": {
      "setup": "Nastavení",
      "ways": "Způsoby platby",
      "payables": "Co lze zaplatit",
      "page": "Platební stránka",
      "activity": "Aktivita",
      "apps": "Aplikace",
      "readers": "Čtečky karet"
    },
    "loadFailed": "Platby se nepodařilo načíst",
    "forbidden": "K zobrazení plateb potřebujete oprávnění „Nastavit platby“ nebo „Zobrazit aktivitu plateb“.",
    "viewOnly": "Vidíte, jak jsou platby nastavené, ale nemůžete to měnit.",
    "noServices": "Není nainstalovaná žádná platební služba. Nainstalujte Card payments nebo Wallet payments v Doplňcích a pak ji nastavte tady.",
    "ways": {
      "anyCountry": "Jakákoli země",
      "anyCurrency": "jakákoli měna",
      "between": "{min} až {max}",
      "fromMin": "od {min}",
      "upToMax": "do {max}",
      "onlyForLine": "jen pro {list}",
      "previewTitle": "Co zákazník uvidí",
      "previewHelp": "Vyberte zákazníka a ověřte svá pravidla.",
      "country": "Země",
      "currency": "Měna",
      "amount": "Částka",
      "amountInvalid": "Zadejte částku, například 120.00.",
      "previewChecking": "Kontroluje se…",
      "previewNone": "Zákazník v zemi {country}, který platí {amount} za fakturu, uvidí: žádný způsob platby.",
      "previewSees": "Zákazník v zemi {country}, který platí {amount} za fakturu, uvidí: {list}.",
      "rulesKickerHand": "Pravidla · Ručně",
      "rulesKicker": "Pravidla",
      "countries": "Země",
      "countriesHelp": "Dvoupísmenné kódy, například DE. Žádný znamená jakoukoli zemi.",
      "removeChip": "Odebrat {item}",
      "addCountry": "Přidat zemi",
      "currencies": "Měny",
      "currenciesHelp": "Třípísmenné kódy, například EUR. Žádný znamená jakoukoli měnu.",
      "addCurrency": "Přidat měnu",
      "smallest": "Nejmenší částka",
      "none": "Žádná",
      "largest": "Největší částka",
      "onlyFor": "Jen pro",
      "onlyForHelp": "Nechte všechna pole prázdná, aby se nabízel pro každý záznam, který lze zaplatit.",
      "countrySource": "Odkud se bere země",
      "countrySourceNoShop": "Sloupec se zemí zákazníka. Pro zákazníky bez země nastavte zemi obchodu na kartě Platební stránka.",
      "countrySourceShop": "Sloupec se zemí zákazníka, nebo země obchodu ({country}), když je prázdný.",
      "cancel": "Zrušit",
      "saveRules": "Uložit pravidla",
      "bankTitle": "Bankovní převod",
      "bankKicker": "Nastavení · Ručně",
      "bankEach": "Každá měna má vlastní účet.",
      "removeAccount": "Odebrat účet v {currency}",
      "holder": "Majitel účtu",
      "iban": "IBAN",
      "accountNumber": "Číslo účtu",
      "accountNumberHelp": "Jen když není IBAN.",
      "bic": "BIC",
      "sortCode": "Kód pobočky (Spojené království)",
      "bank": "Banka",
      "bankShown": "Zákazníci, kteří platí v {currency}, uvidí tyto údaje na platební stránce.",
      "addAccount": "Přidat účet",
      "note": "Co se řekne zákazníkovi",
      "noteHelp": "Například: Jako variabilní symbol uveďte číslo faktury.",
      "bankIncomplete": "Každý účet potřebuje majitele a IBAN nebo číslo účtu.",
      "saveBank": "Uložit bankovní údaje",
      "on": "Zapnuto",
      "off": "Vypnuto",
      "tagHand": "Ručně",
      "followsCards": "Řídí se kartami: nelze ho vynechat z jedné platby samostatně. Vypněte ho v dashboardu Stripe.",
      "noAccounts": "Zatím žádný bankovní účet: zákazníkovi se nezobrazí nic, kam platit.",
      "accounts": "Účty v {list}",
      "editDetails": "Upravit údaje",
      "editRulesOf": "Upravit pravidla pro {way}",
      "editRules": "Upravit pravidla",
      "moveUp": "Posunout {way} nahoru",
      "moveDown": "Posunout {way} dolů",
      "remove": "Odebrat {way}",
      "from": "Od {provider}",
      "providerNote": "Tyto jsou zapnuté ve vašem dashboardu {provider}. {provider} pro každého zákazníka rozhodne nakonec sám.",
      "addFromProvider": "Přidat způsoby zapnuté u {provider}",
      "noneFromProvider": "Zatím není uveden žádný způsob platby od {provider}.",
      "onlyShape": "Faktury ve formátu faktury",
      "onlyDocument": "Faktury vytvořené na stránce Faktury",
      "emptyTitle": "Zatím žádné způsoby platby.",
      "emptyBody": "Připojte Stripe nebo PayPal v Nastavení, nebo přidejte ruční způsob platby.",
      "byHand": "Ručně",
      "byHandNote": "Způsoby, kterými zákazník platí mimo Adminium. Tým platbu zaznamená, až dorazí.",
      "noManual": "Zatím žádný ruční způsob platby.",
      "addHand": "Přidat ruční způsob platby",
      "choose": "Vyberte…",
      "add": "Přidat"
    },
    "loading": "Načítá se…",
    "payables": {
      "issue": {
        "table": "Tuto tabulku nelze nastavit k placení: je soukromá, vynechaná ze schématu nebo už neexistuje.",
        "noColumn": "Sloupec {column} už v tabulce není. Vyberte jiný.",
        "notMoney": "{column} neobsahuje částku, kterou Adminium dokáže přesně spočítat. Vyberte sloupec s celým nebo desetinným číslem.",
        "unit": "Uveďte, zda {column} obsahuje celé částky, nebo centy.",
        "decimals": "{column} má méně desetinných míst, než měna potřebuje. Vyberte jiný sloupec.",
        "currency": "Připojení nemá nastavenou měnu. Vyberte sloupec s měnou nebo jednu pevnou měnu, nebo nastavte měnu připojení v jeho regionálním nastavení.",
        "unique": "Vyberte sloupec, který je pro každou platbu jedinečný.",
        "methodValues": "Uveďte, jak se každý způsob platby zapisuje do {column}.",
        "statusChoice": "{column} nemá seznam hodnot. Vyberte stavový sloupec s vlastním seznamem.",
        "statusWritable": "Adminium nesmí nastavit {column}: je to klíč, odkaz, hodnota počítaná Adminiem nebo osobní údaj.",
        "statusValue": "{column} takovou hodnotu nemá. Vyberte jednu ze seznamu.",
        "personal": "{column} je osobní údaj a na platební stránce se nikdy nezobrazí.",
        "methodValueUnknown": "{column} takovou hodnotu nemá. Pro každý způsob platby vyberte jednu z jejího seznamu."
      },
      "may": {
        "read": "Pro nastavení potřebujete oprávnění číst {table}.",
        "update": "Pro nastavení potřebujete oprávnění upravovat {table}.",
        "rowLimit": "Vidíte jen některé řádky {table}, proto nemůžete nastavit placení každého řádku.",
        "create": "Pro nastavení potřebujete oprávnění přidávat řádky do tabulky plateb.",
        "columnLimit": "U tabulky {table} smíte číst nebo měnit jen některé sloupce, proto ji nemůžete nastavit."
      },
      "method": {
        "card": "Karty a peněženky",
        "bank": "Inkasa a převody",
        "other": "Jakýkoli jiný online způsob"
      },
      "chooseColumn": "Vyberte sloupec",
      "step1": "Kolik se dluží",
      "step2": "Kam se zapisují platby",
      "step3": "Co ukazuje platební stránka",
      "setUpTable": "Nastavit tabulku",
      "chooseTableTitle": "Vyberte tabulku",
      "connection": "Připojení",
      "chooseConnection": "Vyberte připojení",
      "table": "Tabulka",
      "chooseTable": "Vyberte tabulku",
      "amount": "Částka",
      "unitQuestion": "Je 12000 „dvanáct tisíc“, nebo „120.00“?",
      "wholeAmounts": "Celé částky",
      "wholeHelp": "12000 je dvanáct tisíc.",
      "cents": "Centy",
      "centsHelp": "12000 je sto dvacet.",
      "currency": "Měna",
      "currencyConnection": "Měna připojení",
      "currencyColumn": "Ze sloupce",
      "currencyFixed": "Vždy jedna měna",
      "currencyColumnLabel": "Sloupec s měnou",
      "currencyCode": "Kód měny",
      "label": "Číslo, pod kterým to zákazník zná",
      "kept": "Platby uchovává Adminium",
      "keptHelp": "Adminium zaznamená každou platbu k jejímu řádku. Vaše tabulky zůstanou, jak jsou.",
      "own": "Tato tabulka má vlastní tabulku plateb",
      "ownHelp": "Každá platba se zapíše jako řádek do tabulky, kterou vyberete.",
      "paymentsTable": "Tabulka plateb",
      "link": "Sloupec, který uvádí záznam",
      "date": "Datum",
      "wayToPay": "Způsob platby",
      "methodValues": "Jak se zapisuje každý způsob platby",
      "note": "Poznámka",
      "voided": "Příznak stornování",
      "unique": "Jedinečný pro každou platbu",
      "uniqueHelp": "Adminium ho používá, aby se platba nikdy nezapsala dvakrát.",
      "ownUnit": "Tabulka plateb počítá v",
      "balance": "Sloupec se zůstatkem v {table}",
      "balanceNeeded": "Tabulka s vlastními platbami uvádí svůj zůstatek, jinak by zaplacený záznam vypadal jako stále dlužný.",
      "optional": "Volitelné",
      "statusPaid": "Po úplném zaplacení nastavit stav na",
      "statusColumn": "Stavový sloupec",
      "statusPaidValue": "Hodnota po úplném zaplacení",
      "statusRefunded": "Po úplné refundaci nastavit stav na",
      "statusNoValues": "Dejte tomuto sloupci seznam hodnot (ve schématu tabulky), abyste ho mohli použít jako stav.",
      "leaveAsIs": "Ponechat beze změny",
      "pageFields": "Sloupce povolené na platební stránce",
      "personal": "Osobní: nikdy se nezobrazuje",
      "amountShown": "Částka a měna se zobrazují vždy.",
      "email": "E-mail zákazníka (pro odeslání platebního odkazu)",
      "country": "Země zákazníka",
      "countryHelp": "Používají ji pravidla v části Způsoby platby.",
      "preview": "Náhled",
      "previewOf": "Tři řádky z {table}",
      "previewSummary": "{count, plural, one {# problém} few {# problémy} many {# problému} other {# problémů}}",
      "previewWaiting": "Vyberte částku a uvidíte tři řádky.",
      "previewIncomplete": "Dokončete volby výše, abyste viděli tři řádky.",
      "becomes": "po zaplacení se {column} změní na {value}",
      "back": "Zpět",
      "stepOf": "Krok {step} ze 3",
      "next": "Další",
      "turnOn": "Zapnout platby",
      "needsSaving": "Je třeba nastavit znovu",
      "on": "Lze zaplatit",
      "paused": "Pozastaveno",
      "intoOwn": "Do vlastní tabulky plateb",
      "keptShort": "Platby uchovává Adminium",
      "pauseLabel": "Platby pro {table}",
      "stop": "Ukončit",
      "stopTitle": "Ukončit platby pro {table}?",
      "stopBody": "Její řádky už nepůjde zaplatit a už odeslané platební odkazy přestanou fungovat. Provedené platby zůstanou zaznamenané.",
      "keep": "Ponechat k placení",
      "title": "Co lze zaplatit",
      "intro": "Zákazníci mohou zaplatit řádek z těchto tabulek platebním odkazem.",
      "setUp": "Nastavit tabulku",
      "done": "{table} už lze zaplatit.",
      "empty": "Zatím nelze zaplatit žádnou tabulku. Nastavte nějakou, nebo nainstalujte aplikaci ve formátu faktury.",
      "canBePaid": "Lze zaplatit",
      "actions": "Akce",
      "ready": "Připraveno",
      "builtOn": "Postaveno na formátu faktury",
      "needsUpdate": "Postaveno na formátu faktury. Online platby potřebují aktualizaci aplikace; ruční platby fungují.",
      "previewHidden": "Řádky uvidí jen ten, kdo smí tuto tabulku nastavit.",
      "fromApp": "Z {app} · zapíná a vypíná se v Aplikacích"
    },
    "page": {
      "logoType": "Logo musí být obrázek PNG, JPEG nebo WebP.",
      "saved": "Platební stránka uložena",
      "title": "Co vidí zákazníci",
      "intro": "Název, logo a kontakt na každé platební stránce.",
      "shopName": "Název obchodu",
      "shopNameNeeded": "Platební stránka potřebuje název.",
      "logo": "Logo",
      "noLogo": "Zatím bez loga",
      "logoUploaded": "Logo nahráno",
      "upload": "Nahrát logo",
      "removeLogo": "Odebrat logo",
      "logoHelp": "PNG, JPEG nebo WebP. Nejlépe vypadá čtverec.",
      "email": "Kontaktní e-mail",
      "emailInvalid": "Zadejte adresu, například hello@example.com.",
      "phone": "Kontaktní telefon",
      "country": "Země obchodu",
      "countryHelp": "Dvoupísmenný kód, například DE. Pravidla v části Způsoby platby ho použijí, když není známa země zákazníka.",
      "countryInvalid": "Zadejte dvoupísmenný kód, například DE.",
      "lines": "Zobrazit položky faktury na platební stránce",
      "providerBranding": "Zákazníci uvidí také název a logo nastavené ve vašem dashboardu Stripe, na stránce Stripe.",
      "logoPending": "Logo nahráno. Uložte, aby se použilo na platební stránce.",
      "where": "Kde zákazníci platí",
      "whereStaff": "(vaše adresa pro personál)",
      "whereCustomer": "(vaše adresa pro zákazníky)",
      "whereNote": "Platební odkazy vždy používají adresu, kterou zde zvolíte.",
      "whereNone": "Nejdřív nastavte veřejnou adresu tohoto serveru: platební odkazy potřebují adresu, na kterou se zákazníci dostanou.",
      "previewTitle": "Náhled · faktura",
      "previewFrame": "Náhled platební stránky",
      "openPreview": "Otevřít úplný náhled",
      "previewNote": "Jen pro zaměstnance. Používá smyšlenou platební službu a nepřevádí žádné peníze.",
      "previewFailed": "Úplný náhled se nepodařilo otevřít. Zkuste to znovu."
    },
    "way": {
      "card": "Karty",
      "sepa": "Inkaso SEPA",
      "bankTransfer": "Bankovní převod",
      "cashOnDelivery": "Dobírka",
      "other": "Jiný ruční způsob platby",
      "acssDebit": "Předautorizované inkaso (Kanada)",
      "stripeTransfer": "Bankovní převod (Stripe)",
      "krCard": "Korejské karty",
      "crypto": "Kryptoměny"
    },
    "test": {
      "title": "Odeslat testovací platbu",
      "intro": "Otevře v nové kartě platební stránku smyšlené faktury na {amount}.",
      "send": "Odeslat testovací platbu",
      "waitingStripe": "Čeká se na platbu na platební stránce. Použijte testovací kartu Stripe {card}.",
      "waitingPaypal": "Čeká se na platbu na platební stránce. Testovací platba potřebuje přihlášení kupujícího v sandboxu: Testing tools → Sandbox accounts na webu pro vývojáře PayPal.",
      "again": "Znovu otevřít platební stránku",
      "took": "{service}: přijato {amount} (Test)",
      "webhook": "webhook dorazil",
      "noWebhook": "žádný webhook nedorazil: platba byla nalezena dotazem",
      "wouldRecord": "toto by se zaznamenalo: jedna platba ve výši {amount}.",
      "wouldRecordWith": "toto by se zaznamenalo: jedna platba ve výši {amount}, {paidWith}.",
      "nothingWritten": "Do vašich tabulek se nic nezapsalo.",
      "noWay": "Zákazníci tuto službu uvidí až poté, co v části „Způsoby platby“ zapnete některý způsob.",
      "openWays": "Otevřít Způsoby platby"
    },
    "activity": {
      "state": {
        "started": "Zahájeno",
        "paid": "Zaplaceno",
        "waiting": "Čeká na banku",
        "failed": "Neprošlo",
        "expired": "Vypršelo",
        "refunded": "Vráceno",
        "refundFailed": "Vrácení selhalo",
        "disputed": "Spor"
      },
      "service": {
        "demo": "Ukázková služba"
      },
      "way": {
        "card": "Karta",
        "sepa": "Inkaso SEPA"
      },
      "noRecord": "záznam, který už neexistuje",
      "flag": {
        "notRecorded": "Zaplaceno přes {service}, nezaznamenáno: {record} · {amount}.",
        "moreThanDue": "Zaplaceno, ale víc, než je teď splatné: služba {service} strhla {taken} za {record}.",
        "otherCurrency": "Zaplaceno, ale v jiné měně: služba {service} strhla {taken}, faktura zněla na {asked}.",
        "otherCurrencyRecord": "Zaplaceno, ale v jiné měně: služba {service} strhla {taken}, {record} žádal {asked}.",
        "amountDiffers": "Zaplaceno, ale částka se liší: služba {service} strhla {taken}, faktura zněla na {asked}.",
        "amountDiffersRecord": "Zaplaceno, ale částka se liší: služba {service} strhla {taken}, {record} žádal {asked}.",
        "refundedThereNoRecord": "Vráceno v přehledu služby {service}: {amount}. Zaznamenáno.",
        "refundedThere": "Vráceno v přehledu služby {service}: {amount} k {record}. Zaznamenáno.",
        "refundNotWritten": "Vráceno {amount}, ale do {record} to zatím nešlo zapsat. Zkouší se to znovu samo.",
        "refundRecordGone": "Vráceno {amount}, ale vrácená platba už v {record} není. Nic nebylo zapsáno.",
        "refundPastPaid": "Vrácení u {record} teď převyšují zaplacenou částku. Záznam ukazuje jako vrácené to, co bylo zaplaceno, nic víc.",
        "refundOtherCurrency": "Vráceno {amount} ve službě {service}, v jiné měně, než v jaké byl zaplacen {record}. Do záznamu nebylo nic zapsáno.",
        "voided": "Zaplaceno po zrušení faktury: {record} · {amount}.",
        "voidedRecord": "Zaplaceno po odstranění nebo zrušení záznamu: {record} · {amount}.",
        "modeMismatch": "Nepřijato: služba {service} odpověděla v jiném režimu (testovacím nebo ostrém) pro {record} · {amount}. Nic nebylo zaznamenáno.",
        "paidTwice": "Zaplaceno dvakrát: platba za {record} · {amount} přišla, když už byla na cestě jiná. Obě jsou zaznamenány.",
        "waitingLong": "Čeká na banku už {days} dní: {record} · {amount}.",
        "waitingLongWay": "Čeká na banku už {days} dní: {record} · {amount} ({way}).",
        "statusRefused": "Zaplaceno a zaznamenáno, ale {record} se nepřesunulo do stavu zaplaceno: {reason} Přesuňte ho v aplikaci, nebo platbu vraťte.",
        "recordChanged": "Zaznamenaná platba se změnila: {record} · {amount} už není zaznamenána jako předtím.",
        "disputed": "Spor: {record} · {amount}. Odpovězte v ovládacím panelu {service}.",
        "disputeLost": "Spor prohrán: {amount} se vrátilo zákazníkovi u {record}. Zaznamenáno jako vrácení peněz.",
        "refundOwed": "Dlužná refundace: {record} · {amount} bylo zrušeno a refundace se nespustila sama. Vraťte peníze, nebo to označte jako zkontrolované."
      },
      "why": {
        "alreadyPaid": "Faktura už byla zaplacena v plné výši.",
        "alreadyPaidRecord": "Záznam už byl zaplacen v plné výši.",
        "notTaken": "Služba {service} neuvedla, kolik strhla.",
        "notSent": "Faktura ještě nebyla odeslána.",
        "refused": "Jeho tabulka platbu nepřijala."
      },
      "story": {
        "refundThere": "Vráceno v přehledu služby {service}: {amount}",
        "refundDispute": "Spor prohrán — {amount} se vrátilo zákazníkovi",
        "refundStarted": "Vrácení {amount} zahájeno",
        "refunded": "Služba {service} hlásí: vráceno",
        "refundFailed": "Služba {service} hlásí: vrácení selhalo",
        "refundApplied": "Zůstatek záznamu se podle něj upravil",
        "startedFor": "Zahájeno na {amount}",
        "started": "Zahájeno",
        "onPayPage": "Čeká se, až zákazník dokončí platbu na stránce {service}",
        "waiting": "Služba {service} hlásí: čeká na banku",
        "failed": "Služba {service} hlásí: neprošlo",
        "nothingTaken": "Nic nebylo strženo",
        "expired": "Platba u služby {service} vypršela dřív, než byla zaplacena",
        "left": "Zákazník opustil stránku {service}",
        "abandoned": "Platba nebyla nikdy otevřena",
        "paidAmount": "Služba {service} hlásí: zaplaceno {amount}",
        "paid": "Služba {service} hlásí: zaplaceno",
        "recorded": "Zaznamenáno",
        "notRecorded": "Nezaznamenáno: je potřeba se podívat",
        "disputed": "Držitel karty otevřel spor",
        "disputeAnswer": "Odpovězte v ovládacím panelu {service}",
        "disputeClosed": "Spor je uzavřen. Jeho výsledek najdete v ovládacím panelu {service}.",
        "disputeWon": "Spor byl vyhrán.",
        "disputeLost": "Spor byl prohrán: peníze se vrátily zákazníkovi.",
        "refundDisputeWon": "Spor vyhrán — {amount} se vrátilo",
        "refundAuto": "Vráceno automaticky po bezplatném zrušení: {amount}",
        "refundInApp": "Refundace {amount} zahájena z vlastní refundace aplikace"
      },
      "checkedBy": "Zkontroloval(a) {name}",
      "someone": "někdo",
      "checkedByNote": "Zkontroloval(a) {name} · {note}",
      "checkedByYou": "Zkontrolovali jste vy",
      "checkedByYouNote": "Zkontrolovali jste vy · {note}",
      "markChecked": "Označit jako zkontrolované",
      "toast": {
        "checked": "Označeno jako zkontrolované",
        "copied": "Zkopírováno",
        "copyFailed": "Nelze zkopírovat. Označte text a zkopírujte ho.",
        "downloaded": "Staženo: {file}",
        "exportFailed": "Export se nepodařil. Zkuste to znovu.",
        "refundRequested": "Vrácení {amount} vyžádáno.",
        "refundFailed": "Vrácení {amount} se nezdařilo: {reason}"
      },
      "cancel": "Zrušit",
      "noteRequired": "Poznámka (povinná)",
      "note": "Poznámka",
      "noteHelp": "Poznámka zůstane u tohoto řádku pro každého, kdo vidí aktivitu.",
      "notePlaceholder": "Co jste zkontrolovali?",
      "noteNeeded": "Napište, co jste zkontrolovali.",
      "needsLook": "Je potřeba se podívat",
      "nothingNeedsLook": "Není potřeba se na nic dívat.",
      "silentNever": "Od služby {service} zatím nepřišel žádný webhook. Adminium našel platbu dotazem u služby {service}.",
      "silent": "Od služby {service} nepřišel webhook už {hours, plural, one {# hodinu} few {# hodiny} many {# hodiny} other {# hodin}}. Adminium našel platbu dotazem u služby {service}.",
      "openSetup": "Otevřít nastavení",
      "loadFailed": "Platby se nepodařilo načíst",
      "tryAgain": "Zkusit znovu",
      "refundOf": "Vrácení",
      "id": {
        "attempt": "ID pokusu",
        "checkout": "ID pokladny {service}",
        "payment": "ID platby {service}",
        "refund": "ID vrácení {service}"
      },
      "payment": "Platba",
      "close": "Zavřít",
      "col": {
        "way": "Způsob platby",
        "service": "Služba",
        "record": "Záznam",
        "when": "Kdy",
        "what": "Co",
        "amount": "Částka",
        "state": "Stav",
        "mode": "Test nebo ostrý"
      },
      "whatHappened": "Co se stalo",
      "ids": "ID",
      "copyId": "Kopírovat {label}",
      "all": "Veškerá aktivita",
      "allSub": "Pokusy o platbu, platby a vrácení",
      "filter": {
        "state": "Stav",
        "allStates": "Všechny stavy",
        "service": "Služba",
        "allServices": "Všechny služby",
        "way": "Způsob platby",
        "allWays": "Všechny způsoby",
        "mode": "Test / Ostrý",
        "allModes": "Test i ostrý",
        "from": "Od",
        "to": "Do"
      },
      "export": "Exportovat CSV",
      "loading": "Načítají se platby",
      "noMatch": "Těmto filtrům neodpovídají žádné platby.",
      "clearFilters": "Zrušit filtry",
      "emptyTitle": "Zatím žádné platby.",
      "emptyBody": "Až zákazníci zaplatí, objeví se tady.",
      "older": "Načíst starší platby",
      "viewOnly": "Platby můžete prohlížet. Požádejte někoho, kdo platby spravuje, aby jednal.",
      "countLabel": "K prohlédnutí: {count, plural, one {#} few {#} many {#} other {#}}",
      "refundAmount": "Vrátit {amount}",
      "refund": "Vrátit"
    },
    "live": {
      "ready": "Ostrý klíč funguje",
      "readyBody": "Zapnutím ostrých plateb zákazníci platí skutečně. Všechny testovací odkazy pak přestanou fungovat.",
      "on": "Ostrý režim je zapnutý",
      "firstPayment": "První ostrá platba dorazila {when}",
      "unproven": "Ostrý režim je zapnutý, ale webhook ještě není ověřený.",
      "unprovenBody": "Adminium se službě {provider} ptá častěji, dokud nedorazí první ostrá událost.",
      "turnOff": "Vypnout ostré platby",
      "turnOn": "Zapnout ostré platby",
      "confirmTitle": "Zapnout ostré platby?",
      "confirmBody": "Zákazníci budou platit skutečné peníze přes {provider}. Všechny testovací odkazy přestanou fungovat a ještě otevřené testovací platební stránky se ukončí."
    },
    "disconnect": {
      "title": "Odpojit službu {provider}?",
      "waiting": "{count, plural, one {# platba ještě čeká} few {# platby ještě čekají} other {# plateb ještě čeká}} na banku",
      "refundable": "{count, plural, one {# platbu lze} few {# platby lze} other {# plateb lze}} ještě vrátit",
      "choice": "Co udělat",
      "stop": "Zastavit nové platby",
      "stopBody": "Žádné nové platby nezačnou. Adminium si klíč ponechá, aby dokončilo čekající platby a mohlo vracet peníze.",
      "remove": "Odstranit klíče",
      "removeBody": "Smaže klíče služby {provider} z tohoto serveru. Adminium pak už nemůže dokončit platby ani vracet peníze.",
      "removeWaiting": "{count, plural, one {# platba ještě čeká} few {# platby ještě čekají} other {# plateb ještě čeká}} na banku. Přesto klíče odstranit? Bude je nutné vyřídit ručně.",
      "settle": "Ano, odstranit klíče a vyřídit {count, plural, one {# platbu} few {# platby} other {# plateb}} ručně",
      "roll": "Odstraněním zde se klíč u služby {provider} nezruší. Pro jistotu klíč obnovte v dashboardu služby {provider}.",
      "cancel": "Zrušit",
      "typeName": "Pro potvrzení napište {provider}"
    },
    "menu": {
      "check": "Znovu ověřit klíče",
      "disconnect": "Odpojit…"
    },
    "clock": {
      "title": "Hodiny tohoto serveru se od hodin služby {provider} liší o {seconds} s.",
      "body": "Nastavte čas serveru automaticky (NTP). Po pěti minutách jsou platební zprávy od služby {provider} odmítnuty."
    },
    "menuLabel": "Další pro {service}",
    "apps": {
      "title": "Aplikace, které mohou přijímat platby",
      "sub": "Každá nainstalovaná aplikace, která může žádat zákazníky o platbu. Platby zůstanou vypnuté, dokud je nezapnete.",
      "line": "Zákazníci platí za: {tables}",
      "needsUpdate": "Aktualizujte aplikaci, aby znovu přijímala platby.",
      "connectFirst": "Nejprve připojte platební službu",
      "canTake": "Může přijímat platby",
      "on": "Zapnuto",
      "off": "Vypnuto",
      "confirmTitle": "Zapnout platby pro {app}?",
      "confirmBody": "{app} bude žádat své zákazníky o platbu online přes platební služby, které jste připojili. Kdykoli to můžete vypnout.",
      "cancel": "Zrušit",
      "switchOn": "Zapnout",
      "toastOn": "Platby jsou pro {app} zapnuté.",
      "toastOff": "Platby jsou pro {app} vypnuté.",
      "empty": "Zatím žádná nainstalovaná aplikace nepřijímá platby.",
      "viewOnly": "Platby můžete prohlížet. Požádejte někoho, kdo spravuje platby, aby jednal.",
      "tryAsCustomer": "Vyzkoušet {app} jako zákazník"
    },
    "publicPaused": {
      "title": "Platby z vašich aplikací jsou pozastavené do {time}",
      "body": "Během hodiny byly odmítnuty karty z mnoha adres. Vypadá to, že někdo zkouší kradené karty. Vaše aplikace mezitím nabízejí jiné způsoby platby; platební odkazy, které posíláte, fungují dál.",
      "resume": "Obnovit hned"
    },
    "rehearsal": {
      "title": "TEST · Zkouška zapnutá do {time}",
      "body": "Objednávky, které ve svých aplikacích vytvoříte, jsou ukázková data a platíte je testovacími platbami. Jejich e-maily chodí vám. Odstranění ukázkových dat je všechny odebere.",
      "stop": "Ukončit zkoušku"
    },
    "readers": {
      "pairTitle": "Spárovat čtečku karet",
      "service": "Služba",
      "mode": "Režim",
      "test": "Test",
      "live": "Ostrý",
      "name": "Název",
      "namePh": "Přední pult",
      "location": "Místo",
      "enterCode": "Zadejte kód, který čtečka zobrazuje",
      "showCode": "Zadejte tento kód na čtečce a pak stiskněte Hotovo: {code}",
      "waiting": "Čtečka kód zatím nepřijala.",
      "next": "Další",
      "done": "Hotovo",
      "lastSeen": "Naposledy viděna {when}",
      "online": "Online",
      "offline": "Offline",
      "unpair": "Zrušit spárování",
      "viewOnly": "Párování čteček karet vyžaduje oprávnění „Nastavit platby“.",
      "title": "Čtečky karet",
      "sub": "Čtečky u vašeho pultu. Každá pokladna si vybírá čtečku ve svém nastavení.",
      "pair": "Spárovat čtečku",
      "empty": "Zatím není spárována žádná čtečka karet."
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, one {Jeden dokument čeká na aktualizaci doplňku} few {# dokumenty čekají na aktualizaci doplňku} many {# dokumentu čeká na aktualizaci doplňku} other {# dokumentů čeká na aktualizaci doplňku}}",
      "item": "{document}: {addOn} ho zatím nevytváří. Vytvoří se, jakmile bude {addOn} aktualizován."
    }
  },
  "privacy": {
    "erasedPerson": "Vymazaná osoba",
    "notice": {
      "httpsOnly": "Použijte adresu začínající na https, například https://www.example.com/privacy.",
      "loadFailed": "Nastavení soukromí se nepodařilo načíst. Zkuste to znovu.",
      "saved": "Uloženo",
      "saveFailed": "Zásady ochrany osobních údajů se neuložily. Zkuste to znovu.",
      "unset": "Vyplňte obojí: zobrazí se u každého formuláře, v chatu a v cookie liště, jakmile budou k dispozici.",
      "heading": "Zásady ochrany osobních údajů",
      "name": "Název firmy",
      "namePlaceholder": "Oficiální název vaší firmy",
      "url": "Adresa zásad ochrany osobních údajů",
      "help": "Zobrazuje se u každého formuláře, v chatu a v cookie liště.",
      "save": "Uložit",
      "dpo": "Kontakt ve věcech soukromí údajů (nepovinné)",
      "dpoPlaceholder": "soukromi@vase-firma.cz",
      "dpoHelp": "Komu lidé píší ohledně svých údajů, například váš pověřenec. Uveden v e-mailu, který nalezené osobě říká, odkud její údaje pocházejí.",
      "dpoError": "Použijte jednu e-mailovou adresu, například privacy@example.com.",
      "peopleFoundHeading": "Vaše zásady ochrany osobních údajů musí uvádět také",
      "peopleFoundSources": "{addOn} uchovává pracovní údaje lidí. Uveďte, odkud pocházejí:",
      "peopleFoundWebsite": "Vlastní web firmy",
      "peopleFoundRecipients": "A kdo dostává to, co se hledá: {hosts}"
    },
    "person": {
      "locked": "Tento server nemůže přečíst své klíče adres (jeho tajný klíč byl změněn), takže nikoho nelze najít ani vymazat. Obraťte se na toho, kdo server spravuje.",
      "staffAddress": "Tato adresa patří zdejšímu zaměstnanci. Vyhledat nebo vymazat ji může jen ten, kdo spravuje ochranu soukromí celého serveru.",
      "copyOf": "{label} (jejich kopie)",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "Historie souhlasu",
        "stopList": "Seznam „Neposílat e-maily“",
        "campaignMail": "E-maily kampaní",
        "campaignFailures": "Neúspěšná odeslání kampaní",
        "documents": "Dokumenty",
        "invoices": "Faktury",
        "payments": "Platby",
        "paymentEvents": "Zprávy platebních služeb",
        "automationRuns": "Běhy pravidel",
        "notifications": "Oznámení pro tým",
        "files": "Soubory u jejich řádků",
        "appRows": "Řádky v aplikaci",
        "answers": "Odpovědi z formulářů",
        "invitations": "Pozvánky do průzkumů",
        "answerFiles": "Soubory odeslané s odpověďmi z formulářů",
        "reviews": "Recenze"
      },
      "onList": "ano",
      "rows": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}}",
      "entries": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}",
      "group": {
        "gave": "Co vám dali",
        "agreed": "S čím souhlasili nebo o co požádali",
        "held": "Co o nich firma uchovává"
      },
      "notAddress": "To není e-mailová adresa. Zadejte adresu jako jmeno@firma.cz.",
      "findFailed": "Hledání se nedokončilo. Zkuste to znovu.",
      "downloadQueued": "Stažení se připravuje. Až bude hotové, objeví se v části Stažení.",
      "downloadFailed": "O stažení se nepodařilo požádat. Zkuste to znovu.",
      "q": "E-mailová adresa",
      "find": "Najít",
      "done": "Vymazáno. Uloženo v auditním logu.",
      "filesFailed": "{count, plural, one {# soubor se nepodařilo smazat z úložiště. Vymažte znovu a zkuste to ještě jednou.} few {# soubory se nepodařilo smazat z úložiště. Vymažte znovu a zkuste to ještě jednou.} many {# souboru se nepodařilo smazat z úložiště. Vymažte znovu a zkuste to ještě jednou.} other {# souborů se nepodařilo smazat z úložiště. Vymažte znovu a zkuste to ještě jednou.}}",
      "none": "K této adrese tu nic není.",
      "noneSub": "Zkontrolujte pravopis nebo zkuste jinou adresu, kterou tato osoba používala.",
      "audit": "Otevřít auditní log",
      "nameAt": "{name} · {company}",
      "openLabel": "Otevřít {what}",
      "open": "Otevřít",
      "download": "Stáhnout vše",
      "downloadSub": "Soubor .zip se soubory JSON a CSV.",
      "erase": "Vymazat…",
      "answers": "{count, plural, one {# odpověď} few {# odpovědi} many {# odpovědi} other {# odpovědí}}",
      "invitations": "{count, plural, one {# pozvánka} few {# pozvánky} many {# pozvánky} other {# pozvánek}}",
      "files": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}",
      "chats": "{count, plural, one {# konverzace} few {# konverzace} many {# konverzace} other {# konverzací}}",
      "chatMessages": "{count, plural, one {# zpráva} few {# zprávy} many {# zprávy} other {# zpráv}}",
      "reviews": "{count, plural, one {# recenze} few {# recenze} many {# recenze} other {# recenzí}}"
    },
    "erase": {
      "goes": {
        "people": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}} v {label}",
        "copy": "{count, plural, one {# kopie} few {# kopie} many {# kopie} other {# kopií}} v {label}",
        "outbox": "{count, plural, one {# e-mail} few {# e-maily} many {# e-mailu} other {# e-mailů}} v {label}",
        "consent": "{count, plural, one {# záznam souhlasu} few {# záznamy souhlasu} many {# záznamu souhlasu} other {# záznamů souhlasu}}",
        "campaignMail": "{count, plural, one {# e-mail kampaně} few {# e-maily kampaní} many {# e-mailu kampaní} other {# e-mailů kampaní}}",
        "files": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}",
        "answers": "{count, plural, one {# odpověď z formuláře} few {# odpovědi z formulářů} many {# odpovědi z formulářů} other {# odpovědí z formulářů}} v {label}",
        "invitations": "{count, plural, one {# pozvánka do průzkumu} few {# pozvánky do průzkumu} many {# pozvánky do průzkumu} other {# pozvánek do průzkumu}} v {label}, uchováno bez adresy",
        "answerFiles": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}} z odpovědí na formuláře v {label}",
        "chats": "{count, plural, one {# konverzace v chatu} few {# konverzace v chatu} many {# konverzace v chatu} other {# konverzací v chatu}} v {label}, i se zprávami",
        "foundPeople": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}} o tom, kde byli nalezeni, v {label}, s e-maily, které jim to sdělily",
        "reviews": "{count, plural, one {# recenze} few {# recenze} many {# recenze} other {# recenzí}} v {label}, ponechané bez jména"
      },
      "stays": {
        "forGood": "Uchováno natrvalo.",
        "days": "{count, plural, one {Uchováno # den.} few {Uchováno # dny.} many {Uchováno # dne.} other {Uchováno # dní.}}",
        "doNotEmail": "Jejich adresa zůstane na seznamu „Neposílat e-maily“ jako kód, aby jim už nikdy nepřišel e-mail.",
        "lawHealth": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}} v {label}, protože to vyžaduje zdravotnické právo.",
        "lawContract": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}} v {label}, protože to vyžaduje smlouva.",
        "lawSafety": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}} v {label}, protože to vyžadují bezpečnostní předpisy.",
        "lawTax": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}} v {label}, protože to vyžaduje daňové právo.",
        "documents": "{count, plural, one {# dokument, jak byl odeslán.} few {# dokumenty, jak byly odeslány.} many {# dokumentu, jak byl odeslán.} other {# dokumentů, jak byly odeslány.}}",
        "invoices": "{count, plural, one {# faktura, protože to vyžaduje daňové právo.} few {# faktury, protože to vyžaduje daňové právo.} many {# faktury, protože to vyžaduje daňové právo.} other {# faktur, protože to vyžaduje daňové právo.}}",
        "payments": "{count, plural, one {# záznam o platbě.} few {# záznamy o platbách.} many {# záznamu o platbách.} other {# záznamů o platbách.}}",
        "paymentEvents": "{count, plural, one {# zpráva od platební služby.} few {# zprávy od platebních služeb.} many {# zprávy od platebních služeb.} other {# zpráv od platebních služeb.}}",
        "automationRuns": "{count, plural, one {# běh pravidla v historii pravidel.} few {# běhy pravidel v historii pravidel.} many {# běhu pravidel v historii pravidel.} other {# běhů pravidel v historii pravidel.}}",
        "notifications": "{count, plural, one {# oznámení pro tým.} few {# oznámení pro tým.} many {# oznámení pro tým.} other {# oznámení pro tým.}}",
        "campaignFailures": "{count, plural, one {# neúspěšné odeslání kampaně, uchované s protokolem odesílání kampaně.} few {# neúspěšná odeslání kampaní, uchovaná s protokolem odesílání kampaně.} many {# neúspěšného odeslání kampaní, uchovaného s protokolem odesílání kampaně.} other {# neúspěšných odeslání kampaní, uchovaných s protokolem odesílání kampaně.}}",
        "exports": "Exporty dat, které tým udělal z tabulky, je mohou obsahovat, dokud každý nevyprší."
      },
      "mismatch": "To není stejná adresa. Zadejte ji znovu.",
      "failed": "Vymazání se nedokončilo. Vymažte znovu a dokončete ho: co už je hotové, zůstane hotové.",
      "title": "Vymazat vše o této osobě?",
      "cancel": "Zrušit",
      "previewFailed": "Nepodařilo se zjistit, co by vymazání udělalo. Zavřete to a zkuste znovu.",
      "loading": "Zjišťuje se, co zmizí…",
      "goesLabel": "Co zmizí",
      "nothingGoes": "Nic v tabulkách aplikací ani v poště: jen to, co je uvedeno v části Co zůstane.",
      "staysLabel": "Co zůstane",
      "leftLabel": "Ponecháno beze změny",
      "leftSub": "Tyto sloupce nelze vyprázdnit, jejich obsah zůstane:",
      "leftRows": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}}",
      "confirm": "Pro potvrzení zadejte adresu",
      "eraseForGood": "Vymazat natrvalo"
    },
    "title": "Soukromí a veřejné stránky",
    "tab": {
      "notice": "Zásady ochrany osobních údajů",
      "person": "Údaje osoby",
      "keeping": "Jak dlouho co uchováváme"
    },
    "keeping": {
      "consentHistory": "Historie souhlasu",
      "untilErased": "Uchováno, dokud osoba není vymazána",
      "consentWhy": "Uchováno, protože dokládá, s čím osoba souhlasila nebo o co požádala",
      "doNotEmail": "Seznam „Neposílat e-maily“",
      "forGood": "Uchováno natrvalo",
      "doNotEmailWhy": "Po vymazání osoby uchováno jako kód, aby jí už nikdy nepřišel e-mail",
      "loadFailed": "Nepodařilo se načíst, jak dlouho se co uchovává. Zkuste to znovu.",
      "heading": "Jak dlouho co uchováváme",
      "sub": "Potom se každá položka vymaže.",
      "what": "Co",
      "keptFor": "Uchováno",
      "answers": "Odpovědi z formulářů — {addOn}",
      "answersMonths": "{count, plural, one {Uchováno # měsíc} few {Uchováno # měsíce} many {Uchováno # měsíce} other {Uchováno # měsíců}}",
      "answersUntilRemoved": "Uchováno, dokud je někdo neodstraní",
      "answersWhy": "Nastaveno v nastavení doplňku {addOn}. Starší odpovědi se mažou každou noc.",
      "chatConversations": "Konverzace v chatu — {addOn}",
      "chatMonths": "{count, plural, one {Uchováno # měsíc} few {Uchováno # měsíce} many {Uchováno # měsíce} other {Uchováno # měsíců}}",
      "chatUntilRemoved": "Uchováno, dokud je někdo neodstraní",
      "chatWhy": "Nastaveno v nastavení doplňku {addOn}. Starší konverzace se mažou každou noc i se zprávami.",
      "views": "Počty zobrazení",
      "viewsWhy": "Zobrazení vašich vstupních stránek a formulářů po dnech. Starší dny se mažou každou noc.",
      "visits": "Stránky, které návštěvník viděl",
      "visitsWhy": "Při počítání po návštěvnících stránky, které jeden návštěvník viděl. Starší návštěvy se mažou každou noc a všechny s osobou.",
      "viewsMonths": "{count, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}",
      "viewsKeptFor": "Uchováno: {what}",
      "viewsSave": "Uložit",
      "viewsSaved": "Uloženo",
      "viewsSaveFailed": "Doba uchování se neuložila. Zkuste to znovu.",
      "foundPeople": "Nalezení lidé — {addOn}",
      "foundPeopleYears": "{count, plural, one {Uchováno # rok} few {Uchováno # roky} many {Uchováno # roku} other {Uchováno # let}}",
      "foundPeopleWhy": "Nastaveno v nastavení doplňku {addOn}, od chvíle nalezení nebo od chvíle, kdy naposledy napsali. Kdo se do svého termínu nedozvěděl, odkud jeho údaje pocházejí, je pak smazán."
    },
    "downloads": {
      "processing": "Připravuje se…",
      "ready": "Připraveno",
      "failed": "Nezdařilo se",
      "expired": "Vypršelo",
      "heading": "Stažení",
      "sub": "Stáhnout je můžete jen vy. Každé se smaže, když vyprší.",
      "asked": "Vyžádáno {when}",
      "until": "Do {when}",
      "getLabel": "Stáhnout soubor vyžádaný {when}",
      "get": "Stáhnout"
    },
    "hub": {
      "heading": "Soukromí a veřejné stránky",
      "body": "Vaše zásady ochrany osobních údajů, údaje jedné osoby a jak dlouho se co uchovává.",
      "cta": "Otevřít soukromí"
    },
    "websites": {
      "tab": "Vaše weby",
      "listHeading": "Weby, které smějí zobrazovat vaše formuláře a chat",
      "addedBy": "Přidal(a) {name} · {date}",
      "addedOn": "Přidáno {date}",
      "remove": "Odebrat",
      "removeLabel": "Odebrat {url}",
      "removed": "{url} odebrán",
      "removeFailed": "{url} se nepodařilo odebrat. Zkuste to znovu.",
      "none": "Zatím žádné. Formulář se na jiném webu zobrazí, až když je ten web na tomto seznamu.",
      "addLabel": "Přidat web",
      "addHelp": "Jeden web na řádek, začínající https://.",
      "add": "Přidat",
      "added": "Přidáno",
      "addFailed": "Weby se nepodařilo přidat. Zkuste to znovu.",
      "line": {
        "onePerLine": "Jeden web na řádek, bez *",
        "https": "Použijte https://",
        "address": "Nejde o adresu webu",
        "path": "Jen adresa, bez cesty",
        "self": "To je adresa tohoto serveru",
        "listed": "Už je na seznamu",
        "ok": "Připraveno k přidání"
      },
      "tooMany": "Seznam pojme nejvýš {max} webů. Nejdřív jeden odeberte.",
      "note": "Web ze seznamu může zobrazit vaše formuláře a chat v rámečku. K vašim datům nikdy přístup nemá.",
      "embedHeading": "Dejte to na svůj web",
      "copy": "Kopírovat",
      "copied": "Zkopírováno",
      "copyLabel": "Kopírovat řádek zavaděče",
      "embedLine": "Pak přidejte formulář nebo chat tam, kde ho chcete mít. Každý formulář má svůj řádek na kartě Sdílet.",
      "loadFailed": "Weby se nepodařilo načíst. Zkuste to znovu.",
      "reach": {
        "heading": "Dostanou se návštěvníci na vaše veřejné stránky?",
        "checked": "Zkontrolováno {when}",
        "ok": "Návštěvníci se dostanou na {origin}",
        "badge": {
          "reachable": "Dostupný",
          "proxy": "Nastavení proxy",
          "noAddress": "Žádná adresa"
        },
        "proxy": "Tento server je za proxy, která skrývá adresy návštěvníků, takže limity formulářů nemohou fungovat. Nastavte {setting}.",
        "ask": "Požádejte toho, kdo tento server spravuje, ať to nastaví a server restartuje.",
        "noAddress": "Tento server nemá veřejnou adresu https. Formuláře, chat a odkazy pro odhlášení ji potřebují.",
        "address": "Veřejná adresa tohoto serveru:",
        "notSet": "(nenastaveno)",
        "setIt": "Nastavit",
        "checkAgain": "Zkontrolovat znovu",
        "loadFailed": "Nepodařilo se ověřit, zda se návštěvníci dostanou na tento server. Zkuste to znovu."
      }
    },
    "reach": {
      "proxyUnchecked": "Pokud návštěvníci přistupují k tomuto serveru přes proxy nebo nástroj pro vyrovnávání zátěže, uvidí „není k dispozici“, dokud serveru neřeknete, aby mu důvěřoval. Návod vašeho poskytovatele hostingu popisuje jak."
    },
    "counting": {
      "tab": "Počítání návštěvníků",
      "loadFailed": "Počítání návštěvníků se nepodařilo načíst. Zkuste to znovu.",
      "heading": "Jak se návštěvníci počítají",
      "sub": "Na vašich vstupních stránkách a formulářích. Chat se nepočítá.",
      "offTitle": "Vypnuto",
      "offDesc": "Nic se nepočítá.",
      "countsTitle": "Jen počty",
      "countsDesc": "Kolikrát byla každá stránka a každý krok zobrazen. Žádné cookie, žádný banner. Jsou to zobrazení, ne lidé; známí boti se nezapočítávají.",
      "visitorTitle": "Po návštěvnících",
      "visitorDesc": "Pamatuje si, které vaše stránky jeden návštěvník viděl, a přiřadí je k němu, když pošle formulář. Nejdřív se zeptá bannerem; než řekne ano, nic se neuchová.",
      "default": "Výchozí",
      "needsNotice": "Nejdřív nastavte zásady ochrany osobních údajů: banner na ně odkazuje.",
      "setNotice": "Nastavit zásady ochrany osobních údajů",
      "since": "Počítání začalo {date}.",
      "offNow": "Počítání je vypnuté. Co bylo spočítáno, zůstane, dokud neuplyne jeho doba.",
      "keptCounts": "Uchováno: počty zobrazení {counts, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}.",
      "keptVisitor": "Uchováno: počty zobrazení {counts, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}; stránky jednoho návštěvníka {visits, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}; smazáno s osobou.",
      "bannerHeading": "Banner",
      "bannerSub": "Zobrazí se na vašich vstupních stránkách a stránkách formulářů dřív, než se o návštěvníkovi cokoli uchová.",
      "languageButton": "Jazyk: {name}",
      "languages": "Jazykové verze",
      "editingNow": "Právě upravujete",
      "ownWords": "Váš text",
      "defaultWords": "Výchozí text",
      "fieldTitle": "Nadpis",
      "fieldMessage": "Zpráva",
      "fieldYes": "Tlačítko Ano",
      "fieldNo": "Tlačítko Ne",
      "equal": "Obě tlačítka vypadají stejně, takže říct ne je stejně snadné jako říct ano.",
      "preview": "Náhled",
      "previewLabel": "Náhled banneru",
      "previewTag": "stránka formuláře",
      "privacyNotice": "Zásady ochrany osobních údajů",
      "save": "Uložit",
      "saved": "Uloženo",
      "saveFailed": "Nepodařilo se to uložit. Zkuste to znovu.",
      "cancel": "Zrušit",
      "downTitle": "Přestat počítat po návštěvnících?",
      "downBody": "{count, plural, one {Tím se teď smaže historie stránek # návštěvníka.} few {Tím se teď smaže historie stránek # návštěvníků.} many {Tím se teď smaže historie stránek # návštěvníka.} other {Tím se teď smaže historie stránek # návštěvníků.}}",
      "downConfirm": "Smazat a uložit",
      "downDone": "{count, plural, one {Uloženo. Historie stránek # návštěvníka byla smazána.} few {Uloženo. Historie stránek # návštěvníků byla smazána.} many {Uloženo. Historie stránek # návštěvníka byla smazána.} other {Uloženo. Historie stránek # návštěvníků byla smazána.}}"
    },
    "sources": {
      "visits": "Stránky, které viděli",
      "visitsCount": "{count, plural, one {# návštěva stránky} few {# návštěvy stránek} many {# návštěvy stránky} other {# návštěv stránek}}",
      "visitsGoes": "{count, plural, one {# návštěva stránky} few {# návštěvy stránek} many {# návštěvy stránky} other {# návštěv stránek}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "Jiná služba",
      "signingKey": "Podpisový klíč",
      "signingKeyPaste": "Vložte podpisový klíč ze služby {service}",
      "signingKeySaved": "Podpisový klíč uložen.",
      "verificationKey": "Ověřovací klíč",
      "verificationKeyPaste": "Vložte ověřovací klíč ze služby {service}",
      "verificationKeySaved": "Ověřovací klíč uložen.",
      "topicArn": "ARN tématu",
      "topicArnPaste": "Vložte ARN tématu ze služby {service}",
      "topicArnSaved": "ARN tématu uloženo.",
      "setOn": "Nastaveno {date}",
      "failed": "Neuloženo. Zkuste to znovu.",
      "invalid": "Neuloženo. Zkontrolujte, co jste vložili, a zkuste to znovu.",
      "replace": "Nahradit",
      "copyThese": "Zkopírujte je do {service}",
      "user": "Uživatelské jméno",
      "copyUser": "Zkopírovat uživatelské jméno",
      "password": "Heslo",
      "copyPassword": "Zkopírovat heslo",
      "shownOnce": "Zobrazeno jen teď. „Nahradit“ vytvoří nové a tyto zneplatní.",
      "save": "Uložit",
      "title": "Nedoručitelné e-maily a hlášení spamu",
      "body": "Vaše poštovní služba dá Adminiu vědět, když se e-mail vrátí nebo je označen jako spam, a tato adresa se přidá na seznam „Neposílat e-maily“.",
      "service": "Vaše poštovní služba",
      "otherNote": "E-maily odmítnuté při odesílání se zachytí i tak. Ostatní nedoručitelné adresy přidejte ručně na seznam „Neposílat e-maily“.",
      "paste": "Vložte tuto adresu do {service}",
      "noOrigin": "Nejprve nastavte adresu v odkazech v e-mailech: vaše poštovní služba ji potřebuje, aby se k tomuto serveru dostala.",
      "setOrigin": "Nastavit adresu",
      "copyAddress": "Zkopírovat adresu",
      "nothingYet": "Zatím nic nedorazilo",
      "lastNotice": "Poslední hlášení {ago}"
    },
    "copied": "Zkopírováno do schránky.",
    "dne": {
      "why": {
        "link": "Odhlášeno odkazem",
        "spam": "Označeno jako spam",
        "bounce": "Nedoručitelné",
        "hand": "Přidáno ručně",
        "relayUnsubscribe": "Odhlášeno přes poštovní službu",
        "oldMark": "Odhlášeno před zavedením záznamů",
        "leadFinder": "Námitka přes Lead finder",
        "erased": "Vymazáno na žádost"
      },
      "addedBy": "Přidal(a) {name}",
      "leadFinder": "Lead finder",
      "add": "Přidat adresy",
      "title": "Seznam „Neposílat e-maily“",
      "loadFailed": "Seznam se nepodařilo načíst. Zkuste to znovu.",
      "empty": "Na seznamu zatím nikdo není.",
      "search": "Hledat adresy",
      "whyLabel": "Důvod",
      "whyAny": "Důvod: jakýkoli",
      "count": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}",
      "col": {
        "address": "Adresa",
        "why": "Důvod",
        "when": "Kdy",
        "from": "Odkud",
        "actions": "Akce"
      },
      "noMatch": "Žádný záznam neodpovídá.",
      "erased": "Vymazaná osoba — ponechána, aby už nikdy nedostala e-mail",
      "remove": "Odebrat",
      "more": "Zobrazit další",
      "added": "{added, plural, one {Přidána # adresa} few {Přidány # adresy} many {Přidáno # adresy} other {Přidáno # adres}}",
      "notAddresses": "Nejsou to adresy, vynecháno: {list}",
      "already": "{count, plural, one {# už na seznamu byla} few {# už na seznamu byly} many {# už na seznamu bylo} other {# už na seznamu bylo}}",
      "removed": "{address} už na seznamu není.",
      "addFailed": "Adresy nebyly přidány. Zkuste to znovu.",
      "addresses": "Adresy",
      "onePerLine": "Jedna adresa na řádek",
      "removeFailed": "Adresa nebyla odebrána. Zkuste to znovu.",
      "removeTitle": "Odebrat ze seznamu?",
      "removeBody": "Marketingové e-maily znovu dostane, jen pokud znovu souhlasí."
    },
    "close": "Zavřít",
    "cancel": "Zrušit",
    "dkim": {
      "makeFailed": "Klíč se nepodařilo vytvořit. Zkuste to znovu.",
      "checking": "Kontroluje se {domain} v DNS…",
      "checkAgain": "Zkontrolovat znovu",
      "label": "Podepisovat marketingové e-maily (DKIM)",
      "unusable": "Tento klíč na tomto serveru už nefunguje. Vytvořte nový a zveřejněte jeho záznam.",
      "make": "Vytvořit klíč",
      "copy": "Zkopírovat záznam DNS",
      "found": "Nalezeno v DNS",
      "notFound": "Zatím nenalezeno — DNS může trvat hodinu"
    },
    "postal": {
      "label": "Poštovní adresa",
      "sub": "Povinné pro marketingové e-maily.",
      "error": "Nejvýše 300 znaků."
    },
    "replyTo": {
      "label": "Odpovědi na marketingové e-maily chodí na",
      "error": "Zadejte jednu e-mailovou adresu, například hello@example.com."
    },
    "dns": {
      "unchecked": "DNS se nepodařilo dotázat",
      "asking": "Dotazuje se DNS…"
    },
    "heading": "Marketingové e-maily",
    "freeMail": "Nelze posílat marketingové e-maily: použijte vlastní doménu.",
    "dmarc": {
      "label": "DMARC",
      "found": "Nalezeno:",
      "notFound": "Nenalezeno",
      "howTo": "Jak přidat záznam DMARC"
    },
    "sheet": {
      "titlePlain": "Nastavení e-mailu",
      "refused": "Nastavení e-mailu této tabulky nemůžete měnit.",
      "loadFailed": "Nastavení se nepodařilo načíst. Zkuste to znovu.",
      "saved": "Nastavení e-mailu uloženo.",
      "saveFailed": "Nastavení nebylo uloženo. Zkuste to znovu.",
      "title": "Nastavení e-mailu pro {table}",
      "subtitle": "{table} — {app}",
      "canEmail": "Lze oslovit e-mailem z kampaní",
      "emailColumn": "Sloupec e-mailu",
      "nameColumn": "Sloupec jména",
      "existingHeading": "Stávající zákazníci",
      "existing": "Stávající zákazníci mohou dostávat marketingové e-maily, aniž by zaškrtli políčko",
      "existingBody": "Ve Spojeném království, v EU a v Kanadě (po dva roky od nákupu) smíte psát svým zákazníkům o podobných věcech, pokud jste jim při získání adresy a v každém e-mailu nabídli možnost odmítnout. Neplatí to všude:",
      "guide": "podívejte se do průvodce",
      "customer": "Kdo se počítá jako zákazník",
      "tick": "Při získání adresy jsem nabídl(a) možnost odmítnout",
      "save": "Uložit"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "Adresa",
        "detail": "Podrobnosti",
        "person": "Osoba",
        "state": "Stav",
        "time": "Čas"
      },
      "csv": "Stáhnout CSV",
      "detail": {
        "afterSending": "Po odeslání",
        "otherService": "vaše e-mailová služba",
        "reportedBy": "Nahlásila služba {service}",
        "willRetry": "{reason} — zkusí se znovu"
      },
      "empty": "V tomto stavu nikdo není.",
      "filter": {
        "all": "Vše",
        "bounced": "Nedoručitelné",
        "failed": "Selhalo",
        "sent": "Odesláno",
        "skipped": "Přeskočeno",
        "spam": "Označeno jako spam",
        "unsubscribed": "Odhlášeno",
        "waiting": "Čeká",
        "notSent": "Neodesláno"
      },
      "filterLabel": "Filtrovat podle stavu",
      "loadFailed": "Protokol odesílání se nepodařilo načíst. Zkuste to znovu.",
      "more": "Zobrazit další",
      "runOf": "Odesláno {when}",
      "search": "Hledat osoby nebo adresy",
      "state": {
        "bounced": "Nedoručitelné",
        "failed": "Selhalo",
        "sent": "Odesláno",
        "skippedAddressChanged": "Přeskočeno — adresa se změnila",
        "skippedErased": "Přeskočeno — vymazáno na žádost",
        "skippedList": "Přeskočeno — seznam „Neposílat e-maily“",
        "skippedMailOff": "Přeskočeno — vypnuté e-maily z kampaní",
        "skippedNotAgreed": "Přeskočeno — nesouhlasil(a)",
        "skippedNotMarked": "Přeskočeno — nebyla nabídnuta možnost odmítnout",
        "skippedOutOfReach": "Přeskočeno — už není v dosahu",
        "skippedNotTold": "Přeskočeno — nalezená osoba, zatím nebyla informována",
        "skippedReserved": "Přeskočeno — testovací adresa",
        "skippedReview": "Přeskočeno — čeká na kontrolu",
        "skippedSample": "Přeskočeno — ukázkový řádek",
        "spam": "Označeno jako spam",
        "unsubscribed": "Odhlášeno",
        "waiting": "Čeká",
        "notSent": "Neodesláno — odesílání bylo zastaveno"
      },
      "summary": {
        "bounced": "Nedoručitelné",
        "failed": "Selhalo",
        "sent": "Odesláno",
        "skipped": "Přeskočeno",
        "spam": "Označeno jako spam",
        "unsubscribed": "Odhlášeno",
        "waiting": "Čeká",
        "notSent": "Neodesláno"
      },
      "tab": "Protokol odesílání",
      "tabEdit": "Upravit",
      "tabs": "Kampaň",
      "whichSend": "Které odeslání"
    },
    "send": {
      "allRows": "Celá tabulka {table}",
      "anHour": "za hodinu",
      "atMost": "Nejvýše",
      "breakdown": {
        "awaitingReview": "zaškrtnuto před vedením záznamů — čeká na kontrolu",
        "consent": "smí dostat e-mail pro účel {purpose}",
        "doNotEmail": "na seznamu „Neposílat e-maily“ — přeskočeno",
        "existing": "stávající zákazníci",
        "noAddress": "bez adresy — přeskočeno",
        "notAgreed": "nesouhlasili — přeskočeno",
        "notMarked": "zákazníci, kterým nebyla nabídnuta možnost odmítnout — přeskočeno",
        "reserved": "testovací adresy — přeskočeno",
        "sample": "ukázkové řádky — přeskočeno",
        "title": "Rozpis"
      },
      "clicks": "Počítat kliknutí na odkazy",
      "clicksHint": "Každý odkaz vede nejprve přes tento server, aby protokol odesílání ukázal, kdo klikl. Vypnuto, dokud to nezapnete.",
      "count": "{count, plural, one {# příjemce} few {# příjemci} many {# příjemce} other {# příjemců}} · {skipped} přeskočeno",
      "estimate": "Asi {hours, plural, one {# hodina} few {# hodiny} many {# hodiny} other {# hodin}} pro {count, plural, one {# osobu} few {# osoby} many {# osoby} other {# osob}}.",
      "existing": "I stávající zákazníci, kteří nezaškrtli",
      "existingByOther": "Tam, kde to zákon dovoluje. {name} to pro {table} zapnul(a) {date}.",
      "existingByYou": "Tam, kde to zákon dovoluje. Zapnuli jste to pro {table} {date}.",
      "existingSub": "Tam, kde to zákon dovoluje.",
      "fast": "Tak rychle, jak to váš poštovní server dovolí",
      "fix": {
        "addAddress": "Přidat adresu",
        "changeSender": "Změnit odesílatele",
        "checkAgain": "Zkontrolovat znovu",
        "howToAdd": "Jak ho přidat",
        "makeKey": "Vytvořit klíč",
        "setAddress": "Nastavit adresu"
      },
      "footer": {
        "business": "vaše firma",
        "locked": "Přidává se do každého marketingového e-mailu. Nelze je odebrat.",
        "noPostal": "Vaše poštovní adresa (zatím nenastavena: marketingové e-maily na ni čekají)",
        "newsletter": "Odhlásit odběr newsletteru {business}"
      },
      "marketingLine": "Toto je marketingový e-mail. Každá kopie nese odkaz na odhlášení a seznam „Neposílat e-maily“ se vždy přeskočí.",
      "only": "Jen tyto",
      "perHour": "E-mailů za hodinu",
      "purpose": {
        "newsletter": "Newsletter",
        "surveys": "Průzkumy"
      },
      "refusal": {
        "dnsUnchecked": "DNS domény {domain} se nepodařilo dotázat, takže její záznam DMARC nešlo ověřit. Zkuste to za chvíli znovu.",
        "freeMail": "{address} nemůže posílat marketingové e-maily. Použijte adresu na vlastní doméně.",
        "noDmarc": "{domain} zatím nemá záznam DMARC, takže marketingové e-maily zatím nemohou odejít.",
        "noPostalAddress": "Nejprve přidejte k odesílateli svou poštovní adresu. Zákon v mnoha zemích ji vyžaduje v každém marketingovém e-mailu.",
        "noPublicAddress": "Tento server nemá veřejnou adresu, takže odkazy na odhlášení by nefungovaly.",
        "notAligned": "{domain} zatím nemá v DNS žádný váš podpisový klíč (DKIM), takže marketingové e-maily zatím nemohou odejít.",
        "yourDomain": "Vaše doména",
        "yourSender": "Váš odesílatel"
      },
      "refused": {
        "cannotRead": "Tabulku {table} už nemůžete číst, takže do ní nemůžete posílat.",
        "cannotSend": "Už nesmíte posílat kampaně.",
        "existingOff": "Stávající zákazníci nejsou pro {table} zapnutí.",
        "hidden": "Vaše role nezobrazuje adresy v tabulce {table}, takže do ní nemůžete posílat.",
        "masked": "Adresy v tabulce {table} vidíte maskované, takže do ní nemůžete posílat.",
        "notPeople": "Tabulku {table} nelze oslovit e-mailem z kampaní.",
        "viewGone": "Toto zobrazení už neexistuje. Vyberte jiné.",
        "viewHiddenColumn": "Toto zobrazení filtruje podle sloupce, který vaše role nevidí. Vyberte jiné.",
        "viewSearch": "Toto zobrazení obsahuje hledání, takže by oslovilo více lidí, než ukazuje. Vyberte jiné."
      },
      "review": {
        "back": "Zpět na „Odeslat kampaň“",
        "card": "{count, plural, one {# osoba říká} few {# osoby říkají} many {# osoby říká} other {# osob říká}} ano, ale zaškrtnutí proběhlo před vedením záznamů. Potvrdit je před odesláním?",
        "confirm": "Potvrdit",
        "confirmed": "Potvrzeno",
        "count": "{confirmed} potvrzeno · {left} vynecháno · {open} k rozhodnutí",
        "done": "Hotovo",
        "failed": "Ne všechny odpovědi se uložily. Zkuste to znovu.",
        "forbidden": "Tabulku {table} nemůžete měnit, takže za její lidi nemůžete odpovídat.",
        "leaveOut": "Vynechat",
        "leftOut": "Vynecháno",
        "listLabel": "Lidé ke kontrole",
        "loadFailed": "Seznam se nepodařilo načíst. Zkuste to znovu.",
        "more": "Prvních {shown} z {total}: odpovězte za ně a pak přijdou další.",
        "open": "Zkontrolovat {count}",
        "ticked": "Zaškrtnuto před vedením záznamů",
        "tickedBy": "Zaškrtl(a) {name}",
        "tickedByOn": "Zaškrtl(a) {name} · {date}",
        "tickedOn": "Zaškrtnuto {date}",
        "title": "Zkontrolovat {count}",
        "undo": "Zpět"
      },
      "run": {
        "frozen": "Změny, které teď uděláte, platí pro příští odeslání, ne pro toto.",
        "keep": "Pokračovat v odesílání",
        "of": "{done} z {total}",
        "pause": "Pozastavit odesílání",
        "pauseFailed": "Odesílání se nepodařilo pozastavit. Zkuste to znovu.",
        "paused": "Pozastaveno",
        "resume": "Pokračovat v odesílání",
        "resumeFailed": "V odesílání se nepodařilo pokračovat. Zkuste to znovu.",
        "sending": "Odesílá se",
        "stop": "Zastavit odesílání",
        "stopBody": "{count, plural, one {# osoba ho nedostane} few {# osoby ho nedostanou} many {# osoby ho nedostane} other {# osob ho nedostane}}. Zastavené odesílání nelze znovu spustit.",
        "stopFailed": "Odesílání se nepodařilo zastavit. Zkuste to znovu.",
        "stopTitle": "Zastavit nadobro?",
        "stopped": "Zastaveno. {count, plural, one {# osoba ho nedostane} few {# osoby ho nedostanou} many {# osoby ho nedostane} other {# osob ho nedostane}}.",
        "stoppedOther": "Poslední odeslání skončilo předčasně: osoba, která ho odeslala, už možná nesmí do této tabulky posílat.",
        "stoppedRefused": "Poslední odeslání se zastavilo: {reason}"
      },
      "scheduledCapped": "{name} odejde {day} v {time}, nejvýše {rate} za hodinu.",
      "settingsFor": "Nastavení e-mailu pro {table}",
      "speed": "Rychlost odesílání",
      "switchedOff": "Vypnuto",
      "switchedOffItem": "{table}: otevřít nastavení e-mailu",
      "table": "Tabulka",
      "tableName": "{table} — {app}",
      "tablePeople": "Lidé v tabulce",
      "why": "Proč píšete",
      "withRecord": "Odeslat {count} se záznamem",
      "dialog": {
        "cancelFailed": "Nepodařilo se zrušit",
        "cancelSchedule": "Zrušit načasování",
        "cancelled": "Načasování zrušeno",
        "chipScheduled": "Načasováno · {when}",
        "count": "{total, plural, one {# příjemce} few {# příjemci} many {# příjemce} other {# příjemců}}",
        "countFailed": "Příjemce se nepodařilo spočítat",
        "counting": "Počítají se příjemci…",
        "done": "Hotovo",
        "failed": "Kampaň se nepodařilo odeslat.",
        "note": "Proměnné se vyplní u každého příjemce — z {token} se stane jméno dané osoby.",
        "now": "Teď",
        "pastTime": "Zvolte čas v budoucnosti.",
        "rolesHint": "Všichni, nebo jen držitelé vybraných rolí.",
        "schedule": "Načasovat",
        "scheduleAction": "Načasovat kampaň",
        "scheduleAt": "Odeslat v",
        "scheduledBody": "{name} odejde {when}.",
        "scheduledTitle": "Kampaň načasována!",
        "send": "Odeslat kampaň",
        "sendTo": "Odeslat na",
        "sending": "Odesílá se…",
        "sentBody": "{name} je na cestě k {count, plural, one {# příjemci} few {# příjemcům} many {# příjemce} other {# příjemcům}}.",
        "sentTitle": "Kampaň odeslána!",
        "title": "Odeslat kampaň",
        "unfilled": "Nic nevyplní {names}: každý příjemce by to dostal tak, jak je to napsáno. Dejte tomu v editoru náhradní text, nebo to odstraňte.",
        "when": "Kdy",
        "workspaceUsers": "Uživatelé tohoto serveru"
      }
    }
  },
  "workspaceSender": {
    "title": "Odesílatel pro {workspace}",
    "subtitle": "E-maily o záznamech v databázích tohoto pracovního prostoru se odesílají od tohoto odesílatele.",
    "close": "Zavřít",
    "loading": "Načítání",
    "accepted": {
      "title": "Adresy, ze kterých tento server může odesílat",
      "domains": "Libovolná adresa na:",
      "addresses": "Nebo přesně:"
    },
    "noMail": {
      "title": "Tento server zatím nemá odesílatele",
      "body": "Nejdříve nastavte e-mail v Nastavení. Do té doby nemůže mít pracovní prostor vlastního odesílatele.",
      "action": "Otevřít nastavení e-mailu"
    },
    "name": {
      "label": "Jméno odesílatele",
      "helper": "Od koho e-mail podle záhlaví přichází, například Kiln Street Pottery."
    },
    "from": {
      "label": "Adresa odesílatele",
      "helper": "Adresa na jednom z výše uvedených míst."
    },
    "replyTo": {
      "label": "Adresa pro odpovědi",
      "helper": "Kam chodí odpovědi. Ponechte prázdné pro adresu odesílatele."
    },
    "postal": {
      "label": "Poštovní adresa",
      "helper": "Tiskne se v patičce marketingových e-mailů tohoto pracovního prostoru. Ponechte prázdné pro adresu serveru."
    },
    "sharedList": "Seznam adres, kterým se nemá psát, patří celému serveru: kdo se odhlásí u jedné firmy, nedostane marketingové e-maily od žádné firmy na tomto serveru.",
    "refusal": {
      "notSendingDomain": "Tento server může odesílat jen z {accepted}. Použijte adresu odtamtud.",
      "noMail": "Tento server zatím nemá odesílatele. Nejdříve nastavte e-mail v Nastavení.",
      "notAnAddress": "Zadejte jednu e-mailovou adresu, například hello@example.com."
    },
    "failed": "Odesílatele se nepodařilo uložit. Zkuste to znovu.",
    "footer": {
      "own": "Jeho e-maily odcházejí z {from}.",
      "server": "Dokud není uložena adresa odesílatele, jeho e-maily odcházejí od odesílatele serveru."
    },
    "clear": "Použít odesílatele serveru",
    "cancel": "Zrušit",
    "save": "Uložit odesílatele",
    "docsLink": "Kterého odesílatele e-mail použije"
  },
  "saveApp": {
    "step": {
      "database": "Databáze",
      "include": "Co zahrnout",
      "about": "O aplikaci",
      "check": "Kontrola",
      "download": "Stažení"
    },
    "progress": "Průběh ukládání jako aplikace",
    "loading": "Čtení databáze…",
    "footerStep": "Krok {n} z {total}",
    "footerStepKey": "Krok {n} z {total} · {key}",
    "include": {
      "nothingChanges": "Uložení na tomto serveru nic nezmění.",
      "title": "Co zahrnout",
      "body": "Zrušte zaškrtnutí u čehokoli, co chcete vynechat. Řádky se zahrnou jen tam, kde je vyberete.",
      "searchLabel": "Hledat v tom, co zahrnout",
      "search": "Hledat tabulky, stránky, role…",
      "nothing": "Není co zahrnout",
      "showMore": "Zobrazit dalších {count}",
      "paymentsBody": "Které tabulky přijímají platby a jak. Platební klíče se do souboru nikdy nedostanou.",
      "instanceBody": "Vzhled, logo, jazyky, změněné texty a upravené systémové e-maily. Nový server je použije, jen pokud je osoba, která instaluje, zaškrtne.",
      "pageMade": "Tak, jak ji vytvořil Adminium",
      "pageChanged": "Upraveno ručně",
      "pagesNote": "{total, plural, one {# stránka} few {# stránky} many {# stránky} other {# stránek}}: {made} tak, jak je vytvořil Adminium, {changed} upraveno ručně.",
      "brought": "Zahrnuto spolu s tím: {names}",
      "columns": "{count, plural, one {# sloupec} few {# sloupce} many {# sloupce} other {# sloupců}}",
      "rows": "{count, plural, one {# řádek} few {# řádky} many {# řádku} other {# řádků}}",
      "rowsAbout": "{count, plural, one {přibližně # řádek} few {přibližně # řádky} many {přibližně # řádku} other {přibližně # řádků}}",
      "rowsFor": "Řádky pro {table}",
      "rowsNone": "Žádné",
      "rowsStarting": "Počáteční řádky",
      "rowsSample": "Ukázkové řádky",
      "leftOut": "Vynecháno",
      "rowsNotYours": "Tabulku {table} nemůžete číst, takže její řádky nelze zahrnout. Její strukturu ano.",
      "chooseWhich": "{rows} řádků — vyberte, kterých {cap}",
      "whichRows": "Kterých {cap} řádků z {table}",
      "pageOrder": "Pořadí na stránce",
      "byView": "Uložený pohled: {view}",
      "personal": "Osobní:",
      "included": "— zahrnuto",
      "leftOutDash": "— vynecháno",
      "leaveThemOut": "Vynechat je",
      "includeThem": "Zahrnout je",
      "secretLike": "{count, plural, one {vypadá jako klíč} few {vypadají jako klíče} many {vypadá jako klíče} other {vypadá jako klíče}}",
      "leaveItOut": "{count, plural, one {Vynechat} few {Vynechat je} many {Vynechat je} other {Vynechat je}}",
      "includeIt": "{count, plural, one {Zahrnout} few {Zahrnout je} many {Zahrnout je} other {Zahrnout je}}"
    },
    "done": "Hotovo",
    "download": {
      "done": "{file} stažen",
      "failed": "Soubor se nepodařilo stáhnout",
      "button": "Stáhnout",
      "body": "{app} {version} je uložena jako soubor. Stáhněte ho a nainstalujte na jiném serveru.",
      "fingerprint": "Otisk",
      "copied": "Otisk zkopírován",
      "copyFailed": "Otisk se nepodařilo zkopírovat",
      "copy": "Kopírovat",
      "keep": "Uchovejte otisk spolu se souborem. Nový server si ho vyžádá, aby ověřil, že jde o soubor, který jste uložili."
    },
    "cancel": "Zrušit",
    "back": "Zpět",
    "save": "Uložit",
    "continue": "Pokračovat",
    "database": {
      "title": "Databáze",
      "body": "Jedna aplikace popisuje jednu databázi.",
      "none": "K tomuto serveru zatím není připojena žádná databáze.",
      "tables": "Tabulky: {count}",
      "other": "Další databáze"
    },
    "about": {
      "title": "O aplikaci",
      "body": "Jak se aplikace jmenuje a jak se zobrazuje tam, kde je nainstalovaná.",
      "name": "Název",
      "key": "Klíč",
      "keyFree": "Žádná jiná aplikace nepoužívá {key}",
      "version": "Verze",
      "lastSaved": "Naposledy uloženo: {last} dne {date}. Tato: {next}.",
      "description": "Popis",
      "label": "Vytvořeno u",
      "labelHint": "Zobrazuje se tam, kde je aplikace nainstalovaná. Použijte název, ne adresu.",
      "labelPlaceholder": "Název tohoto serveru",
      "nameMissing": "Zadejte název aplikace.",
      "keyShape": "Klíč má 2 až 80 malých písmen, číslic a -, a začíná písmenem.",
      "keyTaken": "Tento klíč patří aplikaci na adminium.dev. Zvolte jiný.",
      "keyElsewhere": "Tento klíč byl uložen z jiné databáze. Zvolte jiný.",
      "versionShape": "Verze se skládá ze tří čísel, například 1.2.0.",
      "versionSaved": "{version} už byla uložena. Uloženou verzi nelze uložit znovu.",
      "versionOlder": "{version} je starší než {last}, naposledy uložená. Použijte vyšší verzi.",
      "labelAddress": "Vypadá to jako adresa. Použijte název, ne adresu.",
      "icon": "Ikona"
    },
    "group": {
      "tables": "Tabulky",
      "pages": "Stránky",
      "roles": "Role",
      "automations": "Automatizace",
      "emailTemplates": "E-mailové šablony",
      "documents": "Dokumenty",
      "reports": "Sestavy",
      "invoiceLayouts": "Rozvržení faktur",
      "scheduledReports": "Naplánované sestavy",
      "publicEndpoints": "Veřejný přístup",
      "views": "Uložené pohledy",
      "payments": "Nastavení plateb",
      "instance": "Vzhled a texty tohoto serveru"
    },
    "views": {
      "sharedOf": "Sdíleno {shared} z {total}",
      "isShared": "Sdílený v aplikaci",
      "notShared": "Nesdílený · viz Kontrola",
      "shared": "{shared} z {total}"
    },
    "deps": {
      "title": "{name} používají i jiné položky",
      "body": "Pokud {name} zůstane mimo, tyto položky ztratí, na co odkazují.",
      "group": "{group} ({count})",
      "links": "Tabulky, které na ni odkazují ({count})",
      "leaveAll": "Vynechat všechny",
      "keepColumns": "Ponechat sloupce, zrušit propojení",
      "keep": "Ponechat {name}"
    },
    "check": {
      "noteProblems": "Pro uložení opravte, co uložení blokuje.",
      "noteSecret": "Pro uložení vymažte nebo vynechte uložený tajný údaj.",
      "noteChoices": "{count, plural, one {Pro uložení odpovězte na # volbu.} few {Pro uložení odpovězte na # volby.} many {Pro uložení odpovězte na # volby.} other {Pro uložení odpovězte na # voleb.}}",
      "body": "Co jde do souboru a co nejdřív potřebuje vás.",
      "blocks": "Blokuje uložení",
      "choices": "Vyžaduje volbu",
      "after": "Po instalaci",
      "info": "Pro informaci",
      "checking": "Soubor se znovu kontroluje…",
      "backToInclude": "Zpět na „Co zahrnout“",
      "afterNote": "Hesla, klíče a adresy v souboru nikdy nejsou. Nový server je bude uvádět, dokud nebudou vyřízeny.",
      "undo": "Vrátit zpět",
      "views": "{count, plural, one {# uložený pohled patří jedné osobě. Nastavte ho jako sdílený v aplikaci, aby se přenesl.} few {# uložené pohledy patří lidem. Nastavte pohled jako sdílený v aplikaci, aby se přenesl.} many {# uloženého pohledu patří lidem. Nastavte pohled jako sdílený v aplikaci, aby se přenesl.} other {# uložených pohledů patří lidem. Nastavte pohled jako sdílený v aplikaci, aby se přenesl.}}",
      "answer": {
        "makeShared": "Sdílet",
        "carry": "Přenést jako text",
        "leaveOut": "Vynechat",
        "clear": "Vymazat toto pole",
        "keep": "Není to klíč",
        "carryKey": "Ponechat společně jedinečné"
      },
      "done": {
        "clear": "Pole bude v souboru prázdné. Na tomto serveru se nic nezmění.",
        "leaveOutColumn": "Sloupec se ze souboru vynechá. Tabulka na tomto serveru zůstane beze změny.",
        "leaveOut": "Položka se ze souboru vynechá. Na tomto serveru se nic nezmění.",
        "keep": "Označeno, že to není klíč. Přenese se tak, jak je zapsáno.",
        "carry": "Přenese se jako text. Sloupec na tomto serveru zůstane beze změny.",
        "makeShared": "Přenese se jako sdílený pohled aplikace. Zde zůstane, jak je.",
        "carryKey": "Přenese se s těmito sloupci společně jedinečnými a bez klíče. Tabulka na tomto serveru zůstane beze změny."
      },
      "secret": "{kind} „{item}“ · {field} · obsahuje uložený tajný údaj tohoto serveru.",
      "secretLikely": "{kind} „{item}“ · {field} · vypadá jako klíč.",
      "noType": "{column} nemá odpovídající typ. Přeneste ho jako text, nebo ho vynechte.",
      "columnName": "{column} má název, který soubor aplikace nedokáže pojmout. Vynechte ho, nebo ho nejprve přejmenujte.",
      "compositeKey": "{table} má klíč z několika sloupců dohromady. Přeneste je jako společně jedinečné, nebo tabulku vynechte.",
      "pageTable": "„{page}“ zobrazuje tabulku, která v aplikaci není. Vynechte stránku, nebo zahrňte její tabulku.",
      "emailEnglish": "„{email}“ nemá text v americké angličtině, který e-maily aplikace potřebují. Vynechte ji, nebo ho nejprve napište.",
      "rowsPersonal": "{column} je osobní nebo vypadá jako klíč a každý řádek v něm potřebuje hodnotu. Zahrňte jeho hodnoty, nebo vynechte řádky tabulky {table}.",
      "rowsCycle": "Řádky tabulky {table} potřebují řádky jiné tabulky, které zase potřebují je. Vynechte řádky jedné z nich.",
      "noPage": "Aplikace potřebuje alespoň jednu stránku. Zahrňte stránku této databáze.",
      "docsLink": "Co znamená každá skupina",
      "named": "{kind} „{item}“",
      "personalView": "„{view}“ je osobní pohled jednoho člověka. Udělejte z něj sdílený pohled aplikace, nebo ho vynechte.",
      "ruleEmailEnglish": "„{rule}“ posílá e-mail bez textu v americké angličtině, který e-maily aplikace potřebují. Vynechte pravidlo, nebo text nejprve napište.",
      "ruleBuiltinEmail": "„{rule}“ posílá vestavěný e-mail, který se do aplikace neukládá. Vynechte pravidlo, nebo ho nejprve změňte.",
      "ruleAppEmail": "„{rule}“ posílá e-mail nainstalované aplikace, který se do této aplikace neukládá. Vynechte pravidlo, nebo ho nejprve změňte.",
      "ruleTellsPeople": "„{rule}“ upozorňuje lidi jménem, ale aplikace upozorňuje role. Vynechte ho, nebo ho nejprve změňte, aby upozorňovalo roli.",
      "ruleRoles": "„{rule}“ upozorňuje jen role, které v aplikaci nejsou (vestavěnou roli nebo vynechanou). Vynechte ho, nebo ho nejprve změňte, aby upozorňovalo jinou roli.",
      "rowsHidden": "{column} se nikdy nepřenáší (kód, kterým sdílený odkaz otevírá svůj řádek, nebo sloupec, který vaše role nečte), a každý řádek v něm potřebuje hodnotu. Vynechte řádky tabulky {table}."
    },
    "planFailed": "Soubor se nepodařilo zkontrolovat",
    "saveFailed": "Uložení se nezdařilo. Nic nebylo zapsáno. Zkuste to znovu.",
    "tryAgain": "Zkusit znovu",
    "quick": {
      "title": "Uložit {database} jako aplikaci",
      "body": "Zahrne se vše z {database}, bez řádků. Na tomto serveru se nic nezmění.",
      "summary": "{tables, plural, one {# tabulka} few {# tabulky} many {# tabulky} other {# tabulek}}, {pages, plural, one {# stránka} few {# stránky} many {# stránky} other {# stránek}}, {roles, plural, one {# role} few {# role} many {# role} other {# rolí}}, {automations, plural, one {# automatizace} few {# automatizace} many {# automatizace} other {# automatizací}} a {more, plural, one {# další položka} few {# další položky} many {# další položky} other {# dalších položek}}.",
      "hide": "Skrýt je",
      "show": "Zobrazit je",
      "viewsNote": "Uložené pohledy patří lidem, takže žádný nebude zahrnut, dokud nebude sdílený.",
      "checking": "Kontroluje se, co by soubor obsahoval…",
      "ready": "Připraveno k uložení",
      "needs": "{count, plural, one {# položka vyžaduje volbu} few {# položky vyžadují volbu} many {# položky vyžaduje volbu} other {# položek vyžaduje volbu}}",
      "viewsNeed": "{count, plural, one {# uložený pohled patří jedné osobě} few {# uložené pohledy patří lidem} many {# uloženého pohledu patří lidem} other {# uložených pohledů patří lidem}}",
      "more": "Další volby",
      "review": "Projít volby"
    },
    "inventoryFailed": "Tuto databázi se nepodařilo pro uložení přečíst",
    "saved": {
      "title": "Uloženo odsud",
      "emptyTitle": "Zatím nic uloženo",
      "empty": "Funkce Uložit jako aplikaci promění přehled databáze v soubor, který můžete nainstalovat na jiném serveru.",
      "when": "uloženo {date}",
      "by": "uložil(a) {person}",
      "copy": "Kopírovat otisk",
      "again": "Stáhnout znovu",
      "newer": "Uložit novější verzi",
      "docsLink": "O uložených verzích",
      "notDownloadable": "Možnost Stáhnout znovu pro vás není dostupná: jeho kopie už neexistuje, nebo nese něco, k čemu nemáte oprávnění."
    },
    "entry": {
      "button": "Uložit jako aplikaci",
      "which": "Kterou databázi uložit?",
      "tables": "{count, plural, one {# tabulka} few {# tabulky} many {# tabulky} other {# tabulek}}"
    },
    "kind": {
      "table": "Tabulka",
      "column": "Sloupec",
      "page": "Stránka",
      "view": "Uložený pohled",
      "role": "Role",
      "automation": "Automatizace",
      "email": "E-mailová šablona",
      "document": "Dokument",
      "report": "Sestava",
      "invoice": "Rozvržení faktury",
      "schedule": "Naplánovaná sestava",
      "public": "Veřejný přístup",
      "payments": "Nastavení plateb",
      "rows": "Řádky",
      "addOn": "Doplněk",
      "optionList": "Seznam možností",
      "setting": "Nastavení",
      "instance": "Vzhled a texty",
      "file": "Soubor",
      "app": "Aplikace"
    },
    "after": {
      "webhook": "Webová adresa pravidla „{rule}“",
      "webhookHeader": "Hodnoty hlaviček pravidla „{rule}“",
      "addresses": "Pevné adresy pravidla „{rule}“",
      "systemGrant": "Práva ke konzoli role {role} (nikdy se nepřenášejí)",
      "paymentKey": "Platební klíče pro {item}",
      "documentRecipient": "Kdo dostává „{document}“",
      "senders": "{count, plural, one {Adresa odesílatele pro # e-mailovou šablonu} few {Adresa odesílatele pro # e-mailové šablony} many {Adresa odesílatele pro # e-mailové šablony} other {Adresa odesílatele pro # e-mailových šablon}}",
      "schedules": "{count, plural, one {Kdo dostává # naplánovanou sestavu} few {Kdo dostává # naplánované sestavy} many {Kdo dostává # naplánované sestavy} other {Kdo dostává # naplánovaných sestav}}",
      "instanceSender": "Od koho se odesílá systémový e-mail „{email}“",
      "addOnCredentials": "Klíče a hesla doplňku {addOn}",
      "addOnSetting": "Nastavení {setting} doplňku {addOn}",
      "bankAccount": "Bankovní účet, na který se platí převodem (do té doby zůstane platba převodem vypnutá)",
      "contact": "Kontaktní adresa a telefon pro „{item}“",
      "paymentLines": "Platební řádky (kam platit) pro „{item}“"
    },
    "info": {
      "wildcard": "{roles, plural, one {# role smí používat každou tabulku.} few {# role smějí používat každou tabulku.} many {# role smí používat každou tabulku.} other {# rolí smí používat každou tabulku.}} {tables, plural, one {V aplikaci pokrývají jen tuto # tabulku.} few {V aplikaci pokrývají jen tyto # tabulky.} many {V aplikaci pokrývají jen těchto # tabulky.} other {V aplikaci pokrývají jen těchto # tabulek.}}",
      "builtinRoles": "{count, plural, one {# vestavěná role se nepřenese.} few {# vestavěné role se nepřenesou.} many {# vestavěné role se nepřenese.} other {# vestavěných rolí se nepřenese.}}",
      "minVersion": "Vyžaduje Adminium {version} nebo novější.",
      "viewNotCarried": "{table} je pohled databáze, ne tabulka: aplikace vytváří jen tabulky, proto se vynechává.",
      "tableNoColumns": "{table} nemá žádný sloupec, který by soubor aplikace pojal, proto se vynechává.",
      "keyFieldNotCarried": "Sloupec, podle kterého {table} pojmenovává své řádky, je vynechán, takže cílový server je pojmenuje po svém.",
      "existingCustomers": "{table} umožňuje stávajícím zákazníkům dostávat marketingové e-maily. Instalace to nikdy nezapne: rozhodne o tom ten, kdo tam rozesílá kampaně, vlastním zaškrtnutím.",
      "keyNotUnique": "{table} se přenáší bez klíče a sloupce klíče nelze udržet společně jedinečné.",
      "enumEmpty": "{column} povoluje prázdnou odpověď, kterou volby souboru aplikace nepojmou; ze seznamu se vynechává.",
      "longText": "{column} má omezení délky, které soubor aplikace nezachová; přenese se jako text libovolné délky.",
      "timestampZone": "{column} uchovává čas bez časového pásma; soubor aplikace z něj udělá čas s pásmem.",
      "keyNumbered": "{column} je číselný klíč, který databáze sama nenavyšuje; instalace zařídí, aby se navyšoval.",
      "semanticNotCarried": "{column} byl označen jako druh hodnoty, který soubor aplikace nedokáže pojmenovat; cílový server ho odhadne znovu.",
      "uniqueTextWidth": "{column} je jedinečný a libovolně dlouhý; soubor aplikace mu dá omezení délky, aby ho každá databáze mohla udržet jedinečný.",
      "columnFieldNotCarried": "{column} si jedno nastavení ponechá jen zde: soubor aplikace ho v této podobě nepojme.",
      "linkRemoval": "U {column} byl odebrán odkaz, který Adminium odhadl; cílový server své odkazy odhadne znovu.",
      "linkTableLeftOut": "{column} odkazuje na tabulku, která v aplikaci není, proto se přenese jako obyčejný sloupec.",
      "linkNotToKey": "{column} odkazuje na sloupec, který není jediným klíčem své tabulky; soubor aplikace odkazuje jen na klíč, proto se přenese jako obyčejný sloupec.",
      "defaultNotCarried": "{column} má výchozí hodnotu, kterou vypočítává databáze; soubor aplikace ji nepřenese, takže sloupec na cílovém serveru žádnou nemá.",
      "columnRule": "{column} si jedno pravidlo ponechá jen zde: soubor aplikace ho v této podobě nepřenese.",
      "tableRule": "{table} si jedno pravidlo nebo nastavení ponechá jen zde: soubor aplikace ho v této podobě nepřenese.",
      "uniqueNotCarried": "{table} udržuje některé sloupce společně jedinečné způsobem, který soubor aplikace nepojme; cílový server se bez toho obejde.",
      "indexNotCarried": "{table} má index, který soubor aplikace nepojme; cílový server se bez něj obejde.",
      "stateRole": "Přechod mezi stavy tabulky {table} je vyhrazen roli, která v aplikaci není; ponechá si role, které v ní jsou, nebo se vynechá, pokud žádná není.",
      "listNotCarried": "Soubor aplikace tento seznam v této podobě nepojme, proto se vynechává.",
      "appTableRenamed": "{table} je tabulka nainstalované aplikace uložená pod jiným názvem, proto ji instalace nenašla.",
      "rowsTableLeftOut": "Řádky tabulky {table} zůstanou zde: tabulka v aplikaci není.",
      "rowsPrivate": "{table} je soukromá: zapisují do ní jen lidé, kterým patří její řádky, proto začíná prázdná.",
      "rowsViewGone": "Pohled zvolený pro {table} už neexistuje: řádky se vyberou v pořadí klíče.",
      "rowsViewUnread": "Pohled zvolený pro {table} filtruje způsobem, který uložení neumí přečíst: řádky se vyberou v pořadí klíče.",
      "rowsFirst": "Přenesou se jen první řádky tabulky {table}. Chcete-li jiné, vyberte uložený pohled.",
      "rowsPersonalEmpty": "{column} obsahuje osobní údaje nebo vypadá jako tajný údaj: jeho hodnoty zůstanou zde a řádky ho přenesou prázdný. Zaškrtněte ho, chcete-li hodnoty přenést.",
      "rowsPersonalLeftOut": "{column} obsahuje osobní údaje nebo vypadá jako tajný údaj: jeho hodnoty zůstanou zde a cílový server doplní výchozí hodnotu. Zaškrtněte ho, chcete-li hodnoty přenést.",
      "rowsPeople": "{column} obsahuje nebo jmenuje pracovníky: lidé se nikdy nepřenášejí, proto ho řádky přenesou prázdný.",
      "rowsFiles": "Některé soubory v řádcích tabulky {table} zůstanou zde (přenášejí se jen obrázky, a to jen v ukázkových řádcích); tyto buňky jsou prázdné.",
      "rowsBytes": "Surové bajty v řádcích tabulky {table} nelze přenést v souboru aplikace; tyto buňky jsou prázdné.",
      "rowsJson": "Některé hodnoty json v řádcích tabulky {table} obsahují klíče začínající „@“, které soubor aplikace čte jako pokyny; tyto buňky jsou prázdné.",
      "rowsParentEmpty": "Některé řádky tabulky {table} přenesou {column} prázdný: řádky, na které odkazuje, se s nimi nepřenášejí.",
      "rowsParentLeftOut": "Některé řádky tabulky {table} zůstanou zde: potřebují {column} a řádky, na které odkazuje, se s nimi nepřenášejí.",
      "rowsCycleEmpty": "Některé ukázkové řádky tabulky {table} přenesou {column} prázdný: ony a řádky, na které odkazují, odkazují navzájem na sebe a ukázkové řádky se zapisují v jednom průchodu.",
      "rowsCode": "{column} je kód, který vytváří Adminium: jeho hodnoty se nikdy nepřenášejí, ať je zaškrtnuto cokoli, a cílový server vytvoří nové.",
      "rowsLinkCode": "{column} je kód, kterým sdílený odkaz otevírá svůj řádek: jeho hodnoty se nikdy nepřenášejí, ať je zaškrtnuto cokoli.",
      "rowsUnreadable": "{column} se vaší roli nezobrazuje: jeho hodnoty se nikdy nepřenášejí, ať je zaškrtnuto cokoli.",
      "widgetTable": "Karta čte tabulku, která v aplikaci není, proto byla karta vynechána.",
      "columnTable": "Sloupec počítá řádky tabulky, která v aplikaci není, proto byl sloupec vynechán.",
      "formField": "Pole formuláře vybírá řádky tabulky, která v aplikaci není, proto bylo pole vynecháno.",
      "pageLink": "Odkaz otevírá stránku, která v aplikaci není, takže tam nikam nepovede.",
      "instanceValue": "Položka jmenuje něco, co existuje jen na tomto serveru (osobu, roli, jeho vlastní záznam), proto byla vynechána.",
      "destination": "Soubory se ukládají do výchozího úložiště serveru, na který se aplikace nainstaluje.",
      "tabTable": "Související záložka zobrazuje tabulku, která v aplikaci není, proto byla záložka vynechána.",
      "measureTable": "Součet stránky sčítá tabulku, která v aplikaci není, proto byl součet vynechán.",
      "viewsTooMany": "Stránka už nese tolik pohledů, kolik soubor aplikace pojme, proto byl tento vynechán.",
      "pageUnreadable": "Stránka nemá dokument, který by Adminium umělo přečíst, proto byla vynechána.",
      "pageDisabled": "Stránka je zde vypnutá; tam, kde se aplikace nainstaluje, bude zapnutá.",
      "limitTable": "Omezení jmenuje tabulku, která v aplikaci není, proto se tato část omezení vynechává.",
      "addOnTableAction": "Export a import u tabulky doplňku se nepřenášejí; role je dostane ručně.",
      "grantTable": "Oprávnění k tabulce, která v aplikaci není, se vynechává.",
      "grantPage": "Oprávnění ke stránce, která v aplikaci není, se vynechává.",
      "grantAddOn": "Oprávnění k nastavení doplňku, který tato databáze nemá, se vynechává.",
      "appScreens": "Oprávnění k obrazovkám jiné aplikace se nepřenáší.",
      "appScreensAll": "Oprávnění k obrazovkám všech aplikací se nepřenáší.",
      "screensOnly": "Aplikace nemá vlastní obrazovky, proto role otevírá nástěnku.",
      "builtinEmail": "Vestavěný e-mail se do aplikace neukládá.",
      "emailMissing": "Tento e-mail nemá žádný aktivní text, proto se vynechává.",
      "emailNotSent": "Žádné pravidlo aplikace tento e-mail neposílá a není to kampaň, proto se vynechává.",
      "emailNotOurs": "Tento e-mail patří nainstalované aplikaci, proto se vynechává.",
      "builtinEmailEdited": "Upravený vestavěný e-mail se přenáší se vzhledem a texty tohoto serveru, ne v této aplikaci.",
      "emailFileMissing": "Soubor, který tento e-mail nese, nešel přečíst, proto se vynechává.",
      "emailFileKind": "Soubor, který tento e-mail nese, není druhu, který smějí e-maily aplikace nést, proto se vynechává.",
      "emailLanguageEmpty": "Jeden jazyk tohoto e-mailu nemá předmět nebo v něm nezbylo nic k odeslání, proto se tento jazyk vynechává.",
      "emailHtml": "E-maily aplikace nesmějí obsahovat blok HTML, proto se tento blok vynechává.",
      "emailLibraryPicture": "Obrázek z knihovny souborů se v textu e-mailu nepřenáší, proto se tento blok vynechává.",
      "emailRowsTable": "Blok vypisuje řádky tabulky, která v aplikaci není, proto se tento blok vynechává.",
      "emailBlockStyle": "Vzhled některých bloků (okraje, barvy a ohraničení) se do aplikace neukládá.",
      "emailDocument": "Dokument vytvářený pro každý e-mail se nepřenáší; přenášejí se jen soubory.",
      "ruleNoDatabase": "Toto pravidlo není vázané na databázi, proto se do aplikace neukládá.",
      "ruleUnfinished": "Toto pravidlo není dokončené, proto se vynechává.",
      "rulesTooMany": "Aplikace už nese tolik pravidel, kolik soubor pojme, proto se toto vynechává.",
      "ruleTable": "Toto pravidlo čte tabulku, která v aplikaci není, proto se vynechává.",
      "ruleRole": "Role, kterou toto pravidlo upozorňuje, v aplikaci není (vestavěná role nebo vynechaná), proto upozorněna nebude.",
      "ruleEmailLeftOut": "Toto pravidlo posílá e-mail, který jste vynechali, proto se vynechává také.",
      "ruleStep": "Toto pravidlo má krok, který aplikace nedokáže přenést, proto se vynechává.",
      "ruleDocument": "Toto pravidlo vytváří dokument, který v aplikaci není, proto se vynechává.",
      "documentTrigger": "To, co ho spouští, nelze v souboru vyjádřit: dorazí tak, že se vytváří jen ručně.",
      "documentOff": "Je zde vypnutý, proto se neukládá.",
      "cannotSay": "V této podobě ho nelze v souboru vyjádřit, proto se neukládá.",
      "ownLanguage": "Je to jazyk vytvořený zde: tam, kde se aplikace nainstaluje, se zapne jen tehdy, když ho má i tamní server.",
      "defaultLanguageOff": "Jazyk, ve kterém všichni začínají, je zde vypnutý, proto se nepřenáší, který jazyk je první.",
      "instanceLeft": "Uložená aplikace to v této podobě nepřenese, proto to zůstane mimo.",
      "wordsCut": "Změněných textů je víc, než uložená aplikace přenese: zbytek zůstane mimo.",
      "instanceEmailHtml": "Tento systémový e-mail obsahuje blok HTML, který uložená aplikace nepřenese: zůstane mimo.",
      "instanceEmailLook": "Vzhled tohoto systémového e-mailu (název, značka a barva) zůstane zde: odešle se se vzhledem serveru, na který se nainstaluje.",
      "instanceEmailStyle": "Styly bloků tohoto systémového e-mailu zůstanou zde: jeho bloky se přenesou v prostém stylu.",
      "instanceEmailFiles": "Přílohy tohoto systémového e-mailu zůstanou takové, jaké je má server, na který se nainstaluje.",
      "secretSetting": "Tajné nastavení se nikdy nepřenáší: na serveru, na který se aplikace nainstaluje, se nastaví znovu, pokud je tam potřeba.",
      "instanceNothing": "Na vzhledu, jazycích, textech, systémových e-mailech ani nastavení tohoto serveru se nic nezměnilo, proto se nic z toho nepřenáší.",
      "instanceTicked": "Vzhled, jazyky, texty, systémové e-maily a nastavení tohoto serveru se přenášejí. Přepíší ty na serveru, na který se instaluje, jen pokud je instalující osoba zaškrtne.",
      "logoLeft": "Logo nešlo přenést (už není v knihovně souborů, nejde přečíst, nebo to není obrázek PNG, JPEG, WebP, GIF ani SVG), proto zůstane mimo.",
      "faviconLeft": "Ikonu karty prohlížeče nešlo přenést (už není v knihovně souborů, nejde přečíst, nebo to není obrázek PNG, JPEG, WebP, GIF ani SVG), proto zůstane mimo.",
      "appFromFile": "Byla nainstalována ze souboru. Její tabulky, stránky a pravidla zůstávají s ní; uložte ji znovu tam, kde vznikla.",
      "appsTooMany": "Soubor už jmenuje tolik aplikací, kolik může: tuto nejprve nainstalujte na cílový server.",
      "appRequired": "Musí být nejprve nainstalována v cílové databázi, ve verzi, kterou má zde, nebo novější.",
      "addOnNotHere": "Uložený obsah ho jmenuje, ale zde není nainstalovaný, proto se požaduje jakákoli jeho verze.",
      "addOnsTooMany": "Soubor už jmenuje tolik doplňků, kolik může: tento nainstalujte na cílový server ručně.",
      "payableLeftOut": "Neukládá se jako placená: její tabulka, některý její sloupec nebo její nastavení se nedá přenést.",
      "paymentWayNarrowed": "Zde se nabízí jen pro některé placené tabulky; po instalaci se nabízí pro všechny, dokud se to znovu nezvolí.",
      "payPageContacts": "Logo a kontaktní údaje platební stránky se neukládají: po instalaci se nastaví znovu.",
      "paymentsLeftOut": "Nastavení plateb nelze v souboru vyjádřit, proto se neukládá.",
      "publicScopeByHand": "Ručně napsaný veřejný rozsah nelze v souboru vyjádřit, proto se neukládá.",
      "publicKeyLeftOut": "Tento klíč nelze v této podobě v souboru vyjádřit, proto se neukládá. Je-li potřeba, vytvořte po instalaci nový.",
      "publicShared": "Poskytuje se i přes jiný klíč, což se takto neukládá: po instalaci se poskytuje jen přes jeden klíč.",
      "publicUnused": "Neposkytuje ho žádný uložený klíč, proto se neukládá.",
      "publicNarrowed": "Podle čeho smějí cizí lidé filtrovat, hledat nebo řadit, se neukládá: po instalaci zde mohou méně.",
      "publicKeysNew": "Při instalaci se vytvoří nové klíče: aplikace, které ji volají, potřebují nový klíč a povolené původy se nastaví znovu.",
      "pictureLeftOut": "Obrázek odkazovaný odjinud se neukládá: po instalaci ho vložte znovu.",
      "customerLines": "Jeho ukázkové řádky se zákazníkem a doručením se neukládají: mohly by jmenovat skutečnou osobu.",
      "scheduleLeftOut": "Stránka, o které podává sestavu, se neukládá, proto se neukládá ani ona."
    },
    "icon": {
      "coffee": "Káva",
      "bean": "Zrnko",
      "flame": "Plamen",
      "package": "Balík",
      "store": "Obchod",
      "truck": "Nákladní auto",
      "leaf": "List",
      "sprout": "Klíček",
      "shoppingBag": "Nákupní taška",
      "receipt": "Účtenka",
      "warehouse": "Sklad",
      "cupSoda": "Kelímek"
    },
    "problem": {
      "instanceId": "Soubor by na místě {place} obsahoval identifikátor tohoto serveru, proto ho nelze vytvořit. Vynechte to, co ho obsahuje, a zkontrolujte znovu.",
      "instanceIdNoPlace": "Soubor by obsahoval identifikátor tohoto serveru, proto ho nelze vytvořit. Vynechte to, co ho obsahuje, a zkontrolujte znovu.",
      "manifest": "Soubor by na místě {place} neprošel kontrolami, kterými musí projít každý soubor aplikace, proto ho nelze vytvořit. Vynechte to, co je tam uvedeno, a zkontrolujte znovu.",
      "manifestNoPlace": "Soubor by neprošel kontrolami, kterými musí projít každý soubor aplikace, proto ho nelze vytvořit. Vynechte to, co je tam uvedeno, a zkontrolujte znovu.",
      "plan": "Instalace souboru by na místě {place} byla odmítnuta, proto ho nelze vytvořit. Vynechte to, co je tam uvedeno, a zkontrolujte znovu.",
      "planNoPlace": "Instalace souboru by byla odmítnuta, proto ho nelze vytvořit. Vynechte to, co je tam uvedeno, a zkontrolujte znovu.",
      "other": "Soubor v této podobě nelze vytvořit. Vynechte to, co bylo přidáno naposledy, a zkontrolujte znovu."
    },
    "error": {
      "snapshotMissing": "Tato databáze ještě nebyla načtena. Obnovte její schéma a pak uložte.",
      "keyElsewhere": "Aplikace s tímto klíčem byla uložena z jiné databáze. Dejte této aplikaci jiný klíč.",
      "versionSaved": "Tato verze už byla uložena. Uložte novější verzi.",
      "versionOlder": "Vyšší verze už byla uložena. Uložte verzi nad ní.",
      "instanceNotYours": "Uložení vzhledu, jazyků, textů a systémových e-mailů vyžaduje oprávnění spravovat nastavení.",
      "rowsNotYours": "Uložení řádků vyžaduje oprávnění číst a exportovat celou tabulku a osobní sloupce vyžadují oprávnění je číst. Vynechte, co uložit nesmíte.",
      "filesNotYours": "Aplikace nese soubory z knihovny souborů a jejich uložení vyžaduje oprávnění spravovat soubory.",
      "tableNotYours": "Nemůžete uložit tabulku, kterou nemůžete číst, ani její stránku nebo veřejný koncový bod. Vynechte ji a uložte znovu.",
      "viewNotYours": "Sdílet můžete jen svá vlastní zobrazení. Vynechte zobrazení, které není vaše, a uložte znovu.",
      "refused": "Soubor nelze vytvořit. V kroku Kontrola opravte, co brání uložení, a uložte znovu.",
      "needsAnswers": "V kroku Kontrola ještě něco čeká na odpověď. Odpovězte a uložte znovu.",
      "downloadNotYours": "Tento soubor nesmíte stáhnout znovu: nese něco, k čemu nemáte oprávnění."
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "Vyberte databázi",
      "chooseWhere": "Vyberte, kam {app} půjde.",
      "counts": {
        "after": "{count, plural, one {# věc po instalaci} few {# věci po instalaci} many {# věci po instalaci} other {# věcí po instalaci}}",
        "choices": "{count, plural, one {# volba} few {# volby} many {# volby} other {# voleb}}",
        "outside": "{count, plural, one {# adresa mimo} few {# adresy mimo} many {# adresy mimo} other {# adres mimo}}",
        "screens": "{count, plural, one {# obrazovka} few {# obrazovky} many {# obrazovky} other {# obrazovek}}",
        "tables": "{count, plural, one {# tabulka} few {# tabulky} many {# tabulky} other {# tabulek}}"
      },
      "hideReview": "Skrýt kontrolu",
      "installOn": "Instalovat na",
      "showReview": "Zobrazit kontrolu",
      "update": "Tento soubor je novější. Každá kopie aplikace {app} se aktualizuje: {databases}."
    },
    "cancel": "Zrušit",
    "choice": {
      "addTo": "Přidat do {name}",
      "create": "Vytvořit pracovní prostor {name}",
      "createHint": "Databáze, do kterých aplikace půjdou, se do něj zařadí.",
      "existing": "Přidat do existujícího pracovního prostoru",
      "existingHint": "Vyberte ho níže.",
      "existingLabel": "Existující pracovní prostor",
      "first": "Nabídka všech se od teď seskupuje podle pracovních prostorů. Databáze bez pracovního prostoru se zobrazí v části Ostatní databáze.",
      "none": "Žádný pracovní prostor",
      "noneHint": "Databáze zůstanou v části Ostatní databáze.",
      "noneHintFirst": "Databáze zůstanou v nabídce tak, jak jsou.",
      "noneYet": "Na serveru {server} zatím nejsou žádné pracovní prostory",
      "title": "Pracovní prostor"
    },
    "close": "Zavřít",
    "copied": "Zkopírováno",
    "copy": "Kopírovat",
    "done": {
      "chooseRest": "Vyberte databázi pro zbytek",
      "inExisting": "Jsou na serveru {server}, v pracovním prostoru {workspace}.",
      "inNew": "Jsou na serveru {server}, v novém pracovním prostoru {workspace}.",
      "installed": "Nainstalováno",
      "notInstalled": "Nenainstalováno",
      "notFinished": "nedokončeno",
      "on": "Jsou na serveru {server}.",
      "onDatabase": "na {database}",
      "openWorkspace": "Otevřít pracovní prostor",
      "rest": "Nainstalovat zbytek",
      "stoppedPartWay": "Nainstalováno {done} z {total}. {app} se zastavila v půlce. Nic nebylo odstraněno a Nainstalovat zbytek pokračuje tam, kde se zastavila.",
      "title": "Nainstalováno je {done} z {total} aplikací",
      "waiting": "zatím nenainstalováno",
      "what": "Co se stalo",
      "workspace": "Pracovní prostor",
      "workspaceGone": "Jsou na serveru {server}. Pracovní prostor {workspace} byl smazán, takže zbytek není v žádném pracovním prostoru."
    },
    "error": "Něco se pokazilo",
    "install": {
      "apps": "{count, plural, one {# aplikace} few {# aplikace} many {# aplikace} other {# aplikací}}",
      "appsIntro": "Každá aplikace se instaluje na vlastní databázi. Odmítnutí jedné nezastaví ostatní.",
      "appsTitle": "Aplikace v souboru",
      "back": "Zpět",
      "badge": "Soubor pracovního prostoru",
      "button": "{count, plural, one {Instalovat # aplikaci} few {Instalovat # aplikace} many {Instalovat # aplikace} other {Instalovat # aplikací}}",
      "buttonBoth": "{installs, plural, one {Instalovat # aplikaci} few {Instalovat # aplikace} many {Instalovat # aplikace} other {Instalovat # aplikací}}, {updates, plural, one {aktualizovat #} few {aktualizovat #} many {aktualizovat #} other {aktualizovat #}}",
      "buttonUpdate": "{count, plural, one {Aktualizovat # aplikaci} few {Aktualizovat # aplikace} many {Aktualizovat # aplikace} other {Aktualizovat # aplikací}}",
      "checkIntro": "Aplikace z {workspace} půjdou na server {server}. Nic se nezmění, dokud nestisknete Instalovat.",
      "checkTitle": "Před instalací zkontrolujte",
      "failed": "Instalace neproběhla",
      "footer": "Krok {n} z {total} · {file}",
      "noDatabases": {
        "body": "Aplikace jdou na připojené databáze. Nejprve připojte databázi a pak se k tomuto souboru vraťte.",
        "title": "Zatím tu není žádná databáze"
      },
      "progress": "Průběh instalace",
      "reading": "Čte se soubor pracovního prostoru…",
      "steps": {
        "bundle": "Balíček",
        "done": "Hotovo",
        "review": "Kontrola"
      },
      "summary": {
        "refused": "{apps} {count, plural, one {je odmítnuta.} few {jsou odmítnuty.} many {jsou odmítnuty.} other {jsou odmítnuty.}} Ostatní se nainstalují.",
        "refusedAll": "{apps} {count, plural, one {je odmítnuta.} few {jsou odmítnuty.} many {jsou odmítnuty.} other {jsou odmítnuty.}}",
        "waiting": "{ready} {count, plural, one {se nainstaluje teď.} few {se nainstalují teď.} many {se nainstalují teď.} other {se nainstalují teď.}} Proveďte volby pro {apps}, abyste {others, plural, one {ji přidali} few {je přidali} many {je přidali} other {je přidali}}.",
        "waitingAll": "Vyberte databázi pro {apps} a odpovězte na kontrolu."
      },
      "title": "Instalovat soubor pracovního prostoru",
      "workspaceGone": {
        "title": "Pracovní prostor byl smazán",
        "body": "Pracovní prostor {workspace} byl smazán po instalaci prvních aplikací. Zbytek se nainstaluje bez pracovního prostoru."
      }
    },
    "refusal": {
      "extra": "Soubor obsahuje něco, co jeho seznam aplikací neuvádí.",
      "integrity": "Jedna aplikace v souboru není soubor, který byl uložen: její otisk nesouhlasí.",
      "mismatch": "Jedna aplikace v souboru není ta, za kterou ji soubor vydává.",
      "missing": "Aplikace, kterou soubor uvádí, v něm není.",
      "nested": "Soubor pracovního prostoru uvnitř souboru pracovního prostoru se neinstaluje.",
      "title": "Tento soubor pracovního prostoru nelze nainstalovat",
      "twoInstances": "Dvě aplikace v souboru nesou nastavení serveru. Soubor pracovního prostoru je nese nejvýše s jednou aplikací.",
      "app": "Tuto aplikaci nelze v této podobě nainstalovat do té databáze.",
      "plan": "Tuto aplikaci nelze v této podobě nainstalovat do té databáze. Otevřete ji a uvidíte, co tomu brání."
    },
    "save": {
      "button": "Uložit pracovní prostor",
      "include": "Zahrnout {database}",
      "intro": "Z každé databáze se stane aplikace v jednom souboru. Na tomto serveru se nic nezmění.",
      "key": "Klíč",
      "lastSaved": "Naposledy uloženo {version}",
      "moreChoices": "Další volby",
      "choicesTitle": "Další volby pro {database}",
      "name": "Název",
      "needChoice": "{count, plural, one {# věc vyžaduje volbu} few {# věci vyžadují volbu} many {# věci vyžaduje volbu} other {# věcí vyžaduje volbu}}",
      "noneIncluded": "Zaškrtněte alespoň jednu databázi.",
      "ready": "Nic nevyžaduje volbu.",
      "save": "Uložit",
      "settings": {
        "from": "Z {database}",
        "help": "Vzhled, jazyky, formulace a systémové e-maily tohoto serveru putují nejvýše s jednou aplikací.",
        "label": "Nastavení serveru",
        "none": "Žádné"
      },
      "subtitle": "Pracovní prostor · {count, plural, one {{n} databáze} few {{n} databáze} many {{n} databáze} other {{n} databází}}",
      "title": "Uložit {workspace} jako jeden soubor",
      "tooBig": "Tento soubor pracovního prostoru by byl větší než {size}. Vynechejte databázi nebo její ukázkové řádky a zkuste to znovu.",
      "useMoreChoices": "Volby aplikace proveďte přes Další volby.",
      "useChoices": "Použít tyto volby",
      "version": "Verze",
      "leaks": "Soubor pracovního prostoru by v názvu pracovního prostoru, databáze nebo štítku nesl tajný údaj nebo identifikátor tohoto serveru. Přejmenujte ho a uložte znovu."
    },
    "saved": {
      "copyApp": "Kopírovat otisk souboru {file}",
      "copyFile": "Kopírovat otisk souboru",
      "done": "Hotovo",
      "download": "Stáhnout",
      "fingerprint": "Otisk",
      "inside": "Aplikace uvnitř",
      "intro": "Stáhněte ho a nainstalujte na jiném serveru.",
      "keep": "Uchovejte otisky spolu se souborem. Nový server se na ně zeptá, aby ověřil, že jde o soubor, který jste uložili.",
      "title": "{workspace} je uložen jako jeden soubor"
    },
    "saves": {
      "again": "Uložit novější verzi",
      "copy": "Kopírovat otisk",
      "download": "Stáhnout znovu",
      "label": "Soubory pracovních prostorů uložené zde",
      "saved": "uloženo {date} · {size}"
    },
    "status": {
      "checking": "Kontroluje se",
      "choice": "Vyžaduje volbu",
      "installed": "Nainstalováno · {version}",
      "ready": "Připraveno",
      "refused": "Odmítnuto",
      "stopped": "Zastaveno",
      "update": "Aktualizace · {from} → {to}",
      "updated": "Aktualizováno"
    },
    "waiting": {
      "discard": "Zahodit",
      "label": "Čekající soubory pracovních prostorů",
      "review": "Zkontrolovat a nainstalovat",
      "staged": "{workspace} je nahrán a čeká na instalaci.",
      "stopped": "{workspace}: nainstalováno {done} z {total}. Instalace se v průběhu zastavila."
    },
    "docsLink": "Jak fungují soubory pracovních prostorů",
    "saveRefusal": {
      "changed": "Soubor pracovního prostoru vyšel jinak než ten uložený. Uložte pracovní prostor znovu.",
      "tooLarge": "Tento soubor pracovního prostoru by byl větší než 128 MB. Vynechte databázi nebo její ukázkové řádky a zkuste to znovu.",
      "appTooLarge": "Aplikace by byla větší než 32 MB. Vynechte její ukázkové řádky a zkuste to znovu.",
      "empty": "Vyberte k uložení alespoň jednu databázi.",
      "tooMany": "Soubor pracovního prostoru by obsahoval příliš mnoho aplikací. Vynechte databázi.",
      "notMember": "Některé z těchto databází nejsou v tomto pracovním prostoru.",
      "duplicate": "Každá databáze se stane jednou aplikací: uveďte ji jen jednou.",
      "duplicateKey": "Dvě aplikace by měly stejný klíč. Dejte každé vlastní.",
      "instanceFrom": "Nastavení serveru se přenáší s jednou z ukládaných aplikací."
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "E-mailové šablony",
      "nothing": "Zatím nic vlastního.",
      "onlyHere": "Jen na {database}.",
      "pages": "Stránky",
      "pagesOnly": "Jen stránky. Tato aplikace nemá vlastní obrazovky.",
      "roles": "Role",
      "scheduledReports": "Naplánované sestavy",
      "title": "Co přidala"
    },
    "afterInstall": {
      "allSet": "Vše hotovo",
      "allSetBody": "Každý krok po instalaci je hotový.",
      "count": "Hotovo {done} z {total}",
      "doneBy": "Udělal(a) {name} {when}",
      "hidden": "„Po instalaci“ je skryté",
      "hide": "Skrýt",
      "item": {
        "address": "Doplnit e-mailovou adresu do '{name}'",
        "bankAccount": "Doplnit bankovní účet pro '{name}'",
        "delivery": "Zvolit, kam se '{name}' posílá",
        "document": "Zvolit dokument, který '{name}' posílá",
        "other": "Vyplnit '{name}'",
        "paymentKey": "Doplnit klíče pro '{name}'",
        "recipients": "{count, plural, one {Zvolit, kdo dostává naplánovanou sestavu} few {Zvolit, kdo dostává # naplánované sestavy} many {Zvolit, kdo dostává # naplánované sestavy} other {Zvolit, kdo dostává # naplánovaných sestav}}",
        "sender": "{count, plural, one {Nastavit adresu odesílatele pro # e-mailovou šablonu} few {Nastavit adresu odesílatele pro # e-mailové šablony} many {Nastavit adresu odesílatele pro # e-mailové šablony} other {Nastavit adresu odesílatele pro # e-mailových šablon}}",
        "systemGrant": "Dát roli {name} její práva v konzoli",
        "outbound": "Zkontrolovat, co '{name}' posílá ven, a pak ho zapnout",
        "webhook": "Doplnit webovou adresu do '{name}'",
        "webhookHeader": "Vyplnit hodnotu hlavičky v '{name}'",
        "paymentsSwitch": "Zapněte platby pro tuto aplikaci v sekci Platby"
      },
      "link": {
        "automation": "Otevřít pravidlo",
        "documents": "Otevřít dokumenty",
        "emailTemplates": "Otevřít nastavení e-mailu",
        "payments": "Otevřít platby",
        "reports": "Otevřít sestavy",
        "roles": "Otevřít role",
        "settings": "Otevřít nastavení"
      },
      "needs": {
        "apps": "Potřebuje někoho, kdo spravuje aplikace",
        "automations": "Potřebuje někoho, kdo spravuje automatizace",
        "payments": "Potřebuje někoho, kdo spravuje platby",
        "reports": "Potřebuje někoho, kdo spravuje sestavy",
        "roles": "Potřebuje někoho, kdo spravuje role",
        "settings": "Potřebuje někoho, kdo spravuje nastavení"
      },
      "seenDone": "Hotovo",
      "title": "Po instalaci"
    },
    "copies": {
      "on": "na {database}",
      "screensFirstOnly": "Obrazovky této aplikace se otevírají jen pro její první instalaci. Její stránky, tabulky a pravidla tu fungují.",
      "screensFirstOnlyOn": "Obrazovky této aplikace se otevírají jen pro její první instalaci, na {database}. Její stránky, tabulky a pravidla tu fungují.",
      "uninstall": "Odinstalovat {app} z {database}",
      "uninstallNote": "Odebere {app} z {database}: její stránky a pravidla tam. Tabulky a jejich řádky zůstanou.",
      "updateEvery": "Aktualizovat každou kopii",
      "docsLink": "Jak se aktualizují kopie jedné aplikace"
    },
    "editable": {
      "action": "Zpřístupnit k úpravám tady",
      "after": "Otevřete tento server v Designeru, abyste obrazovky změnili.",
      "body": "Soubor obsahuje zdrojový kód těchto obrazovek. Zkopírujte ho do projektové složky tohoto serveru, abyste je mohli měnit v Designeru.",
      "confirm": "Zpřístupnit k úpravám",
      "confirmBody": "Zdrojový kód se zkopíruje do {folder}, aby ho Designer mohl měnit. Od té doby aplikace pochází z této složky: její novější soubory sem nelze nahrát.",
      "confirmTitle": "Zpřístupnit {app} k úpravám tady?",
      "done": "{app} je tady k úpravám",
      "folderExists": "{folder} tu už existuje. Nejdřív tu složku přejmenujte nebo odeberte.",
      "noProject": "Úpravy obrazovek potřebují projektovou složku. Otevřete tento server v Designeru, který ji vytvoří.",
      "severalInstalls": "{app} je nainstalovaná na {count, plural, one {# databázi} few {# databázích} many {# databázích} other {# databázích}}. Nejdřív odeberte ostatní.",
      "title": "Upravit tyto obrazovky"
    },
    "look": {
      "body": "Použito ze souboru {date}: {parts}.",
      "changedSince": "od té doby změněno, ponecháno",
      "confirmBody": "Toto bylo použito ze souboru {date}. Zpět vrátí, co tento server měl předtím.",
      "confirmSubtitle": "Vzhled a jazyky · {app}",
      "confirmTitle": "Vrátit, co tu bylo předtím?",
      "part": {
        "colours": "barvy",
        "languages": "{count, plural, one {# jazyk} few {# jazyky} many {# jazyka} other {# jazyků}}",
        "logo": "logo",
        "settings": "{count, plural, one {# nastavení} few {# nastavení} many {# nastavení} other {# nastavení}}",
        "systemEmails": "{count, plural, one {# systémový e-mail} few {# systémové e-maily} many {# systémového e-mailu} other {# systémových e-mailů}}",
        "wordings": "{count, plural, one {# text} few {# texty} many {# textu} other {# textů}}"
      },
      "putBack": "Vrátit",
      "row": {
        "colours": "Barvy",
        "languages": "{count, plural, one {# jazyk · {names}} few {# jazyky · {names}} many {# jazyka · {names}} other {# jazyků · {names}}}",
        "logo": "Logo",
        "settings": "{count, plural, one {# nastavení} few {# nastavení} many {# nastavení} other {# nastavení}}",
        "systemEmails": "{count, plural, one {# systémový e-mail} few {# systémové e-maily} many {# systémového e-mailu} other {# systémových e-mailů}}",
        "wordings": "{count, plural, one {# text} few {# texty} many {# textu} other {# textů}}"
      },
      "title": "Vzhled a jazyky",
      "undo": "Zpět",
      "undone": "Vzhled a jazyky jsou zpět, jak tu byly předtím",
      "untouched": "Stránek, pravidel a dat se to nedotkne."
    },
    "own": {
      "badge": "Vaše vlastní aplikace",
      "madeAtList": "Vytvořeno v {label} · {date}",
      "madeOn": "Vytvořeno {date}"
    },
    "page": {
      "madeAt": "Verze {version} · Vaše vlastní aplikace · vytvořeno v {label} {date}",
      "madeOn": "Verze {version} · Vaše vlastní aplikace · vytvořeno {date}",
      "ownVersion": "Verze {version} · Vaše vlastní aplikace",
      "uninstallNote": "Odebere stránky a pravidla aplikace. Tabulky a jejich řádky zůstanou.",
      "uninstallNoteBefore": "Odebere stránky a pravidla aplikace. Tabulky a jejich řádky zůstanou – byly tu před aplikací.",
      "uploadNewer": "Nahrát novější verzi",
      "versionOnly": "Verze {version}"
    },
    "data": {
      "before": "{count, plural, one {# tabulka} few {# tabulky} many {# tabulky} other {# tabulek}}. {before} z nich tu byly před aplikací."
    }
  },
  "publicWider": {
    "title": "Ukazuje návštěvníkům víc",
    "intro": "Tato verze mění {count, plural, one {veřejný endpoint} few {veřejné endpointy} many {veřejné endpointy} other {veřejné endpointy}}, které návštěvníci už používají, takže by viděli nebo mohli víc:",
    "columns": "ukazuje {columns}",
    "methods": "přijímá {methods}",
    "rows": "propustí víc řádků",
    "more": "dosáhne na víc",
    "allow": "Povolit",
    "hold": "Zaškrtněte „Povolit“, aby návštěvníci viděli víc, nebo ponechte běžící verzi.",
    "notYours": "Povolit to může jen ten, kdo smí spravovat klíče API."
  },
  "exportEverything": {
    "title": "Exportovat vše",
    "subtitle": "Jeden soubor se vším, co jste v této instalaci vytvořili.",
    "superAdminOnly": "Exportovat vše může jen superadministrátor.",
    "hub": {
      "heading": "Exportovat vše",
      "body": "Jeden soubor se vším, co jste v této instalaci vytvořili, k uschování nebo k přesunu na jiného hostitele.",
      "cta": "Otevřít export"
    },
    "holds": {
      "title": "Co stažený soubor obsahuje",
      "pages": "Stránky",
      "tables": "Nastavení tabulek",
      "roles": "Role",
      "views": "Pohledy",
      "apps": "Nastavení aplikací",
      "files": "Nahrané soubory"
    },
    "inFile": "V souboru",
    "leftOut": "Vynecháno",
    "out": {
      "passwords": "Hesla lidí",
      "secrets": "Tajné údaje a klíče",
      "rows": "Řádky databáze, pokud {link}",
      "rowsLink": "databázi exportujete"
    },
    "downloadEverything": "Stáhnout vše",
    "startFailed": "Export se nepodařilo spustit.",
    "expired": "Platnost souboru vypršela dřív, než byl stažen. Stáhněte vše znovu.",
    "failed": "Soubor se nepodařilo vytvořit.",
    "preparing": "Připravujeme váš soubor… {percent} %",
    "progressLabel": "Příprava souboru",
    "ready": "Připraveno · {size}",
    "download": "Stáhnout",
    "copyLabel": "Zkopírovat příkaz",
    "copied": "Zkopírováno",
    "copy": "Kopírovat",
    "move": {
      "title": "Přesun na jiného hostitele",
      "server": "Na vlastním serveru",
      "desktop": "V aplikaci pro počítač",
      "desktopItem": "Otevřít projekt",
      "desktopLine": "Zvolte {item} a vyberte soubor."
    },
    "putOnline": {
      "title": "Zveřejnit na internetu",
      "line": "Provozujte tuto instalaci na vlastní veřejné adrese."
    },
    "desktop": {
      "title": "Exportovat tento projekt…",
      "line": "Na tomto počítači si projekt vytvoří vlastní soubor: v Designeru otevřete nabídku projektu (jeho název vlevo nahoře) a zvolte Exportovat tento projekt….",
      "open": "Otevřít Designer"
    }
  },
  "ownCode": {
    "addOnsOff": "Nahrávání je na tomto serveru vypnuto jeho provozovatelem. Doplňky instalujte z katalogu.",
    "appsOff": "Nahrávání je na tomto serveru vypnuto jeho provozovatelem. Aplikace instalujte z katalogu."
  },
  "operatorHidden": {
    "title": "Vaše veřejné stránky skryl provozovatel.",
    "reason": "Důvod: {reason}",
    "reply": "Pokud jde o omyl, odpovězte na e-mail provozovatele.",
    "chip": "Skryto"
  }
} as const;
