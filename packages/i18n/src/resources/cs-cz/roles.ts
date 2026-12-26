// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/roles.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "action": {
    "delete": "Smazat",
    "rename": "Přejmenovat"
  },
  "builtinLocked": "Vestavěné role nelze smazat.",
  "category": {
    "access": "Přístup",
    "data": "Data",
    "operations": "Provoz",
    "workspace": "Server",
    "records": "Stránky a záznamy",
    "apps": "Aplikace"
  },
  "column": {
    "actions": "Akce",
    "members": "Členové",
    "name": "Role"
  },
  "create": {
    "descriptionLabel": "Popis",
    "description": "Nová role začíná zcela bez oprávnění.",
    "failed": "Roli se nepodařilo vytvořit",
    "namePlaceholder": "např. Pracovník podpory",
    "name": "Název",
    "submit": "Vytvořit roli",
    "title": "Nová role"
  },
  "createButton": "Nová role",
  "delete": {
    "confirm": "Smazat roli",
    "description": "Role i její řádky oprávnění budou odstraněny.",
    "failed": "Roli se nepodařilo smazat",
    "hasMembers": "Roli „{name}“ má stále {count, plural, one {# člen} few {# členové} many {# člena} other {# členů}}. Vyberte roli, do které se členové přesunou — Adminium nenechá žádný účet bez role.",
    "noMembers": "Roli „{name}“ nemá nikdo, takže se nic nepřesouvá.",
    "reassignPlaceholder": "Vyberte roli…",
    "reassignTo": "Přesunout členy do role",
    "title": "Smazat roli"
  },
  "list": {
    "title": "Role"
  },
  "loadFailed": {
    "body": "Matice níže je neúplná, takže by její uložení smazalo oprávnění, která se jen nenačetla. Před úpravami načtěte stránku znovu.",
    "title": "Některá oprávnění se nepodařilo přečíst"
  },
  "matrix": {
    "discard": "Zahodit",
    "empty": {
      "body": "Tato instance nehlásí vůbec žádná udělitelná oprávnění, což by se nemělo stát — načtěte stránku znovu, a pokud to přetrvá, zkontrolujte protokol serveru.",
      "title": "Žádná oprávnění k zobrazení"
    },
    "label": "Oprávnění rolí",
    "noChanges": "Žádné neuložené změny",
    "pending": "{count, plural, one {# neuložená změna} few {# neuložené změny} many {# neuložené změny} other {# neuložených změn}}",
    "rowHeader": "Oprávnění",
    "title": "Oprávnění"
  },
  "memberCount": "{count, plural, one {# uživatel} few {# uživatelé} many {# uživatele} other {# uživatelů}}",
  "permission": {
    "apiKeysManage": "Spravovat klíče API",
    "auditRead": "Číst auditní log",
    "connectionsManage": "Spravovat databázová připojení",
    "exportsManage": "Spravovat exporty všech uživatelů",
    "importsManage": "Spravovat importy všech uživatelů",
    "jobsManage": "Spouštět a rušit úlohy na pozadí",
    "manifestsManage": "Instalace a správa aplikací a doplňků",
    "jobsRead": "Vidět všechny úlohy na pozadí",
    "llmRun": "Spustit asistenta AI",
    "pagesManage": "Vytvářet a uspořádat stránky",
    "projectRead": "Číst změny stránek a schématu pro stažení do projektu",
    "reportsManage": "Spravovat naplánované sestavy",
    "rolesManage": "Spravovat role a oprávnění",
    "schemaRemap": "Upravovat popisky a úpravy schématu",
    "schemaDdl": "Vytvářet, upravovat a mazat tabulky",
    "settingsManage": "Spravovat nastavení serveru",
    "usersManage": "Spravovat uživatele",
    "filesManage": "Spravovat soubory všech uživatelů",
    "storageManage": "Spravovat cíle úložiště",
    "designerUse": "Vytvářet aplikace v Adminium Designer",
    "paymentsManage": "Nastavit platby",
    "paymentsRefund": "Vracet peníze",
    "paymentsView": "Zobrazit aktivitu plateb a exportovat ji",
    "smsManage": "Nastavit textové zprávy",
    "textsRead": "Číst textové zprávy zákazníků",
    "textsReply": "Odpovídat na textové zprávy zákazníků",
    "shippingManage": "Nastavit dopravu",
    "privacyManage": "Najít, stáhnout a spravovat údaje osoby",
    "privacyPeople": "Najít, stáhnout a vymazat údaje osoby",
    "privacyRecords": "Zobrazit, co se uchovává a kdo co otevřel, a nastavovat blokace mazání",
    "analyticsView": "Zobrazit návštěvníky a to, co se počítá",
    "translationsManage": "Upravovat, importovat a exportovat překlady",
    "translationsAi": "Vyplňovat překlady pomocí AI",
    "reviewsDelete": "Trvale mazat recenze",
    "aiMake": "Vytvářet obsah pomocí AI",
    "booksRead": "Vidět, co jde do účetnictví",
    "booksManage": "Přiřazovat, odesílat a vynechávat, co jde do účetnictví"
  },
  "rename": {
    "failed": "Roli se nepodařilo přejmenovat",
    "title": "Přejmenovat roli"
  },
  "saveFailed": {
    "title": "Nepodařilo se uložit všechny role"
  },
  "subtitle": "Co smí každá role. Uživatel dostane sjednocení všech rolí, které má.",
  "title": "Role a oprávnění",
  "data": {
    "pagesView": "Vidět všechny stránky",
    "read": "Číst záznamy",
    "readPii": "Vidět osobní údaje v záznamech",
    "history": "Vidět, kdo záznam změnil, tam, kde to tabulka neukazuje každému",
    "create": "Vytvářet záznamy",
    "update": "Upravovat záznamy",
    "delete": "Mazat záznamy",
    "export": "Exportovat záznamy",
    "import": "Importovat záznamy",
    "pagesEdit": "Měnit rozvržení stránek",
    "narrow": "{count, plural, one {# oprávnění} few {# oprávnění} other {# oprávnění}} pro jednotlivou stránku nebo tabulku platí také, navíc k řádkům níže. Uložení je zachová."
  },
  "apps": {
    "every": "Otevírat obrazovky pro personál všech aplikací",
    "one": "Otevírat obrazovky pro personál aplikace {app}",
    "shippingBook": "{app}: kupovat štítky v mezích, které nastavíte",
    "shippingCancel": "{app}: žádat o vrácení peněz za štítek",
    "shippingCustoms": "{app}: podávat celní prohlášení"
  },
  "rows": {
    "locked": "Super Admin dosáhne na každý řádek.",
    "saveFirst": "Nejprve uložte nebo zahoďte změny oprávnění.",
    "action": "Řádky",
    "actionLabel": {
      "read": "Číst",
      "update": "Měnit",
      "delete": "Mazat"
    },
    "way": {
      "person": "osobě ve sloupci {column}",
      "listingDated": "komukoli, kdo je k němu ten den zapsán v tabulce {table}",
      "listing": "komukoli, kdo je k němu zapsán v tabulce {table}",
      "parent": "každému, kdo dosáhne na jeho záznam v tabulce {table}",
      "whileIn": "dokud je {column} {values}",
      "whileEmpty": "dokud je {column} prázdné",
      "whileSet": "dokud je {column} vyplněné"
    },
    "follows": "Řídí se podle: {table}",
    "belongs": "Řádek patří {ways}.",
    "sentence": {
      "all": "Každý řádek tabulky {table}.",
      "allWhile": "Každý řádek tabulky {table}",
      "team": "Jen řádky, které patří této osobě nebo někomu z týmu, který vede",
      "own": "Jen řádky, které patří této osobě",
      "unowned": "a řádky, které zatím nikomu nepatří",
      "while": "jen dokud je {column} {values}",
      "by": "a jen ty, ve kterých je uvádí {column}",
      "notThrough": "ale ne jako někdo uvedený v {listings}",
      "listedWhile": "a jako někdo uvedený v {listing} jen dokud je tam {column} {values}",
      "listedWhileEmpty": "a jako někdo uvedený v {listing} jen dokud je tam {column} prázdné",
      "listedWhileSet": "a jako někdo uvedený v {listing} jen dokud je tam {column} vyplněné",
      "viaOwn": "Jen řádky tabulky {table}, jejichž {via} je uvádí v {column}",
      "viaTeam": "Jen řádky tabulky {table}, jejichž {via} uvádí v {column} je nebo někoho z týmu, který vedou",
      "allWho": "Každý řádek tabulky {table}, ať je {column} kdokoli.",
      "only": "Jen řádky tabulky {table}, kde {ways}",
      "onlyTeam": "Jen řádky tabulky {table}, kde {ways}, nebo někdo z týmu, který vede",
      "onlyTeamWays": "Jen řádky tabulky {table}, kde {ways}, nebo totéž pro někoho z týmu, který vede"
    },
    "title": "Na které řádky dosáhne role „{role}“",
    "intro": "Role dosáhne na každý řádek tabulky, kterou smí otevřít, pokud ji tady neomezíte. Omezení pro člověka platí jen tehdy, když je omezená každá role, která mu tabulku dává.",
    "loadFailed": "Tabulky se nepodařilo načíst.",
    "empty": {
      "title": "Není co omezit",
      "body": "Žádná tabulka, kterou tato role smí otevřít, neříká, komu její řádky patří."
    },
    "tryAs": "Vyzkoušet jako",
    "tryAsNone": "Nikdo",
    "samplePerson": "{name} (ukázka)",
    "failed": "Omezení řádků se nepodařilo uložit",
    "private": "Čtou ji lidé, kterým daný řádek patří, a nikdo jiný. Není tu co volit.",
    "reachLabel": "{action}: které řádky",
    "reach": {
      "all": "Všechny řádky",
      "own": "Vlastní",
      "team": "Řádky týmu",
      "allWhile": "Každý řádek, jen dokud…"
    },
    "unowned": "a řádky, které zatím nikomu nepatří",
    "widened": "Tato role otevírá tabulku přes širší oprávnění. Uložením omezení dostane tabulku také jmenovitě.",
    "count": "{name} by viděl(a) {reached} z {total} řádků tabulky {table}.",
    "capped": "Tato osoba vede víc lidí, než kolik se do jednoho dosahu vejde, takže se nepočítá celý její tým.",
    "lifted": "{name} má také {roles}, což dává každý řádek. Toto omezení pro ni neplatí.",
    "several": "Stačí kterákoli z nich. Nastavila je aplikace a zůstávají tak, jak je zapsala.",
    "wayIs": {
      "person": "{column} je tato osoba",
      "listing": "je tato osoba zapsána v tabulce {table}",
      "listingDated": "je tato osoba ten den zapsána v tabulce {table}",
      "parent": "tato osoba dosáhne na jeho záznam v tabulce {table}"
    }
  },
  "partsOff": "Její část aplikace je vypnutá: dokud se nezapne, role nic neuděluje.",
  "people": {
    "unnamed": "Nepojmenovaná osoba"
  },
  "limits": {
    "note": "Můžete udělit jen oprávnění, která sami máte. Ostatní se zobrazují, ale nelze je změnit.",
    "notHeld": "Toto oprávnění nemáte, proto ho nemůžete udělit.",
    "roleAbove": "Tato role má oprávnění, která vy nemáte, proto ji nemůžete změnit.",
    "refused": "Můžete udělit jen oprávnění, která sami máte, a nemůžete změnit roli, která má víc oprávnění než vy.",
    "noTargets": "Neexistuje role, kterou můžete udělit a na kterou by se tito členové mohli přesunout, takže tuto roli zatím nelze smazat.",
    "fullAccess": "„Instalace a správa aplikací a doplňků“ znamená plný přístup: aplikace a doplňky spouštějí kód na tomto serveru. Udělte to jen tomu, koho byste jmenovali superadministrátorem."
  },
  "aiLimit": {
    "tokens": "tokenů",
    "bad": "Celé číslo od {min} do {max}, nebo prázdné pro výchozí hodnotu.",
    "failed": "Limit se nepodařilo uložit.",
    "title": "Limit AI na běh (tokeny)",
    "help": "Kolik smí spotřebovat jedno vyplnění role bez „Spustit asistenta AI“. Používá výchozí připojení. Prázdné znamená výchozí hodnotu, {n} tokenů.",
    "none": "Žádná role nevyplňuje překlady pomocí AI bez „Spustit asistenta AI“: role s oběma si volí vlastní strop."
  }
} as const;
