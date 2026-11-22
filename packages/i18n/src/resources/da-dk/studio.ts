// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/da-DK/studio.json — do not edit by hand.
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
      "all": "Alle",
      "bundled": "På denne server",
      "categories": "Kategorier",
      "discard": "Discard",
      "download": "Download",
      "emptyBody": "This build shipped none, and the online catalogue is off.",
      "emptyOnlineBody": "Onlinekataloget er slået til, men sidste tjek fandt intet. Prøv at søge efter nyere.",
      "emptyTitle": "No add-ons available",
      "install": "Install",
      "missing": "Mangler",
      "missingBody": "Dens filer findes ikke på denne server, så intet af den indlæses.",
      "needsNewer": "Kræver Adminium {version} eller nyere",
      "noMatchBody": "Ingen tilføjelse her matcher den søgning og kategori.",
      "noMatchTitle": "Ingen match",
      "offline": "Viser de tilføjelser, der allerede ligger på denne server. Onlinesøgning er slået fra, og intet her har kontaktet internettet.",
      "online": "Includes add-ons from the online catalogue. Checking for newer versions is a separate action.",
      "refresh": "Check for newer",
      "search": "Søg efter tilføjelser",
      "title": "Available",
      "toggle": "Browse the online catalogue",
      "upgrade": "v{version} available",
      "upgradeAction": "Opdater",
      "getting": "Henter den…",
      "onlineList": "Hvad adminium.dev tilbyder, og hvad der allerede er på denne server. Installér henter en tilføjelse og spørger, før den tilføjer noget.",
      "offLine": "Listen fra adminium.dev er slået fra på denne server. At vise den beder adminium.dev om listen, hvilket fortæller den serverens adresse, tidspunktet og dens Adminium-version. Installation af en tilføjelse nævner den tilføjelse.",
      "showAvailable": "Vis, hvad der er tilgængeligt",
      "fetchingTitle": "Henter listen",
      "fetchingBody": "Spørger adminium.dev, hvad der er tilgængeligt. Det tager et øjeblik."
    },
    "card": {
      "needsApiKey": "Kræver en API-nøgle",
      "needsOauth": "Forbinder med OAuth",
      "by": "af {author}",
      "comingSoon": "Kommer snart",
      "notYet": "Ikke tilgængelig endnu",
      "updated": "Opdateret {date}"
    },
    "category": {
      "artwork": "Design",
      "data": "Data",
      "delivery": "Levering",
      "email": "E-mail",
      "marketing": "Markedsføring",
      "payments": "Betalinger"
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
      "updateTitle": "Opdater til {version}",
      "updateBody": "Denne version ændrer tilføjelsens egne tabeller. Intet af det, du har, fjernes; indtil opdateringen er færdig, gør tilføjelsen ingenting.",
      "update": "Opdater",
      "updatePublicBody": "Denne version ville åbne mere af tilføjelsen for offentligheden. Opdater uden at sætte flueben, så åbnes intet nyt.",
      "updateRolesBody": "Denne version lader roller i apps gøre mere med tilføjelsens tabeller. Tjek, hvad hver enkelt får, før du opdaterer.",
      "updateCopyTitle": "Opdater {addOn} på {database} til {version}",
      "updateCopyOf": "Kopi {n} af {total}. Hver kopi kører samme version, så de opdateres én ad gangen.",
      "updateWiderBody": "Denne version viser besøgende mere gennem endpoints, de allerede bruger. Tjek, hvad hvert enkelt viser, før du opdaterer."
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
      "database": "Hvilken database?",
      "databaseHelp": "Denne tilføjelse har sine egne tabeller, og de ligger alle i én database. Den kan ikke flyttes senere.",
      "databasePick": "Vælg en database"
    },
    "error": "Something went wrong",
    "incomplete": {
      "tables": "under oprettelsen af dens tabeller",
      "seeds": "under tilføjelsen af de rækker, dens tabeller begynder med",
      "writers": "under tilføjelsen af dens sider, roller og regler",
      "finish": "under afslutningen",
      "body": "Installationen stoppede {stage}. Intet blev fortrudt, og intet er gået tabt: installer den igen for at afslutte.",
      "update": "Opdateringen stoppede undervejs. Intet blev fortrudt, og indtil den er færdig, gør tilføjelsen ingenting: opdater den igen for at afslutte."
    },
    "installed": {
      "connected": "Connected",
      "disconnect": "Disconnect",
      "egress": "May contact: {hosts}",
      "emptyBody": "Install an add-on above and it will appear here with its hosts and connection.",
      "emptyTitle": "Nothing installed yet",
      "missing": "Mangler",
      "missingBody": "Dens filer findes ikke på denne server, så intet af den indlæses. Installer den igen, eller fjern den.",
      "untrusted": "Dens kode blev ikke indlæst: Adminium ved ikke, hvem der har lavet denne pakke (den følger hverken med denne version eller kommer fra kataloget). Installer den fra kataloget for at bruge den.",
      "notLoaded": "En del af dens kode blev ikke indlæst. Serverens log fortæller hvorfor.",
      "notConnected": "Not connected",
      "off": "off",
      "on": "on",
      "title": "Installed",
      "uninstall": "Uninstall",
      "setUpInPayments": "Opsæt under Betalinger",
      "paymentsWho": "En med tilladelsen »Opsæt betalinger« sætter det op under Betalinger.",
      "sourcesWhere": "Opsæt dens kilder på dens egen skærm Kilder.",
      "sourceEgress": "{source} må kontakte: {hosts}",
      "sourceWebsite": "{source}: Adminium læser selv hver virksomheds hjemmeside"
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
      "database": "Dens tabeller lægges i databasen “{name}”.",
      "pages": "Sider: {names}.",
      "roles": "Roller: {names}. Du får den første, så du kan åbne dens sider.",
      "lists": "Valglister: {names}.",
      "documents": "Dokumentlayout: {count}.",
      "seeds": "Dens tabeller begynder med nogle få rækker, som du kan ændre.",
      "makesTitle": "Installationen tilføjer også"
    },
    "settings": {
      "badJson": "Det er ikke gyldig JSON, så intet blev gemt.",
      "fillFailed": "Tilføjelsens egen indstillingskontrol kunne ikke indlæses. Intet fra den er blevet kørt.",
      "fillSaveFailed": "Ændringen kunne ikke gemmes. Intet blev ændret.",
      "notHere": "Denne tilføjelse er ikke installeret",
      "notHereBody": "Denne tilføjelse er ikke installeret her, eller dens indstillinger er ikke dine at passe. En administrator kan installere den eller give din rolle dens indstillinger.",
      "pageNamed": "Indstillinger: {name}",
      "pageTitle": "Indstillinger for tilføjelse",
      "save": "Gem indstillinger",
      "title": "Indstillinger"
    },
    "sideload": {
      "file": "Package file (.tgz)",
      "hint": "For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.",
      "sha": "Integrity (sha512-…)",
      "shaHint": "The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.",
      "submit": "Upload",
      "title": "Upload a package",
      "uploaded": {
        "title": "{name} {version} er uploadet",
        "body": "Installer det fra listen ovenfor."
      },
      "untrusted": "Pakken er gemt og kan installeres, men Adminium ved ikke, hvem der har lavet den: den del, der træffer afgørelser, mens en post gemmes, bliver ikke kørt.",
      "untrustedCode": "Pakken er gemt og kan installeres, men Adminium ved ikke, hvem der har lavet den: den kode, den kører i Adminium, bliver ikke kørt. Installer den fra kataloget for at bruge den."
    },
    "subtitle": "Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "Den er stadig i brug",
      "inUsePosting": "En regel på “{table}” giver den rækker.",
      "inUsePrice": "Prisreglen på “{table}” spørger den om priser.",
      "inUseFeature": "{app} bruger den til “{feature}”. Slå den først fra for {app}.",
      "pages": "Dens sider fjernes: {names}.",
      "pagesKept": "Sider, du har redigeret, bliver som dine egne: {names}.",
      "roles": "Dens roller fjernes: {names}. Personer, der har en af dem, mister den ({count}).",
      "tables": "Dens tabeller bliver, med alle rækker: {names}.",
      "drop": "Slet også dens tabeller og alt i dem. Det kan ikke fortrydes.",
      "type": "Skriv {key} for at slette dens tabeller"
    },
    "upgradeNote": "En opdatering bevarer de apps, en tilføjelse er knyttet til, og den forbindelse, den allerede har.",
    "veto": {
      "body": "The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.",
      "title": "This deployment cannot browse online"
    },
    "public": {
      "title": "Offentlig adgang",
      "through": "Dine kunder kan nå det gennem den offentlige nøgle til en app, det er knyttet til: {refs}.",
      "link": "Det opretter sin egen linknøgle: Den, der har et link, åbner netop den ene post og kan kun læse den.",
      "ownLink": "Den laver sin egen linknøgle: Den, der har en posts eget link, åbner netop den post og må ændre noget af den, mens den er i en status, som tilføjelsen angiver.",
      "ownLinkRemove": "Den laver sin egen linknøgle: Den, der har en posts eget link, åbner netop den post og må ændre noget af den eller slette den, mens den er i en status, som tilføjelsen angiver.",
      "allow": "Tillad offentlig adgang",
      "allowHelp": "Uden flueben åbnes intet for offentligheden. Du kan tillade det senere.",
      "cannot": "Kun en person, der må administrere API-nøgler, kan tillade dette.",
      "askTitle": "Tillad offentlig adgang?",
      "askBody": "{name} er slået til for {app}, og intet af det er endnu åbent for offentligheden. Hvis du tillader det, lægges dette på den offentlige nøgle til {app}: {refs}.",
      "askLater": "Ikke nu",
      "askConfirm": "Tillad"
    },
    "forms": {
      "notVouched": "Pakken er gemt og kan installeres, men Adminium ved ikke, hvem der har lavet den: Dens formularer åbner ikke for besøgende. Installer den fra kataloget for at bruge dem."
    },
    "copyFailed": "{database}, kopi {n} af {total}: {message}",
    "copiesDone": "{count, plural, one {Kopien før den er opdateret.} other {De # kopier før den er opdateret.}} Klik på Opdater for at fortsætte."
  },
  "capability": {
    "importNoLiveHealth": "Ingen live databaseforbindelse — sundhedstjek og registrering af skemadrift er ikke tilgængelige for denne kilde.",
    "importNoRowCounts": "Skemafiler indeholder ingen rækkeantal — tabellisten viser — i stedet for opdigtede tal.",
    "mysqlApproxRows": "MySQL-rækkeantal er estimater fra lagringsmotoren (kan afvige op til ±40 %) — vises med ≈.",
    "mysqlFkEnum": "MySQL’s FK-/enum-metadata er svagere: MyISAM-tabeller deklarerer ingen fremmednøgler, enums er kolonnetyper som enum(…), og CHECK-begrænsninger kræver MySQL 8.0.16+ / MariaDB 10.2+.",
    "rowsApproximate": "Estimat fra lagringsmotoren — kan afvige op til ±40 % på InnoDB.",
    "rowsNoEstimate": "Motoren rapporterede intet estimat for denne tabel.",
    "rowsRunAnalyze": "Intet estimat endnu — kør ANALYZE på databasen for at få rækkeantal.",
    "rowsUnavailable": "Skemafiler har ingen live database — rækkeantal er ukendte, indtil du forbinder en.",
    "sqliteCheckEnums": "SQLite har ingen indbygget enum-type — enums syntetiseres fra CHECK (col IN (…))-begrænsninger.",
    "sqliteNoComments": "SQLite har ingen kolonnekommentarer — brug skema-remap-editoren til at tilføje etiketter."
  },
  "design": {
    "adopt": {
      "action": "Tilføj til min app",
      "done": "{created} sider oprettet, {updated} opdateret, {unchanged} allerede aktuelle.",
      "everything": "Denne forbindelse viser allerede alle tabeller, så intet skulle inkluderes.",
      "forbidden": "Din rolle kan ændre skemaet, men ikke generere sider. Bed en administrator med forbindelsesstyring om at tilføje disse tabeller til appen.",
      "grants": "Ingen rolle får adgang automatisk — tildel den under Indstillinger → Roller.",
      "offer": "En ny tabel gør ingenting, før den har en side. Vil du tilføje {tables} til din app?",
      "skippedEdited": "Efterladt urørt, fordi du har redigeret dem: {pages}."
    },
    "apply": "Anvend",
    "brokenEnumValues": "Hver tilladt værdi på {columns} skal være udfyldt og forskellig fra de andre.",
    "ceiling": {
      "authorise": "Godkend denne omskrivning",
      "body": "{table} har over {rows} rækker — mere, end Adminium omskriver af sig selv. Kun en Super Admin kan godkende det, og tabellen er låst, så længe omskrivningen varer.",
      "hint": "Skriv tabelnavnet præcis som det står ovenfor.",
      "notYours": "{table} har over {rows} rækker. Kun en Super Admin kan godkende en omskrivning af den størrelse — spørg en, eller kør ændringen i et servicevindue med dine egne værktøjer.",
      "prompt": "Skriv {table} igen for at godkende omskrivningen"
    },
    "column": {
      "default": "Starter som",
      "defaultValue": "Værdi",
      "help": "Hvad betyder disse indstillinger?",
      "length": "Længde",
      "link": "Linker til",
      "linkHelp": "Forbind dette til en række i en anden tabel.",
      "linkTypeNote": "Typen matcher den linkede tabels nøgle.",
      "name": "Navn",
      "namePlaceholder": "client_id",
      "noLink": "Ingenting",
      "onDelete": "Hvis den linkede række slettes",
      "precision": "Præcision",
      "primaryKey": "Primærnøgle",
      "remove": "Fjern {name}",
      "required": "Påkrævet",
      "type": "Type",
      "unique": "Unik"
    },
    "confirm": {
      "body": "Denne ændring kasserer data eller fjerner et objekt. Adminium kan ikke fortryde den.",
      "cancel": "Annullér",
      "close": "Luk",
      "confirm": "Anvend ændringer",
      "prompt": "Skriv {word} for at bekræfte",
      "title": "Anvend en destruktiv ændring"
    },
    "default": {
      "autoincrement": "Tæl op fra den sidste række",
      "false": "Nej",
      "literal": "En værdi",
      "none": "Intet",
      "now": "Den aktuelle dato og tid",
      "true": "Ja",
      "uuid": "Et nyt unikt id"
    },
    "designer": "Tabeldesigner",
    "discard": "Kassér ændringer",
    "discardTable": "Kassér denne nye tabel",
    "dropping": "Markeret til sletning",
    "empty": {
      "body": "Opret en tabel, eller vælg en at redigere. Intet når din database, før du har gennemgået sætningerne og anvendt dem.",
      "title": "Design dit skema"
    },
    "error": {
      "atColumn": "Kolonne {n}, {field}",
      "atTable": "Tabel {field}",
      "empty": "Et navn er påkrævet.",
      "identifier": "Brug små bogstaver, tal og understregninger, og start med et bogstav.",
      "tooLong": "For langt — {dialect} tillader {max} tegn.",
      "unsafeDefault": "Dette standardudtryk kan ikke bruges: det indeholder et semikolon, en kommentar, en omvendt skråstreg, et dollartegn eller et åbent anførselstegn eller en åben parentes. Ret det, og prøv igen.",
      "unsafeType": "Denne kolonnetype kan ikke bruges: den indeholder mere end en type, fx et semikolon, en kommentar, en begrænsning eller et åbent anførselstegn eller en åben parentes. Ret den, og prøv igen.",
      "unsafeCheck": "Denne kontrol kan ikke bruges: den indeholder et semikolon, en kommentar, en omvendt skråstreg, et dollartegn eller et åbent anførselstegn eller en åben parentes. Ret den, og prøv igen."
    },
    "existing": "Eksisterende tabeller",
    "hazard": {
      "irreversible": "Kan ikke fortrydes",
      "locking": "Holder en lås",
      "lossy": "Kasserer data",
      "refused": "Afvist",
      "rewrite": "Omskriver tabellen",
      "safe": "Sikker"
    },
    "help": {
      "close": "Luk",
      "default": {
        "example": "Et felt \"oprettet den\", der starter som den aktuelle dato og tid, skal aldrig tastes og kan ikke blive forkert.",
        "term": "Starter som",
        "what": "Hvad feltet indeholder, når ingen udfylder det. Databasen sætter selv værdien ind — også for rækker, der oprettes uden for Adminium."
      },
      "keyGeneration": {
        "example": "Kun PostgreSQL kan generere et unikt id og give det tilbage med det samme, så på de andre motorer tæller nøglen op.",
        "term": "Hvordan nøglen udfyldes",
        "what": "Hvor hver rækkes id kommer fra. At tælle op fra den sidste række giver 1, 2, 3 og passer til de fleste tabeller; et unikt id er langt og tilfældigt, sværere at gætte og sværere at læse højt."
      },
      "link": {
        "example": "En reservation linker til en klient. Adminium viser så klienten på reservationen og reservationerne på klienten.",
        "term": "Link til en anden tabel",
        "what": "Forbinder denne række med en række i en anden tabel og beder databasen om at holde linket ærligt — du kan ikke pege på noget, der ikke findes."
      },
      "primaryKey": {
        "example": "Uden en primærnøgle kan Adminium vise rækkerne på en liste, men ikke redigere eller slette en enkelt af dem.",
        "term": "Primærnøgle",
        "what": "Feltet, der identificerer hver række — det, Adminium bruger til at skelne én række fra en anden. Hver tabel bør have præcis ét, og det er næsten altid det \"id\"-felt, der blev oprettet for dig."
      },
      "required": {
        "example": "En ordre skal have en kunde, så det felt er påkrævet. En leveringsbemærkning er valgfri, så det er den ikke.",
        "term": "Påkrævet",
        "what": "Feltet skal udfyldes. En række kan ikke gemmes, så længe det er tomt."
      },
      "subtitle": "Beskrivelser i almindeligt sprog af hver indstilling, og hvad den ændrer for dem, der bruger din app.",
      "title": "Hvad disse felter betyder",
      "type": {
        "example": "Et telefonnummer er som regel tekst, ikke et tal — tal taber nuller i starten.",
        "term": "Type",
        "what": "Hvilken slags oplysning feltet indeholder — ord, hele tal, penge, en dato, et ja/nej-svar. Det er valget af den rigtige, der gør, at Adminium kan vise en datovælger i stedet for et tekstfelt og lægge en kolonne med penge sammen."
      },
      "unique": {
        "example": "To kunder bør ikke dele den samme e-mailadresse — marker feltet som unikt, og så kan de ikke.",
        "term": "Unik",
        "what": "To rækker må ikke indeholde den samme værdi. Databasen afviser den anden."
      },
      "values": {
        "example": "En status: ny, i gang eller færdig. Ingen kan skrive \"i-gan\" og ved et uheld skabe en fjerde status.",
        "term": "Tilladte værdier",
        "what": "Den komplette liste over svar, feltet accepterer. Databasen afviser alt andet, og Adminium viser listen som knapper eller en menu i stedet for et tekstfelt."
      }
    },
    "keepTable": "Behold {table}",
    "newTable": "Ny tabel",
    "onDelete": {
      "cascade": "Slet også denne række",
      "restrict": "Forhindr sletningen",
      "setNull": "Lad feltet være tomt"
    },
    "plan": "Gennemgå ændringer",
    "result": {
      "applied": "Anvendt. Adminium har genindlæst dit skema.",
      "failed": "Intet blev anvendt — din database er uændret. {error}",
      "partial": "Delvist anvendt: {done} af {total} trin blev kørt. Anvend de samme ændringer igen for at fuldføre dem.",
      "repaired": "Omdøbningen blev ført videre til {pages, plural, one {# side} other {# sider}}, {grants, plural, one {# rolletilladelse} other {# rolletilladelser}} og {overrides, plural, one {# skemaoverstyring} other {# skemaoverstyringer}}."
    },
    "review": {
      "noChanges": "Ingen skemaændringer endnu.",
      "pending": "Gennemgå dine ændringer for at se de præcise sætninger, Adminium vil køre.",
      "steps": "Planlagte trin",
      "superAdmin": "Superadministrator",
      "unfinished": "En tidligere anvendelse på denne forbindelse rapporterede aldrig et resultat. Dens skema er måske halvvejs mellem to former — tjek ændringshistorikken, før du anvender flere."
    },
    "reviewPane": "Gennemgang",
    "table": {
      "addColumn": "Tilføj kolonne",
      "columns": "Kolonner",
      "drop": "Slet denne tabel",
      "dropHelp": "Tabellen og alle dens rækker destrueres. Du får se præcis hvad der går i stykker, før noget køres.",
      "keyCounted": "Tæl op fra den sidste række",
      "keyGeneration": "Hvordan nøglen udfyldes",
      "keyGenerationHelp": "Adminium læser den nye række tilbage via denne nøgle efter hver indsættelse.",
      "keyGenerationOne": "På {dialect} skal en nøgle være et tællende heltal: et id genereret af databasen kan ikke læses tilbage efter en indsættelse.",
      "keyUnique": "Et nyt unikt id",
      "name": "Tabelnavn",
      "nameHelp": "Små bogstaver, tal og understregninger.",
      "namePlaceholder": "reservations",
      "noKey": "Denne tabel har ingen primærnøgle, så Adminium behandler den som skrivebeskyttet — rækker kan vises, men ikke redigeres.",
      "renameHelp": "Ændrer du dette, omdøbes tabellen i din database."
    },
    "unnamed": "Navngiv hver tabel og kolonne for at gennemgå ændringerne.",
    "unrepresentableDefaults": "Disse kolonner beholder en databasegenereret standardværdi, som Adminium ikke kan redigere her, og den efterlades som den er: {columns}",
    "valuelessEnum": "Giv {columns} mindst én tilladt værdi for at gennemgå ændringerne.",
    "values": {
      "add": "Tilføj værdi",
      "addOnly": "Denne liste er en type i din database, og Postgres kan ikke fjerne eller omdøbe en værdi, når den først findes. Du kan tilføje flere.",
      "down": "Flyt {value} ned",
      "empty": "En valgkolonne skal have mindst én værdi, før ændringen kan gennemgås.",
      "label": "Tilladte værdier",
      "placeholder": "in_progress",
      "remove": "Fjern {value}",
      "up": "Flyt {value} op",
      "value": "Værdi {n}"
    }
  },
  "diagram": {
    "ceiling": "Viser de {shown} mest forbundne tabeller. {omitted} flere er skjult — søg for at hente en frem.",
    "legend": {
      "declared": "Fremmednøgle",
      "inferred": "Udledt",
      "virtual": "Tilføjet i Adminium"
    },
    "legendLabel": "Signaturforklaring",
    "node": {
      "foreignKey": "Fremmednøgle",
      "more": "+{count} mere",
      "primaryKey": "Primærnøgle"
    },
    "outline": {
      "intro": "{tables} tabeller og {relations} relationer, som en liste.",
      "more": " og {count} mere",
      "referencedBy": "Refereret af: {list}",
      "references": "Refererer: {list}"
    },
    "saveLayout": "Gem layout",
    "search": "Find en tabel eller kolonne",
    "showDiagram": "Vis diagram",
    "showList": "Vis som liste"
  },
  "documents": {
    "cancel": "Annullér",
    "connectionLabel": "Forbindelse",
    "delete": "Slet",
    "delivery": {
      "email": "Send til",
      "noEmail": "Ingen — behold det på posten",
      "noEmailSlot": "Denne bilagstype har ikke noget adressefelt og kan derfor ikke sendes.",
      "noSmtp": "Dette Adminium har endnu ingen e-mailserver, så der kan ikke sendes noget. Opsæt en under Studio → Indstillinger → E-mail.",
      "stored": "Bliver altid på posten."
    },
    "disabled": "slået fra",
    "edit": "Rediger",
    "empty": "Ingen tilknytninger endnu.",
    "grants": {
      "refused": "Denne tilknytning læser {tables}, som I ikke må læse. Bilag herfra vil fejle for jer.",
      "title": "I må ikke læse det hele"
    },
    "intro": "En tilknytning siger, hvilke kolonner i hvilken tabel der udgør én slags bilag, hvad der tegner det, og hvor det går hen.",
    "name": "Navngiv denne tilknytning",
    "newFrom": "Ny tilknytning til:",
    "noProvider": "Intet installeret add-on kan endnu tegne bilag. Installér et under Add-ons, så vises de mulige tilknytninger her.",
    "pickTable": "Vælg en tabel…",
    "prefix": "Nummerforstavelse",
    "render": {
      "failedRow": "Der blev ikke tegnet noget: {reason}",
      "intro": "Tegn et nu, ud fra en række, du vælger. Intet sendes nogen steder hen — det bliver på posten som alle andre.",
      "noRows": "Ingen rækker at tegne ud fra endnu.",
      "open": "Åbn",
      "pending": "Tegner…",
      "pick": "Tegn denne",
      "ready": "Tegnet.",
      "saveFirst": "Gem tilknytningen først. Et bilag tegnes ud fra en gemt, så du kan se, hvad den laver, før andre gør.",
      "search": "Søg i rækker",
      "slow": "Der er endnu ikke dukket et bilag op. Det venter måske på tur, eller denne installation kører ingen baggrundsopgaver — der tegnes ikke noget, før den gør.",
      "slowTitle": "Stadig ingenting"
    },
    "save": "Gem tilknytning",
    "slot": {
      "byDefault": "Udfyldes af Adminium",
      "lineColumnOf": "{column} for hver linje",
      "lineColumns": "Hvad der udfylder hver kolonne i en linje",
      "looksLikeLines": "ligner linjer",
      "noChildren": "Intet i din database peger på denne tabel, så der er ingen linjer at tegne. Et bilag har brug for en underordnet tabel med en fremmednøgle tilbage til denne.",
      "noLines": "Ingen linjer",
      "pii": "skjulte data",
      "typed": "En værdi, jeg skriver",
      "typedHint": "Skrevet her, ikke læst fra dine data — hvert bilag fra denne tilknytning får den samme værdi.",
      "typedValue": "Værdi for {slot}",
      "unmapped": "Ikke udfyldt"
    },
    "step": {
      "delivery": "Hvor det går hen",
      "kind": "Slags",
      "mapping": "Hvad der udfylder hvert felt",
      "mappingHelp": "Hvert felt læser en kolonne — eller tager en værdi, du skriver her.",
      "render": "Prøv den på en række",
      "table": "Forbindelse og tabel",
      "trigger": "Hvad der tegner det"
    },
    "tableLabel": "Tabel",
    "title": "Bilagstilknytninger",
    "trigger": {
      "created": "Når en række kommer til",
      "manual": "Kun når nogen beder om det",
      "manualShort": "på anmodning",
      "note": "Rækker fra en import eller skrevet direkte i databasen tegner intet — kun skrivninger gennem Adminium gør.",
      "noteTitle": "Hvad der tæller som en ændring",
      "updated": "Når en række ændres",
      "whenColumn": "Kun når denne kolonne ændres",
      "anyColumn": "En hvilken som helst kolonne",
      "whenValue": "…og får denne værdi",
      "whenValuePlaceholder": "En hvilken som helst værdi",
      "whenHelp": "Med “En hvilken som helst kolonne” opretter hver ændring af rækken dokumentet igen – og sender det igen, hvis det sendes pr. e-mail. Vælg en kolonne og en værdi, f.eks. status og betalt, for kun at oprette det én gang."
    },
    "unbound": "Mangler stadig: {slots}",
    "deleteConfirm": {
      "title": "Slet denne tilknytning?",
      "body": "Reglen, der udløser den, forsvinder også, og dokumenter, der allerede er dannet ud fra den, mister deres link tilbage. Dette kan ikke fortrydes.",
      "prompt": "Skriv {name} for at bekræfte",
      "confirm": "Slet tilknytning"
    },
    "deleteFailed": "Tilknytningen blev ikke slettet",
    "loadFailed": "Tilknytningerne kunne ikke indlæses"
  },
  "enrich": {
    "byo": {
      "cardDescription": "Kopiér en selvstændig prompt ind i Claude Code, ChatGPT, hvad som helst — og indsæt så JSON’en tilbage. Ingen nøgle nødvendig, intet forlader denne maskine automatisk.",
      "cardTitle": "Kopiér en prompt til mit eget AI-værktøj",
      "cardTitleRecommended": "Kopiér en prompt til mit eget AI-værktøj — anbefalet",
      "chunkTab": "Prompt {index}",
      "chunkTabs": "Prompt-dele",
      "chunkValid": "Del {index} valideret",
      "continueReview": "Fortsæt til gennemgang",
      "copyErrors": "Kopiér fejl til dit AI-værktøj",
      "copyErrorsDone": "Fejl kopieret",
      "copyErrorsHint": "Indsæt dette tilbage i dit AI-værktøj for at få et rettet svar.",
      "copyPrompt": "Kopiér prompt",
      "copyPromptDone": "Prompt kopieret",
      "download": "Download .md",
      "droppedItems": "{count} forslag blev frasorteret under valideringen — gennemgangen viser resten.",
      "errorsTitle": "Valideringen fandt {count} problemer",
      "guidance": "Kør dette i et hvilket som helst AI-værktøj — Claude Code, ChatGPT, hvad som helst. Indsæt den returnerede JSON nedenfor.",
      "mergedBody": "Forslagene er klar til gennemgang mod det heuristiske grundlag.",
      "mergedTitle": "Alle {count} dele valideret og flettet",
      "mergedTitleSingle": "Svar valideret",
      "pasteLabel": "Indsæt JSON-svaret",
      "pastePlaceholder": "Indsæt JSON-svaret her…",
      "pendingBody": "Indsæt JSON-svaret ovenfor og validér det for at fortsætte til gennemgang.",
      "pendingBodyChunked": "Hver del skal valideres, før forslagene flettes. Indsæt og validér hver prompt ovenfor.",
      "pendingTitle": "Validér hver prompt for at fortsætte",
      "promptLabel": "Berigelsesprompt",
      "promptLabelN": "Berigelsesprompt {index} af {total}",
      "requestFailed": "Kunne ikke nå serveren for at validere — prøv igen.",
      "tokenChip": "≈ {tokens} tokens",
      "valid": "Svar valideret",
      "validate": "Validér",
      "wholeDocument": "hele dokumentet"
    },
    "copied": "Kopieret",
    "createFailed": "Berigelsesprompten kunne ikke bygges — prøv igen.",
    "createFailedTitle": "Kunne ikke starte",
    "direct": {
      "back": "Tilbage til valg",
      "building": "Bygger prompt…",
      "cancel": "Annullér",
      "continueReview": "Fortsæt til gennemgang",
      "done": "Berigelse fuldført — gennemgå forslagene.",
      "errorTitle": "Berigelse mislykkedes",
      "failed": "Udbyderkørslen mislykkedes. Tjek dine AI-indstillinger, og prøv igen.",
      "jobFailed": "Berigelseskørslen blev ikke fuldført.",
      "logLabel": "Berigelseslog",
      "retry": "Prøv igen",
      "startFailed": "Kunne ikke starte kørslen — prøv igen.",
      "subtitle": "Sender dit skema til",
      "title": "Beriger med AI"
    },
    "fileBody": "Skemafil-kilder har endnu ikke et snapshot at berige. Forbind en live-database for at bruge AI-berigelse, eller fortsæt — det heuristiske grundlag genererer stadig en komplet app.",
    "fileTitle": "AI-berigelse kræver en live-database",
    "noTablesBody": "Denne database har endnu ingen tabeller, så der er intet for AI at navngive eller gruppere. Fortsæt — når der findes tabeller, kan du til enhver tid køre AI-berigelse fra Indstillinger → AI.",
    "noTablesTitle": "Ingen tabeller at berige",
    "generatePrompt": "Generér prompt",
    "intentLabel": "Hvordan vil du berige?",
    "localeLocked": "(påkrævet)",
    "localesLegend": "Oversæt etiketter til",
    "noSections": "Vælg mindst én beslutningsgruppe at berige.",
    "provider": {
      "configError": "Udbyderindstillingerne kunne ikke indlæses — konfigurér en udbyder i Indstillinger → AI, og kom tilbage til dette trin.",
      "description": "Kør berigelsen nu mod din konfigurerede udbyder. Du gennemgår hvert forslag som en diff.",
      "networkDisabled": "Dette Adminium har ingen udgående internetadgang og kan ikke nå en udbyder-API. Brug kopier-indsæt-turen i stedet — samme prompt, samme gennemgang.",
      "readyBody": "Vælg “Brug min AI-udbyder” ovenfor for at køre berigelsen på denne forbindelse nu.",
      "readyTitle": "AI-udbyder konfigureret",
      "setUpHere": "Konfigurér en udbyder her",
      "setUpHide": "Skjul udbyderopsætning",
      "settingsHint": "Vil du køre den direkte?",
      "settingsLink": "Konfigurér en udbyder i Indstillinger → AI",
      "title": "Brug min AI-udbyder",
      "unconfigured": "Der er endnu ikke konfigureret nogen AI-udbyder — konfigurér en nedenfor, eller kopiér en prompt til dit eget AI-værktøj."
    },
    "providerFallback": "din AI-udbyder",
    "samplingHint": "Inkluderer op til 20 rigtige værdier pr. ikke-PII-kolonne i prompten.",
    "samplingPreviewBody": "Op til 20 hyppigste værdier pr. ikke-PII-kolonne, plus min/maks for numeriske og datokolonner. PII-markerede kolonner udtages aldrig. Alt andet forbliver kun aggregeret. Gennemgå den præcise prompt før kopiering (BYO) — intet sendes uden din handling.",
    "samplingPreviewTitle": "Hvad forlader denne maskine",
    "samplingTitle": "Inkludér eksempelværdier",
    "section": {
      "enums": "Enum-semantik",
      "groups": "Navigationsgrupper",
      "icons": "Ikoner",
      "keys": "Nøglekolonner",
      "labels": "Etiketter og beskrivelser",
      "microcopy": "Mikrotekst",
      "pii": "PII og maskering",
      "relations": "Relationer",
      "templates": "Sideskabeloner",
      "widgets": "Dashboard-widgets"
    },
    "sectionsLegend": "Hvad skal AI’en beslutte?",
    "skip": {
      "confirmBody": "Den genererede app vil bruge de heuristiske etiketter, grupper og dashboards. Fortsæt for at generere — du kan køre AI-berigelse når som helst fra Indstillinger → AI.",
      "confirmTitle": "Fortsætter med heuristik",
      "description": "Generér fra det heuristiske grundlag. Du kan berige senere fra Indstillinger → AI — at springe over straffes aldrig.",
      "title": "Spring over — brug kun heuristik"
    },
    "startOver": "Start forfra",
    "startProvider": "Start berigelse",
    "subtitle": "Forfin eventuelt de genererede etiketter, grupper, enums og dashboards med en LLM. Det heuristiske grundlag fungerer uden — dette tilføjer kun forslag, som du gennemgår, før noget anvendes.",
    "title": "Berig med AI"
  },
  "generate": {
    "errorTitle": "Generering mislykkedes",
    "failed": "Generering mislykkedes — prøv igen, eller kør introspektionen igen først.",
    "fileBody": "Dit skema blev fortolket rent, og forhåndsvisningen ovenfor er ægte. Generering af en kørende app direkte fra en skemafil (med pladsholderrækker) er ikke tilgængelig endnu — forbind en live database for at generere i dag.",
    "fileTitle": "Skemafil fortolket — generering kræver en live database",
    "log": {
      "classifying": "Klassificerer skema…",
      "composing": "Sammensætter skabeloner…",
      "done": "{pages} sider genereret på tværs af {groups} navigationsgrupper",
      "writing": "Skriver sider…"
    },
    "logLabel": "Genereringslog",
    "openApp": "Åbn din app",
    "run": "Generér dashboard",
    "subtitle": "Én side pr. medtaget tabel plus dashboards pr. domæne — formål:",
    "successBody": "{pages} sider i {groups} navigationsgrupper — genereret fra dit skema, redigerbare i Studio.",
    "successTitle": "Dit dashboard er klar",
    "title": "Generér din app",
    "blankBody": "Der blev ikke genereret noget, præcis som du bad om. Byg din første side fra denne forbindelse, når du er klar.",
    "blankTitle": "Din forbindelse er klar",
    "createPage": "Opret en side"
  },
  "hostedApps": {
    "browse": {
      "title": "Apps du kan installere",
      "subtitle": "Færdige apps, der fulgte med dette build. En installation opretter de nødvendige tabeller og serverer appens skærme — der sker intet, før du bekræfter planen.",
      "search": "Søg efter apps…",
      "clear": "Ryd søgningen",
      "all": "Alle",
      "by": "af {publisher}",
      "install": "Installér",
      "installed": "Installeret",
      "missing": "Mangler",
      "noMatch": "Ingen apps matcher den søgning",
      "noMatchBody": "Prøv et andet ord eller en anden kategori.",
      "emptyTitle": "Ingen apps er tilgængelige",
      "emptyBody": "Apps, der følger med dette build, vises her. Lad ADMINIUM_BUNDLED_APPS pege på en mappe med app-pakker, eller upload selv en.",
      "unreadable": "Pakkens manifest kunne ikke læses. Den kan ikke installeres — kassér den nedenfor.",
      "subtitleOnline": "Apps, der fulgte med dette build, plus dem i onlinekataloget. En installation downloader appen efter behov og opretter de nødvendige tabeller — der sker intet, før du bekræfter planen.",
      "neverChecked": "Onlinekataloget er slået til, men er ikke tjekket endnu. Søg efter nyere for at vise dets apps.",
      "refresh": "Søg efter nyere",
      "toggle": "Gennemse onlinekataloget over apps",
      "emptyOnlineBody": "Onlinekataloget er slået til, men intet er vist endnu. Søg efter nyere for at hente det.",
      "fromCatalog": "Online",
      "needsNewer": "Kræver Adminium {version} eller nyere",
      "comingSoon": "Kommer snart",
      "notYet": "Ikke tilgængelig endnu",
      "updated": "Opdateret {date}",
      "needsAddOns": "Kræver {names}",
      "fetching": "Spørger adminium.dev, hvad der er tilgængeligt. Det tager et øjeblik.",
      "offLine": "Listen fra adminium.dev er slået fra på denne server. At vise den beder adminium.dev om listen, hvilket fortæller den serverens adresse, tidspunktet og dens Adminium-version. Installation af en app nævner den app.",
      "showAvailable": "Vis, hvad der er tilgængeligt"
    },
    "domains": {
      "add": "Tilknyt et domæne",
      "docsLink": "Sådan opsætter du et domæne",
      "hostLabel": "Vært",
      "instanceLabel": "Instans",
      "instanceOwn": "Appens egen",
      "issuesTitle": "Domænekortet blev afvist",
      "none": "Ingen domæner er tilknyttet.",
      "remove": "Fjern",
      "save": "Gem domæner",
      "savedBody": "Tilknytninger træder i kraft inden for få sekunder. En vært svarer først, når dens DNS og din proxy faktisk når denne instans.",
      "savedTitle": "Gemt",
      "stepDns": "Peg værten mod denne server i dit DNS — samme posttype og mål som den adresse, du bruger til dette dashboard.",
      "stepProxy": "Giv værten sin egen site-blok på din reverse proxy, der sender Host-headeren uændret videre — og genindlæs derefter proxyen. At redigere dens konfigurationsfil ændrer ikke en proces, der allerede kører.",
      "stepSignIn": "Personaleflader beder dig logge ind igen: sessionscookies hører til én vært, så en tilknyttet vært sender dig først til sin egen loginside.",
      "subtitle": "Peg et domænes DNS på din proxy, send Host-headeren videre til Adminium, og tilknyt det her — værten serverer så fladen i stedet for dette dashboard. Certifikater bliver på din proxy.",
      "surfaceLabel": "Flade",
      "title": "Domæner",
      "pages": "Formularer og sider",
      "homeLabel": "Startside",
      "homeNone": "Ingen offentliggjort formular eller side endnu",
      "homeOff": "Denne side er ikke længere offentliggjort: besøgende på {host} finder intet der.",
      "homeMissing": "Offentliggør først en formular eller en side: denne vært skal have en offentliggjort startside.",
      "invalidHome": "Startsiden for {host} skal være adressen på en offentliggjort formular eller side under /x/."
    },
    "emptyBody": "Peg ADMINIUM_SURFACES_DIR på en mappe med byggede flader — én mappe pr. app og side, hver med sin index.html — og genstart. De serveres derefter under /apps/ og vises her.",
    "emptyTitle": "Der serveres ingen app-flader",
    "error": "Noget gik galt",
    "install": {
      "steps": {
        "bundle": "Pakke",
        "database": "Database",
        "plan": "Skemaplan",
        "done": "Færdig"
      },
      "progress": "Installationsforløb",
      "failed": "Installationen mislykkedes",
      "bundle": {
        "title": "Upload app-pakken",
        "file": "Pakkefil (.tgz)",
        "fileHint": "Der oprettes intet, før du bekræfter på skemaplan-trinnet.",
        "fileOnly": "Appens fil (.tgz)."
      },
      "database": {
        "title": "Hvilken database skal den installeres i?",
        "hint": "Vælg en forbindelse med skriveadgang. Det er her, tabellerne oprettes, og det er den, appen læser fra bagefter.",
        "tables": "Tabeller: {count}",
        "readOnly": "Skrivebeskyttet",
        "writable": "Skrivbar",
        "noWritable": "Ingen skrivbar forbindelse",
        "allReadOnly": "Alle forbindelser her bruger en skrivebeskyttet rolle, så ingen app kan oprette sine tabeller. Tilslut først en, der må køre DDL.",
        "version": "Installerer {app} {version}.",
        "ownCopy": "Hver database kan have sin egen kopi af {app}.",
        "noneTitle": "Ingen database endnu",
        "none": "Forbind en database først. En app installeres i en database, som serveren allerede har.",
        "installed": "Installeret · {version}",
        "notTouched": "Denne kopi får sine egne indstillinger, roller og mailskabeloner. {app} på {databases} røres ikke."
      },
      "plan": {
        "title": "Gennemgå skemaplanen",
        "hint": "Præcis det, der bliver oprettet i din database. Der er endnu ikke skrevet noget.",
        "refused": "Denne app kan ikke installeres her",
        "create": "Opret",
        "reuse": "Genbrug eksisterende",
        "toggleDdl": "Vis DDL-forhåndsvisning",
        "ddl": "DDL-forhåndsvisning",
        "ddlNote": "Vejledende. Serveren danner den præcise sætning til din motor, inklusive fremmednøgler.",
        "summary": "{created} oprettet · {reused} genbrugt",
        "ruleWarnings": "Nogle af appens regler ville vise det, en af dine tabeller holder skjult, og udelades",
        "pageWarnings": "Nogle af appens sider kommer uden en tabel",
        "oneVersion": "{database} har {app} {version}, og hver kopi af en app kører den samme version. Opdatér kopierne først, og installér så denne her."
      },
      "done": {
        "body": "{key} serveres nu. Vælg nedenfor, hvor medarbejdersiden skal vises.",
        "titleApp": "{app} er installeret",
        "tablesCreated": "Tabeller oprettet i {connection}",
        "tablesKept": "Tabeller brugt, som de var",
        "pages": "Genererede sider",
        "sampleNotAdded": "ikke tilføjet",
        "sampleAdding": "tilføjer…",
        "sampleAdded": "tilføjet",
        "sampleLater": "Du kan tilføje dem senere fra appens side.",
        "titleOn": "{app} {version} er installeret på {database}",
        "rulesOff": "Regler, der sender data ud",
        "rulesOffValue": "{count}, slået fra",
        "toDo": "{count, plural, one {# ting at gøre} other {# ting at gøre}}",
        "openPage": "Åbn appens side"
      },
      "cancel": "Annullér",
      "back": "Tilbage",
      "upload": "Upload",
      "continue": "Fortsæt",
      "confirm": "Installér",
      "finish": "Administrér apps",
      "staged": "Udpakkede filer: {files}",
      "footerStep": "Trin {n} af {total}",
      "chosen": {
        "title": "Installér {app}",
        "hint": "Denne app fulgte med dit build og ligger allerede på disken. Der oprettes intet, før du bekræfter skemaplanen."
      },
      "downloaded": {
        "hint": "Downloadet fra onlinekataloget over apps og kontrolleret mod dets offentliggjorte fingeraftryk. Der oprettes intet, før du bekræfter skemaplanen."
      },
      "uploaded": {
        "hint": "Læst fra manifest.json i den pakke, du uploadede. Der oprettes intet, før du bekræfter skemaplanen.",
        "replace": "Upload en anden pakke"
      },
      "check": {
        "title": "Tjek tabellerne",
        "hint": "{app} opretter disse i {connection}. Intet ændres, før du trykker på Installer.",
        "hintUse": "{app} bruger disse i {connection} og opretter ingen. Intet ændres, før du trykker på Installer.",
        "hintSome": "{app} opretter nogle af disse i {connection} og bruger de andre. Intet ændres, før du trykker på Installer.",
        "summaryNew": "{count} nye",
        "summaryEarlier": "{count} fra din tidligere installation",
        "summaryShared": "{count} delt med en anden app",
        "summaryTaken": "{count, plural, one {# navn optaget} other {# navne optaget}}",
        "altPrefixInUse": "Tjekket med præfikset {prefix}.",
        "usualPrefix": "Brug det sædvanlige præfiks",
        "badgeNew": "Ny",
        "badgeEarlier": "Din fra en tidligere installation",
        "badgeShared": "Delt med {app}",
        "badgeTaken": "Navn optaget",
        "columns": "{count, plural, one {# kolonne} other {# kolonner}}",
        "keep": "Brug den og behold dens data",
        "sharedNote": "{app} bruger også denne tabel. Begge apps bliver ved med at læse og skrive de samme rækker.",
        "earlierNote": "Adminium oprettede denne tabel ved en tidligere installation af {app}.",
        "createPreview": "Forhåndsvisning af oprettelse",
        "addsColumns": "{count, plural, one {Tilføjer # kolonne:} other {Tilføjer # kolonner:}}",
        "widens": "Gør {column} bredere, fra {from} til {to}.",
        "setIdentity": "{column} nummererer selv nye rækker.",
        "enumValues": "{column} accepterer også {values}.",
        "addUnique": "{column} må ikke længere indeholde samme værdi to gange.",
        "addUniqueWith": "{column} må ikke længere indeholde samme værdi to gange for samme {with}.",
        "addLink": "{column} knyttes til {to}: den må kun pege på en række, der findes.",
        "noLoss": "Ingen kolonne fjernes, og ingen data går tabt.",
        "reuseNote": "Appen læser og skriver de rækker, der allerede er der.",
        "renameTitle": "Omdøb den eksisterende tabel, så den er af vejen",
        "renameNote": "En ny {table} oprettes til appen.",
        "renameField": "Nyt navn til den eksisterende tabel",
        "renameFieldNote": "Adminium reparerer sine egne sider og regler, der pegede på det gamle navn.",
        "prefixTitle": "Brug et andet præfiks til denne app",
        "prefixNote": "Gælder for alle appens tabeller på én gang.",
        "prefixField": "Præfiks",
        "prefixFieldNote": "{count, plural, one {Tabellen bliver tjekket igen.} other {Alle # tabeller bliver tjekket igen.}}",
        "takenIntro": "{table} findes allerede og blev lavet i hånden. Vælg, hvad der skal ske med den.",
        "takenIntroShort": "Hvad der skal ske med {table}",
        "pickFirst": "Vælg, hvad der skal ske med {table}, før du installerer.",
        "checkFirst": "Tjek tabellerne igen, før du installerer.",
        "nothingYet": "Intet ændres, før du trykker på Installer.",
        "again": "Tjek igen",
        "adoptedNote": "En tidligere installation af {app} brugte denne tabel, som den fandt den.",
        "share": {
          "useMenu": "Brug menuen fra {app}",
          "useTables": "Brug tabellerne fra {app}",
          "useMenuNote": "Begge apps læser og skriver de samme retter.",
          "useTablesNote": "Begge apps læser og skriver de samme rækker.",
          "addsColumns": "{count, plural, one {Tilføjer # kolonne til tabellerne fra {app}:} other {Tilføjer # kolonner til tabellerne fra {app}:}}",
          "nothingChanges": "Intet af det, {app} læser, ændres.",
          "separateMenu": "Hold en separat menu",
          "separateTables": "Hold separate tabeller",
          "separateNote": "{app} opretter {count, plural, one {sin egen tabel} other {sine egne # tabeller}}.",
          "introMenu": "{app} har allerede en menu her. {self} kan bruge den eller have sin egen menu.",
          "introTables": "{app} har allerede disse tabeller her. {self} kan bruge dem eller have sine egne.",
          "labelMenu": "Hvilken menu {app} bruger",
          "labelTables": "Hvilke tabeller {app} bruger",
          "recommended": "Anbefalet"
        },
        "summaryUsed": "{count, plural, one {# brugt, som den er} other {# brugt, som de er}}",
        "badgeUsed": "Brugt, som den er"
      },
      "running": {
        "title": "Installerer {app}",
        "hint": "Skriver til {connection}.",
        "tables": "Tabeller",
        "pages": "Sider"
      },
      "stopped": {
        "failed": "mislykkedes",
        "notStarted": "ikke startet",
        "atTables": "Oprettelsen af tabellerne mislykkedes, så intet efter det blev kørt.",
        "atIntrospect": "Tabellerne blev oprettet. Genindlæsningen af dem mislykkedes, så intet efter det blev kørt.",
        "atPages": "Tabellerne blev oprettet. Oprettelsen af siderne mislykkedes, så intet efter det blev kørt.",
        "atFinish": "Tabellerne og siderne blev oprettet. Afslutningen af installationen mislykkedes.",
        "title": "Installationen stoppede halvvejs",
        "created": "{count} oprettet",
        "made": "oprettet",
        "said": "Hvad databasen svarede",
        "saidAbout": "Hvad databasen svarede om {table}",
        "resume": "Intet blev fjernet. Prøv igen fortsætter, hvor den stoppede.",
        "retry": "Prøv igen",
        "back": "Tilbage til skemaplan"
      },
      "madeHere": "Lavet på denne installation. Den kommer ikke fra adminium.dev, og ingen andre har kontrolleret den. Installér den kun, hvis du stoler på, hvor den kommer fra.",
      "quick": {
        "title": "Installér {app}",
        "into": "Den installeres i din database “{database}”. Intet tilføjes, før du trykker Installér.",
        "manyDatabases": "Denne server har mere end én database, og appen lægges i én af dem. Flere valg åbner trinnene, hvor du vælger.",
        "noDatabase": "Denne server har endnu ingen database tilsluttet. Flere valg åbner trinnene, hvor én vælges.",
        "reading": "Læser, hvad den vil tilføje…",
        "more": "Flere valg",
        "tables": "{count, plural, one {Den tilføjer # ny tabel til {database}. Vis den} other {Den tilføjer # nye tabeller til {database}. Vis dem}}",
        "getting": "Henter {addOn}, som {app} har brug for…",
        "brings": "Installér henter først {addOn}, som {app} har brug for, fra adminium.dev.",
        "readFirst": "{addOn} er nu på denne server. Læs ovenfor, hvad den tilføjer, og tryk så Installér."
      },
      "privacyGrants": {
        "title": "En rolle kan slette personer",
        "body": "{roles} kan finde, hente og slette alt, hvad denne server gemmer om en person, på privatlivssiden."
      },
      "footerStepVersion": "Trin {n} af {total} · {app} {version}",
      "refundGrants": {
        "title": "Hvem må refundere onlinebetalinger",
        "body": "Disse roller må give penge tilbage, som kunder har betalt online for denne apps poster. Fjern fluebenet ved en rolle, der ikke skal."
      }
    },
    "installed": {
      "title": "Installerede apps",
      "install": "Installér en app",
      "emptyTitle": "Ingen apps installeret endnu",
      "emptyBody": "Upload en bygget fladepakke for at installere en. Apps installeret her serveres med det samme — uden genstart, i modsætning til en mappe.",
      "emptyHere": "Ingen app er installeret på dette arbejdsområdes databaser",
      "uninstall": "Afinstallér",
      "stagedTitle": "Uploadet, men ikke installeret",
      "stagedHint": "Kassér den, du har fravalgt, eller upload den samme nøgle igen for at erstatte den.",
      "discard": "Kassér",
      "installedAt": "installeret {when}",
      "updatesAvailable": "{count, plural, one {# opdatering tilgængelig} other {# opdateringer tilgængelige}}",
      "updateTo": "Opdatér til v{version}",
      "needsNewer": "v{version} kræver Adminium {minimum} eller nyere",
      "cannotUpdate": "v{version} kan ikke opdatere denne version direkte. Afinstaller den først, og installer derefter v{version}.",
      "missing": "Mangler",
      "missingBody": "Dens filer findes ikke på denne server, så den serveres ikke. Installer den samme version igen, eller afinstaller den.",
      "update": "Opdatér",
      "discardFailed": "Uploadet blev ikke kasseret",
      "renamed": "Tabeller omdøbt til {prefix}…",
      "oldNames": "Denne installation bruger de gamle tabelnavne.",
      "oldNamesWhy": "De blev lavet før præfikser.",
      "renameTo": "Omdøb til {prefix}…",
      "madeHere": "Lavet på denne installation",
      "fromFolder": "Fra mappen {folder}",
      "folderGone": "Mappen er væk",
      "folderGoneBody": "apps/{key}/ er ikke længere i dette projekt. Appen forbliver installeret med sine tabeller og sider, indtil du afinstallerer den.",
      "notApplied": "Ikke anvendt",
      "notAppliedBody": "Den seneste ændring i apps/{key}/ blev ikke anvendt, og appen kører som før. {message}",
      "removalsTitle": "apps/{key}/ erklærer ikke længere disse, og de indeholder data. Intet blev fjernet.",
      "removalTable": "Tabellen {table} med {rows, plural, one {# række} other {# rækker}}",
      "removalColumn": "Kolonnen {column}: {rows, plural, one {# række har} other {# rækker har}} en værdi",
      "removalNarrow": "{column} rummer mindre end før: {rows, plural, one {# række passer} other {# rækker passer}} ikke og forbliver uændrede",
      "removalKeep": "Behold dataene",
      "removalRemove": "Fjern dem",
      "removalConfirm": "Ja, fjern dem og deres data",
      "removalCancel": "Annuller"
    },
    "instances": {
      "add": "Tilføj en instans",
      "appLabel": "App",
      "body": "Server den samme app over flere databaser. Hver instans er tilgængelig på /apps/<app>/<segment>/<side>/ og læser kun den forbindelse, du giver den.",
      "empty": "Ingen ekstra instanser.",
      "failed": "Instanserne blev ikke gemt",
      "readsLabel": "Læser",
      "remove": "Fjern",
      "save": "Gem instanser",
      "slugLabel": "URL-segment",
      "title": "Instanser"
    },
    "job": {
      "refreshTitle": "Tjekker onlinekataloget over apps",
      "downloadTitle": "Downloader {app}",
      "body": "Henter og kontrollerer. Intet installeres eller ændres, før du siger til.",
      "failed": "Jobbet blev ikke færdigt. Intet blev installeret eller ændret."
    },
    "names": {
      "label": "Navn til {app}",
      "save": "Gem navn",
      "subtitle": "Hvad hver app hedder — på dens egne skærme og i dette dashboards sidepanel. Lad feltet stå tomt for at bruge det navn, appen blev bygget med.",
      "title": "App-navne"
    },
    "subtitle": "De app-flader denne instans serverer — hvor hver enkelt vises, og hvilke domæner der peger på dem.",
    "surfaces": {
      "boundKey": "Serverer nøgle",
      "connectionLabel": "Læser",
      "connectionUnset": "Den der kører",
      "customer": "Kunde",
      "mintLink": "Opret en under Offentligt API",
      "noKey": "Ingen nøgle tilknyttet — denne flade kan ikke læse data, før der oprettes en til den.",
      "noNav": "Intern placering utilgængelig — byg denne flade igen med det aktuelle toolkit, så den udsender surface.json.",
      "placementExternal": "Ekstern (kun egen URL)",
      "placementInternal": "I sidepanelet (indlejret)",
      "placementLabel": "Placering",
      "staff": "Medarbejder",
      "subtitle": "En medarbejderflade kan glide ind i dette dashboards sidepanel eller stå for sig selv; en kundeflade er offentlig og læser gennem sin tilknyttede nøgle.",
      "title": "Flader"
    },
    "title": "Hostede apps",
    "update": {
      "title": "Opdatér {app} til v{version}",
      "subtitle": "Denne version kræver tabeller, som den installerede ikke havde.",
      "body": "De oprettes i den database, appen allerede bruger. Tabeller, der allerede findes, ændres ikke.",
      "cancel": "Annullér",
      "confirm": "Opdatér",
      "close": "Luk",
      "done": "{app} opdateret til v{version}",
      "missingColumns": "Mangler: {tables}.",
      "accessSubtitle": "Tjek, hvad denne version lader appens kunder gøre.",
      "checkSubtitle": "Tjek de tabeller, denne version bruger.",
      "pickFirst": "Vælg, hvad der skal ske med {table}, før du opdaterer.",
      "checkFirst": "Tjek tabellerne igen, før du opdaterer.",
      "nothingYet": "Intet ændres, før du trykker på Opdater.",
      "rolesSubtitle": "Tjek, hvad denne versions roller må gøre med tilføjelsers tabeller.",
      "grantsSubtitle": "Tjek, hvad denne versions roller får af nyt.",
      "grantsAdded": {
        "title": "Denne version giver sine roller mere",
        "addOnSettings": "{roles} kan ændre indstillingerne for {addOn}, som alle de apps, den betjener, deler.",
        "refund": "{roles} må give penge tilbage, som kunder har betalt online for denne apps poster."
      },
      "stopped": {
        "pages": "Opdateringen til {to} stoppede under skrivning af siderne. Intet gik tabt; siderne fra {from} er her stadig.",
        "other": "Opdateringen til {to} stoppede undervejs. Intet gik tabt, og når du gør den færdig, fortsætter den, hvor den stoppede.",
        "seeds": "Opdateringen til {to} stoppede, mens dens startrækker blev tilføjet. Intet gik tabt, og når du gør den færdig, tilføjes resten.",
        "instance": "Opdateringen til {to} stoppede, mens udseende og sprog blev anvendt. Intet gik tabt, og når du gør den færdig, anvendes de."
      },
      "titleOn": "Opdatér {app} på {database} til v{version}",
      "copyOf": "Kopi {n} af {total} · {from} → {to}",
      "reviewSubtitle": "Kontrollér, hvad denne version bringer.",
      "onlyThis": "Kun {app} på {database} ændres i denne dialog. Dens indstillinger, roller og mailskabeloner der beholdes.",
      "finish": "Gør opdateringen færdig",
      "instanceRestore": {
        "title": "Serverens udseende vender tilbage",
        "body": "{count, plural, one {Denne version indeholder ikke længere serverens udseende og sprog. # værdi, den satte, vender tilbage til, hvad den var: udseendet, ordene og systemmailene.} other {Denne version indeholder ikke længere serverens udseende og sprog. # værdier, den satte, vender tilbage til, hvad de var: udseendet, ordene og systemmailene.}}",
        "manager": "Kun en, der må ændre serverens indstillinger, kan køre denne opdatering.",
        "locked": "Kun en, der må ændre serverens indstillinger, kan køre denne opdatering: bed en med den tilladelse om det."
      },
      "everyCopy": {
        "title": "Opdater først tilføjelsen på hver database",
        "body": "{addOns, plural, one {{names} kører} other {{names} kører}} også på en anden database, og hver kopi kører samme version. Opdater hver kopi på siden Tilføjelser, og opdater så denne app.",
        "link": "Åbn Tilføjelser"
      },
      "addOnsSubtitle": "Tjek de tilføjelser, denne version har brug for.",
      "widerSubtitle": "Tjek, hvad denne version viser besøgende."
    },
    "veto": {
      "title": "Denne installation kan ikke gennemse online",
      "body": "Indstillingen er gemt, men netværksfunktioner er slået fra på denne server, og det vejer tungest. Installerede apps virker fortsat, og du kan stadig selv uploade en."
    },
    "columns": {
      "title": "Opdater {app} til v{version}",
      "subtitle": "Denne version skal bruge kolonner, som tabeller i din database ikke har endnu.",
      "body": "Adminium kan tilføje dem for dig. Du ser den præcise sætning, før noget køres, intet fjernes, og appen opdateres først, når kolonnerne findes.",
      "alsoCreates": "Opdateringen opretter også disse tabeller:",
      "noDdl": "Adminium kan ikke tilføje disse kolonner her",
      "failed": "Kolonnerne kunne ikke tilføjes",
      "valuesFailed": "Kolonnerne blev tilføjet, men deres tilladte værdier kunne ikke gemmes",
      "confirm": "Tilføj kolonnerne og opdater"
    },
    "rename": {
      "title": "Omdøb tabeller til {prefix}…",
      "subtitle": "{count, plural, one {# tabel i {connection}} other {# tabeller i {connection}}}",
      "close": "Luk",
      "body": "Denne installation blev lavet før præfikser. Omdøbningen giver hver tabel appens præfiks, så {app} kan genkende sine egne tabeller.",
      "planFailed": "Omdøbningen kunne ikke planlægges",
      "refused": "Disse tabeller kan ikke omdøbes her",
      "failed": "Tabellerne blev ikke omdøbt",
      "repair": "Adminium opdaterer også sine egne sider og regler, der peger på de gamle navne.",
      "cancel": "Annuller",
      "confirm": "Omdøb tabeller"
    },
    "review": {
      "source": {
        "title": "Hvor den kommer fra",
        "badge": "Din egen app",
        "madeOn": "Lavet den {date} · Adminium {version}",
        "madeAt": "Lavet på {label} den {date} · Adminium {version}",
        "publisher": "Udgivet af {publisher}",
        "warning": "Den blev gemt på en anden Adminium-server, ikke på adminium.dev. Installér den kun, hvis du ved, hvem der gemte den."
      },
      "fingerprint": {
        "label": "Sammenlign med det fingeraftryk, der blev vist, da den blev gemt",
        "labelRelease": "Sammenlign med det fingeraftryk, der blev udgivet med versionen",
        "check": "Kontrollér",
        "ok": "Passer. Det er den fil, der blev gemt.",
        "okRelease": "Passer. Det er den fil, der blev udgivet.",
        "bad": "Passer ikke. Det er ikke den fil, der blev gemt.",
        "badRelease": "Passer ikke. Det er ikke den fil, der blev udgivet.",
        "none": "Ikke kontrolleret",
        "hold": "Fingeraftrykket passer ikke. Ryd feltet, eller indsæt det, der blev vist, da den blev gemt."
      },
      "existing": {
        "title": "{count, plural, one {# tabel med dette navn findes allerede her.} other {# tabeller med disse navne findes allerede her.}}",
        "use": "Brug de eksisterende tabeller",
        "useNote": "Bruger dem, som de er, med deres rækker. Omdøber dem aldrig.",
        "used": "{count, plural, one {# brugt, som den er · 0 ændringer i den} other {# brugt, som de er · 0 ændringer i dem}}",
        "cannot": "{table} kan ikke bruges, som den er.",
        "cannotHelp": "Omdøb tabellen her, eller gem appen igen uden den.",
        "whyRename": "Brug af de eksisterende tabeller omdøber aldrig en tabel for at gøre plads.",
        "whyRequired": "Den kræver kolonner, som appen aldrig udfylder, så hver række, appen gemmer der, ville blive afvist.",
        "whyRequiredColumns": "Den kræver {columns}, som appen aldrig udfylder, så hver række, appen gemmer der, ville blive afvist.",
        "whyNotOffered": "Den tilbydes ikke til brug, som den er.",
        "whyChanges": "Brug af den ville ændre disse kolonner: {columns}. Brug af de eksisterende tabeller ændrer ingen af dem."
      },
      "change": "Skift",
      "pages": {
        "title": "{count, plural, one {# side har et navn, der allerede bruges her} other {# sider har navne, der allerede bruges her}}",
        "untouched": "— siden her er, som Adminium lavede den.",
        "changed": "— ændret her.",
        "replace": "Erstat den",
        "rename": "Omdøb siden her",
        "skip": "Spring den over",
        "replaced": "Erstattet af appens side.",
        "skipped": "Sprunget over. Siden her bliver.",
        "renamed": "Siden her flytter til {address}.",
        "renameField": "Ny adresse til siden her",
        "hold": "Vælg, hvad der skal ske med {pages}."
      },
      "outside": {
        "title": "Disse regler ville sende data ud",
        "bodyUpdate": "En ny ankommer slået fra og tom. En, der allerede er her, beholder sin adresse.",
        "body": "De ankommer slået fra og tomme. En, der administrerer automatiseringer, kan slå dem til.",
        "webhook": "sender til en webadresse · adressen er tom",
        "address": "mailer til en fast adresse · adressen er tom",
        "outbound": "sender ud gennem det, den skriver eller linker til · tjek den først",
        "off": "Fra"
      },
      "instance": {
        "title": "Udseende og sprog",
        "tick": "Anvend også udseende og sprog",
        "locked": "Bed en, der administrerer indstillinger, om at anvende denne del.",
        "what": "Hvad den indeholder",
        "languagesOn": "Sprog slået til: {languages}",
        "languagesOff": "Sprog slået fra: {languages}",
        "wording": "{count, plural, one {# ændret tekst} other {# ændrede tekster}}",
        "emails": "Ændrede systemmails: {count}",
        "left": "Ikke taget med her:",
        "caption": "Adgangskoder, nøgler og mailserverindstillinger er aldrig i filen. Du kan fortryde denne del fra appens side.",
        "hideChanges": "Skjul ændringer",
        "showChanges": "Vis ændringer",
        "noLinks": "Den har ingen links, så den anvendes med denne del.",
        "links": "Links i denne mail går til:",
        "carries": "Et link til {host} medsender {names}, udfyldt når e-mailen sendes.",
        "subject": "Emne: {from} → {to}",
        "blocks": "Blokke: {added} tilføjet · {removed} fjernet · {changed} ændret",
        "preheader": "Forhåndsvisningstekst ændret",
        "footer": "Sidefod ændret"
      },
      "screens": {
        "title": "Skærme",
        "lead": "Denne app har sine egne skærme.",
        "body": "De kører med rettighederne hos den, der åbner dem. Installér den kun, hvis du stoler på, hvem der gemte den."
      },
      "after": {
        "webhook": "Webadressen for reglen {item}",
        "address": "Hvem reglen {item} mailer til",
        "document": "Dokumentet, som reglen {item} laver",
        "delivery": "Hvor dokumentet {item} mailes hen",
        "paymentKey": "Nøglerne til betalingstjenesten {item}",
        "bankAccount": "Bankkontoen til {item}",
        "recipients": "{count, plural, one {Hvem der får den planlagte rapport {item}} other {Hvem der får de # planlagte rapporter}}",
        "sender": "{count, plural, one {Afsenderadressen for mailen {item}} other {Afsenderadressen for # mailskabeloner}}",
        "systemGrant": "Konsolrettighederne for rollen {item}",
        "outbound": "Hvad reglen {item} sender ud",
        "title": "Efter installationen",
        "note": "De bliver på appens side, til de er gjort.",
        "paymentsSwitch": "Betalinger: fra. Slå dem til under Betalinger, når kunderne skal betale i denne app."
      },
      "title": "Kontrollér før du installerer",
      "intro": "{app} installeres i {database}. Intet ændres, før du trykker på Installer.",
      "docsLink": "Hvad gennemgangen tjekker"
    },
    "refusal": {
      "back": "Tilbage",
      "older": {
        "copy": "{database} har allerede {version}",
        "title": "En ældre fil",
        "body": "{copies}. Filen er den ældre {version}."
      },
      "lineage": {
        "title": "En anden app med denne nøgle",
        "body": "Denne server har allerede en anden {key}, på {database}. Gem denne med en anden nøgle."
      },
      "newer": {
        "title": "Kræver en nyere Adminium",
        "body": "Denne fil kræver Adminium {needed} eller nyere. Denne server kører {running}."
      },
      "savedHere": {
        "title": "Gemt fra denne database",
        "body": "Denne fil blev gemt fra {database} på denne server. At installere den der ville køre hver automatisering to gange. Vælg en anden database, eller prøv den på en testserver."
      },
      "everywhere": {
        "title": "Installeret på hver database",
        "body": "{app} {version} er allerede installeret på hver database her."
      },
      "docsLink": "Hvorfor en fil afvises"
    },
    "route": {
      "update": {
        "button": "Opdatér hver kopi ({databases})",
        "rest": "Opdatér resten ({databases})",
        "also": "Installér også på en anden database",
        "title": "Opdatér {app} til {version}",
        "body": "Denne fil er nyere end hver kopi på denne server. Hver kopi kører den samme version, så hver enkelt opdateres med sin egen kontrol.",
        "updated": "Opdateret",
        "waiting": "Ikke opdateret endnu",
        "done": "{app} kører {version} på hver database."
      },
      "another": {
        "button": "Installér på en anden database",
        "title": "Installér {app} på en anden database",
        "body": "{app} {version} er installeret på {databases}. Hver database kan have sin egen kopi."
      }
    }
  },
  "hub": {
    "action": {
      "delete": "Slet",
      "pause": "Sæt på pause",
      "pausedHint": "Denne forbindelse er sat på pause – genoptag den for at nå databasen.",
      "regional": "Regionale indstillinger",
      "reintrospect": "Introspicer igen",
      "reintrospectFile": "Skemafil-kilder har ingen aktiv database — upload filen igen i stedet.",
      "remap": "Ommap skema",
      "rename": "Omdøb",
      "resume": "Genoptag",
      "test": "Test",
      "saveAsApp": "Gem som app",
      "changeOwnDatabase": "Skift på din konto"
    },
    "card": {
      "lastIntrospected": "Senest introspiceret",
      "latency": "Latenstid",
      "latencyMs": "{latency, number} ms",
      "never": "Aldrig",
      "pages": "Sider",
      "paused": "Adminium opretter ikke forbindelse til denne database. Dens sider indlæses igen, når du genoptager den.",
      "pausedSince": "Sat på pause {when} – Adminium opretter ikke forbindelse til denne database. Dens sider indlæses igen, når du genoptager den.",
      "readOnly": "Skrivebeskyttet",
      "tables": "Tabeller",
      "timezone": "Tidszone",
      "timezoneGuessed": "fra denne server",
      "timezoneNone": "ikke angivet — datoer vises i {zone}, denne servers zone"
    },
    "connectNew": "Ny forbindelse",
    "delete": {
      "body": "Dette sletter “{name}” og de genererede sider. Selve din database røres aldrig.",
      "cancel": "Annuller",
      "close": "Luk",
      "confirm": "Slet forbindelse",
      "failed": "Forbindelsen kunne ikke slettes. Prøv igen.",
      "prompt": "Skriv {name} for at bekræfte",
      "success": "Forbindelsen “{name}” er slettet",
      "title": "Slet forbindelse",
      "forbidden": "Din rolle omfatter ikke administration af forbindelser, så denne blev ikke slettet.",
      "liveKeys": {
        "body": "Sider, der bygger på disse nøgler, ville holde op med at virke. Tilbagekald dem først på siden Offentligt API, og slet derefter forbindelsen.",
        "title": "Publicerbare nøgler bruger stadig denne forbindelse"
      }
    },
    "empty": {
      "body": "Forbind en database, så genererer Adminium dit adminpanel ud fra dens skema.",
      "cta": "Forbind en database",
      "title": "Ingen datakilder endnu"
    },
    "hostedApps": "Hostede apps",
    "introspect": {
      "failed": "Introspektion mislykkedes. Prøv igen.",
      "masksProposed": "{count, plural, one {# kolonne} other {# kolonner}} foreslået til maskering — gennemgå i ommapnings-editoren.",
      "noChanges": "Skemaet er uændret — intet nyt snapshot.",
      "updated": "Skemaet er introspiceret igen"
    },
    "pause": {
      "body": "Adminium åbner ikke længere nogen forbindelse til “{name}”. {pages, plural, one {# side} other {# sider}}, planlagte rapporter og hostede apps holder op med at indlæse data, indtil du genoptager den.",
      "confirm": "Sæt forbindelsen på pause",
      "keeps": "Intet slettes – forbindelsen, dens skema og {pages, plural, one {dens # side} other {dens # sider}} bevares alle, og ét klik henter dem tilbage.",
      "pauseFailed": "Forbindelsen kunne ikke sættes på pause. Prøv igen.",
      "pausedToast": "Forbindelsen “{name}” er sat på pause",
      "resumeFailed": "Forbindelsen kunne ikke genoptages. Prøv igen.",
      "resumedToast": "Forbindelsen “{name}” er genoptaget",
      "title": "Sæt denne forbindelse på pause?"
    },
    "regional": {
      "currency": "Valuta",
      "currencyHelper": "Bruges til at formatere beløb. Valgfri — undlader du den, påvirker det kun formateringen.",
      "currencyPlaceholder": "ISO-4217-kode",
      "failed": "De regionale indstillinger kunne ikke gemmes",
      "guessedBody": "Adminium hentede den fra den maskine, det kører på — ingen her har valgt den. Gem for at bekræfte den, eller vælg den tidszone, virksomheden faktisk arbejder i.",
      "guessedTitle": "Denne tidszone kom fra serveren",
      "intro": "De beskriver den virksomhed, databasen tilhører — ikke den, der læser. Apps, der leveres af Adminium, henter dem her.",
      "noMatch": "Ingen matchende zone",
      "noMatchCurrency": "Ingen matchende valuta",
      "notSet": "Ikke angivet",
      "save": "Gem",
      "saved": "Regionale indstillinger opdateret",
      "timezone": "Tidszone",
      "timezoneHelper": "Datoer og klokkeslæt vises i denne tidszone. Uden en falder Adminium-hostede apps tilbage til UTC og skriver det på skærmen.",
      "timezonePlaceholder": "Region/By",
      "title": "Regionale indstillinger"
    },
    "rename": {
      "failed": "Forbindelsen kunne ikke omdøbes",
      "helper": "Hvad denne database hedder i hele Adminium — kortet, sidepanelgruppen over dens sider og hver vælger, der tilbyder den. Selve databasen omdøbes ikke.",
      "label": "Navn",
      "save": "Omdøb",
      "saved": "Forbindelse omdøbt",
      "title": "Omdøb forbindelse"
    },
    "stats": {
      "connections": "Forbindelser",
      "healthy": "Sunde",
      "pages": "Genererede sider",
      "tables": "Inkluderede tabeller"
    },
    "status": {
      "connected": "Forbundet",
      "error": "Fejl",
      "paused": "Sat på pause",
      "testing": "Tester…",
      "unconfigured": "Kladde"
    },
    "subtitle": "{healthy, number} af {total, plural, one {# forbindelse} other {# forbindelser}} sunde",
    "subtitlePaused": "{healthy, number} af {total, plural, one {# forbindelse} other {# forbindelser}} sunde · {paused, number} sat på pause",
    "test": {
      "failed": "Forbindelsestest mislykkedes",
      "ok": "Forbindelsen er sund · {latency, number} ms"
    },
    "title": "Dataforbindelser",
    "workspaces": {
      "title": "Arbejdsområder",
      "subtitle": "Databaser, der tjener én virksomhed, deler én menu. En database kan være i flere.",
      "new": {
        "title": "Nyt arbejdsområde",
        "name": "Navn",
        "nameHint": "Dets felt viser de første bogstaver i navnet.",
        "databases": "Databaser, der skal i det",
        "tables": "{engine} · {count, plural, one {# tabel} other {# tabeller}}",
        "first": "Fra nu af grupperes alles menu efter arbejdsområde. Databaser uden et område vises under Andre databaser.",
        "create": "Opret arbejdsområde"
      },
      "error": {
        "nameRequired": "Giv arbejdsområdet et navn.",
        "nameLong": "Navnet må højst være på 80 tegn.",
        "nameTaken": "Et arbejdsområde har allerede det navn.",
        "noDatabase": "Sæt flueben ved mindst én database.",
        "saveFailed": "Arbejdsområdet kunne ikke gemmes. Prøv igen.",
        "deleteFailed": "Arbejdsområdet kunne ikke slettes. Prøv igen."
      },
      "created": "Arbejdsområdet “{name}” er oprettet",
      "deleted": "Arbejdsområdet “{name}” er slettet",
      "rename": {
        "title": "Omdøb arbejdsområde",
        "save": "Omdøb"
      },
      "delete": {
        "title": "Slet {name}?",
        "body": "Dets databaser bliver. De forlader bare dette arbejdsområde.",
        "last": "Det er det sidste arbejdsområde: alles menu bliver igen én liste.",
        "confirm": "Slet"
      },
      "connection": {
        "title": "Arbejdsområder for {name}",
        "newInline": "Nyt arbejdsområde…",
        "note": "Dets sider og apps vises i hvert arbejdsområde, du markerer. Ingens adgang ændres.",
        "saved": "Arbejdsområder gemt",
        "action": "Arbejdsområder…"
      },
      "reorderFailed": "Rækkefølgen kunne ikke gemmes. Prøv igen.",
      "moved": "{name} flyttet til {position} af {total}.",
      "move": "Flyt {name}. Træk, eller brug piletasterne.",
      "otherLock": "Altid sidst. Kan ikke omdøbes eller slettes.",
      "sender": "Afsender",
      "empty": {
        "title": "Ingen arbejdsområder endnu",
        "body": "Indtil der er ét, viser alles menu siderne fra alle databaser samlet."
      },
      "youAreIn": "Det arbejdsområde, du er i",
      "tickNone": "Markér ingen for at lægge den under Andre databaser.",
      "docsLink": "Sådan virker arbejdsområder"
    }
  },
  "intent": {
    "analytics": {
      "description": "Dashboards, diagrammer og skrivebeskyttede tabeller. Ingen formularer, ingen skrivninger — hver rolle begrænset til Fremviser.",
      "title": "Skrivebeskyttet analyse"
    },
    "crud": {
      "description": "Én redigeringsside pr. tabel plus søgning og import/eksport — et minimalt hjem, ingen dashboards.",
      "title": "CRUD-tabeller"
    },
    "fullAdmin": {
      "description": "Dashboards, CRUD-sider, søgning, import og eksport — alt hvad dit skema understøtter.",
      "title": "Fuldt adminpanel"
    },
    "subtitle": "Formålet afgør, hvilke sider der genereres. Du kan ændre det senere — en ændring foreslår en regenerering, aldrig en stille omskrivning.",
    "support": {
      "description": "Køer, ticket- og kundedetaljesider først. Sletning slået fra som standard. (Kø-skabeloner lander i M7 — v1-sidesættet svarer til fuldt admin.)",
      "title": "Supportkonsol"
    },
    "title": "Hvad har du brug for?",
    "trust": "Vi læser kun dit skema — aldrig dine rækkedata under opsætningen.",
    "blank": {
      "description": "Generér ingenting. Forbind en database, og byg de sider, du vil have, én ad gangen.",
      "title": "Blankt lærred"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "De accepterede forslag nedenfor er skrivebeskyttede.",
        "title": "Denne kørsel er blevet anvendt"
      },
      "apply": {
        "confirm": "Anvend ændringer",
        "empty": "Intet valgt at anvende.",
        "subtitle": "Disse ændringer skrives i én transaktion og kan fortrydes.",
        "title": "Anvend {n} forslag"
      },
      "applyFailed": "Intet blev anvendt",
      "applyUnknown": "Serveren sagde ikke hvorfor.",
      "bulk": {
        "acceptAll": "Accepter alle ≥ {pct}%",
        "clear": "Ryd markering",
        "thresholdAria": "Tillidstærskel for “Accepter alle”",
        "thresholdLabel": "Tillidstærskel"
      },
      "cat": {
        "copy": "mikrotekst",
        "dashboard": "dashboard",
        "enum": "enum",
        "group": "navigationsgruppe",
        "key": "nøglekolonner",
        "label": "etiket",
        "pii": "personoplysninger",
        "relation": "relation",
        "template": "sideskabelon",
        "widget": "widget"
      },
      "empty": {
        "body": "Denne kørsel gav ingen forslag til gennemgang.",
        "title": "Ingen forslag"
      },
      "error": {
        "title": "Kunne ikke indlæse denne kørsel"
      },
      "footer": {
        "apply": "Anvend {n} accepterede forslag",
        "count": "{n} forslag valgt",
        "failed": "Anvendelse mislykkedes"
      },
      "group": {
        "dashboards": "Dashboards og widgets",
        "enums": "Enum-semantik",
        "icons": "Ikoner",
        "keys": "Nøglekolonner",
        "labels": "Etiketter og oversættelser",
        "microcopy": "Mikrotekst",
        "navigation": "Navigation og domæner",
        "pii": "Personoplysninger og maskering",
        "relations": "Relationer",
        "templates": "Sideskabeloner"
      },
      "header": {
        "agree": "{n} enige",
        "byo": "BYO",
        "conflict": "{n} konflikt",
        "countsAria": "Antal forslag",
        "model": "Model",
        "new": "{n} nye",
        "pathByo": "Kopiér-indsæt",
        "pathDirect": "Direkte API",
        "rejects": "{n} afvisninger",
        "snapshot": "Øjebliksbillede",
        "title": "Gennemgå AI-forslag"
      },
      "notReady": {
        "body": "En kørsel skal være valideret, før dens forslag kan gennemgås. Generér eller indsæt et svar først.",
        "title": "Denne kørsel har endnu ingen forslag til gennemgang"
      },
      "row": {
        "acceptAria": "Accepter {noun}-forslag for {target}",
        "confidenceAria": "Tillid {pct}%",
        "hideTranslations": "Skjul oversættelser",
        "keptEdited": "bevaret – redigeret af dig",
        "noAi": "Intet AI-forslag",
        "rejectsCallout": "AI’en afviser en heuristisk beslutning – bekræft før accept.",
        "showTranslations": "Vis oversættelser"
      },
      "section": {
        "acceptedCount": "{n} accepteret",
        "selectAllAria": "Vælg alle i {group}"
      },
      "status": {
        "agree": "Stemmer overens",
        "conflict": "Konflikt",
        "heuristicOnly": "Kun heuristik",
        "locked": "Låst",
        "new": "Ny",
        "rejects": "Afviser heuristik"
      },
      "toast": {
        "applied": "Anvendte {n} forslag",
        "appliedPartial": "Anvendte {n} forslag (nogle sprunget over)",
        "applyFailed": "Kunne ikke anvende forslag",
        "undoFailed": "Kunne ikke fortryde denne ændring"
      },
      "value": {
        "absent": "Ingen",
        "dash": "—",
        "description": "Beskrivelse",
        "display": "Visning",
        "enumCategory": "Kategori",
        "enumWorkflow": "Arbejdsgang",
        "guidance": "Vejledning for tom tilstand",
        "headline": "Overskrift for tom tilstand",
        "key": "Nøgle",
        "label": "Etiket",
        "none": "Ingen værdi",
        "notPii": "Ikke personoplysninger",
        "rank": "rang {n}",
        "span": "bredde {n}",
        "subtitle": "Sideundertekst",
        "tableCount": "{n} tabeller",
        "widgetCount": "{n} widgets"
      }
    }
  },
  "meta": {
    "checking": "Tjekker, hvor Adminium har sine egne tabeller…",
    "keep": {
      "description": "Der, hvor Adminium har sine egne tabeller nu. Intet flyttes, og der skrives ikke til din database.",
      "title": "Behold det i filen på denne maskine"
    },
    "move": {
      "copying": "Flytter Adminiums tabeller …",
      "copyingBody": "Kopierer hver adminium_-tabel til den nye database. Dine kildedata røres ikke, og der skiftes først over, når kopien er verificeret.",
      "failed": "Kunne ikke flytte Adminiums tabeller — prøv igen.",
      "restarting": "Genstarter …",
      "restartingBody": "Kopien er færdig. Adminium genstarter på den nye database — denne side fortsætter af sig selv om få sekunder.",
      "timeout": "Adminium flyttede sine tabeller, men er ikke kommet tilbage endnu. Dine data er sikre i den nye database — genindlæs siden om et øjeblik.",
      "title": "Flytter Adminiums tabeller"
    },
    "sameDb": {
      "description": "adminium_*-tabeller oprettes ved siden af dine kildetabeller. Enkleste opsætning — kræver en rolle med skrive- og CREATE TABLE-rettigheder.",
      "disabledFile": "En skemafil har ingen live database — vælg en separat database til Adminiums egne tabeller.",
      "disabledNoDdl": "Denne rolle kan ikke køre DDL — Adminium-migreringer kræver CREATE TABLE. Vælg en separat database til Adminiums egne tabeller.",
      "disabledReadOnly": "Din rolle er skrivebeskyttet — Adminium skriver aldrig til denne database. Vælg en separat database til Adminiums egne tabeller.",
      "title": "Samme database"
    },
    "separate": {
      "description": "Adminium holder sine tabeller i en anden database. Din kilde forbliver urørt — påkrævet for skrivebeskyttede kilder.",
      "dsn": "Forbindelsesstreng til metadatabasen",
      "errorTitle": "Metalager ikke kompatibelt",
      "helper": "Kræver skrive- + DDL-rettigheder — Adminium kører sine egne migreringer dér.",
      "insufficient": "Denne rolle kan ikke huse metalageret — Adminium behøver skrive- og CREATE TABLE-rettigheder dér.",
      "ok": "Kompatibel — skrivning ✓ · DDL ✓",
      "test": "Test forbindelse",
      "title": "Separat database"
    },
    "settled": {
      "body": "Adminium har sine egne tabeller, hvor de er nu, og dette trin flytter dem ikke. Der er intet at vælge her."
    },
    "subtitle": "Sider, roller, auditlog og indstillinger bor i tabeller med adminium_-præfiks — aldrig blandet med dine data.",
    "testFailed": "Forbindelsen mislykkedes.",
    "title": "Hvor skal Adminium gemme sine egne tabeller?",
    "v1Note": {
      "body": "Denne server gemmer allerede sine egne tabeller i en konfigureret database, og dette trin flytter dem ikke. Det validerer, at dit valg er kompatibelt med denne forbindelse — serveren håndhæver den samme regel uafhængigt (409 META_PLACEMENT_INVALID).",
      "title": "Om denne installation"
    },
    "willMove": {
      "body": "Adminium bruger i øjeblikket sit indbyggede SQLite-lager. Fortsæt kopierer det lager til den valgte database og genstarter på den — konti, sider og indstillinger følger med, så du forbliver logget ind.",
      "title": "Dette flytter Adminiums tabeller"
    }
  },
  "pages": {
    "action": {
      "delete": "Slet side",
      "duplicate": "Dupliker",
      "edit": "Rediger side",
      "hide": "Skjul fra sidepanelet",
      "show": "Vis i sidepanelet"
    },
    "attachments": {
      "accept": "Accepterede filtyper",
      "acceptHint": "Vælger du ingen, accepteres alt, hvad denne server tillader. Et valg her kan kun indsnævre listen, aldrig udvide den.",
      "column": {
        "adoptHint": "Denne tabel har allerede kolonnen, så der oprettes ikke noget — den bruges, som den er.",
        "bound": "Filer gemmes i denne tabels {column}-kolonne.",
        "boundHint": "Slår du dette fra senere, frakobles siden. Kolonnen og filerne i den bliver, som de er.",
        "confirm": "Kør den",
        "create": "Opret kolonnen",
        "createHint": "Adminium tilføjer én tekstkolonne til denne tabel. Du ser den præcise sætning, før noget kører.",
        "createdHint": "Kolonnen findes nu. Gem denne side for at gøre koblingen færdig.",
        "failed": "Det virkede ikke",
        "invalid": "Et kolonnenavn skal starte med et bogstav og må kun indeholde små bogstaver, cifre og understregninger.",
        "label": "Kolonne der indeholder filerne",
        "required": "Giv kolonnen et navn.",
        "tooLong": "Det navn er for langt til en kolonne.",
        "use": "Brug denne kolonne",
        "wrongType": "Tabellen har allerede en kolonne med det navn, og den kan ikke rumme en filreference. Vælg et andet navn."
      },
      "destination": "Hvor filerne havner",
      "destinationDefault": "Standarddestinationen",
      "destinationHint": "Lad den stå på standarden, medmindre denne tabels filer hører hjemme et andet sted.",
      "destinationIsDefault": "{name} (standarden)",
      "destinationLocal": "Denne servers disk",
      "enable": "Lad hver post opbevare en liste over filer",
      "enableHint": "Filerne knyttes til på Adminiums side, så denne tabel behøver ingen ny kolonne — det virker på en skrivebeskyttet forbindelse og på en tabel, du helst ikke vil ændre.",
      "enableHintColumn": "Filer gemmes i én kolonne på denne tabel, så de vises både i dialogerne Ny og Rediger og på hver post.",
      "enableHintSidecar": "Filer kobles i stedet på Adminiums side. De vises på hver posts side, ikke i dialogen Ny.",
      "maxBytes": "Største fil (MB)",
      "maxBytesHint": "Lad feltet stå tomt for at følge serverens grænse. Et tal her kan kun sænke den.",
      "maxCount": "Flest filer pr. post",
      "maxCountHint": "Lad feltet stå tomt for at acceptere så mange, som en post har brug for.",
      "sidecar": {
        "noPrivilege": "Denne forbindelses rolle kan ikke ændre tabeller, så Adminium kan ikke tilføje en kolonne til den.",
        "readOnlyIntent": "Denne forbindelse er sat op til skrivebeskyttet analyse, så Adminium kan ikke tilføje en kolonne til den.",
        "readOnlyRole": "Denne forbindelse logger på med en skrivebeskyttet rolle, så Adminium kan ikke tilføje en kolonne til den.",
        "schemaFile": "Denne forbindelse blev oprettet ud fra en skemafil, så Adminium kan ikke tilføje en kolonne til den."
      },
      "type": {
        "office": "Office-dokumenter",
        "text": "Almindelig tekst"
      },
      "pictureHint": "Til elementets eget billede skal du sætte en kolonne til Billede under Kolonner."
    },
    "columns": {
      "addFromLinked": "Fra linkede tabeller",
      "addFromTable": "Fra {table}",
      "addLinkedFrom": "Tabeller, der linker hertil",
      "addLinkedFromHelp": "Tæl rækkerne, der peger på hver post, eller læg et af deres tal sammen.",
      "addLinkedHelp": "Vis en værdi fra den tabel, som en linkkolonne peger på.",
      "addNoMatches": "Ingen kolonner matcher “{query}”.",
      "addOpen": "Tilføj kolonne",
      "addSearch": "Søg i kolonner…",
      "addTitle": "Tilføj en kolonne",
      "addVia": "via {column}",
      "avatar": "Initialer",
      "avatarToggle": "Vis initialer ved siden af {name}",
      "countBadge": "Antal",
      "dragHandle": "Flyt {name}",
      "empty": "Ingen kolonner endnu — tilføj dem nedenfor.",
      "file": {
        "acceptHelp": "Lad alle typer være slået fra for at acceptere det, denne server accepterer. Vælger du typer, kan det kun indsnævre listen — en kolonne kan aldrig acceptere en type, serveren afviser.",
        "acceptLabel": "Accepterede typer",
        "badge": "Fil",
        "destinationDefault": "Standarddestinationen",
        "destinationHelp": "Hvor de bytes, der uploades gennem denne kolonne, opbevares.",
        "destinationLabel": "Destination",
        "inlineHelp": "Kun billeder tegnes i cellen. Alt andet forbliver et mærke med sit navn og sin størrelse, uanset hvad der er valgt her.",
        "inlineLabel": "Vis den i tabellen",
        "maxCountHelp": "Lad feltet stå tomt for at acceptere så mange, som en post har brug for.",
        "maxCountLabel": "Højst antal filer pr. post",
        "maxCountToggle": "Højst antal filer for {name}",
        "maxHelp": "Lad feltet stå tomt for at bruge serverens grænse. En kolonne kan kun bede om mindre.",
        "maxLabel": "Største fil (MB)",
        "maxToggle": "Største fil, {name} accepterer, i MB",
        "multipleHelp": "Kolonnen gemmer en liste af filer i stedet for én. Eksisterende enkeltværdier virker fortsat — de læses som en liste med ét element.",
        "multipleLabel": "Rumme mere end én fil",
        "ref": {
          "id": "Adminiums fil-id",
          "key": "Nøglen i destinationen",
          "url": "Et link til filen"
        },
        "refHelp": "Det, der skrives i denne kolonne, når en fil uploades. Værdier, der allerede er gemt, virker fortsat — dette ændrer kun den næste.",
        "refLabel": "Gemt værdi",
        "refTooNarrow": "Denne kolonne er for kort til at rumme den værdi. Vælg en, den kan rumme, eller gør kolonnen bredere i databasen.",
        "refWidth": "{shape} — kræver {needs} tegn, denne kolonne rummer {holds}",
        "switch": "Fil",
        "switchToggle": "{name} gemmer en fil",
        "type": {
          "3mf": "3MF 3D-model",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "GLB 3D-model",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "MP3-lyd",
          "mp4": "MP4-video",
          "office": "Office-dokumenter",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "STL 3D-model",
          "svg": "SVG",
          "text": "Almindelig tekst",
          "wav": "WAV-lyd",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "WOFF2-skrifttype",
          "zip": "ZIP"
        },
        "acceptPictures": "Kun billeder. Fjern fluebenet ved de typer, kolonnen skal afvise."
      },
      "fold": {
        "avg": "Gennemsnit",
        "max": "Maks",
        "min": "Min",
        "sum": "Sum"
      },
      "foldAdd": "Tilføj",
      "foldLabel": "Aggregering",
      "followColumn": "Følg {name}",
      "header": "Overskrift for {name}",
      "help": "Træk for at omarrangere kolonner, omdøb deres overskrifter, og vælg hvilke der vises i tabellen.",
      "lookupBack": "Tilbage",
      "lookupBadge": "Sammenkædet",
      "lookupBroken": "Kæden kan ikke længere følges",
      "lookupBrokenBody": "Skemaet ændrede sig undervejs. Start kæden forfra.",
      "lookupBrowse": "Vælg hvad der skal vises fra {table}",
      "mask": "Maskér",
      "maskHelp": "Maskering skjuler en værdi bag en vis-knap for læsere, der må se den. Om data overhovedet forlader databasen, indstilles på forbindelsen, ikke her.",
      "maskToggle": "Skjul {name} bag en vis-knap",
      "masked": "Maskeret",
      "none": {
        "body": "Kolonner læses fra tabellen, når siden genereres. Knyt siden til en tabel og generer igen for at udfylde dem.",
        "title": "Denne side har ingen kolonner endnu"
      },
      "pk": "Nøgle",
      "remove": "Fjern {name}",
      "schemaUnavailable": "Databasens kolonner kunne ikke hentes, så kolonner kan ikke tilføjes her.",
      "shown": "Vist",
      "toggle": "Vis {name} i tabellen",
      "avatarPicture": {
        "name": "Billede ved siden af navnet",
        "it": "Billede ved siden af",
        "toggle": "Vis rækkens billede ved siden af {column}, eller dens initialer",
        "none": "Ingen kolonne indeholder et billede endnu, så initialerne vises.",
        "from": "Billede fra"
      },
      "holds": {
        "label": "Indeholder",
        "name": "Hvad {name} indeholder",
        "text": "Tekst",
        "picture": "Billede",
        "file": "Fil",
        "app": "Appen {app} bestemmer denne kolonne: den indeholder {kind, select, picture {billeder} other {filer}} på op til {size}. Den kan ikke ændres her.",
        "appUnnamed": "En app bestemmer denne kolonne: den indeholder {kind, select, picture {billeder} other {filer}} på op til {size}. Den kan ikke ændres her.",
        "toText": "Værdier, der allerede er gemt, bliver i kolonnen. Formularen viser dem som tekst.",
        "hint": "Denne kolonne ser ud til at indeholde links til billeder. Sæt den til Billede for at uploade eller vælge billeder her. Links, der allerede er i den, bliver."
      }
    },
    "create": {
      "failed": "Siden kunne ikke oprettes",
      "submit": "Opret side",
      "subtitle": "Vælg hvad siden viser, og hvordan den ser ud. Forhåndsvisningen følger dine valg.",
      "title": "Ny side"
    },
    "createButton": "Ny side",
    "delete": {
      "body": "Dette kan ikke fortrydes. Gemte visninger og personlige layouts på denne side slettes for alle.",
      "bodyGenerated": "Denne side stammer fra skemagenerering, så den kommer igen næste gang du genererer. Gemte visninger og personlige layouts slettes for alle.",
      "confirm": "Slet side",
      "prompt": "Skriv {slug} for at bekræfte",
      "title": "Slet denne side?",
      "failed": "Siden blev ikke slettet"
    },
    "derived": {
      "add": "Tilføj kolonne",
      "atLeast": "er mindst",
      "cancel": "Annuller",
      "emptyBody": "Opsummer først en forbundet tabel i Kolonner-kortet — reglerne her bygger på de tal.",
      "emptyTitle": "Ingen beregnede tal endnu",
      "fieldBadge": "Beregnet",
      "foldBadge": "Opsummering",
      "help": "Beregn tal ud fra oversigterne ovenfor og denne posts egne kolonner. De beregnes, når siden indlæses, og kan ikke sorteres.",
      "label": "Kolonneoverskrift",
      "minus": "minus",
      "numberHelp": "Tal er almindelige decimaler — 500 eller 12.50, aldrig 1,000 eller 5e3.",
      "operandA": "Tal",
      "operandB": "Tal",
      "operator": "Operator",
      "otherwise": "ellers",
      "percentOf": "procent fra denne post",
      "plus": "plus",
      "preset": {
        "combine": "Læg to tal sammen eller træk fra",
        "percent": "Procent af et tal",
        "rule": "Regel med en tærskel"
      },
      "previewHelp": "Eksempelværdier, beregnet af den samme kode, som siden bruger.",
      "previewTitle": "Forhåndsvisning",
      "remove": "Fjern {name}",
      "thenShow": "så vis"
    },
    "duplicate": {
      "failed": "Siden kunne ikke duplikeres",
      "submit": "Dupliker",
      "title": "Dupliker side"
    },
    "editor": {
      "appearance": "Udseende",
      "attachments": "Filer på hver post",
      "columns": "Kolonner",
      "contentInvalid": "Denne sides konfiguration kan ikke læses",
      "contentInvalidBody": "Den er skrevet af en nyere version, eller den er ugyldig. Generer siden igen, eller slet den.",
      "contentUnavailable": "Sidens indhold kunne ikke indlæses",
      "contentUnavailableBody": "Oplysningerne ovenfor kan stadig gemmes.",
      "data": "Data",
      "derived": "Afledte tal",
      "details": "Detaljer",
      "generated": {
        "body": "Dine ændringer bevares, når du genererer igen — siden markeres som redigeret og røres ikke. En sletning holder derimod kun, indtil næste generering opretter den på ny.",
        "title": "Denne side blev genereret ud fra dit skema"
      },
      "itemsPending": "Gem først ændringen ovenfor — sidens indhold bygges op igen ud fra den nye skabelon og tabel.",
      "missing": "Denne side findes ikke længere",
      "missingBody": "Den er måske slettet eller fjernet af en generering.",
      "notBindable": "Denne skabelon er ikke knyttet til én tabel",
      "notBindableBody": "Dens indhold bygges widget for widget i stedet. Åbn siden, og brug “Rediger” til at tilføje dem.",
      "openPage": "Åbn side",
      "recompose": "Denne side bliver bygget om",
      "recomposeBody": "Når du gemmer, erstattes indholdet af et nyt layout for skabelonen og tabellen ovenfor. Kolonnetilpasninger og widget-ændringer på siden går tabt.",
      "save": "Gem ændringer",
      "saveFailed": "Ændringerne kunne ikke gemmes",
      "schemaFailed": "Tabellerne kunne ikke vises",
      "schemaFailedBody": "Denne forbindelse er måske ikke analyseret endnu. Kør introspektion fra Studio → Dataforbindelser.",
      "title": "Rediger side"
    },
    "empty": {
      "body": "Forbind en database for at generere sider automatisk, eller opret en i hånden.",
      "title": "Ingen sider endnu"
    },
    "field": {
      "connection": "Datakilde",
      "connectionNone": "Ingen",
      "group": "Gruppe i sidepanelet",
      "groupHint": "Hvilken del af sidepanelet den vises i.",
      "icon": "Ikon",
      "iconHint": "Vises ved siden af sidens navn i sidepanelet.",
      "iconPick": "Vælg sidens ikon",
      "newRowLabel": "Tilføj-knap",
      "newRowLabelHint": "Hvad der står på knappen, der tilføjer en post. Lad feltet stå tomt for at bruge standardteksten, som er oversat.",
      "padding": "Sidemargen",
      "slug": "Sideadresse",
      "slugHint": "Små bogstaver, tal og bindestreger. Kun den sidste del — resten af adressen tilføjer vi.",
      "slugTaken": "En anden side bruger allerede denne adresse.",
      "slugWarning": "Ændrer du adressen, går eksisterende links og bogmærker til siden i stykker.",
      "table": "Tabel",
      "tableChoose": "Vælg en tabel…",
      "tableCreateHint": "Tabellen som denne side læser fra.",
      "tableNeedsConnection": "Vælg en datakilde først.",
      "tableNoConnection": "Forbind en database først — denne side bygges ud fra en af dens tabeller.",
      "tableNone": "Ikke knyttet",
      "template": "Skabelon",
      "templateHint": "Afgør hvad siden kan indeholde. Kan ændres senere.",
      "title": "Titel",
      "titleHint": "Vises i sidepanelet og i sidens overskrift.",
      "visible": "Vis i sidepanelet",
      "visibleHint": "En skjult side kan stadig tilgås på sin URL af alle med linket.",
      "width": "Indholdsbredde",
      "widthHint": "Hvor bred sidens indholdskolonne må blive på en stor skærm.",
      "groupApp": "I sin apps egen sektion"
    },
    "filters": {
      "add": "Tilføj et filter",
      "control": "Kontrol til {column}",
      "down": "Flyt {column} ned",
      "empty": "Denne side har ingen filtre. Tilføj et nedenfor.",
      "full": "En side viser højst {max} filtre.",
      "name": "Navn til {column}",
      "remove": "Fjern {column}-filter",
      "reset": "Tilbage til de foreslåede filtre",
      "subtitle": "De spørgsmål, værktøjslinjen kan stille om denne tabel. Urørt følger den tabellen.",
      "title": "Filtre",
      "up": "Flyt {column} op"
    },
    "fit": {
      "alternatives": {
        "title": "Brug en tabel, der allerede passer",
        "help": "Der skrives intet til din database — siden peges blot på en tabel, der allerede har det nødvendige.",
        "use": "Brug denne tabel"
      },
      "checkFailed": "Adminium kunne ikke tjekke denne tabel",
      "checkFailedBody": "Du kan stadig oprette siden. Hvis tabellen ikke kan bære den, siger oprettelsen det.",
      "columns": {
        "title": "Tilføj det, der mangler, til denne tabel",
        "help": "Adminium tilføjer disse kolonner til din tabel. Du ser den nøjagtige sætning, før noget køres, og intet fjernes.",
        "review": "Se ændringen",
        "confirm": "Kør den",
        "failed": "Det virkede ikke",
        "partial": "Én af de ting, siden mangler, kan ikke tilføjes for dig, så den vil stadig være ufuldstændig bagefter.",
        "cannot": "Den her kan Adminium ikke tilføje for dig",
        "cannotBody": "Denne side skal bruge en henvisning til en anden tabel, som skal sættes op under Studio → Skema.",
        "halfDone": "Kolonnerne blev tilføjet, men Adminium kunne ikke notere, hvad de betyder",
        "halfDoneBody": "Intet skal køres igen — kolonnerne findes. Angiv deres betydning under Studio → Skema, eller bed en administrator om det."
      },
      "needs": "For at bygge siden mangler tabellen:",
      "noDdl": "Adminium kan ikke ændre denne tabel for dig",
      "role": {
        "eventDate": "en dato på hver række",
        "title": "en tekstkolonne, der vises som hver rækkes titel",
        "status": "en statuskolonne, hvis værdier beskriver arbejdstrin",
        "personFk": "en henvisning til en tabel med personer",
        "shiftType": "en kolonne, der angiver hvilken slags vagt hver række er"
      },
      "slotOnly": "Intet i denne tabel kan udfylde området “{slot}”.",
      "tag": {
        "title": "Brug en kolonne, du allerede har",
        "help": "Dette noterer kun, hvad kolonnen betyder. Din database ændres ikke, og du kan fortryde det under Studio → Skema.",
        "action": "Brug denne kolonne",
        "failed": "Kolonnen kunne ikke markeres"
      },
      "title": "Denne tabel kan endnu ikke bære denne side",
      "table": {
        "title": "Opret en ny tabel til denne side",
        "help": "Adminium opretter en tabel med alt, hvad denne side har brug for. Du ser den præcise sætning, før noget køres, og dine andre tabeller røres ikke.",
        "open": "Eller opret en ny tabel til denne side",
        "name": "Tabelnavn",
        "nameTaken": "Der findes allerede en tabel med dette navn.",
        "nameInvalid": "Brug små bogstaver, tal og understreger, og start med et bogstav.",
        "people": "Tildel hver række til en person fra",
        "peopleNew": "En ny tabel med personer",
        "peopleCreated": "Opretter også “{table}”, en lille tabel over de personer, rækkerne tildeles.",
        "noCompose": "En tabel med dette navn ville ikke virke til denne side. Prøv et andet navn.",
        "confirm": "Opret tabellen",
        "noDdl": "Adminium kan ikke oprette en tabel her",
        "halfDone": "Tabellen blev oprettet, men Adminium kunne ikke gemme, hvad dens kolonner betyder",
        "halfDoneBody": "Intet skal køres igen — tabellen findes. Angiv kolonnernes betydning i Studio → Skema, eller bed en administrator om det.",
        "notReread": "Tabellen blev oprettet, men Adminium kunne ikke læse den ind igen endnu",
        "notRereadBody": "Intet skal køres igen. Opdater skemaet fra Studio → Dataforbindelser, og vælg derefter den nye tabel her."
      },
      "related": {
        "title": "Brug datoerne fra en tilknyttet tabel",
        "help": "Der skrives intet til din database. Siden bygges på en tabel, der er knyttet til denne, og hver post viser et navn fra denne tabel.",
        "reason": "Datoer fra “{date}”, hver med titlen “{title}” via “{via}”",
        "chosen": "Bygget på {table}, hver post med titlen “{title}” fra {from}",
        "undo": "Gå tilbage til {table}"
      }
    },
    "form": {
      "addLines": "{label} som linjer",
      "dialog": {
        "cta": "Knap",
        "ctaIcon": "Knapikon",
        "iconDefault": "Standard",
        "subtitle": "Undertitel",
        "title": "Dialogtitel",
        "titleHelp": "Tom bruger de genererede ord."
      },
      "field": {
        "availability": "Optaget når",
        "availabilityAny": "En hvilken som helst række har det tidspunkt",
        "availabilityHelp": "En anden række har samme tidspunkt. Vælg en kolonne for at indsnævre til ét lokale, én person, én maskine. Uden den vises intet som optaget.",
        "availabilityOff": "Tjek ikke",
        "control": "Kontrol",
        "down": "Flyt {name} ned",
        "drag": "Omarrangér {name}",
        "help": "Hjælpetekst",
        "initial": "Startværdi",
        "initialHelp": "Det, en NY post starter med. En redigering anvender den aldrig.",
        "initialLiteral": "En fast værdi",
        "initialNone": "Ingenting",
        "initialNow": "Dato og klokkeslæt nu",
        "initialToday": "I dag",
        "initialUser": "Den, der er logget ind",
        "initialValue": "Værdien",
        "label": "Etiket",
        "placeholder": "Pladsholder",
        "recap": "Opsummering",
        "recapHelp": "En opsummeringsboks. Dens tekst redigeres indtil videre i sidens JSON.",
        "remove": "Fjern {name}",
        "required": "Spørg efter det",
        "requiredHelp": "Formularen gemmer ikke uden det. Hvad DATABASEN kræver, sættes i Skema.",
        "ruleChecks": "der gælder ekstra tjek",
        "ruleDatabase": "databasen udfylder det",
        "ruleFilled": "Adminium udfylder det",
        "ruleList": "kun værdier fra listen {key}",
        "ruleRequired": "databasen kræver det",
        "ruleValues": "kun et fast sæt værdier",
        "rules": "Denne kolonne: {rules}.",
        "rulesLink": "Ret i Skema",
        "settings": "Indstillinger for {name}",
        "slotsEnd": "til",
        "slotsEvery": "hver",
        "slotsHelp": "Lad tiderne stå tomme for kun at vælge dag.",
        "slotsStart": "Tider fra",
        "span": "Bredde",
        "spanHelp": "Hvor mange af sektionens kolonner feltet fylder.",
        "up": "Flyt {name} op"
      },
      "gallery": {
        "choice": {
          "body": "Valgbare valgkort, en pille-kontakt og en skyder.",
          "title": "Valgkort"
        },
        "multi": {
          "body": "E-mail-chips, rollevalg, liste med tilladelser.",
          "title": "Flere indtastninger"
        },
        "quick": {
          "body": "Ét titelfelt med meta-piller på linjen. Ingen sektionsramme.",
          "title": "Hurtig oprettelse"
        },
        "repeater": {
          "body": "En reference, gentagelige linjer og løbende totaler.",
          "title": "Gentagelse og totaler"
        },
        "sectioned": {
          "body": "Lang post delt op i navngivne sektioner med et rullende felt.",
          "title": "Sektioner"
        },
        "segmented": {
          "body": "Segmenteret prioritet, lang beskrivelse, filliste, ansvarlig.",
          "title": "Segmenter og filer"
        },
        "split": {
          "body": "To ruder: det første afsnit ved siden af resten. Lavet til en kalender.",
          "title": "Delt rude"
        },
        "upload": {
          "body": "Medie-dropzone, valutafelter, tag-chips og en udgiv-kontakt.",
          "title": "Upload og chips"
        },
        "wizard": {
          "body": "Trin-for-trin-guide med statusskinne og Tilbage/Næste-fod.",
          "title": "Guide"
        }
      },
      "missing": {
        "title": "Ikke på denne formular. En kolonne, databasen kræver, tilføjes automatisk, når dialogen åbnes."
      },
      "preview": "Forhåndsvis",
      "previewEntity": "post",
      "reset": "Nulstil til genereret",
      "section": {
        "add": "Tilføj en sektion",
        "columnCount": "{count} kolonner",
        "columns": "Kolonner",
        "empty": "Ingen felter her endnu — flyt et herind, eller tilføj et nedenfor.",
        "label": "Sektionsnavn",
        "remove": "Fjern denne sektion",
        "unnamed": "Unavngiven sektion"
      },
      "subtitle": "Det, dialogerne Ny og Rediger viser. Urørt følger den tabellen.",
      "title": "Opret-formular"
    },
    "icon": {
      "noMatches": "Ingen ikoner matcher den søgning.",
      "none": "Vælg et ikon",
      "search": "Søg efter ikoner"
    },
    "list": {
      "count": "{count, plural, one {# side} other {# sider}}",
      "title": "Sider"
    },
    "loadFailed": {
      "body": "Sidestyring kræver tilladelsen “Administrer sider”. Bed en administrator om at give den til en af dine roller.",
      "title": "Siderne kunne ikke indlæses"
    },
    "origin": {
      "generated": "Genereret",
      "llm": "Assistent",
      "manifest": "Tilføjelse",
      "project": "Projektkode",
      "system": "System",
      "user": "Egen"
    },
    "padding": {
      "custom": "Tilpasset…",
      "default": "Standard for denne skabelon",
      "none": "Ingen",
      "standard": "Standard (28 × 24)",
      "x": "Sider (px)",
      "y": "Top og bund (px)"
    },
    "preview": {
      "note": "En illustration af layoutet, ikke dine data. Den rigtige side fyldes ud, når den er gemt.",
      "untitled": "Side uden titel"
    },
    "project": {
      "badge": {
        "changed": "Ændret på serveren",
        "conflict": "Konflikt",
        "outside": "Ikke i projektet"
      },
      "changed": {
        "body": "Hent ændringerne ind i dit projekt og udrul det, ellers findes de kun på denne server:",
        "title": "{count, plural, one {# side er ændret på denne server} other {# sider er ændret på denne server}}"
      },
      "conflicts": {
        "body": "Denne server beholder sin egen version, indtil du vælger en.",
        "title": "{count, plural, one {# side er ændret både her og i projektet} other {# sider er ændret både her og i projektet}}"
      },
      "fromCode": "Denne side kommer fra {source}. Ret den dér.",
      "invalid": {
        "body": "Ret disse filer. Indtil da bruges den seneste gyldige version.",
        "title": "{count, plural, one {# projektfil blev ikke anvendt} other {# projektfiler blev ikke anvendt}}"
      },
      "keepServer": "Behold serverens version",
      "notConfigured": "Nogle af dem hører til en database, som projektet ikke nævner. Tilføj den i adminium.config.ts for at beholde dens sider i projektet.",
      "outside": {
        "body": "De findes kun på denne server. Hent dem ind i projektet for at beholde dem:",
        "title": "{count, plural, one {# side er ikke i projektet} other {# sider er ikke i projektet}}"
      },
      "resolveFailed": "Det kunne ikke ændres.",
      "useProject": "Brug projektets version"
    },
    "row": {
      "menu": "Handlinger for {title}"
    },
    "sidebar": {
      "discard": "Kassér",
      "emptyGroup": "Ingen sider i denne gruppe.",
      "help": "Omarranger sider inden for en gruppe, eller flyt en til en anden gruppe. Ændringerne gælder for alle.",
      "moveDown": "Flyt {title} ned",
      "moveTo": "Flyt {title} til en gruppe",
      "moveUp": "Flyt {title} op",
      "save": "Gem rækkefølge",
      "saveFailed": "Den nye rækkefølge kunne ikke gemmes",
      "ungrouped": {
        "body": "Siderne virker på deres URL, men vises ingen steder i sidepanelet. Åbn hver enkelt og vælg en gruppe.",
        "title": "Nogle sider hører ikke til nogen gruppe"
      },
      "apps": {
        "title": "I installerede apps’ sektioner",
        "body": "Hver app har sine sider i sin egen sektion af sidepanelet."
      }
    },
    "status": {
      "hidden": "Skjult",
      "live": "Aktiv"
    },
    "subtitle": "Tilføj, rediger og organiser din apps sider — og den rækkefølge de vises i sidepanelet.",
    "tab": {
      "pages": "Alle sider",
      "sidebar": "Rækkefølge i sidepanelet"
    },
    "title": "Sider",
    "width": {
      "content": "Indhold (900 px)",
      "dash": "Dashboard (1320 px)",
      "default": "Standard for denne skabelon",
      "full": "Fuld bredde (ingen grænse)",
      "narrow": "Smal (720 px)",
      "page": "Side (1080 px)",
      "wide": "Bred (1800 px)"
    },
    "toggleFailed": "Siden blev ikke ændret"
  },
  "project": {
    "actions": {
      "bulk": "En eller flere poster",
      "empty": "Ingen handlinger. En fil i actions/ sætter en knap på poster.",
      "needs": "Kræver: {permission}",
      "single": "Én post",
      "title": "Handlinger"
    },
    "changes": {
      "empty": "Alle side- og skemafiler stemmer med denne server.",
      "open": "Løs det under Sider",
      "title": "Ændret på denne server"
    },
    "code": {
      "disabled": "Ikke indlæst: skrivebordsappen kører aldrig projektkode",
      "label": "Projektkode",
      "loaded": "Indlæst {when}",
      "none": "Intet indlæst"
    },
    "failures": {
      "empty": "Ingen hook er fejlet, siden serveren startede.",
      "title": "Hook-fejl"
    },
    "files": {
      "count": "{count, plural, one {# fil} other {# filer}}",
      "pages": "Sidefiler",
      "schema": "Skemafiler",
      "title": "Filer"
    },
    "folder": "Mappe",
    "hooks": {
      "empty": "Ingen hooks. En fil i hooks/ kører kode, når poster ændres.",
      "onImport": "Også ved CSV-import",
      "title": "Hooks"
    },
    "loadFailed": "Projektet kunne ikke indlæses",
    "mode": {
      "dev": "Udvikling: mappen og Studio holdes i takt",
      "label": "Kører som",
      "server": "Server: mappen ændres kun ved en udrulning"
    },
    "none": {
      "body": "Et projekt er en mappe oprettet med `npx @adminiumjs/adminium new`. Dets sider, hooks og handlinger vises her, når serveren kører det.",
      "title": "Denne server kører intet projekt"
    },
    "pages": {
      "empty": "Ingen sider. En .tsx-fil i pages/ tilføjer en side, du selv har skrevet.",
      "hidden": "Ikke i sidepanelet",
      "title": "Sider"
    },
    "permission": {
      "create": "Tilføje",
      "delete": "Slette",
      "read": "Se",
      "update": "Redigere"
    },
    "problems": {
      "body": "Ret disse filer. Resten af projektkoden kører.",
      "title": "{count, plural, one {# fil blev ikke indlæst} other {# filer blev ikke indlæst}}"
    },
    "status": {
      "changed": "Ændret på denne server",
      "conflict": "Konflikt",
      "invalid": "Ugyldig",
      "outside": "Ikke i projektet",
      "pending": "Ikke anvendt endnu"
    },
    "subtitle": "Projektmappen, som denne server kører, og den kode, den har indlæst.",
    "superAdminOnly": "Kun en superadministrator kan se det projekt, som denne server kører.",
    "title": "Projekt",
    "version": "Adminium",
    "widgets": {
      "card": "Dashboardkort",
      "cell": "Tabelcelle",
      "empty": "Ingen widgets. En fil i widgets/ tilføjer en tabelcelle eller et dashboardkort.",
      "title": "Widgets"
    }
  },
  "publicApi": {
    "cancel": "Annuller",
    "close": "Luk",
    "error": "Noget gik galt",
    "keys": {
      "appHint": "Appens kundeflade serverer så selv denne nøgle — rotation kræver ingen ny build.",
      "appLabel": "Tilknyt en hostet app-flade (valgfrit)",
      "appNone": "Ikke tilknyttet",
      "create": "Opret nøgle",
      "emptyBody": "Opret først et scope, og opret så en nøgle til det.",
      "emptyTitle": "Ingen nøgler endnu",
      "formLabel": "Opret en nøgle",
      "nameLabel": "Navn",
      "reveal": "Vis nøgle",
      "revoke": "Tilbagekald",
      "rotate": "Rotér",
      "scopeIsAuthBody": "En nøgle kan nå præcis det, der står i dens scope, og intet andet. Den bruger hverken roller eller tabeltilladelser, og den kan ikke læse noget gennem resten af API’et.",
      "scopeIsAuthTitle": "Scopet er den eneste tilladelse",
      "scopeLabel": "Scope",
      "scopePlaceholder": "Vælg et scope",
      "subtitle": "De ligger i din sides JavaScript, så alle kan læse dem. Sådan skal det være — en nøgle kan aldrig gøre andet end det, dens scope tillader.",
      "title": "Nøgler"
    },
    "notRegistered": {
      "body": "Sæt ADMINIUM_PUBLIC_API_ORIGINS til de præcise origins, der må kalde det, og genstart så. Indtil da serveres disse ruter slet ikke.",
      "title": "Ikke slået til på denne server"
    },
    "origins": {
      "label": "Origins, der må kalde det"
    },
    "scopes": {
      "connectionLabel": "Forbindelses-id",
      "create": "Opret scope",
      "delete": "Slet",
      "deleteConfirm": "Slet scope",
      "deletePrompt": "Skriv scopets navn for at bekræfte",
      "deleteTitle": "Slet dette scope",
      "documentHint": "Kompileres mod dit skema, når du gemmer. Hver eneste kolonne, en kalder kan nå, står her og ingen andre steder. En standardværdi kan være '{'\"$generate\": \"uuid\"'}' eller '{'\"$generate\": \"now\"'}' — serveren udfylder dem ved oprettelse, så en besøgende kan tilføje en række uden at vælge dens id.",
      "documentLabel": "Scope-dokument",
      "emptyBody": "Opret et nedenfor. Det tjekkes mod dit aktuelle skema, før det gemmes.",
      "emptyTitle": "Ingen scopes endnu",
      "formLabel": "Opret et scope",
      "issuesTitle": "Dette scope kunne ikke kompileres",
      "keyCount": "{count, plural, =0 {ingen nøgler} one {# nøgle} other {# nøgler}}",
      "nameLabel": "Navn",
      "subtitle": "Et scope er alt det, en nøgle må nå — tabellerne, de præcise kolonner og et filter, som kalderen kan indsnævre, men aldrig fjerne.",
      "title": "Scopes",
      "deleteBodyKeys": "Et scope med aktive nøgler kan ikke slettes. Tilbagekald først dets nøgler. Nøgler, der allerede er tilbagekaldt eller udløbet, slettes sammen med scopet.",
      "liveKeys": {
        "body": "Sider, der bygger på disse nøgler, ville holde op med at virke. Tilbagekald dem først i nøglelisten, og slet derefter scopet.",
        "title": "Publicerbare nøgler bruger stadig dette scope"
      }
    },
    "status": {
      "heading": "Status"
    },
    "subtitle": "Lad dine egne kunde- eller medarbejdervendte sider læse denne database gennem et scope, du definerer.",
    "title": "Offentligt API",
    "toggle": {
      "hint": "Slår du dette fra, stopper enhver offentlig forespørgsel med det samme. Intet slettes — nøgler, scopes og data bevares alle.",
      "label": "Servér det offentlige API"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "Maskeret",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIK"
    },
    "column": {
      "currency": "Valuta",
      "currencyHelper": "ISO 4217-kode anvendt på beløbsformatering.",
      "enum": "Enum-semantik",
      "enumCategory": "Kategori",
      "enumHelper": "Arbejdsgangs-enums driver statusmærker og tavlekolonner; toner knytter værdierne til den semantiske farvetoneskala.",
      "enumKind": "Enum-art",
      "enumLabelFor": "Etiket for {value}",
      "enumToneAuto": "auto",
      "enumToneFor": "Tone for {value}",
      "enumWorkflow": "Arbejdsgang",
      "labelHelper": "Udledt: {name}",
      "labelOverride": "Visningsetiket",
      "logicalType": "Logisk type",
      "logicalTypeHelper": "Udledt: {type} (fra {dbType}) — kortlagt af adapteren; kan ikke tilsidesættes i v1.",
      "nullable": "kan være NULL",
      "pii": "Maskér som standard",
      "piiHelper": "Maskerede værdier vises slørede; afmaskering kræver tilladelsen data.unmask_pii og logges i auditloggen.",
      "semantic": "Semantisk type",
      "semanticHelper": "Klassifikator: {tag} · {confidence}% tillid · kilde: {source}",
      "semanticInferred": "udledt: {tag}",
      "unclassified": "Endnu ikke klassificeret."
    },
    "diff": {
      "count": "{count} ændringer",
      "one": "1 ændring",
      "regenerate": "Regenerér sider",
      "revertAll": "Fortryd alle",
      "revertOne": "Fortryd {change}",
      "save": "Gem tilsidesættelser",
      "saved": "Tilsidesættelser gemt."
    },
    "empty": {
      "description": "Vælg noget i skematræet for at ommappe dets etiket, type, relationer eller maskering.",
      "title": "Vælg en tabel eller kolonne"
    },
    "inspector": "Inspektør",
    "loadFailed": "Kunne ikke indlæse skemaet for denne forbindelse.",
    "mode": {
      "design": "Design",
      "diagram": "Diagram",
      "remap": "Etiketter og relationer"
    },
    "modeLabel": "Redigeringstilstand",
    "noDesign": {
      "noPrivilege": "Denne forbindelses rolle kan ikke oprette eller ændre tabeller. Giv den skemarettigheder, eller forbind en rolle, der har dem.",
      "readOnlyIntent": "Denne forbindelse blev sat op til skrivebeskyttet analyse. Skift dens formål i Indstillinger for at redigere dens skema.",
      "readOnlyRole": "Denne forbindelse logger på med en skrivebeskyttet rolle, så Adminium kan ikke ændre dens skema.",
      "schemaFile": "Denne forbindelse blev oprettet ud fra en skemafil, så der er ingen database at ændre. Etiketter og relationer virker fortsat."
    },
    "relations": {
      "accept": "Accepter",
      "accepted": "Accepteret",
      "add": "Tilføj virtuel relation",
      "addButton": "Tilføj relation",
      "cardinality": "Kardinalitet",
      "confidence": "udledt · {pct}%",
      "declared": "Deklarerede fremmednøgler",
      "fromColumn": "Fra kolonne",
      "fromPlaceholder": "customer_id",
      "inferred": "Udledte relationer",
      "noColumns": "Ingen matchende kolonne",
      "noTables": "Ingen matchende tabel",
      "noneDeclared": "Ingen deklarerede fremmednøgler berører denne tabel.",
      "noneInferred": "Intet udledt for denne tabel.",
      "overrideBadge": "tilsidesættelse",
      "overrides": "Relationer fra tilsidesættelser (anvendt)",
      "suppress": "Undertryk",
      "suppressed": "Undertrykt",
      "toColumn": "Til kolonne",
      "toTable": "Til tabel"
    },
    "rules": {
      "fill": "Starter som",
      "fillDb": "Databasen udfylder det (en trigger)",
      "fillDefault": "Overlad det til databasen",
      "fillHelp": "Hvad Adminium sætter ind her, når ingen udfylder det.",
      "fillImplicit": "Adminium udfylder dette automatisk.",
      "fillLiteral": "En fast værdi",
      "fillNone": "Intet — lad det stå tomt",
      "fillNow": "Den aktuelle dato og tid",
      "fillText": "Værdien",
      "fillUser": "Den, der er logget ind",
      "fillUuid": "Et nyt unikt id",
      "format": "Format",
      "formatAny": "Hvad som helst",
      "formatEmail": "En e-mailadresse",
      "formatPhone": "Et telefonnummer",
      "formatUrl": "En webadresse",
      "help": "De gælder overalt, hvor en række skrives — formularer, import, automatiseringer og API'et — ikke kun i denne app.",
      "max": "Størst",
      "maxLength": "Længste",
      "min": "Mindst",
      "minLength": "Korteste",
      "onUpdate": "Udfyld det igen ved hver ændring",
      "optionsFromDatabase": "Din database fastlægger de tilladte værdier for denne kolonne. Ret dem i Design.",
      "optionsHelp": "Én pr. linje. Lad feltet stå tomt for at acceptere alt.",
      "required": "Skal udfyldes",
      "requiredAlready": "Din database kræver allerede denne kolonne.",
      "requiredHelp": "Formularen beder om det, og en skrivning uden bliver afvist.",
      "title": "Regler",
      "optionsAnything": "Hvad som helst",
      "optionsInline": "Disse værdier",
      "optionsList": "En liste",
      "optionsListHelp": "Selve listerne redigerer du under Studio → Lister.",
      "optionsListLabel": "Liste",
      "optionsListUnavailable": "Listerne kunne ikke læses.",
      "optionsMissingList": "{key} (ikke på denne server)",
      "optionsPickList": "Vælg en liste…",
      "optionsSource": "Tilladte værdier",
      "optionsSourceHelp": "En liste skrives én gang i Studio og bruges af hver kolonne, der nævner den.",
      "optionsValues": "Værdierne",
      "decided": {
        "title": "Bestemt af Adminium",
        "help": "Adminium udfylder dette ved hver skrivning, og et offentligt endpoint kan aldrig lade en besøgende angive det.",
        "copy": "Kopieret fra {from} i den række, {via} peger på",
        "copyAlways": "altid, uanset hvad skribenten angiver",
        "copyDefault": "medmindre skribenten angiver en værdi",
        "sequence": "Det næste nummer i rækkefølge, fra {start}",
        "code": "En tilfældig kode som {example}",
        "remove": "Fjern denne regel",
        "rollup": "Summen af {sum} over dens rækker i {from}",
        "rollupTimes": "Summen af {sum} × {times} over dens rækker i {from}",
        "stampCreate": "Sættes til {what}, når rækken oprettes",
        "stampChange": "Sættes til {what}, når {column} bliver {values}",
        "stampNow": "tidspunktet",
        "stampUserName": "navnet på den, der gør det",
        "stampUserId": "id’et på den, der gør det",
        "stampByOrigin": "“{public}” fra den offentlige side, “{staff}” fra personalet",
        "rollupWhere": "tæller kun rækker, hvor {column} er {value}",
        "rollupBalance": "og holder {balance} = {of} − {minus} − denne sum",
        "rollupCap": "En ændring, der ville bringe saldoen under nul, afvises.",
        "rollupCapUnless": "En ændring, der ville bringe saldoen under nul, afvises, medmindre {column} er slået til for rækken.",
        "rollupLatest": "{of} fra den nyeste række i {from}, efter {by}",
        "rollupLatestRow": "og gemmer den rækkes nøgle i {row}",
        "stampToday": "datoen",
        "stampClaim": "den indloggede persons {column}",
        "stampAddDays": "{date} plus {days} dage",
        "stampAddDaysColumn": "{date} plus de dage, {column} angiver",
        "stampAddWorkingDays": "{from} plus {days} arbejdsdage",
        "stampHashOf": "et fingeraftryk af rækken",
        "stampFilled": "Sættes til {what}, når {column} udfyldes første gang",
        "sequenceGapless": "Det næste nummer i rækkefølge, uden huller og uden gentagelser",
        "sequenceScope": "tælles for sig for hver {scope}",
        "formula": "Udregnes ud fra {columns} ved hver skrivning",
        "format": "Skrives som {example} ud fra nummeret i {from}",
        "scale": "Afrundet til {places} decimaler",
        "scaleCurrency": "Afrundet til valutaens decimaler",
        "stampByOriginOwn": "“{public}” fra den offentlige side og det, personalet vælger, fra personalet",
        "stampCopy": "værdien af {column}",
        "normalizeEmail": "Gemmes uden mellemrum i enderne og med små bogstaver",
        "normalizeTrim": "Gemmes uden mellemrum i begge ender",
        "states": "Ændres kun ved de skridt, dens regler tillader",
        "statesLock": "rækken er låst, mens den er {states}",
        "priced": "Skrevet af prisreglen for {table}: beregnet ved hver lagring og sat af ingen andre."
      },
      "venueLocal": "Et tidspunkt skrevet her uden tidszone er stedets egen tid.",
      "fillFromCurrency": "Forbindelsens valuta",
      "fillFromSetting": "En indstilling: {setting}",
      "shape": {
        "setBy": "Angivet af {addOn}",
        "confirmTitle": "Slå en regel angivet af {addOn} fra?",
        "numbers": "Numre kan gentage sig eller springes over.",
        "totals": "Totaler bliver det, der tastes ind.",
        "edits": "Sendte fakturaer kan redigeres.",
        "kept": "{addOn} holder op med at udfylde dette.",
        "confirmHelp": "Når du ændrer den, er reglen din: ingen opdatering af appen eller tilføjelsen sætter den tilbage.",
        "keep": "Behold den",
        "switchOff": "Slå den fra"
      },
      "bounds": {
        "notAfter": "Aldrig senere end i dag",
        "notAfterColumn": "Aldrig efter {column}",
        "notAfterDays": "Højst {days} dage efter {column}",
        "notBefore": "Aldrig før {column}",
        "notBeforeNow": "Aldrig før nu, på en ny række"
      }
    },
    "saveFailed": "Lagring mislykkedes: {message}",
    "subtitle": "{tables} tabeller · {applied} tilsidesættelser anvendt",
    "table": {
      "hierarchy": "Hierarki",
      "icon": "Ikon",
      "iconPicker": "Tabelikon",
      "include": "Medtag i den genererede app",
      "includeHelper": "Udeladte tabeller får ingen sider og forsvinder fra navigationen.",
      "kind": "Art",
      "labelHelper": "Udledt: {name}",
      "labelOverride": "Visningsetiket",
      "navGroup": "Navigationsgruppe",
      "navGroupHelper": "Navigationsplaceringen bestemmes af generatoren — en table.navGroup-tilsidesættelse er ikke en del af v1-vokabularet.",
      "polymorphic": "Polymorfe par",
      "role": "Rolle",
      "rows": "Rækkeestimat",
      "selfFk": "Selvreference via {column}",
      "shape": "Tabelform (klassificeret)",
      "shapeHelper": "Klassificeringen genberegnes ved hver introspektion; tilsidesættelser lægges ovenpå og overlever regenerering.",
      "system": "System",
      "unclassified": "Ikke klassificeret"
    },
    "tabs": {
      "details": "Detaljer",
      "relations": "Relationer"
    },
    "title": "Skema",
    "toast": {
      "regenerateFailed": "Regenerering mislykkedes",
      "regenerated": "{created} oprettet · {updated} opdateret · {unchanged} uændret",
      "regeneratedDetail": "Sider, du har redigeret i hånden, bevares — kun sider med en urørt generated_hash blev regenereret på stedet.",
      "saved": "Skema-tilsidesættelser gemt",
      "savedDetail": "Det anvendte skema nedenfor afspejler dine ændringer."
    },
    "tree": {
      "collapse": "Fold tabel sammen",
      "excluded": "Udeladt",
      "expand": "Fold tabel ud",
      "label": "Skema",
      "noMatches": "Ingen tabeller matcher din søgning.",
      "search": "Søg i tabeller og kolonner",
      "searchPlaceholder": "Søg i tabeller…",
      "unsaved": "Ugemt ændring"
    },
    "unavailableBody": "Dette build indeholder endnu ikke ommapnings-editoren. Kør genereringen igen, når den er kommet, for at ommappe etiketter, typer og relationer.",
    "unavailableTitle": "Editor til skema-ommapning ikke tilgængelig"
  },
  "review": {
    "unavailableBody": "Denne build indeholder endnu ikke berigelsens gennemgangsskærm. Den kommer med diff-og-anvend-flowet.",
    "unavailableTitle": "Gennemgangsskærm ikke tilgængelig"
  },
  "settings": {
    "globalDefaultsNav": "Globale standarder",
    "title": "Indstillinger",
    "workspaceSection": "Server"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "Assistentens navn",
        "hint": "Vises på spørgeknappen og i assistentvinduet."
      },
      "rowData": {
        "label": "Lad {name} læse tabelrækker",
        "hint": "Når det er slået til, må {name} sende de rækker, din rolle kan læse, til den konfigurerede udbyder — maskeret, højst 50 pr. forespørgsel og opført under „Læste kilder“. Når det er slået fra, arbejder den kun ud fra dokumenter og skema."
      },
      "save": "Gem",
      "saveFailed": "Assistentindstillingerne kunne ikke gemmes. Prøv igen.",
      "saved": "Assistentindstillinger gemt",
      "subtitle": "Hvad den hedder her, og hvad den må læse.",
      "title": "Assistent"
    },
    "byo": {
      "body": "Studio kan generere en selvstændig prompt ud fra dit skema. Kør den i Claude Code, ChatGPT eller et hvilket som helst værktøj, og indsæt derefter den returnerede JSON tilbage i forbindelsesguiden. Samme validering, samme gennemgang, samme resultat som den direkte vej.",
      "guarantee1": "Prompten indeholder kun dit skema og aggregeret statistik — aldrig rækkedata som standard.",
      "guarantee2": "Ingen legitimationsoplysninger, instans-URL eller identifikatorer er indlejret.",
      "guarantee3": "BYO-kørsler foretager ingen netværkskald.",
      "guaranteeTitle": "Telemetrifri garanti",
      "heading": "Ingen nøgle? Brug dit eget AI-værktøj",
      "headingRecommended": "Brug dit eget AI-værktøj — ingen nøgle nødvendig",
      "promptVersion": "Prompt {version}",
      "recommended": "Anbefalet",
      "schemaVersion": "Skema {version}",
      "subtitle": "Kopiér-indsæt-turen — intet forlader denne maskine."
    },
    "configure": {
      "heading": "Konfigurér {provider}"
    },
    "field": {
      "baseUrl": "Basis-URL",
      "baseUrlHelper": "Endpoint-roden, der leverer /chat/completions.",
      "baseUrlOptional": "Lad stå, medmindre Ollama kører på en anden vært.",
      "key": "API-nøgle",
      "keyMask": "sk-…{last4}",
      "keyOptional": "Valgfri — nogle endpoints kræver ingen nøgle.",
      "keyReplace": "Erstat nøgle",
      "keyStored": "Gemt krypteret. Erstat den for at bruge en anden nøgle.",
      "keyWriteOnly": "Kun skrivning: når den er gemt, vises den aldrig igen.",
      "model": "Model",
      "modelFreeText": "Indtast det præcise model-id, dit endpoint leverer.",
      "modelLive": "Indlæst live fra udbyderen.",
      "modelLoading": "Indlæser…",
      "modelPlaceholder": "Vælg en model…",
      "modelStatic": "En gennemprøvet liste; skriv et brugerdefineret id efter at have gemt for at opdatere den.",
      "noKeyBody": "Ollama kører lokalt, så intet forlader denne maskine.",
      "noKeyRemoteBody": "Dette er en Ollama-cloudmodel: Ollama kører den på sine egne servere, så det, modellen får, forlader denne maskine.",
      "noKeyTitle": "Ingen API-nøgle nødvendig"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "Blokke",
      "colDate": "Dato",
      "colSource": "Kilde",
      "colStatus": "Status",
      "connection": "Forbindelse",
      "directPath": "Direkte",
      "empty": "Ingen berigelseskørsler endnu. Berig et skema fra forbindelsesguiden for at se historik her.",
      "errorBody": "Genindlæs siden for at prøve igen.",
      "errorTitle": "Kunne ikke indlæse kørsler",
      "heading": "Kørselshistorik",
      "noConnections": "Forbind først en database — berigelseskørsler registreres pr. forbindelse.",
      "openReview": "Åbn gennemgang for kørslen fra {date}",
      "subtitle": "Tidligere berigelseskørsler. Åbn en for at gennemgå dens forslag.",
      "tableLabel": "Berigelseskørsler"
    },
    "provider": {
      "active": "Aktiv",
      "anthropic": {
        "desc": "Claude-modeller via Anthropic-API’en.",
        "label": "Anthropic"
      },
      "heading": "AI-udbyder",
      "networkDisabledBody": "Dette Adminium er konfigureret uden udgående internetadgang og kan ikke nå en udbyder-API. Brug kopier-indsæt-turen nedenfor — den kræver hverken nøgle eller netværk.",
      "networkDisabledTitle": "Direkte AI-udbydere er slået fra i denne installation",
      "ollama": {
        "desc": "Modeller kørt gennem din egen Ollama — ingen nøgle.",
        "label": "Ollama (lokal)"
      },
      "openai": {
        "desc": "GPT-modeller via OpenAI-API’en.",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "Ethvert endpoint, der taler OpenAI-formatet — Groq, Together, vLLM, LM Studio.",
        "label": "OpenAI-kompatibel"
      },
      "requiresNetwork": "Kræver internet og en API-nøgle",
      "subtitle": "Vælg, hvordan Adminium når en model til at berige dit skema. Nøgler gemmes krypteret og vises aldrig igen."
    },
    "runStatus": {
      "applied": "Anvendt",
      "awaitingResponse": "Afventer svar",
      "discarded": "Kasseret",
      "draft": "Kladde",
      "failed": "Mislykkedes",
      "partiallyApplied": "Delvist anvendt",
      "running": "Kører",
      "validated": "Valideret"
    },
    "save": "Gem udbyder",
    "saveFailed": "AI-udbyderen kunne ikke gemmes. Prøv igen.",
    "saved": "AI-udbyder gemt",
    "subtitle": "Forbind en model, så Adminium kan foreslå etiketter, grupper, relationer og mere — altid gennemgået som en diff, før noget anvendes.",
    "test": "Test forbindelse",
    "testError": "Testen mislykkedes",
    "testErrorBody": "Kunne ikke nå udbyderen. Tjek nøglen og basis-URL.",
    "testHintDirty": "Gem dine ændringer, før du tester.",
    "testOk": "Forbundet til {model} på {latency} ms",
    "testUnknownModel": "udbyderen",
    "testing": "Kontakter udbyderen…",
    "title": "AI-berigelse",
    "designer": {
      "title": "Adminium Designer",
      "lead": "Lader personer med tilladelsen beskrive en app, som en model skriver ind i dette projekt: tabeller, sider, skærme og, med et ja hver gang, serverkode. Hver tur registreres i revisionsloggen.",
      "local": "Adminium Designer kører på denne maskine (adminium design).",
      "switch": "Adminium Designer på denne server",
      "switchLine": "Det, den bygger, vises for dine medarbejdere som enhver anden app: skærme skrevet af en model kører i deres browsere med det, deres roller må.",
      "notAllowed": "Serverens operatør har ikke tilladt det. De sætter ADMINIUM_DESIGNER=live i serverens miljø.",
      "noProject": "Designeren bygger apps i en projektmappe, og denne server kører uden en.",
      "diskNotKept": "Den blev slået fra: projektmappen kom ikke tilbage efter en genstart, så det, Designeren bygger her, ville gå tabt. Hold mappen på en disk, der bliver.",
      "noBundler": "Projektet har ikke esbuild, som Designeren bygger skærme med. Installer det i projektet: npm install --save-dev esbuild",
      "notWritable": "Der kan ikke skrives til projektmappen.",
      "password": "Din adgangskode, for at slå den til",
      "switchOn": "Slå den til",
      "open": "Åbn Designeren",
      "failed": "Kontakten kunne ikke ændres."
    },
    "assistantTest": {
      "button": "Test {name} med denne model",
      "running": "Beder modellen om at bruge et af {name}s værktøjer…",
      "ok": "Denne model kan køre {name}. {rounds, plural, one {# runde} other {# runder}}, {latency} ms.",
      "format": "Denne model svarer, men ikke på den måde, {name} har brug for. Vælg en anden model.",
      "noTool": "Denne model svarede uden at bruge det værktøj, den fik. {name} ville gætte i stedet for at læse dine data. Vælg en anden model.",
      "wrongValue": "Denne model brugte værktøjet og meldte så noget andet. Vælg en anden model.",
      "provider": "Modellen svarede ikke: {message}",
      "error": "Testen kunne ikke køres. Prøv igen.",
      "unreachable": "Intet svarer på modellens adresse. Tjek, at den kører. ({message})",
      "noModel": "Modellen findes ikke: udbyderen har den ikke. Vælg en anden model. ({message})"
    },
    "allowance": {
      "title": "Daglig kvote",
      "subtitle": "Hvor meget én person må bruge af {name} på en dag.",
      "field": "Tokens, en person må bruge på en dag",
      "hint": "0 betyder ingen grænse. En dag tælles i UTC, så den starter igen for alle i samme øjeblik: kl. {time} din tid.",
      "save": "Gem",
      "saved": "Kvoten er gemt",
      "saveFailed": "Kvoten kunne ikke gemmes. Prøv igen.",
      "today": "I dag",
      "person": "Person",
      "questions": "Spørgsmål",
      "tokens": "Tokens",
      "empty": "Ingen har brugt {name} i dag.",
      "atLimit": "Ved grænsen",
      "roles": "Roller, der må bruge {name}",
      "rolesHint": "Angives i hver rolles tilladelser.",
      "rolesNone": "Kun Super Admin må bruge {name}."
    },
    "abilities": {
      "title": "Hvad {name} må gøre",
      "onlyRead": "{name} kan kun læse.",
      "can": "{name} kan {list}.",
      "cannot": "Ikke muligt: {list}.",
      "verb": {
        "read": "læse",
        "create": "oprette",
        "change": "ændre",
        "send": "sende",
        "delete": "slette"
      },
      "create": "Opret",
      "createWhat": "Tilføj en række, eller gem en ny skabelon, rapport eller regel. Du bekræfter hver enkelt.",
      "change": "Ændr",
      "changeWhat": "Rediger en række eller et gemt dokument. Du bekræfter hver enkelt.",
      "send": "Send",
      "sendWhat": "Send en eksisterende e-mailskabelon til personer på denne server. Du bekræfter hver enkelt.",
      "delete": "Slet",
      "deleteWhat": "Fjern en række eller et dokument. Du bekræfter hver enkelt.",
      "rows": "Rækker i én bekræftelse",
      "rowsHint": "1 til {max}",
      "staffAddresses": "På dine apps’ personaleadresser",
      "staffAddressesWhat": "Vis knappen til {name} på en apps egne personaleskærme for de personer, hvis rolle må bruge {name}. En kundeside har den aldrig.",
      "save": "Gem",
      "saveFailed": "Det kunne ikke gemmes. Prøv igen.",
      "never": "{name} ændrer aldrig tilladelser, personer, forbindelser, databasens struktur eller disse indstillinger."
    },
    "voice": {
      "title": "Stemme",
      "speak": "Tal til {name}",
      "speakProvider": "Det, en person siger, sendes til din AI-udbyder for at blive skrevet ned. Intet gemmes.",
      "speakBrowser": "Din AI-udbyder skriver ikke tale ned, så hver persons egen browser gør det, hvor den kan. Intet gemmes.",
      "minutes": "Minutter, en person må diktere om dagen",
      "minutesHint": "0 betyder ingen grænse",
      "save": "Gem",
      "saveFailed": "Det kunne ikke gemmes. Prøv igen.",
      "aloud": "{name} læser sine svar højt",
      "aloudWhat": "Bruger browserens egne stemmer. Hver person slår det til for sig selv."
    },
    "pictures": {
      "saveFailed": "Det kunne ikke gemmes. Prøv igen.",
      "perDay": "Billeder, en person må lave om dagen",
      "perDayAll": "Billeder, alle tilsammen må lave om dagen",
      "perTurn": "Billeder, én tur i Designer-chatten må lave",
      "title": "Billeder lavet med AI",
      "what": "Hvert billede, Designeren laver, betales af kontoen for den nøgle, det laves med. Tjenesten vælges i Designerens billeddialog.",
      "zero": "0 slår billeder fra",
      "save": "Gem"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "Gennemse, installer og forbind tilføjelser — ekstra blokke, datapakker og integrationer — eller upload selv en.",
      "cta": "Åbn tilføjelser",
      "heading": "Tilføjelser"
    },
    "aiCard": {
      "body": "Konfigurér en AI-udbyder (eller kopiér-indsæt-turen) for at berige etiketter, grupper og relationer.",
      "cta": "Åbn AI-indstillinger",
      "heading": "AI-berigelse"
    },
    "apiCard": {
      "api": {
        "helper": "Server de endpoints, dine nøgler er begrænset til. Slået fra holder alle nøgler op med at virke med det samme; intet slettes.",
        "label": "Offentligt API"
      },
      "docs": {
        "helper": "En offentlig side på /api-docs, der viser alle, som kan nå denne server, de endpoints, dine aktive nøgler kan kalde — også dem på medarbejderniveau — med deres stier, metoder og kolonnenavne. Den viser ingen data og ingen nøgler.",
        "label": "Side med API-dokumentation"
      },
      "failed": "Kontakten blev ikke ændret. Prøv igen.",
      "heading": "Offentligt API",
      "notRegistered": {
        "body": "Sæt ADMINIUM_PUBLIC_API_ORIGINS, og genstart. Indtil da ændrer disse kontakter ingenting.",
        "title": "Ikke slået til på denne server"
      }
    },
    "danger": {
      "deleteCta": "Slet forbindelse",
      "deleteDesc": "Sletter forbindelsen og de genererede sider. Din database røres ikke. Kan ikke fortrydes.",
      "empty": "Intet at slette — ingen forbindelser endnu.",
      "heading": "Farezone",
      "subtitle": "Uigenkaldelige handlinger."
    },
    "defaultsCard": {
      "body": "Tema, accentfarve, tæthed og sprog for hele serveren findes under globale standarder.",
      "cta": "Åbn globale standarder",
      "heading": "Standarder for udseende og sprog"
    },
    "email": {
      "attachmentCap": {
        "error": "Mellem {min, number} og {max, number} MB.",
        "helper": "Det meste, én besked må indeholde af vedhæftninger.",
        "label": "Grænse for vedhæftninger (MB)"
      },
      "from": {
        "error": "Indtast en e-mailadresse.",
        "helper": "Kun adressen, eller et visningsnavn foran den.",
        "label": "Afsenderadresse"
      },
      "heading": "E-mail (SMTP)",
      "host": {
        "error": "Kun et værtsnavn eller en IP-adresse — uden skema, port eller loginoplysninger.",
        "label": "SMTP-vært"
      },
      "linkOrigin": {
        "error": "Angiv en adresse som https://admin.example.com uden sti.",
        "helper": "Links til nulstilling af adgangskode og invitationer åbner denne adresse. Hvis den er tom, udfylder Adminium den fra den næste administrator, der logger ind eller gemmer en ændring, medmindre vedkommende bruger localhost.",
        "label": "Adresse i e-maillinks",
        "operator": "Serverens operatør har angivet denne adresse. Links til nulstilling af adgangskode og invitationer åbner altid den."
      },
      "pass": {
        "error": "Dette brugernavn kræver en adgangskode.",
        "helper": "Gemmes krypteret og vises aldrig igen. Lad feltet stå tomt for at beholde den nuværende.",
        "label": "Adgangskode"
      },
      "port": {
        "error": "Mellem {min, number} og {max, number}.",
        "label": "Port"
      },
      "remove": "Fjern mailserver",
      "review": {
        "password": "Erstattet",
        "removed": "Fjernet"
      },
      "secure": {
        "helper": "Til på port 465. Fra starter i klartekst og skifter med STARTTLS, som port 587 forventer.",
        "label": "Implicit TLS"
      },
      "senders": {
        "add": "Tilføj afsender",
        "address": "Adresse",
        "error": "Indtast en e-mailadresse.",
        "heading": "Afsendere",
        "helper": "Adresser, en e-mail må sendes fra. SMTP-afsenderadressen er altid tilgængelig.",
        "implicit": "SMTP-afsenderadresse",
        "name": "Visningsnavn",
        "remove": "Fjern afsender",
        "review": "Afsendere"
      },
      "unconfigured": "Der er ikke opsat nogen mailserver, så Adminium kan ikke sende nulstilling af adgangskode, invitationer eller planlagte rapporter.",
      "user": {
        "helper": "Lad feltet stå tomt, hvis relayet ikke kræver login.",
        "label": "Brugernavn"
      },
      "relay": {
        "title": "E-mails sendes via operatørens mailtjeneste",
        "from": "Afsenderadresse",
        "fromLine": "{from}, svar går til {replyTo}",
        "noRelay": "Operatøren har ikke sat en mailtjeneste op til denne installation, så der sendes ingen e-mails.",
        "use": "Brug i dag",
        "useLine": "{today, number} af {perDay, number} e-mails i dag · {hour, number} af {perHour, number} denne time",
        "people": "{people, number} af {max, number} personer skrevet til i dag",
        "dayBar": "E-mails i dag",
        "hourBar": "E-mails denne time",
        "limitDay": "Den daglige e-mailgrænse er nået. {count, plural, one {# e-mail venter og sendes i morgen.} other {# e-mails venter og sendes i morgen.}}",
        "limitDayOnly": "Den daglige e-mailgrænse er nået.",
        "limitHour": "Timegrænsen for e-mails er nået. {count, plural, one {# e-mail venter og sendes kl. {time}.} other {# e-mails venter og sendes fra kl. {time}.}}",
        "limitHourOnly": "Timegrænsen for e-mails er nået.",
        "limitPeople": "Dagens grænse på {max, number} personer er nået. E-mails til nye personer venter til i morgen.",
        "limitBounces": "E-mail er sat på pause til i morgen: for mange e-mails kom retur eller blev meldt som spam i dag.",
        "waiting": "{count, plural, one {# e-mail venter og sendes kl. {time}.} other {# e-mails venter; den første sendes kl. {time}.}}",
        "open": "Åbn udbakken",
        "outboxTitle": "Ventende e-mails",
        "outboxHelp": "De sendes af sig selv, når e-mailgrænserne tillader det. Intet her kan ændres.",
        "to": "Til",
        "subject": "Emne",
        "queued": "Sat i kø",
        "goesOut": "Sendes",
        "empty": "Ingen e-mails venter.",
        "failed": "De ventende e-mails kunne ikke indlæses.",
        "close": "Luk",
        "operatorTitle": "E-mail sendes indtil videre gennem operatørens mailtjeneste",
        "operatorUseLine": "{today, number} af {perDay, number} e-mails i dag",
        "operatorOwn": "Nulstilling af adgangskode, invitationer og andre konto-e-mails tælles ikke med. Tilføj din egen mailserver nedenfor, så går al e-mail gennem den uden en daglig grænse."
      },
      "microsoft": {
        "title": "Microsoft 365 ændrer login med adgangskode til mail",
        "body": "Denne server logger på Microsoft 365 med en adgangskode for at sende mail. Microsoft planlægger at slå det fra som standard i slutningen af december 2026 og har endnu ikke oplyst den præcise dag. Når det er slået fra, holder Adminium op med at sende mail, også nulstilling af adgangskoder og kvitteringer.",
        "options": "Det kan du gøre i dag: Din Microsoft 365-administrator kan indtil videre lade SMTP AUTH være slået til for denne postkasse, eller du kan skifte til en anden mailrelay i felterne nedenfor. Microsoft oplyser, at en endelig dato for fjernelsen bliver annonceret i andet halvår af 2027.",
        "guide": "Sådan forbereder du dig"
      }
    },
    "identity": {
      "appName": {
        "error": "Angiv et navn på højst 60 tegn.",
        "helper": "Vises i sidepanelet, browsertitlen og e-mails.",
        "label": "Applikationsnavn"
      },
      "heading": "Serverens identitet",
      "logo": {
        "badType": "Vælg et PNG-, JPEG-, WebP-, GIF- eller SVG-billede.",
        "drop": "Slip et billede her",
        "helper": "PNG, JPEG, WebP, GIF eller SVG på op til 1 MB. Erstatter det indbyggede mærke overalt.",
        "label": "Logo",
        "remove": "Fjern",
        "removed": "Logo fjernet",
        "replace": "Erstat logo",
        "tooLarge": "Billedet er større end 1 MB.",
        "undo": "Fortryd",
        "upload": "Upload logo",
        "uploaded": "Logo opdateret"
      },
      "showVersion": {
        "helper": "Buildnummeret ved siden af logoet. Slået fra skjuler, hvilken version du kører.",
        "label": "Version i sidepanelet"
      }
    },
    "pagesCard": {
      "body": "Tilføj, rediger og slet sider, skift hvad hver enkelt viser, og omarranger sidepanelet.",
      "cta": "Administrer sider",
      "heading": "Sider"
    },
    "projectCard": {
      "body": "Projektmappen, som denne server kører: dens hooks, handlinger og sidefiler.",
      "cta": "Åbn projekt",
      "heading": "Projekt"
    },
    "publicApiCard": {
      "body": "Opret endpoints og de nøgler, der må kalde dem.",
      "cta": "Åbn API-nøgler",
      "heading": "API-nøgler"
    },
    "review": {
      "cancel": "Annuller",
      "change": "{before} → {after}",
      "close": "Luk",
      "confirm": "Gem ændringer",
      "hidden": "Skjult",
      "off": "Fra",
      "on": "Til",
      "shown": "Vist",
      "subtitle": "Gennemgå dine ændringer, før du gemmer.",
      "title": "Gem serverindstillinger"
    },
    "save": "Gem ændringer",
    "saveFailed": "Serverindstillingerne kunne ikke gemmes. Prøv igen.",
    "saved": "Serverindstillinger opdateret",
    "security": {
      "allowSignup": {
        "desc": "Alle kan oprette en konto — slået fra er serveren kun på invitation.",
        "label": "Tillad selvregistrering"
      },
      "heading": "Sikkerhed",
      "passwordMin": {
        "error": "Mellem {min, number} og {max, number} tegn.",
        "label": "Minimal adgangskodelængde"
      },
      "require2fa": {
        "desc": "Alle medlemmer skal aktivere 2FA for at logge ind.",
        "label": "Kræv tofaktorgodkendelse",
        "note": "Vejledende, ikke en spærring: medlemmer uden 2FA sendes til opsætningen og kan ikke slå den fra igen, men deres login blokeres aldrig, og API-nøgler er ikke omfattet."
      },
      "sessionTtl": {
        "error": "Mellem {min, number} og {max, number} timer.",
        "label": "Sessionslevetid (timer)"
      }
    },
    "storageCard": {
      "body": "Vælg hvor uploadede filer, eksporter og andre gemte bytes bor — denne server, en bucket eller din egen server.",
      "cta": "Åbn lagring",
      "heading": "Lagring"
    },
    "subtitle": "Identitet, sikkerhed og destruktive handlinger for denne server.",
    "superAdminOnly": "Kun en superadmin kan ændre serverens identitet og sikkerhedsindstillinger.",
    "superAdminOnlyTitle": "Superadmin påkrævet",
    "title": "Serverindstillinger",
    "translationsCard": {
      "body": "Omformulér hvad som helst i Adminium, vælg hvilke sprog folk kan vælge, og tilføj dine egne.",
      "cta": "Åbn oversættelser",
      "heading": "Sprog og oversættelser"
    },
    "listsCard": {
      "body": "De svar, en kolonne accepterer — lande, stadier, afdelinger — navngivet én gang og brugt overalt.",
      "cta": "Åbn lister",
      "heading": "Lister"
    },
    "documentsCard": {
      "heading": "Dokumenttilknytninger",
      "body": "Angiv, hvilken tabel en faktura, en kvittering eller en kontooversigt oprettes fra, hvad der udløser den, og hvem den sendes til pr. e-mail.",
      "cta": "Åbn dokumenttilknytninger"
    },
    "mapsCard": {
      "heading": "Kort",
      "body": "Om kort vises, hvilke servere der spørges, og hvad hver af dem får at vide.",
      "cta": "Åbn kort"
    },
    "paymentsCard": {
      "heading": "Betalinger",
      "body": "Lad kunderne betale det, de skylder: betalingslinks, en betalingsside, Stripe og PayPal og manuelle betalingsmåder.",
      "cta": "Åbn betalinger"
    },
    "localDatabases": {
      "heading": "Forbindelser",
      "subtitle": "Databaser, som denne installation læser og skriver.",
      "label": "Tillad databaser på denne server",
      "help": "Lader forbindelser nå databaser, der kører på denne samme server, f.eks. {example}. Kun til databaser, du selv har sat op her.",
      "alwaysHere": "Denne server når allerede databaser på denne maskine, så kontakten ændrer intet her.",
      "lockedHosts": "Operatøren tillader kun disse værter:",
      "lockedNone": "Operatøren tillader ingen databaser på denne server.",
      "turnedOn": "Slået til af {name}, {date}",
      "password": "Din adgangskode, for at slå den til",
      "switchOn": "Slå den til",
      "wrongPassword": "Det er ikke din adgangskode.",
      "lockedRefused": "Serverens operatør har låst dette.",
      "failed": "Kontakten kunne ikke ændres. Prøv igen."
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://bruger:kodeord@vaert:5432/database — mysql:// og sqlite: virker også.",
      "incomplete": "Tilføj vært og database, f.eks. postgres://user@host:5432/db",
      "invalidScheme": "Ukendt skema — forventede postgres://, mysql://, mariadb:// eller sqlite:",
      "label": "Forbindelsesstreng",
      "quickFill": "Hurtig udfyldning:"
    },
    "engine": {
      "label": "Databasemotor",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "Database",
      "host": "Vært",
      "password": "Adgangskode",
      "port": "Port",
      "preview": "Forhåndsvisning af forbindelsesstreng:",
      "ssl": "SSL-tilstand",
      "user": "Bruger"
    },
    "file": {
      "columns": "kolonner",
      "detectedAs": "Registreret: {format}",
      "dropHint": "SQL DDL / pg_dump, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django-modeller, Adminium JSON",
      "dropTitle": "Slip din skemafil her, eller gennemse",
      "errorTitle": "Kunne ikke fortolke filen",
      "moreWarnings": "+{count} flere advarsler — den fulde liste vises i analysetrinnet.",
      "parseFailed": "Vi kunne ikke fortolke den fil. Hvis auto-genkendelsen gættede forkert, så vælg formatet eksplicit og prøv igen.",
      "parsing": "Læser den uploadede skemafil…",
      "pitch": "Ingen databaseforbindelse påkrævet — vi fortolker din skemafil og bygger de samme dashboards.",
      "requestFailed": "Upload mislykkedes — tjek din forbindelse og prøv igen.",
      "tables": "tabeller",
      "unsupported": "Formatet blev ikke genkendt — SQL DDL, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django-modeller og Adminium JSON understøttes. Vælg ét eksplicit og prøv igen.",
      "warnings": "advarsler"
    },
    "format": {
      "auto": "Registrér automatisk",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "Lad automatisk registrering være slået til, medmindre den tager fejl.",
      "json": "Adminium JSON",
      "label": "Skemaformat",
      "prisma": "Prisma-skema",
      "rails": "Rails schema.rb",
      "sequelize": "Sequelize-modeller",
      "sql": "SQL DDL / pg_dump",
      "typeorm": "TypeORM-entiteter"
    },
    "mode": {
      "dsn": "Forbindelsesstreng",
      "fields": "Enkelte felter",
      "file": "Skemafil"
    },
    "modeLabel": "Kildeinputtilstand",
    "name": "Forbindelsesnavn",
    "namePlaceholder": "Produktions-Postgres",
    "readOnlyRole": {
      "body": "Under opsætningen læser Adminium kun skemametadata — aldrig dine rækker. Vi anbefaler en dedikeret bruger med kun SELECT-rettigheder; hvor Adminium gemmer sine egne tabeller, bestemmer du i trinnet om metadatalagring.",
      "title": "Brug en skrivebeskyttet rolle"
    },
    "sqlite": {
      "file": "Sti til databasefil",
      "helper": "SQLite er en fil, ikke en server — angiv den absolutte sti på den maskine, der kører Adminium."
    },
    "subtitle": "Peg Adminium mod en database, så genererer vi et admin-dashboard ud fra dens skema.",
    "title": "Forbind din database"
  },
  "storage": {
    "actionFailed": "Det virkede ikke",
    "add": "Tilføj en destination",
    "availableOnDisk": "{size} tilgængelig på denne disk",
    "default": "Standard",
    "defaultBlockedByDisabled": "En destination, der er slået fra, kan ikke være standard. Slå den til først.",
    "delete": {
      "blockedBody": "{name} indeholder stadig {count, plural, one {# fil} other {# filer}}. Flyt først indholdet til en anden destination, og slet så denne.",
      "blockedTitle": "Denne destination indeholder stadig filer",
      "body": "Adminium glemmer {name} og dens loginoplysninger. Intet af det, der er gemt i den, røres — selve bucketen eller serveren er din, og filer, der stadig er registreret på den, afviser sletningen.",
      "confirm": "Slet destination",
      "title": "Slet denne destination"
    },
    "deleteButton": "Slet",
    "disable": "Slå fra",
    "disabled": "Slået fra",
    "driver": {
      "local": "En sti på denne maskine",
      "s3": "S3-kompatibel bucket",
      "webdav": "WebDAV-server"
    },
    "edit": "Rediger",
    "editor": {
      "createTitle": "Tilføj en destination",
      "editTitle": "Rediger destination",
      "subtitle": "Adminium læser og skriver gennem denne destination på dine vegne; det er infrastruktur, du selv styrer."
    },
    "enable": "Slå til",
    "field": {
      "accessKeyId": "Adgangsnøgle-id",
      "bucket": "Bucket",
      "driver": "Type",
      "driverLocked": "Ændrer du typen på en destination, der allerede indeholder filer, kan de filer ikke længere nås.",
      "endpoint": "Endpoint",
      "endpointDerived": "Lad feltet stå tomt for AWS selv — endpointet følger af regionen.",
      "name": "Navn",
      "namePlaceholder": "Bucket til uploads",
      "password": "Adgangskode",
      "pathStyle": "Stibaseret adressering",
      "pathStyleToggle": "Adressér bucketen som en sti frem for et værtsnavn",
      "prefix": "Præfiks",
      "prefixHelper": "En mappe inde i destinationen. To destinationer på samme bucket, der kun adskiller sig her, deler bucketen uden at dele navnerum.",
      "preset": "Udbyder",
      "presetHelper": "Udfylder endpoint, region og adresseringsform. Alt, hvad udbyderen ikke kan vide om din konto, står tomt, så du selv kan skrive det.",
      "publicBaseUrl": "Offentlig basis-URL",
      "publicBaseUrlHelper": "Valgfri. Hvor disse objekter kan læses uden Adminium — et CDN foran en offentlig bucket. Bruges kun, når en kolonne gemmer et link.",
      "region": "Region",
      "root": "Mappe",
      "rootHelper": "En absolut sti, som denne server kan skrive til — et monteret drev eller et netværksdrev. Ikke standardmappen, som allerede er den første i listen.",
      "secretAccessKey": "Hemmelig adgangsnøgle",
      "secretKept": "Der er gemt en nøgle. Lad begge felter stå tomme for at beholde den; udfyld begge for at erstatte den.",
      "url": "Samlings-URL",
      "urlHelper": "Den samling, Adminium skriver i, sådan som din server offentliggør den.",
      "username": "Brugernavn"
    },
    "fileCount": "{count, plural, one {# fil} other {# filer}}",
    "kind": {
      "archive": "Arkiverede batches fra auditloggen",
      "branding": "Serverens logo",
      "export": "Filer fra dataeksporter",
      "import": "Uploadede CSV-filer og deres fejlrapporter",
      "schema": "Importerede skemafiler",
      "upload": "Filer, der opbevares med poster"
    },
    "list": {
      "subtitle": "Nye filer havner i standarddestinationen. Eksisterende filer bliver, hvor de er, indtil du flytter dem.",
      "title": "Destinationer"
    },
    "loadFailed": {
      "forbidden": "At ændre hvor filer gemmes kræver tilladelsen “Administrer lagring”. Bed en administrator om at give den til en af dine roller.",
      "title": "Destinationerne kunne ikke indlæses"
    },
    "localDisk": "Denne servers disk",
    "move": {
      "from": "Fra",
      "kinds": "Begræns til",
      "kindsHelp": "Lad alt være uafkrydset for at flytte dem alle. Uploads er de filer, folk vedhæfter; resten er artefakter, Adminium selv har lavet.",
      "open": "Flyt filer…",
      "start": "Start flytningen",
      "startedBody": "Den kører i baggrunden som job {jobId} og fortsætter, selvom du forlader siden. Tallene nedenfor ændrer sig, efterhånden som filerne ankommer — genindlæs for at se dem.",
      "startedTitle": "Flytningen er gået i gang",
      "subtitle": "Kopierer hver fil fra én destination til en anden og glemmer så den gamle kopi. Downloads virker hele vejen igennem.",
      "title": "Flyt filer",
      "to": "Til"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO eller en anden S3-kompatibel server",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "Gem destination",
    "secret": {
      "partialBody": "Udfyld begge felter for at erstatte de gemte loginoplysninger, eller ryd begge for at beholde dem. Gemmer du kun det ene, bliver de gamle stiltiende stående.",
      "partialTitle": "Halve loginoplysninger duer ikke"
    },
    "setDefault": "Gør til standard",
    "status": {
      "error": "Kan ikke nås",
      "ok": "Kan nås",
      "untested": "Ikke testet"
    },
    "subtitle": "Hvor denne instans opbevarer uploadede filer, eksporter og andre gemte bytes.",
    "test": {
      "button": "Test",
      "failed": "Denne destination kunne ikke nås",
      "ok": "Nået på {ms} ms",
      "unreachable": "Testen kunne ikke køres"
    },
    "title": "Lagring",
    "usedBytes": "{size} brugt"
  },
  "tables": {
    "emptyBody": "Denne database har endnu ingen tabeller. Du kan stadig fortsætte — når du har oprettet tabeller, kan du hente dem ind med \"Introspicer igen\" på denne forbindelse.",
    "emptyFileBody": "Denne skemafil definerer ingen tabeller. Gå tilbage og upload en anden fil, eller fortsæt alligevel.",
    "emptyFilter": "Ingen tabeller matcher dit filter.",
    "emptyTitle": "Ingen tabeller fundet",
    "highVolume": "stor volumen",
    "highVolumeNote": "Tabeller med over 100.000 rækker starter fravalgt — driftstabeller hører sjældent hjemme i et dashboard.",
    "importNoCounts": "Skemafiler indeholder ingen rækkeantal — kolonnen viser —, indtil en live database er forbundet.",
    "joinHidden": "{count} join-/systemtabeller er skjult på forhånd — de driver stadig mange-til-mange-relationer.",
    "listLabel": "Tabeller der kan medtages",
    "pii": "PII",
    "search": "Filtrér tabeller…",
    "subtitle": "Vælg hvilke der skal med. Du kan altid ændre det.",
    "title": "Vælg dine tabeller"
  },
  "test": {
    "errorTitle": "Forbindelsen mislykkedes",
    "hint": {
      "auth": "Godkendelse mislykkedes — tjek brugernavn og adgangskode i din DSN.",
      "hostUnreachable": "Vært utilgængelig — tjek værtsnavn og port, og at databasen accepterer forbindelser fra denne maskine (tilføj vores IP'er til tilladelseslisten).",
      "metaPlacement": "Denne kilde kan ikke huse Adminiums metatabeller — fortsæt med en separat metadatabase.",
      "permission": "Rollen fik forbindelse, men mangler skema-læserettigheder — giv USAGE på skemaet til din introspektionsrolle.",
      "timeout": "Databasen svarede ikke i tide — tjek netværkssti og belastning, og prøv igen.",
      "tls": "TLS-forhandling mislykkedes — prøv sslmode=require, eller upload det CA-certifikat din server forventer.",
      "unknown": "Forbindelsen mislykkedes — kontrollér DSN'en og prøv igen."
    },
    "log": {
      "connectFailed": "Forbindelsen mislykkedes.",
      "connected": "Forbundet ({latency} ms) · skrivebeskyttet introspektion",
      "connecting": "Etablerer sikker forbindelse…",
      "detected": "Registrerede {tables} tabeller · {columns} kolonner",
      "found": "Fandt {tables} tabeller · {columns} kolonner",
      "jobFailed": "Introspektion mislykkedes.",
      "mapping": "Kortlægger kolonnetyper → inputwidgets",
      "moreWarnings": "+{count} flere parser-advarsler",
      "networkFailed": "Anmodningen mislykkedes — tjek din forbindelse og prøv igen.",
      "parsingFile": "Fortolker {file}…",
      "piiDone": "PII-scanning fuldført — {count} kolonner maskeret som standard",
      "piiDoneUnknown": "PII-scanning fuldført",
      "piiScan": "Scanner efter PII-kolonner…",
      "readingFile": "Læser den uploadede skemafil…",
      "readingSchema": "Læser skema: public",
      "ready": "Klar",
      "relations": "Registrerer relationer…",
      "handoff": "Forbundet via Supabase · skemaet læses kun"
    },
    "logLabel": "Introspektionslog",
    "retry": "Prøv igen",
    "subtitle": "Introspekterer tabeller, kolonner og relationer. Det tager et par sekunder.",
    "title": "Analyserer dit skema",
    "trust": "Vi læser kun dit skema og dine data. Intet ændres."
  },
  "title": "Studio",
  "wizard": {
    "back": "Tilbage",
    "bridgeAppliedBody": "Overdraget fra adminium.dev af din browser — den gik direkte til denne maskine og blev aldrig uploadet. Tjek den nedenfor, og fortsæt.",
    "bridgeAppliedTitle": "Forbindelsesstreng modtaget",
    "bridgeFailedBody": "Den er allerede brugt eller udløbet. Indsæt i stedet din forbindelsesstreng nedenfor.",
    "bridgeFailedTitle": "Denne overdragelse kunne ikke bruges",
    "continue": "Fortsæt",
    "persistFailed": "Dit tabelvalg kunne ikke gemmes — prøv igen.",
    "persistFailedTitle": "Kunne ikke gemme",
    "progress": "Opsætningsforløb",
    "startOver": {
      "action": "Start forfra",
      "body": "Alt det indtastede ryddes, og guiden vender tilbage til første trin.",
      "bodyCreated": "Alt det indtastede ryddes, og guiden vender tilbage til første trin. Den forbindelse, Adminium allerede har oprettet, slettes ikke — den bliver i Dataforbindelser.",
      "confirm": "Start forfra",
      "keep": "Fortsæt",
      "title": "Start guiden forfra?"
    },
    "step": {
      "enrich": "Berig",
      "generate": "Generér",
      "intent": "Formål",
      "meta": "Metalagring",
      "source": "Kilde",
      "tables": "Tabeller",
      "test": "Analysér",
      "finish": "Afslut"
    },
    "title": "Ny forbindelse"
  },
  "lists": {
    "addValue": "Tilføj værdi",
    "andMore": "og {count} mere",
    "builtin": "Indbygget",
    "builtinCount": "{count} værdier",
    "builtinSubtitle": "En liste, Adminium leverer. Den er den samme på alle servere, og navnene vises på hver enkelt persons eget sprog.",
    "cancel": "Annuller",
    "close": "Luk",
    "copiedFrom": "en kopi af {key}",
    "copyTitle": "En kopi af {name}",
    "create": "Opret liste",
    "delete": "Slet",
    "deleteBody": "Listen forsvinder. De værdier, der allerede er gemt i dine rækker, bliver præcis som de er — en liste siger, hvad en formular tilbyder, ikke hvad en kolonne indeholder.",
    "deleteTitle": "Slet {name}?",
    "edit": "Rediger",
    "editSubtitle": "De svar, en kolonne med denne liste accepterer, i den rækkefølge en formular tilbyder dem.",
    "editTitle": "Rediger {name}",
    "emptyBody": "En liste er de svar, en kolonne accepterer.",
    "emptyTitle": "Ingen lister endnu",
    "errorUnknown": "Det virkede ikke. Prøv igen.",
    "inUseBody": "Fjern den først fra {columns}.",
    "inUseNone": "Fjern den først fra de kolonner, der bruger den.",
    "inUseTitle": "{name} bruges af en kolonne",
    "issueBlank": "En af værdierne er tom. Udfyld den, eller fjern rækken.",
    "issueDuplicate": "“{value}” står to gange på listen.",
    "issueEmpty": "En liste skal have mindst én værdi.",
    "issueName": "Giv listen et navn.",
    "key": "Nøgle",
    "keyFixed": "Regler kalder denne liste",
    "keyHelper": "Det navn, regler og projektfiler bruger om denne liste. Det kan ikke ændres senere.",
    "labelAt": "Etiket {n}",
    "labelPlaceholder": "Det, folk læser",
    "makeCopy": "Lav en kopi, jeg kan redigere",
    "moveDown": "Flyt {value} ned",
    "moveUp": "Flyt {value} op",
    "name": "Navn",
    "namePlaceholder": "Afdelinger",
    "new": "Ny liste",
    "removeValue": "Fjern {value}",
    "save": "Gem ændringer",
    "storeLabel": "Gem etiketten i stedet",
    "storeLabelHelp": "En kopi gemmer koden, f.eks. DE. “Gem etiketten i stedet” gemmer det, den hedder her, f.eks. Tyskland — på denne servers sprog, fra nu af.",
    "subtitle": "De svar, en kolonne accepterer — navngivet én gang og brugt overalt.",
    "title": "Lister",
    "valueAt": "Værdi {n}",
    "valueCount": "{count} værdier",
    "values": "Værdier",
    "view": "Se"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "Kopiér den nu — du kan ikke se den igen. Begrænset til {summary}.",
      "bodyRevealable": "Kopiér den nu — du kan vise den igen fra listen nedenfor. Begrænset til {summary}.",
      "copied": "Kopieret",
      "copy": "Kopiér",
      "titleNamed": "{name} er oprettet"
    },
    "builder": {
      "auth": {
        "anon": "Anon",
        "authenticated": "Godkendt",
        "label": "Krav til godkendelse",
        "service": "Servicerolle"
      },
      "cancel": "Annuller",
      "columns": {
        "all": "Alle",
        "label": "Eksponerede kolonner",
        "none": "Ingen"
      },
      "create": "Opret endpoint",
      "delete": "Slet endpoint",
      "deleteRefused": "{count, plural, one {# nøgle bruger} other {# nøgler bruger}} stadig dette endpoint: {names}.",
      "filters": {
        "add": "Tilføj",
        "empty": "Ingen filtre — alle rækker i kilden kan nås.",
        "label": "Standardfiltre",
        "remove": "Fjern filter",
        "value": "værdi"
      },
      "footer": {
        "applyFirst": "Anvend eller fortryd den redigerede definition først."
      },
      "methodUnsupported": "Denne kilde kan ikke understøtte {method}: den har ingen primærnøgle.",
      "methods": "Metoder",
      "op": {
        "between": "mellem",
        "eq": "er lig med",
        "gt": "større end",
        "gte": "mindst",
        "ilike": "indeholder (uanset store/små bogstaver)",
        "in": "i listen",
        "is_null": "er tom",
        "like": "indeholder",
        "lt": "mindre end",
        "lte": "højst",
        "neq": "er ikke lig med",
        "not_null": "er ikke tom",
        "today": "er i dag",
        "fromToday": "fra i dag"
      },
      "paging": {
        "asc": "Stigende",
        "defaultLimit": "Standardgrænse",
        "desc": "Faldende",
        "label": "Sideinddeling og sortering",
        "maxLimit": "Maks. grænse",
        "orderBy": "Sortér efter"
      },
      "pane": {
        "apply": "Anvend på formularen",
        "dirty": "redigeret — ikke anvendt",
        "format": "Formatér",
        "label": "Rutedefinition, JSON",
        "more": "{first} (+{n} mere)",
        "revert": "Fortryd",
        "synced": "synkroniseret med formularen",
        "title": "Rutedefinition"
      },
      "rate": {
        "hour": "time",
        "label": "Forespørgselsgrænse og svar",
        "minute": "minut",
        "per": "Pr.",
        "requests": "Forespørgsler",
        "second": "sekund"
      },
      "refused": {
        "keys": "Hvis du gemmer dette, holder {count, plural, one {# nøgle} other {# nøgler}} op med at virke: {names}."
      },
      "route": "Rute",
      "routePlaceholder": "customers",
      "routeRename": "Kaldere skal skifte til den nye sti.",
      "save": "Gem ændringer",
      "shape": {
        "array": "Rent array",
        "label": "Svarets form",
        "single": "Enkelt objekt",
        "wrapped": "Pakket ind i '{' data '}'"
      },
      "source": "Kildetabel eller -visning",
      "subtitle": "Konfigurér det visuelt — Adminium skriver rutedefinitionen for dig",
      "titleEdit": "Redigér endpoint",
      "titleNew": "Nyt endpoint"
    },
    "connection": {
      "label": "Forbindelse"
    },
    "create": "Opret nøgle",
    "endpoints": {
      "col": {
        "auth": "Godkendelse",
        "methods": "Metoder",
        "rate": "Forespørgselsgrænse",
        "route": "Rute"
      },
      "custom": "TILPASSET",
      "edit": "Redigér endpoint",
      "explore": "Udforsk API",
      "new": "Nyt endpoint",
      "subtitle": "Genereret ud fra dit skema. Nøgler begrænses til disse.",
      "title": "Endpoints",
      "unavailable": "IKKE TILGÆNGELIG"
    },
    "keys": {
      "col": {
        "access": "Adgang",
        "actions": "Handlinger",
        "key": "Nøgle",
        "lastUsed": "Sidst brugt",
        "name": "Navn"
      },
      "count": "{n, plural, one {# nøgle} other {# nøgler}}",
      "empty": "Ingen aktive nøgler. Opret en for at komme i gang.",
      "hide": "Skjul nøgle",
      "kind": {
        "browser": "BROWSER",
        "server": "SERVER",
        "app": "TELEFONAPP"
      },
      "never": "Aldrig",
      "reveal": "Vis nøgle",
      "revoke": "Tilbagekald",
      "revokeConfirm": {
        "body": "Alt, der bruger denne nøgle, holder op med at virke med det samme. Det kan ikke fortrydes.",
        "confirm": "Tilbagekald nøgle",
        "prompt": "Skriv „{name}“ for at bekræfte",
        "title": "Tilbagekald {name}?"
      },
      "revokeFailed": "Nøglen kunne ikke tilbagekaldes. Den er stadig aktiv.",
      "title": "Aktive nøgler",
      "untitled": "Unavngivet nøgle",
      "staffOnly": "Kun personaleskærm",
      "staffOnlyHint": "Svarer kun på en skærm, hvor en medarbejder med {role} er logget ind.",
      "peak": "Spids {reads}/{writes}",
      "peakHint": "Når appen topper, læser denne nøgle op til {reads} og skriver op til {writes} i minuttet; hver besøgende får en tolvtedel."
    },
    "method": {
      "BATCH": {
        "desc": "Masseindsættelse eller upsert, op til 500 rækker",
        "title": "Batch"
      },
      "DELETE": {
        "desc": "Fjern en række ud fra primærnøglen",
        "title": "Slet"
      },
      "GET": {
        "desc": "Vis rækker, og hent en enkelt post",
        "title": "Læs"
      },
      "PATCH": {
        "desc": "Delvis opdatering af en række ud fra primærnøglen",
        "title": "Opdatér"
      },
      "POST": {
        "desc": "Indsæt en ny række",
        "title": "Opret"
      },
      "PUT": {
        "desc": "Erstat en hel række ud fra primærnøglen",
        "title": "Erstat"
      }
    },
    "note": {
      "notRegistered": "Det offentlige API er ikke slået til på denne server. Sæt ADMINIUM_PUBLIC_API_ORIGINS, og genstart — nøgler oprettet her virker fra da af.",
      "off": "Det offentlige API er slået fra, så ingen nøgle virker lige nu.",
      "offLink": "Åbn serverindstillinger"
    },
    "quick": {
      "body": "Godkend forespørgsler med din nøgle i Authorization-headeren.",
      "title": "Kom hurtigt i gang"
    },
    "sheet": {
      "allMethods": "Vælg alle metoder",
      "app": {
        "label": "App",
        "none": "Ingen"
      },
      "cancel": "Annuller",
      "clear": "Ryd",
      "close": "Luk",
      "count": "{permissions, plural, one {tilladelse} other {tilladelser}} på {endpoints, plural, one {# endpoint} other {# endpoints}}",
      "deselectAll": "Fravælg alle",
      "edit": "Redigér endpoint",
      "expires": {
        "d30": "30 dage",
        "d90": "90 dage",
        "label": "Udløber",
        "never": "Aldrig"
      },
      "filter": "Filtrér endpoints",
      "focusMeta": "{source} · {rows} rækker · grænse {limit}, sortering {order}",
      "focusMetaNoRows": "{source} · grænse {limit}, sortering {order}",
      "footer": {
        "empty": "Vælg mindst én metode for at oprette en nøgle.",
        "more": "+{n} mere",
        "refused": "Nøglen kan ikke oprettes endnu: {issue}",
        "summary": "Nøglen vil kunne kalde {paths}"
      },
      "kind": {
        "browser": "Browser",
        "label": "Bruges fra",
        "server": "Server"
      },
      "layout": {
        "label": "Layout",
        "list": "Liste",
        "panes": "Ruder"
      },
      "name": {
        "label": "Nøglens navn",
        "placeholder": "f.eks. Worker til ordresynkronisering"
      },
      "newEndpoint": "Nyt endpoint",
      "readOnly": "Forvalg: kun læsning",
      "rowMeta": "{source} · {rows} rækker",
      "rowMetaNoRows": "{source}",
      "selectAll": "Vælg alle",
      "selectAllShort": "Vælg alle",
      "submit": "Opret nøgle",
      "subtitle": "Vælg de endpoints og metoder, denne nøgle må kalde",
      "title": "Opret API-nøgle",
      "toggleAll": "Slå alle metoder til/fra",
      "unsupported": "{count, plural, one {{methods} er ikke eksponeret på denne rute. Redigér endpointet for at slå den til.} other {{methods} er ikke eksponeret på denne rute. Redigér endpointet for at slå dem til.}}"
    },
    "stats": {
      "endpoints": "Endpoints",
      "keys": "Aktive nøgler",
      "requests": "Forespørgsler · 24 t"
    },
    "subtitle": "Administrér programmatisk adgang til din server",
    "summary": "{endpoints, plural, one {# endpoint} other {# endpoints}} · {methods, plural, one {# metode} other {# metoder}}",
    "title": "API-nøgler og tokens"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} er ikke tilgængelig lige nu.",
      "body": "Prøv igen senere."
    },
    "staff": {
      "appOff": "{app} er slået fra indtil videre.",
      "sideOff": "Personaleskærmene i {app} er slået fra.",
      "advice": "Bed din leder om at slå det til under {app} → Indstillinger.",
      "signOut": "Log ud",
      "noAccess": "Denne konto kan ikke åbne {app}.",
      "noAccessAdvice": "Bed din leder om en rolle, der åbner {app}.",
      "partsOff": "Intet i {app} er slået til for dig.",
      "partsOffAdvice": "Alle dine roller hører til en del af {app}, som er slået fra. Bed din leder om at slå den til eller give dig en anden rolle."
    },
    "notFound": {
      "title": "Siden blev ikke fundet",
      "body": "Der er intet på denne adresse. Tjek linket, og prøv igen."
    },
    "moved": {
      "one": "{app} er installeret på {database}.",
      "other": "{app} er installeret på andre databaser.",
      "body": "Denne adresse tilhørte en kopi, der er blevet fjernet.",
      "open": "Åbn {app} på {database}",
      "hidden": "{app} er flyttet.",
      "signIn": "Denne adresse er flyttet; log ind for at se hvorhen.",
      "signInLink": "Log ind",
      "noCopy": "Denne adresse er flyttet til en kopi, som denne konto ikke kan åbne.",
      "guest": "Denne adresse er flyttet."
    },
    "hidden": {
      "title": "Denne side er ikke tilgængelig."
    }
  },
  "appSettings": {
    "notInstalled": "Denne app er ikke installeret",
    "backToApps": "Tilbage til apps",
    "statusDisabled": "Slået fra",
    "statusUpdate": "Opdatering tilgængelig · {version}",
    "statusActive": "Aktiv",
    "version": "Version {version} · af {publisher}",
    "open": "Åbn appen",
    "upToDate": "Opdateret",
    "update": "Opdater",
    "saveFailed": "Ændringen blev ikke gemt",
    "screens": "Skærmsæt",
    "sideStaff": "Personaleskærme",
    "sideCustomer": "Kundeskærme",
    "sideAppOff": "Hele appen er slået fra.",
    "staffOnHelp": "Dit team logger ind her med deres egne konti.",
    "customerOnHelp": "Kunder bruger disse sider. De er offentlige.",
    "staffOffHelp": "Disse skærme vises ikke. Intet er slettet.",
    "customerOffHelp": "Kunder ser “ikke tilgængelig”. Intet er slettet.",
    "sideSwitch": "{side}, til eller fra",
    "on": "Til",
    "off": "Fra",
    "whereItLives": "Hvor den ligger",
    "ownAddress": "På sin egen adresse",
    "insideDashboard": "I dashboardet",
    "copyAddress": "Kopiér adresse",
    "copied": "Kopieret",
    "copy": "Kopiér",
    "addDomain": "Tilføj et domæne",
    "preview": "Forhåndsvis",
    "domainField": "Domæne",
    "addDomainSave": "Tilføj",
    "data": "Data",
    "noTables": "Denne app bruger ingen tabeller.",
    "rows": "{count, plural, one {# række} other {# rækker}}",
    "activity": {
      "staged": "Uploadet af {actor}",
      "installed": "Installeret af {actor}",
      "updated": "Opdateret af {actor}",
      "disabled": "Slået fra af {actor}",
      "enabled": "Slået til af {actor}",
      "settings": "Indstillinger ændret af {actor}",
      "domains": "Domæner ændret af {actor}",
      "instances": "Instanser ændret af {actor}",
      "renamed": "Tabeller omdøbt af {actor}",
      "title": "Aktivitet",
      "none": "Intet endnu.",
      "sampleAdded": "Eksempeldata tilføjet af {actor}",
      "sampleRemoved": "Eksempeldata fjernet af {actor}",
      "addOn": "{name} sat op af {actor}",
      "addOnUnnamed": "En tilføjelse sat op af {actor}",
      "installFailed": "En installation af {actor} blev ikke færdig",
      "updateFailed": "En opdatering af {actor} blev ikke færdig",
      "other": "Ændret af {actor}"
    },
    "danger": "Farezone",
    "disabledNote": "Appen er slået fra. Aktivér bringer præcis det tilbage, der var.",
    "disableNote": "Skjuler appen overalt og stopper dens endpoints. Intet slettes.",
    "enable": "Aktivér",
    "disable": "Deaktivér",
    "uninstallNote": "Fjerner appens filer og sider. Beholder tabellerne og dataene.",
    "uninstall": "Afinstaller",
    "disableTitle": "Deaktivér {app}?",
    "close": "Luk",
    "nothingDeleted": "Intet slettes.",
    "enableBrings": "Aktivér bringer præcis det tilbage, der var.",
    "cancel": "Annuller",
    "disableLine1": "Dens sektion skjules for alle.",
    "disableLine2": "Dens skærme og egne endpoints holder op med at svare.",
    "disableLine3": "Tabellerne, posterne og indstillingerne forbliver, som de er.",
    "crumb": "Apps",
    "sampleLedger": "Adminiums liste over eksempelposter",
    "customerApiOff": "Siderne åbner, men de kan hverken læse eller gemme noget: den offentlige API er slået fra. Slå den til under Studio › API-nøgler.",
    "customerNoAccess": "Siderne åbner, men de kan hverken læse eller gemme noget: appen blev installeret uden sin offentlige adgang. Opdater appen, og tillad den.",
    "phone": "Telefonapp",
    "phoneLine": "Denne app har en telefonapp til kunder. Adminium viser den ikke til nogen: Den kører på en telefon og når det, gæster må nå, med sin egen nøgle. Slår du kundeskærmene fra, stopper den også.",
    "phoneBuild": "En telefonapp, der bygges til en butik, skal bruge to ting fra denne server: dens adresse, som en telefon når den, og appens nøgle “telefonapp”.",
    "phoneKeys": "Åbn API-nøgler"
  },
  "uninstall": {
    "files": "Appens filer",
    "pages": "{count, plural, one {# side} other {# sider}}",
    "keys": "{count, plural, one {Dens browsernøgle} other {Dens # browsernøgler}}",
    "settings": "Dens indstillinger",
    "instance": "Udseendet og sprogene den anvendte, sat tilbage som de var",
    "instanceLocked": "Den ændrede udseendet og sprogene for hele serveren. At sætte dem tilbage kræver tilladelse til at ændre serverens indstillinger: bed en, der har den, om at afinstallere appen.",
    "hosts": "{count, plural, one {Dens domæne} other {Dens # domæner}}",
    "tables": "{count, plural, one {# tabel og alle dens poster} other {# tabeller og alle deres poster}}",
    "editedPages": "Sider, du har redigeret, bliver som almindelige sider",
    "audit": "Dens poster i revisionsloggen",
    "title": "Afinstaller {app}?",
    "close": "Luk",
    "planFailed": "Det, der ville blive fjernet, kunne ikke læses",
    "removed": "Fjernet",
    "kept": "Beholdt",
    "roleCascade": "Fjernes denne rolle, mister {members, plural, one {# person} other {# personer}} den, og {keys, plural, one {# tilknyttet API-nøgle} other {# tilknyttede API-nøgler}} slettes. De nøgler holder op med at virke med det samme.",
    "dropTitle": "Slet også dens tabeller og data",
    "dropBody": "{count, plural, one {Sletter den # tabel, den lavede, og alle dens poster.} other {Sletter de # tabeller, den lavede, og alle deres poster.}} Det kan ikke fortrydes.",
    "typeKey": "Skriv appens nøgle {key} for at bekræfte.",
    "failed": "Appen blev ikke afinstalleret",
    "cancel": "Annuller",
    "confirmDrop": "Afinstaller og slet data",
    "confirm": "Afinstaller",
    "rules": "{count, plural, one {Dens kolonneregel} other {Dens # kolonneregler}}",
    "sharedTables": "{app} bruger også {count, plural, one {# tabel} other {# tabeller}}, slettes aldrig: {tables}",
    "sharedSample": "Dens eksempelrækker i de delte tabeller bliver. Fjern eksempeldataene først for at tage dem ud."
  },
  "sampleData": {
    "title": "Eksempeldata",
    "add": "Tilføj eksempeldata",
    "installNote": "nogle få eksempelposter i appens tabeller, så der er noget at prøve den med. Du kan fjerne dem med ét klik.",
    "installAddOns": "En tilføjelse, der installeres sammen med den, får også sine egne eksempeldata, hvis den har nogen. En tilføjelse, der allerede var her, forbliver, som den er: du kan tilføje dens eksempeldata under Tilføjelser.",
    "remove": "Fjern eksempeldata",
    "keptNotice": "{count, plural, one {# eksempelpost bliver: dine egne poster bruger den, eller du har ændret den.} other {# eksempelposter bliver: dine egne poster bruger dem, eller du har ændret dem.}}",
    "notLoaded": "Ikke indlæst",
    "loadedCount": "Indlæst · {count, plural, one {# post} other {# poster}}",
    "loaded": "Indlæst · {count, plural, one {# post} other {# poster}} · {date}",
    "addSubtitle": "I {connection}",
    "close": "Luk",
    "addBodyNoConnection": "Nogle få eksempelposter i appens tabeller. Intet andet røres.",
    "addBody": "Nogle få eksempelposter i appens tabeller. Intet andet i {connection} røres.",
    "images": "Billeder, lagt i Filer",
    "total": "I alt",
    "records": "{count, plural, one {# post} other {# poster}}",
    "none": "Denne app har ingen eksempeldata med",
    "adding": "Tilføjer eksempeldata",
    "addFailed": "Eksempeldataene blev ikke tilføjet",
    "addFailedBody": "Eksempeldataene blev ikke tilføjet. Intet blev skrevet.",
    "cancel": "Annuller",
    "removeSubtitle": "{count, plural, one {# post tilføjet {date}} other {# poster tilføjet {date}}}",
    "removeBody": "Adminium har ført en liste over hver post, det tilføjede, så det fjerner præcis dem.",
    "planFailed": "Det, der ville blive fjernet, kunne ikke læses",
    "removes": "Fjernes",
    "kept": "Beholdes",
    "usedBy": "{count, plural, one {bruges af # af dine egne poster} other {bruges af # af dine egne poster}}",
    "keepChanged": "Behold dem, jeg har ændret",
    "changedList": "{count, plural, one {# eksempelpost, du har redigeret: {names}.} other {# eksempelposter, du har redigeret: {names}.}}",
    "removeFailed": "Eksempeldataene blev ikke fjernet",
    "removeConfirm": "Fjern",
    "banner": "Eksempeldata er indlæst",
    "bannerRemove": "Fjern dem",
    "addOnAddBody": "Nogle få eksempelposter i tilføjelsens egne tabeller. Intet andet berøres.",
    "addOnNone": "Denne tilføjelse har ingen eksempeldata"
  },
  "appPublicAccess": {
    "title": "Offentlig adgang",
    "intro": "Appens kundeskærme skal kunne:",
    "availability": "Læse ledige eller optagne tider i {table}",
    "claim": "Slå deres egne {table} op via {fields}",
    "claimByLink": "Slå deres egne {table} op via et link, de får tilsendt",
    "create": "Tilføje til {table}",
    "update": "Ændre {table}",
    "read": "Læse {table}",
    "later": "kommer i en senere version",
    "allow": "Tillad denne offentlige adgang",
    "helper": "Du kan begrænse den senere på siden API-nøgler.",
    "cannotGrant": "Kun en, der må administrere API-nøgler, kan tillade den, så appen installeres uden.",
    "opensWithoutStaff": "Lad alle med et link åbne det, som nøglen {key} læser, uden at en medarbejder er logget ind",
    "warning": {
      "apiOff": "Den offentlige API er slået fra, så intet af dette svarer, før den er slået til.",
      "originSelf": "De tilladte oprindelser omfatter ikke “self”, så appens egne sider på denne server kan ikke kalde den.",
      "timeZone": "Denne database har ingen tidszone, som den offentlige API skal bruge til datoer og tidspunkter.",
      "noEmail": "E-mail er ikke sat op, så gæster får ingen bekræftelse.",
      "noEmailSignIn": "E-mail er ikke sat op, så ingen kan få tilsendt et loginlink.",
      "noPublicAddress": "Denne app har ingen offentlig adresse, så der kan ikke sendes et loginlink. Knyt et domæne til dens kundeside, eller angiv serverens offentlige adresse.",
      "currency": "Denne database har ingen valuta, så appens beløb vises i amerikanske dollar på dashboardet og uden valuta i dens e-mails. Vælg en under Studio › Forbindelser › Regionale indstillinger."
    },
    "createConfirmed": "Tilføje til {table} og få en bekræftelsesmail",
    "phoneKey": "Giv appens telefonapp sin egen nøgle til det, gæster allerede må nå. Den virker fra en telefonapp, aldrig fra en webside."
  },
  "addOnNeeded": {
    "appDisabled": "Slået fra – den har stadig brug for den",
    "appInstalling": "Installationen er ikke færdig – den har stadig brug for den",
    "close": "Luk",
    "confirm": {
      "switchOff": "Slå den fra alligevel",
      "uninstall": "Afinstallér alligevel"
    },
    "lead": {
      "feature": "{features} i {app} slås fra.",
      "switchOff": "{addOn} kan ikke slås fra for {app}. {app} har brug for den.",
      "uninstall": "{addOn} kan ikke afinstalleres. {count, plural, one {{apps} har brug for den.} other {{apps} har brug for den.}}"
    },
    "note": {
      "feature": "Resten af {apps} virker uden den.",
      "switchOff": "Afinstallér {app} først for at slå den fra.",
      "uninstall": "Afinstallér {apps} først for at afinstallere den."
    },
    "openApp": "Åbn {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "Slå fra for {app}",
      "switchOffAsk": "Slå fra for {app}?",
      "uninstall": "Afinstallér {addOn}",
      "uninstallAsk": "Afinstallér {addOn}?"
    },
    "useFeature": "{app} (Kræves til: {features})",
    "useRequired": "{app} (Påkrævet)",
    "useSuggested": "{app} (Foreslået)",
    "usedBy": "Bruges af",
    "usedByLine": "Bruges af {apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "Bruges også af {apps}",
    "block": {
      "download": "Download {addOn} først: den findes i tilføjelseskataloget, men ikke på denne server endnu.",
      "noVersion": "{app} har brug for {addOn} {version}, og ingen sådan version er tilgængelig her.",
      "problem": "{addOn} kan ikke installeres sammen med {app}. Dens række siger hvorfor.",
      "tooOld": "{app} har brug for {addOn} {version}.",
      "unavailable": "{app} har brug for {addOn}, som ikke er tilgængelig her.",
      "untick": "{addOn} kan ikke bruges med {app} her. Fjern fluebenet for at installere {app} uden den."
    },
    "card": {
      "connect": "Forbind",
      "connected": "{addOn} forbundet til {app}",
      "consentConnect": "Den bliver forbundet til {app}.",
      "featureOff": "{features} er slået fra: siderne er ikke i sidepanelet, før {addOn} er installeret og forbundet.",
      "install": "Installér",
      "installed": "{addOn} installeret og forbundet til {app}",
      "metaAbsent": "Ikke installeret · v{version} · {source}",
      "metaInstalled": "Installeret · v{version} · {source}",
      "metaOld": "Installeret · v{version}",
      "metaUnavailable": "Ikke installeret · {source}",
      "notConnected": "Ikke forbundet til {app}",
      "openSettings": "Åbn dens indstillinger"
    },
    "done": {
      "installed": "Også installeret: {names}. {count, plural, one {Dens indstillinger findes} other {Deres indstillinger findes}} under {addOns}.",
      "updated": "Også opdateret: {names}. {count, plural, one {Dens indstillinger findes} other {Deres indstillinger findes}} under {addOns}."
    },
    "download": "Download den",
    "downloading": "Downloader … {pct} %",
    "grant": "{roles} kan ændre dens indstillinger, som deles af alle de apps, den betjener.",
    "howTo": "Sådan tilføjer du en tilføjelse",
    "intro": "{app} fungerer med {count, plural, one {denne tilføjelse} other {disse tilføjelser}}.",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} kræver {version} eller nyere",
    "needsRange": "{app} kræver {range}",
    "orLater": "{version} eller nyere",
    "pill": {
      "feature": "Kræves til: {features}",
      "required": "Påkrævet",
      "suggested": "Foreslået"
    },
    "plan": {
      "creates": "Opretter {count, plural, one {# tabel} other {# tabeller}} i {connection}: {tables}"
    },
    "running": {
      "attach": "Forbinder {addOn}",
      "connected": "forbundet",
      "install": "Installerer {addOn}",
      "update": "Opdaterer {addOn}"
    },
    "shared": "Tilføjelser deles. Alle andre apps, du installerer, kan også bruge dem.",
    "source": {
      "bundled": "Følger med Adminium",
      "catalog": "Fra tilføjelseskataloget",
      "none": "Følger ikke med denne Adminium, og tilføjelseskataloget har ingen version, den kan bruge",
      "off": "Følger ikke med denne Adminium, og tilføjelseskataloget er slået fra",
      "upload": "Uploadet til denne Adminium"
    },
    "status": {
      "attached": "Allerede forbundet til {app}",
      "downloadFirst": "Installeres, når den er downloadet fra tilføjelseskataloget",
      "tooOld": "Installeret v{installed} – {need}",
      "unavailable": "{addOn} er ikke tilgængelig i denne Adminium",
      "willConnect": "Installeret · v{version} · bliver forbundet til {app}",
      "willInstall": "Bliver installeret",
      "wontConnect": "Installeret · v{version} · bliver ikke forbundet"
    },
    "stopped": {
      "atAddOns": "Installationen af de tilføjelser, den har brug for, mislykkedes, så intet efter det blev kørt."
    },
    "title": "Tilføjelser",
    "uninstall": {
      "kept": "{addOn} forbliver installeret. Afinstallér den under Tilføjelser, hvis intet andet bruger den.",
      "link": "Dens forbindelse til {addOn}"
    },
    "updateToo": "Opdatér den også",
    "roleTables": {
      "summary": "Rollerne i {app} får adgang til {count, plural, one {# af dens tabeller} other {# af dens tabeller}}. Se, hvad de læser og ændrer.",
      "unchecked": "{addOn} er ikke på denne server endnu, så dette er, hvad {app} beder om. Tilføjelsen tillader måske mindre.",
      "everyColumn": "alle kolonner",
      "reads": "Læser {columns}",
      "readsAll": "Læser alle kolonner",
      "changes": "Ændrer {columns}",
      "changesAll": "Ændrer alle kolonner",
      "adds": "Tilføjer rækker og udfylder {columns}",
      "addsAll": "Tilføjer rækker og udfylder enhver kolonne",
      "notOffered": "Ikke givet: {addOn} deler ikke denne tabel med nogen app.",
      "keptBack": "Ikke givet: {addOn} holder denne tabel for sig selv.",
      "unknown": "Ikke givet: {addOn} har ingen sådan tabel eller kolonne.",
      "allowsLess": "Ikke givet: {addOn} tillader mindre end dette.",
      "notGiven": "Bedt om, ikke givet: {what}",
      "wider": "Nyt i denne version: {what}",
      "updateTitle": "Roller får mere af tilføjelsers tabeller",
      "updateBody": "Denne version lader disse roller gøre mere med tabeller, der hører til tilføjelser. Når du opdaterer, tillader du det.",
      "action": {
        "read": "læse",
        "create": "tilføje rækker",
        "update": "ændre rækker",
        "readPii": "se personlige oplysninger",
        "delete": "fjerne rækker"
      },
      "keyShown": "En læsning viser også hver rækkes nøgle. Et link til en anden række vises kun, hvor det er nævnt.",
      "othersTitle": "Roller i apps får mere af en tilføjelses tabeller",
      "othersBody": "Tilføjelsens nye version lader disse roller gøre mere med dens tabeller. Når du fortsætter, tillader du det.",
      "appRoles": "Roller i {app}",
      "seesPii": "Ser personlige oplysninger i det, den læser",
      "removes": "Fjerner rækker"
    }
  },
  "featurePage": {
    "ask": "En person, der administrerer apps, kan installere den.",
    "body": "Denne side virker kun med {count, plural, one {en tilføjelse} other {tilføjelser}}, som appen ikke har her endnu, så den er ikke i sidepanelet. Den kommer tilbage, når {count, plural, one {den} other {de}} er installeret og forbundet til appen.",
    "open": "Åbn appens indstillinger",
    "title": "{page} kræver en tilføjelse"
  },
  "appParts": {
    "title": "Dele",
    "help": "Slå de dele fra, som denne virksomhed ikke bruger. En del, der er slået fra, har ingen sider, regler eller roller; dens poster bliver.",
    "onePage": "1 side",
    "pages": "{n} sider",
    "oneRule": "1 regel slået til",
    "rules": "{n} regler slået til",
    "roles": "Roller: {roles}",
    "leftOut": "Ikke sat op endnu. Tilslut {addOns} under Tilføjelser, så bliver delen sat op.",
    "waiting": "Slået fra, indtil {addOns} er tilsluttet under Tilføjelser.",
    "always": "Altid til",
    "needs": "Kræver en tilføjelse",
    "switch": "{part}, til eller fra",
    "on": "Til",
    "off": "Fra",
    "dialogClose": "Luk",
    "cancel": "Annuller",
    "onDialog": {
      "title": "Slå {part} til?",
      "back": "Dens sider, regler og roller er tilbage med det samme. Ingen opdatering eller genstart er nødvendig.",
      "noCatchUp": "Intet af det, der skete, mens den var slået fra, bliver indhentet: dens regler kørte ikke, og de kører heller ikke nu for det, der blev misset.",
      "confirm": "Slå til"
    },
    "offDialog": {
      "title": "Slå {part} fra?",
      "stops": "Dens sider forsvinder fra menuen, dens regler stopper, og dens roller giver intet, før den slås til igen.",
      "stays": "Dens poster bliver. En rolle fra en anden del, som læser dem, gør det stadig.",
      "open": "Åbent i den lige nu:",
      "openRows": "{n} ikke afsluttet i {table}",
      "oneRule": "1 regel, der er slået til, stopper",
      "rules": "{n} regler, der er slået til, stopper",
      "oneStranded": "1 person vil ikke have noget slået til",
      "stranded": "{n} personer vil ikke have noget slået til",
      "nothingOpen": "Intet er åbent i den lige nu.",
      "confirm": "Slå fra"
    },
    "installHelp": "Vælg de dele af {app}, du vil starte med. Hver af dem kan slås til eller fra senere i appens indstillinger.",
    "installTick": "Start med {part}",
    "installAlways": "altid til",
    "installWaiting": "Venter på tilføjelsen {addOns}.",
    "installCount": "{count, plural, one {# del.} other {# dele.}}",
    "installCountFixed": "{count, plural, one {# del.} other {# dele.}} {fixed} {always, plural, one {er} other {er}} altid med.",
    "groupAddOn": "tilføjelse",
    "groupTicked": "Sat hak under Tilføjelser: delene herunder kommer med den.",
    "groupWaiting": "Ikke sat hak under Tilføjelser: delene herunder venter på den. Sæt hak der, eller tilslut den senere, så bliver de sat op.",
    "groupConnected": "Tilsluttet: delene herunder virker med den.",
    "groupNotConnected": "Ikke tilsluttet: delene herunder venter på den. Tilslut den under Tilføjelser, så bliver de sat op.",
    "installStranded": "{roles} {count, plural, one {har} other {har}} intet at åbne med disse dele.",
    "willMake": "Opretter",
    "willMakeCounts": "{tables, plural, one {# tabel} other {# tabeller}}, {roles, plural, one {# rolle} other {# roller}}, {rules, plural, one {# regel} other {# regler}}"
  },
  "installMaps": {
    "title": "Kort",
    "tick": "Vis kort (bruger OpenFreeMap)",
    "note": "hver persons browser henter kortets billeder fra kortserveren. Den får at vide, hvilket område der ses på, og intet om dine poster. Det er én kontakt for alle apps her.",
    "tickHost": "Vis kort (bruger {host})"
  },
  "settingsMaps": {
    "title": "Kort",
    "subtitle": "Om kort vises, og hvilke servere der spørges.",
    "saveFailed": "Dette kunne ikke gemmes. Prøv igen.",
    "loadFailed": "Disse indstillinger kunne ikke læses. Genindlæs siden.",
    "reload": {
      "title": "Kort er slået til. Genindlæs for at se dem.",
      "body": "En side, der var åben, mens kort var slået fra, må ikke spørge kortserveren. Genindlæs den, her og i andre åbne faner.",
      "cta": "Genindlæs denne side"
    },
    "maps": {
      "heading": "Vis kort",
      "sees": "Et kort tegnes af billeder af den del af verden, der er på skærmen. Hver medarbejders browser henter dem fra kortserveren, som får personens internetadresse og det område, de kiggede på, at vide. Den får aldrig tilsendt en post, et navn eller hvor dine nåle står.",
      "server": "Kortserver: {host}. Angivet af den, der driver denne server, med ADMINIUM_MAP_SERVER. Den kan ikke ændres her.",
      "serverNone": "Kortserver: ingen.",
      "off": "Når kort er slået fra, vises en liste over de samme steder, hvor kortet ville være, og ingen ekstern server spørges.",
      "whyDesktop": "Skrivebordsappen virker uden internet og viser intet kort udefra. En liste vises, hvor kortet ville være.",
      "whyEnvOff": "Den, der driver denne server, har slået kort fra for den (ADMINIUM_MAP_SERVER=off), så denne kontakt gør ingenting."
    },
    "routes": {
      "heading": "Ruter langs veje",
      "sees": "Mens dette er slået til, spørger denne server ruteserveren om vejen mellem en rutes stop og sender den stoppenes positioner i rækkefølge. Den får denne servers adresse at vide, aldrig en medarbejders, et navn eller en post.",
      "server": "Ruteserver: {host}. Angivet af den, der driver denne server, med ADMINIUM_ROUTING_SERVER.",
      "serverNone": "Ruteserver: ingen.",
      "off": "Når dette er slået fra, er afstande rette linjer, der beregnes på denne server og mærkes “cirka”. Der spørges ikke om noget udefra.",
      "whyEnvOff": "Den, der driver denne server, har slået ruteserveren fra (ADMINIUM_ROUTING_SERVER=off, eller alle kald udadtil med ADMINIUM_NETWORK_FEATURES=off), så denne kontakt gør ingenting."
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "Forbinder til Stripe",
      "connectsPaypal": "Forbinder til PayPal",
      "connectsSquare": "Forbinder til Square",
      "notLoaded": "Denne tilføjelse blev ikke indlæst, så dens nøgler kan ikke tjekkes.",
      "notLoadedBody": "En betalingstjeneste indlæses kun fra en pakke, Adminium kan stå inde for: en, der følger med denne version, eller en, der er hentet fra kataloget.",
      "paypalOnce": "PayPal vises kun én gang: gennem dette kort, ikke på siden hos Stripe.",
      "fixAddressFirst": "Ret først adressen ovenfor: indtil da forbliver onlinebetalinger slået fra.",
      "readersOnly": "Til kortlæsere ved din disk. Gem nøglerne her, og par derefter hver kortlæser under Kortlæsere, i test- eller live-tilstand."
    },
    "reach": {
      "badge": {
        "networkOff": "Arbejder offline",
        "thisComputer": "Kun denne computer",
        "notSet": "Ikke angivet",
        "private": "Privat netværk",
        "https": "Kræver https",
        "proxy": "Proxyindstilling",
        "reachable": "Kan nås"
      },
      "problem": {
        "networkOff": "Denne server er sat til at arbejde uden internet, så den kan ikke tage imod onlinebetalinger.",
        "thisComputer": "Denne server kører kun på denne computer. Kunderne kan ikke nå den.",
        "notSet": "Denne server har endnu ingen offentlig adresse.",
        "private": "Kun personer på dit eget netværk kan nå denne adresse.",
        "https": "Betalingssider kræver https. Sæt først denne server bag HTTPS.",
        "proxy": "Denne server står bag en proxy, der skjuler dine kunders adresser. Slå ADMINIUM_TRUST_PROXY til."
      },
      "fix": {
        "networkOff": "Sæt ADMINIUM_NETWORK_FEATURES=on på serveren, genstart den, og tjek så igen.",
        "thisComputer": "Kør Adminium på en server med en offentlig https-adresse, og opsæt betalinger dér.",
        "notSet": "Tilføj den adresse, folk bruger til at åbne denne server. Det er »Adresse i e-maillinks« på kortet Afsendere.",
        "private": "Giv denne server en offentlig https-adresse, og angiv den som »Adresse i e-maillinks« under Afsendere.",
        "https": "Når HTTPS virker, så skift adressen under Afsendere til https-adressen.",
        "proxy": "Sæt ADMINIUM_TRUST_PROXY=on på serveren, genstart den, og tjek så igen."
      },
      "heading": "Kan kunderne nå denne server?",
      "ok": "Kunderne kan nå denne server.",
      "address": "Denne servers offentlige adresse:",
      "change": "Skift",
      "current": "Nuværende værdi",
      "notSetValue": "ikke angivet",
      "still": "Virker stadig her: manuelle betalingsmåder, registrering af betalinger, kortterminal-registreringen.",
      "setAddress": "Angiv adressen",
      "checkAgain": "Tjek igen",
      "portTitle": "Adressen har en port",
      "portBody": "PayPal sender kun webhooks til port 443. Brug en adresse uden port.",
      "fixLabel": "Løsning:"
    },
    "step": {
      "paypal": {
        "testKey": "Sandbox-app",
        "testWebhook": "Sandbox-webhook",
        "liveKey": "Live-app"
      },
      "path": "Vælg, hvordan du laver din nøgle til Stripe",
      "testKey": "Testnøgle",
      "testWebhook": "Test-webhook",
      "testPayment": "Send en testbetaling",
      "liveKey": "Live-nøgle",
      "liveWebhook": "Live-webhook",
      "livePayment": "Første rigtige betaling modtaget"
    },
    "field": {
      "testKey": "Testnøgle",
      "liveKey": "Live-nøgle",
      "signingSecret": "Signeringshemmelighed",
      "clientId": "Klient-id",
      "secret": "Hemmelighed",
      "webhookId": "Webhook-id",
      "testKeyPrompt": "Indsæt nøglen, der starter med rk_test_",
      "liveKeyPrompt": "Indsæt nøglen, der starter med rk_live_",
      "signingSecretPrompt": "Indsæt signeringshemmeligheden fra endpointets side i Stripe. Den starter med whsec_.",
      "webhookIdPrompt": "PayPal viser det på webhookens side. Adminium skal bruge det til at tjekke, at en besked virkelig kom fra PayPal.",
      "savedWhen": "Gemt {when}",
      "replace": "Erstat",
      "save": "Gem",
      "checkAndSave": "Tjek og gem",
      "cancel": "Annullér",
      "notSet": "Ikke angivet",
      "saving": "Gemmer…",
      "checking": "Tjekker med {provider}…"
    },
    "refused": {
      "secretKey": "Dette er en hemmelig nøgle (sk_). Stripe beder plugins om ikke at bruge dem. Lav en begrænset nøgle i stedet.",
      "publishableKey": "Dette er en offentlig nøgle (pk_). Indsæt den begrænsede nøgle (rk_) i stedet.",
      "webhookSecretInKey": "Dette er en webhook-hemmelighed (whsec_). Den skal i webhook-kortet nedenfor.",
      "keyInSecret": "Dette er en nøgle, ikke en signeringshemmelighed. Indsæt hemmeligheden, der starter med whsec_, fra endpointets side.",
      "liveInTest": "Dette er en live-nøgle. Dette felt er til testnøglen.",
      "testInLive": "Dette er en testnøgle. Dette felt er til live-nøglen.",
      "notRestricted": "Dette er ikke en begrænset nøgle. Den starter med rk_test_ eller rk_live_.",
      "notSigningSecret": "Dette er ikke en signeringshemmelighed. Den starter med whsec_.",
      "hasSpaces": "Det, du indsatte, indeholder et mellemrum eller et linjeskift. Indsæt kun én værdi.",
      "empty": "Indsæt først en værdi.",
      "networkOff": "Denne server er sat til at arbejde uden internet, så ingen betalingstjeneste kan forbindes.",
      "desktop": "Skrivebordsappen tager kun imod betalinger manuelt: kunderne kan ikke nå denne computer."
    },
    "error": {
      "unknown": "Det virkede ikke. Prøv igen."
    },
    "copied": "Kopieret",
    "copy": "Kopiér",
    "check": {
      "missing": "{provider} siger, at denne nøgle mangler: {list}. Redigér nøglen hos {provider}, og indsæt den igen.",
      "ok": "{provider} accepterede denne nøgle. Tjekket {when}.",
      "failed": "{provider} kunne ikke tjekke denne nøgle.",
      "again": "Tjek",
      "liveInTest": "Denne nøgle er til live-betalinger, og dette felt er til testnøglen.",
      "testInLive": "Denne nøgle er til testbetalinger, og dette felt er til live-nøglen."
    },
    "webhook": {
      "noAddress": "Denne server skal først have en offentlig adresse.",
      "copyAddress": "Kopiér webhook-adressen",
      "events": "Sæt flueben ved disse hændelser hos {provider}",
      "copyEvent": "Kopiér {event}",
      "snapshot": "Vælg Snapshot-indholdet.",
      "stripeListen": "Hemmeligheden, som stripe listen viser, er en anden.",
      "arrived": "Den første hændelse kom {when}, tjekket.",
      "noLiveEvent": "Der er endnu ikke kommet nogen rigtig hændelse.",
      "nothing": "Der er endnu ikke kommet noget til denne adresse. Hvis du har lavet endpointet, så tjek, at din proxy lukker det igennem.",
      "last": "Seneste hændelse {when}, tjekket.",
      "badLive": "{count, plural, one {# hændelse} other {# hændelser}} kom i den seneste time, men signaturen passede ikke. Er det hemmeligheden fra endpointets side, til live-tilstand?",
      "badTest": "{count, plural, one {# hændelse} other {# hændelser}} kom i den seneste time, men signaturen passede ikke. Er det hemmeligheden fra endpointets side, til testtilstand?",
      "caught": "Adminium fandt {when} en betaling, som ingen webhook havde meldt. Webhooken når ikke frem til denne server.",
      "slowed": "Adminium tjekker {provider} sjældnere denne måned: Den har brugt halvdelen af de opslag, {provider} tillader.",
      "moved": "Webhook-adressen er ændret. Opdater den hos {provider}:",
      "headingTestStripe": "Test-webhook (Stripe kalder det et webhook-endpoint)",
      "headingLiveStripe": "Live-webhook (Stripe kalder det et webhook-endpoint)",
      "headingTest": "Test-webhook",
      "headingLive": "Live-webhook",
      "headingSandbox": "Sandbox-webhook",
      "addressTest": "Adresse på test-webhooken",
      "addressLive": "Adresse på live-webhooken",
      "addressSandbox": "Adresse på sandbox-webhooken"
    },
    "mode": {
      "test": "Test",
      "live": "Live"
    },
    "access": {
      "sessionsWrite": "Starte en betaling og afslutte en, der ikke længere skal bruges",
      "sessionsRead": "Se, hvordan en betaling endte",
      "intentsRead": "Se det trukne beløb",
      "refundsWrite": "Give refusioner (hos Stripe giver denne adgang også lov til at ændre betalinger)",
      "eventsRead": "Fange en betaling, hvis webhook gik tabt",
      "disputesRead": "Vise tvister",
      "methodsRead": "Se, hvilke betalingsmåder du har slået til",
      "accountRead": "Vise, hvilken konto hos Stripe nøglen hører til",
      "webhooksRead": "Tjekke din live-webhook",
      "heading": "Den adgang, nøglen skal have",
      "note": "Begge måder giver nøglen præcis dette. Lad alt andet stå på Ingen.",
      "access": "Adgang",
      "why": "Hvorfor",
      "where": "Hvor hos Stripe",
      "optional": "(valgfrit)"
    },
    "path": {
      "app": {
        "step1": "Installér Node.js 22 eller nyere",
        "step2": "Installér Stripe CLI",
        "title": "Med din egen app i Stripe (sådan anbefaler Stripe det)",
        "desc": "Du uploader én gang en lille app til din egen konto hos Stripe med kommandolinjeværktøjet fra Stripe. Den laver en nøgle med præcis adgangen nedenfor.",
        "download": "Hent app-skabelonen",
        "note": "Upload én gang i din testkonto og én gang i din live-konto.",
        "create": "Kør {command}, og svar hvad som helst på dens spørgsmål",
        "copy": "Kopiér {file} fra den skabelon, du hentede, til mappen {folder}, så den erstatter filen der",
        "upload": "Kør {first} og derefter {second}",
        "install": "Installér appen i dashboardet hos Stripe, åbn View API keys, og kopiér nøglen, der starter med {prefix}"
      },
      "hand": {
        "step1": "I dashboardet hos Stripe skal du åbne Udviklere → API-nøgler",
        "step2": "Vælg »Opret begrænset nøgle«",
        "step3": "Kald den Adminium",
        "step4": "Indstil adgangen som i listen nedenfor. Lad alt andet stå på Ingen.",
        "step5": "Opret nøglen, og kopiér den",
        "title": "Manuelt i dashboardet hos Stripe (uden terminal)",
        "desc": "Lav selv en begrænset nøgle med adgangen nedenfor. Stripe foretrækker appen, men dette virker også."
      }
    },
    "alarm": {
      "refused": "{provider} afviste nøglen. Den kan være tilbagekaldt, eller appen afinstalleret.",
      "permission": "{provider} afviste nøglen: den mangler en tilladelse.",
      "paused": "Betalinger er sat på pause, indtil en nøgle, der virker, er gemt.",
      "account": "Kontoen hos {provider} blev ændret fra {from} til {to} {when} af {by}.",
      "bank": "Bankoplysningerne til bankoverførsler blev ændret {when} af {by}.",
      "address": "Din betalingsadresse blev ændret fra {from} til {to} {when} af {by}. Opdater webhook-adressen hos Stripe og PayPal.",
      "heading": "Hvor pengene går hen, er ændret",
      "emailed": "Alle, der administrerer betalinger, har fået en e-mail.",
      "gotIt": "Forstået"
    },
    "stop": {
      "label": "Stop nye betalinger",
      "desc": "Der starter ingen nye betalinger. Adminium beholder nøglen til at afslutte ventende betalinger og give refusioner.",
      "confirmTitle": "Stop nye betalinger?",
      "confirmBody": "Kunderne kan ikke starte en betaling med {service}, før du slår dette fra igen. Betalinger, der allerede er på vej, bliver stadig gennemført, og refusioner virker stadig.",
      "cancel": "Bliv ved med at tage imod betalinger",
      "confirm": "Stop nye betalinger",
      "badge": "Nye betalinger stoppet"
    },
    "close": "Luk",
    "checklist": {
      "heading": "Tjekliste til opsætning",
      "progress": "{done} af {total} færdige · dine fremskridt gemmes",
      "done": "færdig"
    },
    "title": "Betalinger",
    "subtitle": "Tag imod betalinger for fakturaer og andre poster. Pengene går direkte til din egen konto hos Stripe eller PayPal; Adminium holder dem aldrig.",
    "tab": {
      "setup": "Opsætning",
      "ways": "Betalingsmåder",
      "payables": "Hvad der kan betales",
      "page": "Betalingsside",
      "activity": "Aktivitet",
      "apps": "Apps",
      "readers": "Kortlæsere"
    },
    "loadFailed": "Betalinger kunne ikke indlæses",
    "forbidden": "For at se betalinger skal du have tilladelsen »Opsæt betalinger« eller »Se betalingsaktivitet«.",
    "viewOnly": "Du kan se, hvordan betalinger er sat op, men ikke ændre det.",
    "noServices": "Der er ingen betalingstjeneste installeret. Installér Card payments eller Wallet payments under Tilføjelser, og opsæt den så her.",
    "ways": {
      "anyCountry": "Alle lande",
      "anyCurrency": "alle valutaer",
      "between": "{min} til {max}",
      "fromMin": "fra {min}",
      "upToMax": "op til {max}",
      "onlyForLine": "kun for {list}",
      "previewTitle": "Hvad en kunde ser",
      "previewHelp": "Vælg en kunde for at tjekke dine regler.",
      "country": "Land",
      "currency": "Valuta",
      "amount": "Beløb",
      "amountInvalid": "Skriv et beløb som 120.00.",
      "previewChecking": "Tjekker…",
      "previewNone": "En kunde i {country}, der betaler {amount} for en faktura, ser: ingen betalingsmåde.",
      "previewSees": "En kunde i {country}, der betaler {amount} for en faktura, ser: {list}.",
      "rulesKickerHand": "Regler · Manuelt",
      "rulesKicker": "Regler",
      "countries": "Lande",
      "countriesHelp": "Koder på to bogstaver, som DE. Ingen betyder alle lande.",
      "removeChip": "Fjern {item}",
      "addCountry": "Tilføj et land",
      "currencies": "Valutaer",
      "currenciesHelp": "Koder på tre bogstaver, som EUR. Ingen betyder alle valutaer.",
      "addCurrency": "Tilføj en valuta",
      "smallest": "Mindste beløb",
      "none": "Ingen",
      "largest": "Største beløb",
      "onlyFor": "Kun for",
      "onlyForHelp": "Lad alle felter være tomme for at tilbyde den for hver post, der kan betales.",
      "countrySource": "Hvor landet kommer fra",
      "countrySourceNoShop": "Kundens landekolonne. Angiv butikkens land på fanen Betalingsside for kunder uden et land.",
      "countrySourceShop": "Kundens landekolonne, eller butikkens land ({country}), når den er tom.",
      "cancel": "Annuller",
      "saveRules": "Gem regler",
      "bankTitle": "Bankoverførsel",
      "bankKicker": "Indstillinger · Manuelt",
      "bankEach": "Hver valuta har sin egen konto.",
      "removeAccount": "Fjern kontoen i {currency}",
      "holder": "Kontohaver",
      "iban": "IBAN",
      "accountNumber": "Kontonummer",
      "accountNumberHelp": "Kun hvor der ikke er et IBAN.",
      "bic": "BIC",
      "sortCode": "Bankkode (Storbritannien)",
      "bank": "Bank",
      "bankShown": "Kunder, der betaler i {currency}, ser disse oplysninger på betalingssiden.",
      "addAccount": "Tilføj kontoen",
      "note": "Hvad kunden får at vide",
      "noteHelp": "For eksempel: Angiv fakturanummeret som reference.",
      "bankIncomplete": "Hver konto skal have en kontohaver og et IBAN eller et kontonummer.",
      "saveBank": "Gem bankoplysninger",
      "on": "Til",
      "off": "Fra",
      "tagHand": "Manuelt",
      "followsCards": "Følger kort: Den kan ikke udelades fra en enkelt betaling alene. Slå den fra i dashboardet hos Stripe.",
      "noAccounts": "Ingen bankkonto endnu: Kunden får ikke vist noget at betale til.",
      "accounts": "Konti i {list}",
      "editDetails": "Rediger oplysninger",
      "editRulesOf": "Rediger reglerne for {way}",
      "editRules": "Rediger regler",
      "moveUp": "Flyt {way} op",
      "moveDown": "Flyt {way} ned",
      "remove": "Fjern {way}",
      "from": "Fra {provider}",
      "providerNote": "De er slået til i dit {provider}-dashboard. {provider} træffer det endelige valg for hver kunde.",
      "addFromProvider": "Tilføj de betalingsmåder, {provider} har slået til",
      "noneFromProvider": "Ingen betalingsmåde fra {provider} er vist endnu.",
      "onlyShape": "Fakturaer i fakturaformatet",
      "onlyDocument": "Fakturaer lavet på siden Fakturaer",
      "emptyTitle": "Ingen betalingsmåder endnu.",
      "emptyBody": "Forbind Stripe eller PayPal under Opsætning, eller tilføj en manuel betalingsmåde.",
      "byHand": "Manuelt",
      "byHandNote": "Måder, kunden betaler på uden for Adminium. Personalet registrerer betalingen, når den kommer.",
      "noManual": "Ingen manuel betalingsmåde endnu.",
      "addHand": "Tilføj en manuel betalingsmåde",
      "choose": "Vælg…",
      "add": "Tilføj"
    },
    "loading": "Indlæser…",
    "payables": {
      "issue": {
        "table": "Denne tabel kan ikke gøres betalbar: Den er privat, udeladt af skemaet eller findes ikke længere.",
        "noColumn": "Kolonnen {column} er ikke længere i tabellen. Vælg en anden.",
        "notMoney": "{column} indeholder ikke et beløb, Adminium kan tælle præcist. Vælg en kolonne med heltal eller decimaltal.",
        "unit": "Angiv, om {column} indeholder hele beløb eller øre.",
        "decimals": "{column} har færre decimaler, end valutaen kræver. Vælg en anden kolonne.",
        "currency": "Forbindelsen har ingen valuta. Vælg en valutakolonne eller én fast valuta, eller angiv forbindelsens valuta i dens regionale indstillinger.",
        "unique": "Vælg den kolonne, der er unik for hver betaling.",
        "methodValues": "Angiv, hvordan hver betalingsmåde skrives i {column}.",
        "statusChoice": "{column} har ingen liste med værdier. Vælg en statuskolonne med sin egen liste.",
        "statusWritable": "Adminium må ikke sætte {column}: Den er en nøgle, et link, beregnes af Adminium eller er personlig.",
        "statusValue": "{column} har ikke den værdi. Vælg en fra listen.",
        "personal": "{column} er personlig og vises aldrig på betalingssiden.",
        "methodValueUnknown": "{column} har ikke den værdi. Vælg en fra listen for hver betalingsmåde."
      },
      "may": {
        "read": "Du skal have tilladelse til at læse {table} for at sætte den op.",
        "update": "Du skal have tilladelse til at redigere {table} for at sætte den op.",
        "rowLimit": "Du ser kun nogle rækker i {table}, så du kan ikke gøre alle rækker betalbare.",
        "create": "Du skal have tilladelse til at tilføje rækker i betalingstabellen for at sætte den op.",
        "columnLimit": "Du må kun læse eller ændre nogle kolonner i {table}, så du kan ikke sætte den op."
      },
      "method": {
        "card": "Kort og wallets",
        "bank": "Betalingsservice og overførsler",
        "other": "Enhver anden online betalingsmåde"
      },
      "chooseColumn": "Vælg en kolonne",
      "step1": "Hvor meget der skyldes",
      "step2": "Hvor betalinger lander",
      "step3": "Hvad betalingssiden viser",
      "setUpTable": "Sæt en tabel op",
      "chooseTableTitle": "Vælg en tabel",
      "connection": "Forbindelse",
      "chooseConnection": "Vælg en forbindelse",
      "table": "Tabel",
      "chooseTable": "Vælg en tabel",
      "amount": "Beløb",
      "unitQuestion": "Er 12000 “tolv tusind” eller “120.00”?",
      "wholeAmounts": "Hele beløb",
      "wholeHelp": "12000 er tolv tusind.",
      "cents": "Øre",
      "centsHelp": "12000 er et hundrede og tyve.",
      "currency": "Valuta",
      "currencyConnection": "Forbindelsens valuta",
      "currencyColumn": "Fra en kolonne",
      "currencyFixed": "Altid én valuta",
      "currencyColumnLabel": "Valutakolonne",
      "currencyCode": "Valutakode",
      "label": "Det nummer, kunden kender den under",
      "kept": "Adminium gemmer betalingerne",
      "keptHelp": "Adminium registrerer hver betaling på dens række. Dine tabeller forbliver, som de er.",
      "own": "Denne tabel har sin egen betalingstabel",
      "ownHelp": "Hver betaling skrives som en række i en tabel, du vælger.",
      "paymentsTable": "Betalingstabel",
      "link": "Kolonnen, der angiver posten",
      "date": "Dato",
      "wayToPay": "Betalingsmåde",
      "methodValues": "Hvordan hver betalingsmåde skrives",
      "note": "Note",
      "voided": "Annulleringsflag",
      "unique": "Unik for hver betaling",
      "uniqueHelp": "Adminium bruger den, så en betaling aldrig skrives to gange.",
      "ownUnit": "Betalingstabellen tæller i",
      "balance": "Saldokolonne i {table}",
      "balanceNeeded": "En tabel med egne betalinger angiver sin saldo, ellers ville en betalt post stadig se ud til at skylde.",
      "optional": "Valgfrit",
      "statusPaid": "Når den er betalt fuldt ud, sæt status til",
      "statusColumn": "Statuskolonne",
      "statusPaidValue": "Værdi, når den er betalt fuldt ud",
      "statusRefunded": "Når den er refunderet fuldt ud, sæt status til",
      "statusNoValues": "Giv denne kolonne en liste med værdier (i tabellens skema) for at bruge den som status.",
      "leaveAsIs": "Lad den være",
      "pageFields": "Kolonner, der må vises på betalingssiden",
      "personal": "Personlig: vises aldrig",
      "amountShown": "Beløb og valuta vises altid.",
      "email": "Kundens e-mail (til at sende betalingslinket)",
      "country": "Kundens land",
      "countryHelp": "Bruges af reglerne under Betalingsmåder.",
      "preview": "Forhåndsvisning",
      "previewOf": "Tre rækker fra {table}",
      "previewSummary": "{count, plural, one {# problem} other {# problemer}}",
      "previewWaiting": "Vælg beløbet for at se tre rækker.",
      "previewIncomplete": "Gør valgene ovenfor færdige for at se tre rækker.",
      "becomes": "når den er betalt, bliver {column} til {value}",
      "back": "Tilbage",
      "stepOf": "Trin {step} af 3",
      "next": "Næste",
      "turnOn": "Slå betalinger til",
      "needsSaving": "Skal sættes op igen",
      "on": "Kan betales",
      "paused": "Sat på pause",
      "intoOwn": "Til sin egen betalingstabel",
      "keptShort": "Adminium gemmer betalingerne",
      "pauseLabel": "Betalinger for {table}",
      "stop": "Stop",
      "stopTitle": "Stop betalinger for {table}?",
      "stopBody": "Dens rækker kan ikke længere betales, og betalingslinks, der allerede er sendt, holder op med at virke. Betalinger, der allerede er foretaget, forbliver registreret.",
      "keep": "Behold den betalbar",
      "title": "Hvad der kan betales",
      "intro": "Kunder kan betale en række fra disse tabeller med et betalingslink.",
      "setUp": "Sæt en tabel op",
      "done": "{table} kan betales nu.",
      "empty": "Ingen tabel kan betales endnu. Sæt en op, eller installer en app i fakturaformatet.",
      "canBePaid": "Kan betales",
      "actions": "Handlinger",
      "ready": "Klar",
      "builtOn": "Bygget på fakturaformatet",
      "needsUpdate": "Bygget på fakturaformatet. Onlinebetalinger kræver appens opdatering; manuelle betalinger virker.",
      "previewHidden": "Rækker vises kun for en, der må sætte denne tabel op.",
      "fromApp": "Fra {app} · slås til og fra under Apps"
    },
    "page": {
      "logoType": "Logoet skal være et PNG-, JPEG- eller WebP-billede.",
      "saved": "Betalingsside gemt",
      "title": "Hvad kunderne ser",
      "intro": "Navn, logo og kontakt på hver betalingsside.",
      "shopName": "Butikkens navn",
      "shopNameNeeded": "Betalingssiden skal have et navn.",
      "logo": "Logo",
      "noLogo": "Intet logo endnu",
      "logoUploaded": "Logo uploadet",
      "upload": "Upload et logo",
      "removeLogo": "Fjern logoet",
      "logoHelp": "PNG, JPEG eller WebP. Kvadratisk virker bedst.",
      "email": "Kontakt-e-mail",
      "emailInvalid": "Skriv en adresse som hello@example.com.",
      "phone": "Kontakttelefon",
      "country": "Butikkens land",
      "countryHelp": "En kode på to bogstaver, som DE. Reglerne under Betalingsmåder bruger den, når kundens land ikke er kendt.",
      "countryInvalid": "Skriv en kode på to bogstaver, som DE.",
      "lines": "Vis fakturaens linjer på betalingssiden",
      "providerBranding": "Kunderne ser også navnet og logoet, der er angivet i dit dashboard hos Stripe, på siden hos Stripe.",
      "logoPending": "Logo uploadet. Gem for at bruge det på betalingssiden.",
      "where": "Hvor kunderne betaler",
      "whereStaff": "(din personaleadresse)",
      "whereCustomer": "(din kundeadresse)",
      "whereNote": "Betalingslinks bruger altid den adresse, du vælger her.",
      "whereNone": "Angiv først denne servers offentlige adresse: Betalingslinks skal have en adresse, som kunderne kan nå.",
      "previewTitle": "Forhåndsvisning · faktura",
      "previewFrame": "Forhåndsvisning af betalingssiden",
      "openPreview": "Åbn en fuld forhåndsvisning",
      "previewNote": "Kun for personale. Den bruger en fiktiv betalingstjeneste og flytter ingen penge.",
      "previewFailed": "Den fulde forhåndsvisning kunne ikke åbnes. Prøv igen."
    },
    "way": {
      "card": "Kort",
      "sepa": "SEPA-betalingsservice",
      "bankTransfer": "Bankoverførsel",
      "cashOnDelivery": "Efterkrav",
      "other": "En anden manuel betalingsmåde",
      "acssDebit": "Forhåndsgodkendt debitering (Canada)",
      "stripeTransfer": "Bankoverførsel (Stripe)",
      "krCard": "Koreanske kort",
      "crypto": "Krypto"
    },
    "test": {
      "title": "Send en testbetaling",
      "intro": "Åbner betalingssiden for en fiktiv faktura på {amount} i en ny fane.",
      "send": "Send en testbetaling",
      "waitingStripe": "Venter på betalingen på betalingssiden. Brug testkortet {card} fra Stripe.",
      "waitingPaypal": "Venter på betalingen på betalingssiden. En testbetaling kræver et login til en sandbox-køber: Testing tools → Sandbox accounts på udviklerwebstedet hos PayPal.",
      "again": "Åbn betalingssiden igen",
      "took": "{service} modtog {amount} (Test)",
      "webhook": "webhooken kom frem",
      "noWebhook": "ingen webhook kom frem: Betalingen blev fundet ved at spørge efter den",
      "wouldRecord": "dette ville blive registreret: én betaling på {amount}.",
      "wouldRecordWith": "dette ville blive registreret: én betaling på {amount}, {paidWith}.",
      "nothingWritten": "Der blev ikke skrevet noget i dine tabeller.",
      "noWay": "Kunderne ser først denne tjeneste, når en betalingsmåde er slået til under “Betalingsmåder”.",
      "openWays": "Åbn Betalingsmåder"
    },
    "activity": {
      "state": {
        "started": "Startet",
        "paid": "Betalt",
        "waiting": "Venter på banken",
        "failed": "Gik ikke igennem",
        "expired": "Udløbet",
        "refunded": "Refunderet",
        "refundFailed": "Refundering mislykkedes",
        "disputed": "Indsigelse"
      },
      "service": {
        "demo": "Demotjeneste"
      },
      "way": {
        "card": "Kort",
        "sepa": "SEPA-direkte debitering"
      },
      "noRecord": "en post, der ikke findes længere",
      "flag": {
        "notRecorded": "Betalt hos {service}, ikke registreret: {record} · {amount}.",
        "moreThanDue": "Betalt, men mere end der nu skyldes: {service} trak {taken} for {record}.",
        "otherCurrency": "Betalt, men i en anden valuta: {service} trak {taken}, fakturaen lød på {asked}.",
        "otherCurrencyRecord": "Betalt, men i en anden valuta: {service} trak {taken}, {record} bad om {asked}.",
        "amountDiffers": "Betalt, men beløbet afviger: {service} trak {taken}, fakturaen lød på {asked}.",
        "amountDiffersRecord": "Betalt, men beløbet afviger: {service} trak {taken}, {record} bad om {asked}.",
        "refundedThereNoRecord": "Refunderet i dashboardet hos {service}: {amount}. Registreret.",
        "refundedThere": "Refunderet i dashboardet hos {service}: {amount} på {record}. Registreret.",
        "refundNotWritten": "Refunderet {amount}, men det kunne endnu ikke skrives på {record}. Det prøves igen af sig selv.",
        "refundRecordGone": "Refunderet {amount}, men betalingen, der refunderes, findes ikke længere på {record}. Intet blev skrevet.",
        "refundPastPaid": "Refusionerne på {record} er nu større end det betalte. Posten viser det betalte som refunderet, og ikke mere.",
        "refundOtherCurrency": "Refunderet {amount} hos {service}, i en anden valuta end {record} blev betalt i. Intet blev skrevet på posten.",
        "voided": "Betalt efter at fakturaen blev annulleret: {record} · {amount}.",
        "voidedRecord": "Betalt efter at posten blev fjernet eller annulleret: {record} · {amount}.",
        "modeMismatch": "Ikke godtaget: {service} svarede i den anden tilstand (test eller live) for {record} · {amount}. Intet blev registreret.",
        "paidTwice": "Betalt to gange: en betaling for {record} · {amount} kom, mens en anden var på vej. Begge er registreret.",
        "waitingLong": "Har ventet på banken i {days} dage: {record} · {amount}.",
        "waitingLongWay": "Har ventet på banken i {days} dage: {record} · {amount} ({way}).",
        "statusRefused": "Betalt og registreret, men {record} blev ikke sat til betalt: {reason} Flyt den i appen, eller refundér betalingen.",
        "recordChanged": "En registreret betaling er ændret: {record} · {amount} står ikke længere som før.",
        "disputed": "Indsigelse: {record} · {amount}. Besvar den i {service}-dashboardet.",
        "disputeLost": "Indsigelse tabt: {amount} gik tilbage til kunden på {record}. Registreret som en refusion.",
        "refundOwed": "Refundering skyldes: {record} · {amount} blev annulleret, og refunderingen startede ikke af sig selv. Giv pengene tilbage, eller markér den som tjekket."
      },
      "why": {
        "alreadyPaid": "Fakturaen var allerede betalt fuldt ud.",
        "alreadyPaidRecord": "Posten var allerede betalt fuldt ud.",
        "notTaken": "{service} oplyste ikke, hvad der blev trukket.",
        "notSent": "Fakturaen var ikke sendt endnu.",
        "refused": "Dens tabel tog ikke imod betalingen."
      },
      "story": {
        "refundThere": "Refunderet i dashboardet hos {service}: {amount}",
        "refundDispute": "Indsigelsen tabt — {amount} gik tilbage til kunden",
        "refundStarted": "Refundering af {amount} startet",
        "refunded": "{service} melder: refunderet",
        "refundFailed": "{service} melder: refunderingen mislykkedes",
        "refundApplied": "Postens saldo følger den",
        "startedFor": "Startet på {amount}",
        "started": "Startet",
        "onPayPage": "Venter på, at kunden bliver færdig på siden hos {service}",
        "waiting": "{service} melder: venter på banken",
        "failed": "{service} melder: gik ikke igennem",
        "nothingTaken": "Der blev ikke trukket noget",
        "expired": "Betalingen hos {service} udløb, før den blev betalt",
        "left": "Kunden forlod siden hos {service}",
        "abandoned": "Betalingen blev aldrig åbnet",
        "paidAmount": "{service} melder: {amount} betalt",
        "paid": "{service} melder: betalt",
        "recorded": "Registreret",
        "notRecorded": "Ikke registreret: skal ses på",
        "disputed": "Kortholderen har gjort indsigelse",
        "disputeAnswer": "Besvar den i {service}-dashboardet",
        "disputeClosed": "Indsigelsen er lukket. Udfaldet står i {service}-dashboardet.",
        "disputeWon": "Indsigelsen blev vundet.",
        "disputeLost": "Indsigelsen blev tabt: pengene gik tilbage til kunden.",
        "refundDisputeWon": "Indsigelsen vundet — {amount} kom tilbage",
        "refundAuto": "Refunderet af sig selv efter en gratis annullering: {amount}",
        "refundInApp": "Refundering af {amount} startet fra appens egen refundering"
      },
      "checkedBy": "Tjekket af {name}",
      "someone": "nogen",
      "checkedByNote": "Tjekket af {name} · {note}",
      "checkedByYou": "Tjekket af dig",
      "checkedByYouNote": "Tjekket af dig · {note}",
      "markChecked": "Markér som tjekket",
      "toast": {
        "checked": "Markeret som tjekket",
        "copied": "Kopieret",
        "copyFailed": "Kunne ikke kopiere. Markér teksten, og kopiér den.",
        "downloaded": "{file} hentet",
        "exportFailed": "Kunne ikke eksportere. Prøv igen.",
        "refundRequested": "Refundering af {amount} anmodet.",
        "refundFailed": "Refunderingen af {amount} mislykkedes: {reason}"
      },
      "cancel": "Annuller",
      "noteRequired": "Note (påkrævet)",
      "note": "Note",
      "noteHelp": "Noten bliver på denne række for alle, der kan se aktiviteten.",
      "notePlaceholder": "Hvad tjekkede du?",
      "noteNeeded": "Skriv, hvad du tjekkede.",
      "needsLook": "Skal ses på",
      "nothingNeedsLook": "Intet skal ses på.",
      "silentNever": "Der er endnu ikke kommet nogen webhook fra {service}. Adminium fandt en betaling ved at spørge {service}.",
      "silent": "Ingen webhook fra {service} i {hours, plural, one {# time} other {# timer}}. Adminium fandt en betaling ved at spørge {service}.",
      "openSetup": "Åbn opsætning",
      "loadFailed": "Betalingerne kunne ikke indlæses",
      "tryAgain": "Prøv igen",
      "refundOf": "Refundering",
      "id": {
        "attempt": "Forsøgs-id",
        "checkout": "Checkout-id hos {service}",
        "payment": "Betalings-id hos {service}",
        "refund": "Refunderings-id hos {service}"
      },
      "payment": "Betaling",
      "close": "Luk",
      "col": {
        "way": "Betalingsmåde",
        "service": "Tjeneste",
        "record": "Post",
        "when": "Hvornår",
        "what": "Hvad",
        "amount": "Beløb",
        "state": "Status",
        "mode": "Test eller live"
      },
      "whatHappened": "Hvad der skete",
      "ids": "Id'er",
      "copyId": "Kopiér {label}",
      "all": "Al aktivitet",
      "allSub": "Betalingsforsøg, betalinger og refunderinger",
      "filter": {
        "state": "Status",
        "allStates": "Alle statusser",
        "service": "Tjeneste",
        "allServices": "Alle tjenester",
        "way": "Betalingsmåde",
        "allWays": "Alle måder",
        "mode": "Test / Live",
        "allModes": "Test og live",
        "from": "Fra",
        "to": "Til"
      },
      "export": "Eksportér CSV",
      "loading": "Indlæser betalinger",
      "noMatch": "Ingen betalinger passer til disse filtre.",
      "clearFilters": "Ryd filtre",
      "emptyTitle": "Ingen betalinger endnu.",
      "emptyBody": "Når kunder betaler, vises det her.",
      "older": "Indlæs ældre betalinger",
      "viewOnly": "Du kan se betalinger. Bed en, der administrerer betalinger, om at handle.",
      "countLabel": "{count, plural, one {# skal ses på} other {# skal ses på}}",
      "refundAmount": "Refundér {amount}",
      "refund": "Refundér"
    },
    "live": {
      "ready": "Live-nøglen virker",
      "readyBody": "Når live-betalinger slås til, betaler kunderne rigtigt. Alle testlinks holder så op med at virke.",
      "on": "Live er slået til",
      "firstPayment": "Første live-betaling kom {when}",
      "unproven": "Live er slået til, men webhooken er ikke bekræftet endnu.",
      "unprovenBody": "Adminium spørger {provider} oftere, indtil den første live-hændelse kommer.",
      "turnOff": "Slå live-betalinger fra",
      "turnOn": "Slå live-betalinger til",
      "confirmTitle": "Slå rigtige betalinger til?",
      "confirmBody": "Kunderne betaler rigtige penge med {provider}. Alle testlinks holder op med at virke, og testbetalingssider, der stadig er åbne, lukkes."
    },
    "disconnect": {
      "title": "Afbryd {provider}?",
      "waiting": "{count, plural, one {# betaling venter} other {# betalinger venter}} stadig på banken",
      "refundable": "{count, plural, one {# betaling} other {# betalinger}} kan stadig refunderes",
      "choice": "Hvad skal der ske",
      "stop": "Stop nye betalinger",
      "stopBody": "Ingen nye betalinger starter. Adminium beholder nøglen for at afslutte ventende betalinger og give refusioner.",
      "remove": "Fjern nøgler",
      "removeBody": "Sletter nøglerne til {provider} fra denne server. Adminium kan så ikke længere afslutte betalinger eller give refusioner.",
      "removeWaiting": "{count, plural, one {# betaling venter} other {# betalinger venter}} stadig på banken. Fjern nøglerne alligevel? De skal så afsluttes manuelt.",
      "settle": "Ja, fjern nøglerne og afslut {count, plural, one {den # betaling} other {de # betalinger}} manuelt",
      "roll": "At fjerne nøglen her annullerer den ikke hos {provider}. Forny for en sikkerheds skyld nøglen i dit dashboard hos {provider}.",
      "cancel": "Annuller",
      "typeName": "Skriv {provider} for at bekræfte"
    },
    "menu": {
      "check": "Tjek nøglerne igen",
      "disconnect": "Afbryd …"
    },
    "clock": {
      "title": "Denne servers ur går {seconds} sekunder forkert i forhold til uret hos {provider}.",
      "body": "Indstil servertiden automatisk (NTP). Efter fem minutter afvises betalingsbeskeder fra {provider}."
    },
    "menuLabel": "Mere for {service}",
    "apps": {
      "title": "Apps, der kan tage imod betalinger",
      "sub": "Hver installeret app, der kan bede kunder om at betale. Betalinger er slået fra, indtil du slår dem til.",
      "line": "Kunderne betaler for: {tables}",
      "needsUpdate": "Opdater appen for at tage imod betalinger igen.",
      "connectFirst": "Tilslut først en betalingstjeneste",
      "canTake": "Kan tage imod betalinger",
      "on": "Til",
      "off": "Fra",
      "confirmTitle": "Slå betalinger til for {app}?",
      "confirmBody": "{app} vil bede sine kunder om at betale online via de betalingstjenester, du har tilsluttet. Du kan slå det fra når som helst.",
      "cancel": "Annuller",
      "switchOn": "Slå til",
      "toastOn": "Betalinger er slået til for {app}.",
      "toastOff": "Betalinger er slået fra for {app}.",
      "empty": "Ingen installeret app tager imod betalinger endnu.",
      "viewOnly": "Du kan se betalinger. Bed en, der administrerer betalinger, om at handle.",
      "tryAsCustomer": "Prøv {app} som kunde"
    },
    "publicPaused": {
      "title": "Betalinger fra dine apps er sat på pause indtil {time}",
      "body": "Kort blev afvist fra mange adresser inden for en time. Det ligner, at nogen tester stjålne kort. Dine apps tilbyder imens deres andre betalingsmåder; betalingslinks, du sender, virker stadig.",
      "resume": "Genoptag nu"
    },
    "rehearsal": {
      "title": "TEST · Prøvekørsel til {time}",
      "body": "Ordrer, du laver i dine apps, er eksempeldata, og du betaler for dem med testbetalinger. Deres e-mails kommer til dig. Fjern eksempeldata fjerner dem alle.",
      "stop": "Stop prøvekørslen"
    },
    "readers": {
      "pairTitle": "Par en kortlæser",
      "service": "Tjeneste",
      "mode": "Tilstand",
      "test": "Test",
      "live": "Live",
      "name": "Navn",
      "namePh": "Forreste disk",
      "location": "Placering",
      "enterCode": "Skriv koden, som læseren viser",
      "showCode": "Skriv denne kode på læseren, og tryk derefter på Færdig: {code}",
      "waiting": "Læseren har ikke taget koden endnu.",
      "next": "Næste",
      "done": "Færdig",
      "lastSeen": "Sidst set {when}",
      "online": "Online",
      "offline": "Offline",
      "unpair": "Fjern parring",
      "viewOnly": "Parring af kortlæsere kræver tilladelsen “Opsæt betalinger”.",
      "title": "Kortlæsere",
      "sub": "Læsere ved jeres disk. Hver kasse vælger sin læser i sine egne indstillinger.",
      "pair": "Par en læser",
      "empty": "Ingen kortlæser er parret endnu."
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, one {Et dokument venter på en opdatering af en tilføjelse} other {# dokumenter venter på en opdatering af en tilføjelse}}",
      "item": "{document}: {addOn} laver det ikke endnu. Det oprettes, når {addOn} er opdateret."
    }
  },
  "privacy": {
    "erasedPerson": "Slettet person",
    "notice": {
      "httpsOnly": "Brug en adresse, der starter med https, f.eks. https://www.example.com/privacy.",
      "loadFailed": "Privatlivsindstillingerne kunne ikke indlæses. Prøv igen.",
      "saved": "Gemt",
      "saveFailed": "Privatlivserklæringen blev ikke gemt. Prøv igen.",
      "unset": "Udfyld begge: de vises på hver formular, i chatten og i cookiebanneret, når de kommer.",
      "heading": "Privatlivserklæring",
      "name": "Virksomhedens navn",
      "namePlaceholder": "Din virksomheds juridiske navn",
      "url": "Adresse på privatlivserklæringen",
      "help": "Vises på hver formular, i chatten og i cookiebanneret.",
      "save": "Gem",
      "dpo": "Kontakt om databeskyttelse (valgfrit)",
      "dpoPlaceholder": "privatliv@dit-firma.dk",
      "dpoHelp": "Hvem folk skriver til om deres oplysninger, fx jeres databeskyttelsesrådgiver. Nævnt i den e-mail, der fortæller en fundet person, hvor oplysningerne kom fra.",
      "dpoError": "Brug én e-mailadresse, fx privacy@example.com.",
      "peopleFoundHeading": "Jeres privatlivserklæring skal også nævne",
      "peopleFoundSources": "{addOn} gemmer folks arbejdsoplysninger. Sig, hvor de kommer fra:",
      "peopleFoundWebsite": "Virksomhedens egen hjemmeside",
      "peopleFoundRecipients": "Og hvem der modtager det, der søges efter: {hosts}"
    },
    "person": {
      "locked": "Denne server kan ikke læse sine adressenøgler (dens hemmelighed er ændret), så ingen kan findes eller slettes. Spørg den, der driver serveren.",
      "staffAddress": "Denne adresse tilhører en medarbejder her. Kun en, der administrerer privatliv for hele serveren, kan slå den op eller slette den.",
      "copyOf": "{label} (kopier af dem)",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "Samtykkehistorik",
        "stopList": "Listen „Ingen e-mails“",
        "campaignMail": "Kampagne-e-mails",
        "campaignFailures": "Kampagneudsendelser, der fejlede",
        "documents": "Dokumenter",
        "invoices": "Fakturaer",
        "payments": "Betalinger",
        "paymentEvents": "Beskeder fra betalingstjenesterne",
        "automationRuns": "Regelkørsler",
        "notifications": "Notifikationer til personalet",
        "files": "Filer på deres rækker",
        "appRows": "Rækker i en app",
        "answers": "Formularsvar",
        "invitations": "Invitationer til undersøgelser",
        "answerFiles": "Filer sendt med formularsvar",
        "reviews": "Anmeldelser"
      },
      "onList": "ja",
      "rows": "{count, plural, one {# række} other {# rækker}}",
      "entries": "{count, plural, one {# post} other {# poster}}",
      "group": {
        "gave": "Hvad de har givet dig",
        "agreed": "Hvad de har sagt ja til eller bedt om",
        "held": "Hvad virksomheden gemmer om dem"
      },
      "notAddress": "Det er ikke en e-mailadresse. Skriv en som navn@firma.dk.",
      "findFailed": "Søgningen blev ikke færdig. Prøv igen.",
      "downloadQueued": "Downloaden bliver lavet. Den vises under Downloads, når den er klar.",
      "downloadFailed": "Downloaden kunne ikke bestilles. Prøv igen.",
      "q": "E-mailadresse",
      "find": "Find",
      "done": "Slettet. Gemt i auditloggen.",
      "filesFailed": "{count, plural, one {# fil kunne ikke slettes fra lageret. Slet igen for at prøve en gang til.} other {# filer kunne ikke slettes fra lageret. Slet igen for at prøve en gang til.}}",
      "none": "Intet her for den adresse.",
      "noneSub": "Tjek stavningen, eller prøv en anden adresse, personen har brugt.",
      "audit": "Åbn auditloggen",
      "nameAt": "{name} · {company}",
      "openLabel": "Åbn {what}",
      "open": "Åbn",
      "download": "Download alt",
      "downloadSub": "En .zip med JSON- og CSV-filer.",
      "erase": "Slet…",
      "answers": "{count, plural, one {# svar} other {# svar}}",
      "invitations": "{count, plural, one {# invitation} other {# invitationer}}",
      "files": "{count, plural, one {# fil} other {# filer}}",
      "chats": "{count, plural, one {# samtale} other {# samtaler}}",
      "chatMessages": "{count, plural, one {# besked} other {# beskeder}}",
      "reviews": "{count, plural, one {# anmeldelse} other {# anmeldelser}}"
    },
    "erase": {
      "goes": {
        "people": "{count, plural, one {# række} other {# rækker}} i {label}",
        "copy": "{count, plural, one {# kopi} other {# kopier}} i {label}",
        "outbox": "{count, plural, one {# e-mail} other {# e-mails}} i {label}",
        "consent": "{count, plural, one {# samtykkepost} other {# samtykkeposter}}",
        "campaignMail": "{count, plural, one {# kampagne-e-mail} other {# kampagne-e-mails}}",
        "files": "{count, plural, one {# fil} other {# filer}}",
        "answers": "{count, plural, one {# formularsvar} other {# formularsvar}} i {label}",
        "invitations": "{count, plural, one {# invitation til en undersøgelse} other {# invitationer til undersøgelser}} i {label}, gemt uden adressen",
        "answerFiles": "{count, plural, one {# fil} other {# filer}} sendt med formularsvar i {label}",
        "chats": "{count, plural, one {# chatsamtale} other {# chatsamtaler}} i {label}, med deres beskeder",
        "foundPeople": "{count, plural, one {# post} other {# poster}} om, hvor de blev fundet, i {label}, med de e-mails, der fortalte dem det",
        "reviews": "{count, plural, one {# anmeldelse} other {# anmeldelser}} i {label}, beholdt uden navn"
      },
      "stays": {
        "forGood": "Gemmes for altid.",
        "days": "{count, plural, one {Gemmes i # dag.} other {Gemmes i # dage.}}",
        "doNotEmail": "Deres adresse bliver på listen „Ingen e-mails“ som en kode, så de aldrig får e-mail igen.",
        "lawHealth": "{count, plural, one {# række} other {# rækker}} i {label}, fordi sundhedslovgivningen kræver dem.",
        "lawContract": "{count, plural, one {# række} other {# rækker}} i {label}, fordi en kontrakt kræver dem.",
        "lawSafety": "{count, plural, one {# række} other {# rækker}} i {label}, fordi sikkerhedslovgivningen kræver dem.",
        "lawTax": "{count, plural, one {# række} other {# rækker}} i {label}, fordi skattelovgivningen kræver dem.",
        "documents": "{count, plural, one {# dokument, som det blev sendt.} other {# dokumenter, som de blev sendt.}}",
        "invoices": "{count, plural, one {# faktura, fordi skattelovgivningen kræver den.} other {# fakturaer, fordi skattelovgivningen kræver dem.}}",
        "payments": "{count, plural, one {# betalingspost.} other {# betalingsposter.}}",
        "paymentEvents": "{count, plural, one {# besked fra en betalingstjeneste.} other {# beskeder fra betalingstjenesterne.}}",
        "automationRuns": "{count, plural, one {# regelkørsel i reglernes historik.} other {# regelkørsler i reglernes historik.}}",
        "notifications": "{count, plural, one {# notifikation til personalet.} other {# notifikationer til personalet.}}",
        "campaignFailures": "{count, plural, one {# fejlet kampagneudsendelse, gemt med kampagnens udsendelseslog.} other {# fejlede kampagneudsendelser, gemt med kampagnens udsendelseslog.}}",
        "exports": "Dataeksporter, som personalet har lavet af en tabel, kan indeholde dem, indtil hver af dem udløber."
      },
      "mismatch": "Det er ikke den samme adresse. Skriv den igen.",
      "failed": "Sletningen blev ikke færdig. Slet igen for at gøre den færdig: det, der allerede er gjort, forbliver gjort.",
      "title": "Slet alt om denne person?",
      "cancel": "Annullér",
      "previewFailed": "Det kunne ikke afgøres, hvad en sletning ville gøre. Luk dette og prøv igen.",
      "loading": "Finder ud af, hvad der slettes…",
      "goesLabel": "Hvad der slettes",
      "nothingGoes": "Intet i apps’ tabeller eller i posten: kun det, der står under Hvad der bliver.",
      "staysLabel": "Hvad der bliver",
      "leftLabel": "Efterladt som det er",
      "leftSub": "Disse kolonner kan ikke tømmes, så deres indhold bliver:",
      "leftRows": "{count, plural, one {# række} other {# rækker}}",
      "confirm": "Skriv adressen for at bekræfte",
      "eraseForGood": "Slet for altid"
    },
    "title": "Privatliv & offentlige sider",
    "tab": {
      "notice": "Privatlivserklæring",
      "person": "En persons data",
      "keeping": "Hvor længe vi gemmer ting"
    },
    "keeping": {
      "consentHistory": "Samtykkehistorik",
      "untilErased": "Gemmes, indtil personen slettes",
      "consentWhy": "Gemmes, fordi den beviser, hvad en person har sagt ja til eller bedt om",
      "doNotEmail": "Listen „Ingen e-mails“",
      "forGood": "Gemmes for altid",
      "doNotEmailWhy": "Gemmes som en kode, når personen er slettet, så de aldrig får e-mail igen",
      "loadFailed": "Hvor længe ting gemmes, kunne ikke indlæses. Prøv igen.",
      "heading": "Hvor længe vi gemmer ting",
      "sub": "Derefter slettes hver post.",
      "what": "Hvad",
      "keptFor": "Gemmes i",
      "answers": "Formularsvar — {addOn}",
      "answersMonths": "{count, plural, one {Gemmes i # måned} other {Gemmes i # måneder}}",
      "answersUntilRemoved": "Gemmes, indtil nogen fjerner dem",
      "answersWhy": "Indstilles under indstillingerne for {addOn}. Ældre svar slettes hver nat.",
      "chatConversations": "Chatsamtaler — {addOn}",
      "chatMonths": "{count, plural, one {Gemmes i # måned} other {Gemmes i # måneder}}",
      "chatUntilRemoved": "Gemmes, indtil nogen fjerner dem",
      "chatWhy": "Indstilles under indstillingerne for {addOn}. Ældre samtaler slettes hver nat sammen med deres beskeder.",
      "views": "Visningstal",
      "viewsWhy": "Visninger af dine landingssider og formularer pr. dag. Ældre dage slettes hver nat.",
      "visits": "Sider en besøgende så",
      "visitsWhy": "Ved Pr. besøgende de sider, én besøgende så. Ældre besøg slettes hver nat, og dem alle med personen.",
      "viewsMonths": "{count, plural, one {# måned} other {# måneder}}",
      "viewsKeptFor": "Gemmes i: {what}",
      "viewsSave": "Gem",
      "viewsSaved": "Gemt",
      "viewsSaveFailed": "Hvor længe ting gemmes, blev ikke gemt. Prøv igen.",
      "foundPeople": "Fundne personer — {addOn}",
      "foundPeopleYears": "{count, plural, one {Gemmes i # år} other {Gemmes i # år}}",
      "foundPeopleWhy": "Indstillet i {addOn}s indstillinger, fra de blev fundet eller sidste gang de skrev. Den, der ikke har fået at vide, hvor oplysningerne kom fra, inden fristen, slettes da."
    },
    "downloads": {
      "processing": "Bliver lavet…",
      "ready": "Klar",
      "failed": "Fejlede",
      "expired": "Udløbet",
      "heading": "Downloads",
      "sub": "Kun du kan downloade dem. Hver slettes, når den udløber.",
      "asked": "Bestilt {when}",
      "until": "Indtil {when}",
      "getLabel": "Download filen bestilt {when}",
      "get": "Download"
    },
    "hub": {
      "heading": "Privatliv & offentlige sider",
      "body": "Din privatlivserklæring, én persons data, og hvor længe ting gemmes.",
      "cta": "Åbn privatliv"
    },
    "websites": {
      "tab": "Dine websites",
      "listHeading": "Websites, der må vise dine formularer og chatten",
      "addedBy": "Tilføjet af {name} · {date}",
      "addedOn": "Tilføjet {date}",
      "remove": "Fjern",
      "removeLabel": "Fjern {url}",
      "removed": "{url} fjernet",
      "removeFailed": "{url} blev ikke fjernet. Prøv igen.",
      "none": "Ingen endnu. En formular vises først på et andet website, når det website står på denne liste.",
      "addLabel": "Tilføj et website",
      "addHelp": "Ét website pr. linje, der starter med https://.",
      "add": "Tilføj",
      "added": "Tilføjet",
      "addFailed": "Websitesne blev ikke tilføjet. Prøv igen.",
      "line": {
        "onePerLine": "Ét website pr. linje, ingen *",
        "https": "Brug https://",
        "address": "Ikke en websiteadresse",
        "path": "Kun adressen, ingen sti",
        "self": "Det er denne servers egen adresse",
        "listed": "Står allerede på listen",
        "ok": "Klar til at blive tilføjet"
      },
      "tooMany": "Listen rummer højst {max} websites. Fjern et først.",
      "note": "Et website på listen kan vise dine formularer og chatten i en ramme. Det får aldrig adgang til dine data.",
      "embedHeading": "Sæt det på dit website",
      "copy": "Kopiér",
      "copied": "Kopieret",
      "copyLabel": "Kopiér indlæserlinjen",
      "embedLine": "Tilføj derefter en formular eller chatten, hvor du vil have den. Hver formular har sin egen linje under fanen Del.",
      "loadFailed": "Websitesne kunne ikke indlæses. Prøv igen.",
      "reach": {
        "heading": "Kan besøgende nå dine offentlige sider?",
        "checked": "Tjekket {when}",
        "ok": "Besøgende kan nå {origin}",
        "badge": {
          "reachable": "Kan nås",
          "proxy": "Proxyindstilling",
          "noAddress": "Ingen adresse"
        },
        "proxy": "Denne server står bag en proxy, der skjuler de besøgendes adresser, så grænser for formularer kan ikke virke. Sæt {setting}.",
        "ask": "Bed den, der driver serveren, om at sætte det og genstarte den.",
        "noAddress": "Denne server har ingen offentlig https-adresse. Formularer, chat og afmeldingslinks skal bruge en.",
        "address": "Denne servers offentlige adresse:",
        "notSet": "(ikke angivet)",
        "setIt": "Angiv den",
        "checkAgain": "Tjek igen",
        "loadFailed": "Det kunne ikke tjekkes, om besøgende kan nå denne server. Prøv igen."
      }
    },
    "reach": {
      "proxyUnchecked": "Hvis besøgende når denne server gennem en proxy eller en load balancer, ser de “ikke tilgængelig”, indtil serveren får besked på at stole på den. Din udbyders vejledning forklarer hvordan."
    },
    "counting": {
      "tab": "Optælling af besøgende",
      "loadFailed": "Optællingen af besøgende kunne ikke indlæses. Prøv igen.",
      "heading": "Sådan tælles besøgende",
      "sub": "På dine landingssider og formularer. Chatten tælles ikke.",
      "offTitle": "Fra",
      "offDesc": "Intet tælles.",
      "countsTitle": "Kun tal",
      "countsDesc": "Hvor mange gange hver side og hvert trin blev set. Ingen cookie, intet banner. Det er visninger, ikke personer; kendte bots er udeladt.",
      "visitorTitle": "Pr. besøgende",
      "visitorDesc": "Husker hvilke af dine sider én besøgende så, og knytter det til dem, hvis de sender en formular. Spørger først med et banner; intet gemmes, før de siger ja.",
      "default": "Standard",
      "needsNotice": "Angiv din privatlivspolitik først: banneret linker til den.",
      "setNotice": "Angiv privatlivspolitikken",
      "since": "Optællingen startede {date}.",
      "offNow": "Optællingen er slået fra. Det, der er talt, bliver, indtil dets tid er gået.",
      "keptCounts": "Gemmes: visningstal {counts, plural, one {# måned} other {# måneder}}.",
      "keptVisitor": "Gemmes: visningstal {counts, plural, one {# måned} other {# måneder}}; én besøgendes sider {visits, plural, one {# måned} other {# måneder}}; slettes med personen.",
      "bannerHeading": "Banneret",
      "bannerSub": "Vises på dine landingssider og formularsider, før noget om en besøgende gemmes.",
      "languageButton": "Sprog: {name}",
      "languages": "Sprogversioner",
      "editingNow": "Redigeres nu",
      "ownWords": "Din tekst",
      "defaultWords": "Standardtekst",
      "fieldTitle": "Titel",
      "fieldMessage": "Besked",
      "fieldYes": "Ja-knap",
      "fieldNo": "Nej-knap",
      "equal": "Begge knapper ser ens ud, så det er lige så nemt at sige nej som ja.",
      "preview": "Eksempel",
      "previewLabel": "Eksempel på banneret",
      "previewTag": "formularside",
      "privacyNotice": "Privatlivspolitik",
      "save": "Gem",
      "saved": "Gemt",
      "saveFailed": "Det kunne ikke gemmes. Prøv igen.",
      "cancel": "Annuller",
      "downTitle": "Stop optælling pr. besøgende?",
      "downBody": "{count, plural, one {Dette sletter nu # besøgendes sidehistorik.} other {Dette sletter nu # besøgendes sidehistorik.}}",
      "downConfirm": "Slet og gem",
      "downDone": "{count, plural, one {Gemt. # besøgendes sidehistorik blev slettet.} other {Gemt. # besøgendes sidehistorik blev slettet.}}"
    },
    "sources": {
      "visits": "Sider de så",
      "visitsCount": "{count, plural, one {# sidebesøg} other {# sidebesøg}}",
      "visitsGoes": "{count, plural, one {# sidebesøg} other {# sidebesøg}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "Anden tjeneste",
      "signingKey": "Signeringsnøgle",
      "signingKeyPaste": "Indsæt signeringsnøglen fra {service}",
      "signingKeySaved": "Signeringsnøglen er gemt.",
      "verificationKey": "Verifikationsnøgle",
      "verificationKeyPaste": "Indsæt verifikationsnøglen fra {service}",
      "verificationKeySaved": "Verifikationsnøglen er gemt.",
      "topicArn": "Topic-ARN",
      "topicArnPaste": "Indsæt topic-ARN fra {service}",
      "topicArnSaved": "Topic-ARN er gemt.",
      "setOn": "Angivet {date}",
      "failed": "Det blev ikke gemt. Prøv igen.",
      "invalid": "Det blev ikke gemt. Tjek det, du indsatte, og prøv igen.",
      "replace": "Erstat",
      "copyThese": "Kopiér disse til {service}",
      "user": "Brugernavn",
      "copyUser": "Kopiér brugernavn",
      "password": "Adgangskode",
      "copyPassword": "Kopiér adgangskode",
      "shownOnce": "Vises kun nu. „Erstat“ laver nye og stopper disse.",
      "save": "Gem",
      "title": "Afviste mails og spamrapporter",
      "body": "Din mailtjeneste giver Adminium besked, når en mail bliver afvist eller markeret som spam, og den adresse kommer på listen „Ingen e-mails“.",
      "service": "Din mailtjeneste",
      "otherNote": "Mails, der afvises under afsendelsen, fanges stadig. Tilføj andre afviste adresser manuelt til listen „Ingen e-mails“.",
      "paste": "Indsæt denne adresse i {service}",
      "noOrigin": "Angiv først adressen i e-maillinks: din mailtjeneste skal bruge den for at nå denne server.",
      "setOrigin": "Angiv adressen",
      "copyAddress": "Kopiér adresse",
      "nothingYet": "Intet er kommet endnu",
      "lastNotice": "Seneste besked {ago}"
    },
    "copied": "Kopieret til udklipsholderen.",
    "dne": {
      "why": {
        "link": "Afmeldt via link",
        "spam": "Markeret som spam",
        "bounce": "Afvist",
        "hand": "Tilføjet manuelt",
        "relayUnsubscribe": "Afmeldt via mailtjenesten",
        "oldMark": "Afmeldt, før der blev ført optegnelser",
        "leadFinder": "Indsigelse via Lead finder",
        "erased": "Slettet efter anmodning"
      },
      "addedBy": "Tilføjet af {name}",
      "leadFinder": "Lead finder",
      "add": "Tilføj adresser",
      "title": "Listen „Ingen e-mails“",
      "loadFailed": "Listen kunne ikke indlæses. Prøv igen.",
      "empty": "Der er ingen på listen endnu.",
      "search": "Søg i adresser",
      "whyLabel": "Hvorfor",
      "whyAny": "Hvorfor: alle",
      "count": "{count, plural, one {# post} other {# poster}}",
      "col": {
        "address": "Adresse",
        "why": "Hvorfor",
        "when": "Hvornår",
        "from": "Hvorfra",
        "actions": "Handlinger"
      },
      "noMatch": "Ingen poster passer.",
      "erased": "Slettet person — beholdt, så de aldrig får en mail igen",
      "remove": "Fjern",
      "more": "Vis flere",
      "added": "{added, plural, one {# adresse tilføjet} other {# adresser tilføjet}}",
      "notAddresses": "Ikke adresser, udeladt: {list}",
      "already": "{count, plural, one {# var allerede på listen} other {# var allerede på listen}}",
      "removed": "{address} er ikke længere på listen.",
      "addFailed": "Adresserne blev ikke tilføjet. Prøv igen.",
      "addresses": "Adresser",
      "onePerLine": "Én adresse pr. linje",
      "removeFailed": "Adressen blev ikke fjernet. Prøv igen.",
      "removeTitle": "Fjern fra listen?",
      "removeBody": "De får kun marketingmails igen, hvis de giver samtykke igen."
    },
    "close": "Luk",
    "cancel": "Annullér",
    "dkim": {
      "makeFailed": "Nøglen kunne ikke oprettes. Prøv igen.",
      "checking": "Tjekker {domain} i DNS …",
      "checkAgain": "Tjek igen",
      "label": "Signér marketingmails (DKIM)",
      "unusable": "Denne nøgle virker ikke længere på denne server. Opret en ny, og udgiv dens post.",
      "make": "Opret en nøgle",
      "copy": "Kopiér DNS-post",
      "found": "Fundet i DNS",
      "notFound": "Ikke fundet endnu — DNS kan tage en time"
    },
    "postal": {
      "label": "Postadresse",
      "sub": "Påkrævet for marketingmails.",
      "error": "Højst 300 tegn."
    },
    "replyTo": {
      "label": "Svar på marketingmails går til",
      "error": "Angiv én e-mailadresse, f.eks. hello@example.com."
    },
    "dns": {
      "unchecked": "DNS kunne ikke forespørges",
      "asking": "Spørger DNS …"
    },
    "heading": "Marketingmails",
    "freeMail": "Kan ikke sende marketingmails: brug dit eget domæne.",
    "dmarc": {
      "label": "DMARC",
      "found": "Fundet:",
      "notFound": "Ikke fundet",
      "howTo": "Sådan tilføjer du en DMARC-post"
    },
    "sheet": {
      "titlePlain": "E-mailindstillinger",
      "refused": "Du kan ikke ændre e-mailindstillingerne for denne tabel.",
      "loadFailed": "Indstillingerne kunne ikke indlæses. Prøv igen.",
      "saved": "E-mailindstillingerne er gemt.",
      "saveFailed": "Indstillingerne blev ikke gemt. Prøv igen.",
      "title": "E-mailindstillinger for {table}",
      "subtitle": "{table} — {app}",
      "canEmail": "Kan mailes fra kampagner",
      "emailColumn": "E-mailkolonne",
      "nameColumn": "Navnekolonne",
      "existingHeading": "Eksisterende kunder",
      "existing": "Eksisterende kunder må få marketingmails uden at sætte et flueben",
      "existingBody": "I Storbritannien, EU og Canada (i to år efter et køb) må du maile dine egne kunder om lignende ting, hvis du gav dem mulighed for at sige nej, da du fik deres adresse, og i hver mail. Det gælder ikke overalt:",
      "guide": "se vejledningen",
      "customer": "Hvem tæller som kunde",
      "tick": "Jeg tilbød en måde at sige nej på, da vi fik deres adresse",
      "save": "Gem"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "Adresse",
        "detail": "Detaljer",
        "person": "Person",
        "state": "Status",
        "time": "Tidspunkt"
      },
      "csv": "Download CSV",
      "detail": {
        "afterSending": "Efter afsendelse",
        "otherService": "din mailtjeneste",
        "reportedBy": "Meldt af {service}",
        "willRetry": "{reason} — prøver igen"
      },
      "empty": "Ingen med denne status.",
      "filter": {
        "all": "Alle",
        "bounced": "Afvist",
        "failed": "Mislykket",
        "sent": "Sendt",
        "skipped": "Sprunget over",
        "spam": "Markeret som spam",
        "unsubscribed": "Afmeldt",
        "waiting": "Venter",
        "notSent": "Ikke sendt"
      },
      "filterLabel": "Filtrer efter status",
      "loadFailed": "Udsendelsesloggen kunne ikke indlæses. Prøv igen.",
      "more": "Vis flere",
      "runOf": "Sendt {when}",
      "search": "Søg efter personer eller adresser",
      "state": {
        "bounced": "Afvist",
        "failed": "Mislykket",
        "sent": "Sendt",
        "skippedAddressChanged": "Sprunget over — adressen er ændret",
        "skippedErased": "Sprunget over — slettet efter anmodning",
        "skippedList": "Sprunget over — listen „Ingen e-mails“",
        "skippedMailOff": "Sprunget over — har slået kampagnemails fra",
        "skippedNotAgreed": "Sprunget over — har ikke givet samtykke",
        "skippedNotMarked": "Sprunget over — fik ikke mulighed for at sige nej",
        "skippedOutOfReach": "Sprunget over — ikke længere inden for rækkevidde",
        "skippedNotTold": "Sprunget over — fundet person, endnu ikke informeret",
        "skippedReserved": "Sprunget over — testadresse",
        "skippedReview": "Sprunget over — venter på gennemgang",
        "skippedSample": "Sprunget over — eksempelrække",
        "spam": "Markeret som spam",
        "unsubscribed": "Afmeldt",
        "waiting": "Venter",
        "notSent": "Ikke sendt — udsendelsen blev stoppet"
      },
      "summary": {
        "bounced": "Afvist",
        "failed": "Mislykket",
        "sent": "Sendt",
        "skipped": "Sprunget over",
        "spam": "Markeret som spam",
        "unsubscribed": "Afmeldt",
        "waiting": "Venter",
        "notSent": "Ikke sendt"
      },
      "tab": "Udsendelseslog",
      "tabEdit": "Rediger",
      "tabs": "Kampagne",
      "whichSend": "Hvilken udsendelse"
    },
    "send": {
      "allRows": "Hele {table}",
      "anHour": "i timen",
      "atMost": "Højst",
      "breakdown": {
        "awaitingReview": "afkrydset, før der blev ført optegnelser — venter på gennemgang",
        "consent": "må modtage e-mails til {purpose}",
        "doNotEmail": "på listen „Ingen e-mails“ — sprunget over",
        "existing": "eksisterende kunder",
        "noAddress": "uden adresse — sprunget over",
        "notAgreed": "har ikke givet samtykke — sprunget over",
        "notMarked": "kunder, der aldrig fik mulighed for at sige nej — sprunget over",
        "reserved": "testadresser — sprunget over",
        "sample": "eksempelrækker — sprunget over",
        "title": "Fordeling"
      },
      "clicks": "Tæl klik på links",
      "clicksHint": "Hvert link går først gennem denne server, så udsendelsesloggen kan vise, hvem der klikkede. Slået fra, indtil du slår det til.",
      "count": "{count, plural, one {# modtager} other {# modtagere}} · {skipped} sprunget over",
      "estimate": "Cirka {hours, plural, one {# time} other {# timer}} for {count, plural, one {# person} other {# personer}}.",
      "existing": "Også eksisterende kunder, der ikke satte kryds",
      "existingByOther": "Hvor loven tillader det. {name} slog dette til for {table} den {date}.",
      "existingByYou": "Hvor loven tillader det. Du slog dette til for {table} den {date}.",
      "existingSub": "Hvor loven tillader det.",
      "fast": "Så hurtigt som din mailserver tillader",
      "fix": {
        "addAddress": "Tilføj adresse",
        "changeSender": "Skift afsender",
        "checkAgain": "Tjek igen",
        "howToAdd": "Sådan tilføjer du en",
        "makeKey": "Opret en nøgle",
        "setAddress": "Angiv adressen"
      },
      "footer": {
        "business": "din virksomhed",
        "locked": "Føjes til hver marketingmail. Du kan ikke fjerne dem.",
        "noPostal": "Din postadresse (ikke angivet endnu: marketingmails venter på den)",
        "newsletter": "Afmeld nyhedsbrevet fra {business}"
      },
      "marketingLine": "Dette er en marketingmail. Hver kopi har et afmeldingslink, og listen „Ingen e-mails“ springes altid over.",
      "only": "Kun disse",
      "perHour": "Mails i timen",
      "purpose": {
        "newsletter": "Nyhedsbrev",
        "surveys": "Undersøgelser"
      },
      "refusal": {
        "dnsUnchecked": "DNS for {domain} kunne ikke spørges, så dets DMARC-post kunne ikke tjekkes. Prøv igen om lidt.",
        "freeMail": "{address} kan ikke sende marketingmails. Brug en adresse på dit eget domæne.",
        "noDmarc": "{domain} har ingen DMARC-post endnu, så marketingmails kan ikke sendes endnu.",
        "noPostalAddress": "Tilføj først din postadresse til afsenderen. Loven i mange lande kræver den i hver marketingmail.",
        "noPublicAddress": "Denne server har ingen offentlig adresse, så afmeldingslinks ville ikke virke.",
        "notAligned": "{domain} har endnu ingen af dine signeringsnøgler (DKIM) i DNS, så marketingmails kan ikke sendes endnu.",
        "yourDomain": "Dit domæne",
        "yourSender": "Din afsender"
      },
      "refused": {
        "cannotRead": "Du kan ikke længere læse {table}, så du kan ikke sende til den.",
        "cannotSend": "Du må ikke længere sende kampagner.",
        "existingOff": "Eksisterende kunder er ikke slået til for {table}.",
        "hidden": "Din rolle viser ikke adresserne i {table}, så du kan ikke sende til den.",
        "masked": "Du ser adresserne i {table} maskeret, så du kan ikke sende til den.",
        "notPeople": "{table} kan ikke modtage e-mails fra kampagner.",
        "viewGone": "Den visning findes ikke længere. Vælg en anden.",
        "viewHiddenColumn": "Den visning filtrerer efter en kolonne, din rolle ikke kan se. Vælg en anden.",
        "viewSearch": "Den visning indeholder en søgning, så den ville skrive til flere, end den viser. Vælg en anden."
      },
      "review": {
        "back": "Tilbage til „Send kampagne“",
        "card": "{count, plural, one {# person siger} other {# personer siger}} ja, men blev afkrydset, før der blev ført optegnelser. Bekræft dem før afsendelse?",
        "confirm": "Bekræft",
        "confirmed": "Bekræftet",
        "count": "{confirmed} bekræftet · {left} udeladt · {open} mangler",
        "done": "Færdig",
        "failed": "Ikke alle svar blev gemt. Prøv igen.",
        "forbidden": "Du kan ikke ændre {table}, så du kan ikke svare for personerne i den.",
        "leaveOut": "Udelad",
        "leftOut": "Udeladt",
        "listLabel": "Personer til gennemgang",
        "loadFailed": "Listen kunne ikke indlæses. Prøv igen.",
        "more": "De første {shown} af {total}: svar for dem, så kommer resten bagefter.",
        "open": "Gennemgå de {count}",
        "ticked": "Afkrydset, før der blev ført optegnelser",
        "tickedBy": "Afkrydset af {name}",
        "tickedByOn": "Afkrydset af {name} · {date}",
        "tickedOn": "Afkrydset {date}",
        "title": "Gennemgå de {count}",
        "undo": "Fortryd"
      },
      "run": {
        "frozen": "Ændringer, du laver nu, gælder for næste udsendelse, ikke denne.",
        "keep": "Bliv ved med at sende",
        "of": "{done} af {total}",
        "pause": "Sæt udsendelsen på pause",
        "pauseFailed": "Udsendelsen kunne ikke sættes på pause. Prøv igen.",
        "paused": "På pause",
        "resume": "Fortsæt udsendelsen",
        "resumeFailed": "Udsendelsen kunne ikke fortsætte. Prøv igen.",
        "sending": "Sender",
        "stop": "Stop udsendelsen",
        "stopBody": "{count, plural, one {# person får den ikke} other {# personer får den ikke}}. En stoppet udsendelse kan ikke startes igen.",
        "stopFailed": "Udsendelsen kunne ikke stoppes. Prøv igen.",
        "stopTitle": "Stop for altid?",
        "stopped": "Stoppet. {count, plural, one {# person får den ikke} other {# personer får den ikke}}.",
        "stoppedOther": "Den seneste udsendelse stoppede, før den var færdig: Personen, der sendte den, må måske ikke længere sende til denne tabel.",
        "stoppedRefused": "Den seneste udsendelse stoppede: {reason}"
      },
      "scheduledCapped": "{name} sendes {day} kl. {time}, højst {rate} i timen.",
      "settingsFor": "E-mailindstillinger for {table}",
      "speed": "Afsendelseshastighed",
      "switchedOff": "Slået fra",
      "switchedOffItem": "{table}: åbn dens e-mailindstillinger",
      "table": "Tabel",
      "tableName": "{table} — {app}",
      "tablePeople": "Personer i en tabel",
      "why": "Hvorfor du skriver",
      "withRecord": "Send til de {count} med en optegnelse",
      "dialog": {
        "cancelFailed": "Kunne ikke annulleres",
        "cancelSchedule": "Annullér tidsindstilling",
        "cancelled": "Tidsindstilling annulleret",
        "chipScheduled": "Tidsindstillet · {when}",
        "count": "{total, plural, one {# modtager} other {# modtagere}}",
        "countFailed": "Modtagerne kunne ikke tælles",
        "counting": "Tæller modtagere…",
        "done": "Færdig",
        "failed": "Kampagnen kunne ikke sendes.",
        "note": "Variabler udfyldes pr. modtager — {token} bliver til hver persons navn.",
        "now": "Nu",
        "pastTime": "Vælg et tidspunkt i fremtiden.",
        "rolesHint": "Alle, eller kun dem med de roller, du vælger.",
        "schedule": "Tidsindstil",
        "scheduleAction": "Tidsindstil kampagne",
        "scheduleAt": "Send kl.",
        "scheduledBody": "{name} sendes {when}.",
        "scheduledTitle": "Kampagne tidsindstillet!",
        "send": "Send kampagne",
        "sendTo": "Send til",
        "sending": "Sender…",
        "sentBody": "{name} er på vej til {count, plural, one {# modtager} other {# modtagere}}.",
        "sentTitle": "Kampagne sendt!",
        "title": "Send kampagne",
        "unfilled": "Intet udfylder {names}: alle modtagere ville få det, som det står. Giv det en reservetekst i editoren, eller fjern det.",
        "when": "Hvornår",
        "workspaceUsers": "Brugere på denne server"
      }
    }
  },
  "workspaceSender": {
    "title": "Afsender for {workspace}",
    "subtitle": "Mails om poster i dette arbejdsområdes databaser sendes fra denne afsender.",
    "close": "Luk",
    "loading": "Indlæser",
    "accepted": {
      "title": "Adresser, som denne server kan sende fra",
      "domains": "Enhver adresse på:",
      "addresses": "Eller præcis:"
    },
    "noMail": {
      "title": "Denne server har endnu ingen afsender",
      "body": "Konfigurer først e-mail under Indstillinger. Indtil da kan et arbejdsområde ikke have sin egen afsender.",
      "action": "Åbn e-mailindstillinger"
    },
    "name": {
      "label": "Afsendernavn",
      "helper": "Hvem mailen siger, den er fra, fx Kiln Street Pottery."
    },
    "from": {
      "label": "Afsenderadresse",
      "helper": "En adresse på et af stederne ovenfor."
    },
    "replyTo": {
      "label": "Svaradresse",
      "helper": "Hvor svar sendes hen. Lad feltet stå tomt for afsenderadressen."
    },
    "postal": {
      "label": "Postadresse",
      "helper": "Står nederst i dette arbejdsområdes marketingmails. Lad feltet stå tomt for serverens."
    },
    "sharedList": "Listen over personer, der ikke må mailes, gælder hele serveren: Den, der afmelder sig hos én virksomhed, får ingen marketingmails fra nogen virksomhed på den.",
    "refusal": {
      "notSendingDomain": "Denne server kan kun sende fra {accepted}. Brug en adresse der.",
      "noMail": "Denne server har endnu ingen afsender. Konfigurer først e-mail under Indstillinger.",
      "notAnAddress": "Skriv én e-mailadresse, fx hello@example.com."
    },
    "failed": "Afsenderen kunne ikke gemmes. Prøv igen.",
    "footer": {
      "own": "Dets mails sendes fra {from}.",
      "server": "Indtil en afsenderadresse er gemt, sendes dets mails fra serverens afsender."
    },
    "clear": "Brug serverens afsender",
    "cancel": "Annuller",
    "save": "Gem afsender",
    "docsLink": "Hvilken afsender en mail bruger"
  },
  "saveApp": {
    "step": {
      "database": "Database",
      "include": "Hvad skal med",
      "about": "Om appen",
      "check": "Tjek",
      "download": "Download"
    },
    "progress": "Fremskridt for Gem som app",
    "loading": "Læser databasen…",
    "footerStep": "Trin {n} af {total}",
    "footerStepKey": "Trin {n} af {total} · {key}",
    "include": {
      "nothingChanges": "At gemme ændrer intet på denne server.",
      "title": "Hvad skal med",
      "body": "Fjern fluebenet for at udelade noget. Rækker kommer kun med, hvor du vælger dem.",
      "searchLabel": "Søg i hvad der skal med",
      "search": "Søg i tabeller, sider, roller…",
      "nothing": "Intet at tage med",
      "showMore": "Vis {count} mere",
      "paymentsBody": "Hvilke tabeller der tager imod betalinger, og hvordan. Betalingsnøgler kommer aldrig med i filen.",
      "instanceBody": "Udseendet, logoet, sprogene, ændrede tekster og redigerede systemmails. Den nye server anvender dem kun, hvis personen, der installerer, sætter flueben ved dem.",
      "pageMade": "Som Adminium lavede den",
      "pageChanged": "Ændret i hånden",
      "pagesNote": "{total, plural, one {# side} other {# sider}}: {made} som Adminium lavede dem, {changed} ændret i hånden.",
      "brought": "Kommer med: {names}",
      "columns": "{count, plural, one {# kolonne} other {# kolonner}}",
      "rows": "{count, plural, one {# række} other {# rækker}}",
      "rowsAbout": "{count, plural, one {cirka # række} other {cirka # rækker}}",
      "rowsFor": "Rækker for {table}",
      "rowsNone": "Ingen",
      "rowsStarting": "Startrækker",
      "rowsSample": "Eksempelrækker",
      "leftOut": "Udeladt",
      "rowsNotYours": "Du kan ikke læse {table}, så dens rækker kan ikke komme med. Dens struktur kan stadig.",
      "chooseWhich": "{rows} rækker — vælg hvilke {cap}",
      "whichRows": "Hvilke {cap} rækker fra {table}",
      "pageOrder": "Sidens rækkefølge",
      "byView": "Gemt visning: {view}",
      "personal": "Personlig:",
      "included": "— med",
      "leftOutDash": "— udeladt",
      "leaveThemOut": "Udelad dem",
      "includeThem": "Tag dem med",
      "secretLike": "{count, plural, one {ligner en nøgle} other {ligner nøgler}}",
      "leaveItOut": "{count, plural, one {Udelad den} other {Udelad dem}}",
      "includeIt": "{count, plural, one {Tag den med} other {Tag dem med}}"
    },
    "done": "Færdig",
    "download": {
      "done": "{file} er downloadet",
      "failed": "Filen kunne ikke downloades",
      "button": "Download",
      "body": "{app} {version} er gemt som en fil. Download den for at installere den på en anden server.",
      "fingerprint": "Fingeraftryk",
      "copied": "Fingeraftryk kopieret",
      "copyFailed": "Fingeraftrykket kunne ikke kopieres",
      "copy": "Kopiér",
      "keep": "Opbevar fingeraftrykket sammen med filen. Den nye server beder om det for at tjekke, at filen er den, du gemte."
    },
    "cancel": "Annullér",
    "back": "Tilbage",
    "save": "Gem",
    "continue": "Fortsæt",
    "database": {
      "title": "Database",
      "body": "Én app beskriver én database.",
      "none": "Denne server har endnu ingen database tilsluttet.",
      "tables": "Tabeller: {count}",
      "other": "Andre databaser"
    },
    "about": {
      "title": "Om appen",
      "body": "Hvordan appen hedder og vises der, hvor den er installeret.",
      "name": "Navn",
      "key": "Nøgle",
      "keyFree": "Ingen anden app bruger {key}",
      "version": "Version",
      "lastSaved": "Senest gemt: {last} den {date}. Denne: {next}.",
      "description": "Beskrivelse",
      "label": "Lavet hos",
      "labelHint": "Vises der, hvor appen er installeret. Brug et navn, ikke en adresse.",
      "labelPlaceholder": "Denne servers navn",
      "nameMissing": "Giv appen et navn.",
      "keyShape": "En nøgle består af 2 til 80 små bogstaver, tal og -, og starter med et bogstav.",
      "keyTaken": "Den nøgle tilhører en app på adminium.dev. Vælg en anden.",
      "keyElsewhere": "Den nøgle blev gemt fra en anden database. Vælg en anden.",
      "versionShape": "En version er tre tal, f.eks. 1.2.0.",
      "versionSaved": "{version} er allerede gemt. En gemt version kan ikke gemmes igen.",
      "versionOlder": "{version} er ældre end {last}, den senest gemte. Brug en højere version.",
      "labelAddress": "Det ligner en adresse. Brug et navn, ikke en adresse.",
      "icon": "Ikon"
    },
    "group": {
      "tables": "Tabeller",
      "pages": "Sider",
      "roles": "Roller",
      "automations": "Automatiseringer",
      "emailTemplates": "E-mailskabeloner",
      "documents": "Dokumenter",
      "reports": "Rapporter",
      "invoiceLayouts": "Fakturalayouts",
      "scheduledReports": "Planlagte rapporter",
      "publicEndpoints": "Offentlig adgang",
      "views": "Gemte visninger",
      "payments": "Betalingsopsætning",
      "instance": "Denne servers udseende og tekster"
    },
    "views": {
      "sharedOf": "{shared} af {total} delt",
      "isShared": "Delt i appen",
      "notShared": "Ikke delt · se Tjek",
      "shared": "{shared} af {total}"
    },
    "deps": {
      "title": "Andre ting bruger {name}",
      "body": "Hvis {name} udelades, mister disse det, de peger på.",
      "group": "{group} ({count})",
      "links": "Tabeller, der linker til den ({count})",
      "leaveAll": "Udelad dem alle",
      "keepColumns": "Behold kolonnerne, fjern linkene",
      "keep": "Behold {name}"
    },
    "check": {
      "noteProblems": "Ret det, der blokerer for at gemme, for at gemme.",
      "noteSecret": "Ryd eller udelad den gemte hemmelighed for at gemme.",
      "noteChoices": "{count, plural, one {Besvar # valg for at gemme.} other {Besvar # valg for at gemme.}}",
      "body": "Hvad der kommer med i filen, og hvad der først kræver dig.",
      "blocks": "Blokerer for at gemme",
      "choices": "Kræver et valg",
      "after": "Når du har installeret",
      "info": "Til orientering",
      "checking": "Tjekker filen igen…",
      "backToInclude": "Tilbage til “Hvad skal med”",
      "afterNote": "Adgangskoder, nøgler og adresser er aldrig i filen. Den nye server viser dem, indtil de er klaret.",
      "undo": "Fortryd",
      "views": "{count, plural, one {# gemt visning tilhører en person. Gør den delt i appen for at tage den med.} other {# gemte visninger tilhører personer. Gør en visning delt i appen for at tage den med.}}",
      "answer": {
        "makeShared": "Gør delt",
        "carry": "Tag med som tekst",
        "leaveOut": "Udelad den",
        "clear": "Ryd dette felt",
        "keep": "Det er ikke en nøgle",
        "carryKey": "Hold dem unikke sammen"
      },
      "done": {
        "clear": "Feltet er tomt i filen. Intet på denne server ændres.",
        "leaveOutColumn": "Kolonnen udelades af filen. Tabellen på denne server er uændret.",
        "leaveOut": "Det udelades af filen. Intet på denne server ændres.",
        "keep": "Markeret som ikke en nøgle. Det kommer med, som det er skrevet.",
        "carry": "Det kommer med som tekst. Kolonnen på denne server er uændret.",
        "makeShared": "Den kommer med som en delt visning i appen. Her forbliver den, som den er.",
        "carryKey": "Det kommer med, så kolonnerne er unikke sammen og uden nøgle. Tabellen på denne server er uændret."
      },
      "secret": "{kind} “{item}” · {field} · indeholder en gemt hemmelighed fra denne server.",
      "secretLikely": "{kind} “{item}” · {field} · ligner en nøgle.",
      "noType": "{column} har ingen matchende type. Tag den med som tekst, eller udelad den.",
      "columnName": "{column} har et navn, som en appfil ikke kan rumme. Udelad den, eller omdøb den først.",
      "compositeKey": "{table} har en nøgle af flere kolonner sammen. Tag dem med, så de er unikke sammen, eller udelad tabellen.",
      "pageTable": "“{page}” viser en tabel, der ikke er i appen. Udelad siden, eller tag dens tabel med.",
      "emailEnglish": "“{email}” har ingen tekst på amerikansk engelsk, som en apps mails kræver. Udelad den, eller skriv en først.",
      "rowsPersonal": "{column} er personlig eller ligner en nøgle, og hver række skal have en værdi i den. Tag dens værdier med, eller udelad rækkerne fra {table}.",
      "rowsCycle": "Rækkerne i {table} kræver rækker fra en anden tabel, som kræver dem tilbage. Udelad rækkerne fra en af dem.",
      "noPage": "En app kræver mindst én side. Tag en side fra denne database med.",
      "docsLink": "Hvad hver gruppe betyder",
      "named": "{kind} “{item}”",
      "personalView": "“{view}” er en persons egen visning. Gør den til en delt visning i appen, eller udelad den.",
      "ruleEmailEnglish": "“{rule}” sender en mail uden tekst på amerikansk engelsk, som en apps mails kræver. Udelad reglen, eller skriv en først.",
      "ruleBuiltinEmail": "“{rule}” sender en indbygget mail, som ikke gemmes i en app. Udelad reglen, eller ret den først.",
      "ruleAppEmail": "“{rule}” sender en mail fra en installeret app, som ikke gemmes i denne. Udelad reglen, eller ret den først.",
      "ruleTellsPeople": "“{rule}” giver besked til personer ved navn, og en app giver besked til roller. Udelad den, eller ret den først, så den giver besked til en rolle.",
      "ruleRoles": "“{rule}” giver kun besked til roller, der ikke er i appen (en indbygget rolle eller en udeladt). Udelad den, eller ret den først, så den giver besked til en anden rolle.",
      "rowsHidden": "{column} flyttes aldrig med (en kode, som et delt link åbner sin række med, eller en kolonne, din rolle ikke læser), og hver række skal have en værdi i den. Udelad rækkerne fra {table}."
    },
    "planFailed": "Filen kunne ikke tjekkes",
    "saveFailed": "Kunne ikke gemme. Intet blev skrevet. Prøv igen.",
    "tryAgain": "Prøv igen",
    "quick": {
      "title": "Gem {database} som en app",
      "body": "Alt i {database} kommer med, uden rækker. Intet på denne server ændres.",
      "summary": "{tables, plural, one {# tabel} other {# tabeller}}, {pages, plural, one {# side} other {# sider}}, {roles, plural, one {# rolle} other {# roller}}, {automations, plural, one {# automatisering} other {# automatiseringer}} og {more, plural, one {# ting mere} other {# ting mere}}.",
      "hide": "Skjul dem",
      "show": "Vis dem",
      "viewsNote": "Gemte visninger tilhører personer, så ingen kommer med, før de er delt.",
      "checking": "Tjekker, hvad filen ville indeholde…",
      "ready": "Klar til at gemme",
      "needs": "{count, plural, one {# ting kræver et valg} other {# ting kræver et valg}}",
      "viewsNeed": "{count, plural, one {# gemt visning tilhører en person} other {# gemte visninger tilhører personer}}",
      "more": "Flere valg",
      "review": "Gennemgå valg"
    },
    "inventoryFailed": "Denne database kunne ikke læses til at gemme",
    "saved": {
      "title": "Gemt herfra",
      "emptyTitle": "Intet gemt endnu",
      "empty": "Gem som app gør en databases dashboard til en fil, du kan installere på en anden server.",
      "when": "gemt {date}",
      "by": "af {person}",
      "copy": "Kopiér fingeraftryk",
      "again": "Download igen",
      "newer": "Gem en nyere version",
      "docsLink": "Om gemte versioner",
      "notDownloadable": "Download igen er ikke tilgængelig for dig: kopien er væk, eller den indeholder noget, du ikke har rettigheder til."
    },
    "entry": {
      "button": "Gem som app",
      "which": "Hvilken database skal gemmes?",
      "tables": "{count, plural, one {# tabel} other {# tabeller}}"
    },
    "kind": {
      "table": "Tabel",
      "column": "Kolonne",
      "page": "Side",
      "view": "Gemt visning",
      "role": "Rolle",
      "automation": "Automatisering",
      "email": "E-mailskabelon",
      "document": "Dokument",
      "report": "Rapport",
      "invoice": "Fakturalayout",
      "schedule": "Planlagt rapport",
      "public": "Offentlig adgang",
      "payments": "Betalingsopsætning",
      "rows": "Rækker",
      "addOn": "Tilføjelse",
      "optionList": "Valgliste",
      "setting": "Indstilling",
      "instance": "Udseende og tekster",
      "file": "Fil",
      "app": "App"
    },
    "after": {
      "webhook": "Webadressen for “{rule}”",
      "webhookHeader": "Headerværdierne for “{rule}”",
      "addresses": "De faste adresser for “{rule}”",
      "systemGrant": "Konsolrettighederne for rollen {role} (de flyttes aldrig med)",
      "paymentKey": "Betalingsnøglerne for {item}",
      "documentRecipient": "Hvem der modtager “{document}”",
      "senders": "{count, plural, one {Afsenderadressen for # e-mailskabelon} other {Afsenderadressen for # e-mailskabeloner}}",
      "schedules": "{count, plural, one {Hvem der modtager den # planlagte rapport} other {Hvem der modtager de # planlagte rapporter}}",
      "instanceSender": "Hvem systemmailen “{email}” sendes fra",
      "addOnCredentials": "Nøglerne og adgangskoderne til {addOn}",
      "addOnSetting": "Indstillingen {setting} for {addOn}",
      "bankAccount": "Den bankkonto, en overførsel betales til (betaling via overførsel er slået fra indtil da)",
      "contact": "Kontaktadressen og telefonnummeret for “{item}”",
      "paymentLines": "Betalingslinjerne (hvor der skal betales) for “{item}”"
    },
    "info": {
      "wildcard": "{roles, plural, one {# rolle kan bruge alle tabeller.} other {# roller kan bruge alle tabeller.}} {tables, plural, one {I appen dækker de kun denne # tabel.} other {I appen dækker de kun disse # tabeller.}}",
      "builtinRoles": "{count, plural, one {Den # indbyggede rolle bliver her.} other {De # indbyggede roller bliver her.}}",
      "minVersion": "Kræver Adminium {version} eller nyere.",
      "viewNotCarried": "{table} er en visning i databasen, ikke en tabel: en app laver kun tabeller, så den udelades.",
      "tableNoColumns": "{table} har ingen kolonne, som en appfil kan rumme, så den udelades.",
      "keyFieldNotCarried": "Kolonnen, som {table} navngiver sine rækker efter, er udeladt, så målserveren navngiver dem på sin egen måde.",
      "existingCustomers": "{table} lader eksisterende kunder få marketingmails. En installation slår det aldrig til: den, der sender kampagner dér, beslutter det med sit eget flueben.",
      "keyNotUnique": "{table} tages med uden sin nøgle, og dens nøglekolonner kan ikke holdes unikke sammen.",
      "enumEmpty": "{column} tillader et tomt svar, som en appfils valgmuligheder ikke kan rumme; det udelades af listen.",
      "longText": "{column} har en længdegrænse, som en appfil ikke beholder; den flyttes med som tekst af vilkårlig længde.",
      "timestampZone": "{column} gemmer et tidspunkt uden tidszone; en appfil gør det til et tidspunkt med tidszone.",
      "keyNumbered": "{column} er en talnøgle, som databasen ikke selv tæller op; en installation får den til at tælle op.",
      "semanticNotCarried": "{column} blev markeret som en slags værdi, som en appfil ikke kan navngive; målserveren gætter den igen.",
      "uniqueTextWidth": "{column} er unik og af vilkårlig længde; en appfil giver den en længdegrænse, så alle databaser kan holde den unik.",
      "columnFieldNotCarried": "{column} beholder en indstilling kun her: en appfil kan ikke rumme den, som den er.",
      "linkRemoval": "{column} blev taget af et link, Adminium gættede; målserveren gætter sine links igen.",
      "linkTableLeftOut": "{column} linker til en tabel, der ikke er i appen, så den tages med som en almindelig kolonne.",
      "linkNotToKey": "{column} linker til en kolonne, der ikke er sin tabels ene nøgle; en appfil linker kun til en nøgle, så den tages med som en almindelig kolonne.",
      "defaultNotCarried": "{column} har en standardværdi, som databasen regner ud; en appfil kan ikke tage den med, så kolonnen på målserveren har ingen.",
      "columnRule": "{column} beholder en regel kun her: en appfil kan ikke tage den med, som den er.",
      "tableRule": "{table} beholder en regel eller indstilling kun her: en appfil kan ikke tage den med, som den er.",
      "uniqueNotCarried": "{table} holder nogle kolonner unikke sammen på en måde, som en appfil ikke kan rumme; målserveren klarer sig uden.",
      "indexNotCarried": "{table} har et indeks, som en appfil ikke kan rumme; målserveren klarer sig uden.",
      "stateRole": "Et skift mellem tilstandene i {table} er forbeholdt en rolle, der ikke er i appen; det beholder de roller, der er, eller udelades, hvis ingen er.",
      "listNotCarried": "En appfil kan ikke rumme denne liste, som den er, så den udelades.",
      "appTableRenamed": "{table} er en tabel fra en installeret app, gemt under et andet navn, så installationen kunne ikke finde den.",
      "rowsTableLeftOut": "Rækkerne fra {table} bliver her: tabellen er ikke i appen.",
      "rowsPrivate": "{table} er privat: kun de personer, dens rækker tilhører, skriver i den, så den starter tom.",
      "rowsViewGone": "Visningen valgt til {table} findes ikke længere: dens rækker vælges i nøglerækkefølge.",
      "rowsViewUnread": "Visningen valgt til {table} filtrerer på en måde, som gemningen ikke kan læse: dens rækker vælges i nøglerækkefølge.",
      "rowsFirst": "Kun de første rækker fra {table} flyttes med. Vælg en gemt visning for at vælge andre.",
      "rowsPersonalEmpty": "{column} indeholder personoplysninger eller ligner en hemmelighed: dens værdier bliver her, og rækkerne tager den med tom. Sæt flueben ved den for at tage værdierne med.",
      "rowsPersonalLeftOut": "{column} indeholder personoplysninger eller ligner en hemmelighed: dens værdier bliver her, og målserveren udfylder standardværdien. Sæt flueben ved den for at tage værdierne med.",
      "rowsPeople": "{column} indeholder eller nævner medarbejdere: personer flyttes aldrig med, så rækkerne tager den med tom.",
      "rowsFiles": "Nogle filer i rækkerne fra {table} bliver her (kun billeder flyttes med, og kun i eksempelrækker); de celler er tomme.",
      "rowsBytes": "Rå bytes i rækkerne fra {table} kan ikke flyttes med i en appfil; de celler er tomme.",
      "rowsJson": "Nogle json-værdier i rækkerne fra {table} har nøgler, der starter med “@”, som en appfil læser som anvisninger; de celler er tomme.",
      "rowsParentEmpty": "Nogle rækker fra {table} tager {column} med tom: de rækker, den peger på, flyttes ikke med.",
      "rowsParentLeftOut": "Nogle rækker fra {table} bliver her: de kræver {column}, og de rækker, den peger på, flyttes ikke med.",
      "rowsCycleEmpty": "Nogle eksempelrækker fra {table} tager {column} med tom: de og de rækker, de peger på, peger på hinanden, og eksempelrækker skrives i én omgang.",
      "rowsCode": "{column} er en kode, som Adminium laver: dens værdier flyttes aldrig med, uanset hvad der er sat flueben ved, og målserveren laver nye.",
      "rowsLinkCode": "{column} er den kode, et delt link åbner sin række med: dens værdier flyttes aldrig med, uanset hvad der er sat flueben ved.",
      "rowsUnreadable": "{column} vises ikke for din rolle: dens værdier flyttes aldrig med, uanset hvad der er sat flueben ved.",
      "widgetTable": "Et kort læser en tabel, der ikke er i appen, så kortet blev udeladt.",
      "columnTable": "En kolonne tæller rækker i en tabel, der ikke er i appen, så kolonnen blev udeladt.",
      "formField": "Et formularfelt vælger rækker fra en tabel, der ikke er i appen, så feltet blev udeladt.",
      "pageLink": "Et link åbner en side, der ikke er i appen, så det fører ingen steder hen dér.",
      "instanceValue": "En post nævner noget, der kun findes på denne server (en person, en rolle, en egen post), så den blev udeladt.",
      "destination": "Filer gemmes i standardlageret på den server, appen installeres på.",
      "tabTable": "En relateret fane viser en tabel, der ikke er i appen, så fanen blev udeladt.",
      "measureTable": "En sidetotal lægger en tabel sammen, der ikke er i appen, så totalen blev udeladt.",
      "viewsTooMany": "Siden har allerede så mange visninger, som en appfil kan rumme, så denne blev udeladt.",
      "pageUnreadable": "Siden har intet dokument, som Adminium kan læse, så den blev udeladt.",
      "pageDisabled": "Siden er slået fra her; den er slået til, hvor appen installeres.",
      "limitTable": "En begrænsning nævner en tabel, der ikke er i appen, så den del af begrænsningen udelades.",
      "addOnTableAction": "Eksport og import på en tilføjelses tabel tages ikke med; rollen får dem tildelt manuelt.",
      "grantTable": "En rettighed til en tabel, der ikke er i appen, udelades.",
      "grantPage": "En rettighed til en side, der ikke er i appen, udelades.",
      "grantAddOn": "En rettighed til indstillingerne for en tilføjelse, som denne database ikke har, udelades.",
      "appScreens": "En rettighed til en anden apps skærme tages ikke med.",
      "appScreensAll": "En rettighed til alle apps’ skærme tages ikke med.",
      "screensOnly": "Appen har ingen egne skærme, så rollen åbner dashboardet.",
      "builtinEmail": "En indbygget mail gemmes ikke i en app.",
      "emailMissing": "Denne mail har ingen aktiv tekst, så den udelades.",
      "emailNotSent": "Ingen regel i appen sender denne mail, og den er ikke en kampagne, så den udelades.",
      "emailNotOurs": "Denne mail hører til en installeret app, så den udelades.",
      "builtinEmailEdited": "En redigeret indbygget mail flyttes med denne servers udseende og tekster, ikke i denne app.",
      "emailFileMissing": "En fil, som denne mail har med, kunne ikke læses, så den udelades.",
      "emailFileKind": "En fil, som denne mail har med, er ikke en slags, en apps mails må have med, så den udelades.",
      "emailLanguageEmpty": "Et sprog i denne mail har intet emne eller intet tilbage at sende, så det sprog udelades.",
      "emailHtml": "En apps mails må ikke indeholde en HTML-blok, så den blok udelades.",
      "emailLibraryPicture": "Et billede fra filbiblioteket flyttes ikke med i en mails tekst, så den blok udelades.",
      "emailRowsTable": "En blok viser rækkerne fra en tabel, der ikke er i appen, så den blok udelades.",
      "emailBlockStyle": "Hvordan nogle blokke ser ud (deres luft, farver og kanter), gemmes ikke i en app.",
      "emailDocument": "Et dokument, der laves til hver mail, tages ikke med; det gør kun filer.",
      "ruleNoDatabase": "Denne regel er ikke knyttet til en database, så den gemmes ikke i en app.",
      "ruleUnfinished": "Denne regel er ikke færdig, så den udelades.",
      "rulesTooMany": "Appen har allerede så mange regler, som en fil kan rumme, så denne udelades.",
      "ruleTable": "Denne regel læser en tabel, der ikke er i appen, så den udelades.",
      "ruleRole": "En rolle, som denne regel giver besked, er ikke i appen (en indbygget rolle eller en udeladt), så den får ikke besked.",
      "ruleEmailLeftOut": "Denne regel sender en mail, du har udeladt, så den udelades også.",
      "ruleStep": "Denne regel har et trin, som en app ikke kan tage med, så den udelades.",
      "ruleDocument": "Denne regel laver et dokument, der ikke er i appen, så den udelades.",
      "documentTrigger": "Det, der laver det, kan ikke udtrykkes i en fil: det kommer frem, så det kun laves manuelt.",
      "documentOff": "Det er slået fra her, så det gemmes ikke.",
      "cannotSay": "Det kan ikke udtrykkes i en fil, som det er, så det gemmes ikke.",
      "ownLanguage": "Det er et sprog, der er lavet her: det slås kun til, hvor appen installeres, hvis den server også har det.",
      "defaultLanguageOff": "Sproget, som alle starter i, er slået fra her, så hvilket sprog der kommer først, bliver udeladt.",
      "instanceLeft": "En gemt app kan ikke tage dette med, som det er, så det bliver udeladt.",
      "wordsCut": "Der er flere ændrede tekster, end en gemt app kan tage med: resten bliver udeladt.",
      "instanceEmailHtml": "Denne systemmail indeholder en HTML-blok, som en gemt app ikke kan tage med: den bliver udeladt.",
      "instanceEmailLook": "Udseendet af denne systemmail (navn, mærke og farve) bliver her: den sendes med udseendet fra den server, den installeres på.",
      "instanceEmailStyle": "Blokstilene i denne systemmail bliver her: dens blokke flyttes med i den enkle stil.",
      "instanceEmailFiles": "Det, denne systemmail vedhæfter, forbliver, som den server, den installeres på, har det.",
      "secretSetting": "En hemmelig indstilling flyttes aldrig med: den sættes igen på den server, appen installeres på, hvis den er nødvendig dér.",
      "instanceNothing": "Intet af denne servers udseende, sprog, tekster, systemmails eller indstillinger er ændret, så intet af det flyttes med.",
      "instanceTicked": "Denne servers udseende, sprog, tekster, systemmails og indstillinger flyttes med. De skriver kun over dem på den server, der installeres på, hvis den, der installerer, sætter flueben ved dem.",
      "logoLeft": "Logoet kunne ikke tages med (det er væk fra filbiblioteket, kan ikke læses eller er ikke et PNG-, JPEG-, WebP-, GIF- eller SVG-billede), så det bliver udeladt.",
      "faviconLeft": "Ikonet til browserfanen kunne ikke tages med (det er væk fra filbiblioteket, kan ikke læses eller er ikke et PNG-, JPEG-, WebP-, GIF- eller SVG-billede), så det bliver udeladt.",
      "appFromFile": "Den blev installeret fra en fil. Dens tabeller, sider og regler bliver hos den; gem den igen dér, hvor den blev lavet.",
      "appsTooMany": "Filen nævner allerede så mange apps, som den kan: installer denne på målserveren først.",
      "appRequired": "Den skal først være installeret på måldatabasen, i den version, den har her, eller nyere.",
      "addOnNotHere": "Det gemte nævner den, men den er ikke installeret her, så enhver version af den efterspørges.",
      "addOnsTooMany": "Filen nævner allerede så mange tilføjelser, som den kan: installer denne manuelt på målserveren.",
      "payableLeftOut": "Den gemmes ikke som betalbar: dens tabel, en af dens kolonner eller dens opsætning kan ikke flyttes med.",
      "paymentWayNarrowed": "Den tilbydes her kun for nogle betalbare tabeller; efter installationen tilbydes den for dem alle, indtil det vælges igen.",
      "payPageContacts": "Betalingssidens logo og kontaktoplysninger gemmes ikke: de sættes igen efter installationen.",
      "paymentsLeftOut": "Betalingsopsætningen kan ikke udtrykkes i en fil, så den gemmes ikke.",
      "publicScopeByHand": "Et håndskrevet offentligt område kan ikke udtrykkes i en fil, så det gemmes ikke.",
      "publicKeyLeftOut": "Denne nøgle kan ikke udtrykkes i en fil, som den er, så den gemmes ikke. Lav en ny efter installationen, hvis den er nødvendig.",
      "publicShared": "Det leveres også via en anden nøgle, hvilket ikke gemmes sådan: efter installationen leveres det kun via én nøgle.",
      "publicUnused": "Ingen gemt nøgle leverer det, så det gemmes ikke.",
      "publicNarrowed": "Hvad fremmede må filtrere, søge eller sortere efter, gemmes ikke: efter installationen må de gøre mindre her.",
      "publicKeysNew": "Der laves nye nøgler, når den installeres: de apps, der kalder den, skal bruge den nye nøgle, og dens tilladte oprindelser sættes igen.",
      "pictureLeftOut": "Et billede, der er linket fra et andet sted, gemmes ikke: sæt det ind igen efter installationen.",
      "customerLines": "Dens eksempellinjer for kunde og levering gemmes ikke: de kan nævne en rigtig person.",
      "scheduleLeftOut": "Den side, den rapporterer om, gemmes ikke, så den gemmes heller ikke."
    },
    "icon": {
      "coffee": "Kaffe",
      "bean": "Bønne",
      "flame": "Flamme",
      "package": "Pakke",
      "store": "Butik",
      "truck": "Lastbil",
      "leaf": "Blad",
      "sprout": "Spire",
      "shoppingBag": "Indkøbspose",
      "receipt": "Kvittering",
      "warehouse": "Lager",
      "cupSoda": "Krus"
    },
    "problem": {
      "instanceId": "Filen ville indeholde et id fra denne server ved {place}, så den kan ikke laves. Udelad det, der indeholder det, og tjek igen.",
      "instanceIdNoPlace": "Filen ville indeholde et id fra denne server, så den kan ikke laves. Udelad det, der indeholder det, og tjek igen.",
      "manifest": "Filen ville ikke bestå de tjek, som enhver appfil skal bestå, ved {place}, så den kan ikke laves. Udelad det, der nævnes, og tjek igen.",
      "manifestNoPlace": "Filen ville ikke bestå de tjek, som enhver appfil skal bestå, så den kan ikke laves. Udelad det, der nævnes, og tjek igen.",
      "plan": "Installationen af filen ville blive afvist ved {place}, så den kan ikke laves. Udelad det, der nævnes, og tjek igen.",
      "planNoPlace": "Installationen af filen ville blive afvist, så den kan ikke laves. Udelad det, der nævnes, og tjek igen.",
      "other": "Filen kan ikke laves, som den er. Udelad det, der blev tilføjet sidst, og tjek igen."
    },
    "error": {
      "snapshotMissing": "Denne database er ikke læst endnu. Opdater dens skema, og gem derefter.",
      "keyElsewhere": "En app med denne nøgle blev gemt fra en anden database. Giv denne app en anden nøgle.",
      "versionSaved": "Denne version er gemt før. Gem en nyere version.",
      "versionOlder": "En højere version er gemt før. Gem en version over den.",
      "instanceNotYours": "For at gemme udseende, sprog, tekster og systemmails skal du kunne administrere indstillinger.",
      "rowsNotYours": "For at gemme rækker skal du kunne læse og eksportere hele tabellen, og personlige kolonner kræver, at du må læse dem. Udelad det, du ikke må gemme.",
      "filesNotYours": "Appen indeholder filer fra filbiblioteket, og for at gemme dem skal du kunne administrere filer.",
      "tableNotYours": "Du må ikke gemme en tabel, du ikke kan læse, eller en side eller et offentligt endpoint til den. Udelad den, og gem igen.",
      "viewNotYours": "Du må kun dele dine egne visninger. Udelad en visning, der ikke er din, og gem igen.",
      "refused": "Filen kan ikke laves. Ret det, der blokerer for at gemme, under Tjek, og gem igen.",
      "needsAnswers": "Noget under Tjek mangler stadig et svar. Besvar det, og gem igen.",
      "downloadNotYours": "Du må ikke downloade denne fil igen: den indeholder noget, du ikke har rettigheder til."
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "Vælg en database",
      "chooseWhere": "Vælg, hvor {app} skal hen.",
      "counts": {
        "after": "{count, plural, one {# ting efter installationen} other {# ting efter installationen}}",
        "choices": "{count, plural, one {# valg} other {# valg}}",
        "outside": "{count, plural, one {# adresse udenfor} other {# adresser udenfor}}",
        "screens": "{count, plural, one {# skærm} other {# skærme}}",
        "tables": "{count, plural, one {# tabel} other {# tabeller}}"
      },
      "hideReview": "Skjul kontrollen",
      "installOn": "Installér på",
      "showReview": "Vis kontrollen",
      "update": "Denne fil er nyere. Hver kopi af {app} bliver opdateret: {databases}."
    },
    "cancel": "Annullér",
    "choice": {
      "addTo": "Føj til {name}",
      "create": "Opret arbejdsområdet {name}",
      "createHint": "De databaser, apps kommer på, bliver lagt i det.",
      "existing": "Føj til et eksisterende arbejdsområde",
      "existingHint": "Vælg det herunder.",
      "existingLabel": "Eksisterende arbejdsområde",
      "first": "Alles menu grupperes efter arbejdsområde fra nu af. Databaser uden arbejdsområde vises under Andre databaser.",
      "none": "Intet arbejdsområde",
      "noneHint": "Databaserne bliver under Andre databaser.",
      "noneHintFirst": "Databaserne bliver i menuen, som de er.",
      "noneYet": "Ingen arbejdsområder på {server} endnu",
      "title": "Arbejdsområde"
    },
    "close": "Luk",
    "copied": "Kopieret",
    "copy": "Kopiér",
    "done": {
      "chooseRest": "Vælg en database til resten",
      "inExisting": "De er på {server}, i arbejdsområdet {workspace}.",
      "inNew": "De er på {server}, i det nye arbejdsområde {workspace}.",
      "installed": "Installeret",
      "notInstalled": "Ikke installeret",
      "notFinished": "ikke færdig",
      "on": "De er på {server}.",
      "onDatabase": "på {database}",
      "openWorkspace": "Åbn arbejdsområdet",
      "rest": "Installér resten",
      "stoppedPartWay": "{done} af {total} installeret. {app} stoppede halvvejs. Intet blev fjernet, og Installér resten fortsætter, hvor den stoppede.",
      "title": "{done} af {total} apps er installeret",
      "waiting": "ikke installeret endnu",
      "what": "Hvad der skete",
      "workspace": "Arbejdsområde",
      "workspaceGone": "De er på {server}. Arbejdsområdet {workspace} blev slettet, så resten er ikke i noget arbejdsområde."
    },
    "error": "Noget gik galt",
    "install": {
      "apps": "{count, plural, one {# app} other {# apps}}",
      "appsIntro": "Hver app installeres på sin egen database. En, der afvises, stopper ikke de andre.",
      "appsTitle": "Apps i filen",
      "back": "Tilbage",
      "badge": "Arbejdsområdefil",
      "button": "{count, plural, one {Installér # app} other {Installér # apps}}",
      "buttonBoth": "{installs, plural, one {Installér # app} other {Installér # apps}}, {updates, plural, one {opdatér #} other {opdatér #}}",
      "buttonUpdate": "{count, plural, one {Opdatér # app} other {Opdatér # apps}}",
      "checkIntro": "Apps i {workspace} kommer på {server}. Intet ændres, før du trykker Installér.",
      "checkTitle": "Kontrollér før du installerer",
      "failed": "Installationen blev ikke kørt",
      "footer": "Trin {n} af {total} · {file}",
      "noDatabases": {
        "body": "Apps kommer på databaser, der er forbundet. Forbind først en database, og kom så tilbage til denne fil.",
        "title": "Ingen database her endnu"
      },
      "progress": "Installationsforløb",
      "reading": "Læser arbejdsområdefilen…",
      "steps": {
        "bundle": "Pakke",
        "done": "Færdig",
        "review": "Kontrol"
      },
      "summary": {
        "refused": "{apps} {count, plural, one {er afvist.} other {er afvist.}} De andre bliver installeret.",
        "refusedAll": "{apps} {count, plural, one {er afvist.} other {er afvist.}}",
        "waiting": "{ready} {count, plural, one {installeres nu.} other {installeres nu.}} Træf valgene for {apps} for at tilføje {others, plural, one {den} other {dem}}.",
        "waitingAll": "Vælg en database til {apps}, og besvar dens kontrol."
      },
      "title": "Installér en arbejdsområdefil",
      "workspaceGone": {
        "title": "Arbejdsområdet blev slettet",
        "body": "Arbejdsområdet {workspace} blev slettet, efter de første apps blev installeret. Resten installeres uden arbejdsområde."
      }
    },
    "refusal": {
      "extra": "Filen indeholder noget, som dens liste over apps ikke nævner.",
      "integrity": "En app i filen er ikke den fil, der blev gemt: dens fingeraftryk passer ikke.",
      "mismatch": "En app i filen er ikke den app, filen siger, den er.",
      "missing": "En app, som filen nævner, er der ikke.",
      "nested": "En arbejdsområdefil inde i en arbejdsområdefil bliver ikke installeret.",
      "title": "Denne arbejdsområdefil kan ikke installeres",
      "twoInstances": "To apps i filen har serverindstillingerne med. En arbejdsområdefil har dem med i højst én app.",
      "app": "Denne app kan ikke installeres på den database, som den er.",
      "plan": "Denne app kan ikke installeres på den database, som den er. Åbn den for at se, hvad der står i vejen."
    },
    "save": {
      "button": "Gem arbejdsområde",
      "include": "Medtag {database}",
      "intro": "Hver database bliver til en app i én fil. Intet ændres på denne server.",
      "key": "Nøgle",
      "lastSaved": "Sidst gemt {version}",
      "moreChoices": "Flere valg",
      "choicesTitle": "Flere valg for {database}",
      "name": "Navn",
      "needChoice": "{count, plural, one {# ting kræver et valg} other {# ting kræver et valg}}",
      "noneIncluded": "Sæt flueben ved mindst én database.",
      "ready": "Intet kræver et valg.",
      "save": "Gem",
      "settings": {
        "from": "Fra {database}",
        "help": "Udseendet, sprogene, formuleringerne og systemmails på denne server følger med højst én app.",
        "label": "Serverindstillinger",
        "none": "Ingen"
      },
      "subtitle": "Arbejdsområde · {count, plural, one {{n} database} other {{n} databaser}}",
      "title": "Gem {workspace} som én fil",
      "tooBig": "Denne arbejdsområdefil ville blive større end {size}. Udelad en database eller dens eksempelrækker, og prøv igen.",
      "useMoreChoices": "Brug Flere valg på en app for at træffe dens valg.",
      "useChoices": "Brug disse valg",
      "version": "Version",
      "leaks": "Arbejdsområdefilen ville indeholde en hemmelighed eller et id fra denne server i et navn på et arbejdsområde, en database eller en etiket. Omdøb det, og gem igen."
    },
    "saved": {
      "copyApp": "Kopiér fingeraftrykket af {file}",
      "copyFile": "Kopiér filens fingeraftryk",
      "done": "Færdig",
      "download": "Download",
      "fingerprint": "Fingeraftryk",
      "inside": "Apps i filen",
      "intro": "Download den for at installere den på en anden server.",
      "keep": "Gem fingeraftrykkene sammen med filen. Den nye server beder om dem for at kontrollere, at filen er den, du gemte.",
      "title": "{workspace} er gemt som én fil"
    },
    "saves": {
      "again": "Gem en nyere version",
      "copy": "Kopiér fingeraftryk",
      "download": "Download igen",
      "label": "Arbejdsområdefiler gemt her",
      "saved": "gemt {date} · {size}"
    },
    "status": {
      "checking": "Kontrollerer",
      "choice": "Kræver et valg",
      "installed": "Installeret · {version}",
      "ready": "Klar",
      "refused": "Afvist",
      "stopped": "Stoppet",
      "update": "Opdatering · {from} → {to}",
      "updated": "Opdateret"
    },
    "waiting": {
      "discard": "Kassér",
      "label": "Arbejdsområdefiler, der venter",
      "review": "Kontrollér og installér",
      "staged": "{workspace} er uploadet og venter på at blive installeret.",
      "stopped": "{workspace}: {done} af {total} installeret. Installationen stoppede undervejs."
    },
    "docsLink": "Sådan virker arbejdsområdefiler",
    "saveRefusal": {
      "changed": "Arbejdsområdefilen blev anderledes end den gemte. Gem arbejdsområdet igen.",
      "tooLarge": "Denne arbejdsområdefil ville blive større end 128 MB. Udelad en database eller dens eksempelrækker, og prøv igen.",
      "appTooLarge": "En app ville blive større end 32 MB. Udelad dens eksempelrækker, og prøv igen.",
      "empty": "Vælg mindst én database at gemme.",
      "tooMany": "En arbejdsområdefil ville indeholde for mange apps. Udelad en database.",
      "notMember": "Nogle af de databaser er ikke i dette arbejdsområde.",
      "duplicate": "Hver database bliver til én app: nævn den kun én gang.",
      "duplicateKey": "To apps ville have samme nøgle. Giv hver sin egen.",
      "instanceFrom": "Serverindstillingerne flyttes med en af de gemte apps."
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "E-mailskabeloner",
      "nothing": "Intet af sit eget endnu.",
      "onlyHere": "Kun på {database}.",
      "pages": "Sider",
      "pagesOnly": "Kun sider. Denne app har ingen skærme af sine egne.",
      "roles": "Roller",
      "scheduledReports": "Planlagte rapporter",
      "title": "Hvad den tilføjede"
    },
    "afterInstall": {
      "allSet": "Alt er klar",
      "allSetBody": "Alle trin efter installationen er udført.",
      "count": "{done} af {total} udført",
      "doneBy": "Udført af {name} {when}",
      "hidden": "\"Efter installationen\" er skjult",
      "hide": "Skjul",
      "item": {
        "address": "Tilføj e-mailadressen til '{name}'",
        "bankAccount": "Tilføj bankkontoen til '{name}'",
        "delivery": "Vælg, hvor '{name}' sendes hen",
        "document": "Vælg det dokument, '{name}' sender",
        "other": "Udfyld '{name}'",
        "paymentKey": "Tilføj nøglerne til '{name}'",
        "recipients": "{count, plural, one {Vælg, hvem der modtager den planlagte rapport} other {Vælg, hvem der modtager de # planlagte rapporter}}",
        "sender": "{count, plural, one {Angiv afsenderadressen for # e-mailskabelon} other {Angiv afsenderadressen for # e-mailskabeloner}}",
        "systemGrant": "Giv rollen {name} dens konsolrettigheder",
        "outbound": "Tjek hvad '{name}' sender ud, og slå den så til",
        "webhook": "Tilføj webadressen til '{name}'",
        "webhookHeader": "Udfyld headerværdien i '{name}'",
        "paymentsSwitch": "Slå betalinger til for denne app under Betalinger"
      },
      "link": {
        "automation": "Åbn reglen",
        "documents": "Åbn dokumenter",
        "emailTemplates": "Åbn e-mailindstillinger",
        "payments": "Åbn betalinger",
        "reports": "Åbn rapporter",
        "roles": "Åbn roller",
        "settings": "Åbn indstillinger"
      },
      "needs": {
        "apps": "Kræver en, der administrerer apps",
        "automations": "Kræver en, der administrerer automatiseringer",
        "payments": "Kræver en, der administrerer betalinger",
        "reports": "Kræver en, der administrerer rapporter",
        "roles": "Kræver en, der administrerer roller",
        "settings": "Kræver en, der administrerer indstillinger"
      },
      "seenDone": "Udført",
      "title": "Efter installationen"
    },
    "copies": {
      "on": "på {database}",
      "screensFirstOnly": "Appens skærme åbner kun for dens første installation. Dens sider, tabeller og regler virker her.",
      "screensFirstOnlyOn": "Appens skærme åbner kun for dens første installation, på {database}. Dens sider, tabeller og regler virker her.",
      "uninstall": "Afinstaller {app} fra {database}",
      "uninstallNote": "Fjerner {app} fra {database}: dens sider og regler dér. Tabellerne og deres rækker bliver.",
      "updateEvery": "Opdater hver kopi",
      "docsLink": "Sådan opdateres kopierne af én app"
    },
    "editable": {
      "action": "Gør den redigerbar her",
      "after": "Åbn denne server med Designeren for at ændre skærmene.",
      "body": "Filen har kildekoden til disse skærme. Kopiér den ind i denne servers projektmappe for at ændre dem i Designeren.",
      "confirm": "Gør den redigerbar",
      "confirmBody": "Kildekoden kopieres til {folder}, så Designeren kan ændre den. Derefter kommer appen fra den mappe: nyere filer af den kan ikke uploades her.",
      "confirmTitle": "Gør {app} redigerbar her?",
      "done": "{app} kan redigeres her",
      "folderExists": "{folder} findes allerede her. Omdøb eller fjern den mappe først.",
      "noProject": "Redigering af skærme kræver en projektmappe. Åbn denne server med Designeren for at lave en.",
      "severalInstalls": "{app} er installeret på {count, plural, one {# database} other {# databaser}}. Fjern de andre først.",
      "title": "Rediger disse skærme"
    },
    "look": {
      "body": "Anvendt fra filen den {date}: {parts}.",
      "changedSince": "ændret siden, lades som de er",
      "confirmBody": "Disse blev anvendt fra filen den {date}. Fortryd sætter det tilbage, som serveren havde før.",
      "confirmSubtitle": "Udseende og sprog · {app}",
      "confirmTitle": "Sæt det tilbage, der var her før?",
      "part": {
        "colours": "farver",
        "languages": "{count, plural, one {# sprog} other {# sprog}}",
        "logo": "logo",
        "settings": "{count, plural, one {# indstilling} other {# indstillinger}}",
        "systemEmails": "{count, plural, one {# systemmail} other {# systemmails}}",
        "wordings": "{count, plural, one {# formulering} other {# formuleringer}}"
      },
      "putBack": "Sæt det tilbage",
      "row": {
        "colours": "Farver",
        "languages": "{count, plural, one {# sprog · {names}} other {# sprog · {names}}}",
        "logo": "Logo",
        "settings": "{count, plural, one {# indstilling} other {# indstillinger}}",
        "systemEmails": "{count, plural, one {# systemmail} other {# systemmails}}",
        "wordings": "{count, plural, one {# formulering} other {# formuleringer}}"
      },
      "title": "Udseende og sprog",
      "undo": "Fortryd",
      "undone": "Udseende og sprog er tilbage til det, der var her før",
      "untouched": "Sider, regler og data røres ikke."
    },
    "own": {
      "badge": "Din egen app",
      "madeAtList": "Lavet hos {label} · {date}",
      "madeOn": "Lavet den {date}"
    },
    "page": {
      "madeAt": "Version {version} · Din egen app · lavet hos {label} den {date}",
      "madeOn": "Version {version} · Din egen app · lavet den {date}",
      "ownVersion": "Version {version} · Din egen app",
      "uninstallNote": "Fjerner appens sider og regler. Tabellerne og deres rækker bliver.",
      "uninstallNoteBefore": "Fjerner appens sider og regler. Tabellerne og deres rækker bliver – de var her før appen.",
      "uploadNewer": "Upload en nyere version",
      "versionOnly": "Version {version}"
    },
    "data": {
      "before": "{count, plural, one {# tabel} other {# tabeller}}. {before} af dem var her før appen."
    }
  },
  "publicWider": {
    "title": "Viser besøgende mere",
    "intro": "Denne version ændrer {count, plural, one {et offentligt endpoint} other {offentlige endpoints}}, som besøgende allerede bruger, så de ville kunne se eller gøre mere:",
    "columns": "viser {columns}",
    "methods": "tager imod {methods}",
    "rows": "lukker flere rækker igennem",
    "more": "når mere",
    "allow": "Tillad det",
    "hold": "Sæt flueben ved “Tillad det” for at lade besøgende se mere, eller behold den kørende version.",
    "notYours": "Kun en, der må administrere API-nøgler, kan tillade dette."
  },
  "exportEverything": {
    "title": "Eksportér alt",
    "subtitle": "Én fil med alt, hvad du har lavet i denne installation.",
    "superAdminOnly": "Kun en superadministrator kan eksportere alt.",
    "hub": {
      "heading": "Eksportér alt",
      "body": "Én fil med alt, hvad du har lavet i denne installation, til at gemme eller flytte til en anden vært.",
      "cta": "Åbn eksport"
    },
    "holds": {
      "title": "Hvad downloaden indeholder",
      "pages": "Sider",
      "tables": "Tabellernes indstillinger",
      "roles": "Roller",
      "views": "Visninger",
      "apps": "Appsenes indstillinger",
      "files": "Uploadede filer"
    },
    "inFile": "I filen",
    "leftOut": "Udeladt",
    "out": {
      "passwords": "Folks adgangskoder",
      "secrets": "Hemmeligheder og nøgler",
      "rows": "Databasens rækker, medmindre du {link}",
      "rowsLink": "eksporterer databasen"
    },
    "downloadEverything": "Download alt",
    "startFailed": "Eksporten kunne ikke startes.",
    "expired": "Filen udløb, før den blev downloadet. Download alt igen.",
    "failed": "Filen kunne ikke laves.",
    "preparing": "Gør din fil klar… {percent} %",
    "progressLabel": "Gør din fil klar",
    "ready": "Klar · {size}",
    "download": "Download",
    "copyLabel": "Kopiér kommandoen",
    "copied": "Kopieret",
    "copy": "Kopiér",
    "move": {
      "title": "Flyt til en anden vært",
      "server": "På din egen server",
      "desktop": "I skrivebordsappen",
      "desktopItem": "Åbn et projekt",
      "desktopLine": "Vælg {item}, og vælg filen."
    },
    "putOnline": {
      "title": "Læg det online",
      "line": "Kør denne installation på sin egen offentlige adresse."
    },
    "desktop": {
      "title": "Eksportér dette projekt…",
      "line": "På denne computer laver projektet sin egen fil: Åbn projektets menu i Designer (dets navn øverst til venstre), og vælg Eksportér dette projekt….",
      "open": "Åbn Designer"
    }
  },
  "ownCode": {
    "addOnsOff": "Upload er slået fra på denne server af dens operatør. Installér tilføjelser fra kataloget.",
    "appsOff": "Upload er slået fra på denne server af dens operatør. Installér apps fra kataloget."
  },
  "operatorHidden": {
    "title": "Dine offentlige sider er skjult af operatøren.",
    "reason": "Årsag: {reason}",
    "reply": "Svar på operatørens e-mail, hvis det er en fejl.",
    "chip": "Skjult"
  }
} as const;
