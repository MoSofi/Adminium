// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "Přidat pravidlo",
    "addCountry": "Přidat zemi",
    "addGroup": "Přidat skupinu:",
    "asSet": "Ptaní: jak je nastaveno v části Co se počítá.",
    "asSetOption": "Jak je nastaveno v části Co se počítá",
    "asSetShort": "Jak je nastaveno v části Co se počítá",
    "asSetSo": "Ptaní: jak je nastaveno v části Co se počítá, tedy {list}.",
    "askingFor": "Ptaní pro {measure} v tomto regionu",
    "countries": "{count, plural, one {# země} few {# země} many {# země} other {# zemí}}",
    "countriesHelp": "Země ve dvou pravidlech: platí první pravidlo. Země jsou pojmenované v jazyce, ve kterém Adminium používáte.",
    "countriesLabel": "Země",
    "done": "Hotovo",
    "down": "Posunout {name} dolů",
    "edit": "Upravit",
    "editRule": "Upravit {name}",
    "editing": "Upravuje se",
    "else": "Všichni ostatní",
    "elseSub": "Každá jiná země. Vždy poslední; nelze ho odebrat.",
    "empty": "Zatím žádná pravidla regionů: každého návštěvníka se ptá podle nastavení v části Co se počítá a v EU, EHP, Spojeném království a Švýcarsku se nikdy neptá méně, než s čím měření začíná.",
    "euName": "EU a EHP",
    "floorHelp": "V EU, EHP, Spojeném království a Švýcarsku a u neznámé země se u měření nikdy neptá méně, než s čím začíná.",
    "groupCh": "Švýcarsko",
    "groupEu": "EU/EHP",
    "groupUk": "Spojené království",
    "groupUs": "USA",
    "heading": "Pravidla regionů",
    "inRegion": "Ptaní v tomto regionu",
    "less": "Ptá se méně než v EU",
    "lessEu": "Ptá se méně než v EU · vaše firma je v EU",
    "more": "a {count} dalších",
    "name": "Název",
    "nameTaken": "Tento název už má jiné pravidlo.",
    "none": "Jen počítá",
    "notice": "Řekne jim to a nechá je odmítnout",
    "ownList": "Ptaní, vlastní hodnoty: {list}.",
    "ownShort": "Vlastní, pro každé měření",
    "remove": "Odebrat {name}",
    "removeCountry": "Odebrat {country}",
    "strictDefault": "EU, EHP, Spojené království a Švýcarsko",
    "strictNote": "Malý skript a zapamatování se tady vždy nejdřív zeptají.",
    "sub": "Kontrolují se v tomto pořadí: platí první pravidlo, které odpovídá zemi návštěvníka. Region se odhaduje z adresy; VPN ho může zmást.",
    "tooMany": "Pravidlo obsahuje nejvýše {max} zemí.",
    "unknown": "{region}. To zahrnuje soukromé adresy, adresy, které nejsou v tabulce zemí, a proxy, které tento server nedůvěřuje.",
    "unknownLead": "Neznámá země se bere jako váš nejpřísnější region:",
    "up": "Posunout {name} nahoru",
    "usual": "Přidat obvyklá pravidla: EU a EHP, Spojené království, Švýcarsko",
    "yes": "Nejdřív se zeptá"
  },
  "check": {
    "asked": "{who} by byl dotázán na: {groups}.",
    "askedFirst": "Nejdřív se zeptá",
    "askedNothing": "{who} by nebyl dotázán na nic.",
    "at": "Na místě {place}.",
    "counted": "Počítá se bez ptaní",
    "else": "Všichni ostatní.",
    "failed": "Nepodařilo se to zjistit. Zkuste to znovu.",
    "from": "Návštěvník ze země",
    "heading": "Ověřit návštěvníka",
    "leftOut": "Nic: vynecháno",
    "place": "Místo",
    "rule": "Pravidlo {at}, {name}.",
    "sub": "Na co by se návštěvníka z jedné země zeptalo na každém místě.",
    "told": "po informování: {list}",
    "unknownOption": "Neznámá země",
    "unknownRule": "Bere se jako {region}.",
    "unknownWho": "Návštěvník z neznámé země",
    "who": "Návštěvník ze země {country}",
    "working": "Zjišťuje se…",
    "you": "Vaše vlastní návštěva právě teď: {country}.",
    "youUnknown": "Vaše vlastní návštěva právě teď: země neznámá, takže se bere jako {region}."
  },
  "common": {
    "cancel": "Zrušit",
    "save": "Uložit"
  },
  "group": {
    "customer": {
      "name": "Spojeno se zákazníkem",
      "what": "Co si přihlášený zákazník prohlížel, v jeho záznamu."
    },
    "devices": {
      "name": "Zařízení a jazyky",
      "what": "Čteno z toho, co každý prohlížeč posílá tak jako tak."
    },
    "from": {
      "name": "Odkud návštěvníci přicházejí",
      "what": "Web nebo odkaz, který je poslal."
    },
    "remember": {
      "name": "Pamatuje si návštěvníka",
      "what": "Cookie uchovává stránky jednoho návštěvníka napříč návštěvami."
    },
    "script": {
      "name": "Potřebuje malý skript",
      "what": "Malý skript čte obrazovku a posouvání v prohlížeči návštěvníka."
    },
    "visits": {
      "name": "Návštěvy",
      "what": "Kolikrát byly stránky zobrazeny a přibližně kolika lidmi."
    }
  },
  "keeping": {
    "days": "{count, plural, one {# den} few {# dny} many {# dne} other {# dní}}",
    "detail": "Podrobný rozpis",
    "detailNote": "Den po dni, za stránku. Pak sloučeno do měsíců, které se řídí uchováváním každého měření výše.",
    "forever": "Uchováno navždy",
    "keptFor": "Uchováno po",
    "months": "{count, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}",
    "note": "Poznámka",
    "noteCustomer": "V záznamu zákazníka; vymaže se s ním.",
    "noteDetail": "90 dní den po dni, pak po měsících.",
    "notePerson": "Vymaže se i s osobou, když je vymazána.",
    "offCount": "{count, plural, one {# měření je vypnuto. Jeho uchovávání platí, až ho zapnete.} few {# měření jsou vypnuta. Jejich uchovávání platí, až je zapnete.} many {# měření je vypnuto. Jejich uchovávání platí, až je zapnete.} other {# měření je vypnuto. Jejich uchovávání platí, až je zapnete.}}",
    "showOff": "Zobrazit je",
    "sub": "Jediné místo, kde nastavíte, jak dlouho data o počítání zůstávají. Pak se vymažou. „Jak dlouho co uchováváme“ odkazuje sem.",
    "totals": "Měsíční součty",
    "totalsNote": "Zobrazení, dny návštěvníků, zdroje a kampaně, za měsíc. Názvy s méně než 5 zobrazeními za měsíc se sloučí do „(ostatní)“, takže v nich není žádná osoba.",
    "what": "Co"
  },
  "leave": {
    "add": "Přidat",
    "addMine": "Přidat mou současnou adresu",
    "addParam": "Přidat parametr dotazu",
    "addRange": "Přidat rozsah adres",
    "already": "Už je v seznamu.",
    "count": "{n} z {max}",
    "gpc": "Respektovat Global Privacy Control a Do Not Track",
    "gpcHelp": "Prohlížeč, který posílá jedno z nich, dostane „ne“ pro vše nad rámec prostých zobrazení stránek, pokud návštěvník na vašem banneru neřekne ano. Vypnutím se ptáte méně, proto musíte nejdřív napsat větu.",
    "paramError": "Název parametru dotazu: písmena, číslice a _ . - [ ], nejvýše 64.",
    "params": "Parametry dotazu",
    "paramsHelp": "Zobrazení, jehož adresa nese některý z nich, se nepočítá, například ?preview nebo ?internal=1. Nejvýše {max}.",
    "places": "Místa",
    "placesHelp": "Tady nepočítat vůbec nic.",
    "rangeError": "Není to rozsah adres. Napište ho jako 198.51.100.0/24: rozsah IPv4 končí /0 až /32.",
    "ranges": "Rozsahy adres",
    "rangesHelp": "Wi-Fi vašeho obchodu nebo kanceláře. Nejvýše {max}.",
    "removeItem": "Odebrat {item}",
    "staff": "Přihlášení zaměstnanci",
    "staffHelp": "Vynechá každého, kdo je v tomto prohlížeči přihlášen do Adminia. Funguje jen tam, kde veřejné stránky sdílejí adresu tohoto serveru; web na vlastní adrese přihlášení nevidí, takže přidejte výše i svou Wi-Fi.",
    "sub": "Návštěvy odsud se nikdy nepočítají a nic se o nich neuchovává, ani na okamžik."
  },
  "loadFailed": "Co se počítá, se nepodařilo načíst. Zkuste to znovu.",
  "measure": {
    "appScreens": {
      "name": "Obrazovky aplikací",
      "what": "Obrazovky zákaznických částí vašich aplikací, podle názvu."
    },
    "campaign": {
      "name": "Značky kampaní",
      "what": "Značky utm_ na odkazech, které jste sdíleli."
    },
    "clicks": {
      "name": "Kliknutí a odkazy ven",
      "what": "Tlačítka, která jste označili „Počítat kliknutí“, a odkazy na jiné weby."
    },
    "country": {
      "name": "Země",
      "what": "Z adresy návštěvníka, která se pak zahodí. Neznámá země se počítá jako váš nejpřísnější region."
    },
    "customer": {
      "name": "Co si přihlášený zákazník prohlížel",
      "what": "Zobrazeno v záznamu zákazníka jako „Nedávno prohlížené“."
    },
    "device": {
      "name": "Zařízení, prohlížeč a systém",
      "what": "Telefon, tablet nebo počítač; názvy prohlížeče a systému."
    },
    "language": {
      "name": "Jazyk",
      "what": "První jazyk prohlížeče."
    },
    "measure": {
      "name": "Obrazovka, čas a posouvání",
      "what": "Šířka obrazovky, čas na stránce a jak daleko dolů se četlo, v rozmezích."
    },
    "perVisitor": {
      "name": "Na návštěvníka, napříč návštěvami",
      "what": "Stránky, které jeden návštěvník viděl, spojené s ním, pokud odešle formulář. Po souhlasu nastaví cookie."
    },
    "referrer": {
      "name": "Celá odkazující adresa",
      "what": "Adresa odkazující stránky, její první dvě části. U webmailu a vyhledávání zůstává jen název webu."
    },
    "source": {
      "name": "Zdrojové weby",
      "what": "Web, který sem odkázal, jako název: Google, Instagram, newsletter."
    },
    "views": {
      "name": "Zobrazení stránek",
      "what": "Každá zobrazená stránka, za den. Známí roboti se nepočítají."
    },
    "visitors": {
      "name": "Různí návštěvníci (přibližně)",
      "what": "Odhad za den z adresy a prohlížeče, o půlnoci zapomenutý. Nikdy se neukládá."
    }
  },
  "needsNotice": "Nejdřív nastavte zásady ochrany soukromí: návštěvníci musí mít možnost si přečíst, co se počítá.",
  "notice": {
    "changed": "Odstavec se mezitím změnil. Zkopírujte ho znovu.",
    "changedOn": "To, co se počítá, se změnilo {date}.",
    "copied": "Zkopírováno. Odstavec je označen jako aktuální.",
    "copy": "Kopírovat odstavec",
    "copyFailed": "Odstavec se nezkopíroval. Zkuste to znovu.",
    "copyInto": "Zkopírujte nový odstavec do svých zásad ochrany osobních údajů.",
    "copyIntoAt": "Zkopírujte nový odstavec do svých zásad ochrany osobních údajů na adrese",
    "copyNote": "Zkopírováním se odstavec označí jako aktuální.",
    "copyShort": "Kopírovat",
    "download": "Stáhnout jako text",
    "heading": "Navrhovaný odstavec do zásad ochrany osobních údajů",
    "held": "Slova odstavce se ještě kontrolují. Objeví se tu, jakmile budou zkontrolována.",
    "language": "Jazyk",
    "lastCopied": "Naposledy zkopírováno {date}.",
    "lastCopiedBy": "Naposledy zkopírováno {date}, kopíroval(a) {name}.",
    "neverCopied": "Zatím nezkopírováno.",
    "notAdvice": "Výchozí bod, ne právní rada. Přečtěte si ho, než ho zveřejníte.",
    "notReady": "Nejdřív uveďte název své firmy a adresu svých zásad ochrany osobních údajů: odstavec říká, kdo počítá.",
    "stale": "Váš odstavec do zásad je zastaralý.",
    "sub": "Sepsáno z vašich přepínačů, míst a regionů."
  },
  "openNotice": "Otevřít zásady ochrany soukromí",
  "part": {
    "asking": "Ptaní a regiony",
    "keeping": "Uchovávání",
    "leave": "Vynechat",
    "notice": "Odstavec do zásad",
    "places": "Místa",
    "presets": "Předvolby",
    "what": "Co se počítá"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}: zákaznická část",
    "forms": "Formuláře",
    "pages": "Vstupní stránky",
    "site": "Váš web {name}"
  },
  "places": {
    "allBack": "Vše zpět na server",
    "askingFor": "Ptaní pro {measure} na místě {place}",
    "close": "Zavřít",
    "fromServer": "ze serveru",
    "give": "Dát mu vlastní hodnoty",
    "giveOne": "Dát měření vlastní hodnotu",
    "itsOwn": "Vlastní",
    "kindApp": "Zákaznická část aplikace",
    "kindForms": "Formuláře a průzkumy",
    "kindPages": "Stránky vytvořené v Adminiu",
    "kindSite": "Web vytvořený v Adminiu",
    "leftOut": "Vynecháno v části Vynechat: nic se tu nepočítá.",
    "onWith": "Zapnuto · {asking}",
    "open": "Otevřít",
    "own": "{count, plural, one {Vlastní hodnoty · # rozdíl} few {Vlastní hodnoty · # rozdíly} many {Vlastní hodnoty · # rozdílu} other {Vlastní hodnoty · # rozdílů}}",
    "pick": "Měření, které dostane vlastní hodnotu",
    "pickOne": "Vyberte měření…",
    "same": "Stejné jako server",
    "sameAsServer": "Stejné jako server",
    "sub": "Kam návštěvníci přicházejí. Každé místo se řídí serverem, dokud mu nedáte vlastní hodnoty. Web nebo aplikace přidané později se řídí serverem.",
    "switchFor": "{measure} na místě {place}"
  },
  "preset": {
    "counts": {
      "name": "Počty",
      "on": "Zobrazení stránek, různí návštěvníci (přibližně), zdrojové weby, značky kampaní, země, zařízení, prohlížeč a systém, jazyk.",
      "sees": "Žádná lišta, žádná cookie. Odkaz v patičce pro odmítnutí."
    },
    "countsAsBefore": {
      "name": "Počty (jako dřív)",
      "on": "Zobrazení stránek, za stránku a den.",
      "sees": "Žádná lišta, žádná cookie."
    },
    "custom": {
      "name": "Vlastní",
      "on": "Cokoli nastavíte v části Co se počítá.",
      "sees": "Záleží na tom, co nastavíte."
    },
    "everything": {
      "name": "Vše",
      "on": "Každé měření: počty výše, celá odkazující adresa, malý skript, kliknutí, obrazovky aplikací, na návštěvníka a co si prohlížel přihlášený zákazník.",
      "sees": "Lišta se třemi volbami. Cookie až po souhlasu."
    },
    "off": {
      "name": "Vypnuto",
      "on": "Nic.",
      "sees": "Žádná lišta, žádná cookie."
    },
    "perVisitor": {
      "name": "Na návštěvníka",
      "on": "Zobrazení stránek a stránky, které jeden návštěvník viděl napříč návštěvami, jakmile souhlasí.",
      "sees": "Lišta se nejdřív zeptá. Cookie až po souhlasu."
    }
  },
  "presets": {
    "asksLess": "{name} (mimo EU se ptá méně)",
    "back": "Zpět na {preset}",
    "customOn": "{preset}, plus {count, plural, one {# další měření} few {# další měření} many {# dalšího měření} other {# dalších měření}}.",
    "customUnused": "Nepoužívá se. Změňte jakýkoli přepínač a tato karta pojmenuje, co se liší.",
    "everythingCaution": "Nejdřív potřebuje vaše zásady ochrany soukromí. Nejdřív se ptá kvůli skriptu, zapamatování a zákazníkům.",
    "freshStart": "Nové servery začínají zde",
    "heading": "Předvolby",
    "kept": "Zachováno z doby před aktualizací",
    "oldName": "Co 0.3.95 nazývala Jen počty",
    "plusLead": "{preset}, plus:",
    "saveNote": "Nic se nezmění, dokud neuložíte.",
    "sees": "Návštěvníci vidí",
    "sub": "Předvolba nastaví každý přepínač v části Co se počítá. Změňte jeden přepínač a předvolba se stane Vlastní, která jmenuje, co se liší.",
    "turnsOn": "Zapne"
  },
  "saveFailed": "Co se počítá, nebylo uloženo. Zkuste to znovu.",
  "saved": "Uloženo",
  "sentence": {
    "after": "Potom",
    "audit": "Uloženo v protokolu auditu s vaším jménem, časem a stavem před a po.",
    "confirm": "Potvrdit",
    "copy": "Kopírovat větu",
    "everywhere": "všude mimo EU, EHP, Spojené království a Švýcarsko",
    "floor": "Návštěvníci v EU, EHP, Spojeném království a Švýcarsku jsou stále nejdřív dotázáni, stejně jako každý návštěvník, jehož země je neznámá.",
    "gpc": "Global Privacy Control a Do Not Track",
    "matches": "Shoduje se. Potvrzení je zapnuto.",
    "measure": "Měření",
    "next": "Další",
    "notYet": "Zatím se neshoduje. Potvrzení zůstane vypnuto, dokud se nebude shodovat.",
    "now": "Teď",
    "placeLabel": "Místo",
    "region": "pro region {name}",
    "regionLabel": "Region",
    "server": "Celý server",
    "step": "{at} z {all}",
    "subGpc": "Vynechat › Global Privacy Control a Do Not Track",
    "titleGpc": "Přestat číst Global Privacy Control a Do Not Track jako ne?",
    "titleNone": "Počítat {measure} bez předchozího dotazu?",
    "titleNotice": "Počítat {measure} po informování návštěvníků, kteří mohou odmítnout?",
    "type": "Pro potvrzení napište tuto větu"
  },
  "strip": {
    "asksFirst": "nejdřív se ptá u {count}",
    "counting": "Počítání: {preset}",
    "kept": "uchováno až {count, plural, one {# měsíc} few {# měsíce} many {# měsíce} other {# měsíců}}",
    "label": "Co se právě počítá",
    "measures": "{count, plural, one {# měření} few {# měření} many {# měření} other {# měření}}",
    "places": "Místa s vlastními hodnotami: {count}",
    "placesNone": "Místa s vlastními hodnotami: žádná",
    "regions": "Pravidla regionů: {count}",
    "regionsNone": "Pravidla regionů: žádná",
    "stale": "Odstavec zásad je zastaralý"
  },
  "update": {
    "before": "Tento server stále počítá přesně to, co počítal dřív.",
    "choose": "Vybrat, co zapnout",
    "dismiss": "Zavřít tuto kartu",
    "help": "Těchto šest jen počítá: žádná cookie a žádná lišta. Vaše zásady ochrany soukromí je musí jmenovat; Tracking pro vás napíše odstavec. Také nové, a vypnuté: celá odkazující adresa, měření malého skriptu, kliknutí, obrazovky aplikací a co si prohlížel přihlášený zákazník.",
    "notNow": "Teď ne",
    "title": "Jsou k dispozici nová měření — zůstanou vypnutá, dokud je nezapnete"
  },
  "what": {
    "alwaysAsks": "Vždy se nejdřív zeptá",
    "askingFor": "Dotazování pro {measure}",
    "colAsking": "Dotazování",
    "colKeeping": "Uchovávání",
    "colMeasure": "Měření",
    "colSince": "Od",
    "credit": "Tabulka zemí: DB-IP Lite, CC BY 4.0,",
    "detail90": "podrobnosti 90 dní",
    "floorCustomer": "Známý zákazník je vždy nejdřív dotázán, všude",
    "floorStrict": "Návštěvníci v EU, EHP, Spojeném království a Švýcarsku jsou stále nejdřív dotázáni",
    "groupCount": "{on} z {all} zapnuto",
    "heading": "Co se počítá",
    "keepingFor": "Uchovávání pro {measure}",
    "lowered": "Ptá se méně, než na začátku",
    "loweredBy": "Sníženo uživatelem {name} dne {date}",
    "noTable": "Nečte se žádná tabulka zemí: každá země je neznámá, takže každý návštěvník se počítá jako váš nejpřísnější region.",
    "off": "Vypnuto",
    "on": "Zapnuto",
    "onAtPlaces": "{count, plural, one {Zapnuto na # místě} few {Zapnuto na # místech} many {Zapnuto na # místech} other {Zapnuto na # místech}}",
    "readOnlyAsk": "O změnu požádejte lidi, kteří mají na starosti ochranu soukromí.",
    "readOnlyLead": "Vidíte, co se počítá.",
    "saveNote": "Méně dotazování vás nejdřív nechá napsat větu.",
    "scriptHint": "Načte k tomu malý skript (asi 3 KB)",
    "since": "od {date}",
    "sinceNow": "nyní",
    "sub": "Seskupeno podle toho, co to znamená pro návštěvníka. Každé měření má vlastní přepínač, dotazování a uchovávání.",
    "tableMonth": "Tabulka zemí z {month}",
    "tableOld": "Tabulka zemí je starší než rok. Pro novější aktualizujte Adminium."
  }
} as const;
