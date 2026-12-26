// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/roles.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "action": {
    "delete": "Slet",
    "rename": "Omdøb"
  },
  "builtinLocked": "Indbyggede roller kan ikke slettes.",
  "category": {
    "access": "Adgang",
    "data": "Data",
    "operations": "Drift",
    "workspace": "Server",
    "records": "Sider og poster",
    "apps": "Apps"
  },
  "column": {
    "actions": "Handlinger",
    "members": "Medlemmer",
    "name": "Rolle"
  },
  "create": {
    "descriptionLabel": "Beskrivelse",
    "description": "En ny rolle starter helt uden rettigheder.",
    "failed": "Rollen kunne ikke oprettes",
    "namePlaceholder": "f.eks. Supportmedarbejder",
    "name": "Navn",
    "submit": "Opret rolle",
    "title": "Ny rolle"
  },
  "createButton": "Ny rolle",
  "delete": {
    "confirm": "Slet rolle",
    "description": "Rollen og dens rettighedsrækker fjernes.",
    "failed": "Rollen kunne ikke slettes",
    "hasMembers": "„{name}“ har stadig {count, plural, one {# medlem} other {# medlemmer}}. Vælg den rolle, de flyttes til — Adminium efterlader ikke en konto uden rolle.",
    "noMembers": "Ingen har „{name}“, så intet flyttes.",
    "reassignPlaceholder": "Vælg en rolle…",
    "reassignTo": "Flyt medlemmer til",
    "title": "Slet rolle"
  },
  "list": {
    "title": "Roller"
  },
  "loadFailed": {
    "body": "Matricen nedenfor er ufuldstændig, så hvis du gemmer den, ryddes rettigheder, der blot ikke er indlæst. Genindlæs, før du foretager ændringer.",
    "title": "Nogle rettigheder kunne ikke læses"
  },
  "matrix": {
    "discard": "Kassér",
    "empty": {
      "body": "Denne instans rapporterede slet ingen rettigheder, der kan tildeles, hvilket ikke burde ske — genindlæs, og tjek serverloggen, hvis det bliver ved.",
      "title": "Ingen rettigheder at vise"
    },
    "label": "Rollerettigheder",
    "noChanges": "Ingen ventende ændringer",
    "pending": "{count, plural, one {# ventende ændring} other {# ventende ændringer}}",
    "rowHeader": "Rettighed",
    "title": "Rettigheder"
  },
  "memberCount": "{count, plural, one {# bruger} other {# brugere}}",
  "permission": {
    "apiKeysManage": "Administrér API-nøgler",
    "auditRead": "Læs auditloggen",
    "connectionsManage": "Administrér databaseforbindelser",
    "exportsManage": "Administrér alles eksporter",
    "importsManage": "Administrér alles importer",
    "jobsManage": "Start og annullér baggrundsjob",
    "manifestsManage": "Installer og administrer apps og tilføjelser",
    "jobsRead": "Se alle baggrundsjob",
    "llmRun": "Kør AI-assistance",
    "pagesManage": "Opret og organisér sider",
    "projectRead": "Læs side- og skemaændringer til et projekt-pull",
    "reportsManage": "Administrér planlagte rapporter",
    "rolesManage": "Administrér roller og rettigheder",
    "schemaRemap": "Redigér skemaetiketter og tilsidesættelser",
    "schemaDdl": "Opret, redigér og slet tabeller",
    "settingsManage": "Administrér serverindstillinger",
    "usersManage": "Administrér brugere",
    "filesManage": "Administrér alles filer",
    "storageManage": "Administrér lagringsdestinationer",
    "designerUse": "Byg apps med Adminium Designer",
    "paymentsManage": "Opsæt betalinger",
    "paymentsRefund": "Give refusioner",
    "paymentsView": "Se betalingsaktivitet og eksportere den",
    "smsManage": "Opsæt sms-beskeder",
    "textsRead": "Læs kunders sms-beskeder",
    "textsReply": "Besvar kunders sms-beskeder",
    "shippingManage": "Konfigurere forsendelse",
    "privacyManage": "Finde, downloade og administrere en persons data",
    "privacyPeople": "Find, hent og slet en persons data",
    "privacyRecords": "Se hvad der opbevares, og hvem der har åbnet hvad, og sæt sletteblokeringer",
    "analyticsView": "Se besøgende, og hvad der tælles",
    "translationsManage": "Redigere, importere og eksportere oversættelser",
    "translationsAi": "Udfylde oversættelser med AI",
    "reviewsDelete": "Slette anmeldelser for altid",
    "aiMake": "Lave indhold med AI",
    "booksRead": "Se, hvad der går til regnskabet",
    "booksManage": "Matche, sende og udelade det, der går til regnskabet"
  },
  "rename": {
    "failed": "Rollen kunne ikke omdøbes",
    "title": "Omdøb rolle"
  },
  "saveFailed": {
    "title": "Ikke alle roller kunne gemmes"
  },
  "subtitle": "Hvad hver rolle må. En bruger får summen af alle de roller, vedkommende har.",
  "title": "Roller og rettigheder",
  "data": {
    "pagesView": "Se alle sider",
    "read": "Læse poster",
    "readPii": "Se persondata i poster",
    "history": "Se, hvem der har ændret en post, hvor en tabel holder det tilbage",
    "create": "Oprette poster",
    "update": "Redigere poster",
    "delete": "Slette poster",
    "export": "Eksportere poster",
    "import": "Importere poster",
    "pagesEdit": "Ændre sidelayout",
    "narrow": "{count, plural, one {# tilladelse} other {# tilladelser}} på en enkelt side eller tabel gælder også, ud over rækkerne nedenfor. De bevares, når du gemmer."
  },
  "apps": {
    "every": "Åbn alle apps’ personaleskærme",
    "one": "Åbn personaleskærmene i {app}",
    "shippingBook": "{app}: købe etiketter inden for de grænser, du sætter",
    "shippingCancel": "{app}: bede om refusion af en etiket",
    "shippingCustoms": "{app}: lave tolddeklaration"
  },
  "rows": {
    "locked": "Super Admin når alle rækker.",
    "saveFirst": "Gem eller kassér først ændringerne i tilladelserne.",
    "action": "Rækker",
    "actionLabel": {
      "read": "Læse",
      "update": "Ændre",
      "delete": "Slette"
    },
    "way": {
      "person": "personen i {column}",
      "listingDated": "enhver, der er opført for den i {table} den pågældende dag",
      "listing": "enhver, der er opført for den i {table}",
      "parent": "den, der kan nå dens {table}",
      "whileIn": "så længe {column} er {values}",
      "whileEmpty": "så længe {column} er tom",
      "whileSet": "så længe {column} er udfyldt"
    },
    "follows": "Følger: {table}",
    "belongs": "En række tilhører {ways}.",
    "sentence": {
      "all": "Alle rækker i {table}.",
      "allWhile": "Alle rækker i {table}",
      "team": "Kun rækker, der tilhører denne person eller en i et team, personen leder",
      "own": "Kun rækker, der tilhører denne person",
      "unowned": "og rækker, som ingen ejer endnu",
      "while": "kun så længe {column} er {values}",
      "by": "og kun dem, hvor {column} nævner dem",
      "notThrough": "men ikke som en, der står i {listings}",
      "listedWhile": "og som en, der står i {listing}, kun så længe {column} dér er {values}",
      "listedWhileEmpty": "og som en, der står i {listing}, kun så længe {column} dér er tom",
      "listedWhileSet": "og som en, der står i {listing}, kun så længe {column} dér er udfyldt",
      "viaOwn": "Kun rækker i {table}, hvis {via} nævner dem i {column}",
      "viaTeam": "Kun rækker i {table}, hvis {via} i {column} nævner dem eller en i et team, personen leder",
      "allWho": "Alle rækker i {table}, uanset hvem {column} er.",
      "only": "Kun rækker i {table}, hvor {ways}",
      "onlyTeam": "Kun rækker i {table}, hvor {ways}, eller en i et team, personen leder",
      "onlyTeamWays": "Kun rækker i {table}, hvor {ways}, eller det samme for en i et team, personen leder"
    },
    "title": "Hvilke rækker “{role}” når",
    "intro": "En rolle når alle rækker i en tabel, den må åbne, medmindre den begrænses her. En begrænsning gælder kun for en person, når alle roller, der giver personen tabellen, er begrænset.",
    "loadFailed": "Tabellerne kunne ikke læses.",
    "empty": {
      "title": "Intet at begrænse",
      "body": "Ingen tabel, som denne rolle må åbne, siger, hvem dens rækker tilhører."
    },
    "tryAs": "Prøv som",
    "tryAsNone": "Ingen",
    "samplePerson": "{name} (eksempel)",
    "failed": "Rækkebegrænsningerne kunne ikke gemmes",
    "private": "Læses af de personer, den enkelte række tilhører, og af ingen andre. Der er intet at vælge.",
    "reachLabel": "{action}: hvilke rækker",
    "reach": {
      "all": "Alle rækker",
      "own": "Egne",
      "team": "Teamets",
      "allWhile": "Alle rækker, kun så længe…"
    },
    "unowned": "og rækker, som ingen ejer endnu",
    "widened": "Denne rolle åbner tabellen gennem en bredere tilladelse. Når en begrænsning gemmes, får rollen også tabellen ved navn.",
    "count": "{name} ville se {reached} af {total} rækker i {table}.",
    "capped": "Denne person leder flere, end én rækkevidde kan rumme, så hele teamet tælles ikke med.",
    "lifted": "{name} har også {roles}, som giver alle rækker. Denne begrænsning gælder ikke for personen.",
    "several": "Én af dem er nok. Appen har sat dem, og de bevares, som den skrev dem.",
    "wayIs": {
      "person": "{column} er denne person",
      "listing": "denne person er opført i {table}",
      "listingDated": "denne person er opført i {table} den pågældende dag",
      "parent": "denne person kan nå dens {table}"
    }
  },
  "partsOff": "Dens del af appen er slået fra: den giver intet, før delen er slået til.",
  "people": {
    "unnamed": "Unavngiven person"
  },
  "limits": {
    "note": "Du kan kun give de tilladelser, du selv har. Alt andet vises, men kan ikke ændres.",
    "notHeld": "Du har ikke denne tilladelse, så du kan ikke give den.",
    "roleAbove": "Denne rolle har tilladelser, du ikke selv har, så du kan ikke ændre den.",
    "refused": "Du kan kun give tilladelser, du selv har, og du kan ikke ændre en rolle, der har flere tilladelser end dig.",
    "noTargets": "Der er ingen rolle, du kan give, som disse medlemmer kan flyttes til, så denne rolle kan ikke slettes endnu.",
    "fullAccess": "“Installer og administrer apps og tilføjelser” svarer til fuld adgang: apps og tilføjelser kører kode på denne server. Giv det kun til en, du ville gøre til Super Admin."
  },
  "aiLimit": {
    "tokens": "tokens",
    "bad": "Et helt tal fra {min} til {max}, eller tomt for standarden.",
    "failed": "Grænsen kunne ikke gemmes.",
    "title": "AI-grænse pr. kørsel (tokens)",
    "help": "Hvad én udfyldning fra en rolle uden “Kør AI-assistance” må bruge. Den bruger standardforbindelsen. Tomt betyder standarden, {n} tokens.",
    "none": "Ingen rolle udfylder oversættelser med AI uden “Kør AI-assistance”: en rolle med begge vælger sit eget loft."
  }
} as const;
