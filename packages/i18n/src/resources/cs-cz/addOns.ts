// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "Tento add-on není nainstalovaný",
    "body": "Stránka, kterou jste otevřeli, patří add-onu, který na tomto serveru není nainstalovaný nebo byl vypnutý. Správce jej může nainstalovat v Administraci."
  },
  "unknown": {
    "title": "Taková stránka neexistuje",
    "body": "Tento add-on je nainstalovaný, na této adrese ale žádnou stránku nemá."
  },
  "retry": "Zkusit znovu",
  "noBundle": {
    "title": "Tuto stránku se nepodařilo načíst",
    "body": "Add-on tuto stránku ohlašuje, ale odpovídající soubor nedodává. Pomůže opětovná instalace nebo novější verze."
  },
  "failed": {
    "title": "Tuto stránku se nepodařilo načíst",
    "body": "Kód add-onu se nepodařilo stáhnout, nebo neodpovídal otisku zaznamenanému při instalaci. Nic z něj nebylo spuštěno."
  },
  "refused": {
    "body": "Kód stránky se načetl, ale server odmítl jeden z jejích požadavků: {reason}"
  },
  "crashed": {
    "body": "Kód stránky se načetl, ale zastavil se s chybou: {reason}"
  },
  "listFailed": {
    "body": "Seznam nainstalovaných add-onů se nepodařilo načíst, takže nelze určit, který soubor má tato stránka načíst."
  },
  "tooOld": {
    "title": "Tato stránka potřebuje novější Adminium",
    "body": "Stránka tohoto doplňku byla vytvořena pro novější verzi Adminia, než je tato. Otevře ji aktualizace Adminia; nic ze stránky nebylo spuštěno."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} připojil(a) účet",
      "connectedBody": "{person} je teď připojen(a) ke službě {provider} jako {account}.",
      "refusedTitle": "{provider} odmítl aplikaci tohoto serveru",
      "refusedBody": "Zkontrolujte ID klienta a tajný klíč uložené pro {provider}. Nikdo se nemusí znovu připojovat: připojení se obnoví, jakmile bude aplikace přijata.",
      "clashTitle": "{person} má v kalendáři kolizi",
      "clashBody": "Obsazený čas v kalendáři osoby {person} se teď překrývá s rezervací. Otevřete rezervaci a přesuňte ji, nebo ji ponechte.",
      "staleTitle": "Obsazené časy osoby {person} byly odebrány",
      "staleBody": "{person} se 7 dní znovu nepřipojil(a), takže tento kalendář už neblokuje časy.",
      "removedTitle": "{person} odstranil(a) kalendář {calendar}",
      "removedBody": "Byl smazán dvakrát během týdne, takže rezervace už do kalendáře osoby {person} nechodí, dokud je znovu nezapne.",
      "remadeTitle": "Kalendář {calendar} byl vytvořen znovu",
      "remadeBody": "Byl smazán z účtu osoby {person}, takže byl vytvořen znovu s nadcházejícími rezervacemi.",
      "silentTitle": "Změny z kalendáře osoby {person} přicházejí opožděně",
      "silentBody": "Okamžité aktualizace se zastavily, takže změny přicházejí s pravidelnou kontrolou, přibližně do 12 minut.",
      "secretEndingTitle": "Tajný klíč klienta {provider} končí {date}",
      "secretEndingBody": "Před tímto dnem vytvořte nový tajný klíč a vložte ho do průvodce nastavením, jinak se všechna připojení k {provider} zastaví. Nikdo se nemusí znovu připojovat.",
      "unreadableTitle": "Jeden kalendář osoby {person} už nelze číst",
      "unreadableBody": "Byl smazán nebo už není sdílený, proto byl odebrán z kalendářů počítaných jako obsazené a už neblokuje časy osoby {person}. Ostatní kalendáře je blokují dál.",
      "namesLeftTitle": "V kalendáři uživatele {person} může být stále vidět jméno zákazníka",
      "namesLeftBody": "Některé události v kalendáři {calendar} se nepodařilo odstranit před ukončením tohoto připojení. Požádejte uživatele {person} o jejich smazání."
    }
  },
  "answers": {
    "refused": {
      "title": "Záznam se nepodařilo aktualizovat z doplňku {addOn}",
      "body": "{table}, záznam {row}: databáze odmítla to, co ohlásil doplněk {addOn}. Samotný doplněk {addOn} je aktuální. V protokolu auditu je každý záznam, kterého se to týká.",
      "bodyReason": "{table}, záznam {row}: {reason} Samotný doplněk {addOn} je aktuální. V protokolu auditu je každý záznam, kterého se to týká."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Do {company} teď nic neodchází",
      "holdSignIn": "Někdo se musí znovu přihlásit k účetní službě. Co čeká, zůstane uložené a pak odejde samo.",
      "holdSetup": "Účetní služba odmítla aplikaci tohoto serveru. Zkontrolujte ID klienta a tajný klíč v průvodci.",
      "holdPermission": "Přihlášení už nemá ve vašem účetnictví potřebná práva. Vraťte mu je tam, nebo se přihlaste jiným účtem.",
      "holdCompany": "Přihlášený účet nemá k této firmě přístup. Přihlaste se účtem, který ho má. Do jiné firmy se nic neposílá.",
      "holdSwitchedOff": "Účetní doplněk je vypnutý. Co čeká, zůstane uložené, dokud nebude znovu zapnutý.",
      "holdCopied": "Toto vypadá jako kopie připojeného serveru. Posílat smí jen jeden z nich. Otevřete účetnictví a určete který.",
      "holdRestored": "Byla obnovena záloha. Než se zase něco odešle, projděte, co čeká.",
      "holdAway": "Tento server stál déle než den a nepodařilo se zjistit, co se mezitím odeslalo do vašeho účetnictví. Podívejte se tam a pak řekněte, zda smí tento server pokračovat.",
      "holdOther": "Tento server stál a mezitím se jeho jménem něco odeslalo: {number} je ve vašem účetnictví a tento server o tom nic neví. Možná jde o starou kopii. Posílat smí jen jeden z nich. Otevřete účetnictví a určete který.",
      "holdStopped": "V účetnictví jsou jiné částky, než jaké byly odeslány. Vše čeká, dokud se na to nepodíváte.",
      "holdPaused": "Odesílání bylo ručně pozastaveno. Bude pokračovat, až ho někdo znovu zapne.",
      "slowTitle": "{company} už šest hodin nic nepřijala",
      "slowBody": "Účetní služba je přetížená nebo nedostupná. Co čeká, zůstane uložené a odejde samo. Nic se neposílá dvakrát.",
      "slowGapBody": "Tento server stál déle než den a nedaří se mu zjistit, co se mezitím odeslalo do vašeho účetnictví. Do té doby se nic neposílá. Pokud se to nepodaří celý den, zeptáme se vás.",
      "slowAppTitle": "Některé záznamy pro účetnictví nešlo přečíst",
      "slowAppBody": "Už šest hodin nešlo sebrat vše, co patří do {company}. Zkouší se to znovu každých deset minut. Zkontrolujte připojení k databázi.",
      "needsTitle": "{count, plural, one {Jeden záznam pro účetnictví vás potřebuje} few {# záznamy pro účetnictví vás potřebují} many {# záznamu pro účetnictví vás potřebuje} other {# záznamů pro účetnictví vás potřebuje}}",
      "needsBody": "Do {company} to neodešlo. Otevřete účetnictví a uvidíte proč a co dělat.",
      "unsureTitle": "{count, plural, one {Jeden záznam pro účetnictví je zatím bez odpovědi} few {# záznamy pro účetnictví jsou zatím bez odpovědi} many {# záznamu pro účetnictví je zatím bez odpovědi} other {# záznamů pro účetnictví je zatím bez odpovědi}}",
      "unsureBody": "Čeká se už hodiny. Dál se díváme do {company} a nic neposíláme dvakrát. Zatím nemusíte nic dělat.",
      "changedTitle": "{count, plural, one {Jeden záznam už v účetnictví není stejný} few {# záznamy už v účetnictví nejsou stejné} many {# záznamu už v účetnictví není stejné} other {# záznamů už v účetnictví není stejných}}",
      "changedBody": "Něco bylo v {company} změněno, stornováno, smazáno nebo zdvojeno, nebo změněno tady po odeslání. My tam nic neměníme.",
      "asksTitle": "Účetnictví čeká na vaši odpověď",
      "asksBody": "Přepínač pro {company} je zapnutý, ale otázka k němu je otevřená. Dokud nebude zodpovězená, nic z toho se neodešle.",
      "personTitle": "Za {company} se teď přihlašuje jiný účet",
      "personBody": "{account} byl připojen místo předchozího. Pokud ho neznáte, odpojte ho v doplňcích.",
      "lookTitle": "Co bylo odesláno do {company}, se už několik dní nezkontrolovalo",
      "lookBody": "Každou noc se díváme, zda je odeslané na místě stále stejné. Už tři dny se to nedaří, takže změny, smazání nebo zdvojení by si nikdo nevšiml.",
      "clockTitle": "Do {company} nic neodchází: hodiny tohoto serveru jdou špatně",
      "clockBody": "Hodiny tohoto serveru a jeho databáze se liší o více než dvě minuty. Odesílání čeká, dokud se neshodnou, aby se nic neposlalo dvakrát."
    }
  },
  "dataKit": {
    "partFailed": "Tuto část stránky se nepodařilo načíst. Zkuste stránku načíst znovu."
  },
  "offline": {
    "name": "Bez signálu",
    "made": "Zadáno {time}",
    "refused": "Nepřijato: {reason}",
    "old": "Je několik dní staré, proto se neodešle samo.",
    "sending": "Právě se odesílá",
    "waits": "Odešle se samo, jakmile bude signál",
    "sure": "Odebrat z tohoto telefonu? Neodešle se.",
    "takeOff": "Odebrat",
    "keep": "Ponechat",
    "tell": "Dát vědět kanceláři",
    "sendOld": "Přesto odeslat",
    "nothing": "V tomto telefonu teď není nic uchované.",
    "nothingMore": "Bez signálu se tu tato stránka neotevře.",
    "memory": "Co uložíte bez signálu, se po zavření stránky ztratí.",
    "asOf": "Server neodpovídá. Vidíte stav z {time}.",
    "newerWaits": "Novější verze této stránky se otevře, až bude vše odeslané.",
    "newer": "Je tu novější verze této stránky.",
    "openNewer": "Otevřít",
    "count": "{count, plural, =0 {Nic nečeká na odeslání} one {# záznam čeká na odeslání} few {# záznamy čekají na odeslání} many {# záznamu čeká na odeslání} other {# záznamů čeká na odeslání}}",
    "countRefused": "{count, plural, one {# nebyl přijat} few {# nebyly přijaty} many {# nebylo přijato} other {# nebylo přijato}}",
    "title": "Čeká na odeslání"
  },
  "kept": {
    "away": "Bez signálu. Stránka se otevřela z telefonu, stav z {time}.",
    "back": "Signál je zpět.",
    "whole": "Otevřít celé Adminium",
    "refused": {
      "title": "Přihlaste se znovu",
      "body": "Co bylo v telefonu uchované, je smazané. Neodeslané záznamy tu zůstaly a odešlou se, až se přihlásíte jako stejný člověk.",
      "open": "Přihlásit se"
    },
    "elsewhere": {
      "title": "Tato stránka potřebuje připojení",
      "body": "Právě není signál. Co je uchované v tomto telefonu, se otevře i bez něj.",
      "open": "Otevřít uchované"
    },
    "noAnswer": "Není signál a v telefonu pro to není nic uchované.",
    "stranded": {
      "title": "Některé záznamy už nelze odeslat",
      "body": "{count, plural, one {# záznam v tomto zařízení vznikl} few {# záznamy v tomto zařízení vznikly} many {# záznamu v tomto zařízení vzniklo} other {# záznamů v tomto zařízení vzniklo}} na stránce, která už není ve vaší nabídce. Už se neodešle. Smaže se při odhlášení."
    }
  },
  "rowsLeft": {
    "title": "{name}: něco zůstalo nedokončené",
    "body": "Řádky uložené bez jeho odpovědi stále čekají a Adminium se už samo neptá: {rows}. Otevřete Doplňky, abyste je viděli a nechali zpracovat nebo je uzavřeli."
  },
  "ruleStops": {
    "title": "{name}: nelze se zeptat na {table}",
    "switchedOff": "Doplněk je vypnutý pro aplikaci, která vede {table}. Řádky tam uložené čekají: {rows}. Zapněte ho pro tu aplikaci a zpracují se, nebo je uzavřete v Doplňcích.",
    "notConnected": "Doplněk už není propojený s aplikací, která vede {table}. Řádky tam uložené čekají: {rows}. Znovu ho propojte a zpracují se, nebo je uzavřete v Doplňcích.",
    "ruleOff": "Jeho pravidlo pro {table} je vypnuté. Řádky tam dříve uložené čekají: {rows}. Zapněte pravidlo a zpracují se, nebo je uzavřete v Doplňcích.",
    "invalid": "Jeho pravidlo pro {table} uvádí něco, co doplněk nemá. Řádky tam uložené čekají: {rows}. Aktualizujte aplikaci nebo doplněk, případně změňte pravidlo, a zpracují se. Můžete je také uzavřít v Doplňcích."
  }
} as const;
