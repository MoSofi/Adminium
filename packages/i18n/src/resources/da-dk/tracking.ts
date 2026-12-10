// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/da-DK/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "Tilføj en regel",
    "addCountry": "Tilføj et land",
    "addGroup": "Tilføj en gruppe:",
    "asSet": "Spørger: som angivet under Hvad der tælles.",
    "asSetOption": "Som angivet under Hvad der tælles",
    "asSetShort": "Som angivet under Hvad der tælles",
    "asSetSo": "Spørger: som angivet under Hvad der tælles, altså {list}.",
    "askingFor": "Spørger for {measure} i denne region",
    "countries": "{count, plural, one {# land} other {# lande}}",
    "countriesHelp": "Et land i to regler: den første regel gælder. Lande navngives på det sprog, du bruger Adminium på.",
    "countriesLabel": "Lande",
    "done": "Færdig",
    "down": "Flyt {name} ned",
    "edit": "Rediger",
    "editRule": "Rediger {name}",
    "editing": "Redigeres",
    "else": "Alle andre",
    "elseSub": "Alle andre lande. Altid sidst; kan ikke fjernes.",
    "empty": "Ingen regionsregler endnu: hver besøgende spørges som angivet under Hvad der tælles, og i EU, EØS, Storbritannien og Schweiz spørges der aldrig mindre, end en måling starter med.",
    "euName": "EU og EØS",
    "floorHelp": "I EU, EØS, Storbritannien og Schweiz og for et ukendt land spørger en måling aldrig mindre, end den starter med.",
    "groupCh": "Schweiz",
    "groupEu": "EU/EØS",
    "groupUk": "Storbritannien",
    "groupUs": "USA",
    "heading": "Regionsregler",
    "inRegion": "Spørger i denne region",
    "less": "Spørger mindre end i EU",
    "lessEu": "Spørger mindre end i EU · din virksomhed er i EU",
    "more": "og {count} mere",
    "name": "Navn",
    "nameTaken": "En anden regel har dette navn.",
    "none": "Tæller bare",
    "notice": "Fortæller dem det og lader dem sige nej",
    "ownList": "Spørger, egne værdier: {list}.",
    "ownShort": "Egne værdier, pr. måling",
    "remove": "Fjern {name}",
    "removeCountry": "Fjern {country}",
    "strictDefault": "EU, EØS, Storbritannien og Schweiz",
    "strictNote": "Det lille script og at huske spørger altid først her.",
    "sub": "Tjekkes i denne rækkefølge: den første regel, der passer til en besøgendes land, gælder. Regionen gættes ud fra adressen; en VPN kan narre den.",
    "tooMany": "En regel rummer højst {max} lande.",
    "unknown": "{region}. Det dækker private adresser, adresser, der ikke er i landetabellen, og en proxy, som denne server ikke stoler på.",
    "unknownLead": "Et ukendt land behandles som din strengeste region:",
    "up": "Flyt {name} op",
    "usual": "Tilføj de sædvanlige regler: EU og EØS, Storbritannien, Schweiz",
    "yes": "Spørger først"
  },
  "check": {
    "asked": "{who} ville blive spurgt om: {groups}.",
    "askedFirst": "Spørger først",
    "askedNothing": "{who} ville ikke blive spurgt om noget.",
    "at": "På {place}.",
    "counted": "Tælles uden at spørge",
    "else": "Alle andre.",
    "failed": "Det kunne ikke regnes ud. Prøv igen.",
    "from": "En besøgende fra",
    "heading": "Tjek en besøgende",
    "leftOut": "Intet: udeladt",
    "place": "Sted",
    "rule": "Regel {at}, {name}.",
    "sub": "Hvad en besøgende fra ét land ville blive spurgt om på hvert sted.",
    "told": "efter at have fortalt dem det: {list}",
    "unknownOption": "Ukendt land",
    "unknownRule": "Behandles som {region}.",
    "unknownWho": "En besøgende fra et ukendt land",
    "who": "En besøgende fra {country}",
    "working": "Regner det ud…",
    "you": "Dit eget besøg lige nu: {country}.",
    "youUnknown": "Dit eget besøg lige nu: land ukendt, så det behandles som {region}."
  },
  "common": {
    "cancel": "Annuller",
    "save": "Gem"
  },
  "group": {
    "customer": {
      "name": "Knyttet til en kunde",
      "what": "Hvad en logget ind kunde så på, på deres post."
    },
    "devices": {
      "name": "Enheder og sprog",
      "what": "Læst ud fra det, hver browser sender alligevel."
    },
    "from": {
      "name": "Hvor besøgende kommer fra",
      "what": "Siden eller linket, der sendte dem."
    },
    "remember": {
      "name": "Husker en besøgende",
      "what": "En cookie holder én besøgendes sider på tværs af besøg."
    },
    "script": {
      "name": "Kræver et lille script",
      "what": "Et lille script læser skærm og rulning i den besøgendes browser."
    },
    "visits": {
      "name": "Besøg",
      "what": "Hvor mange gange sider blev set, og af cirka hvor mange mennesker."
    }
  },
  "keeping": {
    "days": "{count, plural, one {# dag} other {# dage}}",
    "detail": "Detaljeret opdeling",
    "detailNote": "Dag for dag, pr. side. Derefter samlet i måneder, som følger hver målings opbevaring ovenfor.",
    "forever": "Gemt for altid",
    "keptFor": "Gemt i",
    "months": "{count, plural, one {# måned} other {# måneder}}",
    "note": "Note",
    "noteCustomer": "På kundens post; slettes med dem.",
    "noteDetail": "Dag for dag i 90 dage, derefter pr. måned.",
    "notePerson": "Slettes også med personen, når de slettes.",
    "offCount": "{count, plural, one {# måling er slået fra. Dens opbevaring gælder, når du slår den til.} other {# målinger er slået fra. Deres opbevaring gælder, når du slår dem til.}}",
    "showOff": "Vis dem",
    "sub": "Det ene sted, hvor du indstiller, hvor længe tælledata bliver. Derefter slettes de. „Hvor længe vi gemmer ting“ peger hertil.",
    "totals": "Månedstotaler",
    "totalsNote": "Visninger, besøgsdage, kilder og kampagner, pr. måned. Navne med færre end 5 visninger om måneden samles under „(andre)“, så ingen person er i dem.",
    "what": "Hvad"
  },
  "leave": {
    "add": "Tilføj",
    "addMine": "Tilføj min nuværende adresse",
    "addParam": "Tilføj en forespørgselsparameter",
    "addRange": "Tilføj et adresseområde",
    "already": "Står allerede på listen.",
    "count": "{n} af {max}",
    "gpc": "Respekter Global Privacy Control og Do Not Track",
    "gpcHelp": "En browser, der sender en af dem, får et „nej“ til alt ud over almindelige sidevisninger, medmindre den besøgende siger ja på dit banner. At slå det fra spørger mindre, så du skal først skrive en sætning.",
    "paramError": "Navnet på en forespørgselsparameter: bogstaver, tal og _ . - [ ], op til 64.",
    "params": "Forespørgselsparametre",
    "paramsHelp": "En visning, hvis adresse har en af disse, tælles ikke, f.eks. ?preview eller ?internal=1. Op til {max}.",
    "places": "Steder",
    "placesHelp": "Tæl slet ingenting her.",
    "rangeError": "Ikke et adresseområde. Skriv det som 198.51.100.0/24: et IPv4-område slutter med /0 til /32.",
    "ranges": "Adresseområder",
    "rangesHelp": "Din butiks eller dit kontors wi-fi. Op til {max}.",
    "removeItem": "Fjern {item}",
    "staff": "Personale, der er logget ind",
    "staffHelp": "Udelader alle, der er logget ind i Adminium i denne browser. Det virker kun, hvor de offentlige sider deler denne servers adresse; et websted på sin egen adresse kan ikke se login, så tilføj også dit wi-fi ovenfor.",
    "sub": "Besøg herfra tælles aldrig, og intet om dem gemmes, ikke engang et øjeblik."
  },
  "loadFailed": "Hvad der tælles, kunne ikke indlæses. Prøv igen.",
  "measure": {
    "appScreens": {
      "name": "App-skærme",
      "what": "Skærme på dine apps’ kundesider, efter navn."
    },
    "campaign": {
      "name": "Kampagnemærker",
      "what": "utm_-mærkerne på links, du har delt."
    },
    "clicks": {
      "name": "Klik og links ud",
      "what": "Knapper, du har markeret „Tæl klik“, og links til andre sider."
    },
    "country": {
      "name": "Land",
      "what": "Ud fra den besøgendes adresse, som derefter droppes. Et ukendt land tæller som din strengeste region."
    },
    "customer": {
      "name": "Hvad en logget ind kunde så på",
      "what": "Vises på kundens post som „Set for nylig“."
    },
    "device": {
      "name": "Enhed, browser og system",
      "what": "Telefon, tablet eller computer; browserens og systemets navne."
    },
    "language": {
      "name": "Sprog",
      "what": "Browserens første sprog."
    },
    "measure": {
      "name": "Skærm, tid og rulning",
      "what": "Skærmbredde, tid på en side og hvor langt ned de læste, i intervaller."
    },
    "perVisitor": {
      "name": "Pr. besøgende, på tværs af besøg",
      "what": "De sider, én besøgende så, knyttet til dem, hvis de sender en formular. Sætter en cookie efter et ja."
    },
    "referrer": {
      "name": "Fuld henvisende adresse",
      "what": "Den linkende sides adresse, dens to første dele. Webmail og søgning beholder kun sidens navn."
    },
    "source": {
      "name": "Kildesider",
      "what": "Siden, der linkede hertil, som et navn: Google, Instagram, et nyhedsbrev."
    },
    "views": {
      "name": "Sidevisninger",
      "what": "Hver side, der ses, pr. dag. Kendte bots holdes ude."
    },
    "visitors": {
      "name": "Forskellige besøgende (cirka)",
      "what": "Et skøn pr. dag ud fra adresse og browser, glemt ved midnat. Gemmes aldrig."
    }
  },
  "needsNotice": "Opsæt først din privatlivspolitik: besøgende skal kunne læse, hvad der tælles.",
  "notice": {
    "changed": "Afsnittet er ændret i mellemtiden. Kopier det igen.",
    "changedOn": "Hvad der tælles, blev ændret den {date}.",
    "copied": "Kopieret. Afsnittet er markeret som opdateret.",
    "copy": "Kopier afsnit",
    "copyFailed": "Afsnittet blev ikke kopieret. Prøv igen.",
    "copyInto": "Kopier det nye afsnit ind i din privatlivspolitik.",
    "copyIntoAt": "Kopier det nye afsnit ind i din privatlivspolitik på",
    "copyNote": "Når du kopierer, markeres afsnittet som opdateret.",
    "copyShort": "Kopier",
    "download": "Download som tekst",
    "heading": "Foreslået afsnit til privatlivspolitikken",
    "held": "Afsnittets ord bliver stadig tjekket. Det vises her, når de er.",
    "language": "Sprog",
    "lastCopied": "Senest kopieret {date}.",
    "lastCopiedBy": "Senest kopieret {date} af {name}.",
    "neverCopied": "Ikke kopieret endnu.",
    "notAdvice": "Et udgangspunkt, ikke juridisk rådgivning. Læs det, før du offentliggør det.",
    "notReady": "Angiv først din virksomheds navn og adressen på din privatlivspolitik: afsnittet siger, hvem der tæller.",
    "stale": "Dit afsnit til privatlivspolitikken er forældet.",
    "sub": "Skrevet ud fra dine kontakter, steder og regioner."
  },
  "openNotice": "Åbn privatlivspolitikken",
  "part": {
    "asking": "Spørgsmål og regioner",
    "keeping": "Opbevaring",
    "leave": "Udelad",
    "notice": "Afsnit til privatlivspolitikken",
    "places": "Steder",
    "presets": "Forvalg",
    "what": "Hvad der tælles"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}: kundeside",
    "forms": "Formularer",
    "pages": "Landingssider",
    "site": "Dit websted {name}"
  },
  "places": {
    "allBack": "Alt tilbage til serveren",
    "askingFor": "Spørger for {measure} på {place}",
    "close": "Luk",
    "fromServer": "fra serveren",
    "give": "Giv det egne værdier",
    "giveOne": "Giv en måling sin egen værdi",
    "itsOwn": "Egen",
    "kindApp": "En apps kundeside",
    "kindForms": "Formularer og undersøgelser",
    "kindPages": "Sider lavet i Adminium",
    "kindSite": "Et websted lavet i Adminium",
    "leftOut": "Udeladt under Udelad: intet tælles her.",
    "onWith": "Til · {asking}",
    "open": "Åbn",
    "own": "{count, plural, one {Egne værdier · # forskel} other {Egne værdier · # forskelle}}",
    "pick": "Måling, der skal have sin egen værdi",
    "pickOne": "Vælg en måling…",
    "same": "Samme som serveren",
    "sameAsServer": "Samme som serveren",
    "sub": "Hvor besøgende ankommer. Hvert sted følger serveren, medmindre du giver det egne værdier. Et websted eller en app, der tilføjes senere, følger serveren.",
    "switchFor": "{measure} på {place}"
  },
  "preset": {
    "counts": {
      "name": "Tal",
      "on": "Sidevisninger, forskellige besøgende (cirka), kildesider, kampagnemærker, land, enhed, browser og system, sprog.",
      "sees": "Intet banner, ingen cookie. Et link i sidefoden til at sige nej."
    },
    "countsAsBefore": {
      "name": "Tal (som før)",
      "on": "Sidevisninger, pr. side og dag.",
      "sees": "Intet banner, ingen cookie."
    },
    "custom": {
      "name": "Tilpasset",
      "on": "Hvad du end indstiller under Hvad der tælles.",
      "sees": "Afhænger af, hvad du indstiller."
    },
    "everything": {
      "name": "Alt",
      "on": "Hver måling: tallene ovenfor, den fulde henvisende adresse, det lille script, klik, app-skærme, pr. besøgende og hvad en logget ind kunde så på.",
      "sees": "Et banner med tre valg. En cookie kun efter et ja."
    },
    "off": {
      "name": "Fra",
      "on": "Intet.",
      "sees": "Intet banner, ingen cookie."
    },
    "perVisitor": {
      "name": "Pr. besøgende",
      "on": "Sidevisninger og de sider, én besøgende så på tværs af besøg, når de siger ja.",
      "sees": "Et banner spørger først. En cookie kun efter et ja."
    }
  },
  "presets": {
    "asksLess": "{name} (spørger mindre uden for EU)",
    "back": "Tilbage til {preset}",
    "customOn": "{preset}, plus {count, plural, one {# måling mere} other {# målinger mere}}.",
    "customUnused": "Ikke i brug. Ændr en kontakt, og dette kort nævner, hvad der er anderledes.",
    "everythingCaution": "Kræver først din privatlivspolitik. Spørger først for scriptet, huskning og kunder.",
    "freshStart": "Nye servere starter her",
    "heading": "Forvalg",
    "kept": "Bevaret fra før opdateringen",
    "oldName": "Det, 0.3.95 kaldte Kun tal",
    "plusLead": "{preset}, plus:",
    "saveNote": "Intet ændres, før du gemmer.",
    "sees": "Besøgende ser",
    "sub": "Et forvalg indstiller hver kontakt under Hvad der tælles. Ændr én kontakt, og forvalget bliver Tilpasset, som nævner, hvad der er anderledes.",
    "turnsOn": "Slår til"
  },
  "saveFailed": "Hvad der tælles, blev ikke gemt. Prøv igen.",
  "saved": "Gemt",
  "sentence": {
    "after": "Efter",
    "audit": "Gemt i revisionsloggen med dit navn, tidspunktet og før og efter.",
    "confirm": "Bekræft",
    "copy": "Kopiér sætningen",
    "everywhere": "overalt uden for EU, EØS, Storbritannien og Schweiz",
    "floor": "Besøgende i EU, EØS, Storbritannien og Schweiz bliver stadig spurgt først, og det gør enhver besøgende, hvis land er ukendt, også.",
    "gpc": "Global Privacy Control og Do Not Track",
    "matches": "Passer. Bekræft er slået til.",
    "measure": "Måling",
    "next": "Næste",
    "notYet": "Passer ikke endnu. Bekræft forbliver slået fra, indtil den gør.",
    "now": "Nu",
    "placeLabel": "Sted",
    "region": "for regionen {name}",
    "regionLabel": "Region",
    "server": "Hele serveren",
    "step": "{at} af {all}",
    "subGpc": "Udelad › Global Privacy Control og Do Not Track",
    "titleGpc": "Stop med at læse Global Privacy Control og Do Not Track som et nej?",
    "titleNone": "Tælle {measure} uden at spørge først?",
    "titleNotice": "Tælle {measure} efter at have fortalt besøgende det, så de kan sige nej?",
    "type": "Skriv denne sætning for at bekræfte"
  },
  "strip": {
    "asksFirst": "spørger først ved {count}",
    "counting": "Tælling: {preset}",
    "kept": "gemt op til {count, plural, one {# måned} other {# måneder}}",
    "label": "Hvad der tælles lige nu",
    "measures": "{count, plural, one {# måling} other {# målinger}}",
    "places": "Steder med egne værdier: {count}",
    "placesNone": "Steder med egne værdier: ingen",
    "regions": "Regionsregler: {count}",
    "regionsNone": "Regionsregler: ingen",
    "stale": "Politikafsnit forældet"
  },
  "update": {
    "before": "Denne server tæller stadig præcis det, den talte før.",
    "choose": "Vælg, hvad der skal slås til",
    "dismiss": "Luk dette kort",
    "help": "Disse seks tæller bare: ingen cookie og intet banner. Din privatlivspolitik skal nævne dem; Tracking skriver afsnittet for dig. Også nye, og slået fra: den fulde henvisende adresse, det lille scripts målinger, klik, app-skærme og hvad en logget ind kunde så på.",
    "notNow": "Ikke nu",
    "title": "Nye målinger er tilgængelige — de forbliver slået fra, indtil du slår dem til"
  },
  "what": {
    "alwaysAsks": "Spørger altid først",
    "askingFor": "Spørgen for {measure}",
    "colAsking": "Spørgen",
    "colKeeping": "Opbevaring",
    "colMeasure": "Måling",
    "colSince": "Siden",
    "credit": "Landetabel: DB-IP Lite, CC BY 4.0,",
    "detail90": "detaljer 90 dage",
    "floorCustomer": "En kendt kunde bliver altid spurgt først, overalt",
    "floorStrict": "Besøgende i EU, EØS, Storbritannien og Schweiz bliver stadig spurgt først",
    "groupCount": "{on} af {all} til",
    "heading": "Hvad der tælles",
    "keepingFor": "Opbevaring for {measure}",
    "lowered": "Spørger mindre, end den starter med",
    "loweredBy": "Sænket af {name} den {date}",
    "noTable": "Der læses ingen landetabel: hvert land er ukendt, så hver besøgende tæller som din strengeste region.",
    "off": "Fra",
    "on": "Til",
    "onAtPlaces": "{count, plural, one {Til på # sted} other {Til på # steder}}",
    "readOnlyAsk": "Bed dem, der tager sig af privatliv, om at ændre det.",
    "readOnlyLead": "Du kan se, hvad der tælles.",
    "saveNote": "Spørger du mindre, skal du først skrive en sætning.",
    "scriptHint": "Indlæser et lille script (cirka 3 KB) til dette",
    "since": "siden {date}",
    "sinceNow": "nu",
    "sub": "Grupperet efter, hvad det betyder for en besøgende. Hver måling har sin egen kontakt, spørgen og opbevaring.",
    "tableMonth": "Landetabel fra {month}",
    "tableOld": "Landetabellen er over et år gammel. Opdater Adminium for at få en nyere."
  }
} as const;
