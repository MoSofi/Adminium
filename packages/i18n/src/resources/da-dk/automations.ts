// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/da-DK/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "Automatiseringsregler",
    "subtitle": "Kør arbejdsgange automatisk, når noget sker.",
    "new": "Ny regel",
    "empty": {
      "title": "Ingen regler endnu",
      "body": "Opret en regel, så trin kører automatisk, når noget sker."
    },
    "none": "Vælg en regel for at se dens forløb"
  },
  "kpi": {
    "activeRules": "Aktive regler",
    "runsToday": "Kørsler i dag",
    "successRate": "Succesrate",
    "timeSaved": "Sparet tid (md.)"
  },
  "filter": {
    "all": "Alle",
    "active": "Aktive",
    "paused": "Sat på pause"
  },
  "card": {
    "runs": "kørsler",
    "success": "succes",
    "never": "Aldrig kørt",
    "toggle": "Slå til/fra"
  },
  "status": {
    "active": "Aktiv",
    "paused": "På pause"
  },
  "flow": {
    "steps": "{count, plural, one {# trin} other {# trin}}",
    "saves": "sparer {time} / kørsel",
    "runs30d": "kørsler 30 d.",
    "success": "succes",
    "test": "Test",
    "running": "Kører",
    "noSample": "Ingen post at teste med — opret en først",
    "menu": "Regelhandlinger"
  },
  "menu": {
    "rename": "Omdøb",
    "duplicate": "Dupliker",
    "delete": "Slet"
  },
  "delete": {
    "title": "Slet {name}?",
    "body": "Kørselshistorikken følger med. Det kan ikke fortrydes.",
    "confirm": "Slet",
    "cancel": "Annuller"
  },
  "save": {
    "unsaved": "Ikke gemte ændringer",
    "saving": "Gemmer…",
    "saved": "Alt er gemt",
    "action": "Gem"
  },
  "guard": {
    "title": "Forlad uden at gemme?",
    "body": "Dine ændringer til denne regel går tabt.",
    "stay": "Bliv og rediger",
    "leave": "Forlad"
  },
  "toast": {
    "saved": "Regel gemt",
    "enabled": "{name} er slået til",
    "paused": "{name} er sat på pause",
    "incomplete": "Færdiggør “{step}”, før du slår reglen til",
    "duplicated": "{name} duplikeret",
    "deleted": "{name} slettet",
    "failed": "Det blev ikke gemt — {reason}",
    "unfilled": "“{step}” sender {names} som skrevet — intet udfylder det"
  },
  "canvas": {
    "insert": "Indsæt trin her",
    "addStep": "Tilføj trin",
    "remove": "Fjern trin"
  },
  "kind": {
    "trigger": "UDLØSER",
    "condition": "FILTER",
    "branch": "HVIS / ELLERS",
    "wait": "FORSINKELSE",
    "action": "HANDLING"
  },
  "branch": {
    "ifMatches": "Hvis det passer",
    "otherwise": "Ellers"
  },
  "picker": {
    "title": "Tilføj et trin",
    "before": "Før · {title}",
    "end": "Sidst i forløbet",
    "inBranch": "I grenen · {label}",
    "actions": "Handlinger",
    "logic": "Logik",
    "close": "Luk",
    "addOns": "Fra tilføjelser",
    "addOnStep": "{addOn}: {step}"
  },
  "pick": {
    "email": "Send e-mail",
    "emailDesc": "Fra en gemt skabelon",
    "notification": "Send notifikation",
    "notificationDesc": "Giv besked til folk på denne server",
    "create": "Opret post",
    "createDesc": "Tilføj en række i en tabel",
    "update": "Opdater felt",
    "updateDesc": "Skriv tilbage til en post",
    "webhook": "Kald webhook",
    "webhookDesc": "Send data hvorhen som helst",
    "slack": "Slack-besked",
    "slackDesc": "Slå op i en kanal",
    "branch": "Hvis/ellers-gren",
    "branchDesc": "Del op i to veje",
    "filter": "Fortsæt kun hvis",
    "filterDesc": "Stop, når det ikke passer",
    "wait": "Vent / forsink",
    "waitDesc": "Hold pause før næste trin",
    "stop": "Stop arbejdsgangen",
    "stopDesc": "Afslut denne kørsel her",
    "document": "Opret dokument",
    "digest": "Send hver person et overblik",
    "digestDesc": "Én e-mail til hver, med deres egne rækker",
    "text": "Send sms",
    "textDesc": "En kort sms fra en sms-skabelon"
  },
  "node": {
    "email": {
      "sub": "Skabelon · vælg en",
      "summary": "Skabelon · {template} → {to}"
    },
    "notification": {
      "sub": "Vælg hvem der skal have besked",
      "summary": "Til · {who}"
    },
    "create": {
      "sub": "Tabel · vælg en",
      "summary": "{table} · {count} værdier"
    },
    "update": {
      "sub": "Sæt en værdi",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON-payload",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "Kanal · tilføj en webhook-URL",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "Vent / forsink",
      "sub": "Pause på {duration}"
    },
    "stop": {
      "title": "Stop arbejdsgangen",
      "sub": "Afslutter kørslen"
    },
    "condition": {
      "empty": "Angiv en betingelse"
    },
    "trigger": {
      "record": "Når en post bliver {event} i {table}",
      "interval": "Hvert {minutes}. minut",
      "daily": "Dagligt kl. {time}",
      "weekly": "Ugentligt om {day} kl. {time}",
      "monthly": "Månedligt den {day}. kl. {time}",
      "sub": "Udløser · {event}",
      "figure": "Når {figure} krydser en grænse"
    },
    "document": {
      "summary": "Opretter et dokument"
    },
    "digest": {
      "summary": "{template} · {count, plural, one {# sektion} other {# sektioner}}"
    },
    "text": {
      "sub": "Skabelon · vælg en",
      "summary": "Sms · {template} → {to}"
    }
  },
  "event": {
    "created": "oprettet",
    "updated": "opdateret",
    "deleted": "slettet"
  },
  "insp": {
    "stepName": "Trinnets navn",
    "description": "Beskrivelse",
    "condition": "Betingelse",
    "lookAt": "Kig på",
    "thisRecord": "Denne post",
    "related": "Relaterede poster",
    "field": "Felt",
    "value": "Værdi",
    "countOf": "Antal af",
    "where": "hvor",
    "isThisRecords": "er lig med denne posts",
    "andWhere": "og hvor",
    "branchLabels": "Grennavne",
    "onError": "Fortsæt ved fejl",
    "onErrorBody": "Kør senere trin, selv hvis dette fejler",
    "moveUp": "Flyt op",
    "moveDown": "Flyt ned",
    "duplicate": "Dupliker",
    "delete": "Slet",
    "close": "Luk",
    "settings": "Indstillinger",
    "documentNote": "Dette trin hører til en dokumenttilknytning. Ret, hvad det opretter, og hvem det sendes til, i Administration › Dokumenttilknytninger.",
    "wordsIs": "{link}: {addOn} siger {state}",
    "wordsNot": "{link}: {addOn} siger ikke {state}",
    "wordsIn": "på lager",
    "wordsLow": "lavt",
    "wordsOut": "udsolgt",
    "wordsNote": "Et tilføjelsesprogram svarer på dette. Det er falsk, så længe tilføjelsesprogrammet er slået fra eller ikke kan svare."
  },
  "op": {
    "is": "er",
    "isNot": "er ikke",
    "contains": "indeholder",
    "gt": "er større end",
    "lt": "er mindre end",
    "isEmpty": "er tom",
    "notEmpty": "er ikke tom",
    "withinNext": "er inden for de næste",
    "withinLast": "er inden for de sidste",
    "moreThanAgo": "var for mere end … siden",
    "moreThanAhead": "er mere end … ude i fremtiden"
  },
  "unit": {
    "minutes": "{count, plural, one {minut} other {minutter}}",
    "hours": "{count, plural, one {time} other {timer}}",
    "days": "{count, plural, one {dag} other {dage}}"
  },
  "trig": {
    "title": "Udløser",
    "kind": "Hvornår",
    "record": "En post bliver {event}",
    "schedule": "Efter en tidsplan",
    "table": "Tabel",
    "changed": "Kun når denne kolonne ændrer sig",
    "anyColumn": "Enhver kolonne",
    "watch": {
      "on": "Holder også øje med rækker skrevet uden for Adminium · hvert minut · via {column}",
      "off": "Overvågning er slået fra: tabellen har hverken en “{shape}”-agtig kolonne eller en stigende nøgle, så kun skrivninger via Adminium udløser reglen",
      "deleted": "Slettede rækker kan ikke overvåges; kun sletninger via Adminium udløser reglen",
      "fromNow": "Rækker fra nu af"
    },
    "when": "Kun når",
    "every": "Hvert",
    "at": "Kl.",
    "timezone": "Tidszone",
    "forEach": "For hver post i",
    "forEachWhere": "hvor",
    "noTable": "Ingen tabel — én kørsel pr. tik",
    "once": "Én gang pr. post",
    "onceBody": "En post, der har passet før, køres ikke igen",
    "timeSaved": "Sparet tid pr. kørsel",
    "timeSavedBody": "Minutter en person ville have brugt — vises som “sparer” på reglen",
    "addCondition": "Tilføj en betingelse",
    "connection": "Forbindelse",
    "perSpell": "Igen, når den matcher på ny",
    "perSpellBody": "En post, der holder op med at matche og senere matcher igen, køres igen: én gang for hver sådan periode"
  },
  "sched": {
    "interval": "Interval",
    "daily": "Dagligt",
    "weekly": "Ugentligt",
    "monthly": "Månedligt"
  },
  "email": {
    "template": "Skabelon",
    "to": "Til",
    "toField": "Denne posts e-mail",
    "toFixed": "Adresser",
    "column": "Kolonne",
    "addresses": "Tilføj en adresse…",
    "placeholders": "Pladsholdere",
    "ph": {
      "appOwned": "Denne skabelon tilhører en app, som selv udfylder dem, når den sender. En regel udfylder kun det, der er markeret her.",
      "hint": "Hvad skabelonen læser, og hvad der udfylder hver enkelt.",
      "record": "Fra denne post",
      "rule": "Udfyldt af reglen",
      "mapped": "Udfyldt af dette trin",
      "backup": "Har sin egen reservetekst",
      "unfilled": "Ikke udfyldt",
      "fillWith": "Udfyld {token} med",
      "text": "En tekst",
      "textFor": "Tekst til {token}"
    },
    "notAddress": "{column} er ikke en adresse. Vælg en kolonne, der indeholder en.",
    "templatesOff": "{count, plural, one {# skabelon er} other {# skabeloner er}} slået fra og vises ikke.",
    "templatesOffLink": "Åbn e-mailskabeloner",
    "findColumn": "Find en kolonne…",
    "noColumn": "Ingen kolonne passer.",
    "addressColumns": "Adressekolonner",
    "thisTable": "Denne tabel · {table}",
    "fromLink": "Via {link} · {table}.{column}",
    "toStaff": "Personen på denne post"
  },
  "notif": {
    "to": "Send til",
    "roles": "Alle med en rolle",
    "users": "Bestemte personer",
    "title": "Titel",
    "body": "Besked",
    "column": "Personen på denne post",
    "columnPick": "Hvilken person",
    "columnChoose": "Vælg en kolonne…",
    "columnNone": "Denne tabel har ingen kolonne, der indeholder en medarbejder.",
    "columnEmpty": "En post uden nogen i den kolonne giver ingen besked, og kørslen siger det.",
    "urgent": "Haster",
    "urgentBody": "Gives med det samme, også i en persons stilletimer",
    "languages": "Også skrevet på {languages}: hver person får den på sit eget sprog. Ændrer du titlen eller beskeden her, bliver den skrevet på ét sprog for alle."
  },
  "rec": {
    "table": "Tabel",
    "values": "Værdier",
    "addValue": "Tilføj en værdi",
    "column": "Kolonne",
    "value": "Værdi",
    "now": "Nu",
    "fromSetting": "Fra indstillingerne: {column}",
    "dayCount": "{count, plural, one {# dag} other {# dage}}",
    "daysAfter": "{days} efter {from}",
    "remove": "Fjern denne værdi",
    "tokenHint": "Brug {token} til at hente fra posten",
    "name": "Navn på den nye række til senere trin (valgfrit)",
    "nameHint": "Et senere trin læser den som {token}"
  },
  "hook": {
    "url": "URL",
    "method": "Metode",
    "body": "Body",
    "bodyJson": "JSON (hændelse, regel, post)",
    "bodyText": "Egen tekst",
    "header": "Header",
    "headerName": "Navn",
    "headerValue": "Værdi",
    "slackUrl": "Slack-webhook-URL",
    "slackText": "Besked"
  },
  "wait": {
    "for": "Vent",
    "max": "Op til 30 dage",
    "amount": "Antal",
    "unit": "Enhed"
  },
  "modal": {
    "title": "Ny regel",
    "subtitle": "Kør arbejdsgange automatisk, når noget sker.",
    "name": "Regelnavn",
    "namePlaceholder": "f.eks. Byd nye tilmeldinger velkommen",
    "when": "Når (udløser)",
    "then": "Så (handling)",
    "enable": "Slå til med det samme",
    "enableBody": "Begynder at køre, så snart reglen er oprettet",
    "cancel": "Annuller",
    "create": "Opret regel",
    "doneTitle": "Regel oprettet",
    "doneBody": "Din regel er aktiv og kører, næste gang den udløses.",
    "savedTitle": "Regel gemt",
    "savedBody": "Færdiggør dens trin, og slå den så til.",
    "done": "Færdig",
    "trigger": {
      "recordCreated": "En post oprettes",
      "recordUpdated": "En post opdateres",
      "recordDeleted": "En post slettes",
      "schedule": "Efter en tidsplan",
      "figure": "Et tal krydser en grænse"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "Søg i tabeller…",
    "tableEmpty": "Ingen matchende tabel",
    "figure": {
      "board": "Tavle",
      "pickBoard": "Vælg en tavle",
      "card": "Tal",
      "pick": "Vælg et tal",
      "none": "Denne tavle har ingen enkelttal",
      "direction": "Retning",
      "above": "over",
      "below": "under",
      "change": "ændrer sig med %",
      "line": "Grænse"
    }
  },
  "logs": {
    "title": "Arbejdsgangslog",
    "subtitle": "Kørselshistorik for dine automatiseringer.",
    "refresh": "Opdater",
    "kpi": {
      "runsToday": "Kørsler i dag",
      "success": "Succesrate",
      "failed": "Fejlede",
      "avgDuration": "Gns. varighed"
    },
    "filter": {
      "all": "Alle",
      "success": "Lykkedes",
      "failed": "Fejlede",
      "running": "Kører"
    },
    "status": {
      "success": "Lykkedes",
      "failed": "Fejlede",
      "running": "Kører",
      "pending": "Starter {when}",
      "waiting": "Venter · fortsætter {when}",
      "skipped": "Sprunget over",
      "cancelled": "Annulleret"
    },
    "trigger": "Udløser",
    "duration": "Varighed",
    "started": "Startet",
    "trace": "Kørselsspor",
    "loadOlder": "Indlæs ældre",
    "empty": {
      "title": "Ingen kørsler endnu",
      "filtered": "Ingen “{status}”-kørsler de sidste 7 dage"
    },
    "select": "Vælg en kørsel for at se dens spor",
    "justNow": "lige nu"
  },
  "trace": {
    "trigger": "post = {label} · {summary}",
    "scheduleTick": "tik · {stamp}",
    "evaluated": "vurderet → {result}",
    "stopped": "vurderet → false · stoppet",
    "branch": "valgte “{label}”",
    "wait": "fortsætter {stamp}",
    "wouldWait": "Ville vente {duration}",
    "email": {
      "ok": "{smtp} · leveret til {to}",
      "fail": "FEJL · {reason}",
      "would": "Ville sende “{subject}” til {to}",
      "noSmtp": "SMTP er ikke sat op — Indstillinger → E-mail",
      "noRecipient": "Ingen modtager: {column} er tom",
      "unfilled": "intet udfyldte {names}"
    },
    "notif": {
      "ok": "gav besked til {count, plural, one {# person} other {# personer}}"
    },
    "create": {
      "ok": "oprettede {label}"
    },
    "update": {
      "ok": "satte {pairs}"
    },
    "write": {
      "would": "Ville sætte {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} ms",
      "fail": "{method} {path} → {status}",
      "would": "Ville {method} {url}"
    },
    "stop": "Stoppet her",
    "undone": "Fortrudt, før den kørte",
    "gone": "Posten findes ikke længere",
    "ruleOff": "Reglen blev slået fra under ventetiden",
    "skipped": "—",
    "document": {
      "ok": "bilag tegnet · {number}",
      "skipped": "intet bilag tegnet · {reason}",
      "would": "Ville tegne {kind} · {name}",
      "off": "tilknytning er slået fra · {name}"
    },
    "text": {
      "queued": "Sms sat i kø til {to}",
      "held": "Sms holdt tilbage til {to} indtil {at}: uden for sendetiderne",
      "would": "Ville sende en sms til {to}",
      "wouldHold": "Ville holde en sms tilbage til {to} indtil {at}: uden for sendetiderne",
      "notSent": "Ingen sms sendt: {reason}",
      "reason": {
        "number": "nummeret kan ikke læses",
        "cannotReceive": "dette nummer kan ikke modtage sms",
        "country": "der sendes ikke sms til dette land",
        "kind": "denne type sms kan ikke sendes herfra",
        "stopped": "denne person vil ikke have flere sms",
        "noConsent": "denne person har ikke sagt ja til sms",
        "template": "skabelonen eller en værdi i den kan ikke sendes",
        "unfilled": "en pladsholder har ingen værdi",
        "optOut": "der kan ikke angives en afmelding for denne afsender",
        "notConnected": "ingen sms-udbyder er forbundet",
        "off": "sms er slået fra på denne server",
        "limit": "dagens sms-grænse er brugt",
        "hours": "sendetiderne ville holde den tilbage for længe",
        "sample": "dette er en eksempelrække",
        "open": "en tidligere afsendelse af dette trin er stadig åben"
      }
    }
  },
  "dur": {
    "ms": "{ms} ms",
    "s": "{s} s",
    "none": "—"
  },
  "saved": {
    "h": "{h} t",
    "m": "{m} min"
  },
  "shipped": {
    "addOns": "Fra dine tilføjelser",
    "apps": "Fra dine apps",
    "partOff": "Denne del er slået fra, så dens regler kører ikke.",
    "edited": "Ændret af dig",
    "copy": "Rediger en kopi",
    "readOnly": "Denne regel fulgte med {name}. Slå den til eller fra her; rediger en kopi for at ændre, hvad den gør."
  },
  "heldBack": {
    "note": "En opdatering slog denne regel fra. Den har aldrig virket før, fordi den leder efter en tekst med understregning, procenttegn eller omvendt skråstreg. Da den blev slået fra, passede {count, plural, one {# post} other {# poster}}. Slå den til, hvis den skal starte for det, der passer."
  },
  "addOn": {
    "gone": "Tilføjelsen {name} er ikke længere installeret.",
    "goneNote": "Trinnet beholder sine indstillinger. Kommer tilføjelsen tilbage, virker trinnet igen; indtil da kan reglen ikke slås til.",
    "noRight": "Din rolle må ikke tilføje rækker for {name}, så en regel, du laver, kan ikke bruge dette trin.",
    "optional": "{label} (valgfrit)",
    "choose": "Vælg…",
    "fillWith": "Udfyld “{label}” med",
    "fromColumn": "En kolonne fra posten",
    "typedAddress": "En indtastet adresse",
    "typedNumber": "Et indtastet tal",
    "noRows": "Tilføjelsens tabel findes ikke at vælge fra.",
    "findRow": "Find en…",
    "noRow": "Intet matcher.",
    "personRecord": "Selve {record}",
    "personLink": "{link} på {record}",
    "noPerson": "Ingen kan nås fra denne post: dens tabel indeholder ingen personer, og ingen af dens links fører til en tabel med personer."
  },
  "assistant": {
    "changed": "{name} har ændret denne regel.",
    "undo": "Fortryd ændringen fra {name}",
    "addedBy": "Tilføjet af {name}"
  },
  "digest": {
    "help": "Én e-mail til hver person med kun de rækker, der er deres, og som de må læse. Den sendes på det tidspunkt, personen har valgt til overblik, ellers når reglen kører.",
    "sectionKey": "Sektionens navn (skabelonens rækkeblok nævner det)",
    "chooseTable": "Vælg en tabel…",
    "owner": "Rækker, hvor denne person er",
    "readable": "Hver række, personen når, uanset hvis den er. Beholdes som den er.",
    "conditions": "{count, plural, one {Og # betingelse mere, bevaret som den er.} other {Og # betingelser mere, bevaret som de er.}}",
    "withinYear": "Kun rækkerne fra i år efter {column}, efter virksomhedens kalender. Beholdes som den er.",
    "withinDays": "{count, plural, one {Kun rækkerne fra i dag efter {column}, efter virksomhedens kalender. Beholdes som den er.} other {Kun rækkerne fra de seneste # dage efter {column}, efter virksomhedens kalender. Beholdes som den er.}}",
    "limit": "Højst så mange rækker",
    "removeSection": "Fjern denne sektion",
    "addSection": "Tilføj en sektion",
    "sendEmpty": "Send også, når der intet er at vise",
    "sendEmptyBody": "Fra: en person uden rækker i nogen sektion får ingen e-mail",
    "readAt": "Tallene er aflæst {when}."
  },
  "appFilter": {
    "note": "Kun reglerne fra {app} vises.",
    "clear": "Vis alle regler"
  },
  "listed": {
    "summary": "de personer, der står i {table}",
    "option": "De personer, der står på denne post",
    "pick": "Står i",
    "choose": "Vælg en tabel…",
    "help": "Af de personer, der står på listen, får kun dem besked, som kan logge ind og åbne denne post. En post uden nogen på listen giver ingen besked, og kørslen siger det."
  },
  "mailClass": {
    "label": "Type mail",
    "marketing": "Marketingmail",
    "service": "Servicemail",
    "help": "Servicemail (et tilbud, en kvittering, en booking) når også frem til folk på listen „Ingen e-mails“. Marketingmail gør aldrig.",
    "why": "Hvorfor du skriver",
    "newsletter": "Nyhedsbrev",
    "surveys": "Undersøgelser",
    "subMarketing": "Marketingmail · {purpose}",
    "subService": "Servicemail",
    "recheck": "Tjekker samtykke og listen „Ingen e-mails“, igen ved afsendelse.",
    "older": "Gemt, før mails havde en type: den sendes som servicemail, indtil du vælger."
  },
  "companyFill": {
    "label": "Udfyld virksomheden",
    "desc": "Tomme oplysninger fra gratis registre",
    "title": "Udfyld virksomheden · {addOn}",
    "by": "Slå op efter",
    "byValue": "Virksomhedsnummer, ellers navn og by",
    "registers": "Registre",
    "registersOnly": "Regler bruger kun de gratis registre. Websites, betalte kilder og søgninger efter personer læses kun, når nogen trykker på Udfyld.",
    "emptyOnly": "Udfylder kun tomme felter. Intet, som en person har skrevet, ændres.",
    "budget": "Op til 50 opslag om dagen for regler i hvert register.",
    "pick": "Registre · vælg et",
    "summary": "Tomme oplysninger fra {registers}"
  },
  "text": {
    "characters": "tegn",
    "checked": "Samtykke, ingen-sms-listen, sendetiderne og dagens grænse tjekkes, når den sendes. En sms, der ikke må sendes, springes over, og kørslen fortsætter.",
    "estimate": "skøn, for en eksempelpost",
    "fillWith": "En tekst eller en kolonne fra posten",
    "noMoment": "Intet tidspunkt: send, når sendetiderne tillader det",
    "noProvider": "Tilslut først en udbyder under Sms.",
    "noTemplates": "Ingen app har installeret en sms-skabelon endnu.",
    "notAfter": "Send aldrig efter",
    "openTexts": "Åbn Sms",
    "segments": "segmenter",
    "standard": "Standard",
    "template": "Sms-skabelon",
    "to": "Kolonne med telefonnummer",
    "unicode": "Unicode"
  }
} as const;
