// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/xConnect.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "sentBy": "Sendt af {name} hos {business}. Du behøver ikke en konto til dette.",
  "yourAccount": "kalender",
  "titleReconnect": "Forbind din kalender til {business} igen",
  "title": "Forbind din kalender til {business}",
  "titleReconnectBy": "{sender} har bedt dig forbinde din kalender til {business} igen",
  "titleBy": "{sender} har bedt dig forbinde din kalender til {business}",
  "hi": "Hej {name},",
  "willHeading": "Hvad den gør og ikke gør",
  "will1": "Dine bookinger hos {business} vises i en kalender ved navn {calendar} på din {account}-konto og flyttes eller fjernes, når en booking ændres.",
  "will2": "Når du er optaget i din egen kalender, kan du ikke bookes. Skranken ser en grå blok med “Optaget”, aldrig hvad det er.",
  "will3": "Kun “optaget” læses, aldrig hvad en begivenhed hedder.",
  "button": "Forbind med {provider}",
  "signInOne": "{provider} beder dig logge ind på sin egen side. {business} ser aldrig din adgangskode.",
  "signInMany": "{providers} beder dig logge ind på sin egen side. {business} ser aldrig din adgangskode.",
  "or": " eller ",
  "worksOnce": "Dette link virker én gang.",
  "linkFor": "Dette link er til {address} og virker én gang.",
  "theProvider": "udbyderen",
  "whoSent": "den, der sendte det",
  "tryAgain": "Prøv igen",
  "nothingTitle": "Intet blev forbundet",
  "doneTitle": "Færdig – dine bookinger hos {business} vises i en kalender ved navn {calendar}.",
  "doneClose": "Du kan lukke denne side.",
  "doneAs": "Forbundet som {address}. Du kan lukke denne side.",
  "doneDiffers": "Det er ikke den adresse, {business} har på dig, så de har fået besked. Hvis det er den forkerte konto, så bed {who} om et nyt link.",
  "doneLater": "For at afbryde senere kan du spørge {who} eller fjerne adgangen for {business} på din {provider}-konto.",
  "deniedBody": "Du gav ikke adgang på siden hos {provider}, så din kalender er uændret, og {business} kan ikke se den.",
  "partialTitle": "Et felt blev ikke markeret",
  "partialBody": "{business} skal bruge alle felter på siden hos {provider}, ellers ville bookinger eller optagede tider forsvinde uden varsel. Intet blev forbundet.",
  "differentTitle": "Det er en anden konto",
  "differentBody": "Dette link forbinder den konto, du brugte før. Log ind med den, eller bed {who} om et nyt link.",
  "otherTitle": "Du er allerede forbundet på en anden måde",
  "otherBody": "Der er allerede forbundet en kalender for dig. Bed {who} om at afbryde den først.",
  "adminTitle": "Din Microsoft 365-administrator skal godkende denne app først",
  "adminBody": "Din organisation lader ikke folk selv godkende adgang til kalenderen. Intet blev forbundet.",
  "adminWhat": "Bed din administrator åbne Microsoft Entra, gå til App registrations → denne app → API permissions og trykke på “Grant admin consent”. Åbn derefter dette link igen.",
  "setupTitle": "Det kan ikke forbindes endnu",
  "setupBody": "{business} mangler stadig at gøre opsætningen færdig. Der er ikke noget galt hos dig, og du skal ikke gøre noget. Bed {who} om at tjekke opsætningen.",
  "theBusiness": "Virksomheden",
  "cannotTitle": "Det kan ikke forbindes her",
  "cannotBody": "Denne adresse kan ikke nås fra internettet, så {provider} kan ikke sende dig tilbage hertil.",
  "deadTitle": "Dette link virker ikke længere",
  "deadBody": "Det er måske allerede brugt eller over 7 dage gammelt. Intet er ændret. Bed den, der sendte det, om et nyt.",
  "nothingBody": "Login kunne ikke gøres færdigt, så din kalender er uændret. Prøv igen fra denne side.",
  "back": "Tilbage til Adminium",
  "books": {
    "title": "Forbind regnskabet for {business}",
    "titleReconnect": "Log ind igen til regnskabet for {business}",
    "titleBy": "{sender} beder dig forbinde regnskabet for {business}",
    "titleReconnectBy": "{sender} beder dig logge ind igen til regnskabet for {business}",
    "will1": "Fakturaer og dagens omsætning fra {business} kan gå til din {account}-konto. Intet sendes, før nogen hos {business} slår det til.",
    "will2": "Der kommer kun nye poster til. Intet i dit regnskab ændres eller slettes.",
    "will3": "Dine firmaer, konti og momssatser læses, og poster slås op på deres nummer.",
    "doneTitle": "Færdig – {business} er forbundet med {provider}.",
    "doneNext": "Gå tilbage til {business}, og vælg firmaet. Intet sendes før det.",
    "denied": "Du gav ikke adgang på siden hos {provider}, så intet blev forbundet, og dit regnskab er uændret.",
    "partial": "{business} har brug for alle felter på siden hos {provider}, ellers ville poster mangle, uden at nogen så det. Intet blev forbundet.",
    "other": "Der er allerede forbundet en anden konto her. Bed {who} om at afbryde den først.",
    "nothing": "Login kunne ikke gøres færdigt, så intet blev forbundet. Prøv igen fra denne side.",
    "titleOwn": "Forbind dit regnskab",
    "titleReconnectOwn": "Log ind igen til dit regnskab",
    "will1Own": "Dine fakturaer og dagens omsætning kan gå til din {account}-konto. Intet sendes, før du slår det til i Adminium.",
    "doneTitleOwn": "Færdig – dit regnskab er forbundet med {provider}.",
    "setupTitle": "{provider} tog ikke imod denne servers nøgler",
    "setupBody": "Klient-id’et eller hemmeligheden, der er gemt her, er forkert eller udløbet. Der er ikke noget galt med dit login. Indtast en ny hemmelighed i guiden, og log så ind igen.",
    "openGuide": "Åbn guiden"
  }
} as const;
