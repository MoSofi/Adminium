// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/files.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "toast": {
    "restored": "{name} er gendannet",
    "restoreFailed": "Denne fil kunne ikke gendannes",
    "trashed": "{name} er flyttet til papirkurven",
    "trashFailed": "Denne fil kunne ikke flyttes til papirkurven"
  },
  "title": "Filer",
  "subtitle": "Alle filer på denne server: dem på poster og i biblioteket. Og hvor hver enkelt opbevares.",
  "search": "Søg efter filnavn",
  "trash": {
    "notice": {
      "title": "Papirkurven tømmer sig selv",
      "body": "En fil i papirkurven fjernes helt, data og det hele, når denne servers opbevaringsperiode er udløbet. Gendan det, du stadig skal bruge, inden da."
    }
  },
  "listFailed": {
    "title": "Disse filer kunne ikke indlæses"
  },
  "empty": {
    "filtered": {
      "title": "Intet her",
      "body": "Ryd søgningen, eller vælg en anden genvej i sidepanelet."
    },
    "title": "Ingen filer endnu",
    "body": "Filer havner her, når nogen føjer en til en post eller udfylder et filfelt.",
    "library": "Intet er uploadet her endnu."
  },
  "loadMore": "Indlæs flere filer",
  "usage": {
    "label": "Lagerplads i brug",
    "used": "{size} brugt",
    "count": "{count, plural, one {# fil} other {# filer}}",
    "diskLabel": "Brugt plads",
    "ofDisk": "{used} af {size} på denne disk"
  },
  "rail": {
    "label": "Filgenveje",
    "byTable": "Efter tabel",
    "byDestination": "Efter destination",
    "byConnection": "Efter forbindelse"
  },
  "preset": {
    "all": "Alle filer",
    "unattached": "Ikke brugt endnu",
    "trash": "Papirkurv",
    "recent": "Seneste",
    "unattachedHelp": "Uploads, som ingen post tog. De flyttes til papirkurven efter {hours} timer.",
    "library": "Uploadet her"
  },
  "column": {
    "name": "Fil",
    "size": "Størrelse",
    "attachedTo": "På post",
    "destination": "Destination",
    "added": "Tilføjet",
    "actions": "Handlinger"
  },
  "row": {
    "unattached": "Ikke brugt endnu",
    "localDestination": "Denne servers disk",
    "noRecord": "Ikke på en post",
    "uploadedHere": "Uploadet her"
  },
  "action": {
    "restore": "Gendan",
    "download": "Download",
    "deleteNamed": "Slet {name}",
    "delete": "Slet"
  },
  "drawer": {
    "none": "Ingen",
    "subtitle": "{size} · {type}",
    "destination": "Destination",
    "attachedTo": "På post",
    "uploadedBy": "Uploadet af",
    "added": "Tilføjet",
    "attachedAt": "I brug siden",
    "trashedAt": "Flyttet til papirkurven",
    "id": "Fil-id",
    "checksum": "Checksum",
    "previewTitle": "Forhåndsvisning af {name}",
    "previewNone": "Der er ingen forhåndsvisning af denne filtype.",
    "previewTrashed": "En fil i papirkurven kan ikke forhåndsvises.",
    "previewFailed": "Filen kan ikke vises her. Download den for at åbne den.",
    "previewTruncated": "Viser de første {size}."
  },
  "view": {
    "label": "Hvordan filer vises",
    "grid": "Gitter",
    "list": "Liste"
  },
  "upload": {
    "open": "Upload",
    "title": "Upload filer",
    "subtitle": "Føj filer til denne server.",
    "connection": "Hvilken forbindelse de hører til",
    "drop": "Træk filer hertil",
    "browse": "Gennemse din computer",
    "sending": "Uploader",
    "cancelOne": "Annullér {name}",
    "removeOne": "Fjern {name}",
    "complete": "Upload fuldført",
    "completeBody": "Filerne er i biblioteket nu. Føj en til en post med Vælg eksisterende… i dens felt. Posten får sin egen kopi.",
    "send": "{count, plural, one {Upload # fil} other {Upload # filer}}",
    "done": "Færdig",
    "failed": "Mislykkedes",
    "cancelled": "Annulleret"
  },
  "publicUploads": {
    "notice": {
      "quota": {
        "title": "Filer fra dine formularer bliver afvist",
        "body": "De filer, fremmede har sendt med dine formularer, og som venter på deres svar, fylder den plads, der er sat af til dem ({gb} GB). Den bliver fri, når de sendes eller udløber, eller hæv grænsen under Indstillinger."
      },
      "quotaColumns": {
        "title": "Kunders filer bliver afvist",
        "body": "De filer, kunder har uploadet til dine apps, og som venter på deres ordre, fylder den plads, der er sat af til dem ({gb} GB). Den bliver fri, når de bestiller, eller filerne udløber, eller hæv grænsen under Indstillinger."
      },
      "cap": {
        "title": "En besøgende har sendt for mange filer",
        "body": "En netværksadresse har sendt {n} filer på en dag, det højeste tilladte. Dens næste filer afvises indtil i morgen."
      },
      "bytes": {
        "title": "En besøgende har sendt for meget",
        "body": "En netværksadresse har sendt {mb} MB filer på en dag, det højeste tilladte. Dens næste filer afvises indtil i morgen."
      }
    }
  },
  "originals": {
    "notice": {
      "title": "Dokumentet til {number} blev ikke lavet",
      "failed": "Det kunne ikke laves, så ingen har modtaget det. Åbn posten for at se årsagen, og lav det så igen.",
      "held": "{reason} Det er ikke blevet udleveret. Når det er rettet, skal du lave det igen.",
      "missing": "Et originaldokument mangler"
    },
    "taken": {
      "other": "En anden posts dokument har allerede nummeret {number}.",
      "deleted": "Nummeret {number} hører til et dokument fra {date}, hvis post er slettet. Et udstedt nummer bliver aldrig brugt igen."
    },
    "mail": "Dokumentet er stadig ved at blive lavet. Du finder det snart bag linket.",
    "waiting": "Dokumentet er ved at blive lavet. Prøv igen om et øjeblik.",
    "first": {
      "says": "Dokumentet {number}, som dette hører til, er ikke lavet endnu. Bring først det i orden."
    },
    "elsewhere": {
      "title": "{number} blev udstedt til en anden eller til en anden adresse",
      "body": "Posten nævner nu en anden person eller en anden adresse, eller dens link hører til en anden eller ingen adresse, så den, der bad om dokumentet, fik intet. Er det den samme person, så åbn dokumentet, og send det selv til vedkommende. Hvis ikke, så giv posten tilbage til den person, det blev udstedt til, eller annuller det og udsted et nyt.",
      "says": "Dokumentet {number} blev udstedt til en anden end den, posten nævner nu. Giv først posten tilbage til den person."
    },
    "notIssued": "Ikke udstedt endnu, og intet nummer er brugt."
  }
} as const;
