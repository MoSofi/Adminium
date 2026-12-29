// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/assistant.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "actions": {
    "saved": "Gemt"
  },
  "ask": {
    "continue": "Fortsæt",
    "pick": "Vælg én mulighed i hver gruppe",
    "picked": "Valgt: {labels}",
    "ready": "Klar",
    "waiting": "Venter på dig"
  },
  "audit": {
    "note": "Hver handling logges i auditloggen"
  },
  "automation": {
    "action1": "Åbn i bygger",
    "action2": "Gem regel (slået fra)",
    "blurb": "Kender denne side: {rules, plural, one {# regel} other {# regler}} · {templates, plural, one {# aktiv e-mailskabelon} other {# aktive e-mailskabeloner}} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "chip1": "Send kunden en tak på e-mail, når ordren er afsendt",
    "chip2": "Giv administratorer besked, når en ny kunde tilføjes",
    "chip3": "Markér hver morgen ordrer, der er over deres ønskede dato",
    "confirm": {
      "body": "{name} føjer „{title}“ til Automatiseringsregler, slået fra. Intet kører, før du slår den til.",
      "bodyOpen": "{name} føjer „{title}“ til Automatiseringsregler, slået fra, og åbner den i byggeren.",
      "button": "Gem slået fra",
      "title": "Gem denne regel?"
    },
    "echo": {
      "editor": "Gemt slået fra. Åbner den i byggeren.",
      "saved": "Gemt i Automatiseringsregler, slået fra."
    },
    "greeting": "Jeg kan se dine automatiseringsregler, dine aktive e-mailskabeloner og de tabeller, din rolle må læse.",
    "greetingSub": "Beskriv, hvad der skal ske og hvornår, så laver jeg et udkast til reglen. Den gemmes slået fra, indtil du slår den til.",
    "page": "Automatiseringsregler",
    "placeholder": "Beskriv den regel, du har brug for …",
    "readPage": "Automatiseringsregler · {rules, plural, one {# regel} other {# regler}} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "scopePrimary": "automations",
    "workTitle": "Udkast til ny regel",
    "applied": "Anvendt på denne regel. Den er ikke gemt endnu.",
    "apply": "Anvend på denne regel",
    "handoff": "Åbn E-mailskabeloner for at lave et udkast.",
    "handoffSub": "Samtalen følger med dig.",
    "handoffOpen": "Åbn E-mailskabeloner",
    "waiting": "Venter på en skabelon",
    "savedOff": "Gemmes slået fra",
    "notSaved": "Intet gemmes, før du gemmer reglen.",
    "workTitleChange": "Ændrede den åbne regel"
  },
  "button": "Spørg {name}",
  "buttonTitle": "Spørg {name} om denne side",
  "close": "Luk",
  "composer": {
    "send": "Send",
    "working": "Arbejder …"
  },
  "mic": {
    "speak": "Tal til {name}",
    "stop": "Stop med at lytte",
    "listening": "Lytter",
    "asking": "Tillad mikrofonen for at tale til {name}",
    "working": "Skriver ned, hvad du sagde…",
    "check": "Tjek teksten, og send så.",
    "stopped": "Stoppet efter {minutes, plural, one {# minut} other {# minutter}}.",
    "blocked": "Mikrofonen er blokeret for dette websted. Tillad den i browserens adresselinje.",
    "used": "Taletiden er brugt op for i dag.",
    "failed": "Det virkede ikke. Prøv igen.",
    "noticeProvider": "Det, du siger, sendes til {provider} for at blive skrevet ned. Intet gemmes.",
    "noticeBrowser": "Det, du siger, skrives ned af din browsers egen taletjeneste.",
    "noticeOk": "OK",
    "ownService": "din servers modeltjeneste"
  },
  "speak": {
    "play": "Læs højt",
    "stop": "Stop oplæsning",
    "settings": "Oplæsning",
    "readAloud": "Læs svar højt",
    "speed": "Hastighed",
    "voice": "Stemme",
    "voiceDefault": "Browserens egen",
    "draft": "Der er et udkast, du kan se på.",
    "proposal": "Jeg har vist på skærmen, hvad der ville ændre sig, så du kan se på det."
  },
  "confirm": {
    "cancel": "Annullér"
  },
  "details": {
    "checks": "Kontroller",
    "figures": "Tal",
    "figuresValue": "{blocks, plural, one {# blok med tal} other {# blokke med tal}}",
    "format": "Format",
    "formatEmailValue": "Adminium-e-mail · {blocks, plural, one {# blok} other {# blokke}}",
    "formatInvoiceValue": "Adminium-fakturaskabelon · {sections, plural, one {# sektion slået til} other {# sektioner slået til}}",
    "lines": "Linjer",
    "linesValue": "{lines, plural, one {# linje} other {# linjer}} · {total}",
    "noChecks": "ingen angivet",
    "none": "ingen",
    "notPublished": "Ikke udgivet",
    "notPublishedValue": "gemt som kladde",
    "notTouched": "Urørt",
    "notTouchedValue": "ingen kunderækker ændres, ingen e-mail sendes",
    "record": "Post",
    "recordValue": "fakturadokument · 1 ny række · status kladde",
    "sources": "Læste kilder",
    "sourcesChosen": "Valgte kilder",
    "taxLines": "Momslinjer",
    "taxLinesValue": "{rate} %",
    "tokens": "Tokens",
    "tokensValue": "{in} ind · {out} ud",
    "variables": "Variabler"
  },
  "diff": {
    "adds": "+{n}",
    "against": "Sammenlignet med {name}",
    "dels": "−{n}",
    "new": "Ny {kind} — felter den vil skrive",
    "truncated": "Sammenligningen blev afkortet — åbn kladden for at se resten."
  },
  "draft": {
    "account": "Konto",
    "draft": "kladde",
    "due": "Forfald",
    "issued": "Udstedt",
    "lineCount": "{n, plural, one {# linje} other {# linjer}}",
    "lines": "Hentede linjer",
    "notTouched": "Ingen kunderækker ændres, og der sendes ingen e-mail.",
    "status": "Status",
    "template": "Skabelon",
    "total": "I alt"
  },
  "echo": {
    "applied": "Sat ind i editoren — gennemgå de fremhævede blokke."
  },
  "email": {
    "action1": "Send test-e-mail",
    "action2": "Åbn i editor",
    "action3": "Gem skabelon",
    "blurb": "Kender denne side: {templates, plural, one {# skabelon} other {# skabeloner}} · {campaigns, plural, one {# kampagne} other {# kampagner}} · branding",
    "chip1": "Skriv en rykker for en ubetalt faktura",
    "chip2": "Lav en aftalepåmindelse, 3 dage før",
    "chip3": "Oversæt velkomstskabelonen til tysk",
    "confirm": {
      "body": "{name} opretter „{title}“ som kladde i E-mailskabeloner. Der sendes intet til kunder, før du sætter den live.",
      "bodyOpen": "{name} opretter „{title}“ som kladde i E-mailskabeloner og åbner den i editoren.",
      "button": "Gem som kladde",
      "title": "Gem som ny skabelon?"
    },
    "echo": {
      "editor": "Gemt som kladdeskabelon. Åbner den i editoren.",
      "sample": "Prøve gengivet for {record}.",
      "saved": "Gemt som kladdeskabelon.",
      "test": "Test sendt til {email} med prøvedata."
    },
    "greeting": "Jeg kan se dine e-mailskabeloner — blokformatet, din branding og de variabler, hver skabelon må bruge.",
    "greetingSub": "Beskriv den e-mail, du har brug for, så skriver jeg den i Adminiums skabelonformat; derefter kan du sende en test, før du gemmer.",
    "language": {
      "saved": "Varianten {locale} blev tilføjet som kladde."
    },
    "page": "E-mailskabeloner",
    "placeholder": "Beskriv den skabelon, du har brug for …",
    "readPage": "E-mailskabeloner · {templates, plural, one {# skabelon} other {# skabeloner}} · branding",
    "scopePrimary": "email_templates",
    "workTitle": "Ny e-mailskabelon skrevet"
  },
  "error": {
    "generic": "Det virkede ikke. Spørg igen.",
    "smtp": "E-mail er ikke konfigureret endnu. Åbn e-mailindstillingerne for at tilføje et relay.",
    "tooLong": "Denne samtale er for lang til modellen — start en ny session.",
    "tryAgain": "Prøv igen",
    "modelFormat": "Denne model svarer ikke på den måde, {name} har brug for. Vælg en anden model under Indstillinger → AI.",
    "modelFormatAsk": "Denne model svarer ikke på den måde, {name} har brug for. Bed en administrator om at vælge en anden model.",
    "setup": "Denne side kunne ikke læses lige nu. Prøv at spørge igen.",
    "busy": "Dit seneste spørgsmål er stadig i gang. Vent på det, eller stop det først.",
    "budget": "Dette stoppede undervejs: dagens kvote er brugt op.",
    "unreachable": "Intet svarer på modellens adresse. Tjek, at den kører, og prøv igen.",
    "noModel": "Modellen findes ikke: udbyderen har den ikke. Vælg en anden model under Indstillinger → AI.",
    "noModelAsk": "Modellen findes ikke: udbyderen har den ikke. Bed en administrator om at vælge en anden model."
  },
  "invoiceTemplate": {
    "action1": "Se en anden prøve",
    "action2": "Åbn i editor",
    "action3": "Gem skabelon",
    "blurb": "Kender denne side: {templates, plural, one {# skabelon} other {# skabeloner}} · nummerering {pattern} · {invoices, plural, one {# faktura} other {# fakturaer}}",
    "chip1": "Lav en skabelon til EU-kunder med omvendt betalingspligt",
    "chip2": "Tilføj et afsnit om rykkergebyr til en af mine skabeloner",
    "chip3": "Tilpas en af mine skabeloner til vores brandfarver",
    "confirm": {
      "body": "{name} føjer „{title}“ til Fakturaskabeloner som kladde. Eksisterende fakturaer er urørte.",
      "bodyOpen": "{name} føjer „{title}“ til Fakturaskabeloner som kladde og åbner den i editoren.",
      "button": "Gem som kladde",
      "title": "Gem som ny fakturaskabelon?"
    },
    "echo": {
      "editor": "Gemt som kladde. Åbner den i editoren.",
      "noSample": "Der er ingen faktura her at tegne en prøve ud fra.",
      "sample": "Prøve gengivet for {record}.",
      "saved": "Gemt som kladdeskabelon.",
      "test": "Test sendt til {email}."
    },
    "greeting": "Jeg kan se dine fakturaskabeloner, dit nummereringsskema og de momslinjer, dine skabeloner bruger.",
    "greetingSub": "Fortæl mig, hvilken skabelon du har brug for, så bygger jeg den i Adminiums fakturaformat og gengiver en prøve med rigtige kontodata.",
    "language": {
      "saved": "Varianten {locale} blev tilføjet som kladde."
    },
    "page": "Fakturaskabeloner",
    "placeholder": "Beskriv den fakturaskabelon, du har brug for …",
    "readPage": "Fakturaskabeloner · {templates, plural, one {# skabelon} other {# skabeloner}} · nummerering {pattern}",
    "scopePrimary": "invoice_templates",
    "workTitle": "Ny fakturaskabelon bygget"
  },
  "invoices": {
    "action1": "Åbn i editor",
    "action2": "Opret fakturakladde",
    "blurb": "Kender denne side: {invoices, plural, one {# faktura} other {# fakturaer}} · {templates, plural, one {# skabelon} other {# skabeloner}} · din rolle kan {write, select, true {skrive} other {læse}}",
    "chip1": "Opret en faktura til en kunde for sidste måned",
    "chip2": "Skriv en faktura ud fra sidste måneds ikke-fakturerede poster",
    "chip3": "Vis de fakturaer, der er forfaldne",
    "confirm": {
      "body": "{name} føjer denne faktura til Fakturaer som kladde. Ingen kunderækker ændres, før du sender den.",
      "bodyOpen": "{name} føjer denne faktura til Fakturaer som kladde og åbner den i editoren.",
      "button": "Opret kladde",
      "title": "Opret denne fakturakladde?"
    },
    "echo": {
      "editor": "Oprettet som kladde. Åbner den i fakturaeditoren.",
      "sample": "Prøve gengivet for {record}.",
      "saved": "Oprettet som kladde. Den ligger øverst i tabellen.",
      "test": "Test sendt til {email}."
    },
    "greeting": "Jeg kan se fakturatabellen, dine skabeloner og de steder, fakturadata kan komme fra.",
    "greetingSub": "Fortæl mig, hvem der skal faktureres, så spørger jeg om skabelon og datakilde, før jeg skriver noget.",
    "language": {
      "saved": "Varianten {locale} blev tilføjet som kladde."
    },
    "page": "Fakturaer",
    "placeholder": "f.eks. opret en faktura til en kunde for sidste måned …",
    "readPage": "Fakturaer · {invoices, plural, one {# post} other {# poster}} · din rolle kan {write, select, true {skrive} other {læse}}",
    "scopePrimary": "invoices",
    "workTitle": "Faktura skrevet"
  },
  "readOnly": {
    "noWrite": "Din rolle kan se, skrive udkast og forhåndsvise her, men ikke gemme.",
    "noWriteTitle": "Din rolle kan ikke det her",
    "switchedOff": "Gemning er slået fra for {name} på denne server.",
    "openSettings": "Åbn indstillinger",
    "switchedOffTitle": "Gemning er slået fra for {name} på denne server"
  },
  "report": {
    "action1": "Kør fuld forhåndsvisning",
    "action2": "Åbn i bygger",
    "action3": "Gem rapport",
    "blurb": "Kender denne side: {reports, plural, one {# rapport} other {# rapporter}} · {connection} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "chip1": "Hvilke kunder bruger mest supporttid? Du vælger kilderne",
    "chip2": "Byg en fastholdelsesrapport ud fra kunder og ordrer",
    "chip3": "Lav en skabelon til månedlig driftsgennemgang",
    "confirm": {
      "body": "{name} føjer „{title}“ til Rapporter. Den kører på forespørgsel — ingen tidsplan, før du sætter en op.",
      "bodyOpen": "{name} føjer „{title}“ til Rapporter og åbner den i byggeren.",
      "button": "Gem rapport",
      "title": "Gem denne rapport?"
    },
    "echo": {
      "editor": "Gemt i Rapporter. Åbner den i byggeren.",
      "resampled": "Kilderne blev kørt igen — {n, plural, one {# tal} other {# tal}} opdateret.",
      "resampledRefused": "Kilderne blev kørt igen — {n, plural, one {# tal} other {# tal}} opdateret; {refused, plural, one {# kilde} other {# kilder}} kunne ikke læses.",
      "resampledRefusedWhy": "Kilderne blev kørt igen — {n, plural, one {# tal} other {# tal}} opdateret; {refused, plural, one {# kilde} other {# kilder}} kunne ikke læses: {why}",
      "sample": "Fuld forespørgsel kørt for {record}.",
      "saved": "Gemt i Rapporter. Tilføj en tidsplan fra rapportens header.",
      "test": "Test sendt til {email}."
    },
    "greeting": "Jeg kan se dit rapportbibliotek og de {tables, plural, one {# tabel} other {# tabeller}}, din rolle må læse i {connection}.",
    "greetingSub": "Nævn tabellerne og layoutet — eller bare spørgsmålet, så vælger jeg kilderne og viser dig hvorfor.",
    "language": {
      "saved": "Varianten {locale} blev tilføjet som kladde."
    },
    "page": "Rapportbygger",
    "placeholder": "Bed om en rapport, eller nævn de tabeller, der skal bruges …",
    "readPage": "Rapportbygger · {reports, plural, one {# rapport} other {# rapporter}} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "scopePrimary": "reports",
    "workTitle": "Rapport bygget"
  },
  "scope": {
    "connection": "{connection} · {n, plural, one {# tabel} other {# tabeller}}",
    "extra": "+{n}",
    "title": "Data denne session må læse"
  },
  "steps": {
    "done": "færdig",
    "failed": "mislykkedes",
    "note": {
      "ready": "klar",
      "warning": "{n, plural, one {# advarsel} other {# advarsler}}"
    },
    "readPage": "Læste denne side",
    "step": "trin {n}",
    "title": {
      "answered": "Slog det op",
      "asked": "Har et spørgsmål til dig",
      "failed": "Kunne ikke gøres færdig",
      "proposed": "Fandt ud af, hvad der ville ændre sig"
    },
    "working": "Arbejder på det"
  },
  "tabs": {
    "details": "Detaljer",
    "diff": "Diff",
    "preview": "Forhåndsvisning"
  },
  "tokens": {
    "hint": "~{n} tokens",
    "title": "Tokens brugt i denne session",
    "value": "{n} tokens"
  },
  "try": "Prøv",
  "tryFrom": "Fra {addOn}",
  "unavailable": {
    "askAdmin": "Bed en administrator om at sætte en op.",
    "forbidden": "Du har ikke tilladelse til at bruge {name}.",
    "network": "Udgående netværksfunktioner er slået fra på denne instans.",
    "noProvider": "Der er endnu ikke konfigureret en AI-udbyder.",
    "settings": "Åbn Indstillinger → AI"
  },
  "budget": {
    "usedUp": "Dagens kvote er brugt op. Den starter igen kl. {time}."
  },
  "data": {
    "page": "Denne side",
    "blurb": "Kender denne side: {table} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "blurbNoTable": "Kender denne side · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "greeting": "Jeg kan læse, hvad denne side viser, og de andre tabeller, din rolle må læse.",
    "greetingSub": "Spørg om rækkerne her. Jeg svarer i ord, med tallene, og siger, hvilke tabeller jeg har læst.",
    "placeholder": "Spørg om disse data…",
    "chip1": "Hvor mange rækker vises her?",
    "chip2": "Opsummer, hvad denne side viser",
    "chip3": "Hvad er ændret senest?",
    "workTitle": "Data læst",
    "scopePrimary": "denne side",
    "readPage": "{page} · {table} · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "readPageNoTable": "{tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "confirm": {
      "title": "Intet at gemme her",
      "body": "{name} udarbejder ikke noget på denne side.",
      "button": "Luk"
    }
  },
  "general": {
    "page": "Denne server",
    "blurb": "Kender denne server · {tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}",
    "greeting": "Jeg kan læse de tabeller, din rolle må læse, og fortælle dig, hvor tingene gøres.",
    "greetingSub": "Spørg om dine data, eller hvor noget ændres. Jeg svarer med ord og linker til stedet.",
    "placeholder": "Spørg om denne server…",
    "chip1": "Hvor inviterer jeg en kollega?",
    "chip2": "Hvad kan jeg se på denne server?",
    "chip3": "Hvilken tabel har flest rækker?",
    "workTitle": "Slået op",
    "scopePrimary": "server",
    "readPage": "{tables, plural, one {# læsbar tabel} other {# læsbare tabeller}}"
  },
  "answer": {
    "from": "Fra:",
    "part": "Læste {returned, number} af {total, number} rækker i {table}.",
    "nothingRead": "Intet blev læst til dette svar.",
    "readAgain": "Læs igen",
    "readAgainAsk": "{question} Læs dataene for at svare.",
    "forgot": "{name} har ikke længere {count, plural, one {den første besked} other {de første # beskeder}} i tankerne."
  },
  "suggestion": {
    "open": "Åbn",
    "openLabel": "Åbn {addOn} under Add-ons",
    "askAdmin": "Bed en administrator om at installere dette."
  },
  "panel": {
    "loading": "Indlæser samtale…",
    "recordOpen": "{page} · {record} åben",
    "rowsShown": "{page} · {rows, plural, one {# række vist} other {# rækker vist}}",
    "new": "Ny samtale",
    "earlier": "{count, plural, one {# tidligere besked vises} other {# tidligere beskeder vises}} ikke.",
    "onPage": "på {page}",
    "closedElsewhere": "Denne samtale blev lukket i et andet vindue.",
    "stillWorking": "{name} arbejder stadig på dit seneste spørgsmål.",
    "stop": "Stop",
    "pageDialog": "Luk det, der er åbent på siden, for at bruge {name}.",
    "aged": "Din tidligere samtale blev lukket på grund af dens alder."
  },
  "chip": {
    "selected": "{count, plural, one {# valgt} other {# valgt}}",
    "record": "Den åbne post",
    "filtered": "{rows, plural, one {# filtreret række} other {# filtrerede rækker}}",
    "filteredUnknown": "Filtrerede rækker",
    "remove": "Spørg uden “{label}”"
  },
  "parked": {
    "madeOn": "Lavet på {page}.",
    "open": "Åbn {page} for at bruge denne kladde",
    "deleted": "Denne kladdes dokument blev slettet."
  },
  "proposal": {
    "checking": {
      "title": "En ændring til bekræftelse",
      "line": "Tjekker, hvad der ville ændre sig…"
    },
    "badge": {
      "replaced": "Erstattet",
      "expired": "Udløbet",
      "cancelled": "Annulleret",
      "parked": "Parkeret"
    },
    "replaced": "Der blev spurgt om noget andet bagefter. Intet blev ændret.",
    "expired": "Dette forslag er 30 minutter gammelt. Spørg igen.",
    "overCap": "Det er {count} ændringer; højst {cap} kan bekræftes ad gangen. Brug sidens egne masseværktøjer til flere.",
    "applying": "Arbejder…",
    "undone": "Fortrudt. Alt er, som det var.",
    "undonePart": "{count, plural, one {# ændring blev} other {# ændringer blev}} taget tilbage.",
    "undoneRest": "Resten forbliver ændret.",
    "interrupted": "Dette stoppede undervejs.",
    "group": {
      "done": "Udført",
      "check": "Tjek denne",
      "checkLine": "Gemningen blev afbrudt. Den er måske ændret, måske ikke.",
      "notTried": "Ikke forsøgt",
      "shared": "{field} {arrow} {value} på {count, plural, one {# række} other {# rækker}}"
    },
    "openHome": "Åbn {page}",
    "notTried": "Ikke forsøgt: for mange forespørgsler på én gang. Spørg igen om et minut.",
    "again": "Foreslå resten igen",
    "againAsk": "Foreslå igen de ændringer, der ikke blev lavet:\n{rows}",
    "undo": "Fortryd",
    "undoSome": "Fortryd {count} af {total}",
    "undoPassed": "Tiden til at fortryde er gået.",
    "noUndo": "Dette kan ikke fortrydes herfra.",
    "noUndoSome": "{count, plural, one {# ændring} other {# ændringer}} kan ikke fortrydes herfra.",
    "notChanged": "{count, plural, one {Denne blev} other {Disse # blev}} ikke ændret:",
    "cancelled": "Intet blev ændret.",
    "parked": "Åbn {page} for at bruge dette.",
    "someRefused": "{refused} af {count, plural, one {# ændring} other {# ændringer}} kan ikke laves.",
    "changedSince": "Dette har ændret sig, siden du fik det vist. Se igen, før du bekræfter.",
    "fix": "Bed {name} om at rette dette",
    "fixAsk": "Noget af det kan ikke lade sig gøre. Ret disse, og foreslå det igen med tabellens egne kolonnenavne; udelad kun det, der slet ikke kan lade sig gøre:\n{reasons}",
    "send": {
      "template": "Skabelon",
      "subject": "Emne",
      "to": "Til",
      "roles": "alle med rollen {roles} ({count, plural, one {# person} other {# personer}})",
      "open": "Åbn skabelon",
      "skipped": "{count, plural, one {# person har} other {# personer har}} frameldt sig og får intet."
    },
    "more": "{count} mere. Åbn stort for at se dem alle.",
    "irreversible": "Dette kan ikke fortrydes.",
    "chosen": "{picked} af {count} valgt",
    "large": "Åbn stort",
    "doc": {
      "email": "e-mailskabelon",
      "report": "rapport",
      "rule": "regel",
      "invoice": "faktura",
      "invoiceTemplate": "fakturaskabelon"
    },
    "ask": {
      "change": "Ændr {count, plural, one {# række} other {# rækker}}",
      "add": "Tilføj {count, plural, one {# række} other {# rækker}}",
      "delete": "Slet {count, plural, one {# række} other {# rækker}}",
      "save": "Gem som ny {what}",
      "saveOver": "Gem oven i “{name}”",
      "deleteDoc": "Slet “{name}”",
      "deleteDocs": "Slet {count, plural, one {# dokument} other {# dokumenter}}",
      "send": "Send til {count, plural, one {# person} other {# personer}}",
      "mixed": "Lav {count, plural, one {# ændring} other {# ændringer}}"
    },
    "done": {
      "changePart": "Ændrede {done} af {count, plural, one {# række} other {# rækker}}.",
      "part": "{done} af {count, plural, one {# ændring} other {# ændringer}} lavet.",
      "change": "Ændrede {count, plural, one {# række} other {# rækker}}.",
      "add": "Tilføjede {count, plural, one {# række} other {# rækker}}.",
      "delete": "Slettede {count, plural, one {# række} other {# rækker}}.",
      "save": "Gemt.",
      "deleteDoc": "Slettede {count, plural, one {# dokument} other {# dokumenter}}.",
      "send": "Sender til {count, plural, one {# person} other {# personer}}.",
      "mixed": "{count, plural, one {# ændring} other {# ændringer}} lavet."
    },
    "refused": {
      "generic": "Serveren afviste dette.",
      "switchedOff": "Dette er slået fra for {name} på denne server.",
      "notThisTable": "Herfra kan kun tabellen på den side, der blev spurgt på, ændres.",
      "notData": "Det er ikke en tabel med dine data.",
      "noChange": "Rækken har allerede disse værdier.",
      "unsafeKey": "Det id kan ikke bruges.",
      "notFound": "Dette findes ikke længere.",
      "notOffered": "Det kan ikke gøres herfra.",
      "builtIn": "En indbygget mail ændres på sin egen skærm.",
      "notCampaign": "Kun en kampagne kan sendes til personer.",
      "noRecipients": "Ingen ville få denne mail.",
      "notLive": "Et udkast slås til af en person, før det kan sendes.",
      "fields": "Afvist: {reasons}.",
      "field": {
        "invalid": "“{column}” kan ikke have den værdi",
        "notAllowed": "“{column}” kan ikke sættes her",
        "outOfRange": "“{column}” er uden for området",
        "required": "“{column}” skal have en værdi",
        "tooLong": "“{column}” er for lang",
        "choiceNeeded": "“{column}” kræver et valg: denne rolle må ikke lade det stå åbent",
        "unknown": "der er ingen kolonne “{column}”"
      },
      "notSeen": "{name} skrev den seneste version af denne kampagne, og ingen har set på den siden. Åbn den i editoren, og tryk på “Ser rigtig ud”, eller gem den først."
    },
    "row": {
      "untitled": "Uden titel",
      "new": "Ny række",
      "switchesOff": "Gemmes slået fra: slå den til igen, når du har set på den."
    },
    "delete": {
      "reference": "{count} i {table}",
      "references": "Andre rækker henviser til denne: {list}. De forsvinder eller ændres med den, som ved sidens egen sletning.",
      "unread": "Rækker, du ikke kan se, henviser til denne. De forsvinder eller ændres med den, som ved sidens egen sletning.",
      "reason": "Hvorfor: {reason}",
      "noReason": "Ingen grund angivet"
    },
    "noneAble": "Intet af dette kan lade sig gøre",
    "checkAgain": "Tjek igen",
    "undoFailed": "{count, plural, one {# ændring} other {# ændringer}} kunne ikke tages tilbage. Prøv igen.",
    "parkedNoHome": "Gå tilbage til {page}, hvor dette blev spurgt, for at bruge det."
  },
  "leftOut": {
    "title": "Hvad jeg udelod, og hvorfor",
    "nothing": "Intet."
  },
  "board": {
    "region": "Ændring foretaget af Milo",
    "changed": "Tavlen er ændret",
    "made": "Jeg lavede tavlen “{board}”.",
    "did": "{change} på {board}.",
    "madeDetail": "Fortryd fjerner tavlen igen.",
    "addedDetail": "1 tal tilføjet. Intet andet er flyttet.",
    "undo": "Fortryd",
    "lasts": "Fortryd kan bruges i 24 timer",
    "undone": "Fortrudt",
    "refused": "Fortryd er ikke muligt: tavlen er ændret siden.",
    "openHistory": "Åbn historik",
    "failed": "Fortryd gik ikke igennem. Prøv igen.",
    "added": "Jeg tilføjede “{title}” til {board}.",
    "change": {
      "made": "Oprettede tavlen",
      "restoredVersion": "Satte en tidligere version tilbage",
      "period": "Ændrede perioden",
      "added": "Tilføjede “{title}”",
      "removed": "Fjernede “{title}”",
      "movedOne": "Flyttede “{title}”",
      "moved": "Flyttede {n} tal",
      "changedOne": "Ændrede “{title}”",
      "changed": "Ændrede tavlen"
    }
  }
} as const;
