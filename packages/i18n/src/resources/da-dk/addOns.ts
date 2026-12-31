// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "Dette add-on er ikke installeret",
    "body": "Siden, du fulgte, hører til et add-on, som ikke er installeret på denne server, eller som er slået fra. En administrator kan installere det i Administration."
  },
  "unknown": {
    "title": "Siden findes ikke",
    "body": "Dette add-on er installeret, men det har ingen side på denne adresse."
  },
  "retry": "Prøv igen",
  "noBundle": {
    "title": "Siden kunne ikke indlæses",
    "body": "Add-on'et annoncerer denne side, men leverer ikke den fil, den peger på. En geninstallation eller en nyere version løser det."
  },
  "failed": {
    "title": "Siden kunne ikke indlæses",
    "body": "Add-on'ets kode kunne ikke hentes, eller den svarede ikke til det fingeraftryk, der blev registreret ved installationen. Intet af den er blevet kørt."
  },
  "refused": {
    "body": "Sidens kode blev indlæst, men serveren afviste noget, den bad om: {reason}"
  },
  "crashed": {
    "body": "Sidens kode blev indlæst, men stoppede med en fejl: {reason}"
  },
  "listFailed": {
    "body": "Listen over installerede add-ons kunne ikke læses, så det kan ikke afgøres, hvilken fil denne side skal indlæse."
  },
  "tooOld": {
    "title": "Denne side kræver en nyere Adminium",
    "body": "Denne tilføjelses side er bygget til en nyere version af Adminium end denne. En opdatering af Adminium åbner den; intet fra siden er blevet kørt."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} forbandt en konto",
      "connectedBody": "{person} er nu forbundet til {provider} som {account}.",
      "refusedTitle": "{provider} afviste denne servers app",
      "refusedBody": "Tjek klient-id og hemmelighed gemt for {provider}. Ingen behøver at forbinde igen: Forbindelserne fortsætter, når appen bliver accepteret.",
      "clashTitle": "{person} har en kalenderkonflikt",
      "clashBody": "En optaget tid i {person}s kalender overlapper nu en booking. Åbn bookingen for at flytte eller beholde den.",
      "staleTitle": "{person}s optagede tider blev fjernet",
      "staleBody": "{person} har ikke genforbundet i 7 dage, så kalenderen blokerer ikke længere tider.",
      "removedTitle": "{person} fjernede kalenderen {calendar}",
      "removedBody": "Den blev slettet to gange på en uge, så bookinger går ikke længere til {person}s kalender, før vedkommende slår det til igen.",
      "remadeTitle": "Kalenderen {calendar} blev oprettet igen",
      "remadeBody": "Den blev slettet fra {person}s konto, så den blev oprettet igen med de kommende bookinger.",
      "silentTitle": "Ændringer fra {person}s kalender kommer forsinket",
      "silentBody": "De øjeblikkelige opdateringer er stoppet, så ændringer kommer med den faste kontrol, inden for cirka 12 minutter.",
      "secretEndingTitle": "Klienthemmeligheden til {provider} udløber den {date}",
      "secretEndingBody": "Lav en ny klienthemmelighed, og indsæt den i opsætningsguiden før den dag, ellers stopper alle forbindelser til {provider}. Ingen behøver at forbinde igen.",
      "unreadableTitle": "En kalender for {person} kan ikke længere læses",
      "unreadableBody": "Den er slettet eller ikke længere delt, så den tæller ikke længere som optaget og blokerer ikke tiderne for {person}. De andre kalendere gør det stadig.",
      "namesLeftTitle": "Kalenderen for {person} kan stadig vise en kundes navn",
      "namesLeftBody": "Nogle begivenheder i kalenderen {calendar} kunne ikke fjernes, før denne forbindelse sluttede. Bed {person} om at slette dem der.",
      "accessTitle": "Afslut selv adgangen hos {provider}",
      "accessBody": "Forbindelsen for {account} er slettet her, men {provider} bekræftede ikke, at adgangen er slut. Log ind dér, åbn listen over forbundne apps, og fjern denne.",
      "accessBodyAt": "Forbindelsen for {account} er slettet her, men {provider} bekræftede ikke, at adgangen er slut. Log ind på {url}, og fjern appen dér."
    }
  },
  "answers": {
    "refused": {
      "title": "En post kunne ikke opdateres fra {addOn}",
      "body": "{table}, post {row}: databasen afviste det, som {addOn} meldte. Selve {addOn} er opdateret. Revisionsloggen viser alle de poster, det er sket for.",
      "bodyReason": "{table}, post {row}: {reason} Selve {addOn} er opdateret. Revisionsloggen viser alle de poster, det er sket for."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Der går ikke noget til {company} lige nu",
      "holdSignIn": "Nogen skal logge ind i regnskabstjenesten igen. Det, der venter, bliver gemt og går af sig selv bagefter.",
      "holdSetup": "Regnskabstjenesten afviste denne servers app. Tjek klient-id og hemmelighed i vejledningen.",
      "holdPermission": "Login har ikke længere de rettigheder, det skal bruge i dit regnskab. Giv dem tilbage dér, eller log ind med en anden konto.",
      "holdCompany": "Den konto, der er logget ind, kan ikke nå dette firma. Log ind med en, der kan. Intet sendes til et andet firma.",
      "holdSetting": "En indstilling i din regnskabstjeneste skal ændres først. Regnskabssiderne siger hvilken. Det, der venter, går af sig selv bagefter.",
      "holdSwitchedOff": "Regnskabstilføjelsen er slået fra. Det, der venter, bliver gemt, til den er slået til igen.",
      "holdCopied": "Det her ligner en kopi af den server, der blev forbundet. Kun en af de to må sende. Åbn regnskabet, og sig hvilken.",
      "holdRestored": "En sikkerhedskopi er lagt tilbage. Se det igennem, der venter, før noget sendes igen.",
      "holdAway": "Denne server stod stille i mere end et døgn, og det var ikke muligt at finde ud af, hvad der i mellemtiden blev sendt til dit regnskab. Se efter dér, og sig så, om denne server må fortsætte.",
      "holdOther": "Denne server stod stille, og i mellemtiden blev noget sendt i dens navn: {number} står i dit regnskab, og denne server kender ikke til det. Måske er den en gammel kopi. Kun en af de to må sende. Åbn regnskabet, og sig hvilken.",
      "holdStopped": "Regnskabet har andre beløb end dem, der blev sendt. Alt venter, til du har set på det.",
      "holdPaused": "Afsendelsen er sat på pause i hånden. Den går videre, når nogen slår den til igen.",
      "slowTitle": "{company} har ikke taget imod noget i seks timer",
      "slowBody": "Regnskabstjenesten har travlt eller kan ikke nås. Det, der venter, bliver gemt og går af sig selv. Intet sendes to gange.",
      "slowGapBody": "Denne server stod stille i mere end et døgn og kan ikke finde ud af, hvad der i mellemtiden blev sendt til dit regnskab. Intet sendes, før den kan. Lykkes det ikke i et døgn, bliver du spurgt.",
      "slowAppTitle": "Nogle poster kunne ikke læses til regnskabet",
      "slowAppBody": "I seks timer kunne ikke alt, der hører til {company}, samles. Der prøves igen hvert tiende minut. Tjek forbindelsen til din database.",
      "needsTitle": "{count, plural, one {En post til regnskabet har brug for dig} other {# poster til regnskabet har brug for dig}}",
      "needsBody": "Det er ikke gået til {company}. Åbn regnskabet for at se hvorfor, og hvad du kan gøre.",
      "unsureTitle": "{count, plural, one {En post til regnskabet har ikke fået svar endnu} other {# poster til regnskabet har ikke fået svar endnu}}",
      "unsureBody": "Der er ventet i timer. Vi bliver ved med at se efter i {company} og sender intet to gange. Du skal ikke gøre noget endnu.",
      "changedTitle": "{count, plural, one {En post er ikke længere den samme i regnskabet} other {# poster er ikke længere de samme i regnskabet}}",
      "changedBody": "Noget er ændret, annulleret, slettet eller dobbelt i {company}, eller ændret her efter afsendelsen. Vi ændrer intet dér.",
      "asksTitle": "Regnskabet venter på et svar fra dig",
      "asksBody": "En kontakt for {company} er slået til, men et spørgsmål om den er åbent. Intet af det sendes, før der er svaret.",
      "personTitle": "En anden konto logger nu ind for {company}",
      "personBody": "{account} blev forbundet i stedet for den tidligere. Kender du den ikke, så afbryd den under Tilføjelser.",
      "lookTitle": "Det, der er sendt til {company}, er ikke blevet kontrolleret i flere dage",
      "lookBody": "Hver nat ser vi efter, om det sendte stadig er det samme der. Det er mislykkedes i tre dage, så en ændring, en sletning eller en dobbelt post ville ikke blive opdaget.",
      "clockTitle": "Intet går til {company}: denne servers ur går forkert",
      "clockBody": "Urene på denne server og dens database afviger mere end to minutter. Afsendelsen venter, til de stemmer overens, så intet sendes to gange."
    },
    "refused": {
      "gone": "Det findes ikke her længere. Genindlæs siden.",
      "closed": "Dette regnskab er lukket her. Åbn det igen først.",
      "down": "Regnskabstjenesten kan ikke nås lige nu. Prøv igen om et par minutter.",
      "busy": "Noget bliver sendt eller lavet lige nu. Prøv igen om et minut.",
      "settings": "Der mangler stadig noget i tilføjelsens indstillinger: {settings}. Udfyld det, og prøv igen.",
      "otherCompanyOpen": "Et andet regnskab er stadig åbent her. Luk det først.",
      "noAccount": "Kontoen til regnskabet er ikke forbundet længere. Forbind den igen under Tilføjelser.",
      "badDay": "Datoen kan ikke bruges her. Vælg en anden.",
      "beforeStart": "Regnskabet begynder her den {day}. Vælg den dag eller en senere.",
      "nameDiffers": "Firmaet har nu et andet navn end det, du så. Genindlæs siden, og se efter igen.",
      "customerFields": "Filen har brug for noget om dine kunder: {fields}. Se listen igennem og sig ja til den, og åbn så regnskabet igen.",
      "customerFieldsNone": "Filen har ikke længere brug for noget om dine kunder. Genindlæs siden, og åbn så regnskabet igen.",
      "notByFile": "Dette regnskab sendes til en tjeneste, så der er ingen fil at lave.",
      "monthNotOver": "{month} er ikke slut endnu. Filen kan laves, når måneden er forbi.",
      "monthNotIn": "Slutningen af {month} er ikke hentet endnu fra {apps}. Det sker af sig selv, når den sidste dag er slut dér. Prøv igen om en time.",
      "openProblems": "{count, plural, one {En post fra {month} venter stadig på dig: {numbers}. Tag dig af den først, eller lav filen uden den.} other {# poster fra {month} venter stadig på dig: {numbers}. Tag dig af dem først, eller lav filen uden dem.}}",
      "nothingToWrite": "Der er intet nyt at skrive for {month}. Det, der kunne komme med, er allerede i en fil.",
      "noFileMade": "Filen for {month} kunne ikke skrives. Intet er tabt: alle poster venter, og en tidligere fil er bevaret. Se tilføjelsens indstillinger efter, og prøv igen.",
      "held": "Afsendelsen er stoppet lige nu. Åbn regnskabet for at se hvorfor, og lad den gå videre først.",
      "handedAlready": "Filen er allerede markeret som afleveret. Det, der er nyt, kommer i den næste.",
      "noAnswerYet": "{count, plural, one {En post mangler stadig svar fra regnskabstjenesten. Vent på det, eller luk alligevel og se selv efter dér.} other {# poster mangler stadig svar fra regnskabstjenesten. Vent på det, eller luk alligevel og se selv efter dér.}}",
      "noSuchAccount": "Kontoen, der er valgt til “{line}”, findes ikke i dit regnskab. Vælg en anden.",
      "noTaxHere": "“{line}” skal ikke have en momskode. Lad den stå tom.",
      "noSuchTaxCode": "Momskoden, der er valgt til “{line}”, findes ikke i dit regnskab. Vælg en anden.",
      "otherRate": "Momskoden, der er valgt til “{line}”, har en anden sats. Vælg en med samme sats.",
      "noRate": "Momssatsen for “{line}” er ukendt. Vælg en momskode, der angiver sin sats.",
      "needsAnswer": "Et spørgsmål om denne kontakt er stadig åbent. Svar på det først, og slå den så til.",
      "wentAlready": "Fra den {day} er noget allerede i regnskabet, eller nogen har taget stilling til det. Derfor bliver denne første dag stående. Intet er ændret.",
      "changed": "Det er ændret i mellemtiden. Genindlæs siden, se på det igen, og beslut så.",
      "cardsWent": "Gavekort er allerede i regnskabet på den måde, du valgte før. Derfor bliver svaret stående. Med et andet ville deres moms mangle eller tælle dobbelt. Spørg din revisor, hvis det skal ændres.",
      "notClosed": "Kun en post, hvis måned er lukket i regnskabet, kan sendes på en anden dag.",
      "noReason": "Skriv hvorfor.",
      "noTestPayment": "Posten blev ikke udeladt på grund af en testbetaling, så der er intet at tage med.",
      "endsByItself": "Dette stop ender af sig selv, når årsagen er væk. Du behøver ikke gøre noget.",
      "stuck": "Posten kan ikke sendes sådan. Åbn den for at se, hvad der er galt, og hvad du kan gøre.",
      "cannot": "Det kan ikke lade sig gøre med denne post. Genindlæs den, og se på den igen.",
      "goesByItself": "Her er ikke noget at klare i hånden. Det går af sig selv til regnskabet, eller det venter på dit ja.",
      "seenInComparison": "Dette blev ændret i appen, ikke i bogføringstjenesten. Åbn månedens sammenligning, og markér det som set der."
    },
    "stuck": {
      "noMatch": "Der er ikke valgt en konto til “{line}”. Vælg en under Parring, så går {number} videre.",
      "notMatched": "Regnskabet kender ikke længere en konto eller en momskode, som {number} bruger. Vælg den igen under Parring, så går {number} videre.",
      "targetMissing": "Fakturaen, som {number} hører til, er ikke længere i regnskabet. Læg den tilbage dér og send {number} igen, eller udelad posten.",
      "refused": "Regnskabstjenesten tog ikke imod {number}. Find årsagen dér, og send igen. Eller indtast posten dér i hånden og udelad den her.",
      "noNumber": "Der mangler et nummer, og regnskabet skal bruge et. Giv det et nummer i appen, og send så.",
      "tooLong": "Nummeret {number} er for langt til regnskabet. Gør det kortere i appen, eller indtast posten dér i hånden og udelad den her.",
      "zeroDay": "Regnskabet tager ikke imod en dag, der ender på nul. Indtast {number} dér i hånden, hvis du har brug for den, og udelad den her.",
      "baseMissing": "{number} hører til en post, der ikke er i regnskabet. Send den først, eller udelad også denne.",
      "rowTaken": "En del af dette er allerede i en anden post. Udelad en af de to.",
      "changedSince": "{number} blev ændret, efter at nogen sagde ja. Se på den igen, og send den så.",
      "noAnswer": "Regnskabstjenesten svarede aldrig, om den tog imod {number}. Se efter den dér. Sig så her, at den er der, eller få den søgt frem igen.",
      "notThere": "{number} er fra før din første dag her og blev ikke fundet i regnskabet. Den oprettes ikke. Indtast den dér i hånden, eller udelad den.",
      "differs": "{number} er i regnskabet med andre beløb. Ret dem dér, eller sig her, at det er den samme.",
      "twice": "{number} er i regnskabet to gange. Slet den ene dér, og få den så søgt frem igen.",
      "void": "{number} blev annulleret i regnskabet. Hent den tilbage dér, eller udelad den her.",
      "numberUsed": "Nummeret {number} hører til noget andet i regnskabet. Ret et af de to, eller sig her, at det er den samme.",
      "notInFile": "Filen kan ikke rumme {number}. Ret posten i appen, eller indtast den i hånden og udelad den her.",
      "sums": "Beløbene i {number} går ikke op, så den blev ikke sendt. Se linjer og betalinger efter i appen.",
      "planLimit": "Dit abonnement hos regnskabstjenesten tillader ikke flere lige nu, så {number} blev ikke taget imod. Vælg et større abonnement dér, eller vent til næste måned, og send igen. Eller indtast posten dér i hånden og udelad den her."
    },
    "check": {
      "someOrders": "En eller flere ordrer",
      "orderTotal": "{orders}: ordrens dele giver ikke dens total. Ret den i appen, eller tag ordren ud af dagen.",
      "orderPaid": "{orders}: appen regner et andet beløb som betalt, end betalingerne giver. Se betalingerne efter, eller tag ordren ud af dagen.",
      "refundTotal": "{orders}: det, en refusion siger kom tilbage af hver del, giver ikke det udbetalte beløb. Ret den i appen, eller tag ordren ud af dagen.",
      "orderState": "{orders}: ordren har en status, som appen ikke forklarer for regnskabet. Skift status, eller tag ordren ud af dagen.",
      "orderRate": "{orders}: der er moms på ordren, men dens momssats mangler. Skriv satsen i appen, eller tag ordren ud af dagen.",
      "currency": "{orders}: der er to valutaer i samme ordre. Ret den i appen, eller tag ordren ud af dagen.",
      "dayPayments": "{orders}: en betaling blev talt med denne dag, men ikke fundet på sin ordre, eller omvendt. Se ordrens betalinger efter, eller tag den ud af dagen.",
      "daySales": "{orders}: et salg blev talt med denne dag, men ikke fundet, eller omvendt. Se ordren efter, eller tag den ud af dagen.",
      "daySides": "{orders}: det solgte og det betalte giver ikke samme sum. Se ordren efter, eller tag den ud af dagen.",
      "sample": "{orders}: det er eksempeldata eller en test. Det kommer aldrig i regnskabet. Tag det ud af dagen.",
      "invoiceLines": "{orders}: fakturaens linjer giver ikke dens beløb. Ret den i appen, eller udelad den.",
      "invoiceTotal": "{orders}: fakturaens nettobeløb og moms giver ikke dens total. Ret den i appen, eller udelad den.",
      "party": "{orders}: fakturaen nævner ingen kunde. Tilføj en i appen, så går den videre. Hvis kunden blev fjernet, så send den til samlekontakten, eller indtast den i regnskabet i hånden og udelad den her.",
      "customerRemoved": "{orders}: kunden blev fjernet i appen, før dette gik til regnskabet. Det går ikke længere af sig selv. Send det til samlekontakten, eller indtast det i regnskabet i hånden og udelad det her.",
      "creditCustomerRemoved": "{orders}: kunden blev fjernet i appen, før denne kreditnota gik til regnskabet. Den går ikke længere af sig selv. Send den uden navnet, til den faktura, der allerede står i regnskabet. Eller indtast den i hånden og udelad den her."
    },
    "refund": {
      "unnamed": "{order}: {sum} af refusionen hører til dele, som den ikke nævner et beløb for, f.eks. en levering eller et gavekort. Beløbet blev bogført der.",
      "more": "{order}: Refusionen udbetalte {sum} mere, end den siger kom retur. Det blev bogført på resten af ordren.",
      "less": "{order}: Refusionen udbetalte {sum} mindre, end den siger kom retur. Beløbet for hver momssats blev sat tilsvarende ned."
    },
    "why": {
      "dayNotOver": "Dagen er ikke slut endnu. Derefter går det af sig selv til regnskabet.",
      "nextDay": "Det går af sig selv til regnskabet med den næste dag.",
      "nextLook": "Denne dag er stadig ved at blive hentet. Det går af sig selv.",
      "onItsWay": "Det er på vej til regnskabet. Du behøver ikke gøre noget.",
      "needsYes": "Det venter på dit ja. Se på det, og send det så eller udelad det.",
      "needsYou": "Det sidder fast og har brug for dig. Åbn posten for at se hvorfor.",
      "closedMonth": "Månedens regnskab er lukket. Send posten på en dag i en åben måned, eller udelad den.",
      "correctionsOff": "Det blev ændret, efter at det var sendt, og rettelser er slået fra. Slå dem til. Eller ret det i hånden i regnskabet, og sig så her, at det er klaret.",
      "rowGone": "Det står i regnskabet, men er slettet her. Ret det i hånden i regnskabet, hvis det var forkert, og sig så her, at det er klaret.",
      "sample": "Det står i regnskabet, men tæller som eksempeldata her. Tag det tilbage i hånden i regnskabet, og sig så her, at det er klaret.",
      "tooOld": "Det ligger for langt tilbage til at blive hentet. Skriv det i hånden ind i regnskabet, og sig så her, at det er klaret.",
      "changed": "Det blev ændret her, efter at det var sendt. Ret det i hånden i regnskabet, og sig så her, at det er klaret.",
      "changedSums": "Det blev ændret her, efter at det var sendt. Det blev sendt med {before} og er nu {after}. Sørg for, at der står {after} i regnskabet, og sig så her, at det er klaret.",
      "leftOut": "Nogen har udeladt det. Læg det tilbage, hvis det skal i regnskabet. Hvis ikke, så sig her, at det er klaret.",
      "testPayment": "Der var kun en testbetaling for det, så det står ikke i regnskabet. Var det et rigtigt salg, så sig det, og det går med næste dag. Du kan tage det tilbage. Var det kun en prøve, så sig her, at det er klaret.",
      "open": "Det er i regnskabet, men det solgte og det betalte er ikke lige store endnu.",
      "incomplete": "Datoen eller valutaen mangler her. Indtast den, så går det selv i regnskabet.",
      "noOrder": "Denne betaling nævner ingen ordre, så ingen kan sige, hvad den er for. Knyt den til sin ordre. Eller skriv den i hånden ind i regnskabet, og sig så her, at det er klaret.",
      "notSent": "Fakturaen er aldrig sendt. Send den, eller tag betalingen af den.",
      "otherCurrency": "Det står i regnskabet i en anden valuta end her. Ret det i hånden i regnskabet, og sig så her, at det er klaret.",
      "byHand": "Du rettede regnskabet i hånden, og det er ændret her siden. Sammenlign de to, og sig så her igen, at det er klaret.",
      "byHandSums": "Du rettede regnskabet i hånden, og det er ændret her siden. Det blev sendt med {before} og er nu {after}. Sørg for, at der står {after} i regnskabet, og sig så her igen, at det er klaret.",
      "realSale": "Der var kun en testbetaling for det. Det står i regnskabet, fordi nogen sagde, at det var et rigtigt salg.",
      "noWay": "Denne gavekortpostering siger ikke, hvordan der blev betalt, så den blev ikke sendt. Indtast den selv i regnskabet, og bekræft så her, at du har taget dig af den.",
      "beforeStart": "Det har en dato fra før regnskabet begyndte, så det bogføres aldrig af sig selv. Kom pengene først senere, så skriv den dag, de kom, og så går det til regnskabet af sig selv. Er datoen rigtig, så sørg for, at regnskabet har det, og sig så her, at det er klaret.",
      "notAsThen": "Det var her, da regnskabet begyndte, og er slettet eller ændret siden. Blev det skrevet ind igen med en senere dato, har regnskabet måske de penge to gange. Ret det i hånden i regnskabet, hvis det er forkert, og sig så her, at det er klaret.",
      "notEntered": "Ikke alle pengene for den blev indtastet i appen. Den del af salget står ikke i regnskabet, sådan som du har valgt.",
      "cardsDiffer": "Der er ikke lige så meget tilbage på gavekortene, som regnskabet skylder på dem, og ingen anden linje her siger hvorfor. Sammenlign kortenes historik med posteringerne for disse dage, indtast forskellen selv, og bekræft så her, at du har taget dig af den."
    },
    "leftOut": {
      "gone": "Det blev taget tilbage i appen, før det blev sendt. Der er intet at gøre.",
      "beforeStart": "Det er fra før din første dag her. Det sendes ikke, for det indtaster du selv.",
      "opening": "Det var stadig åbent aftenen før din første dag. Det er kun til sammenligning og sendes aldrig.",
      "nothing": "Det hele ender på nul. Der er intet at sende.",
      "less": "Det blev givet tilbage før din første dag. Det gemmes kun her og sendes aldrig.",
      "nothingOpen": "Intet var åbent aftenen før din første dag. Der er ikke noget at gøre.",
      "changed": "Du udelod denne dag, og dens tal er ændret her siden. Send forskellen, eller udelad den, hvis regnskabet allerede er rigtigt.",
      "changedSums": "Du udelod denne dag, og dens tal er ændret her siden. Den gav {before}, heraf {taxBefore} i moms, og giver nu {after}, heraf {taxAfter} i moms. Send forskellen, eller udelad den, hvis regnskabet allerede er rigtigt.",
      "changedSplit": "Du udelod denne dag, og dens tal er ændret her siden. Den giver stadig {after}, heraf {taxAfter} i moms, men salget eller betalingerne er fordelt anderledes. Send forskellen, eller udelad den, hvis regnskabet allerede er rigtigt."
    },
    "line": {
      "atRate": "{line} med {rate}",
      "sales": "Salg",
      "delivery": "Levering",
      "packs": "Pakker",
      "memberships": "Medlemskaber",
      "cards": "Gavekort",
      "open": "Forudbetalt eller stadig skyldigt",
      "tips": "Drikkepenge",
      "rounding": "Afrunding",
      "over": "Kassedifference",
      "cash": "Kontant",
      "card": "Kort",
      "transfer": "Bankoverførsel",
      "online": "Onlinebetalinger",
      "exempt": "Momsfrit salg",
      "reverseCharge": "Omvendt betalingspligt",
      "cardsOther": "Gavekort rettet eller afsluttet"
    },
    "collectiveContact": "Diverse kunder",
    "customer": {
      "name": "navn",
      "email": "e-mailadresse",
      "address": "adresse",
      "taxNumber": "momsnummer",
      "country": "land"
    },
    "proof": {
      "equal": "Ens: Regnskabet har alt, hvad appen siger.",
      "equalSeen": "{count, plural, one {Ens. En linje af det blev klaret i hånden.} other {Ens. # linjer af det blev klaret i hånden.}}",
      "differs": "Ikke ens endnu. Listerne siger, hvad der mangler, og hvad der så sker.",
      "undated": "{count, plural, one {En linje har ingen dato. Den står ved siden af månederne.} other {# linjer har ingen dato. De står ved siden af månederne.}}",
      "undatedMore": "Mere end {count} linjer har ingen dato. De nyeste af dem står ved siden af månederne.",
      "cardsNotSent": "Gavekort solgt i {app} bliver ikke sendt: {count} i {month}, {sum}. Indtast dem selv i regnskabet.",
      "cardsEqual": "Gavekortene stemmer: regnskabet skylder lige så meget på dem, som der er tilbage.",
      "cardsDiffer": "Gavekortene og regnskabet stemmer ikke endnu: {sum} i forskel, i {apps}. Sammenlign kortenes historik med posteringerne for disse dage.",
      "cardsNotAll": "Gavekortene stemmer med det, der er sendt. Men {apps} solgte eller brugte kort, mens dagene ikke blev sendt: {sum}, som du selv indtaster i regnskabet.",
      "cardsWait": "Gavekortene er ikke sammenlignet endnu: dagene i {apps} er ikke gennemgået endnu."
    }
  },
  "dataKit": {
    "partFailed": "Denne del af siden kunne ikke indlæses. Genindlæs siden for at prøve igen."
  },
  "offline": {
    "name": "Uden forbindelse",
    "made": "Lavet {time}",
    "refused": "Ikke godtaget: {reason}",
    "old": "Det er nogle dage gammelt og sendes derfor ikke af sig selv.",
    "sending": "Sendes nu",
    "waits": "Sendes af sig selv, når der er forbindelse",
    "sure": "Fjern det fra denne telefon? Det bliver ikke sendt.",
    "takeOff": "Fjern",
    "keep": "Behold",
    "tell": "Sig det til kontoret",
    "sendOld": "Send alligevel",
    "nothing": "Der er ikke gemt noget på denne telefon nu.",
    "nothingMore": "Uden forbindelse åbner denne side ikke her.",
    "memory": "Det, du gemmer uden forbindelse, går tabt, når siden lukkes.",
    "asOf": "Intet svar fra serveren. Du ser det, som det var {time}.",
    "newerWaits": "En nyere version af siden åbner, når alt er sendt.",
    "newer": "Der er en nyere version af denne side.",
    "openNewer": "Åbn den",
    "count": "{count, plural, =0 {Intet venter på at blive sendt} one {# ændring venter på at blive sendt} other {# ændringer venter på at blive sendt}}",
    "countRefused": "{count, plural, one {# blev ikke godtaget} other {# blev ikke godtaget}}",
    "title": "Venter på at blive sendt"
  },
  "kept": {
    "away": "Ingen forbindelse. Siden er åbnet fra din telefon, som den var {time}.",
    "back": "Forbindelsen er tilbage.",
    "whole": "Åbn hele Adminium",
    "refused": {
      "title": "Log ind igen",
      "body": "Det, der var gemt på telefonen, er slettet. Det, der ikke blev sendt, er her stadig og sendes, når du er logget ind som samme person.",
      "open": "Log ind"
    },
    "elsewhere": {
      "title": "Denne side kræver forbindelse",
      "body": "Der er ingen forbindelse lige nu. Det, der er gemt på denne telefon, åbner uden.",
      "open": "Åbn det gemte"
    },
    "noAnswer": "Der er ingen forbindelse, og der er ikke gemt noget til dette på din telefon.",
    "stranded": {
      "title": "Noget kan ikke længere sendes",
      "body": "{count, plural, one {# registrering på denne enhed er} other {# registreringer på denne enhed er}} lavet på en side, der ikke længere er i din menu. Det bliver ikke sendt. Det slettes, når du logger ud."
    }
  },
  "rowsLeft": {
    "title": "{name} efterlod noget ugjort",
    "body": "Rækker gemt uden dens svar venter stadig, og Adminium spørger ikke længere selv: {rows}. Åbn Tilføjelser for at se dem og få dem bogført eller lukke dem."
  },
  "ruleStops": {
    "title": "{name} kan ikke spørges om {table}",
    "switchedOff": "Den er slået fra for den app, der fører {table}. Rækker gemt der venter: {rows}. Slå den til for appen, så bliver de bogført, eller luk dem under Tilføjelser.",
    "notConnected": "Den er ikke længere forbundet med den app, der fører {table}. Rækker gemt der venter: {rows}. Forbind den igen, så bliver de bogført, eller luk dem under Tilføjelser.",
    "ruleOff": "Dens regel for {table} er slået fra. Rækker gemt der før venter: {rows}. Slå reglen til, så bliver de bogført, eller luk dem under Tilføjelser.",
    "invalid": "Dens regel for {table} nævner noget, tilføjelsen ikke har. Rækker gemt der venter: {rows}. Opdater appen eller tilføjelsen, eller ret reglen, så bliver de bogført. Du kan også lukke dem under Tilføjelser."
  }
} as const;
