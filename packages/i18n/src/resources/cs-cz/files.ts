// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/files.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "toast": {
    "restored": "Soubor „{name}“ obnoven",
    "restoreFailed": "Tento soubor se nepodařilo obnovit",
    "trashed": "Soubor „{name}“ přesunut do koše",
    "trashFailed": "Tento soubor se nepodařilo přesunout do koše"
  },
  "title": "Soubory",
  "subtitle": "Všechny soubory na tomto serveru: ty u záznamů i v knihovně. A kde je každý uložen.",
  "search": "Hledat podle názvu souboru",
  "trash": {
    "notice": {
      "title": "Koš se vyprazdňuje sám",
      "body": "Soubor v koši se po uplynutí doby uchování na tomto serveru odstraní i s daty. Co ještě potřebujete, obnovte předtím."
    }
  },
  "listFailed": {
    "title": "Tyto soubory se nepodařilo načíst"
  },
  "empty": {
    "filtered": {
      "title": "Nic tu není",
      "body": "Zrušte hledání, nebo v postranním panelu zvolte jinou zkratku."
    },
    "title": "Zatím žádné soubory",
    "body": "Soubory se sem dostanou, když je někdo přidá k záznamu nebo vyplní pole souboru.",
    "library": "Zatím zde nic nebylo nahráno."
  },
  "loadMore": "Načíst další soubory",
  "usage": {
    "label": "Využité úložiště",
    "used": "{size} využito",
    "count": "{count, plural, one {# soubor} few {# soubory} many {# souboru} other {# souborů}}",
    "diskLabel": "Využité místo",
    "ofDisk": "{used} z {size} na tomto disku"
  },
  "rail": {
    "label": "Zkratky souborů",
    "byTable": "Podle tabulky",
    "byDestination": "Podle cíle úložiště",
    "byConnection": "Podle připojení"
  },
  "preset": {
    "all": "Všechny soubory",
    "unattached": "Zatím nepoužité",
    "trash": "Koš",
    "recent": "Nedávné",
    "unattachedHelp": "Nahrané soubory, které si žádný záznam nevzal. Po {hours} hodinách se přesunou do koše.",
    "library": "Nahrané zde"
  },
  "column": {
    "name": "Soubor",
    "size": "Velikost",
    "attachedTo": "U záznamu",
    "destination": "Cíl úložiště",
    "added": "Přidáno",
    "actions": "Akce"
  },
  "row": {
    "unattached": "Zatím nepoužité",
    "localDestination": "Disk tohoto serveru",
    "noRecord": "Není u záznamu",
    "uploadedHere": "Nahráno zde"
  },
  "action": {
    "restore": "Obnovit",
    "download": "Stáhnout",
    "deleteNamed": "Smazat {name}",
    "delete": "Smazat"
  },
  "drawer": {
    "none": "Žádné",
    "subtitle": "{size} · {type}",
    "destination": "Cíl úložiště",
    "attachedTo": "U záznamu",
    "uploadedBy": "Nahrál(a)",
    "added": "Přidáno",
    "attachedAt": "Používá se od",
    "trashedAt": "Přesunuto do koše",
    "id": "ID souboru",
    "checksum": "Kontrolní součet",
    "previewTitle": "Náhled souboru {name}",
    "previewNone": "Pro tento typ souboru není k dispozici náhled.",
    "previewTrashed": "Soubor v koši nelze zobrazit v náhledu.",
    "previewFailed": "Tento soubor zde nelze zobrazit. Stáhněte si ho a otevřete.",
    "previewTruncated": "Zobrazuje se prvních {size}."
  },
  "view": {
    "label": "Jak se soubory zobrazují",
    "grid": "Dlaždice",
    "list": "Seznam"
  },
  "upload": {
    "open": "Nahrát",
    "title": "Nahrát soubory",
    "subtitle": "Přidejte soubory na tento server.",
    "connection": "Ke kterému připojení patří",
    "drop": "Přetáhněte soubory sem",
    "browse": "Procházet v počítači",
    "sending": "Nahrávání",
    "cancelOne": "Zrušit {name}",
    "removeOne": "Odebrat {name}",
    "complete": "Nahrávání dokončeno",
    "completeBody": "Tyto soubory jsou teď v knihovně. Přidejte je k záznamu pomocí Vybrat existující… v jeho poli. Záznam dostane vlastní kopii.",
    "send": "{count, plural, one {Nahrát # soubor} few {Nahrát # soubory} other {Nahrát # souborů}}",
    "done": "Hotovo",
    "failed": "Selhalo",
    "cancelled": "Zrušeno"
  },
  "publicUploads": {
    "notice": {
      "quota": {
        "title": "Soubory z vašich formulářů jsou odmítány",
        "body": "Soubory, které cizí lidé poslali s vašimi formuláři a které čekají na odpověď, zaplnily místo, které je pro ně vyhrazeno ({gb} GB). Uvolní se, jakmile budou odeslány nebo vyprší, nebo zvyšte limit v Nastavení."
      },
      "quotaColumns": {
        "title": "Soubory zákazníků jsou odmítány",
        "body": "Soubory, které zákazníci nahráli pro vaše aplikace a které čekají na objednávku, zaplnily místo, které je pro ně vyhrazeno ({gb} GB). Uvolní se, jakmile objednají nebo soubory vyprší, nebo zvyšte limit v Nastavení."
      },
      "cap": {
        "title": "Jeden návštěvník poslal příliš mnoho souborů",
        "body": "Jedna síťová adresa poslala za den {n} souborů, nejvíc, kolik je dovoleno. Její další soubory budou do zítřka odmítnuty."
      },
      "bytes": {
        "title": "Jeden návštěvník poslal příliš mnoho dat",
        "body": "Jedna síťová adresa poslala za den {mb} MB souborů, nejvíc, kolik je dovoleno. Její další soubory budou do zítřka odmítnuty."
      }
    }
  },
  "originals": {
    "notice": {
      "title": "Dokument k {number} nebyl vytvořen",
      "failed": "Nepodařilo se ho vytvořit, takže ho nikdo nedostal. Otevřete záznam, podívejte se na důvod a vytvořte ho znovu.",
      "held": "{reason} Dokument nebyl vydán. Až to opravíte, vytvořte ho znovu.",
      "missing": "Chybí původní dokument"
    },
    "taken": {
      "other": "Číslo {number} už má dokument jiného záznamu.",
      "deleted": "Číslo {number} patří dokumentu ze dne {date}, jehož záznam byl smazán. Jednou vydané číslo se už nikdy nepřidělí."
    },
    "mail": "Dokument se ještě připravuje. Brzy ho najdete pod odkazem.",
    "waiting": "Dokument se právě připravuje. Zkuste to za chvíli znovu.",
    "first": {
      "says": "Doklad {number}, ke kterému tento patří, ještě nebyl vytvořen. Nejprve dejte do pořádku ten."
    },
    "elsewhere": {
      "title": "{number} byl vystaven někomu jinému nebo na jinou adresu",
      "body": "Jeho záznam teď uvádí jinou osobu nebo jinou adresu, nebo jeho odkaz patří k jiné či žádné adrese, takže kdo o dokument požádal, žádný nedostal. Jde-li o tutéž osobu, otevřete dokument a pošlete jí ho sami. Pokud ne, přiřaďte záznam zpět osobě, které byl vystaven, nebo ho stornujte a vystavte nový.",
      "says": "Dokument {number} byl vystaven někomu jinému, než koho teď uvádí jeho záznam. Nejprve záznam přiřaďte zpět této osobě."
    },
    "notIssued": "Zatím nevystaveno a žádné číslo nebylo použito."
  }
} as const;
