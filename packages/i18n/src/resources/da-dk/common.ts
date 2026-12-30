// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "Luk",
    "notifications": "Notifikationer",
    "retry": "Prøv igen",
    "undo": "Fortryd",
    "close": "Luk",
    "cancel": "Annuller",
    "back": "Tilbage",
    "loading": "Indlæser",
    "clearSearch": "Ryd søgning",
    "clear": "Ryd",
    "save": "Gem",
    "supabasePoolerUser": "På Supabases pooler er brugeren rollen, et punktum og din projekt-ref – for eksempel adminium_rw.abcdefghijklmnop – og adgangskoden er rollens."
  },
  "auth": {
    "headline": "Forvandl enhver database til et dashboard.",
    "description": "Forbind PostgreSQL, og Adminium genererer en admin-app med eget tema og styr på rettigheder — helt uden kode.",
    "trust": "Open source · Selvhostet · Dine data forbliver dine",
    "signIn": {
      "title": "Velkommen tilbage",
      "subtitle": "Log ind på din Adminium-server.",
      "passwordSetTitle": "Adgangskode gemt",
      "passwordSetSubtitle": "Log ind med din e-mail og den adgangskode, du lige har valgt.",
      "email": "E-mail",
      "emailInvalid": "Indtast en gyldig e-mailadresse.",
      "password": "Adgangskode",
      "passwordRequired": "Indtast din adgangskode.",
      "showPassword": "Vis adgangskode",
      "hidePassword": "Skjul adgangskode",
      "remember": "Forbliv logget ind",
      "forgot": "Glemt?",
      "submit": "Log ind",
      "invalid": "Ugyldig e-mail eller adgangskode.",
      "rateLimited": "For mange forsøg — prøv igen om et minut.",
      "failed": "Login mislykkedes. Tjek din forbindelse, og prøv igen.",
      "identifier": "E-mail eller loginnavn",
      "identifierInvalid": "Indtast din e-mail eller dit loginnavn.",
      "invalidIdentifier": "Loginnavn eller e-mail og adgangskode passer ikke sammen.",
      "passwordSetSubtitleName": "Log ind med din e-mail eller dit loginnavn og den adgangskode, du lige har valgt.",
      "haveCode": "Har du en kode?",
      "idle": "Du blev logget ud efter et stykke tid uden brug. Der blev ikke efterladt noget på skærmen.",
      "kept": "Du er logget ud, men der ligger stadig indtastninger på enheden, som aldrig blev sendt. Luk alle andre faner med dette websted for at slette dem."
    },
    "forgot": {
      "title": "Nulstil din adgangskode",
      "email": "E-mail",
      "emailInvalid": "Indtast en gyldig e-mailadresse.",
      "submit": "Send nulstillingslink",
      "sentTitle": "Tjek din e-mail",
      "resend": "Send igen",
      "back": "Tilbage til login",
      "done": "Tilbage til login",
      "rateLimited": "For mange anmodninger — prøv igen senere.",
      "failed": "Noget gik galt. Prøv igen.",
      "smtpUnconfigured": "Dette Adminium har ingen mailserver konfigureret og kan derfor ikke sende et nulstillingslink. Bed en administrator om at nulstille din adgangskode.",
      "subtitle": "Indtast din e-mail, så sender vi dig et nulstillingslink.",
      "sentBody": "Vi har sendt et nulstillingslink til {email}. Det udløber om 15 minutter.",
      "resendHint": "Fik du det ikke?",
      "subtitleName": "Indtast din e-mail eller dit loginnavn.",
      "nameSentTitle": "Det sker der nu",
      "nameSentBody": "Hvis kontoen har en e-mailadresse, er et nulstillingslink på vej. Hvis du logger ind med et navn og ikke har en e-mail, så bed din arbejdsplads om et nyt loginlink."
    },
    "reset": {
      "title": "Vælg en adgangskode",
      "subtitle": "Skal være på mindst {min} tegn.",
      "password": "Adgangskode",
      "confirm": "Bekræft adgangskode",
      "showPassword": "Vis adgangskode",
      "hidePassword": "Skjul adgangskode",
      "strength": "Adgangskodens styrke",
      "weak": "Svag",
      "fair": "Rimelig",
      "good": "God",
      "strong": "Stærk",
      "tooShort": "Brug mindst {min} tegn.",
      "submit": "Gem adgangskode",
      "failed": "Det blev ikke gemt. Prøv igen.",
      "mismatch": "Adgangskoderne er ikke ens."
    },
    "otp": {
      "title": "Tofaktorgodkendelse",
      "subtitle": "Indtast den 6-cifrede kode fra din godkendelsesapp.",
      "code": "Engangskode",
      "recoveryCode": "Gendannelseskode",
      "useRecovery": "Mistet din enhed? Brug en gendannelseskode",
      "useAuthenticator": "Brug din godkendelsesapp i stedet",
      "submit": "Bekræft",
      "invalid": "Koden virkede ikke. Prøv igen.",
      "failed": "Bekræftelse mislykkedes. Tjek din forbindelse, og prøv igen."
    },
    "staff": {
      "subtitle": "{app} · Log ind for personale",
      "shared": "Delt tablet? Alle logger ind med deres egen konto.",
      "remember": "Forbliv logget ind på denne tablet",
      "invalid": "Vi kunne ikke logge dig ind. Tjek din e-mail og adgangskode, og prøv igen.",
      "rateLimited": "For mange forsøg. Prøv igen om et minut.",
      "offline": "Kan ikke nå {app}. Tjek netværket.",
      "opening": "Åbner {app}…",
      "openingApp": "Åbner appen…",
      "signedInAs": "Logget ind som {name}",
      "codeInvalid": "Koden virkede ikke. Prøv den nyeste fra din app."
    }
  },
  "slipCode": {
    "title": "Indtast din kode",
    "subtitle": "Den står på den seddel, du har fået af din arbejdsplads.",
    "label": "Kode",
    "invalid": "Indtast koden fra din seddel.",
    "submit": "Fortsæt",
    "back": "Tilbage til login",
    "failedTitle": "Den kode virker ikke",
    "failedBody": "Tjek den mod din seddel. Hvis den stadig ikke virker, så bed din arbejdsplads om en ny."
  },
  "confirmPerson": {
    "title": "Er dette din medarbejderpost?",
    "checking": "Tjekker, hvem der er logget ind…",
    "signedOutBody": "Log ind med din egen konto for at svare. Intet ændres, før du gør det.",
    "signIn": "Log ind",
    "signedInBody": "Du er logget ind som {name}. Hvis du svarer ja, knyttes en medarbejderpost hos din arbejdsplads til denne konto. Gør det kun, hvis din arbejdsplads har bedt dig om det.",
    "confirm": "Ja, det er mig",
    "otherAccount": "Brug en anden konto",
    "doneTitle": "Du er knyttet til posten",
    "doneBody": "Din medarbejderpost hører nu til denne konto.",
    "deadTitle": "Dette link virker ikke",
    "deadBody": "Det er måske udløbet, allerede brugt, erstattet af et nyere eller beregnet til en anden konto. Bed din arbejdsplads om et nyt, eller log ind med en anden konto.",
    "failed": "Det lykkedes ikke. Prøv igen.",
    "retry": "Prøv igen",
    "continue": "Fortsæt"
  },
  "nav": {
    "home": "Hjem",
    "primary": "Primær",
    "account": "Konto",
    "signOut": "Log ud",
    "empty": "Sider vises her, når en database er forbundet.",
    "connection": {
      "shared": "Delt",
      "unnamed": "Forbindelse"
    },
    "imports": "Importér data",
    "exports": "Dataeksporter",
    "emailTemplates": "E-mailskabeloner",
    "invoices": "Fakturaer",
    "reportBuilder": "Rapportbygger",
    "automations": "Automatiseringer",
    "translations": "Oversættelser",
    "workflowLogs": "Arbejdsgangslog",
    "notificationSettings": "Notifikationsindstillinger",
    "scheduledReports": "Planlagte rapporter",
    "group": {
      "workspace": "Sider",
      "library": "Bibliotek",
      "planning": "Planlægning",
      "people": "Personer",
      "account": "Konto"
    },
    "back": "Tilbage",
    "team": "Personer",
    "roles": "Roller og rettigheder",
    "audit": "Auditlog",
    "security": "Adgangskode og sessioner",
    "files": "Filer",
    "addOnSettings": "Indstillinger: {name}",
    "emptyWithheld": "Der er endnu ikke delt nogen sider med din rolle. Bed en administrator om adgang.",
    "emptyConnected": "Sider vises her, når de er lavet ud fra den forbundne database.",
    "app": {
      "openStaff": "Åbn personaleskærmene",
      "openStaffInstance": "Åbn personaleskærmene · {instance}"
    },
    "drawerTitle": "Navigation",
    "emptyPartsOff": "Intet er slået til for dig lige nu. Spørg en administrator.",
    "teams": "Teams",
    "otherDatabases": "Andre databaser",
    "recordKeeping": "Registrering",
    "texts": "Sms",
    "legalTexts": "Juridiske tekster",
    "analytics": "Analyse",
    "mailboxes": "Postkasser"
  },
  "apps": {
    "frame": {
      "noFrames": "Denne app kræver en browser, der understøtter rammer."
    }
  },
  "topbar": {
    "search": "Søg…",
    "notifications": "Notifikationer",
    "notificationsUnread": "Notifikationer, {count} ulæste",
    "notificationsLoading": "Indlæser notifikationer",
    "notificationsError": "Notifikationerne kunne ikke indlæses.",
    "notificationsEmpty": "Du er helt ajour.",
    "theme": "Skift mellem lys / mørk",
    "userMenu": "Kontomenu",
    "profile": "Profil",
    "preferences": "Præferencer",
    "studio": "Administration",
    "dataConnections": "Dataforbindelser",
    "workspaceSettings": "Serverindstillinger",
    "help": "Hjælpecenter",
    "askForHelp": "Bed om hjælp",
    "changelog": "Nyheder",
    "signOut": "Log ud",
    "toggleSidebar": "Slå sidepanelet til/fra",
    "payments": "Betalinger",
    "putOnline": "Læg det online…",
    "shipping": "Forsendelse"
  },
  "palette": {
    "dialog": "Kommandopalet",
    "placeholder": "Skriv en kommando, eller søg…",
    "navigate": "Naviger",
    "actions": "Handlinger",
    "askAi": "Spørg AI",
    "shortcuts": "Tastaturgenveje",
    "signOut": "Log ud",
    "themeDark": "Mørk tilstand",
    "themeLight": "Lys tilstand",
    "footerNavigate": "naviger",
    "footerOpen": "vælg",
    "footerClose": "luk",
    "recent": "Seneste",
    "searching": "Søger i poster…",
    "records": "Poster",
    "empty": "Ingen resultater for „{query}“",
    "apps": "Apps"
  },
  "shortcuts": {
    "title": "Tastaturgenveje",
    "subtitle": "Arbejd hurtigere i hele Adminium",
    "close": "Luk",
    "dismiss": "Luk eller afvis",
    "palette": "Åbn kommandopaletten",
    "panel": "Vis genvejspanelet",
    "search": "Fokusér søgning",
    "sidebar": "Slå sidepanelet til/fra",
    "studio": "Gå til Administration",
    "theme": "Skift mellem lys / mørk",
    "then": "derefter",
    "footerPre": "Tryk på",
    "footerPost": "når som helst for at åbne dette panel."
  },
  "states": {
    "checked": "tjekket for 8 sek. siden",
    "diagnostics": "Diagnostik",
    "reference": {
      "label": "Reference",
      "copy": "Kopiér reference",
      "copied": "Kopieret",
      "hint": "Angiv den, når du rapporterer problemet — din serverlog indeholder det samme id."
    },
    "notFound": {
      "title": "Siden blev ikke fundet",
      "body": "Vi kunne ikke finde den side. Den er måske flyttet, eller linket er ødelagt.",
      "primary": "Tilbage til dashboardet",
      "secondary": "Kontakt support"
    },
    "forbidden": {
      "title": "Du har ikke adgang",
      "body": "Denne side er adgangsbegrænset. Bed en administrator om at give dig adgang.",
      "primary": "Anmod om adgang",
      "secondary": "Gå tilbage"
    },
    "error": {
      "title": "Noget gik galt",
      "body": "Adminium stødte på en uventet fejl under behandlingen af denne anmodning. Detaljerne findes i serverloggen.",
      "primary": "Prøv igen"
    },
    "dbUnreachable": {
      "title": "Databasen kan ikke nås",
      "body": "Vi kunne ikke forbinde til prod-db. Dine dashboards genoptages, så snart forbindelsen er genoprettet.",
      "primary": "Prøv forbindelsen igen",
      "secondary": "Redigér forbindelsen",
      "diag": {
        "status": "forbindelsen fik timeout (10s)",
        "hint": "tillad 52.9.14.2, prøv så igen"
      }
    },
    "maintenance": {
      "title": "Planlagt vedligeholdelse",
      "body": "Adminium er under vedligeholdelse og er tilbage om kort tid. Tak for tålmodigheden.",
      "primary": "Se status"
    },
    "rateLimited": {
      "title": "Grænsen for forespørgsler er nået",
      "body": "For mange forespørgsler på kort tid. Vent et par minutter, og prøv igen.",
      "primary": "Prøv igen",
      "secondary": "Gå tilbage"
    },
    "offline": {
      "title": "Du er offline",
      "body": "Tjek din internetforbindelse. Adminium forbinder automatisk igen, når du er tilbage.",
      "primary": "Prøv igen nu",
      "banner": "Du er offline — forbinder igen…"
    },
    "expiredLink": {
      "title": "Dette link er udløbet",
      "body": "Magiske login-links udløber efter 10 minutter. Bed om et nyt for at fortsætte.",
      "primary": "Send et nyt link",
      "secondary": "Tilbage til login"
    },
    "expiredSession": {
      "title": "Din session er udløbet",
      "body": "Af sikkerhedsmæssige årsager blev du logget ud efter en periode uden aktivitet. Log ind for at fortsætte, hvor du slap.",
      "primary": "Log ind igen"
    },
    "emptyNoSources": {
      "title": "Ingen datakilder endnu",
      "body": "Forbind en database, så genererer Adminium dit første admin-dashboard.",
      "primary": "Forbind en database",
      "secondary": "Importér eksempeldata"
    },
    "emptyNoPages": {
      "title": "Ingen sider endnu",
      "body": "En database er forbundet, men der er endnu ikke lavet sider ud fra den. Lav dem i Administration, eller installer en app."
    },
    "emptyWithheld": {
      "title": "Ingen sider er delt med dig endnu",
      "body": "Der er endnu ikke delt nogen sider med din rolle. Bed en administrator om adgang."
    },
    "readOnly": {
      "title": "Skrivebeskyttet tilstand",
      "body": "Du har Viewer-adgang til denne server. Du kan udforske dashboards, men redigering og destruktive handlinger er slået fra.",
      "primary": "Anmod om redigeringsadgang",
      "secondary": "Forstået"
    },
    "suspended": {
      "title": "Denne server er suspenderet",
      "body": "Denne server er suspenderet af en administrator. Dine data er bevaret — kontakt serverens ejer for at få adgang igen.",
      "primary": "Kontakt ejeren",
      "secondary": "Gå tilbage"
    },
    "connectionPaused": {
      "title": "Denne forbindelse er sat på pause",
      "body": "En administrator har sat databasen bag denne side på pause, så den indlæser ikke data lige nu. Intet er slettet – det hele er tilbage, så snart forbindelsen genoptages under Administration → Dataforbindelser.",
      "secondary": "Gå tilbage"
    },
    "appDisabled": {
      "title": "Denne app er slået fra",
      "body": "En administrator har slået appen fra. Intet er slettet — slå den til i Administration → Apps.",
      "secondary": "Gå tilbage"
    },
    "screensOff": {
      "title": "Disse skærme er slået fra",
      "body": "Personaleskærmene i denne app er slået fra. Intet er slettet — slå dem til i Administration → Apps.",
      "secondary": "Gå tilbage"
    },
    "appExternal": {
      "title": "Denne app åbner for sig selv",
      "body": "Den åbner på sin egen adresse, ikke i dashboardet.",
      "primary": "Åbn den"
    },
    "partOff": {
      "title": "Denne del af appen er slået fra",
      "body": "En administrator har slået denne del af appen fra. Intet er slettet — slå den til i Administration → Apps under Dele.",
      "secondary": "Tilbage"
    },
    "partsOff": {
      "title": "Intet er slået til for dig",
      "body": "Alle dine roller hører til en del af en app, som er slået fra lige nu. Intet er slettet. Bed en administrator om at slå delen til eller give dig en anden rolle."
    },
    "outdated": {
      "title": "Siden er forældet",
      "body": "Adminium er sandsynligvis blevet opdateret, mens siden var åben, og en del af siden findes ikke længere. Genindlæs siden for at fortsætte.",
      "primary": "Genindlæs"
    }
  },
  "notFound": {
    "title": "Denne side er forsvundet",
    "body": "Siden, du leder efter, findes ikke eller er blevet flyttet. Tjek adressen, eller gå tilbage til dit dashboard.",
    "errorLine": "Fejl 404",
    "searchPlaceholder": "Søg efter en side…",
    "matches": "Matchende sider",
    "popular": "Populære destinationer",
    "goBack": "Gå tilbage",
    "backToDashboard": "Tilbage til dashboardet",
    "noMatches": "Ingen sider matcher „{query}“"
  },
  "page": {
    "emptyLayout": {
      "title": "Denne side har endnu intet at vise",
      "board": "Knyt den til en tabel med en statuskolonne, så bliver dens rækker til kort grupperet i kolonner.",
      "calendar": "Knyt den til en tabel med en datokolonne, så bliver dens rækker til begivenheder i månedsgitteret.",
      "scheduler": "Knyt den til en tabel med en datokolonne og den person, der planlægges, så bliver dens rækker til vagter på en tidslinje.",
      "action": "Åbn sideindstillinger",
      "askAdmin": "Bed en administrator om at gøre opsætningen færdig."
    },
    "invalid": {
      "title": "Denne sides konfiguration er ugyldig",
      "body": "Det gemte sidedokument bestod ikke valideringen og kan ikke vises."
    },
    "renderError": {
      "title": "Denne side kunne ikke vises"
    },
    "tooNew": {
      "title": "Denne side kræver et nyere Adminium",
      "body": "Denne side blev gemt med konfigurationsversion {version}, men dette build forstår højst version {latest}. Opdatér Adminium for at åbne den."
    },
    "unknownTemplate": {
      "title": "Ukendt sideskabelon",
      "body": "Denne side bruger en skabelon, som dette build ikke kender. Den kan stamme fra et nyere Adminium eller fra en udvidelse, der ikke er installeret."
    },
    "linkFilters": {
      "pending": "Linkets filtre anvendes",
      "failedTitle": "Linkets filtre kunne ikke anvendes",
      "failedBody": "Listen vises ikke, så den ikke forveksles med den filtrerede.",
      "showAll": "Vis hele listen",
      "group": "Filtre fra linket"
    },
    "settingsLoading": "Indlæser indstillingerne"
  },
  "mutation": {
    "created": "Post oprettet",
    "updated": "Post opdateret",
    "deleted": "Post slettet"
  },
  "undo": {
    "done": "Ændring fortrudt",
    "failed": "Ændringen kunne ikke fortrydes"
  },
  "projectAction": {
    "done": "{label}: udført",
    "failed": "{label} blev ikke fuldført",
    "menu": "Handlinger",
    "run": "Kør",
    "selected": "{count, plural, one {# post} other {# poster}}"
  },
  "prefs": {
    "theme": {
      "label": "Tema",
      "light": "Lys",
      "dark": "Mørk",
      "system": "System"
    },
    "accent": {
      "label": "Accentfarve",
      "indigo": "Indigo",
      "blue": "Blå",
      "teal": "Blågrøn",
      "violet": "Violet",
      "rose": "Rosa",
      "red": "Rød",
      "orange": "Orange",
      "black": "Sort"
    },
    "density": {
      "label": "Tæthed",
      "comfortable": "Komfortabel",
      "compact": "Kompakt"
    },
    "locale": {
      "label": "Sprog",
      "directionNote": "Tekstretning: højre mod venstre (indstilles automatisk af sproget)",
      "communityDraft": "Denne oversættelse er et fællesskabsudkast — den er endnu ikke gennemgået af en indfødt taler."
    }
  },
  "account": {
    "title": "Konto",
    "subtitle": "Identiteten for din aktuelle session. Visningspræferencer og notifikationsindstillinger administreres på deres egne sider.",
    "preferencesLink": "Præferencer",
    "notificationsLink": "Notifikationsindstillinger",
    "name": "Navn",
    "email": "E-mail",
    "roles": "Roller",
    "twoFactor": "Tofaktor",
    "on": "Slået til",
    "off": "Slået fra",
    "nameRequired": "Angiv dit navn.",
    "confirmPassword": "Nuværende adgangskode",
    "confirmPasswordHelper": "Bekræft, at det er dig, før din login-adresse ændres.",
    "save": "Gem ændringer",
    "saveFailed": "Din profil kunne ikke gemmes",
    "saved": "Profil opdateret",
    "accessTitle": "Adgang",
    "accessSubtitle": "Hvad denne konto må, og hvordan den beviser, hvem den er.",
    "rolesHelper": "Roller tildeles af en administrator og kan ikke ændres fra din egen konto.",
    "manageTwoFactor": "Administrer",
    "setUpTwoFactor": "Konfigurer",
    "securityLink": "Adgangskode og sessioner",
    "preferences": {
      "title": "Præferencer",
      "subtitle": "Hvordan Adminium ser ud og læses for dig — på denne og alle andre enheder, du logger ind fra.",
      "workspaceDefault": "Serverens standard",
      "personal": "Personlig",
      "usingDefault": "Bruger serverens standard ({value})",
      "reset": "Nulstil til serverens standard",
      "resetFailed": "Denne præference kunne ikke nulstilles. Prøv igen.",
      "appliesInstantly": "Ændringer træder i kraft med det samme og gemmes i din profil."
    },
    "emailHelperLink": "Bruges til at logge ind. For at ændre den skal du bruge din adgangskode og et link, der sendes til den nye adresse.",
    "savedProfileBody": "Dine nye oplysninger bruges nu på denne server.",
    "emailPendingTitle": "Tjek din nye adresse",
    "emailPendingBody": "Vi har sendt et link til {email}. Indtil du åbner det, skal du fortsat logge ind med {current}.",
    "confirmEmail": {
      "action": "Bekræft adresse",
      "back": "Tilbage til din konto",
      "body": "Adressen fra din e-mail bliver login-adresse for denne konto.",
      "doneBody": "Log ind med din nye adresse fra nu af.",
      "doneTitle": "Adressen er ændret",
      "failedBody": "Det er måske udløbet, erstattet af et nyere eller hører til en anden konto. Du kan bede om et nyt på din kontoside.",
      "failedTitle": "Dette link virker ikke",
      "takenBody": "Den adresse hører nu til en anden konto. Vælg en anden på din kontoside.",
      "title": "Bekræft din nye adresse"
    }
  },
  "settings": {
    "defaults": {
      "title": "Globale standarder",
      "subtitle": "Standarder for udseende og sprog for hele serveren.",
      "explainer": "Disse standarder gælder for alle brugere, medmindre de tilsidesætter dem. Alle kan vælge deres egne præferencer under Profil → Præferencer — personlige præferencer vinder altid for den bruger.",
      "appearanceHeading": "Standarder for udseende",
      "languageHeading": "Standarder for sprog og region",
      "adoption": "{following, number} af {total, plural, one {# bruger} other {# brugere}} følger denne standard.",
      "weekStartNote": "Ugens første dag og talformater følger sproget.",
      "save": "Gem standarder",
      "saved": "Serverens standarder er opdateret",
      "saveFailed": "Serverens standarder kunne ikke gemmes. Prøv igen.",
      "liveNote": "Når du gemmer, udsendes ændringen live — loggede brugere, der følger en standard, ser den uden at genindlæse.",
      "workspaceView": {
        "label": "Arbejdsområder i menuen"
      }
    },
    "notifications": {
      "subtitle": "Vælg, hvad du får besked om, og hvordan",
      "matrixLabel": "Giv mig besked om",
      "rowHeader": "Hændelse",
      "saving": "Gemmer…",
      "saved": "Gemt",
      "unavailable": "Ikke tilgængelig endnu",
      "loading": "Indlæser præferencer",
      "errorTitle": "Disse indstillinger kunne ikke indlæses",
      "emptyTitle": "Intet at konfigurere endnu",
      "emptyBody": "Notifikationshændelser vises her, efterhånden som producenterne udgives.",
      "saveFailed": "Denne ændring kunne ikke gemmes."
    },
    "translations": {
      "locales": {
        "heading": "Tilgængelige sprog",
        "help": "Slå et sprog fra for at fjerne det fra alle sprogvælgere. De, der allerede bruger det, beholder det, indtil de vælger et andet."
      },
      "locale": {
        "builtin": "Indbygget",
        "custom": "Brugerdefineret",
        "overrides": "{count, plural, =0 {ingen tilpasset tekst} one {# tilpasset tekst} other {# tilpassede tekster}}",
        "enable": "Slå til",
        "disable": "Slå fra",
        "delete": "Slet",
        "deleted": "Sprog fjernet",
        "deletedDetail": "{users, plural, one {# person} other {# personer}} er sat tilbage til serverens standard; {strings, plural, one {# oversættelse} other {# oversættelser}} er slettet.",
        "deleteFailed": "Sproget kunne ikke fjernes",
        "add": "Tilføj et sprog",
        "added": "Sprog tilføjet",
        "create": "Tilføj sprog",
        "id": "Sprogkode",
        "intlTag": "Formatregler fra",
        "native": "Navn på sproget selv",
        "english": "Navn på engelsk",
        "dir": "Tekstretning",
        "ltr": "Venstre mod højre",
        "rtl": "Højre mod venstre",
        "font": "Skriftsystem",
        "latin": "Latinsk",
        "arabic": "Arabisk",
        "cjk": "Kinesisk / japansk / koreansk",
        "intlHelp": "Formatregler afgør, hvordan tal, datoer og flertalsformer opfører sig. Vælg det nærmeste sprog, der allerede har dem — det behøver ikke at matche din sprogkode."
      },
      "legal": {
        "lockedIn": "Låst på {language}.",
        "lockedWhy": "Det er det juridiske sæts tekster, kontrolleret for hvert af dets 8 sprog. De kan ikke ændres her; en ny udgave af det juridiske sæt ændrer dem, og apps læser dem fra sættet.",
        "write": "Skriv den…",
        "writeTitle": "Skriv en låst tekst på {language}",
        "wording": "Juridisk ordlyd",
        "why": "Det er lovens ordlyd. Det juridiske sæt leverer den kontrolleret på 8 sprog; {language} er ikke et af dem, så du skriver den én gang og står inde for den.",
        "english": "Engelsk",
        "model": "forlægget",
        "checked": "kontrolleret",
        "whyLocked": "Hvorfor låst",
        "whyLockedText": "Det en virksomhed skal fortælle sine kunder, med ord kontrolleret efter loven.",
        "never": "Udfyld med AI skriver aldrig låste tekster, og Eksport til Adminium tilbyder dem aldrig.",
        "type": "Skriv denne sætning for at bekræfte",
        "copy": "Kopiér sætningen",
        "matches": "Passer. Gem er slået til.",
        "notYet": "Passer ikke endnu. Gem er slået fra, indtil den gør.",
        "audit": "Gemt i revisionsloggen med dit navn, tidspunktet, sætningen og teksten.",
        "cancel": "Annuller",
        "save": "Gem den låste tekst",
        "saved": "Låst tekst gemt"
      }
    }
  },
  "onboarding": {
    "title": "Kom godt i gang",
    "subtitle": "Nogle få trin for at gøre din server klar.",
    "loading": "Indlæser din tjekliste…",
    "welcome": "Velkommen til Adminium, {name} 👋",
    "progressBody": "Du har gennemført {done} af {total} opsætningstrin. Gennemfør resten for at låse op for det hele.",
    "completeBody": "Alt er klar — din server er fuldt konfigureret.",
    "ringLabel": "{done} af {total} trin gennemført",
    "done": "Færdig",
    "skip": "Spring over for nu",
    "goToWorkspace": "Gå til dashboardet",
    "help": {
      "title": "Brug for hjælp?",
      "body": "Vi er her for at hjælpe dig hurtigt i gang."
    },
    "steps": {
      "connectDatabase": {
        "title": "Forbind en database",
        "desc": "Peg Adminium mod din Postgres, MySQL eller SQLite — en skrivebeskyttet rolle er nok.",
        "time": "5 min",
        "action": "Forbind"
      },
      "chooseTables": {
        "title": "Vælg dine tabeller",
        "desc": "Vælg hvilke tabeller der bliver til sider — personlige data maskeres som standard.",
        "time": "2 min",
        "action": "Vælg"
      },
      "inviteTeammates": {
        "title": "Inviter holdkammerater",
        "desc": "Få dit team med til at udforske og samarbejde.",
        "time": "2 min",
        "action": "Inviter"
      },
      "workspaceDefaults": {
        "title": "Angiv serverens standarder",
        "desc": "Tema, accent, tæthed og sprog for alle.",
        "time": "1 min",
        "action": "Angiv"
      }
    },
    "entry": {
      "wayBack": "Kom godt i gang · {done}/{total}",
      "dismiss": "Skjul tjeklisten",
      "continue": "Fortsæt opsætning",
      "banner": "Færdiggør opsætningen af din server — {done} af {total} trin klaret."
    },
    "timeZone": {
      "question": "Din servers ur står på {zone}. Hvilken tid læser dine kunder?",
      "desc": "E-mails og påmindelser skriver klokkeslæt i denne tidszone.",
      "label": "Tidszone",
      "noMatch": "Ingen matchende tidszone",
      "save": "Gem",
      "failed": "Tidszonen kunne ikke gemmes. Prøv igen.",
      "choose": "Vælg"
    },
    "desktopSetup": {
      "title": "Velkommen til Adminium",
      "subtitle": "Fire korte trin, og Adminium har bygget en administrationsapp ud fra din database. Alt bliver på denne computer.",
      "progress": "Opsætningsforløb",
      "back": "Tilbage",
      "continue": "Fortsæt",
      "createAccount": "Opret konto og fortsæt",
      "step": {
        "location": "Velkommen",
        "database": "Din første database",
        "account": "Din konto",
        "generate": "Generér"
      },
      "dataDir": {
        "heading": "Hvor skal Adminium gemme dine data?",
        "description": "Dine databaser, indstillinger og sikkerhedskopier ligger alle i denne mappe. Alt bliver på denne computer — intet uploades nogen steder.",
        "label": "Datamappe",
        "loading": "Læser den nuværende placering…",
        "pending": "Adminium genstarter, når du fortsætter, så det kan flytte til denne mappe.",
        "change": "Skift…",
        "revert": "Fortryd",
        "dialogTitle": "Vælg, hvor Adminium gemmer dine data",
        "cloudSyncTitle": "Denne mappe synkroniseres til skyen",
        "cloudSyncWarning": "Adminium gemmer sine data i SQLite-filer. {provider} synkroniserer filer i “{folder}” ved at kopiere dem i baggrunden, hvilket kan ødelægge en database, der er åben — og miste data uden varsel. Vælg en mappe uden for {provider}.",
        "chooseAnother": "Vælg en anden mappe",
        "useAnyway": "Brug den alligevel — jeg accepterer risikoen",
        "unusableTitle": "Adminium kan ikke bruge den mappe",
        "failed": "Adminium kunne ikke bruge den mappe."
      },
      "source": {
        "heading": "Hvad skal Adminium bygge ud fra?",
        "description": "Adminium læser en databases skema og genererer en administrationsapp ud fra det. Du kan tilføje flere databaser senere.",
        "groupLabel": "Databasekilde",
        "local": {
          "title": "Opret en ny lokal database",
          "description": "Start fra ingenting, eller fra en skemafil du allerede har. Databasen oprettes inde i din datamappe.",
          "name": "Databasenavn",
          "namePlaceholder": "Drift",
          "nameUnusable": "Brug mindst ét bogstav eller tal — filnavnet bygges ud fra dette.",
          "fileHelper": "Opretter {file}",
          "schemaLabel": "Start fra",
          "blank": "Tom",
          "fromFile": "En skemafil",
          "schemaFile": "Skemafil",
          "schemaFileHelper": ".sql, pg_dump, Prisma, Drizzle, TypeORM, Sequelize, schema.rb, Django eller Adminium-JSON. Adminium oversætter det til SQLite.",
          "placeholder": "Generér pladsholderposter automatisk",
          "placeholderHelper": "Du importerede et skema uden rækker. Fyld hver tabel med realistiske eksempeldata, så dine dashboards og diagrammer vises med det samme."
        },
        "openSqlite": {
          "title": "Åbn en eksisterende SQLite-fil",
          "description": "Peg Adminium mod en .sqlite-fil på denne computer. Den åbnes, hvor den ligger — intet kopieres eller flyttes.",
          "browse": "Vælg en .sqlite-fil…",
          "change": "Vælg en anden fil…",
          "networkTitle": "Den fil ligger på et netværksdrev",
          "networkBody": "SQLite-låsning er upålidelig over netværksdrev, og en afbrudt forbindelse midt i en skrivning kan ødelægge databasen. En kopi på denne computers egen disk er sikrere."
        },
        "remote": {
          "title": "Forbind til en serverdatabase",
          "description": "PostgreSQL eller MySQL. Kræver en database, der kan nås på netværket; Adminiums egne tabeller bliver stadig på denne computer.",
          "networkNote": "Kræver en database, der kan nås på netværket",
          "metaNote": "Adminiums egne tabeller — dine sider, indstillinger og login — bliver i datamappen på denne computer under alle omstændigheder.",
          "engine": "Motor",
          "name": "Forbindelsesnavn",
          "namePlaceholder": "Produktion",
          "dsn": "Forbindelsesstreng",
          "dsnHelper": "Adminium tester den, når det forbinder. Brug en skrivebeskyttet rolle, hvis du kun vil have dashboards."
        },
        "demo": {
          "title": "Udforsk demodatabasen",
          "description": "En færdig database over teamdrift, så du kan se, hvad Adminium bygger, før du peger det mod dine egne data. Slet den, når du vil.",
          "unavailable": "Denne udgave indeholder ikke demodataene, så der er intet at indlæse. Vælg en af mulighederne ovenfor."
        }
      },
      "account": {
        "heading": "Opret din konto",
        "description": "Dette er administratorkontoen for denne kopi af Adminium. Adgangskoden beskytter dine sikkerhedskopier og alle, du deler med på dit netværk — du bliver ikke spurgt om den ved hver opstart.",
        "name": "Dit navn",
        "email": "E-mail",
        "password": "Adgangskode",
        "passwordHelper": "Mindst {min} tegn.",
        "confirm": "Bekræft adgangskode",
        "strength": "Adgangskodens styrke",
        "strengthLevels": {
          "weak": "Svag",
          "fair": "Nogenlunde",
          "good": "God",
          "strong": "Stærk"
        },
        "singleUser": "Spring login over på denne computer",
        "singleUserHelper": "Adminium logger dig automatisk ind, når du åbner det her. Slå dette fra, hvis andre bruger denne maskine. Du kan ændre det senere under Indstillinger → Skrivebord.",
        "locale": "Sprog",
        "theme": "Udseende",
        "alreadyExists": "Denne kopi af Adminium har allerede en konto. Log ind med den i stedet.",
        "failed": "Adminium kunne ikke oprette den konto."
      },
      "generate": {
        "checking": "Tjekker forbindelsen…",
        "creating": "Sætter din database op…",
        "introspecting": "Læser dit skema — tabeller, kolonner og relationer…",
        "working": "Arbejder…",
        "offlineNote": "Alt dette sker på denne computer.",
        "failedTitle": "Adminium kunne ikke sætte den database op",
        "refusedTitle": "Adminium kunne ikke oprette forbindelse til den database",
        "failedBody": "Noget gik galt. Prøv igen.",
        "retry": "Prøv igen",
        "changeConnection": "Ret forbindelsen",
        "connectRefused": "Databasen afviste forbindelsen.",
        "readFailed": "Adminium kunne ikke læse databasens tabeller."
      }
    },
    "connectProvider": {
      "or": "eller",
      "supabase": {
        "title": "Forbind Supabase",
        "body": "Log ind på Supabase, og vælg et projekt.",
        "action": "Forbind Supabase",
        "again": "Forbind Supabase igen",
        "expired": "Supabase-forbindelsen er udløbet.",
        "failed": "Supabase kunne ikke forbindes.",
        "connecting": "Forbinder dit Supabase-projekt…",
        "picked": "Valgt. Du logger ind på Supabase, når din konto findes."
      },
      "existing": {
        "title": "Brug et eksisterende projekt",
        "change": "Skift",
        "label": "Indtast databaseadgangskoden til projektet {project}",
        "labelNoName": "Indtast databaseadgangskoden til dette projekt",
        "help": "Operatøren ser den aldrig: den går direkte til denne installation.",
        "connect": "Forbind",
        "back": "Tilbage",
        "failed": "Den adgangskode gav ingen forbindelse. Tjek den, og prøv igen."
      }
    }
  },
  "views": {
    "baseView": "Alle poster",
    "menuLabel": "Gemte visninger",
    "saveAs": "Gem aktuel som visning…",
    "updateActive": "Opdater „{name}“",
    "rename": "Omdøb…",
    "setDefault": "Angiv som standard",
    "delete": "Slet…",
    "saveTitle": "Gem visning",
    "save": "Gem visning",
    "renameTitle": "Omdøb visning",
    "saveName": "Gem navn",
    "nameLabel": "Visningsnavn",
    "namePlaceholder": "f.eks. Aktive denne måned",
    "nameRequired": "Angiv et navn til denne visning.",
    "saveFailed": "Visningen kunne ikke gemmes.",
    "deleteTitle": "Slet visning",
    "deleteBody": "Dette fjerner den gemte visning. Dine data påvirkes ikke.",
    "deletePrompt": "Skriv visningens navn for at bekræfte",
    "deleteConfirm": "Slet visning",
    "savedToast": "Visning „{name}“ gemt.",
    "updatedToast": "Visning „{name}“ opdateret.",
    "defaultToast": "„{name}“ er nu standardvisningen.",
    "deletedToast": "Visning „{name}“ slettet."
  },
  "builder": {
    "view": "Vis",
    "edit": "Rediger",
    "done": "Færdig",
    "addWidget": "Tilføj widget",
    "saveLayout": "Gem layout",
    "saving": "Gemmer…",
    "savedShort": "Gemt",
    "options": "Dashboard-indstillinger",
    "resetLayout": "Nulstil layout",
    "resetTitle": "Nulstil til det delte layout?",
    "resetBody": "Dette fjerner dine personlige ændringer og gendanner det dashboard, alle ser. Dine data påvirkes ikke.",
    "resetConfirm": "Nulstil layout",
    "resetDone": "Layout nulstillet til den delte standard.",
    "sharedNote": "Du redigerer det delte dashboard, som alle ser.",
    "personalNote": "Du redigerer dit personlige layout — kun du ser disse ændringer.",
    "sampleNote": "Kortene viser eksempeltal, mens du redigerer. Dine data kommer tilbage, når du er færdig med at redigere.",
    "savedShared": "Dashboard gemt for alle med adgang.",
    "empty": "Dette dashboard har endnu ingen widgets.",
    "emptyAction": "Tilføj widget",
    "palette": {
      "title": "Tilføj widget",
      "count": "{count} widgets",
      "searchLabel": "Søg widgets",
      "searchPlaceholder": "Søg widgets…",
      "clear": "Ryd søgning",
      "noResults": "Ingen widgets matcher “{query}”.",
      "add": "Tilføj {name}",
      "added": "{name} tilføjet."
    },
    "inspector": {
      "title": "Konfigurer widget",
      "empty": "Denne widget har ingen indstillinger at konfigurere.",
      "locked": "Låst",
      "lockedHint": "Dette felt er angivet af kilden og kan ikke redigeres her.",
      "selectPlaceholder": "Vælg…",
      "increment": "Forøg",
      "decrement": "Formindsk",
      "done": "Færdig"
    },
    "item": {
      "configure": "Konfigurer {name}",
      "duplicate": "Dupliker {name}",
      "remove": "Fjern {name}",
      "removed": "{name} fjernet.",
      "duplicated": "{name} duplikeret.",
      "unboundHint": "Denne widget viser eksempeldata her og på live-siden. Åbn Konfigurer for at forbinde den til en tabel.",
      "unbound": "Eksempeldata"
    },
    "families": {
      "kpi": "KPI’er",
      "charts": "Diagrammer",
      "tables": "Tabeller",
      "feeds": "Feeds",
      "calendar": "Kalender",
      "boards": "Tavler",
      "geo": "Kort",
      "media": "Medier",
      "communication": "Kommunikation",
      "forms": "Formularer",
      "chrome": "Navigation",
      "system": "System",
      "domain": "Domæne"
    },
    "versions": "Versioner",
    "versionsEmpty": "Ingen gemte versioner endnu",
    "saveAsVersion": "Gem som version",
    "saveVersionTitle": "Gem en version",
    "saveVersionBody": "Tager et øjebliksbillede af det aktuelle dokument. Gendan det når som helst fra Versioner.",
    "versionName": "Versionsnavn",
    "versionNamePlaceholder": "f.eks. Før Q3-satsændringen",
    "discard": "Kassér ændringer",
    "discardTitle": "Kassér dine ændringer?",
    "discardBody": "Dashboardet vender tilbage til, som det så ud, da du åbnede editoren. Dine data påvirkes ikke.",
    "discardConfirm": "Kassér ændringer",
    "keepEditing": "Fortsæt redigering",
    "discarded": "Ændringer kasseret.",
    "binding": {
      "addFilter": "Tilføj filter",
      "brokenBody": "Den svarer ikke længere til en forespørgsel, som denne version forstår, så widgetten viser en fejl på live-siden.",
      "brokenTitle": "Denne widgets forespørgsel er defekt",
      "bucketColumn": "Datokolonne",
      "bucketRequired": "Vælg den kolonne, der indeholder datoen.",
      "bucketUnit": "Gruppér tid efter",
      "columnNone": "Ingen",
      "columnPlaceholder": "Vælg en kolonne…",
      "connect": "Forbind til data",
      "edit": "Rediger forespørgsel",
      "event": {
        "category": "Kategorikolonne (valgfri)",
        "date": "Startdatokolonne",
        "end": "Slutdatokolonne (valgfri)",
        "title": "Titelkolonne"
      },
      "filterColumnRequired": "Vælg en kolonne.",
      "filterColumn": "Kolonne",
      "filterListHelper": "Adskil værdier med kommaer.",
      "filterOp": "Betingelse",
      "filterValue": "Værdi",
      "fn": {
        "avg": "Gennemsnit",
        "countDistinct": "Antal forskellige værdier",
        "count": "Antal rækker",
        "max": "Maksimum",
        "median": "Median",
        "min": "Minimum",
        "sum": "Sum"
      },
      "groupByColumns": "Kolonner",
      "groupByRequired": "Denne visning kræver en opdelingskolonne.",
      "groupByRows": "Rækker",
      "groupBy": "Gruppér efter",
      "incompleteBody": "Udfyld de fremhævede felter — en halvfærdig forespørgsel ville fejle på det live dashboard.",
      "incompleteTitle": "Denne forespørgsel er ikke færdig",
      "limit": "Maks. antal rækker der hentes",
      "loadingSchema": "Indlæser tabeller…",
      "lossyBody": "Dele af den — ekstra målinger, sorteringer eller links til sidefiltre — vises ikke her og går tabt, hvis du gemmer.",
      "lossyTitle": "Denne forespørgsel er mere avanceret end editoren",
      "measureColumnRequired": "Denne beregning kræver en kolonne.",
      "measureColumn": "Af kolonne",
      "measureFn": "Beregn",
      "noConnectionBody": "Widgets kan kun bindes på en side, der hører til en forbindelse.",
      "noConnectionTitle": "Denne side har ingen databaseforbindelse",
      "noDateColumns": "Denne tabel har ingen dato- eller tidsstempelkolonne.",
      "noFilters": "Ingen filtre — hver eneste række i tabellen tælles med.",
      "noSnapshotBody": "Tabeller og kolonner kommer fra forbindelsens seneste introspektion. Kør introspektion i Administration, og åbn derefter denne editor igen.",
      "noSnapshotTitle": "Intet skema-snapshot for denne forbindelse",
      "op": {
        "between": "er mellem",
        "ilike": "indeholder (uanset store/små bogstaver)",
        "in": "er en af",
        "isNull": "er tom",
        "like": "indeholder",
        "notNull": "er ikke tom"
      },
      "orderAsc": "Ældste / laveste først",
      "orderBy": "Sortér efter",
      "orderDesc": "Nyeste / højeste først",
      "orderDir": "Retning",
      "orderNone": "Databasens rækkefølge",
      "pickTableFirst": "Vælg en tabel for at vælge dens kolonner.",
      "removeFilter": "Fjern filter",
      "remove": "Fjern datakilde",
      "save": "Brug denne forespørgsel",
      "sectionBreakdown": "Opdeling",
      "sectionColumns": "Kolonner",
      "sectionFilters": "Filtre",
      "sectionMeasure": "Måling",
      "sectionRows": "Rækker",
      "sectionSource": "Kilde",
      "sectionTime": "Tidsakse",
      "sectionWindow": "Periode",
      "selectColumns": "Kolonner der skal vises",
      "selectRequired": "Vælg mindst én kolonne at vise.",
      "shape": {
        "calendarEvents": "Daterede begivenheder",
        "categorical": "En værdi pr. kategori",
        "distribution": "Spredningen i én kolonne",
        "matrix": "Et gitter med rækker og kolonner",
        "metricDelta": "Et tal sammenlignet med den foregående periode",
        "multiTimeseries": "Én linje over tid pr. kategori",
        "recordList": "En liste af rækker",
        "record": "Én række",
        "singleMetric": "Ét enkelt tal",
        "stream": "Et live-feed af de seneste rækker",
        "timeseries": "En værdi over tid",
        "tree": "En værdi pr. kategori, opdelt i to niveauer",
        "geoPoints": "En værdi pr. sted eller område",
        "flows": "Hvor meget der flytter sig fra én kategori til en anden",
        "ohlc": "Åbning, højeste, laveste og lukning pr. periode",
        "booleanMap": "Et til/fra-flag pr. nøgle"
      },
      "shapeHelper": "Ændrer du dette, ændres det, hvilke forespørgselsindstillinger der gælder.",
      "shapeLabel": "Hvad denne widget viser",
      "summaryColumns": "{count, plural, one {# kolonne} other {# kolonner}}",
      "summaryFilters": "{count, plural, one {# filter} other {# filtre}}",
      "tableEmpty": "Ingen matchende tabel.",
      "tablePlaceholder": "Søg i tabeller…",
      "tableRequired": "Vælg en tabel at forespørge.",
      "table": "Tabel eller view",
      "title": "Datakilde",
      "unbindableBody": "Den viser en dataform, som forespørgselsmotoren endnu ikke bygger, så den gengiver sit eget eksempelindhold.",
      "unbindableTitle": "Denne widget kan endnu ikke forespørge data",
      "unboundBody": "Den viser eksempeltal her OG på live-siden. Forbind den til en tabel for at vise rigtige data.",
      "unboundTitle": "Ikke forbundet til dine data",
      "unit": {
        "day": "Dagligt",
        "hour": "Hver time",
        "month": "Månedligt",
        "quarter": "Kvartalsvis",
        "week": "Ugentligt",
        "year": "Årligt"
      },
      "valueColumnRequired": "Vælg den kolonne, der skal måles.",
      "valueColumn": "Værdikolonne",
      "windowColumn": "Datokolonne",
      "windowLast": "Seneste",
      "windowNone": "Al tid",
      "windowRequired": "Sammenligning med den foregående periode kræver en datokolonne.",
      "windowUnit": {
        "day": "dage",
        "hour": "timer",
        "month": "måneder",
        "quarter": "kvartaler",
        "week": "uger",
        "year": "år"
      },
      "windowUnitLabel": "Enhed",
      "role": {
        "flagKey": "Nøglekolonne",
        "flagValue": "Til/fra-kolonne"
      },
      "roleColumnsRequired": "Udfyld hver påkrævet kolonne, og lad ingen stå tomme før en, du har udfyldt — disse kolonner læses i rækkefølge.",
      "readKind": "Hvad der læses",
      "kind": {
        "query": "Tabellens rækker",
        "cohort": "Hvem der kommer tilbage (en kohorte)",
        "funnel": "Hvor langt rækker når (en tragt)"
      },
      "lossyPeriodBody": "Dens faste periode vises ikke her og forsvinder, hvis du gemmer.",
      "sectionCohort": "Hvem der kommer tilbage",
      "cohort": {
        "first": "Første dato",
        "firstHelper": "Hver række hører til gruppen for ugen eller måneden for denne dato.",
        "firstRequired": "Vælg den dato, hver række starter på.",
        "returns": "Kommer tilbage i",
        "returnsHelper": "En tabel med en kolonne, der peger på disse rækker.",
        "noReturns": "Ingen tabel peger på denne.",
        "returnsRequired": "Vælg den tabel, rækker kommer tilbage i.",
        "returnsPlaceholder": "Vælg en tabel…",
        "link": "Forbundet via",
        "linkRequired": "Vælg den kolonne, der peger på denne tabel.",
        "returnsDate": "Dato for tilbagekomst",
        "returnsDateRequired": "Vælg den dato, en række kom tilbage på.",
        "unit": "Gruppér efter",
        "periods": "Viste perioder",
        "periodsHelper": "2 til 12, denne medregnet.",
        "value": "Hver celle viser",
        "percent": "Gruppens andel",
        "count": "Hvor mange der kom tilbage"
      },
      "sectionFunnel": "Hvor langt rækker når",
      "funnel": {
        "by": "Trin",
        "byStages": "En valgkolonnes stadier",
        "byDates": "Datokolonner, i rækkefølge",
        "stageColumn": "Valgkolonne",
        "noChoices": "Denne tabel har ingen valgkolonne.",
        "stageColumnRequired": "Vælg en valgkolonne.",
        "steps": "Trin, i rækkefølge",
        "stepsHelper": "En række på et senere trin tæller med ved hvert trin før det.",
        "stepsRequired": "Vælg 2 til 12 trin.",
        "dates": "En række har nået et trin, når dens dato og alle før den er udfyldt.",
        "step": "Trin {n}",
        "removeStep": "Fjern trin {n}",
        "addStep": "Tilføj et trin",
        "datesRequired": "Vælg 2 til 6 forskellige datokolonner uden tomme trin.",
        "follows": "Kun rækker i boardets periode",
        "on": "Periode læst på",
        "onFirst": "Det første trins dato",
        "onRequired": "Vælg den dato, perioden læses på."
      }
    }
  },
  "setup": {
    "title": "Konfigurer Adminium",
    "subtitle": "Opret den første administrator. Det sker kun én gang.",
    "progress": "Opsætningsforløb",
    "steps": {
      "account": "Administratorkonto",
      "consent": "Privatliv"
    },
    "account": {
      "name": "Dit navn",
      "email": "E-mail",
      "emailInvalid": "Indtast en gyldig e-mailadresse.",
      "password": "Adgangskode",
      "passwordHelper": "Mindst {min} tegn.",
      "passwordTooShort": "Brug mindst {min} tegn.",
      "confirm": "Bekræft adgangskode",
      "passwordMismatch": "Adgangskoderne er ikke ens.",
      "continue": "Fortsæt",
      "strength": "Adgangskodens styrke",
      "strengthLevels": {
        "weak": "Svag",
        "fair": "Nogenlunde",
        "good": "God",
        "strong": "Stærk"
      }
    },
    "consent": {
      "telemetry": {
        "title": "Del anonyme brugsdata",
        "description": "Hjælper os med at se, hvilke databasemotorer vi skal prioritere. Slået fra, indtil du slår det til."
      },
      "updates": {
        "title": "Søg efter nye udgivelser",
        "description": "Viser en besked, når en ny version — også en sikkerhedsrettelse — er tilgængelig. Det spørger GitHub om den nyeste udgivelse, hvilket afslører denne instans’ IP-adresse og version over for GitHub. Der sendes ikke andet."
      },
      "sentTitle": "Præcis hvad der sendes:",
      "sent": {
        "instanceId": "Et tilfældigt instans-id (en UUID genereret her; ikke udledt af dit navn, din vært eller din database)",
        "version": "Den Adminium-version, denne instans kører",
        "engines": "Hvilke typer databasemotorer der er forbundet (f.eks. “postgres”) — kun typerne"
      },
      "neverTitle": "Sendes aldrig:",
      "never": {
        "schema": "Dit skema — ingen tabel-, kolonne- eller enum-navne",
        "rows": "Dine data — ikke en eneste række, aldrig",
        "connections": "Forbindelsesstrenge, værtsnavne eller legitimationsoplysninger",
        "people": "Brugeres e-mails, navne eller id’er",
        "llm": "AI-prompter eller kørselsindhold"
      },
      "reversible": "Begge dele er slået fra som standard, og du kan ændre dem senere under Indstillinger.",
      "back": "Tilbage",
      "finish": "Opret administratorkonto"
    },
    "error": {
      "alreadyCompleted": "Denne instans er allerede sat op. Log ind med den eksisterende administratorkonto.",
      "rejected": "Serveren afviste de oplysninger. Tjek e-mail og adgangskode, og prøv igen.",
      "failed": "Opsætningen mislykkedes. Tjek din forbindelse, og prøv igen."
    }
  },
  "about": {
    "title": "Om Adminium",
    "subtitle": "Version, licens og hvor denne instans’ kildekode findes.",
    "version": "Version",
    "license": "Licens",
    "metaStore": "Metalager",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "Frit og open source",
      "body": "Adminium er open source under MIT-licensen. Du må frit bruge, studere, ændre og dele det, sælge det eller hoste det for andre; ophavsrets- og licensteksten skal følge med koden."
    },
    "viewLicense": "Læs licensen",
    "viewSource": "Hent kildekoden",
    "updates": {
      "title": "Opdateringer",
      "description": "Om denne instans søger efter nye udgivelser."
    },
    "update": {
      "disabled": "Opdateringstjek er slået fra, så denne instans kontakter aldrig GitHub. Slå det til under Indstillinger for at høre om nye udgivelser.",
      "current": "Du kører den nyeste udgivelse.",
      "available": "Adminium {version} er tilgængelig",
      "availableBody": "Du kører {version}.",
      "viewRelease": "Se udgivelsesnoter"
    },
    "desktop": {
      "unknown": "Ukendt",
      "appVersion": "App-version",
      "serverVersion": "Serverversion",
      "migration": "Meta-store-migrering",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Node-runtime",
      "system": {
        "title": "System"
      },
      "dataDir": "Datamappe",
      "reveal": "Vis i mappe",
      "secret": {
        "title": "Hemmelighedslager",
        "safe": "Krypteret af dit operativsystem",
        "plainWarning": "Denne computer har ingen tilgængelig systemnøglering, så din Adminium-hemmelighed gemmes ukrypteret på disken. Alle, der kan læse denne maskines filer, kan læse den. Opret en login-nøglering (eller en Linux-secret-service), og genstart Adminium for at beskytte den."
      },
      "updates": {
        "title": "Opdateringer",
        "mode": {
          "notify": "Underret mig om nye versioner",
          "manual": "Kun når jeg tjekker",
          "disabled": "Fra (offline)"
        },
        "disabledBody": "Automatiske opdateringer er slået fra (offline). Installér nye versioner manuelt.",
        "check": "Søg efter opdateringer",
        "checking": "Tjekker…",
        "lastChecked": "Sidst tjekket {when}",
        "available": "Version {version} er tilgængelig",
        "none": "Du har den nyeste version.",
        "unavailable": "Opdateringer er slået fra i denne installation.",
        "error": "Kunne ikke søge efter opdateringer.",
        "download": "Hent opdatering",
        "downloading": "Henter… {percent} %",
        "downloaded": "Version {version} er klar til installation",
        "restart": "Genstart for at installere",
        "downloadError": "Overførslen blev ikke gennemført. Du kan prøve igen.",
        "toast": {
          "available": "En ny version af Adminium er tilgængelig",
          "view": "Vis",
          "downloading": "Opdateringen hentes i baggrunden",
          "downloaded": "Opdateringen er klar til installation",
          "downloadedBody": "Genstart Adminium for at gøre opdateringen færdig.",
          "restart": "Genstart nu",
          "failed": "Opdateringen kunne ikke hentes"
        }
      },
      "legal": {
        "title": "Licenser",
        "agpl": "Adminium Desktop er open source under MIT-licensen.",
        "viewLicense": "Vis licens",
        "licenseTitle": "MIT-licensen",
        "licenseUnavailable": "Den medfølgende licensfil er ikke tilgængelig i denne build.",
        "viewNotices": "Tredjepartslicenser",
        "noticesTitle": "Tredjepartsmeddelelser",
        "noticesUnavailable": "Tredjepartsmeddelelser genereres, når appen pakkes, og er ikke tilgængelige i denne build.",
        "source": "Kildekode",
        "close": "Luk"
      },
      "telemetry": {
        "title": "Anonyme brugsdata",
        "label": "Del anonyme brugsdata",
        "description": "Hjælper os med at beslutte, hvilke databasemotorer vi skal prioritere. Slået fra, medmindre du slår det til; der sendes aldrig skema, data eller personlige oplysninger.",
        "saveFailed": "Indstillingen kunne ikke gemmes. Prøv igen."
      },
      "diagnostics": {
        "title": "Diagnostik",
        "description": "Oplysninger, der hjælper, når du rapporterer et problem. Der medtages intet skema eller data.",
        "copy": "Kopiér diagnostiske oplysninger",
        "copied": "Kopieret",
        "showLogs": "Vis logfiler",
        "dataSize": "Datastørrelse: {size}"
      }
    },
    "putOnline": {
      "title": "Læg det online",
      "body": "Kør denne installation på sin egen offentlige adresse.",
      "cta": "Læg det online…"
    },
    "countryCredit": {
      "before": "Besøgendes lande:",
      "after": "({licence}), data fra {month}."
    }
  },
  "changelog": {
    "title": "Ændringslog",
    "subtitle": "Produktnyheder og udgivelser.",
    "allReleases": "Alle udgivelser",
    "tag": {
      "new": "Nyt",
      "improved": "Forbedret",
      "fixed": "Rettet",
      "security": "Sikkerhed"
    },
    "filter": {
      "all": "Alle",
      "label": "Filtrér ændringer efter type"
    },
    "empty": {
      "title": "Intet under dette filter",
      "body": "Ingen udgivelse har endnu indeholdt en ændring af den slags.",
      "clear": "Vis alle ændringer"
    }
  },
  "kb": {
    "title": "Vidensbase",
    "subtitle": "{count, plural, one {# guide} other {# guides}} · fuld dokumentation på docs.adminium.dev",
    "openDocs": "Åbn dokumentationen",
    "browse": "Gennemse efter emne",
    "hero": {
      "title": "Hvad kan vi hjælpe med?",
      "subtitle": "Søg i guides, API-dokumentation og fejlfinding.",
      "placeholder": "Søg i vidensbasen…",
      "label": "Søg i vidensbasen",
      "clear": "Ryd søgning"
    },
    "category": {
      "start": "Kom godt i gang",
      "connect": "Forbind data",
      "api": "API og udvikling",
      "security": "Sikkerhed og adgang",
      "selfhost": "Selv-hosting",
      "trouble": "Fejlfinding",
      "count": "{count, plural, one {# artikel} other {# artikler}}",
      "selected": "Filtreret"
    },
    "list": {
      "all": "Alle guides",
      "clear": "Ryd filter"
    },
    "empty": {
      "title": "Ingen guides matcher din søgning",
      "body": "Prøv et andet ord, eller søg i den fulde dokumentation på docs.adminium.dev.",
      "openDocs": "Åbn dokumentationen"
    },
    "article": {
      "apiKeys": {
        "title": "Godkendelse med API-nøgler",
        "excerpt": "Opret og tilbagekald nøgler — og hvorfor en nøgle kun vises for dig én gang."
      },
      "audit": {
        "title": "Læs revisionsloggen",
        "excerpt": "Hvem ændrede hvad, hvornår og hvorfra."
      },
      "backup": {
        "title": "Sikkerhedskopiér og flyt en instans",
        "excerpt": "export-zip samler din serverkonfiguration; importér den for at genskabe samme opsætning et andet sted."
      },
      "columnRules": {
        "title": "Regler på en kolonne",
        "excerpt": "Hvad der udfylder en kolonne, hvad den accepterer, og hvilke grænser der gælder — ved hver skrivning, ikke kun i én formular."
      },
      "connectDb": {
        "title": "Forbind din første database",
        "excerpt": "Peg Adminium mod PostgreSQL, MySQL eller SQLite og generér en adminapp."
      },
      "connectionFails": {
        "title": "En databaseforbindelse fejler",
        "excerpt": "Læs diagnosekortet: vært, port, TLS og den IP, din database skal tillade."
      },
      "createDialog": {
        "title": "Dialogerne Ny og Rediger",
        "excerpt": "Hvor hvert felt kommer fra, og hvordan du designer din egen i stedet for den genererede."
      },
      "docker": {
        "title": "Selv-hosting med Docker",
        "excerpt": "Det officielle image, docker-compose og drift af en separat metadatabase."
      },
      "firstAdmin": {
        "title": "Opret din første superadministrator",
        "excerpt": "Hvad førstegangsguiden spørger om, og hvorfor den kun kan køre én gang."
      },
      "install": {
        "title": "Installér Adminium",
        "excerpt": "Opret et projekt med én kommando, eller kør Adminium med docker run eller fra et kildekode-checkout."
      },
      "lineItems": {
        "title": "Linjer og bookinger",
        "excerpt": "Tabeller med underlinjer og løbende totaler, kalendere der kender det allerede bookede, og én post pr. chip."
      },
      "manifest": {
        "title": "Sidemanifestet",
        "excerpt": "Hvordan en side beskrives som konfiguration, og hvordan du redigerer en i hånden."
      },
      "missingTables": {
        "title": "Tabeller mangler efter introspektion",
        "excerpt": "Skemasynlighed, udeladte tabeller og en ny generering."
      },
      "readOnly": {
        "title": "Brug en skrivebeskyttet rolle",
        "excerpt": "Introspektion læser kun skemametadata. Giv Adminium færrest mulige rettigheder."
      },
      "rest": {
        "title": "REST API-reference",
        "excerpt": "Hvert endpoint den genererede app udstiller, med request- og responseformater."
      },
      "publicApi": {
        "title": "Endpoints og nøgler til dine sider",
        "excerpt": "Lad en side eller en anden server kalde de tabeller, du vælger, med nøgler, der er begrænset til endpoints og metoder."
      },
      "apiDocsPage": {
        "title": "API-dokumentationssiden",
        "excerpt": "Udgiv /api-docs, så de, der kalder dit API, kan gennemse det og prøve en forespørgsel."
      },
      "roles": {
        "title": "Roller og rettigheder",
        "excerpt": "Tildel Læser, Redaktør og Admin, og byg dine egne roller ud fra rettighedsmatricen."
      },
      "schemaFile": {
        "title": "Generér ud fra en skemafil",
        "excerpt": "Upload et Prisma-skema, en Django-models.py, en Rails-schema.rb eller et .sql-dump — uden forbindelse."
      },
      "secrets": {
        "title": "Sådan opbevarer Adminium dine hemmeligheder",
        "excerpt": "Forbindelsesoplysninger krypteres med ADMINIUM_SECRET. API-nøgler hashes."
      },
      "tableFilters": {
        "title": "Filtrér en tabel",
        "excerpt": "De seks slags filtre, de to en side får af sig selv, og hvordan de følger med en gemt visning."
      },
      "telemetry": {
        "title": "Telemetri og opdateringstjek",
        "excerpt": "Begge er tilvalg og slået fra som standard. Hvad der sendes, hvis du slår dem til."
      },
      "saveAsApp": {
        "title": "Gem en database som app",
        "excerpt": "Gør det, du har bygget på én database, til en appfil, med tjek, fingeraftryk og hver version, du har gemt."
      },
      "installOwnApp": {
        "title": "Installér en app, som nogen har gemt",
        "excerpt": "Gennemgangen før du installerer en appfil, hvordan den opdateres, og hver afvisning i klare ord."
      },
      "appsPerDatabase": {
        "title": "Én app på flere databaser",
        "excerpt": "Installér den samme app én gang pr. database: hvad hver kopi har for sig selv, og én version for alle kopier."
      },
      "workspaces": {
        "title": "Arbejdsområder",
        "excerpt": "Saml en servers databaser i arbejdsområder, ét pr. virksomhed, og vælg, hvordan menuen viser dem."
      },
      "workspaceSenders": {
        "title": "En mailafsender pr. arbejdsområde",
        "excerpt": "Giv hvert arbejdsområde sit eget afsendernavn, sin egen Fra-adresse og postadresse, og vælg, hvem en skabelon sender som."
      },
      "workspaceFiles": {
        "title": "Arbejdsområdefiler",
        "excerpt": "Gem alle databaser i et arbejdsområde som én fil, installér den på en anden server, og gør en installation færdig, der stoppede."
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "Disse indstillinger gælder kun for Adminium-appen på denne computer. De gemmes på denne maskine, ikke i serverens indstillinger.",
      "title": "Skrivebordsindstillinger"
    },
    "security": {
      "heading": "Login"
    },
    "requireLogin": {
      "label": "Kræv login på denne enhed",
      "description": "Adminium logger dig normalt ind automatisk på denne computer. Slå dette til for at blive bedt om din adgangskode ved hver opstart — en god idé, hvis andre kan bruge maskinen. Det træder i kraft, næste gang du åbner Adminium.",
      "savedOn": "Der kræves login ved næste opstart",
      "savedOff": "Adminium springer login over på denne computer",
      "saveFailed": "Indstillingen kunne ikke gemmes. Prøv igen."
    },
    "chip": {
      "local": "Lokal",
      "lanShare": "Lokal · Deles på netværket",
      "remoteDb": "Lokal + fjerndatabase",
      "remoteDbOffline": "Fjerndatabase offline",
      "remoteDbOfflineDetail": "Kan ikke nå {names}. Sider for disse forbindelser viser en genforbindelsestilstand."
    },
    "lan": {
      "heading": "Del på lokalt netværk",
      "label": "Lad andre enheder på dette netværk bruge Adminium",
      "description": "Andre computere, tablets og telefoner på samme netværk kan åbne Adminium i en browser og logge ind med deres egen konto. Adminium skal blive ved med at være åbent på denne computer, for at de kan nå det.",
      "savedOn": "Deler på dit lokale netværk",
      "savedOff": "Deling stoppet — Adminium er tilbage på kun denne computer",
      "saveFailed": "Kunne ikke ændre netværksdeling",
      "noUsers": "Du er den eneste med en konto, så ingen andre kan logge ind endnu. Deling virker alligevel — du skal bare invitere folk, før de kan bruge det.",
      "usersUnknown": "Adminium kunne ikke tjekke, hvem der ellers har en konto på denne computer. Deling virker stadig, og alle med en konto kan logge ind — det er kun dette tjek, der fejlede.",
      "acknowledge": "Forstået — jeg inviterer folk bagefter",
      "port": "Port",
      "portHelper": "Standard {port}",
      "portInvalid": "Brug et tal mellem 1024 og 65535.",
      "applyPort": "Skift port",
      "portInUse": "Port {port} bruges allerede af et andet program.",
      "portInUseHint": "Intet blev ændret — deling er stadig slået fra.",
      "portInUseNoSuggestion": "Intet blev ændret. Prøv en anden port.",
      "tryPort": "Prøv {port}",
      "urlsHeading": "Åbn dette på en anden enhed",
      "noUrls": "Denne computer er ikke forbundet til et netværk lige nu, så der er ingen adresse at dele. Forbind til Wi-Fi eller sæt et kabel i, så udfyldes listen.",
      "copyUrl": "Kopiér",
      "sessions": "{count, plural, =0 {Ingen enheder er logget ind fra dette netværk} one {# enhed logget ind fra dette netværk} other {# enheder logget ind fra dette netværk}}",
      "sessionsUnknown": "Tjekker hvem der er forbundet…",
      "pending": "Starter deling…",
      "mismatch": "Adminium kan stadig nås på dette netværk",
      "mismatchBody": "Deling er slået fra, men serveren har endnu ikke frigivet netværket. Genstart Adminium for at lukke det.",
      "transportTitle": "Trafik på dit lokale netværk er ikke krypteret.",
      "transportBody": "Del kun på netværk, du stoler på. Brug Adminium self-host bag HTTPS til fjernadgang.",
      "firewall": "Første gang du deler, spørger dit styresystem, om indgående forbindelser skal tillades — vælg Tillad, ellers kan andre enheder ikke nå Adminium.",
      "manageTeam": "Administrér brugere og roller"
    },
    "stop": {
      "turn": "Designeren er midt i en omgang.",
      "start": "En app er ved at blive føjet til dette projekt.",
      "save": "Dine ændringer bliver gemt.",
      "restore": "En tidligere version bliver lagt tilbage.",
      "style": "Stilen bliver ændret.",
      "other": "Dette projekt bliver ændret.",
      "quitDetail": "Hvis du afslutter nu, stoppes det, hvor det er. Det, der allerede er skrevet, bliver.",
      "closeDetail": "Hvis du lukker projektet nu, stoppes det, hvor det er. Det, der allerede er skrevet, bliver.",
      "quitAnyway": "Afslut alligevel",
      "closeAnyway": "Luk alligevel",
      "keepWorking": "Arbejd videre",
      "shareDetail": "Hvis du deler nu, stoppes det, hvor det er. Det, der allerede er skrevet, bliver.",
      "shareAnyway": "Stop og del"
    },
    "shared": {
      "banner": "Dette projekt er delt på dit netværk. Designeren er slået fra imens.",
      "details": "Delingsdetaljer"
    }
  },
  "capabilities": {
    "heading": "App-tilladelser",
    "description": "Apps, du installerer, kan bede om at bruge denne computers hardware. Du godkender hver enkelt og kan tilbagekalde adgang når som helst.",
    "grantedTo": "Tilladt for {app}",
    "status": {
      "available": "Tilgængelig",
      "stub": "Ikke tilgængelig endnu",
      "unavailable": "Utilgængelig"
    },
    "allow": {
      "action": "Tillad…"
    },
    "revoke": {
      "action": "Tilbagekald",
      "saved": "Adgang tilbagekaldt",
      "failed": "Kunne ikke tilbagekalde adgang. Prøv igen."
    },
    "grant": {
      "saved": "Adgang tilladt",
      "failed": "Kunne ikke tillade adgang. Prøv igen."
    },
    "catalog": {
      "printerEscpos": {
        "name": "Kvitteringsprinter (ESC/POS)",
        "scope": "Udskriv på kvitteringsprintere og åbn en tilsluttet kasseskuffe"
      }
    },
    "consent": {
      "title": "Tillad {app}?",
      "subtitle": "{app} beder om at bruge denne computers hardware.",
      "willAllow": "Dette vil tillade {app} at:",
      "revokeNote": "Du kan tilbagekalde dette når som helst under Indstillinger → Skrivebord. Tillad kun apps, du stoler på.",
      "deny": "Ikke nu",
      "approve": "Tillad"
    }
  },
  "board": {
    "addCard": "Tilføj kort",
    "compose": {
      "placeholder": "Korttitel…",
      "add": "Tilføj",
      "cancel": "Annuller"
    },
    "empty": {
      "title": "Ingen tavlekolonner",
      "body": "Tilføj et statusfelt for at gruppere kort i kolonner.",
      "noRowsTitle": "Ingen kort endnu",
      "noRowsBody": "Kort vises her, så snart tabellen har rækker."
    }
  },
  "calendar": {
    "dateRange": "Datointerval",
    "compose": {
      "placeholder": "Begivenhedstitel…",
      "add": "Tilføj",
      "cancel": "Annuller",
      "open": "Tilføj begivenhed",
      "choose": "Hvad denne begivenhed gælder",
      "choosePlaceholder": "Vælg…"
    },
    "agenda": {
      "empty": "Intet planlagt"
    }
  },
  "scheduler": {
    "prevWeek": "Forrige uge",
    "nextWeek": "Næste uge",
    "week": "Uge",
    "month": "Måned",
    "resource": "Ressource",
    "coverage": "Dækning",
    "addShift": "Tilføj vagt",
    "shiftCount": "{n} vagter"
  },
  "planning": {
    "drawer": {
      "close": "Luk",
      "loading": "Indlæser post",
      "error": "Denne post kunne ikke indlæses."
    }
  },
  "chat": {
    "messageSent": "Besked sendt",
    "sendFailed": "Beskeden kunne ikke sendes."
  },
  "templates": {
    "crud": {
      "title": "Poster",
      "description": "En søgbar tabel med rækker, hvor du kan tilføje, redigere og slette."
    },
    "dashboard": {
      "title": "Dashboard",
      "description": "Et gitter af diagrammer og tal, som du selv placerer."
    },
    "board": {
      "title": "Tavle",
      "description": "Kort i kolonner efter status, som trækkes imellem dem."
    },
    "calendar": {
      "title": "Kalender",
      "description": "Poster placeret efter dato i et måneds- eller ugegitter."
    },
    "scheduler": {
      "title": "Vagtplan",
      "description": "Hvem laver hvad — som en tidslinje pr. person."
    },
    "logViewer": {
      "title": "Logfiler",
      "description": "Tætte, filtrerbare hændelseslinjer med detaljeret spor."
    },
    "files": {
      "title": "Filer",
      "description": "Filer og mapper som et bibliotek, du kan gennemse."
    },
    "chat": {
      "title": "Chat",
      "description": "Samtaler i tråde med beskedhistorik."
    },
    "builder": {
      "title": "Editor",
      "description": "Et træk-og-slip-lærred til dokumenter og skabeloner."
    },
    "wizard": {
      "title": "Guide",
      "description": "En guidet række trin til at fuldføre en opgave."
    },
    "settings": {
      "title": "Indstillinger",
      "description": "Én posts indstillinger som en formular."
    },
    "directory": {
      "title": "Katalog",
      "searchPlaceholder": "Søg efter personer…",
      "allFilter": "Alle",
      "clearFilters": "Ryd filtre",
      "detailTitle": "Person",
      "emptyTitle": "Ingen personer endnu",
      "emptyBody": "Personer vises her, efterhånden som rækker lander i tabellen.",
      "noMatchesTitle": "Ingen matchende personer",
      "noMatchesBody": "Prøv en anden søgning, eller fjern et filter.",
      "errorTitle": "Dette katalog kunne ikke indlæses",
      "loading": "Indlæser personer",
      "memberCount": "{count} personer",
      "description": "Personer som kort, med et organisationsdiagram over referencer."
    },
    "masterDetail": {
      "title": "Liste og detaljer",
      "allFilter": "Alle",
      "clearFilters": "Ryd filtre",
      "emptyTitle": "Intet her endnu",
      "emptyBody": "Poster vises her, efterhånden som rækker lander i tabellen.",
      "noMatchesTitle": "Ingen matchende poster",
      "noMatchesBody": "Prøv at fjerne et filter.",
      "errorTitle": "Denne liste kunne ikke indlæses",
      "loading": "Indlæser poster",
      "selectPrompt": "Vælg en post",
      "description": "En liste til venstre, den valgte post ved siden af."
    },
    "queueInbox": {
      "title": "Kø",
      "approve": "Godkend",
      "reject": "Afvis",
      "allSegment": "Alle",
      "approvedToast": "{count} godkendt.",
      "rejectedToast": "{count} afvist.",
      "undoneToast": "Beslutning fortrudt.",
      "failedToast": "Beslutningen mislykkedes.",
      "bulkFailed": "{failed} af {total} valgte rækker kunne ikke opdateres.",
      "undoFailedToast": "Beslutningen kunne ikke fortrydes.",
      "rejectTitle": "Afvis anmodninger",
      "rejectCount": "Valgt · {count}",
      "rejectNote": "Anmoderen får besked sammen med din note.",
      "rejectPlaceholder": "Tilføj en note til anmoderen…",
      "rejectConfirm": "Afvis",
      "emptyTitle": "Intet i køen",
      "emptyBody": "Nye anmodninger vises her, når de ankommer.",
      "caughtUpTitle": "Du er helt ajour",
      "caughtUpBody": "Ingen anmodninger under denne fane lige nu.",
      "errorTitle": "Denne kø kunne ikke indlæses",
      "loading": "Indlæser kø",
      "selectPrompt": "Vælg en anmodning",
      "daysUnit": "{count} dage",
      "description": "En arbejdskø med godkend og afvis på hvert emne."
    }
  },
  "reports": {
    "title": "Planlagte rapporter",
    "subtitle": "Tilbagevendende dataøjebliksbilleder af en side, leveret som notifikationer i appen.",
    "new": "Ny rapport",
    "loadFailed": "Planlagte rapporter kunne ikke indlæses.",
    "saveFailed": "Denne rapport kunne ikke gemmes.",
    "nextRun": "Næste kørsel",
    "emptyTitle": "Ingen planlagte rapporter endnu",
    "emptyBody": "Opret en for at få et tilbagevendende dataøjebliksbillede af enhver tabelside.",
    "createTitle": "Ny planlagt rapport",
    "editTitle": "Redigér planlagt rapport",
    "nameLabel": "Navn",
    "namePlaceholder": "f.eks. Ugentlig omsætning",
    "pageLabel": "Side",
    "pagePlaceholder": "Vælg en side…",
    "frequencyLabel": "Frekvens",
    "frequency": {
      "daily": "Dagligt",
      "weekly": "Ugentligt",
      "monthly": "Månedligt"
    },
    "dayOfWeekLabel": "Dag",
    "dayOfMonthLabel": "Dag i måneden",
    "timeLabel": "Tidspunkt",
    "timezoneLabel": "Tidszone",
    "formatLabel": "Levering",
    "formatHint": "Dataøjebliksbillede (PDF/PNG-gengivelse kommer i en senere udgivelse) — hver kørsel producerer et CSV-øjebliksbillede og en notifikation i appen.",
    "recipientsLabel": "Modtagere",
    "recipientsHint": "Gemmes med rapporten. E-mail-levering kommer i en senere udgivelse — kørsler giver dig indtil videre besked i appen.",
    "deliveryBadge": "CSV-øjebliksbillede",
    "delete": "Slet",
    "create": "Opret",
    "cadence": {
      "daily": "Dagligt kl. {time} ({zone})",
      "weekly": "Ugentligt · {day} kl. {time} ({zone})",
      "monthly": "Månedligt · dag {day} kl. {time} ({zone})"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "I appen",
      "email": "E-mail",
      "push": "Push"
    },
    "event": {
      "reportReady": "Planlagt rapport klar",
      "reportFailed": "Planlagt rapport mislykkedes",
      "backupCompleted": "Backup fuldført",
      "ruleNotice": "En besked fra en regel",
      "mention": "Nogen har nævnt mig",
      "formsAnswer": "En formular har fået et nyt svar",
      "formsLimit": "En formular har nået sin grænse",
      "chatBudget": "En chats automatiske svar er stoppet for i dag",
      "chatWaiting": "En chat på hjemmesiden venter på en person",
      "chatPaused": "Nye chats på hjemmesiden blev sat på pause",
      "translationsFilled": "En udfyldning med AI er afsluttet",
      "mailMailbox": "En postkasse modtager ikke længere mail",
      "mailSending": "Mail sendes ikke længere via et login",
      "deskReplyUndelivered": "Et svar nåede ikke frem til kunden",
      "deskMailHeld": "En mail er holdt tilbage i helpdesken",
      "deskAssigned": "En ticket er tildelt dig",
      "deskAtRisk": "Et mål for en ticket er i fare",
      "deskWeek": "Dit teams uge i helpdesken",
      "pinTablet": "Der er tastet mange forkerte PIN-koder på en fælles tablet",
      "pinNewCode": "Nogen har lavet en ny startkode til dig til en fælles tablet"
    }
  },
  "theme": {
    "toLight": "Lys tilstand",
    "toDark": "Mørk tilstand"
  },
  "audit": {
    "action": {
      "view": "Vis"
    },
    "actor": {
      "apiKey": "API-nøgle",
      "automation": "Automatisering",
      "system": "System",
      "user": "Bruger"
    },
    "category": {
      "auth": "Login og konti",
      "automation": "Automatiseringer",
      "connection": "Forbindelser",
      "data": "Poster",
      "export": "Import og eksport",
      "llm": "AI-assistance",
      "rbac": "Roller og rettigheder",
      "schema": "Skema",
      "settings": "Indstillinger",
      "system": "System",
      "addOn": "Tilføjelser",
      "app": "Apps",
      "payments": "Betalinger",
      "leads": "Virksomhedssøgning"
    },
    "column": {
      "action": "Handling",
      "actor": "Aktør",
      "category": "Kategori",
      "details": "Detaljer",
      "when": "Tidspunkt"
    },
    "drawer": {
      "actorId": "Aktør-id",
      "actorKind": "Aktørtype",
      "after": "Efter",
      "before": "Før",
      "category": "Kategori",
      "changes": "Ændringer",
      "connection": "Forbindelse",
      "field": "Felt",
      "ip": "IP-adresse",
      "noChanges": "Denne handling registrerede ingen før/efter-øjebliksbilleder.",
      "none": "Ingen",
      "requestId": "Anmodnings-id",
      "resource": "Ressource",
      "subtitle": "{actor} · {when}",
      "truncated": "Afkortet ved 16 KB",
      "userAgent": "User agent",
      "subtitleVia": "{actor}, gennem {name} · {when}"
    },
    "empty": {
      "body": "Ændringer af data, skema, indstillinger og rettigheder lander her, efterhånden som de sker.",
      "filtered": {
        "body": "Udvid datointervallet, eller ryd kategorifilteret.",
        "title": "Intet matcher disse filtre"
      },
      "title": "Der er ikke logget noget endnu"
    },
    "filterActor": "Aktør-id",
    "filterCategoryAny": "Alle kategorier",
    "filterCategory": "Filtrér efter kategori",
    "filterFrom": "Fra",
    "filterTo": "Til",
    "listFailed": {
      "title": "Auditloggen kunne ikke indlæses"
    },
    "loadMore": "Indlæs ældre hændelser",
    "subtitle": "Hver ændring på denne server, hvem der foretog den, og hvad den ændrede.",
    "title": "Auditlog",
    "via": "gennem {name}"
  },
  "security": {
    "password": {
      "changedBody": "Brug den nye adgangskode, næste gang du logger ind. Andre enheder forbliver logget ind — afslut de sessioner, hvis du vil have dem ud.",
      "changed": "Adgangskoden er skiftet",
      "confirm": "Bekræft ny adgangskode",
      "current": "Nuværende adgangskode",
      "failed": "Din adgangskode kunne ikke skiftes",
      "helper": "Mindst {min} tegn.",
      "mismatch": "De to adgangskoder er ikke ens.",
      "new": "Ny adgangskode",
      "submit": "Skift adgangskode",
      "title": "Adgangskode"
    },
    "sessions": {
      "expires": "Udløber {at}",
      "failedBody": "Denne liste er det eneste sted, der viser, hvor din konto er logget ind, så betragt en tom liste som ukendt frem for som ingen.",
      "failed": "Dine sessioner kunne ikke læses",
      "ip": "IP {ip}",
      "loading": "Leder efter andre enheder, der er logget ind…",
      "noIp": "Ingen IP registreret",
      "revokeBody": "Sessionen slutter med det samme, og den, der bruger den, skal logge ind igen.",
      "revokeFailed": "Den enhed kunne ikke logges ud",
      "revokeTitle": "Log denne enhed ud",
      "revoke": "Log ud",
      "seenUnknown": "Sidst set: ukendt",
      "seen": "Sidst set {since}",
      "thisDevice": "Denne enhed",
      "title": "Logget ind",
      "unknownDevice": "Ukendt enhed"
    },
    "subtitle": "Din adgangskode, din anden faktor og alle de steder, du er logget ind.",
    "title": "Sikkerhed",
    "twoFactor": {
      "activateFailed": "Den kode blev ikke accepteret",
      "activate": "Slå tofaktor til",
      "body": "En godkendelsesapp genererer en 6-cifret kode, som Adminium beder om efter din adgangskode.",
      "code": "Kode fra din app",
      "copyKey": "Kopiér opsætningsnøgle",
      "copyLink": "Kopiér opsætningslink",
      "disableBody": "Din konto går tilbage til kun adgangskode, og dine gendannelseskoder holder op med at virke.",
      "disableConfirm": "Slå det fra",
      "disableFailed": "Tofaktor kunne ikke slås fra",
      "disablePassword": "Din adgangskode",
      "disableTitle": "Slå tofaktorgodkendelse fra",
      "disable": "Slå tofaktor fra",
      "enrollFailed": "Opsætningen kunne ikke startes",
      "enroll": "Konfigurér tofaktor",
      "hide": "Skjul opsætningsnøgle",
      "off": "Slået fra",
      "on": "Slået til",
      "recovery": {
        "body": "Hver kode logger dig ind én gang, hvis du mister din godkendelsesapp. De vises kun nu.",
        "copy": "Kopiér koder",
        "title": "Gem dine gendannelseskoder"
      },
      "reveal": "Vis opsætningsnøgle",
      "secretHelper": "Kan du ikke scanne? Indsæt opsætningslinket i din godkendelsesapp, eller skriv nøglen ind i hånden.",
      "qr": "QR-kode til at scanne med din godkendelsesapp",
      "scan": "Scan koden med en godkendelsesapp på din telefon, og skriv så den kode, appen viser. Den vises kun nu.",
      "secret": "Opsætningsnøgle",
      "title": "Tofaktorgodkendelse"
    },
    "figma": {
      "title": "Figma",
      "none": "Ikke forbundet. Forbind Figma fra Designerens menu Vedhæft, Fra Figma…",
      "connectedAs": "Forbundet til Figma som {handle}",
      "kept": "Gemt krypteret på denne server kun til dig. Kun dine egne importer bruger det.",
      "environment": "Bruger Figma-tokenet fra dette projekts miljø.",
      "changeToken": "Skift token",
      "disconnect": "Afbryd",
      "newToken": "Nyt token",
      "saveToken": "Gem token",
      "cancel": "Annullér",
      "close": "Luk",
      "refused": "Figma godkendte ikke dette token. Tjek det, og indsæt det igen.",
      "off": "Figma er slået fra på denne server: netværksfunktioner er slået fra.",
      "unreachable": "Figma svarede ikke. Prøv igen om lidt.",
      "disconnectTitle": "Afbryd Figma?",
      "disconnectBody": "Dine importer, der allerede er i Designer, bliver."
    }
  },
  "team": {
    "action": {
      "reactivate": "Reaktivér",
      "remove": "Slet",
      "resend": "Nyt link",
      "roles": "Roller",
      "suspend": "Suspendér",
      "handOn": "Overdrag rækker"
    },
    "column": {
      "actions": "Handlinger",
      "lastSeen": "Sidst set",
      "person": "Person",
      "roles": "Roller",
      "status": "Status",
      "teams": "Teams"
    },
    "counts": "{active} aktive · {invited} inviterede · {suspended} suspenderede",
    "empty": {
      "body": "Inviter en holdkammerat for at give vedkommende sit eget login og sin egen rolle.",
      "filtered": {
        "body": "Ryd filtrene for at se hele kataloget.",
        "title": "Ingen matcher disse filtre"
      },
      "title": "Kun du har en konto"
    },
    "filterRoleAny": "Alle roller",
    "filterRole": "Filtrér efter rolle",
    "filterStatusAny": "Alle statusser",
    "filterStatus": "Filtrér efter status",
    "invite": {
      "copied": "Kopieret",
      "copyLink": "Kopiér link",
      "created": {
        "body": "Send selv dette link til {email}. Det vises kun én gang — Adminium gemmer kun en hash af det, så hvis du mister det, bliver du nødt til at slette invitationen og udstede en ny.",
        "title": "Invitationen er oprettet",
        "bodyEmailed": "Adminium har sendt dette link til {email} pr. e-mail. Det står også her, hvis e-mailen ikke kommer frem, og det vises kun én gang – Adminium gemmer kun en hash af det."
      },
      "emailIt": "Send invitationen på e-mail",
      "expiresRelative": "Linket udløber {at} ({relative}).",
      "expires": "Linket udløber {at}.",
      "noEmail": {
        "smtp": "Der er ingen SMTP-server konfigureret på denne instans, så der er intet at sende mail med. Del linket via en kanal, du allerede har tillid til.",
        "title": "Adminium sendte ikke dette link på e-mail",
        "unknown": "Adminium kunne ikke tjekke, om denne instans kan sende mail. Del linket via en kanal, du allerede har tillid til."
      },
      "emailed": {
        "title": "Adminium har sendt dette link pr. e-mail",
        "body": "Invitationen er på vej til {email}. Er den ikke kommet frem om et par minutter, så del linket ovenfor via en kanal, du allerede har tillid til."
      }
    },
    "inviteButton": "Inviter holdkammerat",
    "inviteDialog": {
      "description": "Adminium opretter kontoen og giver dig et engangs-aktiveringslink, du kan give videre.",
      "emailPlaceholder": "navn@example.com",
      "email": "E-mail",
      "failed": "Invitationen kunne ikke oprettes",
      "namePlaceholder": "f.eks. Dana Osei",
      "name": "Navn",
      "rolesHelper": "Vælg den mindst privilegerede rolle, der lader vedkommende passe sit arbejde. Du kan ændre det senere.",
      "roles": "Roller",
      "submit": "Opret invitation",
      "title": "Inviter en holdkammerat"
    },
    "listFailed": {
      "title": "Kataloget kunne ikke indlæses"
    },
    "loadMore": "Indlæs flere",
    "neverSignedIn": "Har aldrig logget ind",
    "noRoles": "Ingen roller",
    "remove": {
      "body": "Dette sletter {name}s konto, vedkommendes præferencer og login-sessioner og fjerner navnet fra registreringen af de indstillinger, vedkommende har ændret. Suspenderer du i stedet, bevares det hele, og vedkommende forhindres blot i at logge ind. Det kan ikke fortrydes.",
      "confirm": "Slet permanent",
      "prompt": "Skriv „{email}“ for at bekræfte",
      "title": "Slet kontoen permanent",
      "failed": "Kontoen blev ikke slettet",
      "rows": {
        "needed": "Vælg først, hvem der overtager rækkerne.",
        "line": "{table}: {count}",
        "to": "Overdrag dem til",
        "choose": "Vælg en person…",
        "kept": "Rækker i private tabeller bliver, som de er: ingen andre må læse dem.",
        "unreadable": "Kunne ikke kontrollere {names}. Rækker dér kan stadig nævne denne person."
      }
    },
    "roles": {
      "unavailable": "Roller er ikke synlige for din konto, så ingen kan tildeles her.",
      "above": "Roller med tilladelser, du ikke selv har, kan ikke gives eller fjernes her.",
      "refused": "Du kan kun give roller, hvis tilladelser du selv har, og du kan ikke fjerne en rolle, der har flere tilladelser end dig.",
      "accountRefused": "Denne person har tilladelser eller rækker, du ikke har adgang til, så du kan ikke ændre personens e-mail eller sende et nyt loginlink.",
      "reachRefused": "Det ville give dig adgang til rækker, som din rolle ikke giver dig.",
      "signInLocked": "Denne person har tilladelser eller rækker, du ikke har adgang til, så kun en, der har adgang til dem, kan sende et nyt link."
    },
    "rolesDialog": {
      "description": "En bruger får summen af alle de roller, vedkommende har.",
      "failed": "Rollerne kunne ikke ændres",
      "title": "Roller for {name}",
      "invitedNote": "Hvis du giver denne person en anden rolle, ophører den aktuelle invitation: send derefter et nyt link."
    },
    "rolesLocked": "Ændring af roller kræver rettigheden „Administrér roller“.",
    "search": "Søg efter navn eller e-mail",
    "sampleNote": "{count} eksempelpersoner kom med en apps eksempeldata. De kan ikke logge ind og forsvinder, når eksempeldataene fjernes.",
    "status": {
      "active": "Aktiv",
      "invited": "Inviteret",
      "sample": "Eksempelperson",
      "suspended": "Suspenderet"
    },
    "subtitle": "Alle, der kan logge ind, med deres roller og teams.",
    "title": "Personer",
    "twoFactorOn": "Tofaktorgodkendelse er slået til",
    "twoFactorShort": "2FA",
    "actionFailed": "Ændringen blev ikke foretaget",
    "teams": {
      "title": "Teams",
      "failed": "Teamet blev ikke ændret",
      "over": "{name} leder flere end {max} personer. Kun de første {max} nås.",
      "empty": "Ingen teams endnu",
      "deleteTitle": "Slet “{name}”?",
      "deleteBody": "Lederen når ikke længere medlemmernes rækker. Ingen konto og ingen række berøres.",
      "delete": "Slet team",
      "memberCount": "{count, plural, one {# person} other {# personer}}",
      "noMembers": "Der er ingen i dette team endnu.",
      "leads": "Leder",
      "removeLabel": "Fjern {name} fra {team}",
      "addMember": "Vælg en person…",
      "sample": "{name} (eksempel)",
      "add": "Tilføj",
      "pageSubtitle": "Grupper af personer, hver med en, der leder den.",
      "notice": "Et team afgør, hvis poster en person kan åbne, når rollen siger “teamets”.",
      "rolesLink": "Roller og adgang",
      "newTeam": "Nyt team",
      "summary": "{teams, plural, one {# team} other {# teams}} · {people, plural, one {# person} other {# personer}} i ét eller flere",
      "loadFailed": "Teamene kunne ikke læses.",
      "caption": "Teams, hvem der leder hvert, og hvem der er med",
      "colTeam": "Team",
      "colLead": "Leder",
      "colMembers": "Medlemmer",
      "noLead": "Ingen leder det",
      "onlyLead": "Kun lederen",
      "inAll": "{names} · {count, plural, one {# person} other {# personer}} i alt",
      "emptyBody": "Indtil der er et, åbner en rolle sat til “teamets” de samme rækker som “egne”.",
      "untitled": "Unavngivet team",
      "sheetEyebrow": "Team",
      "nameLabel": "Navn",
      "namePlaceholder": "f.eks. Nord",
      "people": "Personer",
      "peopleHint": "Sæt flueben ved, hvem der leder. For en leder dækker “teamets” alle her.",
      "addLabel": "Tilføj en person",
      "save": "Gem team",
      "needName": "Giv først teamet et navn."
    },
    "teamLeads": "{team} (leder)",
    "handOver": {
      "title": "Overdrag {count, plural, one {deres # række} other {deres # rækker}} til…",
      "remove": "{name} ejer dem. Fjernet for altid ville de ikke tilhøre nogen: vælg, hvem der overtager dem.",
      "suspend": "{name} ejer dem. Suspenderet beholder {name} dem, indtil nogen overtager dem.",
      "later": "{name} er suspenderet og ejer dem stadig. Vælg, hvem der overtager dem.",
      "keep": "Ingen indtil videre",
      "laterTitle": "Overdrag rækkerne fra {name}",
      "unknown": "Det kunne ikke læses, hvilke rækker der nævner {name}.",
      "none": "Ingen række nævner {name}.",
      "failed": "Rækkerne blev ikke overdraget",
      "confirm": "Overdrag dem"
    },
    "suspend": {
      "title": "Suspendér {name}?",
      "body": "{name} kan ikke længere logge ind og bliver logget ud overalt. Konto, roller og historik bevares, og du kan genaktivere dem.",
      "failed": "Kontoen blev ikke suspenderet",
      "confirmHand": "Overdrag og suspendér"
    },
    "apiKeys": {
      "revokedOnSuspend": "Alle API-nøgler, som {name} har oprettet, tilbagekaldes nu. Genaktivering af {name} bringer dem ikke tilbage.",
      "revokedOnRemove": "Alle API-nøgler, som {name} har oprettet, tilbagekaldes."
    },
    "statusLinks": {
      "end": "Afslut {count, plural, one {# link til en statusside} other {# links til statussider}}, som {name} har kopieret",
      "why": "{name} kan ellers stadig åbne dem. De holder også op med at virke i beskeder, der allerede er sendt; den næste besked laver et nyt link.",
      "confirm": "Afslut linkene",
      "endAny": "Afslut links til statussider, som {name} har kopieret"
    }
  },
  "invoices": {
    "copySuffix": "{name} (kopi)",
    "untitled": {
      "invoice": "Unavngiven faktura",
      "template": "Unavngiven skabelon"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name} (kopi)",
    "untitled": {
      "report": "Unavngiven rapport",
      "template": "Unavngiven skabelon"
    }
  },
  "shell": {
    "assistant": {
      "open": "Spørg {name}",
      "working": "{name} arbejder",
      "unread": "1 ulæst svar",
      "proposal": "En ændring venter på dig"
    }
  },
  "quietHours": {
    "title": "Stilletimer",
    "leadOn": "I disse timer vises en besked stadig i klokken, uden lyd. Kun dens e-mail venter og sendes, når de slutter. Noget, en regel markerer som hastende, sendes med det samme.",
    "leadOff": "Fra. Beskeder og deres e-mails kommer, når de sker.",
    "on": "Til",
    "off": "Fra",
    "zone": "Din tidszone",
    "zoneDefault": "Virksomhedens ({zone})",
    "days": "Dage og tidspunkter",
    "fromShort": "Fra",
    "toShort": "til",
    "from": "Stille fra, {day}",
    "to": "Stille til, {day}",
    "endsOn": "slutter {day}",
    "copy": "Brug tiderne for {day} hver dag",
    "example": "En e-mail, der kommer {day} kl. {from}, sendes {endDay} kl. {to}, medmindre dens slags er markeret nedenfor.",
    "always": "Giv mig stadig besked med det samme om…",
    "alwaysNote": "Overblik har deres egen dag og tid, nedenfor.",
    "summariesTitle": "Overblik",
    "summariesLead": "E-mails, som en regel sender dig med dine egne rækker, f.eks. et ugentligt overblik. Hver er en e-mail: i dine stilletimer venter den som alle andre.",
    "summariesOff": "Fra. Ingen regel sender dig et overblik. Din dag og tid gemmes, til du slår dem til igen.",
    "digestDay": "Dag",
    "digestWhenRun": "Den dag, hvert af dem laves",
    "digestTime": "Tid"
  },
  "consent": {
    "panel": {
      "title": "Samtykke til e-mail",
      "replied": "Har svaret",
      "repliedHint": "Personen har svaret på en marketingmail. Det stopper personens mailserier.",
      "record": "Registrér samtykke…",
      "saidNo": "Har sagt nej",
      "loadFailed": "Samtykket til e-mail kunne ikke hentes.",
      "retry": "Prøv igen",
      "loading": "Henter samtykke til e-mail…",
      "banner": "På listen „Ingen e-mails“, siden {date} ({why}). Marketingmails springer personen over; servicemails som tilbud og kvitteringer når stadig frem.",
      "erased": "Personen er slettet. Adressen bliver på listen „Ingen e-mails“, så personen aldrig mailes igen. Intet andet gemmes om personen.",
      "noAddress": "Denne post har endnu ingen e-mailadresse.",
      "history": "Samtykkehistorik",
      "historyNote": "Nyeste først. Gemt, som det skete; poster kan ikke ændres.",
      "historyEmpty": "Intet registreret endnu."
    },
    "purpose": {
      "newsletter": "Nyhedsbrev",
      "surveys": "Undersøgelser"
    },
    "state": {
      "yes": "Må mailes",
      "notAsked": "Ikke spurgt",
      "unsubscribed": "Afmeldt",
      "no": "Har sagt nej"
    },
    "why": {
      "link": "afmeldt",
      "spam": "markeret som spam",
      "bounce": "mailen blev afvist",
      "hand": "tilføjet manuelt",
      "relayUnsubscribe": "afmeldt via mailtjenesten",
      "oldMark": "afmeldt, før der blev ført optegnelser",
      "leadFinder": "indsigelse via Lead finder",
      "erased": "slettet efter anmodning"
    },
    "how": {
      "inPerson": "Personligt",
      "phone": "Pr. telefon",
      "email": "Pr. e-mail",
      "paper": "På papir"
    },
    "line": {
      "form": "Sagde ja i formularen ‘{form}’",
      "formVersion": "Sagde ja i formularen ‘{form}’ (ordlyd {version})",
      "confirmed": "Bekræftet pr. e-mail",
      "confirmedOn": "bekræftet pr. e-mail {date}",
      "recorded": {
        "inPerson": "Sagde ja personligt, registreret af {name}",
        "phone": "Sagde ja pr. telefon, registreret af {name}",
        "email": "Sagde ja pr. e-mail, registreret af {name}",
        "paper": "Sagde ja på papir, registreret af {name}"
      },
      "ticked": "Afkrydset af {name}",
      "unticked": "Afkrydsning fjernet af {name}",
      "reviewYes": "Bekræftet af {name}",
      "reviewYesExtra": "(afkrydset, før der blev ført optegnelser)",
      "reviewNo": "Udeladt af {name} ved gennemgangen før afsendelse",
      "import": "Hentet ind fra en fil",
      "importNo": "Hentet ind fra en fil som et nej",
      "ownPageYes": "Sagde ja på sin egen side",
      "ownPageNo": "Sagde nej på sin egen side",
      "forget": "Bad om at få sine oplysninger glemt",
      "ruleYes": "Sat til ja af en automatisering",
      "ruleNo": "Sat til nej af en automatisering",
      "apiYes": "Sat til ja via API'et",
      "apiNo": "Sat til nej via API'et",
      "systemYes": "Sat til ja",
      "systemNo": "Sat til nej",
      "unsubscribed": {
        "newsletter": "Afmeldt nyhedsbrevet via linket i mailen",
        "surveys": "Afmeldt undersøgelser via linket i mailen"
      },
      "unsubscribedAll": "Afmeldt al marketingmail via linket i mailen",
      "oneClick": "Afmeldt med mailprogrammets afmeldingsknap",
      "mailService": "Stoppet af mailtjenesten",
      "replied": "Har svaret – mailserier stoppet",
      "by": "af {name}",
      "from": "fra {ip}",
      "note": "»{note}«"
    },
    "toast": {
      "recorded": "Samtykke registreret: {purpose}.",
      "replied": "Markeret som svaret. Mailserierne stopper.",
      "saidNo": "Personen er nu på listen „Ingen e-mails“.",
      "already": "Personen var allerede på listen „Ingen e-mails“.",
      "failed": "Det blev ikke gemt. Prøv igen.",
      "erased": "Personen er slettet: der registreres ikke mere om personen."
    },
    "confirm": {
      "repliedTitle": "Markér som svaret?",
      "repliedConfirm": "Markér som svaret",
      "saidNoTitle": "Sæt på listen „Ingen e-mails“?",
      "saidNoBody": "Marketingmails springer personen over fra nu af; servicemails som tilbud og kvitteringer når stadig frem. Kun en Super Admin kan fjerne personen fra listen.",
      "saidNoConfirm": "Sæt på listen",
      "cancel": "Annullér"
    },
    "dialog": {
      "title": "Registrér samtykke",
      "purpose": "Formål",
      "how": "Hvordan sagde personen ja?",
      "note": "Note",
      "stamp": "Dit navn og dagens dato gemmes sammen med det.",
      "cancel": "Annullér",
      "save": "Registrér samtykke",
      "close": "Luk"
    }
  },
  "shownIn": {
    "label": "Vises i",
    "all": "Alle arbejdsområder",
    "chosen": "Kun disse arbejdsområder",
    "none": "Intet arbejdsområde",
    "noneHint": "Står ikke i noget arbejdsområde. Sæt flueben ved et for at vise det der. Det, der allerede bruger det, sender det stadig.",
    "unseen": "{count, plural, one {Vises også i # arbejdsområde, du ikke kan se.} other {Vises også i # arbejdsområder, du ikke kan se.}}",
    "unseenChip": "{count, plural, one {# andet arbejdsområde} other {# andre arbejdsområder}}",
    "filter": {
      "label": "Arbejdsområde",
      "other": "Andre databaser"
    },
    "hidden": {
      "here": "Står ikke i {workspace}. Det, der bruger det, sender det stadig.",
      "other": "Står ikke her. Det, der bruger det, sender det stadig."
    },
    "kind": {
      "emailTemplate": "E-mailskabelon",
      "report": "Rapportlayout",
      "invoice": "Fakturalayout"
    },
    "deletePlan": {
      "lead": "{count, plural, one {# element står kun her. Efter sletningen står det ikke i noget arbejdsområde:} other {# elementer står kun her. Efter sletningen står de ikke i noget arbejdsområde:}}",
      "after": "De bliver, og det, der bruger dem, sender dem stadig. Du kan vælge nye arbejdsområder til dem senere."
    },
    "saveFailed": "Kunne ikke ændre, hvor det står",
    "docsLink": "Sådan virker Vises i"
  },
  "appCopies": {
    "retired": {
      "body": "Den er ikke længere på denne adresse. Åbn den kopi, du mente:",
      "open": "Åbn den på {database}",
      "title": "{app} er installeret på {databases}"
    }
  },
  "appFiles": {
    "download": {
      "action": "Hent",
      "again": "Hent igen",
      "appLabel": "Hent {name}",
      "body": "Filen indeholder skærmene og deres kildekode, så en anden server kan blive ved med at redigere dem. Build-indstillinger og scripts er udeladt.",
      "buildFailed": "Skærmene kunne ikke bygges, så appen kan ikke pakkes. {message}",
      "cancel": "Annuller",
      "catalog": "Denne app kommer fra kataloget. Dens skærme pakkes aldrig om her.",
      "checkFailed": "Appen bestod ikke sin kontrol, så den kan ikke pakkes.",
      "close": "Færdig",
      "closeLabel": "Luk",
      "copied": "Kopieret",
      "copy": "Kopiér",
      "downloading": "Henter {file}",
      "fingerprint": "Fingeraftryk",
      "fingerprintHint": "Den, der installerer den, kan tjekke filen mod dette.",
      "hitId": "{file}, linje {line}: et id fra denne server",
      "hitSecret": "{file}, linje {line}: en hemmelighed, som denne server gemmer",
      "leaks": "Filen ville indeholde noget, der skal blive på denne server, så den blev ikke lavet. Fjern det fra disse filer, og download så igen.",
      "noVersions": "Intet er bygget endnu, så der er intet at hente.",
      "notInstalled": "Denne app er ikke installeret fra sin mappe endnu, så den har ingen version at starte fra.",
      "notYet": "Laves, når du trykker på Hent",
      "packing": "Tjekker, bygger og pakker …",
      "title": "Hent {app}",
      "tooLarge": "Filen ville fylde {size}, og en upload må højst være 32 MB. Store billeder i skærmene eller eksempelrækkerne er den sædvanlige årsag.",
      "version": "Version",
      "versionBelow": "Den må ikke være lavere end {version}, den version appen har.",
      "versionShape": "En version er tre tal, fx 1.2.0."
    }
  },
  "workspaces": {
    "filter": {
      "label": "Arbejdsområde",
      "all": "Alle arbejdsområder"
    },
    "column": "Arbejdsområder",
    "alsoIn": "også i {workspace}",
    "section": {
      "addOn": "Tilføjelse"
    },
    "serverNav": "Server",
    "card": {
      "server": "Server",
      "notInOne": "Ikke i et arbejdsområde",
      "workspace": "Arbejdsområde"
    },
    "menu": {
      "title": "Arbejdsområder på {server}",
      "manage": "Administrer arbejdsområder"
    },
    "databases": "{count, plural, one {# database} other {# databaser}}",
    "view": {
      "label": "Vis arbejdsområder",
      "one": "Ét ad gangen",
      "all": "Alle i én menu",
      "caption": "Gælder for alle på denne server.",
      "docsLink": "Sådan adskiller de to visninger sig"
    },
    "switched": "Skiftet til {name}"
  },
  "operatorLock": {
    "chip": "Fastsat af operatøren",
    "lockedOff": "Operatøren har slået dette fra for denne installation."
  },
  "operatorSwitches": {
    "sqlite": "Denne installation åbner ikke SQLite-filer: Operatøren tillader kun databaseservere.",
    "unlistedHost": "Denne installation forbinder kun til de databaseværter, som operatøren tillader.",
    "otherLogin": "På denne databasevært virker kun det login og den database, som operatøren har givet denne installation.",
    "metaFixed": "Operatøren bestemmer, hvor denne installation gemmer sine egne data.",
    "storage": "Operatøren gemmer denne installations filer på sin egen disk, så ingen anden destination kan tilføjes eller testes.",
    "webhooks": "Operatøren har slået webhook-trin fra for denne installation.",
    "aiProvider": "Operatøren tillader kun din egen nøgle til Anthropic, OpenAI eller Google på denne installation.",
    "aiAddress": "Operatøren tillader ikke en egen AI-adresse på denne installation.",
    "payments": "Operatøren har slået betalingstjenester fra for denne installation.",
    "smsProviders": "Operatøren har slået sms-beskeder fra for denne installation.",
    "askOperator": "Kun den, der driver denne installation, kan ændre det.",
    "dataOverCap": "Denne database er over prøvens størrelsesgrænse, så den er skrivebeskyttet. Slet nogle rækker for at fortsætte.",
    "storageOverCap": "Denne installations filer er over prøvens grænse, så der kan ikke gemmes mere. Slet nogle filer for at fortsætte.",
    "extraSources": "En prøve forbinder højst 3 databaser. Fjern en for at forbinde en anden.",
    "sizeCapNotice": "Denne database er over prøvens grænse på {limit} MB, så den er skrivebeskyttet. Slet nogle rækker for at fortsætte.",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "Grænse på {limit} MB",
    "sizeCapReadOnly": "Skrivebeskyttet: databasen er over prøvens grænse",
    "packageUploads": "Operatøren installerer kun tilføjelser og apps fra kataloget på denne installation, så upload er slået fra.",
    "serverCodeUploads": "Denne installation tager kun imod uploadede pakker uden serverkode. Denne pakke har en del, der ville køre på serveren.",
    "uploadLimit": "Denne installation tager imod {limit} pakke-uploads om dagen, og de er brugt. Prøv igen senere.",
    "packageUnderReview": "Operatøren tjekker denne pakke. Den kan installeres, når tjekket er godkendt; det tager som regel nogle få minutter.",
    "packageRefused": "Operatørens tjek afviste denne pakke: {reason}",
    "designerUploads": "Operatøren har slået upload til Designeren fra for denne installation.",
    "designerCode": "Operatøren har slået egen kode fra for denne installation: Designeren bygger kun ud fra indstillinger.",
    "ownBuilds": "Operatøren har slået egne builds fra for denne installation.",
    "designerNetwork": "Operatøren har slået billedsøgning og Figma fra for denne installation.",
    "userMail": "Denne prøveperiode er slut, så denne installation sender ikke flere e-mails.",
    "testBudget": "Denne installation har testet {limit} databaseforbindelser i det seneste minut. Vent {seconds, plural, one {# sekund} other {# sekunder}}, og prøv igen.",
    "payPages": "Operatøren har slået betalingssider fra for denne installation.",
    "paymentWebhooks": "Operatøren lader ikke betalingstjenester kalde denne installation.",
    "mappedDomains": "Kun de domæner, operatøren har angivet, kan pege på denne installation.",
    "marketingCampaigns": "Operatøren har slået marketingkampagner fra for denne installation.",
    "liftMailHold": "På denne installation bliver dagens bounces og spamrapporter på listen over adresser, der ikke må mailes, indtil i morgen.",
    "customerScreens": "Den AI, der følger med denne installation, bygger kun dashboards. Skærme til kunder kræver din egen AI-nøgle.",
    "reasonOperatorAiOnly": "På denne installation kører AI på operatørens forbindelse, medmindre du tilføjer din egen nøgle til Anthropic, OpenAI eller Google.",
    "reasonOperatorAiScope": "Den AI, der følger med denne installation, bygger kun dashboards.",
    "reasonNotAllowed": "Operatøren tillader ikke dette på denne installation."
  },
  "demo": {
    "accounts": {
      "title": "Dette er en demo",
      "lead": "Vælg en konto, og se dig omkring. Du får din egen kopi: Ret, hvad du vil, ingen andre ser det, og den slettes inden for et døgn.",
      "signInAs": "Log ind som {label}"
    },
    "locked": {
      "title": "Opsætningen er låst i denne demo",
      "body": "Alle, der prøver denne demo, starter med den samme opsætning, så den kan ikke ændres her. Det kan poster: Tilføj, rediger og slet, som du vil. I dit eget Adminium er alt dette åbent.",
      "primary": "Tilbage til appen"
    },
    "refused": {
      "full": "Denne demo er fuld lige nu. Prøv igen om et par minutter.",
      "limit": "Der er startet for mange demoer fra dette netværk. Prøv igen om en time.",
      "notReady": "Denne demo er ved at blive opdateret. Prøv igen om et par minutter.",
      "size": "Din kopi af denne demo er fuld, så der kan ikke gemmes mere i den.",
      "setup": "Dette er en demo, så opsætningen kan ikke ændres. Det kan poster.",
      "off": "Dette er slået fra i demoen."
    }
  },
  "trial": {
    "noBackups": "Prøveperioder har ingen sikkerhedskopier. Eksportér alt, du vil beholde.",
    "daysLeft": "{count, plural, one {# dag tilbage} other {# dage tilbage}}",
    "exportEverything": "Eksportér alt",
    "upgrade": "Opgrader",
    "ended": "Denne prøveperiode er slut.",
    "readOnly": "Skrivebeskyttet: denne prøveperiode er slut",
    "readOnlyChip": "Skrivebeskyttet",
    "upgradeLine": "Behold denne installation: alt forbliver, som det er.",
    "ownDatabase": "Bruger din database på {host}",
    "ownDatabaseNoHost": "Bruger din egen database",
    "ownDatabaseDown": "Kan ikke nå din database på {host}: {reason}",
    "ownDatabaseDownNoHost": "Kan ikke nå din database: {reason}",
    "ownDatabaseChange": "Skift",
    "ownDatabaseReason": {
      "auth": "brugernavn eller adgangskode blev afvist",
      "unreachable": "den svarer ikke",
      "dns": "dens adresse kan ikke findes",
      "tls": "den sikre forbindelse mislykkedes",
      "refusedByUs": "denne server forbinder ikke til den adresse",
      "locked": "login blev afvist for mange gange, så der ventes op til en time",
      "ipv6Only": "den kan kun nås over IPv6",
      "noDatabase": "databasen findes ikke",
      "noPermission": "dette login må ikke læse den",
      "empty": "den har ingen tabeller"
    }
  },
  "analytics": {
    "title": "Analyse",
    "subtitle": "Tal fra dine tabeller og fra dine besøgende, samlet ét sted.",
    "tab": {
      "overview": "Overblik",
      "boards": "Tavler",
      "visitors": "Besøgende"
    },
    "period": {
      "menu": "Periode",
      "today": "I dag",
      "days7": "7 dage",
      "days30": "30 dage",
      "month": "Denne måned",
      "lastMonth": "Sidste måned",
      "custom": "Tilpasset…",
      "customShort": "Tilpasset",
      "zoneNote": "“Denne måned” tælles i virksomhedens tidszone ({zone}).",
      "applies": "Gælder {n} af {m} tal"
    },
    "compare": {
      "label": "Sammenlign med:",
      "menu": "Sammenlign med",
      "prior": "Perioden før",
      "year": "Samme periode sidste år",
      "note": "Et tal uden data for den sammenlignede periode viser ingen ændring frem for +100 %."
    },
    "custom": {
      "title": "Tilpasset periode",
      "from": "Fra",
      "to": "Til",
      "note": "Op til {n} dage.",
      "apply": "Anvend",
      "order": "Den første dag skal komme før den sidste.",
      "future": "Vælg dage til og med i dag.",
      "long": "Vælg højst {n} dage."
    },
    "reach": {
      "title": "Besøgende kan ikke nå denne server endnu",
      "body": "Denne server har ingen offentlig adresse, som besøgende kan åbne, så intet tælles. Når den får en, vises besøg her inden for et minut.",
      "check": "Kan besøgende nå dine offentlige sider?",
      "desktopTitle": "Denne computer viser ikke offentlige sider",
      "desktopBody": "Adminium Desktop kører kun på denne computer, så ingen udefra kan besøge den, og intet tælles. Læg din app på en server for at tælle besøgende. Dine tavler og tal virker som sædvanligt.",
      "desktopLink": "Sådan flytter du til en server"
    },
    "overview": {
      "connection": "Forbindelse",
      "automatic": "En automatisk tavle fra dine tabeller",
      "savedNote": "Gemt som en tavle",
      "firstEdit": "Din første ændring gemmer den som en tavle",
      "edit": "Rediger tavle",
      "saveFailed": "Tavlen kunne ikke gemmes. Prøv igen.",
      "visitorsTitle": "Besøgende",
      "visitorsWhere": "Dit websted og din butik",
      "vsPrior": "mod perioden før",
      "vsYear": "mod samme periode sidste år",
      "allVisitors": "Alle besøgende",
      "allTime": "Hele tiden (fast)",
      "fixedMonths": "Seneste {n} måneder (fast)",
      "fixedDays": "Seneste {n} dage (fast)",
      "fixedOwn": "Sin egen periode (fast)",
      "dayOne": {
        "title": "Optællingen startede i dag.",
        "body": "Besøg vises her, når folk åbner dit websted og din butik.",
        "link": "Dine offentlige sider"
      },
      "reachable": "Besøgende kan nå denne server",
      "off": {
        "title": "Optællingen er slået fra.",
        "ask": "Bed dem, der står for privatlivet, om at slå den til.",
        "none": "Intet om besøgende tælles på denne server.",
        "turnOn": "Slå til under Sporing"
      },
      "held": "Nogle tal er skjult, fordi du kun kan læse nogle rækker.",
      "nothing": {
        "title": "Ingen tal at vise endnu",
        "body": "Når en database med tabeller, du kan læse, er forbundet, vises dens tal her."
      },
      "none": {
        "title": "Intet at tælle her endnu",
        "body": "Denne database har ingen tabel med datoer at tegne tal ud fra. Tavler, du laver, vises under fanen Tavler."
      }
    },
    "boards": {
      "figure": "1 tal",
      "figures": "{n} tal",
      "fromApp": "Fra appen {app}",
      "savedFromOverview": "Gemt fra Overblik den {date}",
      "edited": "Redigeret {when}",
      "editedBy": "Redigeret {when} af {name}",
      "more": "{name}: mere",
      "open": "Åbn",
      "edit": "Rediger i byggeren",
      "toPages": "Flyt til Sider",
      "toAnalytics": "Flyt til Analyse",
      "history": "Historik",
      "inAnalytics": "Analyse",
      "inPages": "Sider",
      "madeHere": "Lavet her",
      "fromApps": "Fra apps",
      "all": "Alle",
      "show": "Vis",
      "new": "Ny tavle",
      "newNote": "Den åbner i byggeren og ligger under Analyse.",
      "name": "Navn",
      "newFailed": "Tavlen kunne ikke oprettes. Prøv igen.",
      "make": "Opret tavle",
      "none": "Ingen tavler endnu",
      "noneBody": "En tavle er en side med tal, du vælger. Lav en i byggeren, eller rediger Overblik, så gemmes det som din første tavle.",
      "countOne": "1 tavle, du kan åbne",
      "count": "{n} tavler, du kan åbne",
      "note": "En tavle er en dashboardside. Den vises ét sted i sidepanelet: under Analyse eller Sider.",
      "moveFailed": "Tavlen kunne ikke flyttes. Prøv igen."
    },
    "board": {
      "gone": "Denne tavle findes ikke",
      "goneBody": "Den er fjernet, eller du må ikke åbne den.",
      "back": "Alle tavler",
      "breadcrumb": "Brødkrumme",
      "edit": "Rediger",
      "menu": "Tavlemenu",
      "asPage": "Åbn som side",
      "share": "Del…",
      "duplicate": "Dupliker",
      "copyName": "{name} (kopi)",
      "shareButton": "Del"
    },
    "history": {
      "title": "Historik · de seneste 10 versioner",
      "made": "Oprettede tavlen",
      "period": "Ændrede perioden",
      "added": "Tilføjede “{title}”",
      "removed": "Fjernede “{title}”",
      "movedOne": "Flyttede “{title}”",
      "moved": "Flyttede {n} tal",
      "changedOne": "Ændrede “{title}”",
      "changed": "Ændrede tavlen",
      "someone": "En, der ikke længere er her",
      "milo": "Milo, bedt af {name}",
      "none": "Ingen versioner endnu. Hver ændring af tavlen gemmes her, de seneste 10.",
      "restore": "Gendan",
      "restored": "Sat tilbage",
      "refused": "Det kan ikke sættes tilbage: tavlen er ændret siden.",
      "note": "Åbn en version for at se den; “Gendan” sætter den tilbage som en ny version.",
      "now": "Nu",
      "preview": "Denne version: {list}",
      "restoredVersion": "Satte en tidligere version tilbage"
    },
    "alert": {
      "title": "Giv mig besked",
      "onOverview": "{figure} · i Overblik",
      "onBoard": "{figure} · på {board}",
      "when": "Giv mig besked, når",
      "is": "er",
      "direction": "Retning",
      "above": "over",
      "below": "under",
      "change": "ændrer sig med %",
      "line": "Grænse",
      "checked": "Tjekkes hver",
      "often": "Hvor ofte",
      "every15": "15. minut",
      "everyHour": "time",
      "everyDay": "dag",
      "by": "Giv mig besked via",
      "notice": "Besked i Adminium",
      "email": "E-mail til {email}",
      "ruleAbove": "Den udløses én gang, hver gang grænsen krydses, og venter så, til tallet er under {line} igen. Højst 10 beskeder om dagen.",
      "ruleBelow": "Den udløses én gang, hver gang grænsen krydses, og venter så, til tallet er over {line} igen. Højst 10 beskeder om dagen.",
      "ruleChange": "Den udløses én gang, hver gang tallet ændrer sig med {line} % eller mere i forhold til perioden før, og venter så, til det er inden for igen. Højst 10 beskeder om dagen.",
      "failed": "Beskeden kunne ikke gemmes. Prøv igen.",
      "savedIn": "Gemmes i dit navn: Analyse › Dine beskeder",
      "save": "Gem besked"
    },
    "email": {
      "title": "Send dette som e-mail hver uge",
      "from": "{board} · fra Del",
      "every": "Hver",
      "at": "Kl.",
      "period": "Periode i e-mailen",
      "sevenDays": "De 7 dage før",
      "thirtyDays": "De 30 dage før",
      "monthBefore": "Måneden før",
      "recipients": "Modtagere · kun ansatte med en konto",
      "add": "Tilføj en person",
      "addPlaceholder": "Tilføj en person…",
      "matches": "Fundne personer",
      "remove": "Fjern {name}",
      "all": "Ser alle {count} tal",
      "some": "{name} vil se {shown} af {count} tal — {left} kræver tabeller, {name} ikke kan læse",
      "none": "{name} kan ikke læse nogen af de {count} tal: sendes ikke",
      "noBoard": "{name} kan ikke åbne denne tavle",
      "gone": "{name} har ingen aktiv konto: sendes ikke",
      "shareWith": "Del tavlen med {name}",
      "preview": "Eksempel",
      "previewAs": "Eksempel som {name}",
      "mayNot": "Kun en, der administrerer Planlagte rapporter, kan starte en tavle-e-mail.",
      "note": "Hver person får de tal, deres egen adgang tillader, beregnet igen ved hver afsendelse. Den, der mister adgang, springes over, og du får det at vide i kørselsloggen.",
      "theirFigures": "Deres tal læses med deres egen adgang, når den sendes.",
      "leftOut": "Udeladt for dig: {list}. De kræver tabeller, du ikke kan læse.",
      "openBoard": "Åbn tavle",
      "failed": "E-mailen kunne ikke startes. Prøv igen.",
      "listed": "Vises i Planlagte rapporter som “Tavle · {board}”.",
      "reportName": "Tavle · {board}",
      "start": "Begynd at sende"
    },
    "addTo": {
      "title": "Føj til en tavle",
      "which": "Hvilken tavle",
      "new": "En ny tavle",
      "none": "Der er ingen tavle, du må ændre, og du må ikke lave en.",
      "add": "Føj til tavle",
      "done": "Tilføjet nederst på tavlen.",
      "open": "Åbn tavlen",
      "close": "Færdig",
      "failed": "Tallet kunne ikke tilføjes. Prøv igen."
    },
    "alerts": {
      "title": "Dine beskeder",
      "subtitle": "Gemt i dit navn. Hver læser sit tal med din adgang.",
      "above": "Over {line}",
      "below": "Under {line}",
      "change": "Ændrer sig med {line} %",
      "every15": "tjekkes hvert 15. minut",
      "everyHour": "tjekkes hver time",
      "everyDay": "tjekkes hver dag kl. 09:00",
      "byBoth": "Besked i Adminium og e-mail",
      "byEmail": "E-mail",
      "byNotice": "Besked i Adminium",
      "pausedLostRead": "Sat på pause: du kan ikke længere læse dette tal",
      "pausedFailures": "Sat på pause: det kunne ikke læses 3 gange i træk",
      "paused": "Sat på pause",
      "loadFailed": "Dine beskeder kunne ikke indlæses. Prøv igen.",
      "none": "Ingen beskeder endnu. Vælg Giv mig besked i et tals ⋯-menu for at oprette en.",
      "never": "Har ikke givet dig besked endnu",
      "lastFired": "Gav dig sidst besked {when}",
      "deleteLabel": "Slet beskeden “{figure}”",
      "delete": "Slet",
      "deleteFailed": "Beskeden kunne ikke slettes. Prøv igen."
    }
  },
  "statusLink": {
    "title": "Statusside",
    "intro": "Alle, der har det private link, kan uden konto se, hvor langt det er.",
    "copy": "Kopiér link",
    "renew": "Nyt link…",
    "end": "Afslut link…",
    "copied": "Kopieret. Linket virker senest til {date}.",
    "byHand": "Kopiér dette link. Det virker senest til {date}.",
    "link": "Privat link",
    "ended": "Linket er afsluttet. Kopieres det igen, eller sendes den næste besked, laves der et nyt.",
    "copiedBy": "Kopieret af {people}",
    "somebodyGone": "en fjernet konto",
    "failed": "Det lykkedes ikke",
    "renewTitle": "Lav et nyt link?",
    "renewBody": "Det gamle link holder op med at virke nu, også i beskeder, der allerede er sendt. Det nye kopieres til dig.",
    "renewConfirm": "Lav et nyt link",
    "endTitle": "Afslut dette link?",
    "endBody": "Det holder op med at virke nu, også i beskeder, der allerede er sendt.",
    "endConfirm": "Afslut linket",
    "copiedOnly": "Kopieret.",
    "byHandOnly": "Kopiér dette link.",
    "moved": "Det link, der blev givet videre før, virker ikke længere, fordi posten nu tilhører en anden. Når du kopierer linket, laves et nyt."
  },
  "signOutKept": {
    "title": "Log ud og mist det, der ikke er sendt?",
    "body": "{count, plural, one {# registrering blev} other {# registreringer blev}} gemt uden signal og aldrig sendt, eller afvist. Når du logger ud, slettes de fra denne enhed sammen med deres billeder. Bliv logget ind, og åbn den side, de blev lavet på, for at beholde dem.",
    "stay": "Bliv logget ind",
    "confirm": "Log ud, og slet dem"
  }
} as const;
