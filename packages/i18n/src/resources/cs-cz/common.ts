// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "Zavřít",
    "notifications": "Oznámení",
    "retry": "Zkusit znovu",
    "undo": "Vrátit zpět",
    "close": "Zavřít",
    "cancel": "Zrušit",
    "back": "Zpět",
    "loading": "Načítání",
    "clearSearch": "Vymazat hledání",
    "clear": "Vymazat",
    "save": "Uložit",
    "supabasePoolerUser": "U pooleru Supabase je uživatel role, tečka a reference vašeho projektu – například adminium_rw.abcdefghijklmnop – a heslo je heslo této role."
  },
  "auth": {
    "headline": "Proměňte jakoukoli databázi v přehledový panel.",
    "description": "Připojte PostgreSQL a Adminium vygeneruje přizpůsobitelnou administrátorskou aplikaci, která respektuje oprávnění — bez psaní kódu.",
    "trust": "Open source · Vlastní hosting · Vaše data zůstávají vaše",
    "signIn": {
      "title": "Vítejte zpět",
      "subtitle": "Přihlaste se ke svému serveru Adminium.",
      "passwordSetTitle": "Heslo uloženo",
      "passwordSetSubtitle": "Přihlaste se svým e-mailem a heslem, které jste právě zvolili.",
      "email": "E-mail",
      "emailInvalid": "Zadejte platnou e-mailovou adresu.",
      "password": "Heslo",
      "passwordRequired": "Zadejte své heslo.",
      "showPassword": "Zobrazit heslo",
      "hidePassword": "Skrýt heslo",
      "remember": "Zůstat přihlášen(a)",
      "forgot": "Zapomněli jste?",
      "submit": "Přihlásit se",
      "invalid": "Neplatný e-mail nebo heslo.",
      "rateLimited": "Příliš mnoho pokusů — zkuste to znovu za minutu.",
      "failed": "Přihlášení se nezdařilo. Zkontrolujte připojení a zkuste to znovu.",
      "identifier": "E-mail nebo přihlašovací jméno",
      "identifierInvalid": "Zadejte svůj e-mail nebo přihlašovací jméno.",
      "invalidIdentifier": "Přihlašovací jméno nebo e-mail a heslo si neodpovídají.",
      "passwordSetSubtitleName": "Přihlaste se e-mailem nebo přihlašovacím jménem a heslem, které jste si právě zvolili.",
      "haveCode": "Máte kód?",
      "idle": "Byli jste odhlášeni po chvíli nečinnosti. Na obrazovce nic nezůstalo.",
      "kept": "Jste odhlášeni, ale v tomto zařízení zůstaly záznamy, které se nikdy neodeslaly. Smažete je zavřením všech ostatních karet tohoto webu."
    },
    "forgot": {
      "title": "Obnovení hesla",
      "subtitle": "Zadejte svůj e-mail a pošleme vám odkaz pro obnovení.",
      "email": "E-mail",
      "emailInvalid": "Zadejte platnou e-mailovou adresu.",
      "submit": "Odeslat odkaz pro obnovení",
      "sentTitle": "Zkontrolujte svůj e-mail",
      "sentBody": "Odkaz pro obnovení jsme odeslali na {email}. Jeho platnost vyprší za 15 minut.",
      "resendHint": "Nepřišel vám e-mail?",
      "resend": "Odeslat znovu",
      "back": "Zpět na přihlášení",
      "done": "Zpět na přihlášení",
      "rateLimited": "Příliš mnoho požadavků — zkuste to později.",
      "failed": "Něco se pokazilo. Zkuste to znovu.",
      "smtpUnconfigured": "Toto Adminium nemá nastavený e-mailový server, takže nemůže odeslat odkaz pro obnovení hesla. Požádejte správce, aby vám heslo obnovil.",
      "subtitleName": "Zadejte svůj e-mail nebo přihlašovací jméno.",
      "nameSentTitle": "Co bude dál",
      "nameSentBody": "Pokud má tento účet e-mailovou adresu, odkaz pro obnovení je na cestě. Pokud se přihlašujete jménem a e-mail nemáte, požádejte zaměstnavatele o nový přihlašovací odkaz."
    },
    "reset": {
      "title": "Zvolte si heslo",
      "subtitle": "Musí mít alespoň {min} znaků.",
      "password": "Heslo",
      "confirm": "Potvrzení hesla",
      "showPassword": "Zobrazit heslo",
      "hidePassword": "Skrýt heslo",
      "strength": "Síla hesla",
      "weak": "Slabé",
      "fair": "Ucházející",
      "good": "Dobré",
      "strong": "Silné",
      "tooShort": "Použijte alespoň {min} znaků.",
      "mismatch": "Hesla se neshodují.",
      "submit": "Uložit heslo",
      "failed": "Nepodařilo se uložit. Zkuste to znovu."
    },
    "otp": {
      "title": "Dvoufázové ověření",
      "subtitle": "Zadejte 6místný kód z ověřovací aplikace.",
      "code": "Jednorázový kód",
      "recoveryCode": "Záložní kód",
      "useRecovery": "Ztratili jste zařízení? Použijte záložní kód",
      "useAuthenticator": "Použít místo toho ověřovací aplikaci",
      "submit": "Ověřit",
      "invalid": "Tento kód nefunguje. Zkuste to znovu.",
      "failed": "Ověření se nezdařilo. Zkontrolujte připojení a zkuste to znovu."
    },
    "staff": {
      "subtitle": "{app} · Přihlášení personálu",
      "shared": "Sdílený tablet? Každý se přihlašuje vlastním účtem.",
      "remember": "Zůstat přihlášen na tomto tabletu",
      "invalid": "Nepodařilo se vás přihlásit. Zkontrolujte e-mail a heslo a zkuste to znovu.",
      "rateLimited": "Příliš mnoho pokusů. Zkuste to znovu za minutu.",
      "offline": "{app} není dostupná. Zkontrolujte síť.",
      "opening": "Otevírá se {app}…",
      "openingApp": "Otevírá se aplikace…",
      "signedInAs": "Přihlášen(a) jako {name}",
      "codeInvalid": "Kód nefungoval. Zkuste nejnovější z vaší aplikace."
    }
  },
  "slipCode": {
    "title": "Zadejte svůj kód",
    "subtitle": "Najdete ho na lístku od svého zaměstnavatele.",
    "label": "Kód",
    "invalid": "Zadejte kód ze svého lístku.",
    "submit": "Pokračovat",
    "back": "Zpět na přihlášení",
    "failedTitle": "Tento kód nefunguje",
    "failedBody": "Porovnejte ho s lístkem. Pokud stále nefunguje, požádejte zaměstnavatele o nový."
  },
  "confirmPerson": {
    "title": "Je toto váš záznam zaměstnance?",
    "checking": "Zjišťujeme, kdo je přihlášen…",
    "signedOutBody": "Pro odpověď se přihlaste vlastním účtem. Dokud to neuděláte, nic se nezmění.",
    "signIn": "Přihlásit se",
    "signedInBody": "Jste přihlášeni jako {name}. Odpovědí ano propojíte záznam zaměstnance u vašeho zaměstnavatele s tímto účtem. Udělejte to, jen pokud vás o to zaměstnavatel požádal.",
    "confirm": "Ano, to jsem já",
    "otherAccount": "Použít jiný účet",
    "doneTitle": "Jste propojeni",
    "doneBody": "Váš záznam zaměstnance nyní patří k tomuto účtu.",
    "deadTitle": "Tento odkaz nefunguje",
    "deadBody": "Možná vypršel, už byl použit, byl nahrazen novějším nebo je určen pro jiný účet. Požádejte zaměstnavatele o nový, nebo se přihlaste jiným účtem.",
    "failed": "To se nepovedlo. Zkuste to znovu.",
    "retry": "Zkusit znovu",
    "continue": "Pokračovat"
  },
  "nav": {
    "home": "Domů",
    "primary": "Hlavní",
    "account": "Účet",
    "signOut": "Odhlásit se",
    "empty": "Jakmile připojíte databázi, objeví se zde stránky.",
    "connection": {
      "shared": "Sdílené",
      "unnamed": "Připojení"
    },
    "imports": "Import dat",
    "exports": "Exporty dat",
    "emailTemplates": "E-mailové šablony",
    "invoices": "Faktury",
    "reportBuilder": "Tvorba sestav",
    "automations": "Automatizace",
    "translations": "Překlady",
    "workflowLogs": "Protokoly postupů",
    "notificationSettings": "Nastavení oznámení",
    "scheduledReports": "Naplánované sestavy",
    "group": {
      "workspace": "Stránky",
      "library": "Knihovna",
      "planning": "Plánování",
      "people": "Lidé",
      "account": "Účet"
    },
    "back": "Zpět",
    "team": "Lidé",
    "roles": "Role a oprávnění",
    "audit": "Auditní log",
    "security": "Heslo a relace",
    "files": "Soubory",
    "addOnSettings": "Nastavení: {name}",
    "emptyWithheld": "S vaší rolí zatím nebyly sdíleny žádné stránky. Požádejte o přístup správce.",
    "emptyConnected": "Stránky se zde objeví, jakmile budou vytvořeny z připojené databáze.",
    "app": {
      "openStaff": "Otevřít obrazovky pro personál",
      "openStaffInstance": "Otevřít obrazovky pro personál · {instance}"
    },
    "drawerTitle": "Navigace",
    "emptyPartsOff": "Právě pro vás není nic zapnuto. Obraťte se na správce.",
    "teams": "Týmy",
    "otherDatabases": "Ostatní databáze",
    "recordKeeping": "Vedení záznamů",
    "texts": "SMS",
    "legalTexts": "Právní texty",
    "analytics": "Analytika",
    "mailboxes": "Poštovní schránky"
  },
  "apps": {
    "frame": {
      "noFrames": "Tato aplikace vyžaduje prohlížeč s podporou rámců."
    }
  },
  "topbar": {
    "search": "Hledat…",
    "notifications": "Oznámení",
    "notificationsUnread": "Oznámení, nepřečtená: {count}",
    "notificationsLoading": "Načítání oznámení",
    "notificationsError": "Oznámení se nepodařilo načíst.",
    "notificationsEmpty": "Vše vyřízeno.",
    "theme": "Přepnout světlý / tmavý režim",
    "userMenu": "Nabídka účtu",
    "profile": "Profil",
    "preferences": "Předvolby",
    "studio": "Administrace",
    "dataConnections": "Datová připojení",
    "workspaceSettings": "Nastavení serveru",
    "help": "Centrum nápovědy",
    "askForHelp": "Požádat o pomoc",
    "changelog": "Novinky",
    "signOut": "Odhlásit se",
    "toggleSidebar": "Přepnout postranní panel",
    "payments": "Platby",
    "putOnline": "Zveřejnit na internetu…",
    "shipping": "Doprava"
  },
  "palette": {
    "dialog": "Paleta příkazů",
    "placeholder": "Zadejte příkaz nebo hledejte…",
    "navigate": "Navigace",
    "actions": "Akce",
    "askAi": "Zeptat se AI",
    "shortcuts": "Klávesové zkratky",
    "signOut": "Odhlásit se",
    "themeDark": "Tmavý režim",
    "themeLight": "Světlý režim",
    "footerNavigate": "navigace",
    "footerOpen": "vybrat",
    "footerClose": "zavřít",
    "recent": "Nedávné",
    "searching": "Hledání záznamů…",
    "records": "Záznamy",
    "empty": "Žádné výsledky pro „{query}“",
    "apps": "Aplikace"
  },
  "shortcuts": {
    "title": "Klávesové zkratky",
    "subtitle": "Pracujte v Adminiu rychleji",
    "close": "Zavřít",
    "dismiss": "Zavřít nebo zrušit",
    "palette": "Otevřít paletu příkazů",
    "panel": "Zobrazit panel zkratek",
    "search": "Přejít na hledání",
    "sidebar": "Přepnout postranní panel",
    "studio": "Přejít do Administrace",
    "theme": "Přepnout světlý / tmavý režim",
    "then": "pak",
    "footerPre": "Stiskněte",
    "footerPost": "a tento panel kdykoli otevřete."
  },
  "states": {
    "checked": "zkontrolováno před 8 s",
    "diagnostics": "Diagnostika",
    "reference": {
      "label": "Reference",
      "copy": "Kopírovat referenci",
      "copied": "Zkopírováno",
      "hint": "Uveďte ji při hlášení problému — protokol vašeho serveru obsahuje stejné ID."
    },
    "notFound": {
      "title": "Stránka nenalezena",
      "body": "Tuto stránku se nám nepodařilo najít. Mohla být přesunuta, nebo je odkaz poškozený.",
      "primary": "Zpět na přehled",
      "secondary": "Kontaktovat podporu"
    },
    "forbidden": {
      "title": "Nemáte přístup",
      "body": "Tato stránka je omezená. Požádejte správce, aby vám přístup udělil.",
      "primary": "Požádat o přístup",
      "secondary": "Zpět"
    },
    "error": {
      "title": "Něco se pokazilo",
      "body": "Při zpracování tohoto požadavku došlo v Adminiu k neočekávané chybě. Podrobnosti najdete v protokolu serveru.",
      "primary": "Zkusit znovu"
    },
    "dbUnreachable": {
      "title": "Databáze je nedostupná",
      "body": "K databázi prod-db se nepodařilo připojit. Jakmile se připojení obnoví, vaše přehledy budou fungovat dál.",
      "primary": "Zkusit připojení znovu",
      "secondary": "Upravit připojení",
      "diag": {
        "status": "vypršel časový limit (10s)",
        "hint": "povolte 52.9.14.2 a zkuste znovu"
      }
    },
    "maintenance": {
      "title": "Plánovaná údržba",
      "body": "Adminium prochází údržbou a brzy bude zpět. Děkujeme za trpělivost.",
      "primary": "Zobrazit stav"
    },
    "rateLimited": {
      "title": "Dosažen limit požadavků",
      "body": "Příliš mnoho požadavků v krátkém čase. Počkejte pár minut a zkuste to znovu.",
      "primary": "Zkusit znovu",
      "secondary": "Zpět"
    },
    "offline": {
      "title": "Jste offline",
      "body": "Zkontrolujte připojení k internetu. Až budete zpět online, Adminium se připojí automaticky.",
      "primary": "Zkusit hned znovu",
      "banner": "Jste offline — zkoušíme se znovu připojit…"
    },
    "expiredLink": {
      "title": "Platnost tohoto odkazu vypršela",
      "body": "Přihlašovací odkazy platí 10 minut. Pro pokračování si nechte poslat nový.",
      "primary": "Poslat nový odkaz",
      "secondary": "Zpět na přihlášení"
    },
    "expiredSession": {
      "title": "Platnost vaší relace vypršela",
      "body": "Z bezpečnostních důvodů jsme vás po delší nečinnosti odhlásili. Přihlaste se a pokračujte tam, kde jste skončili.",
      "primary": "Přihlásit se znovu"
    },
    "emptyNoSources": {
      "title": "Zatím žádné zdroje dat",
      "body": "Připojte databázi a Adminium vygeneruje váš první administrační přehled.",
      "primary": "Připojit databázi",
      "secondary": "Importovat ukázková data"
    },
    "emptyNoPages": {
      "title": "Zatím žádné stránky",
      "body": "Databáze je připojená, ale zatím z ní nebyly vytvořeny žádné stránky. Vytvořte je v Administraci, nebo nainstalujte aplikaci."
    },
    "emptyWithheld": {
      "title": "Zatím s vámi nebyly sdíleny žádné stránky",
      "body": "S vaší rolí zatím nebyly sdíleny žádné stránky. Požádejte o přístup správce."
    },
    "readOnly": {
      "title": "Režim jen pro čtení",
      "body": "Na tomto serveru máte roli Viewer. Přehledy si můžete procházet, ale úpravy a destruktivní akce jsou vypnuté.",
      "primary": "Požádat o práva k úpravám",
      "secondary": "Rozumím"
    },
    "suspended": {
      "title": "Tento server je pozastavený",
      "body": "Tento server pozastavil správce. Vaše data zůstávají zachována — o obnovení přístupu požádejte vlastníka serveru.",
      "primary": "Kontaktovat vlastníka",
      "secondary": "Zpět"
    },
    "connectionPaused": {
      "title": "Toto připojení je pozastavené",
      "body": "Správce pozastavil databázi, ze které tato stránka čte, takže se teď nenačítají žádná data. Nic se nesmazalo – vše se vrátí, jakmile se připojení obnoví v Administraci → Datová připojení.",
      "secondary": "Zpět"
    },
    "appDisabled": {
      "title": "Tato aplikace je vypnutá",
      "body": "Správce aplikaci vypnul. Nic nebylo smazáno — zapněte ji v Administraci → Aplikace.",
      "secondary": "Zpět"
    },
    "screensOff": {
      "title": "Tyto obrazovky jsou vypnuté",
      "body": "Obrazovky pro personál této aplikace jsou vypnuté. Nic nebylo smazáno — zapněte je v Administraci → Aplikace.",
      "secondary": "Zpět"
    },
    "appExternal": {
      "title": "Tato aplikace se otevírá samostatně",
      "body": "Otevírá se na vlastní adrese, ne v dashboardu.",
      "primary": "Otevřít"
    },
    "partOff": {
      "title": "Tato část aplikace je vypnutá",
      "body": "Správce tuto část aplikace vypnul. Nic nebylo smazáno — zapněte ji v Administraci → Aplikace, v oddílu Části.",
      "secondary": "Zpět"
    },
    "partsOff": {
      "title": "Nic pro vás není zapnuto",
      "body": "Každá vaše role patří k části aplikace, která je právě vypnutá. Nic nebylo smazáno. Požádejte správce, aby tuto část zapnul nebo vám přidělil jinou roli."
    },
    "outdated": {
      "title": "Tato stránka je zastaralá",
      "body": "Adminium se pravděpodobně aktualizovalo, zatímco byla stránka otevřená, a část stránky už neexistuje. Chcete-li pokračovat, načtěte stránku znovu.",
      "primary": "Načíst znovu"
    }
  },
  "notFound": {
    "title": "Tato stránka se ztratila",
    "body": "Stránka, kterou hledáte, neexistuje nebo byla přesunuta. Zkontrolujte adresu, nebo se vraťte na svůj přehled.",
    "errorLine": "Chyba 404",
    "searchPlaceholder": "Hledat stránku…",
    "matches": "Odpovídající stránky",
    "popular": "Oblíbené cíle",
    "goBack": "Zpět",
    "backToDashboard": "Zpět na přehled",
    "noMatches": "Dotazu „{query}“ neodpovídají žádné stránky"
  },
  "page": {
    "emptyLayout": {
      "title": "Tato stránka zatím nemá co zobrazit",
      "board": "Připojte ji k tabulce se stavovým sloupcem a její řádky se stanou kartami seskupenými do sloupců.",
      "calendar": "Připojte ji k tabulce se sloupcem data a její řádky se stanou událostmi v měsíční mřížce.",
      "scheduler": "Připojte ji k tabulce se sloupcem data a osobou, kterou plánujete, a její řádky se stanou směnami na časové ose.",
      "action": "Otevřít nastavení stránky",
      "askAdmin": "Požádejte správce o dokončení jejího nastavení."
    },
    "invalid": {
      "title": "Konfigurace této stránky je neplatná",
      "body": "Uložený dokument stránky neprošel validací a nelze jej vykreslit."
    },
    "renderError": {
      "title": "Tuto stránku se nepodařilo vykreslit"
    },
    "tooNew": {
      "title": "Tato stránka vyžaduje novější Adminium",
      "body": "Tato stránka byla uložena s verzí konfigurace {version}, ale tento build rozumí nejvýše verzi {latest}. Aktualizujte Adminium, abyste ji otevřeli."
    },
    "unknownTemplate": {
      "title": "Neznámá šablona stránky",
      "body": "Tato stránka používá šablonu, kterou tento build nezná. Může pocházet z novějšího Adminia nebo z rozšíření, které není nainstalované."
    },
    "linkFilters": {
      "pending": "Používají se filtry odkazu",
      "failedTitle": "Filtry tohoto odkazu nešlo použít",
      "failedBody": "Seznam se nezobrazuje, aby se nezaměnil s filtrovaným.",
      "showAll": "Zobrazit celý seznam",
      "group": "Filtry z odkazu"
    },
    "settingsLoading": "Načítání nastavení"
  },
  "mutation": {
    "created": "Záznam vytvořen",
    "updated": "Záznam aktualizován",
    "deleted": "Záznam smazán"
  },
  "undo": {
    "done": "Změna vrácena zpět",
    "failed": "Tuto změnu se nepodařilo vrátit zpět"
  },
  "projectAction": {
    "done": "{label}: hotovo",
    "failed": "Akci {label} se nepodařilo dokončit",
    "menu": "Akce",
    "run": "Spustit",
    "selected": "{count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}}"
  },
  "prefs": {
    "theme": {
      "label": "Motiv",
      "light": "Světlý",
      "dark": "Tmavý",
      "system": "Podle systému"
    },
    "accent": {
      "label": "Barva zvýraznění",
      "indigo": "Indigová",
      "blue": "Modrá",
      "teal": "Modrozelená",
      "violet": "Fialová",
      "rose": "Růžová",
      "red": "Červená",
      "orange": "Oranžová",
      "black": "Černá"
    },
    "density": {
      "label": "Hustota",
      "comfortable": "Pohodlná",
      "compact": "Kompaktní"
    },
    "locale": {
      "label": "Jazyk",
      "directionNote": "Směr textu: zprava doleva (nastaveno automaticky podle jazyka)",
      "communityDraft": "Tento překlad je komunitní návrh — zatím jej nezkontroloval rodilý mluvčí."
    }
  },
  "account": {
    "title": "Účet",
    "subtitle": "Identita vaší aktuální relace. Předvolby zobrazení a nastavení oznámení spravujete na samostatných stránkách.",
    "preferencesLink": "Předvolby",
    "notificationsLink": "Nastavení oznámení",
    "name": "Jméno",
    "email": "E-mail",
    "roles": "Role",
    "twoFactor": "Dvoufázové ověření",
    "on": "Zapnuto",
    "off": "Vypnuto",
    "nameRequired": "Zadejte své jméno.",
    "confirmPassword": "Současné heslo",
    "confirmPasswordHelper": "Potvrďte svou totožnost, než se změní vaše přihlašovací adresa.",
    "save": "Uložit změny",
    "saveFailed": "Váš profil se nepodařilo uložit",
    "saved": "Profil aktualizován",
    "accessTitle": "Přístup",
    "accessSubtitle": "Co tento účet smí a jak prokazuje svou totožnost.",
    "rolesHelper": "Role uděluje správce a z vlastního účtu je nelze změnit.",
    "manageTwoFactor": "Spravovat",
    "setUpTwoFactor": "Nastavit",
    "securityLink": "Heslo a relace",
    "preferences": {
      "title": "Předvolby",
      "subtitle": "Jak Adminium vypadá a v jakém jazyce se vám zobrazuje — na tomto i na každém dalším zařízení, kde se přihlásíte.",
      "workspaceDefault": "Výchozí nastavení serveru",
      "personal": "Osobní",
      "usingDefault": "Používá se výchozí nastavení serveru ({value})",
      "reset": "Vrátit na výchozí nastavení serveru",
      "resetFailed": "Tuto předvolbu se nepodařilo obnovit. Zkuste to znovu.",
      "appliesInstantly": "Změny se projeví okamžitě a uloží se do vašeho profilu."
    },
    "emailHelperLink": "Slouží k přihlášení. Ke změně potřebujete heslo a odkaz zaslaný na novou adresu.",
    "savedProfileBody": "Vaše nové údaje se na tomto serveru už používají.",
    "emailPendingTitle": "Zkontrolujte svou novou adresu",
    "emailPendingBody": "Na adresu {email} jsme poslali odkaz. Dokud ho neotevřete, přihlašujte se dál pomocí {current}.",
    "confirmEmail": {
      "action": "Potvrdit adresu",
      "back": "Zpět na váš účet",
      "body": "Adresa z vašeho e-mailu se stane přihlašovací adresou tohoto účtu.",
      "doneBody": "Od této chvíle se přihlašujte novou adresou.",
      "doneTitle": "Adresa změněna",
      "failedBody": "Možná vypršel, byl nahrazen novějším nebo patří k jinému účtu. Nový si můžete vyžádat na stránce svého účtu.",
      "failedTitle": "Tento odkaz nefunguje",
      "takenBody": "Tato adresa nyní patří jinému účtu. Na stránce svého účtu zvolte jinou.",
      "title": "Potvrďte svou novou adresu"
    }
  },
  "settings": {
    "defaults": {
      "title": "Globální výchozí nastavení",
      "subtitle": "Výchozí vzhled a jazyk pro celý server.",
      "explainer": "Tato výchozí nastavení platí pro všechny uživatele, dokud si je nepřenastaví. Každý si může nastavit vlastní předvolby v Profil → Předvolby — osobní předvolby mají pro daného uživatele vždy přednost.",
      "appearanceHeading": "Výchozí vzhled",
      "languageHeading": "Výchozí jazyk a region",
      "adoption": "Tímto výchozím nastavením se řídí {following, number} z {total, plural, one {# uživatele} few {# uživatelů} many {# uživatele} other {# uživatelů}}.",
      "weekStartNote": "Začátek týdne a formáty čísel se řídí jazykem.",
      "save": "Uložit výchozí nastavení",
      "saved": "Výchozí nastavení serveru aktualizována",
      "saveFailed": "Výchozí nastavení serveru se nepodařilo uložit. Zkuste to znovu.",
      "liveNote": "Uložení rozešle změnu naživo — přihlášení uživatelé, kteří se řídí výchozím nastavením, ji uvidí bez opětovného načtení.",
      "workspaceView": {
        "label": "Pracovní prostory v nabídce"
      }
    },
    "notifications": {
      "subtitle": "Zvolte, o čem a jak budete informováni",
      "matrixLabel": "Upozornit mě na",
      "rowHeader": "Událost",
      "saving": "Ukládání…",
      "saved": "Uloženo",
      "unavailable": "Zatím není k dispozici",
      "loading": "Načítání předvoleb",
      "errorTitle": "Tato nastavení se nepodařilo načíst",
      "emptyTitle": "Zatím není co nastavovat",
      "emptyBody": "Události oznámení se zde objeví, jakmile budou jejich producenti nasazeni.",
      "saveFailed": "Tuto změnu se nepodařilo uložit."
    },
    "translations": {
      "locales": {
        "heading": "Dostupné jazyky",
        "help": "Vypnutím jazyka jej odeberete ze všech nabídek jazyků. Komu je už nastavený, tomu zůstane, dokud si nezvolí jiný."
      },
      "locale": {
        "builtin": "Vestavěný",
        "custom": "Vlastní",
        "overrides": "{count, plural, =0 {žádný vlastní text} one {# vlastní text} few {# vlastní texty} many {# vlastního textu} other {# vlastních textů}}",
        "enable": "Zapnout",
        "disable": "Vypnout",
        "delete": "Smazat",
        "deleted": "Jazyk odebrán",
        "deletedDetail": "{users, plural, one {# člověk se vrátil} few {# lidé se vrátili} many {# člověka se vrátilo} other {# lidí se vrátilo}} k výchozímu jazyku serveru; {strings, plural, one {smazán # překlad} few {smazány # překlady} many {smazáno # překladu} other {smazáno # překladů}}.",
        "deleteFailed": "Tento jazyk se nepodařilo odebrat",
        "add": "Přidat jazyk",
        "added": "Jazyk přidán",
        "create": "Přidat",
        "id": "Kód jazyka",
        "intlTag": "Pravidla formátování podle",
        "native": "Název v daném jazyce",
        "english": "Název anglicky",
        "dir": "Směr textu",
        "ltr": "Zleva doprava",
        "rtl": "Zprava doleva",
        "font": "Písmo",
        "latin": "Latinka",
        "arabic": "Arabské",
        "cjk": "Čínské / japonské / korejské",
        "intlHelp": "Pravidla formátování určují, jak se chovají čísla, data a množná čísla. Vyberte nejbližší jazyk, který je už má — nemusí odpovídat vašemu kódu jazyka."
      },
      "legal": {
        "lockedIn": "Zamčeno v jazyce {language}.",
        "lockedWhy": "Toto jsou texty právní sady, zkontrolované pro každý z jejích 8 jazyků. Zde je změnit nelze; mění je nová verze právní sady a aplikace je čtou ze sady.",
        "write": "Napsat…",
        "writeTitle": "Napsat zamčený text v jazyce {language}",
        "wording": "Právní znění",
        "why": "Toto je znění zákona. Právní sada ho dodává zkontrolované v 8 jazycích; {language} mezi ně nepatří, takže ho napíšete jednou a prohlásíte, že za něj odpovídáte.",
        "english": "Angličtina",
        "model": "vzor, podle kterého psát",
        "checked": "zkontrolováno",
        "whyLocked": "Proč zamčeno",
        "whyLockedText": "Co musí firma sdělit zákazníkům, slovy zkontrolovanými podle zákona.",
        "never": "Vyplnit pomocí AI nikdy nepíše zamčené texty a Export pro Adminium je nikdy nenabízí.",
        "type": "Pro potvrzení napište tuto větu",
        "copy": "Kopírovat větu",
        "matches": "Shoduje se. Uložit je zapnuto.",
        "notYet": "Zatím se neshoduje. Uložit zůstane vypnuté, dokud se neshoduje.",
        "audit": "Uloženo v protokolu auditu s vaším jménem, časem, větou a textem.",
        "cancel": "Zrušit",
        "save": "Uložit zamčený text",
        "saved": "Zamčený text uložen"
      }
    }
  },
  "onboarding": {
    "title": "Začínáme",
    "subtitle": "Několik kroků k přípravě vašeho serveru.",
    "loading": "Načítání kontrolního seznamu…",
    "welcome": "Vítejte v Adminiu, {name} 👋",
    "progressBody": "Dokončili jste {done} z {total} kroků nastavení. Dokončete zbytek a odemkněte vše.",
    "completeBody": "Hotovo — váš server je plně nastaven.",
    "ringLabel": "{done} z {total} kroků dokončeno",
    "done": "Hotovo",
    "skip": "Zatím přeskočit",
    "goToWorkspace": "Přejít na přehled",
    "help": {
      "title": "Potřebujete pomoc?",
      "body": "Rádi vám pomůžeme s rychlým nastavením."
    },
    "steps": {
      "connectDatabase": {
        "title": "Připojit databázi",
        "desc": "Nasměrujte Adminium na svou databázi Postgres, MySQL nebo SQLite — stačí i role jen pro čtení.",
        "time": "5 min",
        "action": "Připojit"
      },
      "chooseTables": {
        "title": "Vyberte tabulky",
        "desc": "Vyberte, které tabulky se stanou stránkami — osobní údaje jsou ve výchozím nastavení maskovány.",
        "time": "2 min",
        "action": "Vybrat"
      },
      "inviteTeammates": {
        "title": "Pozvat členy týmu",
        "desc": "Přizvěte svůj tým k prozkoumávání a spolupráci.",
        "time": "2 min",
        "action": "Pozvat"
      },
      "workspaceDefaults": {
        "title": "Nastavit výchozí hodnoty serveru",
        "desc": "Motiv, akcent, hustota a jazyk pro všechny.",
        "time": "1 min",
        "action": "Nastavit"
      }
    },
    "entry": {
      "wayBack": "Začínáme · {done}/{total}",
      "dismiss": "Skrýt kontrolní seznam",
      "continue": "Pokračovat v nastavení",
      "banner": "Dokončete nastavení serveru — hotovo {done} z {total} kroků."
    },
    "timeZone": {
      "question": "Hodiny vašeho serveru ukazují {zone}. Jaký čas čtou vaši zákazníci?",
      "desc": "E-maily a připomínky uvádějí časy v tomto časovém pásmu.",
      "label": "Časové pásmo",
      "noMatch": "Žádné odpovídající časové pásmo",
      "save": "Uložit",
      "failed": "Časové pásmo se nepodařilo uložit. Zkuste to znovu.",
      "choose": "Vybrat"
    },
    "desktopSetup": {
      "title": "Vítejte v Adminiu",
      "subtitle": "Čtyři krátké kroky a Adminium z vaší databáze postaví administrační aplikaci. Vše zůstává v tomto počítači.",
      "progress": "Průběh nastavení",
      "back": "Zpět",
      "continue": "Pokračovat",
      "createAccount": "Vytvořit účet a pokračovat",
      "step": {
        "location": "Vítejte",
        "database": "Vaše první databáze",
        "account": "Váš účet",
        "generate": "Generovat"
      },
      "dataDir": {
        "heading": "Kam má Adminium ukládat vaše data?",
        "description": "Vaše databáze, nastavení i zálohy žijí v této složce. Vše zůstává v tomto počítači — nikam se nic nenahrává.",
        "label": "Složka s daty",
        "loading": "Načítá se aktuální umístění…",
        "pending": "Adminium se po pokračování restartuje, aby přešlo do této složky.",
        "change": "Změnit…",
        "revert": "Vrátit zpět",
        "dialogTitle": "Vyberte, kam má Adminium ukládat vaše data",
        "cloudSyncTitle": "Tato složka se synchronizuje do cloudu",
        "cloudSyncWarning": "Adminium ukládá data do souborů SQLite. {provider} synchronizuje soubory ve složce „{folder}“ tak, že je na pozadí kopíruje, což může poškodit otevřenou databázi — a bez varování ztratit data. Zvolte složku mimo {provider}.",
        "chooseAnother": "Zvolit jinou složku",
        "useAnyway": "Přesto ji použít — beru riziko na vědomí",
        "unusableTitle": "Adminium tuto složku nemůže použít",
        "failed": "Adminium tuto složku nemohlo použít."
      },
      "source": {
        "heading": "Z čeho má Adminium stavět?",
        "description": "Adminium přečte schéma databáze a vygeneruje z něj administrační aplikaci. Další databáze můžete přidat později.",
        "groupLabel": "Zdroj databáze",
        "local": {
          "title": "Vytvořit novou místní databázi",
          "description": "Začněte od nuly, nebo ze souboru se schématem, který už máte. Databáze se vytvoří ve vaší složce s daty.",
          "name": "Název databáze",
          "namePlaceholder": "Provoz",
          "nameUnusable": "Použijte alespoň jedno písmeno nebo číslici — z toho se sestaví název souboru.",
          "fileHelper": "Vytvoří {file}",
          "schemaLabel": "Začít z",
          "blank": "Prázdné",
          "fromFile": "Souboru se schématem",
          "schemaFile": "Soubor se schématem",
          "schemaFileHelper": ".sql, pg_dump, Prisma, Drizzle, TypeORM, Sequelize, schema.rb, Django nebo JSON Adminia. Adminium jej přeloží do SQLite.",
          "placeholder": "Automaticky vygenerovat ukázkové záznamy",
          "placeholderHelper": "Naimportovali jste schéma bez řádků. Naplňte každou tabulku realistickými ukázkovými daty, aby se vaše přehledy a grafy vykreslily hned."
        },
        "openSqlite": {
          "title": "Otevřít existující soubor SQLite",
          "description": "Nasměrujte Adminium na soubor .sqlite v tomto počítači. Otevře se tam, kde je — nic se nekopíruje ani nepřesouvá.",
          "browse": "Vybrat soubor .sqlite…",
          "change": "Vybrat jiný soubor…",
          "networkTitle": "Tento soubor je na síťovém sdílení",
          "networkBody": "Zamykání SQLite je přes síťová sdílení nespolehlivé a přerušené spojení uprostřed zápisu může databázi poškodit. Kopie na disku tohoto počítače je bezpečnější."
        },
        "remote": {
          "title": "Připojit se k serverové databázi",
          "description": "PostgreSQL nebo MySQL. Vyžaduje dostupnou síťovou databázi; vlastní tabulky Adminia i tak zůstanou v tomto počítači.",
          "networkNote": "Vyžaduje dostupnou síťovou databázi",
          "metaNote": "Vlastní tabulky Adminia — vaše stránky, nastavení a přihlášení — zůstávají tak jako tak ve složce s daty v tomto počítači.",
          "engine": "Engine",
          "name": "Název připojení",
          "namePlaceholder": "Produkce",
          "dsn": "Připojovací řetězec",
          "dsnHelper": "Adminium jej při připojení otestuje. Pokud chcete jen přehledy, použijte roli jen pro čtení."
        },
        "demo": {
          "title": "Prozkoumat ukázkovou databázi",
          "description": "Hotová databáze týmového provozu, abyste viděli, co Adminium postaví, ještě než ho nasměrujete na vlastní data. Kdykoli ji smažete.",
          "unavailable": "Tento build ukázková data neobsahuje, není tedy co načíst. Zvolte některou z možností výše."
        }
      },
      "account": {
        "heading": "Vytvořte si účet",
        "description": "Toto je účet správce této kopie Adminia. Heslo chrání vaše zálohy i všechny, s nimiž sdílíte po síti — při každém spuštění o něj nebudete žádáni.",
        "name": "Vaše jméno",
        "email": "E-mail",
        "password": "Heslo",
        "passwordHelper": "Alespoň {min} znaků.",
        "confirm": "Potvrďte heslo",
        "strength": "Síla hesla",
        "strengthLevels": {
          "weak": "Slabé",
          "fair": "Ucházející",
          "good": "Dobré",
          "strong": "Silné"
        },
        "singleUser": "Přeskočit přihlášení v tomto počítači",
        "singleUserHelper": "Adminium vás zde po otevření přihlásí automaticky. Vypněte to, pokud tento počítač používají i jiní lidé. Změnit to můžete později v Nastavení → Desktop.",
        "locale": "Jazyk",
        "theme": "Vzhled",
        "alreadyExists": "Tato kopie Adminia už účet má. Přihlaste se místo toho jím.",
        "failed": "Adminium nemohlo tento účet vytvořit."
      },
      "generate": {
        "checking": "Ověřuje se připojení…",
        "creating": "Nastavuje se vaše databáze…",
        "introspecting": "Čte se vaše schéma — tabulky, sloupce a vztahy…",
        "working": "Pracuje se…",
        "offlineNote": "Vše se odehrává v tomto počítači.",
        "failedTitle": "Adminium nemohlo tuto databázi nastavit",
        "refusedTitle": "Adminium se k této databázi nemohlo připojit",
        "failedBody": "Něco se pokazilo. Zkuste to znovu.",
        "retry": "Zkusit znovu",
        "changeConnection": "Změnit připojení",
        "connectRefused": "Databáze připojení odmítla.",
        "readFailed": "Adminium nemohlo přečíst tabulky této databáze."
      }
    },
    "connectProvider": {
      "or": "nebo",
      "supabase": {
        "title": "Připojit Supabase",
        "body": "Přihlaste se do Supabase a vyberte projekt.",
        "action": "Připojit Supabase",
        "again": "Připojit Supabase znovu",
        "expired": "Připojení k Supabase vypršelo.",
        "failed": "Supabase se nepodařilo připojit.",
        "connecting": "Připojuje se váš projekt Supabase…",
        "picked": "Vybráno. Do Supabase se přihlásíte, jakmile bude váš účet existovat."
      },
      "existing": {
        "title": "Použít existující projekt",
        "change": "Změnit",
        "label": "Zadejte heslo k databázi projektu {project}",
        "labelNoName": "Zadejte heslo k databázi tohoto projektu",
        "help": "Provozovatel ho nikdy neuvidí: jde přímo do této instalace.",
        "connect": "Připojit",
        "back": "Zpět",
        "failed": "S tímto heslem se připojit nepodařilo. Zkontrolujte ho a zkuste to znovu."
      }
    }
  },
  "views": {
    "baseView": "Všechny záznamy",
    "menuLabel": "Uložené pohledy",
    "saveAs": "Uložit aktuální jako pohled…",
    "updateActive": "Aktualizovat „{name}“",
    "rename": "Přejmenovat…",
    "setDefault": "Nastavit jako výchozí",
    "delete": "Odstranit…",
    "saveTitle": "Uložit pohled",
    "save": "Uložit pohled",
    "renameTitle": "Přejmenovat pohled",
    "saveName": "Uložit název",
    "nameLabel": "Název pohledu",
    "namePlaceholder": "např. Aktivní tento měsíc",
    "nameRequired": "Zadejte název tohoto pohledu.",
    "saveFailed": "Pohled se nepodařilo uložit.",
    "deleteTitle": "Odstranit pohled",
    "deleteBody": "Tímto se odstraní uložený pohled. Vaše data nejsou dotčena.",
    "deletePrompt": "Pro potvrzení zadejte název pohledu",
    "deleteConfirm": "Odstranit pohled",
    "savedToast": "Pohled „{name}“ uložen.",
    "updatedToast": "Pohled „{name}“ aktualizován.",
    "defaultToast": "„{name}“ je nyní výchozí pohled.",
    "deletedToast": "Pohled „{name}“ odstraněn."
  },
  "builder": {
    "view": "Zobrazit",
    "edit": "Upravit",
    "done": "Hotovo",
    "addWidget": "Přidat widget",
    "saveLayout": "Uložit rozvržení",
    "saving": "Ukládání…",
    "savedShort": "Uloženo",
    "options": "Možnosti dashboardu",
    "resetLayout": "Obnovit rozvržení",
    "resetTitle": "Obnovit na sdílené rozvržení?",
    "resetBody": "Tím se odeberou vaše osobní změny a obnoví se dashboard, který vidí všichni. Vaše data nebudou dotčena.",
    "resetConfirm": "Obnovit rozvržení",
    "resetDone": "Rozvržení obnoveno na sdílené výchozí.",
    "sharedNote": "Upravujete sdílený dashboard, který vidí všichni.",
    "personalNote": "Upravujete své osobní rozvržení — tyto změny vidíte jen vy.",
    "sampleNote": "Během úprav karty ukazují ukázková čísla. Vaše data se vrátí, až úpravy dokončíte.",
    "savedShared": "Dashboard uložen pro všechny s přístupem.",
    "empty": "Tento dashboard zatím nemá žádné widgety.",
    "emptyAction": "Přidat widget",
    "palette": {
      "title": "Přidat widget",
      "count": "{count} widgetů",
      "searchLabel": "Hledat widgety",
      "searchPlaceholder": "Hledat widgety…",
      "clear": "Vymazat hledání",
      "noResults": "Žádné widgety neodpovídají „{query}“.",
      "add": "Přidat {name}",
      "added": "{name} přidán."
    },
    "inspector": {
      "title": "Konfigurovat widget",
      "empty": "Tento widget nemá žádné možnosti konfigurace.",
      "locked": "Uzamčeno",
      "lockedHint": "Toto pole je nastaveno zdrojem a nelze jej zde upravit.",
      "selectPlaceholder": "Vybrat…",
      "increment": "Zvýšit",
      "decrement": "Snížit",
      "done": "Hotovo"
    },
    "item": {
      "configure": "Konfigurovat {name}",
      "duplicate": "Duplikovat {name}",
      "remove": "Odebrat {name}",
      "removed": "{name} odebrán.",
      "duplicated": "{name} duplikován.",
      "unboundHint": "Tento widget zobrazuje ukázková data zde i na živé stránce. Otevřete „Konfigurovat“ a připojte ho k tabulce.",
      "unbound": "Ukázková data"
    },
    "families": {
      "kpi": "KPI",
      "charts": "Grafy",
      "tables": "Tabulky",
      "feeds": "Kanály",
      "calendar": "Kalendář",
      "boards": "Nástěnky",
      "geo": "Mapy",
      "media": "Média",
      "communication": "Komunikace",
      "forms": "Formuláře",
      "chrome": "Navigace",
      "system": "Systém",
      "domain": "Doména"
    },
    "versions": "Verze",
    "versionsEmpty": "Zatím žádné uložené verze",
    "saveAsVersion": "Uložit jako verzi",
    "saveVersionTitle": "Uložit verzi",
    "saveVersionBody": "Vytvoří snímek aktuálního dokumentu. Kdykoli jej obnovíte z Verzí.",
    "versionName": "Název verze",
    "versionNamePlaceholder": "např. Před změnou sazeb za Q3",
    "discard": "Zahodit změny",
    "discardTitle": "Zahodit vaše změny?",
    "discardBody": "Nástěnka se vrátí do stavu, v jakém byla při otevření editoru. Vaše data zůstanou beze změny.",
    "discardConfirm": "Zahodit změny",
    "keepEditing": "Pokračovat v úpravách",
    "discarded": "Změny byly zahozeny.",
    "binding": {
      "addFilter": "Přidat filtr",
      "brokenBody": "Už neodpovídá dotazu, kterému tato verze rozumí, takže widget na živé stránce zobrazuje chybu.",
      "brokenTitle": "Dotaz tohoto widgetu je poškozený",
      "bucketColumn": "Sloupec s datem",
      "bucketRequired": "Vyberte sloupec, který nese datum.",
      "bucketUnit": "Časové seskupení",
      "columnNone": "Žádný",
      "columnPlaceholder": "Vyberte sloupec…",
      "connect": "Připojit k datům",
      "edit": "Upravit dotaz",
      "event": {
        "category": "Sloupec s kategorií (volitelné)",
        "date": "Sloupec s datem začátku",
        "end": "Sloupec s datem konce (volitelné)",
        "title": "Sloupec s názvem"
      },
      "filterColumnRequired": "Vyberte sloupec.",
      "filterColumn": "Sloupec",
      "filterListHelper": "Hodnoty oddělte čárkami.",
      "filterOp": "Podmínka",
      "filterValue": "Hodnota",
      "fn": {
        "avg": "Průměr",
        "countDistinct": "Počet různých hodnot",
        "count": "Počet řádků",
        "max": "Maximum",
        "median": "Medián",
        "min": "Minimum",
        "sum": "Součet"
      },
      "groupByColumns": "Sloupce",
      "groupByRequired": "Toto zobrazení potřebuje sloupec pro členění.",
      "groupByRows": "Řádky",
      "groupBy": "Seskupit podle",
      "incompleteBody": "Vyplňte zvýrazněná pole — nedokončený dotaz by na živém dashboardu selhal.",
      "incompleteTitle": "Tento dotaz není dokončený",
      "limit": "Maximální počet načtených řádků",
      "loadingSchema": "Načítání tabulek…",
      "lossyBody": "Některé jeho části — další metriky, řazení nebo vazby na filtry stránky — se zde nezobrazují a při uložení budou zahozeny.",
      "lossyTitle": "Tento dotaz je pokročilejší než editor",
      "measureColumnRequired": "Tento výpočet potřebuje sloupec.",
      "measureColumn": "Ze sloupce",
      "measureFn": "Vypočítat",
      "noConnectionBody": "Widgety lze navázat na data jen na stránce, která patří k některému připojení.",
      "noConnectionTitle": "Tato stránka nemá databázové připojení",
      "noDateColumns": "Tato tabulka nemá žádný sloupec s datem ani časovým razítkem.",
      "noFilters": "Žádné filtry — počítá se každý řádek tabulky.",
      "noSnapshotBody": "Tabulky a sloupce pocházejí z poslední introspekce připojení. Spusťte introspekci v Administraci a poté tento editor znovu otevřete.",
      "noSnapshotTitle": "Pro toto připojení není žádný snímek schématu",
      "op": {
        "between": "je mezi",
        "ilike": "obsahuje (bez ohledu na velikost písmen)",
        "in": "je jedním z",
        "isNull": "je prázdné",
        "like": "obsahuje",
        "notNull": "není prázdné"
      },
      "orderAsc": "Nejstarší / nejnižší první",
      "orderBy": "Seřadit podle",
      "orderDesc": "Nejnovější / nejvyšší první",
      "orderDir": "Směr",
      "orderNone": "Pořadí z databáze",
      "pickTableFirst": "Nejprve vyberte tabulku, abyste mohli zvolit její sloupce.",
      "removeFilter": "Odebrat filtr",
      "remove": "Odebrat zdroj dat",
      "save": "Použít tento dotaz",
      "sectionBreakdown": "Členění",
      "sectionColumns": "Sloupce",
      "sectionFilters": "Filtry",
      "sectionMeasure": "Metrika",
      "sectionRows": "Řádky",
      "sectionSource": "Zdroj",
      "sectionTime": "Časová osa",
      "sectionWindow": "Období",
      "selectColumns": "Zobrazené sloupce",
      "selectRequired": "Vyberte alespoň jeden sloupec k zobrazení.",
      "shape": {
        "calendarEvents": "Události s datem",
        "categorical": "Hodnota pro každou kategorii",
        "distribution": "Rozložení hodnot jednoho sloupce",
        "matrix": "Mřížka řádků a sloupců",
        "metricDelta": "Číslo porovnané s předchozím obdobím",
        "multiTimeseries": "Jedna čára v čase pro každou kategorii",
        "recordList": "Seznam řádků",
        "record": "Jeden řádek",
        "singleMetric": "Jediné číslo",
        "stream": "Živý proud nedávných řádků",
        "timeseries": "Hodnota v čase",
        "tree": "Hodnota pro každou kategorii, rozdělená do dvou úrovní",
        "geoPoints": "Hodnota pro každé místo nebo oblast",
        "flows": "Kolik se přesouvá z jedné kategorie do druhé",
        "ohlc": "Otevření, maximum, minimum a uzavření za období",
        "booleanMap": "Příznak zapnuto/vypnuto pro každý klíč"
      },
      "shapeHelper": "Změna tohoto nastavení mění, které ovládací prvky dotazu se použijí.",
      "shapeLabel": "Co tento widget zobrazuje",
      "summaryColumns": "{count, plural, one {# sloupec} few {# sloupce} many {# sloupce} other {# sloupců}}",
      "summaryFilters": "{count, plural, one {# filtr} few {# filtry} many {# filtru} other {# filtrů}}",
      "tableEmpty": "Žádná odpovídající tabulka.",
      "tablePlaceholder": "Hledat tabulky…",
      "tableRequired": "Vyberte tabulku pro dotaz.",
      "table": "Tabulka nebo pohled",
      "title": "Zdroj dat",
      "unbindableBody": "Zobrazuje tvar dat, který dotazovací engine zatím neumí sestavit, takže vykresluje vlastní ukázkový obsah.",
      "unbindableTitle": "Tento widget zatím neumí dotazovat data",
      "unboundBody": "Ukázková čísla zobrazuje zde i na živé stránce. Připojte ho k tabulce, aby zobrazoval skutečná data.",
      "unboundTitle": "Není připojeno k vašim datům",
      "unit": {
        "day": "Denně",
        "hour": "Hodinově",
        "month": "Měsíčně",
        "quarter": "Čtvrtletně",
        "week": "Týdně",
        "year": "Ročně"
      },
      "valueColumnRequired": "Vyberte sloupec, který se má měřit.",
      "valueColumn": "Sloupec s hodnotou",
      "windowColumn": "Sloupec s datem",
      "windowLast": "Poslední",
      "windowNone": "Celá historie",
      "windowRequired": "Porovnání s předchozím obdobím vyžaduje sloupec s datem.",
      "windowUnit": {
        "day": "dny",
        "hour": "hodiny",
        "month": "měsíce",
        "quarter": "čtvrtletí",
        "week": "týdny",
        "year": "roky"
      },
      "windowUnitLabel": "Jednotka",
      "role": {
        "flagKey": "Sloupec s klíčem",
        "flagValue": "Sloupec zapnuto/vypnuto"
      },
      "roleColumnsRequired": "Vyplňte každý povinný sloupec a nenechávejte mezery před sloupcem, který jste vyplnili — sloupce se čtou v pořadí.",
      "readKind": "Co se čte",
      "kind": {
        "query": "Řádky tabulky",
        "cohort": "Kdo se vrací (kohorta)",
        "funnel": "Jak daleko se řádky dostanou (trychtýř)"
      },
      "lossyPeriodBody": "Jeho pevné období se zde nezobrazuje a uložením se ztratí.",
      "sectionCohort": "Kdo se vrací",
      "cohort": {
        "first": "První datum",
        "firstHelper": "Každý řádek patří do skupiny týdne nebo měsíce tohoto data.",
        "firstRequired": "Vyberte datum, kterým každý řádek začíná.",
        "returns": "Vrací se v",
        "returnsHelper": "Tabulka se sloupcem, který odkazuje na tyto řádky.",
        "noReturns": "Na tuto tabulku neodkazuje žádná tabulka.",
        "returnsRequired": "Vyberte tabulku, ve které se řádky vracejí.",
        "returnsPlaceholder": "Vyberte tabulku…",
        "link": "Propojeno přes",
        "linkRequired": "Vyberte sloupec, který odkazuje na tuto tabulku.",
        "returnsDate": "Datum návratu",
        "returnsDateRequired": "Vyberte datum, kdy se řádek vrátil.",
        "unit": "Seskupit po",
        "periods": "Zobrazená období",
        "periodsHelper": "2 až 12, včetně aktuálního.",
        "value": "Každá buňka ukazuje",
        "percent": "Podíl skupiny",
        "count": "Kolik se jich vrátilo"
      },
      "sectionFunnel": "Jak daleko se řádky dostanou",
      "funnel": {
        "by": "Kroky",
        "byStages": "Fáze sloupce s volbami",
        "byDates": "Sloupce s datem, v pořadí",
        "stageColumn": "Sloupec s volbami",
        "noChoices": "Tato tabulka nemá sloupec s volbami.",
        "stageColumnRequired": "Vyberte sloupec s volbami.",
        "steps": "Kroky, v pořadí",
        "stepsHelper": "Řádek v pozdějším kroku se počítá i ve všech krocích před ním.",
        "stepsRequired": "Vyberte 2 až 12 kroků.",
        "dates": "Řádek dosáhl kroku, když je vyplněno jeho datum i všechna předchozí.",
        "step": "Krok {n}",
        "removeStep": "Odebrat krok {n}",
        "addStep": "Přidat krok",
        "datesRequired": "Vyberte 2 až 6 různých sloupců s datem, žádný krok nenechávejte prázdný.",
        "follows": "Jen řádky v období nástěnky",
        "on": "Období čtené na",
        "onFirst": "Datum prvního kroku",
        "onRequired": "Vyberte datum, na kterém se období čte."
      }
    }
  },
  "setup": {
    "title": "Nastavení Adminia",
    "subtitle": "Vytvořte prvního správce. To se děje jen jednou.",
    "progress": "Průběh nastavení",
    "steps": {
      "account": "Účet správce",
      "consent": "Soukromí"
    },
    "account": {
      "name": "Vaše jméno",
      "email": "E-mail",
      "emailInvalid": "Zadejte platnou e-mailovou adresu.",
      "password": "Heslo",
      "passwordHelper": "Nejméně {min} znaků.",
      "passwordTooShort": "Použijte nejméně {min} znaků.",
      "confirm": "Potvrzení hesla",
      "passwordMismatch": "Hesla se neshodují.",
      "continue": "Pokračovat",
      "strength": "Síla hesla",
      "strengthLevels": {
        "weak": "Slabé",
        "fair": "Průměrné",
        "good": "Dobré",
        "strong": "Silné"
      }
    },
    "consent": {
      "telemetry": {
        "title": "Sdílet anonymní data o používání",
        "description": "Pomáhá nám zjistit, které databázové enginy upřednostnit. Dokud to nezapnete, je vypnuto."
      },
      "updates": {
        "title": "Kontrolovat nové verze",
        "description": "Zobrazí upozornění, když je k dispozici nová verze — včetně bezpečnostní opravy. Dotazuje se GitHubu na nejnovější vydání, čímž GitHubu prozradí IP adresu a verzi této instance. Nic dalšího se neodesílá."
      },
      "sentTitle": "Přesně toto se odesílá:",
      "sent": {
        "instanceId": "Náhodné ID instance (UUID vygenerované zde; neodvozuje se z vašeho jména, hostitele ani databáze)",
        "version": "Verze Adminia, kterou tato instance používá",
        "engines": "Které typy databázových enginů jsou připojeny (např. „postgres“) — pouze typy"
      },
      "neverTitle": "Nikdy se neodesílá:",
      "never": {
        "schema": "Vaše schéma — žádné názvy tabulek, sloupců ani výčtů",
        "rows": "Vaše data — nikdy ani jeden řádek",
        "connections": "Připojovací řetězce, názvy hostitelů ani přihlašovací údaje",
        "people": "E-maily, jména ani ID uživatelů",
        "llm": "Zadání pro AI ani obsah běhů"
      },
      "reversible": "Obojí je ve výchozím stavu vypnuté a kdykoli později to změníte v Nastavení.",
      "back": "Zpět",
      "finish": "Vytvořit účet správce"
    },
    "error": {
      "alreadyCompleted": "Tato instance už byla nastavena. Přihlaste se stávajícím účtem správce.",
      "rejected": "Server tyto údaje odmítl. Zkontrolujte e-mail a heslo a zkuste to znovu.",
      "failed": "Nastavení se nezdařilo. Zkontrolujte připojení a zkuste to znovu."
    }
  },
  "about": {
    "title": "O Adminiu",
    "subtitle": "Verze, licence a kde najdete zdrojový kód této instance.",
    "version": "Verze",
    "license": "Licence",
    "metaStore": "Meta úložiště",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "Svobodný a otevřený software",
      "body": "Adminium je open source pod licencí MIT. Můžete jej volně používat, studovat, upravovat a sdílet, prodávat nebo hostovat pro ostatní; upozornění na autorská práva a licenci musí zůstat u kódu."
    },
    "viewLicense": "Přečíst licenci",
    "viewSource": "Získat zdrojový kód",
    "updates": {
      "title": "Aktualizace",
      "description": "Zda tato instance kontroluje nové verze."
    },
    "update": {
      "disabled": "Kontrola aktualizací je vypnutá, takže tato instance nikdy nekontaktuje GitHub. Zapněte ji v Nastavení, abyste se dozvěděli o nových verzích.",
      "current": "Používáte nejnovější verzi.",
      "available": "Je k dispozici Adminium {version}",
      "availableBody": "Aktuálně používáte {version}.",
      "viewRelease": "Zobrazit poznámky k vydání"
    },
    "desktop": {
      "unknown": "Neznámé",
      "appVersion": "Verze aplikace",
      "serverVersion": "Verze serveru",
      "migration": "Migrace meta-úložiště",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Běhové prostředí Node",
      "system": {
        "title": "Systém"
      },
      "dataDir": "Datový adresář",
      "reveal": "Zobrazit ve složce",
      "secret": {
        "title": "Úložiště tajemství",
        "safe": "Šifrováno vaším operačním systémem",
        "plainWarning": "Tento počítač nemá k dispozici systémovou klíčenku, takže vaše tajemství Adminium je uloženo na disku nezašifrované. Přečíst je může kdokoli, kdo má přístup k souborům tohoto počítače. Nastavte přihlašovací klíčenku (nebo linuxovou službu tajemství) a restartujte Adminium, abyste je ochránili."
      },
      "updates": {
        "title": "Aktualizace",
        "mode": {
          "notify": "Upozornit na nové verze",
          "manual": "Jen když zkontroluji",
          "disabled": "Vypnuto (bez sítě)"
        },
        "disabledBody": "Automatické aktualizace jsou vypnuté (bez sítě). Nové verze instalujte ručně.",
        "check": "Zkontrolovat aktualizace",
        "checking": "Kontroluji…",
        "lastChecked": "Naposledy zkontrolováno {when}",
        "available": "Je dostupná verze {version}",
        "none": "Máte nejnovější verzi.",
        "unavailable": "Aktualizace jsou v této instalaci vypnuté.",
        "error": "Aktualizace se nepodařilo zkontrolovat.",
        "download": "Stáhnout aktualizaci",
        "downloading": "Stahování… {percent} %",
        "downloaded": "Verze {version} je připravena k instalaci",
        "restart": "Restartovat a nainstalovat",
        "downloadError": "Stahování se nedokončilo. Můžete to zkusit znovu.",
        "toast": {
          "available": "Je dostupná nová verze Adminia",
          "view": "Zobrazit",
          "downloading": "Aktualizace se stahuje na pozadí",
          "downloaded": "Aktualizace je připravena k instalaci",
          "downloadedBody": "Restartujte Adminium a dokončete aktualizaci.",
          "restart": "Restartovat nyní",
          "failed": "Aktualizaci se nepodařilo stáhnout"
        }
      },
      "legal": {
        "title": "Licence",
        "agpl": "Adminium Desktop je open source pod licencí MIT.",
        "viewLicense": "Zobrazit licenci",
        "licenseTitle": "Licence MIT",
        "licenseUnavailable": "Přibalený licenční soubor není v tomto sestavení k dispozici.",
        "viewNotices": "Licence třetích stran",
        "noticesTitle": "Oznámení třetích stran",
        "noticesUnavailable": "Oznámení třetích stran se generují při balení aplikace a nejsou v tomto sestavení k dispozici.",
        "source": "Zdrojový kód",
        "close": "Zavřít"
      },
      "telemetry": {
        "title": "Anonymní data o používání",
        "label": "Sdílet anonymní data o používání",
        "description": "Pomáhá nám rozhodnout, které databázové enginy upřednostnit. Vypnuto, dokud to nezapnete; nikdy se neodesílá schéma, data ani osobní údaje.",
        "saveFailed": "Toto nastavení se nepodařilo uložit. Zkuste to znovu."
      },
      "diagnostics": {
        "title": "Diagnostika",
        "description": "Údaje, které pomohou při hlášení problému. Neobsahuje žádné schéma ani data.",
        "copy": "Kopírovat diagnostické údaje",
        "copied": "Zkopírováno",
        "showLogs": "Zobrazit protokoly",
        "dataSize": "Velikost dat: {size}"
      }
    },
    "putOnline": {
      "title": "Zveřejnit na internetu",
      "body": "Provozujte tuto instalaci na vlastní veřejné adrese.",
      "cta": "Zveřejnit na internetu…"
    },
    "countryCredit": {
      "before": "Země návštěvníků:",
      "after": "({licence}), data z {month}."
    }
  },
  "changelog": {
    "title": "Seznam změn",
    "subtitle": "Novinky produktu a vydání.",
    "allReleases": "Všechna vydání",
    "tag": {
      "new": "Novinka",
      "improved": "Vylepšeno",
      "fixed": "Opraveno",
      "security": "Bezpečnost"
    },
    "filter": {
      "all": "Vše",
      "label": "Filtrovat změny podle typu"
    },
    "empty": {
      "title": "Pod tímto filtrem nic není",
      "body": "Zatím žádné vydání neobsahovalo změnu tohoto druhu.",
      "clear": "Zobrazit všechny změny"
    }
  },
  "kb": {
    "title": "Znalostní báze",
    "subtitle": "{count, plural, one {# návod} few {# návody} many {# návodu} other {# návodů}} · kompletní dokumentace na docs.adminium.dev",
    "openDocs": "Otevřít dokumentaci",
    "browse": "Procházet podle témat",
    "hero": {
      "title": "S čím vám můžeme pomoci?",
      "subtitle": "Prohledejte návody, dokumentaci API a řešení potíží.",
      "placeholder": "Hledat ve znalostní bázi…",
      "label": "Hledat ve znalostní bázi",
      "clear": "Vymazat hledání"
    },
    "category": {
      "start": "Začínáme",
      "connect": "Připojení dat",
      "api": "API a vývoj",
      "security": "Zabezpečení a přístup",
      "selfhost": "Vlastní hosting",
      "trouble": "Řešení potíží",
      "count": "{count, plural, one {# článek} few {# články} many {# článku} other {# článků}}",
      "selected": "Filtrováno"
    },
    "list": {
      "all": "Všechny návody",
      "clear": "Zrušit filtr"
    },
    "empty": {
      "title": "Vašemu hledání neodpovídá žádný návod",
      "body": "Zkuste jiné slovo nebo prohledejte úplnou dokumentaci na docs.adminium.dev.",
      "openDocs": "Otevřít dokumentaci"
    },
    "article": {
      "apiKeys": {
        "title": "Ověřování pomocí klíčů API",
        "excerpt": "Vytváření a odvolávání klíčů — a proč se vám klíč ukáže jen jednou."
      },
      "audit": {
        "title": "Čtení auditního záznamu",
        "excerpt": "Kdo co změnil, kdy a odkud."
      },
      "backup": {
        "title": "Záloha a přesun instance",
        "excerpt": "export-zip zabalí konfiguraci serveru; import ji jinde přehraje ve stejné podobě."
      },
      "columnRules": {
        "title": "Pravidla sloupce",
        "excerpt": "Co sloupec vyplní, co přijímá a jaké má limity — při každém zápisu, nejen v jednom formuláři."
      },
      "connectDb": {
        "title": "Připojení první databáze",
        "excerpt": "Nasměrujte Adminium na PostgreSQL, MySQL nebo SQLite a vygenerujte administraci."
      },
      "connectionFails": {
        "title": "Připojení k databázi selhává",
        "excerpt": "Přečtěte si diagnostickou kartu: host, port, TLS a IP, kterou musí databáze povolit."
      },
      "createDialog": {
        "title": "Dialogy Nový a Upravit",
        "excerpt": "Odkud pochází každé pole a jak navrhnout vlastní místo vygenerovaného."
      },
      "docker": {
        "title": "Vlastní hosting s Dockerem",
        "excerpt": "Oficiální image, docker-compose a provoz samostatné meta databáze."
      },
      "firstAdmin": {
        "title": "Vytvoření prvního supersprávce",
        "excerpt": "Na co se průvodce prvním spuštěním ptá a proč může proběhnout jen jednou."
      },
      "install": {
        "title": "Instalace Adminia",
        "excerpt": "Vytvořte projekt jediným příkazem, nebo Adminium spusťte přes docker run či ze zdrojového checkoutu."
      },
      "lineItems": {
        "title": "Položky a rezervace",
        "excerpt": "Tabulky podřízených řádků s průběžnými součty, kalendáře znající obsazené termíny a jeden záznam na štítek."
      },
      "manifest": {
        "title": "Manifest stránky",
        "excerpt": "Jak je stránka popsána konfigurací a jak ji upravit ručně."
      },
      "missingTables": {
        "title": "Po introspekci chybí tabulky",
        "excerpt": "Viditelnost schématu, vyloučené tabulky a opětovné spuštění generování."
      },
      "readOnly": {
        "title": "Použití role jen pro čtení",
        "excerpt": "Introspekce čte pouze metadata schématu. Dejte Adminiu co nejméně oprávnění."
      },
      "rest": {
        "title": "Referenční příručka REST API",
        "excerpt": "Každý koncový bod vygenerované aplikace, s tvarem požadavku i odpovědi."
      },
      "publicApi": {
        "title": "Koncové body a klíče pro vaše stránky",
        "excerpt": "Umožněte stránce nebo jinému serveru volat vybrané tabulky pomocí klíčů omezených na koncové body a metody."
      },
      "apiDocsPage": {
        "title": "Stránka s dokumentací API",
        "excerpt": "Zveřejněte /api-docs, aby ti, kdo volají vaše API, mohli procházet jeho koncové body a vyzkoušet požadavek."
      },
      "roles": {
        "title": "Role a oprávnění",
        "excerpt": "Přidělte role Divák, Editor a Správce a sestavte si vlastní z matice oprávnění."
      },
      "schemaFile": {
        "title": "Generování ze souboru se schématem",
        "excerpt": "Nahrajte schéma Prisma, models.py z Djanga, schema.rb z Rails nebo výpis .sql — bez připojení."
      },
      "secrets": {
        "title": "Jak Adminium ukládá vaše tajemství",
        "excerpt": "Přihlašovací údaje k připojení jsou šifrovány pomocí ADMINIUM_SECRET. Klíče API se hashují."
      },
      "tableFilters": {
        "title": "Filtrování tabulky",
        "excerpt": "Šest druhů filtrů, dva, které stránka dostane sama, a jak se přenášejí do uloženého pohledu."
      },
      "telemetry": {
        "title": "Telemetrie a kontrola aktualizací",
        "excerpt": "Obojí je dobrovolné a ve výchozím stavu vypnuté. Co se odesílá, když je zapnete."
      },
      "saveAsApp": {
        "title": "Uložení databáze jako aplikace",
        "excerpt": "Proměňte to, co jste postavili nad jednou databází, v soubor aplikace, včetně kontroly, otisku a všech uložených verzí."
      },
      "installOwnApp": {
        "title": "Instalace aplikace, kterou někdo uložil",
        "excerpt": "Kontrola před instalací souboru aplikace, jak se aktualizuje a každé odmítnutí srozumitelně."
      },
      "appsPerDatabase": {
        "title": "Jedna aplikace na více databázích",
        "excerpt": "Nainstalujte stejnou aplikaci jednou pro každou databázi: co si každá kopie nechává pro sebe a jedna verze pro všechny kopie."
      },
      "workspaces": {
        "title": "Pracovní prostory",
        "excerpt": "Seskupte databáze serveru do pracovních prostorů, jeden pro každou firmu, a zvolte, jak je nabídka zobrazí."
      },
      "workspaceSenders": {
        "title": "Odesílatel e-mailů pro každý pracovní prostor",
        "excerpt": "Dejte každému pracovnímu prostoru vlastní jméno odesílatele, adresu Od a poštovní adresu a zvolte, jako kdo šablona odesílá."
      },
      "workspaceFiles": {
        "title": "Soubory pracovních prostorů",
        "excerpt": "Uložte všechny databáze pracovního prostoru jako jeden soubor, nainstalujte ho na jiném serveru a dokončete instalaci, která se zastavila."
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "Tato nastavení platí pouze pro aplikaci Adminium na tomto počítači. Ukládají se na tomto zařízení, ne v nastavení serveru.",
      "title": "Nastavení aplikace"
    },
    "security": {
      "heading": "Přihlášení"
    },
    "requireLogin": {
      "label": "Vyžadovat přihlášení na tomto zařízení",
      "description": "Adminium vás na tomto počítači obvykle přihlásí automaticky. Zapněte tuto volbu, pokud chcete zadávat heslo při každém spuštění — hodí se, když počítač může používat i někdo další. Změna se projeví při příštím spuštění Adminia.",
      "savedOn": "Při příštím spuštění bude vyžadováno přihlášení",
      "savedOff": "Adminium na tomto počítači přihlášení přeskočí",
      "saveFailed": "Nastavení se nepodařilo uložit. Zkuste to znovu."
    },
    "chip": {
      "local": "Místní",
      "lanShare": "Místní · Sdíleno v síti",
      "remoteDb": "Místní + vzdálená databáze",
      "remoteDbOffline": "Vzdálená databáze offline",
      "remoteDbOfflineDetail": "Nelze se připojit k {names}. Stránky těchto připojení zobrazují stav opětovného připojení."
    },
    "lan": {
      "heading": "Sdílet v místní síti",
      "label": "Umožnit ostatním zařízením v této síti používat Adminium",
      "description": "Ostatní počítače, tablety a telefony ve stejné síti mohou otevřít Adminium v prohlížeči a přihlásit se vlastním účtem. Aby se k němu dostaly, musí Adminium na tomto počítači zůstat spuštěné.",
      "savedOn": "Sdílení v místní síti je zapnuté",
      "savedOff": "Sdílení ukončeno — Adminium je opět jen na tomto počítači",
      "saveFailed": "Sdílení v síti se nepodařilo změnit",
      "noUsers": "Jste jediný člověk s účtem, takže se zatím nikdo jiný nemůže přihlásit. Sdílení přesto funguje — jen budete muset lidi nejdřív pozvat.",
      "usersUnknown": "Adminium nemohlo zjistit, kdo další má na tomto počítači účet. Sdílení funguje dál a kdokoli s účtem se může přihlásit — selhala pouze tato kontrola.",
      "acknowledge": "Rozumím — lidi pozvu vzápětí",
      "port": "Port",
      "portHelper": "Výchozí {port}",
      "portInvalid": "Použijte číslo mezi 1024 a 65535.",
      "applyPort": "Změnit port",
      "portInUse": "Port {port} už používá jiný program.",
      "portInUseHint": "Nic se nezměnilo — sdílení je stále vypnuté.",
      "portInUseNoSuggestion": "Nic se nezměnilo. Zkuste jiný port.",
      "tryPort": "Zkusit {port}",
      "urlsHeading": "Otevřete to na jiném zařízení",
      "noUrls": "Tento počítač teď není připojený k síti, takže není co sdílet. Připojte se k Wi-Fi nebo zapojte kabel a seznam se doplní.",
      "copyUrl": "Kopírovat",
      "sessions": "{count, plural, =0 {Z této sítě není přihlášené žádné zařízení} one {# zařízení přihlášené z této sítě} few {# zařízení přihlášená z této sítě} many {# zařízení přihlášeno z této sítě} other {# zařízení přihlášeno z této sítě}}",
      "sessionsUnknown": "Zjišťujeme, kdo je připojený…",
      "pending": "Spouštíme sdílení…",
      "mismatch": "Adminium je v této síti stále dostupné",
      "mismatchBody": "Sdílení je vypnuté, ale server síť zatím neuvolnil. Zavřete ji restartem Adminia.",
      "transportTitle": "Provoz ve vaší místní síti není šifrovaný.",
      "transportBody": "Sdílejte jen v sítích, kterým důvěřujete. Pro vzdálený přístup použijte vlastní hosting Adminia za HTTPS.",
      "firewall": "Při prvním sdílení se váš operační systém zeptá, zda povolit příchozí připojení — zvolte Povolit, jinak se k Adminiu ostatní zařízení nedostanou.",
      "manageTeam": "Spravovat uživatele a role"
    },
    "stop": {
      "turn": "Designer je uprostřed kola.",
      "start": "Do tohoto projektu se právě přidává aplikace.",
      "save": "Vaše změny se ukládají.",
      "restore": "Vrací se dřívější verze.",
      "style": "Mění se styl.",
      "other": "Tento projekt se právě mění.",
      "quitDetail": "Pokud teď skončíte, zastaví se tam, kde je. Co už bylo zapsáno, zůstane.",
      "closeDetail": "Pokud teď projekt zavřete, zastaví se tam, kde je. Co už bylo zapsáno, zůstane.",
      "quitAnyway": "Přesto ukončit",
      "closeAnyway": "Přesto zavřít",
      "keepWorking": "Pokračovat v práci",
      "shareDetail": "Pokud teď začnete sdílet, zastaví se tam, kde je. Co už bylo zapsáno, zůstane.",
      "shareAnyway": "Zastavit a sdílet"
    },
    "shared": {
      "banner": "Tento projekt je sdílen ve vaší síti. Designer je po tu dobu vypnutý.",
      "details": "Podrobnosti sdílení"
    }
  },
  "capabilities": {
    "heading": "Oprávnění aplikací",
    "description": "Aplikace, které nainstalujete, mohou požádat o přístup k hardwaru tohoto počítače. Každou z nich schvalujete a přístup můžete kdykoli odvolat.",
    "grantedTo": "Povoleno pro {app}",
    "status": {
      "available": "Dostupné",
      "stub": "Zatím nedostupné",
      "unavailable": "Nedostupné"
    },
    "allow": {
      "action": "Povolit…"
    },
    "revoke": {
      "action": "Odvolat",
      "saved": "Přístup odvolán",
      "failed": "Přístup se nepodařilo odvolat. Zkuste to znovu."
    },
    "grant": {
      "saved": "Přístup povolen",
      "failed": "Přístup se nepodařilo povolit. Zkuste to znovu."
    },
    "catalog": {
      "printerEscpos": {
        "name": "Tiskárna účtenek (ESC/POS)",
        "scope": "Tisknout na tiskárnách účtenek a otevřít připojenou pokladní zásuvku"
      }
    },
    "consent": {
      "title": "Povolit {app}?",
      "subtitle": "{app} žádá o použití hardwaru tohoto počítače.",
      "willAllow": "Toto umožní aplikaci {app}:",
      "revokeNote": "Toto můžete kdykoli odvolat v Nastavení → Plocha. Povolujte jen aplikace, kterým důvěřujete.",
      "deny": "Teď ne",
      "approve": "Povolit"
    }
  },
  "board": {
    "addCard": "Přidat kartu",
    "compose": {
      "placeholder": "Název karty…",
      "add": "Přidat",
      "cancel": "Zrušit"
    },
    "empty": {
      "title": "Žádné sloupce nástěnky",
      "body": "Přidejte stavové pole, aby se karty seskupily do sloupců.",
      "noRowsTitle": "Zatím žádné karty",
      "noRowsBody": "Karty se tu objeví, jakmile bude mít tabulka řádky."
    }
  },
  "calendar": {
    "dateRange": "Rozsah dat",
    "compose": {
      "placeholder": "Název události…",
      "add": "Přidat",
      "cancel": "Zrušit",
      "open": "Přidat událost",
      "choose": "Čeho se tato událost týká",
      "choosePlaceholder": "Vyberte…"
    },
    "agenda": {
      "empty": "Nic naplánováno"
    }
  },
  "scheduler": {
    "prevWeek": "Předchozí týden",
    "nextWeek": "Další týden",
    "week": "Týden",
    "month": "Měsíc",
    "resource": "Zdroj",
    "coverage": "Pokrytí",
    "addShift": "Přidat směnu",
    "shiftCount": "{n} směn"
  },
  "planning": {
    "drawer": {
      "close": "Zavřít",
      "loading": "Načítání záznamu",
      "error": "Tento záznam se nepodařilo načíst."
    }
  },
  "chat": {
    "messageSent": "Zpráva odeslána",
    "sendFailed": "Zprávu se nepodařilo odeslat."
  },
  "templates": {
    "crud": {
      "title": "Záznamy",
      "description": "Prohledávatelná tabulka řádků s přidáním, úpravou a mazáním."
    },
    "dashboard": {
      "title": "Přehled",
      "description": "Mřížka grafů a čísel, kterou si uspořádáte sami."
    },
    "board": {
      "title": "Nástěnka",
      "description": "Karty ve sloupcích podle stavu, přetahované mezi nimi."
    },
    "calendar": {
      "title": "Kalendář",
      "description": "Záznamy umístěné podle data do měsíční nebo týdenní mřížky."
    },
    "scheduler": {
      "title": "Plánovač",
      "description": "Kdo co dělá – jako časová osa pro každou osobu."
    },
    "logViewer": {
      "title": "Protokoly",
      "description": "Husté filtrovatelné řádky událostí s detailním trasováním."
    },
    "files": {
      "title": "Soubory",
      "description": "Soubory a složky jako procházitelná knihovna."
    },
    "chat": {
      "title": "Chat",
      "description": "Konverzace ve vláknech s historií zpráv."
    },
    "builder": {
      "title": "Editor",
      "description": "Plátno pro dokumenty a šablony s přetahováním."
    },
    "wizard": {
      "title": "Průvodce",
      "description": "Vedená posloupnost kroků k dokončení úkolu."
    },
    "settings": {
      "title": "Nastavení",
      "description": "Nastavení jednoho záznamu jako formulář."
    },
    "directory": {
      "title": "Adresář",
      "searchPlaceholder": "Hledat osoby…",
      "allFilter": "Vše",
      "clearFilters": "Vymazat filtry",
      "detailTitle": "Osoba",
      "emptyTitle": "Zatím žádné osoby",
      "emptyBody": "Osoby se zde objeví, jakmile do tabulky přibudou řádky.",
      "noMatchesTitle": "Žádné odpovídající osoby",
      "noMatchesBody": "Zkuste jiné hledání nebo odeberte filtr.",
      "errorTitle": "Tento adresář se nepodařilo načíst",
      "loading": "Načítání osob",
      "memberCount": "{count} osob",
      "description": "Lidé jako karty, s organizačním schématem podřízenosti."
    },
    "masterDetail": {
      "title": "Seznam a detail",
      "allFilter": "Vše",
      "clearFilters": "Vymazat filtry",
      "emptyTitle": "Zatím tu nic není",
      "emptyBody": "Záznamy se zde objeví, jakmile do tabulky přibudou řádky.",
      "noMatchesTitle": "Žádné odpovídající záznamy",
      "noMatchesBody": "Zkuste odebrat filtr.",
      "errorTitle": "Tento seznam se nepodařilo načíst",
      "loading": "Načítání záznamů",
      "selectPrompt": "Vyberte záznam",
      "description": "Seznam vlevo, vybraný záznam vedle něj."
    },
    "queueInbox": {
      "title": "Fronta",
      "approve": "Schválit",
      "reject": "Zamítnout",
      "allSegment": "Vše",
      "approvedToast": "{count} schváleno.",
      "rejectedToast": "{count} zamítnuto.",
      "undoneToast": "Rozhodnutí vráceno zpět.",
      "failedToast": "Rozhodnutí se nezdařilo.",
      "bulkFailed": "{failed} z {total} vybraných řádků se nepodařilo aktualizovat.",
      "undoFailedToast": "Toto rozhodnutí se nepodařilo vrátit zpět.",
      "rejectTitle": "Zamítnout žádosti",
      "rejectCount": "Vybráno · {count}",
      "rejectNote": "Žadatel bude informován spolu s vaší poznámkou.",
      "rejectPlaceholder": "Přidejte poznámku pro žadatele…",
      "rejectConfirm": "Zamítnout",
      "emptyTitle": "Ve frontě nic není",
      "emptyBody": "Nové žádosti se zde objeví, jakmile dorazí.",
      "caughtUpTitle": "Vše vyřízeno",
      "caughtUpBody": "V této záložce teď nejsou žádné žádosti.",
      "errorTitle": "Tuto frontu se nepodařilo načíst",
      "loading": "Načítání fronty",
      "selectPrompt": "Vyberte žádost",
      "daysUnit": "{count} dní",
      "description": "Pracovní fronta se schválením a zamítnutím u každé položky."
    }
  },
  "reports": {
    "title": "Naplánované sestavy",
    "subtitle": "Opakované datové snímky stránky doručované jako oznámení v aplikaci.",
    "new": "Nová sestava",
    "loadFailed": "Naplánované sestavy se nepodařilo načíst.",
    "saveFailed": "Tuto sestavu se nepodařilo uložit.",
    "nextRun": "Další spuštění",
    "emptyTitle": "Zatím žádné naplánované sestavy",
    "emptyBody": "Vytvořte jednu a získáte opakovaný datový snímek libovolné stránky tabulky.",
    "createTitle": "Nová naplánovaná sestava",
    "editTitle": "Upravit naplánovanou sestavu",
    "nameLabel": "Název",
    "namePlaceholder": "např. Týdenní tržby",
    "pageLabel": "Stránka",
    "pagePlaceholder": "Vyberte stránku…",
    "frequencyLabel": "Frekvence",
    "frequency": {
      "daily": "Denně",
      "weekly": "Týdně",
      "monthly": "Měsíčně"
    },
    "dayOfWeekLabel": "Den",
    "dayOfMonthLabel": "Den v měsíci",
    "timeLabel": "Čas",
    "timezoneLabel": "Časové pásmo",
    "formatLabel": "Doručení",
    "formatHint": "Datový snímek (vykreslování PDF/PNG dorazí v pozdější verzi) — každé spuštění vytvoří CSV snímek a oznámení v aplikaci.",
    "recipientsLabel": "Příjemci",
    "recipientsHint": "Uloženo se sestavou. Doručování e-mailem dorazí v pozdější verzi — spuštění vás zatím upozorní v aplikaci.",
    "deliveryBadge": "CSV snímek",
    "delete": "Smazat",
    "create": "Vytvořit",
    "cadence": {
      "daily": "Denně v {time} ({zone})",
      "weekly": "Týdně · {day} v {time} ({zone})",
      "monthly": "Měsíčně · {day}. den v {time} ({zone})"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "V aplikaci",
      "email": "E-mail",
      "push": "Push"
    },
    "event": {
      "reportReady": "Naplánovaná sestava připravena",
      "reportFailed": "Naplánovaná sestava selhala",
      "backupCompleted": "Záloha dokončena",
      "ruleNotice": "Upozornění z pravidla",
      "mention": "Někdo mě zmínil",
      "formsAnswer": "Formulář má novou odpověď",
      "formsLimit": "Formulář dosáhl svého limitu",
      "chatBudget": "Automatické odpovědi chatu jsou pro dnešek zastavené",
      "chatWaiting": "Chat na webu čeká na člověka",
      "chatPaused": "Nové chaty na webu byly pozastaveny",
      "translationsFilled": "Vyplnění pomocí AI skončilo",
      "mailMailbox": "Schránka přestala přijímat poštu",
      "mailSending": "Pošta přestala odcházet přes přihlášení",
      "deskReplyUndelivered": "Odpověď se k zákazníkovi nedostala",
      "deskMailHeld": "Na podpoře je zadržený e-mail",
      "deskAssigned": "Byl vám přidělen tiket",
      "deskAtRisk": "Cíl tiketu je v ohrožení",
      "deskWeek": "Týden vašeho týmu v helpdesku",
      "pinTablet": "Na sdíleném tabletu bylo zadáno mnoho chybných PINů",
      "pinNewCode": "Někdo vám vytvořil nový startovací kód pro sdílený tablet"
    }
  },
  "theme": {
    "toLight": "Světlý režim",
    "toDark": "Tmavý režim"
  },
  "audit": {
    "action": {
      "view": "Zobrazit"
    },
    "actor": {
      "apiKey": "Klíč API",
      "automation": "Automatizace",
      "system": "Systém",
      "user": "Uživatel"
    },
    "category": {
      "auth": "Přihlašování a účty",
      "automation": "Automatizace",
      "connection": "Připojení",
      "data": "Záznamy",
      "export": "Importy a exporty",
      "llm": "Asistent AI",
      "rbac": "Role a oprávnění",
      "schema": "Schéma",
      "settings": "Nastavení",
      "system": "Systém",
      "addOn": "Doplňky",
      "app": "Aplikace",
      "payments": "Platby",
      "leads": "Hledání firem"
    },
    "column": {
      "action": "Akce",
      "actor": "Původce",
      "category": "Kategorie",
      "details": "Podrobnosti",
      "when": "Kdy"
    },
    "drawer": {
      "actorId": "ID původce",
      "actorKind": "Typ původce",
      "after": "Po",
      "before": "Před",
      "category": "Kategorie",
      "changes": "Změny",
      "connection": "Připojení",
      "field": "Pole",
      "ip": "IP adresa",
      "noChanges": "U této akce se nezaznamenal žádný snímek před ani po.",
      "none": "Žádné",
      "requestId": "ID požadavku",
      "resource": "Prostředek",
      "subtitle": "{actor} · {when}",
      "truncated": "Zkráceno na 16 KB",
      "userAgent": "User agent",
      "subtitleVia": "{actor}, přes {name} · {when}"
    },
    "empty": {
      "body": "Změny dat, schématu, nastavení a oprávnění se sem zapisují průběžně, jak nastávají.",
      "filtered": {
        "body": "Rozšiřte rozsah dat nebo zrušte filtr kategorie.",
        "title": "Těmto filtrům nic neodpovídá"
      },
      "title": "Zatím nebylo nic zaznamenáno"
    },
    "filterActor": "ID původce",
    "filterCategoryAny": "Libovolná kategorie",
    "filterCategory": "Filtrovat podle kategorie",
    "filterFrom": "Od",
    "filterTo": "Do",
    "listFailed": {
      "title": "Auditní log se nepodařilo načíst"
    },
    "loadMore": "Načíst starší záznamy",
    "subtitle": "Každá změna provedená na tomto serveru — kdo ji provedl a co změnila.",
    "title": "Auditní log",
    "via": "přes {name}"
  },
  "security": {
    "password": {
      "changedBody": "Při příštím přihlášení použijte nové heslo. Ostatní zařízení zůstanou přihlášená — pokud je chcete odhlásit, ukončete tyto relace.",
      "changed": "Heslo změněno",
      "confirm": "Potvrzení nového hesla",
      "current": "Současné heslo",
      "failed": "Vaše heslo se nepodařilo změnit",
      "helper": "Alespoň {min} znaků.",
      "mismatch": "Hesla se neshodují.",
      "new": "Nové heslo",
      "submit": "Změnit heslo",
      "title": "Heslo"
    },
    "sessions": {
      "expires": "Vyprší {at}",
      "failedBody": "Tento seznam je jediné místo, kde uvidíte, kde všude je váš účet přihlášen, takže prázdný seznam berte jako neznámý stav, ne jako důkaz, že nikde přihlášen není.",
      "failed": "Vaše relace se nepodařilo načíst",
      "ip": "IP {ip}",
      "loading": "Hledáme další přihlášená zařízení…",
      "noIp": "Nezaznamenána žádná IP adresa",
      "revokeBody": "Relace okamžitě skončí a ten, kdo ji používá, se bude muset přihlásit znovu.",
      "revokeFailed": "Toto zařízení se nepodařilo odhlásit",
      "revokeTitle": "Odhlásit toto zařízení",
      "revoke": "Odhlásit",
      "seenUnknown": "Naposledy aktivní: neznámo",
      "seen": "Naposledy aktivní {since}",
      "thisDevice": "Toto zařízení",
      "title": "Přihlášená zařízení",
      "unknownDevice": "Nerozpoznané zařízení"
    },
    "subtitle": "Vaše heslo, váš druhý faktor a všechna místa, kde jste přihlášeni.",
    "title": "Zabezpečení",
    "twoFactor": {
      "activateFailed": "Tento kód nebyl přijat",
      "activate": "Zapnout dvoufázové ověření",
      "body": "Ověřovací aplikace generuje 6místný kód, na který se Adminium zeptá po zadání hesla.",
      "code": "Kód z vaší aplikace",
      "copyKey": "Kopírovat nastavovací klíč",
      "copyLink": "Kopírovat nastavovací odkaz",
      "disableBody": "Váš účet se vrátí jen k heslu a vaše záložní kódy přestanou fungovat.",
      "disableConfirm": "Vypnout",
      "disableFailed": "Dvoufázové ověření se nepodařilo vypnout",
      "disablePassword": "Vaše heslo",
      "disableTitle": "Vypnout dvoufázové ověření",
      "disable": "Vypnout dvoufázové ověření",
      "enrollFailed": "Nastavení se nepodařilo spustit",
      "enroll": "Nastavit dvoufázové ověření",
      "hide": "Skrýt nastavovací klíč",
      "off": "Vypnuto",
      "on": "Zapnuto",
      "recovery": {
        "body": "Každý kód vás jednou přihlásí, pokud přijdete o ověřovací aplikaci. Zobrazují se pouze teď.",
        "copy": "Kopírovat kódy",
        "title": "Uložte si záložní kódy"
      },
      "reveal": "Zobrazit nastavovací klíč",
      "secretHelper": "Nejde naskenovat? Vložte nastavovací odkaz do své ověřovací aplikace, nebo klíč zadejte ručně.",
      "qr": "QR kód k naskenování ověřovací aplikací",
      "scan": "Naskenujte tento kód ověřovací aplikací v telefonu a pak zadejte kód, který ukáže. Zobrazuje se jen teď.",
      "secret": "Nastavovací klíč",
      "title": "Dvoufázové ověření"
    },
    "figma": {
      "title": "Figma",
      "none": "Nepřipojeno. Figmu připojíte v Designeru v nabídce Připojit, Z Figmy…",
      "connectedAs": "Připojeno k Figmě jako {handle}",
      "kept": "Uložen šifrovaně na tomto serveru jen pro vás. Používají ho jen vaše vlastní importy.",
      "environment": "Používá se token Figmy nastavený v prostředí tohoto projektu.",
      "changeToken": "Změnit token",
      "disconnect": "Odpojit",
      "newToken": "Nový token",
      "saveToken": "Uložit token",
      "cancel": "Zrušit",
      "close": "Zavřít",
      "refused": "Figma tento token nepřijala. Zkontrolujte ho a vložte znovu.",
      "off": "Figma je na tomto serveru vypnutá: síťové funkce jsou vypnuté.",
      "unreachable": "Figma neodpověděla. Zkuste to za chvíli znovu.",
      "disconnectTitle": "Odpojit Figmu?",
      "disconnectBody": "Vaše importy, které už jsou v Designeru, zůstanou."
    }
  },
  "team": {
    "action": {
      "reactivate": "Znovu aktivovat",
      "remove": "Smazat",
      "resend": "Nový odkaz",
      "roles": "Role",
      "suspend": "Pozastavit",
      "handOn": "Předat řádky"
    },
    "column": {
      "actions": "Akce",
      "lastSeen": "Naposledy aktivní",
      "person": "Osoba",
      "roles": "Role",
      "status": "Stav",
      "teams": "Týmy"
    },
    "counts": "{active} aktivních · {invited} pozvaných · {suspended} pozastavených",
    "empty": {
      "body": "Pozvěte kolegu a dejte mu vlastní přihlášení a roli.",
      "filtered": {
        "body": "Zrušte filtry a uvidíte celý adresář.",
        "title": "Těmto filtrům nikdo neodpovídá"
      },
      "title": "Účet máte jen vy"
    },
    "filterRoleAny": "Libovolná role",
    "filterRole": "Filtrovat podle role",
    "filterStatusAny": "Libovolný stav",
    "filterStatus": "Filtrovat podle stavu",
    "invite": {
      "copied": "Zkopírováno",
      "copyLink": "Kopírovat odkaz",
      "created": {
        "body": "Tento odkaz pošlete na adresu {email} sami. Zobrazí se jen jednou — Adminium si ukládá pouze jeho otisk (hash), takže pokud o něj přijdete, budete muset pozvánku smazat a vystavit novou.",
        "title": "Pozvánka vytvořena",
        "bodyEmailed": "Adminium tento odkaz poslal e-mailem na adresu {email}. Je i zde pro případ, že e-mail nedorazí, a zobrazuje se jen jednou – Adminium uchovává pouze jeho otisk."
      },
      "emailIt": "Poslat pozvánku e-mailem",
      "expiresRelative": "Platnost odkazu vyprší {at} ({relative}).",
      "expires": "Platnost odkazu vyprší {at}.",
      "noEmail": {
        "smtp": "Tato instance nemá nastavený server SMTP, takže není čím odeslat e-mail. Sdílejte odkaz kanálem, kterému už důvěřujete.",
        "title": "Adminium tento odkaz neposlalo e-mailem",
        "unknown": "Adminium nemohlo zjistit, zda tato instance umí odesílat e-maily. Sdílejte odkaz kanálem, kterému už důvěřujete."
      },
      "emailed": {
        "title": "Adminium tento odkaz poslal e-mailem",
        "body": "Pozvánka je na cestě na adresu {email}. Pokud do několika minut nedorazí, sdílejte odkaz výše kanálem, kterému už důvěřujete."
      }
    },
    "inviteButton": "Pozvat kolegu",
    "inviteDialog": {
      "description": "Adminium vytvoří účet a dá vám jednorázový aktivační odkaz, který předáte dál.",
      "emailPlaceholder": "jmeno@example.com",
      "email": "E-mail",
      "failed": "Pozvánku se nepodařilo vytvořit",
      "namePlaceholder": "např. Dana Osei",
      "name": "Jméno",
      "rolesHelper": "Vyberte roli s nejnižšími oprávněními, která mu na jeho práci stačí. Změnit to můžete později.",
      "roles": "Role",
      "submit": "Vytvořit pozvánku",
      "title": "Pozvat kolegu"
    },
    "listFailed": {
      "title": "Adresář se nepodařilo načíst"
    },
    "loadMore": "Načíst další",
    "neverSignedIn": "Nikdy se nepřihlásil(a)",
    "noRoles": "Žádné role",
    "remove": {
      "body": "Tímto se smaže účet uživatele {name}, jeho předvolby i přihlašovací relace a jeho jméno se vymaže ze záznamu o nastaveních, která změnil. Pozastavení místo toho vše zachová a jen mu zabrání v přihlášení. Tuto akci nelze vzít zpět.",
      "confirm": "Trvale smazat",
      "prompt": "Pro potvrzení napište „{email}“",
      "title": "Trvale smazat účet",
      "failed": "Účet nebyl smazán",
      "rows": {
        "needed": "Nejdřív vyberte, kdo řádky převezme.",
        "line": "{table}: {count}",
        "to": "Předat komu",
        "choose": "Vyberte osobu…",
        "kept": "Řádky soukromých tabulek zůstávají, jak jsou: nikdo jiný je číst nesmí.",
        "unreadable": "Nepodařilo se zkontrolovat {names}. Řádky tam mohou tuto osobu stále uvádět."
      }
    },
    "roles": {
      "unavailable": "Role nejsou pro váš účet viditelné, takže zde žádnou nelze přiřadit.",
      "above": "Role s oprávněními, která nemáte, zde nelze udělit ani odebrat.",
      "refused": "Můžete udělit jen role, jejichž oprávnění sami máte, a nemůžete odebrat roli, která má víc oprávnění než vy.",
      "accountRefused": "Tato osoba má oprávnění nebo řádky, ke kterým nemáte přístup, proto nemůžete změnit její e-mail ani jí poslat nový přihlašovací odkaz.",
      "reachRefused": "Tím byste získali přístup k řádkům, které vám vaše role nedává.",
      "signInLocked": "Tato osoba má oprávnění nebo řádky, ke kterým nemáte přístup, proto nový odkaz může poslat jen někdo, kdo k nim přístup má."
    },
    "rolesDialog": {
      "description": "Uživatel dostane sjednocení všech rolí, které má.",
      "failed": "Role se nepodařilo změnit",
      "title": "Role uživatele {name}",
      "invitedNote": "Přidělením další role skončí aktuální pozvánka této osoby: poté jí pošlete nový odkaz."
    },
    "rolesLocked": "Změna rolí vyžaduje oprávnění „Spravovat role“.",
    "search": "Hledat podle jména nebo e-mailu",
    "sampleNote": "{count} ukázkových osob přišlo s ukázkovými daty aplikace. Nemohou se přihlásit a odstraněním ukázkových dat zmizí.",
    "status": {
      "active": "Aktivní",
      "invited": "Pozvaný(á)",
      "sample": "Ukázková osoba",
      "suspended": "Pozastavený(á)"
    },
    "subtitle": "Všichni, kdo se mohou přihlásit, s jejich rolemi a týmy.",
    "title": "Lidé",
    "twoFactorOn": "Dvoufázové ověření je zapnuté",
    "twoFactorShort": "2FA",
    "actionFailed": "Tato změna nebyla provedena",
    "teams": {
      "title": "Týmy",
      "failed": "Tým se nepodařilo změnit",
      "over": "{name} vede víc než {max} lidí. Dosáhne jen na prvních {max}.",
      "empty": "Zatím žádné týmy",
      "deleteTitle": "Smazat „{name}“?",
      "deleteBody": "Vedoucí přestane dosahovat na řádky členů. Žádného účtu ani řádku se to nedotkne.",
      "delete": "Smazat tým",
      "memberCount": "{count, plural, one {# osoba} few {# osoby} other {# osob}}",
      "noMembers": "V tomto týmu zatím nikdo není.",
      "leads": "Vede",
      "removeLabel": "Odebrat {name} z týmu {team}",
      "addMember": "Vyberte někoho…",
      "sample": "{name} (ukázka)",
      "add": "Přidat",
      "pageSubtitle": "Skupiny lidí, každá s někým, kdo ji vede.",
      "notice": "Tým určuje, čí záznamy může osoba otevřít, když její role říká „řádky svého týmu“.",
      "rolesLink": "Role a přístup",
      "newTeam": "Nový tým",
      "summary": "{teams, plural, one {# tým} few {# týmy} other {# týmů}} · {people, plural, one {# osoba} few {# osoby} other {# osob}} v jednom či více",
      "loadFailed": "Týmy se nepodařilo načíst.",
      "caption": "Týmy, kdo každý vede a kdo v něm je",
      "colTeam": "Tým",
      "colLead": "Vedoucí",
      "colMembers": "Členové",
      "noLead": "Nikdo ho nevede",
      "onlyLead": "Jen vedoucí",
      "inAll": "{names} · celkem {count, plural, one {# osoba} few {# osoby} other {# osob}}",
      "emptyBody": "Dokud žádný není, role nastavená na „řádky svého týmu“ otevře tytéž řádky jako „vlastní“.",
      "untitled": "Tým bez názvu",
      "sheetEyebrow": "Tým",
      "nameLabel": "Název",
      "namePlaceholder": "např. Sever",
      "people": "Lidé",
      "peopleHint": "Zaškrtněte, kdo vede. „Řádky svého týmu“ u vedoucího zahrnují všechny zde.",
      "addLabel": "Přidat osobu",
      "save": "Uložit tým",
      "needName": "Nejdřív týmu dejte název."
    },
    "teamLeads": "{team} (vede)",
    "handOver": {
      "title": "Předat {count, plural, one {jeho # řádek} few {jeho # řádky} other {jeho # řádků}} komu…",
      "remove": "Patří osobě {name}. Po trvalém odebrání by nepatřily nikomu: vyberte, kdo je převezme.",
      "suspend": "Patří osobě {name}. Po pozastavení zůstanou jí, dokud je někdo nepřevezme.",
      "later": "{name} je pozastaven(a) a stále mu/jí patří. Vyberte, kdo je převezme.",
      "keep": "Zatím nikdo",
      "laterTitle": "Předat řádky osoby {name}",
      "unknown": "Nepodařilo se zjistit, které řádky uvádějí osobu {name}.",
      "none": "Žádný řádek neuvádí osobu {name}.",
      "failed": "Řádky se nepodařilo předat",
      "confirm": "Předat"
    },
    "suspend": {
      "title": "Pozastavit osobu {name}?",
      "body": "{name} se už nebude moci přihlásit a bude všude odhlášen(a). Účet, role a historie zůstanou a můžete je znovu aktivovat.",
      "failed": "Účet se nepodařilo pozastavit",
      "confirmHand": "Předat a pozastavit"
    },
    "apiKeys": {
      "revokedOnSuspend": "Všechny klíče API, které vytvořil uživatel {name}, se nyní odvolají. Opětovná aktivace uživatele {name} je nevrátí.",
      "revokedOnRemove": "Všechny klíče API, které vytvořil uživatel {name}, se odvolají."
    },
    "statusLinks": {
      "end": "Ukončit {count, plural, one {# odkaz} few {# odkazy} many {# odkazu} other {# odkazů}} na stránku stavu, které má zkopírované {name}",
      "why": "{name} je jinak může dál otevírat. Přestanou fungovat i v už odeslaných zprávách; další zpráva vytvoří nový odkaz.",
      "confirm": "Ukončit odkazy",
      "endAny": "Ukončit odkazy na stránky stavu, které má zkopírované {name}"
    }
  },
  "invoices": {
    "copySuffix": "{name} (kopie)",
    "untitled": {
      "invoice": "Faktura bez názvu",
      "template": "Šablona bez názvu"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name} (kopie)",
    "untitled": {
      "report": "Sestava bez názvu",
      "template": "Šablona bez názvu"
    }
  },
  "shell": {
    "assistant": {
      "open": "Zeptat se {name}",
      "working": "{name} pracuje",
      "unread": "1 nepřečtená odpověď",
      "proposal": "Čeká na vás změna"
    }
  },
  "quietHours": {
    "title": "Doba klidu",
    "leadOn": "V těchto hodinách se upozornění stále zobrazí ve zvonku, bez zvuku. Čeká jen jeho e-mail a odejde, až skončí. Co pravidlo označí jako naléhavé, se odešle ihned.",
    "leadOff": "Vypnuto. Upozornění a jejich e-maily přicházejí hned, jak vzniknou.",
    "on": "Zapnuto",
    "off": "Vypnuto",
    "zone": "Vaše časové pásmo",
    "zoneDefault": "Firemní ({zone})",
    "days": "Dny a časy",
    "fromShort": "Od",
    "toShort": "do",
    "from": "Klid od, {day}",
    "to": "Klid do, {day}",
    "endsOn": "končí {day}",
    "copy": "Použít časy ze dne {day} pro každý den",
    "example": "E-mail, který přijde v den {day} v {from}, odejde v den {endDay} v {to}, pokud jeho druh není zaškrtnutý níže.",
    "always": "Přesto mě ihned upozornit na…",
    "alwaysNote": "Souhrny mají vlastní den a čas, níže.",
    "summariesTitle": "Souhrny",
    "summariesLead": "E-maily, které vám pravidlo posílá s vašimi vlastními řádky, třeba týdenní souhrn. Každý je e-mail: v době klidu počká jako každý jiný.",
    "summariesOff": "Vypnuto. Žádné pravidlo vám nepošle souhrn. Váš den a čas zůstanou uložené, až je znovu zapnete.",
    "digestDay": "Den",
    "digestWhenRun": "V den, kdy se vytvoří",
    "digestTime": "Čas"
  },
  "consent": {
    "panel": {
      "title": "Souhlas s e-maily",
      "replied": "Odpověděl(a)",
      "repliedHint": "Tento člověk odpověděl na marketingový e-mail. Tím se zastaví jeho série e-mailů.",
      "record": "Zaznamenat souhlas…",
      "saidNo": "Odmítl(a)",
      "loadFailed": "Souhlas s e-maily se nepodařilo načíst.",
      "retry": "Zkusit znovu",
      "loading": "Načítá se souhlas s e-maily…",
      "banner": "Na seznamu „Neposílat e-maily“ od {date} ({why}). Marketingové e-maily tohoto člověka vynechají; servisní e-maily jako nabídky a účtenky mu dál chodí.",
      "erased": "Tento člověk byl vymazán. Jeho adresa zůstává na seznamu „Neposílat e-maily“, aby mu už nikdy nepřišel e-mail. Nic dalšího se o něm neuchovává.",
      "noAddress": "Tento záznam zatím nemá e-mailovou adresu.",
      "history": "Historie souhlasu",
      "historyNote": "Nejnovější nahoře. Uchováno tak, jak se to stalo; záznamy nelze upravit.",
      "historyEmpty": "Zatím nic nezaznamenáno."
    },
    "purpose": {
      "newsletter": "Newsletter",
      "surveys": "Průzkumy"
    },
    "state": {
      "yes": "Smí dostávat e-maily",
      "notAsked": "Nedotázáno",
      "unsubscribed": "Odhlášeno",
      "no": "Odmítnuto"
    },
    "why": {
      "link": "odhlášení",
      "spam": "označeno jako spam",
      "bounce": "e-mail se vrátil",
      "hand": "přidáno ručně",
      "relayUnsubscribe": "odhlášení přes poštovní službu",
      "oldMark": "odhlášení před zavedením záznamů",
      "leadFinder": "námitka přes Lead finder",
      "erased": "vymazáno na žádost"
    },
    "how": {
      "inPerson": "Osobně",
      "phone": "Telefonicky",
      "email": "E-mailem",
      "paper": "Na papíře"
    },
    "line": {
      "form": "Souhlas ve formuláři „{form}“",
      "formVersion": "Souhlas ve formuláři „{form}“ (znění {version})",
      "confirmed": "Potvrzeno e-mailem",
      "confirmedOn": "potvrzeno e-mailem {date}",
      "recorded": {
        "inPerson": "Souhlas osobně, zaznamenal(a) {name}",
        "phone": "Souhlas telefonicky, zaznamenal(a) {name}",
        "email": "Souhlas e-mailem, zaznamenal(a) {name}",
        "paper": "Souhlas na papíře, zaznamenal(a) {name}"
      },
      "ticked": "Zaškrtl(a) {name}",
      "unticked": "Zrušil(a) zaškrtnutí {name}",
      "reviewYes": "Potvrdil(a) {name}",
      "reviewYesExtra": "(zaškrtnuto před zavedením záznamů)",
      "reviewNo": "Vynechal(a) {name} při kontrole odeslání",
      "import": "Převzato ze souboru",
      "importNo": "Převzato ze souboru jako ne",
      "ownPageYes": "Souhlas na vlastní stránce",
      "ownPageNo": "Odmítnutí na vlastní stránce",
      "forget": "Žádost o zapomenutí údajů",
      "ruleYes": "Nastaveno na ano automatizací",
      "ruleNo": "Nastaveno na ne automatizací",
      "apiYes": "Nastaveno na ano přes API",
      "apiNo": "Nastaveno na ne přes API",
      "systemYes": "Nastaveno na ano",
      "systemNo": "Nastaveno na ne",
      "unsubscribed": {
        "newsletter": "Odhlášeno z newsletteru odkazem v e-mailu",
        "surveys": "Odhlášeno z průzkumů odkazem v e-mailu"
      },
      "unsubscribedAll": "Odhlášeno ze všech marketingových e-mailů odkazem v e-mailu",
      "oneClick": "Odhlášeno tlačítkem pro odhlášení v poštovní aplikaci",
      "mailService": "Zastaveno poštovní službou",
      "replied": "Odpověď – série e-mailů zastaveny",
      "by": "– {name}",
      "from": "z {ip}",
      "note": "„{note}“"
    },
    "toast": {
      "recorded": "Souhlas zaznamenán: {purpose}.",
      "replied": "Označeno jako odpověď. Série e-mailů se zastaví.",
      "saidNo": "Tento člověk je teď na seznamu „Neposílat e-maily“.",
      "already": "Tento člověk už na seznamu „Neposílat e-maily“ byl.",
      "failed": "Nic se neuložilo. Zkuste to znovu.",
      "erased": "Tento člověk byl vymazán: nic dalšího se o něm nezaznamenává."
    },
    "confirm": {
      "repliedTitle": "Označit jako odpověď?",
      "repliedConfirm": "Označit jako odpověď",
      "saidNoTitle": "Dát na seznam „Neposílat e-maily“?",
      "saidNoBody": "Marketingové e-maily tohoto člověka od teď vynechají; servisní e-maily jako nabídky a účtenky mu dál chodí. Ze seznamu ho může vyřadit jen Super Admin.",
      "saidNoConfirm": "Dát na seznam",
      "cancel": "Zrušit"
    },
    "dialog": {
      "title": "Zaznamenat souhlas",
      "purpose": "Účel",
      "how": "Jak souhlas dal(a)?",
      "note": "Poznámka",
      "stamp": "Uloží se s ním vaše jméno a dnešní datum.",
      "cancel": "Zrušit",
      "save": "Zaznamenat souhlas",
      "close": "Zavřít"
    }
  },
  "shownIn": {
    "label": "Zobrazeno v",
    "all": "Všechny pracovní prostory",
    "chosen": "Jen tyto pracovní prostory",
    "none": "Žádný pracovní prostor",
    "noneHint": "Není uvedeno v žádném pracovním prostoru. Zaškrtněte některý, aby se tam zobrazilo. Co ho už používá, ho dál odesílá.",
    "unseen": "{count, plural, one {Zobrazeno také v # pracovním prostoru, který nevidíte.} few {Zobrazeno také v # pracovních prostorech, které nevidíte.} many {Zobrazeno také v # pracovního prostoru, který nevidíte.} other {Zobrazeno také v # pracovních prostorech, které nevidíte.}}",
    "unseenChip": "{count, plural, one {# další pracovní prostor} few {# další pracovní prostory} many {# dalšího pracovního prostoru} other {# dalších pracovních prostorů}}",
    "filter": {
      "label": "Pracovní prostor",
      "other": "Ostatní databáze"
    },
    "hidden": {
      "here": "Není uvedeno v {workspace}. Co ho používá, ho dál odesílá.",
      "other": "Zde není uvedeno. Co ho používá, ho dál odesílá."
    },
    "kind": {
      "emailTemplate": "E-mailová šablona",
      "report": "Rozvržení sestavy",
      "invoice": "Rozvržení faktury"
    },
    "deletePlan": {
      "lead": "{count, plural, one {# položka je uvedena jen zde. Po smazání nebude uvedena v žádném pracovním prostoru:} few {# položky jsou uvedeny jen zde. Po smazání nebudou uvedeny v žádném pracovním prostoru:} many {# položky je uvedeno jen zde. Po smazání nebude uvedeno v žádném pracovním prostoru:} other {# položek je uvedeno jen zde. Po smazání nebudou uvedeny v žádném pracovním prostoru:}}",
      "after": "Zůstanou zachovány a co je používá, je dál odesílá. Nové pracovní prostory pro ně můžete vybrat později."
    },
    "saveFailed": "Nepodařilo se změnit, kde je uvedeno",
    "docsLink": "Jak funguje Zobrazeno v"
  },
  "appCopies": {
    "retired": {
      "body": "Na této adrese už není. Otevřete kopii, kterou jste mysleli:",
      "open": "Otevřít na {database}",
      "title": "{app} je nainstalovaná na {databases}"
    }
  },
  "appFiles": {
    "download": {
      "action": "Stáhnout",
      "again": "Stáhnout znovu",
      "appLabel": "Stáhnout {name}",
      "body": "Soubor obsahuje obrazovky a jejich zdrojový kód, aby je jiný server mohl dál upravovat. Nastavení sestavení a skripty jsou vynechány.",
      "buildFailed": "Obrazovky se nepodařilo sestavit, takže aplikaci nelze zabalit. {message}",
      "cancel": "Zrušit",
      "catalog": "Tato aplikace je z katalogu. Její obrazovky se zde nikdy znovu nebalí.",
      "checkFailed": "Aplikace neprošla kontrolou, takže ji nelze zabalit.",
      "close": "Hotovo",
      "closeLabel": "Zavřít",
      "copied": "Zkopírováno",
      "copy": "Kopírovat",
      "downloading": "Stahuje se {file}",
      "fingerprint": "Otisk",
      "fingerprintHint": "Kdo ji instaluje, může soubor podle tohoto ověřit.",
      "hitId": "{file}, řádek {line}: identifikátor tohoto serveru",
      "hitSecret": "{file}, řádek {line}: tajný údaj, který uchovává tento server",
      "leaks": "Soubor by obsahoval něco, co musí zůstat na tomto serveru, proto nebyl vytvořen. Odstraňte to z těchto souborů a pak stáhněte znovu.",
      "noVersions": "Zatím není nic sestaveno, takže není co stáhnout.",
      "notInstalled": "Tato aplikace ještě není nainstalovaná ze své složky, takže nemá verzi, od které začít.",
      "notYet": "Vytvoří se, až stisknete Stáhnout",
      "packing": "Kontrola, sestavení a balení…",
      "title": "Stáhnout {app}",
      "tooLarge": "Soubor by měl {size} a nahrání pojme nejvýš 32 MB. Obvyklou příčinou jsou velké obrázky v obrazovkách nebo ukázkových řádcích.",
      "version": "Verze",
      "versionBelow": "Nesmí být nižší než {version}, verze, ve které aplikace je.",
      "versionShape": "Verze jsou tři čísla, například 1.2.0."
    }
  },
  "workspaces": {
    "filter": {
      "label": "Pracovní prostor",
      "all": "Všechny pracovní prostory"
    },
    "column": "Pracovní prostory",
    "alsoIn": "také v {workspace}",
    "section": {
      "addOn": "Doplněk"
    },
    "serverNav": "Server",
    "card": {
      "server": "Server",
      "notInOne": "Mimo pracovní prostor",
      "workspace": "Pracovní prostor"
    },
    "menu": {
      "title": "Pracovní prostory na {server}",
      "manage": "Spravovat pracovní prostory"
    },
    "databases": "{count, plural, one {# databáze} few {# databáze} many {# databáze} other {# databází}}",
    "view": {
      "label": "Zobrazit pracovní prostory",
      "one": "Po jednom",
      "all": "Vše v jedné nabídce",
      "caption": "Platí pro všechny na tomto serveru.",
      "docsLink": "Jak se obě zobrazení liší"
    },
    "switched": "Přepnuto na {name}"
  },
  "operatorLock": {
    "chip": "Nastaveno provozovatelem",
    "lockedOff": "Provozovatel toto pro tuto instalaci vypnul."
  },
  "operatorSwitches": {
    "sqlite": "Tato instalace neotevírá soubory SQLite: provozovatel povoluje jen databázové servery.",
    "unlistedHost": "Tato instalace se připojuje jen k databázovým hostitelům, které provozovatel povoluje.",
    "otherLogin": "Na tomto databázovém hostiteli fungují jen přihlášení a databáze, které provozovatel této instalaci přidělil.",
    "metaFixed": "Provozovatel určuje, kde tato instalace uchovává svá vlastní data.",
    "storage": "Provozovatel uchovává soubory této instalace na vlastním disku, takže nelze přidat ani otestovat jiné úložiště.",
    "webhooks": "Provozovatel pro tuto instalaci vypnul kroky webhooku.",
    "aiProvider": "Provozovatel v této instalaci povoluje jen váš vlastní klíč k Anthropic, OpenAI nebo Google.",
    "aiAddress": "Provozovatel v této instalaci nepovoluje vlastní adresu AI.",
    "payments": "Provozovatel pro tuto instalaci vypnul platební služby.",
    "smsProviders": "Provozovatel pro tuto instalaci vypnul textové zprávy.",
    "askOperator": "Změnit to může jen ten, kdo tuto instalaci provozuje.",
    "dataOverCap": "Tato databáze překročila limit velikosti zkušební verze, a je proto jen pro čtení. Pokračujte smazáním několika řádků.",
    "storageOverCap": "Soubory této instalace překročily limit zkušební verze, a nic dalšího proto nelze uložit. Pokračujte smazáním několika souborů.",
    "extraSources": "Zkušební verze připojí nejvýše 3 databáze. Chcete-li připojit jinou, jednu odeberte.",
    "sizeCapNotice": "Tato databáze překročila limit zkušební verze {limit} MB, a je proto jen pro čtení. Pokračujte smazáním několika řádků.",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "Limit {limit} MB",
    "sizeCapReadOnly": "Jen pro čtení: databáze překročila limit zkušební verze",
    "packageUploads": "Provozovatel na této instalaci instaluje doplňky a aplikace jen z katalogu, nahrávání je proto vypnuté.",
    "serverCodeUploads": "Tato instalace přijímá jen nahrané balíčky bez serverového kódu. Tento balíček má část, která by běžela na serveru.",
    "uploadLimit": "Tato instalace přijímá {limit} nahrání balíčků denně a ta jsou vyčerpaná. Zkuste to později.",
    "packageUnderReview": "Provozovatel tento balíček kontroluje. Nainstalovat jej půjde, jakmile kontrolou projde; obvykle to trvá jen pár minut.",
    "packageRefused": "Kontrola provozovatele tento balíček odmítla: {reason}",
    "designerUploads": "Provozovatel pro tuto instalaci vypnul nahrávání do Designeru.",
    "designerCode": "Provozovatel pro tuto instalaci vypnul vlastní kód: Designer staví jen z nastavení.",
    "ownBuilds": "Provozovatel pro tuto instalaci vypnul vlastní sestavení.",
    "designerNetwork": "Provozovatel pro tuto instalaci vypnul hledání obrázků a Figmu.",
    "userMail": "Tato zkušební verze skončila, tato instalace proto už neposílá e-maily.",
    "testBudget": "Tato instalace za poslední minutu otestovala {limit} připojení k databázím. Počkejte {seconds, plural, one {# sekundu} few {# sekundy} many {# sekundy} other {# sekund}} a zkuste to znovu.",
    "payPages": "Provozovatel pro tuto instalaci vypnul platební stránky.",
    "paymentWebhooks": "Provozovatel nedovoluje platebním službám volat tuto instalaci.",
    "mappedDomains": "Na tuto instalaci mohou ukazovat jen domény, které provozovatel uvedl.",
    "marketingCampaigns": "Provozovatel pro tuto instalaci vypnul marketingové kampaně.",
    "liftMailHold": "V této instalaci zůstávají dnešní nedoručené zprávy a hlášení spamu na seznamu „neposílat e-maily“ až do zítřka.",
    "customerScreens": "AI dodávaná s touto instalací vytváří jen přehledy. Obrazovky pro zákazníky potřebují váš vlastní klíč k AI.",
    "reasonOperatorAiOnly": "V této instalaci běží AI přes připojení provozovatele, pokud nepřidáte vlastní klíč k Anthropic, OpenAI nebo Google.",
    "reasonOperatorAiScope": "AI dodávaná s touto instalací vytváří jen přehledy.",
    "reasonNotAllowed": "Provozovatel to v této instalaci nepovoluje."
  },
  "demo": {
    "accounts": {
      "title": "Toto je demo",
      "lead": "Vyberte si účet a rozhlédněte se. Dostanete vlastní kopii: měňte, co chcete, nikdo jiný to neuvidí a do jednoho dne se smaže.",
      "signInAs": "Přihlásit se jako {label}"
    },
    "locked": {
      "title": "Nastavení je v tomto demu uzamčené",
      "body": "Všichni, kdo toto demo zkoušejí, začínají se stejným nastavením, proto ho tu nelze měnit. Záznamy ano: přidávejte, upravujte a mažte, jak chcete. Ve vlastním Adminiu je tohle všechno otevřené.",
      "primary": "Zpět do aplikace"
    },
    "refused": {
      "full": "Toto demo je teď plné. Zkuste to znovu za pár minut.",
      "limit": "Z této sítě bylo spuštěno příliš mnoho dem. Zkuste to znovu za hodinu.",
      "notReady": "Toto demo se právě aktualizuje. Zkuste to znovu za pár minut.",
      "size": "Vaše kopie tohoto dema je plná, proto do ní už nelze nic uložit.",
      "setup": "Toto je demo, proto jeho nastavení nelze měnit. Záznamy ano.",
      "off": "V demu je to vypnuté."
    }
  },
  "trial": {
    "noBackups": "Zkušební verze se nezálohují. Exportujte vše, co si chcete ponechat.",
    "daysLeft": "{count, plural, one {Zbývá # den} few {Zbývají # dny} many {Zbývá # dne} other {Zbývá # dní}}",
    "exportEverything": "Exportovat vše",
    "upgrade": "Upgradovat",
    "ended": "Tato zkušební verze skončila.",
    "readOnly": "Jen pro čtení: tato zkušební verze skončila",
    "readOnlyChip": "Jen pro čtení",
    "upgradeLine": "Ponechat tuto instalaci: vše zůstane tak, jak je.",
    "ownDatabase": "Používá se vaše databáze na {host}",
    "ownDatabaseNoHost": "Používá se vaše vlastní databáze",
    "ownDatabaseDown": "Vaše databáze na {host} není dostupná: {reason}",
    "ownDatabaseDownNoHost": "Vaše databáze není dostupná: {reason}",
    "ownDatabaseChange": "Změnit",
    "ownDatabaseReason": {
      "auth": "uživatelské jméno nebo heslo bylo odmítnuto",
      "unreachable": "neodpovídá",
      "dns": "její adresu nelze najít",
      "tls": "zabezpečené připojení selhalo",
      "refusedByUs": "tento server se k této adrese nepřipojuje",
      "locked": "přihlášení bylo odmítnuto příliš často, proto se čeká až hodinu",
      "ipv6Only": "je dostupná pouze přes IPv6",
      "noDatabase": "databáze neexistuje",
      "noPermission": "tento účet ji nesmí číst",
      "empty": "nemá žádné tabulky"
    }
  },
  "analytics": {
    "title": "Analytika",
    "subtitle": "Čísla z vašich tabulek a od vašich návštěvníků na jednom místě.",
    "tab": {
      "overview": "Přehled",
      "boards": "Nástěnky",
      "visitors": "Návštěvníci"
    },
    "period": {
      "menu": "Období",
      "today": "Dnes",
      "days7": "7 dní",
      "days30": "30 dní",
      "month": "Tento měsíc",
      "lastMonth": "Minulý měsíc",
      "custom": "Vlastní…",
      "customShort": "Vlastní",
      "zoneNote": "„Tento měsíc“ se počítá v časovém pásmu firmy ({zone}).",
      "applies": "Platí pro {n} z {m} čísel"
    },
    "compare": {
      "label": "Porovnat s:",
      "menu": "Porovnat s",
      "prior": "Předchozí období",
      "year": "Stejné období loni",
      "note": "Číslo bez údajů za srovnávané období neukazuje žádnou změnu místo +100 %."
    },
    "custom": {
      "title": "Vlastní období",
      "from": "Od",
      "to": "Do",
      "note": "Nejvýše {n} dní.",
      "apply": "Použít",
      "order": "První den musí být před posledním.",
      "future": "Vyberte dny nejpozději do dneška.",
      "long": "Vyberte nejvýše {n} dní."
    },
    "reach": {
      "title": "Návštěvníci se k tomuto serveru zatím nedostanou",
      "body": "Tento server nemá veřejnou adresu, kterou by návštěvníci mohli otevřít, takže se nic nepočítá. Jakmile ji mít bude, návštěvy se tu objeví do minuty.",
      "check": "Dostanou se návštěvníci na vaše veřejné stránky?",
      "desktopTitle": "Tento počítač neposkytuje veřejné stránky",
      "desktopBody": "Adminium Desktop běží jen na tomto počítači, takže zvenku ho nikdo nenavštíví a nic se nepočítá. Abyste mohli počítat návštěvníky, přesuňte aplikaci na server. Vaše nástěnky a čísla fungují jako obvykle.",
      "desktopLink": "Jak přejít na server"
    },
    "overview": {
      "connection": "Připojení",
      "automatic": "Automatická nástěnka z vašich tabulek",
      "savedNote": "Uloženo jako nástěnka",
      "firstEdit": "První úprava ji uloží jako nástěnku",
      "edit": "Upravit nástěnku",
      "saveFailed": "Nástěnku se nepodařilo uložit. Zkuste to znovu.",
      "visitorsTitle": "Návštěvníci",
      "visitorsWhere": "Váš web a obchod",
      "vsPrior": "oproti předchozímu období",
      "vsYear": "oproti stejnému období loni",
      "allVisitors": "Všichni návštěvníci",
      "allTime": "Celé období (pevné)",
      "fixedMonths": "Posledních {n} měsíců (pevné)",
      "fixedDays": "Posledních {n} dní (pevné)",
      "fixedOwn": "Vlastní období (pevné)",
      "dayOne": {
        "title": "Počítání začalo dnes.",
        "body": "Návštěvy se zde ukážou, jakmile lidé otevřou váš web a obchod.",
        "link": "Vaše veřejné stránky"
      },
      "reachable": "Návštěvníci se k tomuto serveru dostanou",
      "off": {
        "title": "Počítání je vypnuté.",
        "ask": "Požádejte ty, kdo mají na starosti soukromí, aby ho zapnuli.",
        "none": "Na tomto serveru se o návštěvnících nic nepočítá.",
        "turnOn": "Zapnout ve Sledování"
      },
      "held": "Některá čísla jsou skrytá, protože můžete číst jen některé řádky.",
      "nothing": {
        "title": "Zatím žádná čísla k zobrazení",
        "body": "Jakmile bude připojena databáze s tabulkami, které můžete číst, její čísla se ukážou zde."
      },
      "none": {
        "title": "Zatím tu není co počítat",
        "body": "Tato databáze nemá tabulku s daty, ze které by šlo čísla vykreslit. Nástěnky, které vytvoříte, najdete na kartě Nástěnky."
      }
    },
    "boards": {
      "figure": "1 číslo",
      "figures": "{n} čísel",
      "fromApp": "Z aplikace {app}",
      "savedFromOverview": "Uloženo z Přehledu {date}",
      "edited": "Upraveno {when}",
      "editedBy": "Upravil(a) {name} {when}",
      "more": "{name}: další",
      "open": "Otevřít",
      "edit": "Upravit v editoru",
      "toPages": "Přesunout do Stránek",
      "toAnalytics": "Přesunout do Analytiky",
      "history": "Historie",
      "inAnalytics": "Analytika",
      "inPages": "Stránky",
      "madeHere": "Vytvořeno zde",
      "fromApps": "Z aplikací",
      "all": "Vše",
      "show": "Zobrazit",
      "new": "Nová nástěnka",
      "newNote": "Otevře se v editoru a zůstane v Analytice.",
      "name": "Název",
      "newFailed": "Nástěnku se nepodařilo vytvořit. Zkuste to znovu.",
      "make": "Vytvořit nástěnku",
      "none": "Zatím žádné nástěnky",
      "noneBody": "Nástěnka je stránka čísel, která si vyberete. Vytvořte ji v editoru, nebo upravte Přehled a uloží se jako vaše první nástěnka.",
      "countOne": "1 nástěnka, kterou můžete otevřít",
      "count": "{n} nástěnek, které můžete otevřít",
      "note": "Nástěnka je stránka s přehledem. V postranním panelu je na jednom místě: v Analytice, nebo ve Stránkách.",
      "moveFailed": "Nástěnku se nepodařilo přesunout. Zkuste to znovu."
    },
    "board": {
      "gone": "Tato nástěnka tu není",
      "goneBody": "Byla odstraněna, nebo ji nesmíte otevřít.",
      "back": "Všechny nástěnky",
      "breadcrumb": "Drobečková navigace",
      "edit": "Upravit",
      "menu": "Nabídka nástěnky",
      "asPage": "Otevřít jako stránku",
      "share": "Sdílet…",
      "duplicate": "Duplikovat",
      "copyName": "{name} (kopie)",
      "shareButton": "Sdílet"
    },
    "history": {
      "title": "Historie · posledních 10 verzí",
      "made": "Vytvořil(a) nástěnku",
      "period": "Změnil(a) období",
      "added": "Přidal(a) „{title}“",
      "removed": "Odebral(a) „{title}“",
      "movedOne": "Přesunul(a) „{title}“",
      "moved": "Přesunul(a) {n} čísel",
      "changedOne": "Změnil(a) „{title}“",
      "changed": "Změnil(a) nástěnku",
      "someone": "Někdo, kdo tu už není",
      "milo": "Milo, na žádost: {name}",
      "none": "Zatím žádné verze. Každá změna nástěnky se zde uchovává, posledních 10.",
      "restore": "Obnovit",
      "restored": "Vráceno",
      "refused": "Nelze to vrátit: nástěnka se mezitím změnila.",
      "note": "Otevřením verze ji zobrazíte; „Obnovit“ ji vrátí jako novou verzi.",
      "now": "Nyní",
      "preview": "Tato verze: {list}",
      "restoredVersion": "Vrátil dřívější verzi"
    },
    "alert": {
      "title": "Upozornit mě",
      "onOverview": "{figure} · v Přehledu",
      "onBoard": "{figure} · na nástěnce {board}",
      "when": "Dej mi vědět, když je",
      "is": "je",
      "direction": "Směr",
      "above": "nad",
      "below": "pod",
      "change": "změní o %",
      "line": "Hranice",
      "checked": "Kontrolováno každých",
      "often": "Jak často",
      "every15": "15 minut",
      "everyHour": "hodinu",
      "everyDay": "den",
      "by": "Dej mi vědět přes",
      "notice": "Oznámení v Adminiu",
      "email": "E-mail na {email}",
      "ruleAbove": "Spustí se jednou pokaždé, když překročí hranici, a pak čeká, až číslo klesne zpět pod {line}. Nejvýše 10 upozornění denně.",
      "ruleBelow": "Spustí se jednou pokaždé, když překročí hranici, a pak čeká, až číslo stoupne zpět nad {line}. Nejvýše 10 upozornění denně.",
      "ruleChange": "Spustí se jednou pokaždé, když se číslo oproti předchozímu období změní o {line} % nebo více, a pak čeká, až se vrátí do tohoto rozmezí. Nejvýše 10 upozornění denně.",
      "failed": "Upozornění se nepodařilo uložit. Zkuste to znovu.",
      "savedIn": "Uloží se pod vaším jménem: Analytika › Vaše upozornění",
      "save": "Uložit upozornění"
    },
    "email": {
      "title": "Posílat e-mailem každý týden",
      "from": "{board} · ze Sdílet",
      "every": "Každý",
      "at": "V",
      "period": "Období v e-mailu",
      "sevenDays": "Předchozích 7 dní",
      "thirtyDays": "Předchozích 30 dní",
      "monthBefore": "Předchozí měsíc",
      "recipients": "Příjemci · pouze zaměstnanci s účtem",
      "add": "Přidat osobu",
      "addPlaceholder": "Přidat osobu…",
      "matches": "Nalezené osoby",
      "remove": "Odebrat {name}",
      "all": "Vidí všech {count} čísel",
      "some": "{name} uvidí {shown} z {count} čísel — {left} potřebují tabulky, které {name} nemůže číst",
      "none": "{name} nemůže číst žádné z {count} čísel: neodešle se",
      "noBoard": "{name} nemůže otevřít tuto nástěnku",
      "gone": "{name} nemá aktivní účet: neodešle se",
      "shareWith": "Sdílet nástěnku s {name}",
      "preview": "Náhled",
      "previewAs": "Náhled jako {name}",
      "mayNot": "E-mail nástěnky může spustit jen ten, kdo spravuje Plánované přehledy.",
      "note": "Každý dostane čísla, která mu dovoluje jeho vlastní přístup, a to se při každém odeslání počítá znovu. Kdo přístup ztratí, je přeskočen, a dozvíte se to v protokolu běhu.",
      "theirFigures": "Jejich čísla se při odeslání načtou podle jejich vlastního přístupu.",
      "leftOut": "Vynecháno pro vás: {list}. Potřebují tabulky, které nemůžete číst.",
      "openBoard": "Otevřít nástěnku",
      "failed": "E-mail se nepodařilo spustit. Zkuste to znovu.",
      "listed": "Zobrazí se v Plánovaných přehledech jako „Nástěnka · {board}“.",
      "reportName": "Nástěnka · {board}",
      "start": "Začít posílat"
    },
    "addTo": {
      "title": "Přidat na nástěnku",
      "which": "Která nástěnka",
      "new": "Nová nástěnka",
      "none": "Není žádná nástěnka, kterou můžete měnit, a novou vytvořit nemůžete.",
      "add": "Přidat na nástěnku",
      "done": "Přidáno na konec nástěnky.",
      "open": "Otevřít nástěnku",
      "close": "Hotovo",
      "failed": "Číslo se nepodařilo přidat. Zkuste to znovu."
    },
    "alerts": {
      "title": "Vaše upozornění",
      "subtitle": "Uložená pod vaším jménem. Každé čte své číslo s vašimi oprávněními.",
      "above": "Nad {line}",
      "below": "Pod {line}",
      "change": "Změní se o {line} %",
      "every15": "kontroluje se každých 15 minut",
      "everyHour": "kontroluje se každou hodinu",
      "everyDay": "kontroluje se každý den v 09:00",
      "byBoth": "Oznámení v Adminiu a e-mail",
      "byEmail": "E-mail",
      "byNotice": "Oznámení v Adminiu",
      "pausedLostRead": "Pozastaveno: toto číslo už číst nemůžete",
      "pausedFailures": "Pozastaveno: třikrát po sobě se ho nepodařilo přečíst",
      "paused": "Pozastaveno",
      "loadFailed": "Vaše upozornění se nepodařilo načíst. Zkuste to znovu.",
      "none": "Zatím žádná upozornění. Nastavíte ho volbou Upozornit mě v nabídce ⋯ u čísla.",
      "never": "Zatím vás neupozornilo",
      "lastFired": "Naposledy upozornilo {when}",
      "deleteLabel": "Smazat upozornění „{figure}“",
      "delete": "Smazat",
      "deleteFailed": "Upozornění se nepodařilo smazat. Zkuste to znovu."
    }
  },
  "statusLink": {
    "title": "Stránka stavu",
    "intro": "Kdo má soukromý odkaz, vidí bez účtu, jak daleko to je.",
    "copy": "Kopírovat odkaz",
    "renew": "Nový odkaz…",
    "end": "Ukončit odkaz…",
    "copied": "Zkopírováno. Odkaz funguje nejdéle do {date}.",
    "byHand": "Zkopírujte tento odkaz. Funguje nejdéle do {date}.",
    "link": "Soukromý odkaz",
    "ended": "Odkaz byl ukončen. Dalším zkopírováním nebo další zprávou vznikne nový.",
    "copiedBy": "Zkopírovali: {people}",
    "somebodyGone": "odstraněný účet",
    "failed": "Nepodařilo se to",
    "renewTitle": "Vytvořit nový odkaz?",
    "renewBody": "Starý odkaz teď přestane fungovat, i v už odeslaných zprávách. Nový se vám zkopíruje.",
    "renewConfirm": "Vytvořit nový odkaz",
    "endTitle": "Ukončit tento odkaz?",
    "endBody": "Teď přestane fungovat, i v už odeslaných zprávách.",
    "endConfirm": "Ukončit odkaz",
    "copiedOnly": "Zkopírováno.",
    "byHandOnly": "Zkopírujte tento odkaz.",
    "moved": "Dříve předaný odkaz přestal fungovat, protože tento záznam teď patří někomu jinému. Zkopírováním vznikne nový odkaz."
  },
  "signOutKept": {
    "title": "Odhlásit se a přijít o neodeslané?",
    "body": "{count, plural, one {# záznam byl uložen} few {# záznamy byly uloženy} many {# záznamu bylo uloženo} other {# záznamů bylo uloženo}} bez signálu a nikdy neodesláno, nebo odmítnuto. Odhlášením se z tohoto zařízení smažou i s fotkami. Chcete-li je zachovat, zůstaňte přihlášeni a otevřete stránku, na které vznikly.",
    "stay": "Zůstat přihlášen",
    "confirm": "Odhlásit se a smazat je"
  }
} as const;
