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
      "namesLeftBody": "Nogle begivenheder i kalenderen {calendar} kunne ikke fjernes, før denne forbindelse sluttede. Bed {person} om at slette dem der."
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
