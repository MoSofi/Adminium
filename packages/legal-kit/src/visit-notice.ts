// SPDX-License-Identifier: MIT
/**
 * WORDS FROM THE SWITCHES (plan 89 C4): the paragraph a business adds to its
 * privacy notice for how Adminium counts visits, built from what is switched
 * on, in every language; and the visitor banner's words per group.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ AWAITING THE OWNER'S LEGAL READ (plan 89 §9, SZ-6). These words are a │
 * │ draft: nothing shows them to a visitor or an admin before that read.  │
 * │ A change after it raises {@link VISIT_WORDING_REVISION}.               │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * What the paragraph says (PL-8): who the controller is (name, address,
 * contact, data protection officer where set); each measure that is on, in
 * plain words, with its purpose, its legal basis and how long it is kept;
 * that the network address is used only for a moment (the country, the
 * repeat filter, the day's estimate of different visitors) and never stored;
 * that nothing goes to anyone else (recipients: none); the monthly totals
 * kept for good; the cookies (name, purpose, days, this site's own); how to
 * object and withdraw, and where; how Global Privacy Control and Do Not Track
 * are read; a signed-in customer's rights; the right to complain.
 *
 * The legal basis follows how the measure is asked in the strict regions
 * (the EU, the EEA, the UK and Switzerland, O1 B): asked first is consent
 * (Art. 6(1)(a) GDPR, with Art. 5(3) of the ePrivacy Directive for what is
 * read from or kept on the device); told, or not asked, is the business's
 * legitimate interest (Art. 6(1)(f)), which a visitor may object to
 * (Art. 21). A measure counted with less asking elsewhere says so.
 *
 * The words are versioned per banner group (`visitWordingDigest`): a change
 * to a group's banner words, to its measures' words, or to the lines every
 * group shares asks that group's visitors again (C3's ledger keeps each
 * version). The facts and every word make the paragraph's own version
 * (`visitNoticeVersion`), which tells the admin their copy is out of date.
 *
 * Product research, not legal advice. Pure data and functions, safe in a
 * browser: the hash is FNV-1a, not a secret's.
 */
import { localeOf, LOCALES, type InEvery, type Locale } from './locales.js';

/**
 * True until the owner's legal read of these words (plan 89 SZ-6): while it
 * is, nothing shows them to an admin or a visitor. Set false in the commit
 * that takes the read's changes.
 */
export const VISIT_WORDING_AWAITS_LEGAL_READ: boolean = true;

/** Every measure, as Adminium's tracking setting names them, in its order. */
export const VISIT_MEASURES = ['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language', 'referrer', 'measure', 'clicks', 'appScreens', 'perVisitor', 'customer'] as const;
export type VisitMeasure = (typeof VISIT_MEASURES)[number];

/** The banner's groups. */
export const VISIT_GROUPS = ['measure', 'remember', 'link'] as const;
export type VisitGroup = (typeof VISIT_GROUPS)[number];

/** The group a visitor answers for each measure; totals belong to none. */
export const VISIT_MEASURE_GROUP: Readonly<Record<VisitMeasure, VisitGroup | null>> = {
  views: null,
  visitors: null,
  source: null,
  campaign: null,
  country: null,
  device: null,
  language: null,
  referrer: 'measure',
  measure: 'measure',
  clicks: 'measure',
  appScreens: 'measure',
  perVisitor: 'remember',
  customer: 'link',
};

/** How a measure is asked: not at all, told and allowed to say no, or asked first. */
export type VisitAsking = 'none' | 'notice' | 'yes';

/**
 * This package's own revision of each group's words, raised by hand when the
 * words change in a way the digest cannot see (a meaning kept in other words
 * is still a change a lawyer may want asked again).
 */
export const VISIT_WORDING_REVISION: Readonly<Record<VisitGroup, number>> = { measure: 1, remember: 1, link: 1 };

/** One measure as the paragraph tells it. */
export interface VisitNoticeMeasure {
  id: VisitMeasure;
  /** How visitors in the strict regions are asked. */
  asking: VisitAsking;
  /** Asked less somewhere else (outside the strict regions). */
  lowered?: boolean | undefined;
  months: number;
}

/** What the paragraph is built from. */
export interface VisitNoticeFacts {
  controller: {
    name: string;
    address?: string | null | undefined;
    contact?: string | null | undefined;
    dpo?: string | null | undefined;
  };
  /** The measures on anywhere. One not listed is not on. */
  measures: readonly VisitNoticeMeasure[];
  /** Global Privacy Control and Do Not Track read as a "no" to everything beyond plain counts. */
  honoursGpc: boolean;
  /** The cookies' names as the site sets them, and their days. */
  cookies: { choice: string; visitor: string; days: number };
}

export interface VisitMeasureWords {
  name: string;
  what: string;
}

export interface VisitNoticeWords {
  heading: string;
  controller: string;
  address: string;
  contact: string;
  dpo: string;
  software: string;
  listIntro: string;
  measures: Record<VisitMeasure, VisitMeasureWords>;
  basisInterest: string;
  basisNotice: string;
  basisConsent: string;
  lowered: string;
  kept: string;
  transient: string;
  totals: string;
  cookiesIntro: string;
  cookieChoice: string;
  cookieVisitor: string;
  object: string;
  gpcOn: string;
  gpcOff: string;
  customer: string;
  complain: string;
}

export interface VisitBannerGroupWords {
  name: string;
  text: string;
  /** What a yes to the group lets us do, as one item of {@link VisitBannerWords.withYes}'s list. */
  doing: string;
}

export interface VisitBannerWords {
  title: string;
  text: string;
  acceptAll: string;
  rejectAll: string;
  choose: string;
  save: string;
  groups: Record<VisitGroup, VisitBannerGroupWords>;
  /** The footer link at every page where anything beyond plain counts is on, or where the browser holds an answer. */
  footerLink: string;
  optOut: string;
  deleteHistory: string;
  /** The first layer's first sentence: what is counted with no question asked. */
  lead: string;
  /** `{list}`: what a yes lets us do, from the groups asked about at this place ({@link VisitBannerGroupWords.doing}). */
  withYes: string;
  /** The Choose sheet: its title, the line under it, and the line under its groups. */
  sheetTitle: string;
  sheetText: string;
  sheetFoot: string;
  close: string;
  /** The "Visit counting" panel at the foot of the page. */
  panelText: string;
  yes: string;
  /** `{date}`: the day the yes was given. */
  yesSince: string;
  no: string;
  panelHelp: string;
  change: string;
  /** The footer line where a measure only tells the visitor and lets them say no: "We measure visits · How · Say no". */
  noticeLine: string;
  how: string;
  sayNo: string;
  /** Said in a polite status line after an answer is kept, after "Don't measure my visits", and after a deletion. */
  saved: string;
  optedOut: string;
  deleted: string;
  failed: string;
  privacyNotice: string;
}

export const VISIT_NOTICE_WORDS: InEvery<VisitNoticeWords> = {
  'en-US': {
    heading: 'Counting visits',
    controller: '{name} is responsible for counting visits to this site (the controller).',
    address: 'Address: {address}.',
    contact: 'Contact: {contact}.',
    dpo: 'Data protection officer: {dpo}.',
    software: 'We count visits with Adminium, software that runs on our own server: nothing is sent to anyone else, and there are no other recipients.',
    listIntro: 'What we count, so that we know how the site is used and can improve it:',
    measures: {
      views: { name: 'Page views', what: 'how often each page is opened, as a count per page and day; nothing about you is kept with it' },
      visitors: { name: 'Different visitors', what: 'an estimate of how many different visitors came each day, made from your network address and browser for that day only' },
      source: { name: 'Where visits came from', what: 'the website or search engine a visit came from, as a total per day' },
      campaign: { name: 'Campaigns', what: 'the campaign named in the link you followed (its utm tags), as a total per day' },
      country: { name: 'Countries', what: 'the country your network address belongs to, as a total per day' },
      device: { name: 'Devices', what: 'the kind of device, browser and system your browser names, as totals per day' },
      language: { name: 'Languages', what: 'the language your browser asks for, as a total per day' },
      referrer: { name: 'Referring pages', what: 'the full address of the page that linked here, as a total per day' },
      measure: { name: 'Screen and reading', what: 'your screen\'s width, the time spent on a page and how far you scrolled, measured by a small script, as totals' },
      clicks: { name: 'Clicks', what: 'which links and buttons are clicked, measured by a small script, as totals' },
      appScreens: { name: 'App screens', what: 'which screens of our app are opened, as totals' },
      perVisitor: { name: 'Remembering your visits', what: 'which of our pages you saw, remembered between visits with a cookie; if you then send us a form, it is kept with your message' },
      customer: { name: 'What you looked at, signed in', what: 'while you are signed in as a customer, the entries you looked at, kept with your account' },
    },
    basisInterest: 'Legal basis: our legitimate interest in knowing how the site is used (Art. 6(1)(f) GDPR); you may object.',
    basisNotice: 'Legal basis: our legitimate interest in knowing how the site is used (Art. 6(1)(f) GDPR); we tell you on the page, and you may say no.',
    basisConsent: 'Legal basis: your consent (Art. 6(1)(a) GDPR; for what is read from or kept on your device, Art. 5(3) of the ePrivacy Directive, in Germany § 25(1) TDDDG). Only after you say yes.',
    lowered: 'Outside the EU, the EEA, the United Kingdom and Switzerland this may be counted without asking first; you may still say no.',
    kept: 'Kept for {months} months.',
    transient: 'Your network address is used only for a moment: to find your country, so that a reload is not counted twice, and for the day\'s estimate of different visitors, which lives in memory for one day under a key that changes daily. It is never stored.',
    totals: 'Monthly totals (views per page and month, with nothing about any visitor) are kept for good.',
    cookiesIntro: 'Cookies (set by this site only, never by anyone else):',
    cookieChoice: '{name}: what you chose about visit counting; {days} days.',
    cookieVisitor: '{name}: remembers your visits, only after you said yes; {days} days.',
    object: 'You may object to counting at any time, and withdraw a yes as easily as you gave it: use "Visit counting" at the foot of every page.',
    gpcOn: 'If your browser sends Global Privacy Control or Do Not Track, we read it as a no to everything beyond plain counts, unless you said yes yourself.',
    gpcOff: 'We do not read Global Privacy Control or Do Not Track; use "Visit counting" instead.',
    customer: 'As a signed-in customer you may ask to see what was kept of you, have it deleted, or take your yes back; a no deletes what was kept.',
    complain: 'You have the right to complain to a data protection supervisory authority, in particular in the country where you live or work.',
  },
  'de-DE': {
    heading: 'Zählen von Besuchen',
    controller: '{name} ist für das Zählen der Besuche dieser Website verantwortlich (Verantwortlicher).',
    address: 'Anschrift: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Datenschutzbeauftragte(r): {dpo}.',
    software: 'Wir zählen Besuche mit Adminium, einer Software auf unserem eigenen Server: Es wird nichts an Dritte übermittelt, es gibt keine weiteren Empfänger.',
    listIntro: 'Was wir zählen, damit wir wissen, wie die Website genutzt wird, und sie verbessern können:',
    measures: {
      views: { name: 'Seitenaufrufe', what: 'wie oft jede Seite geöffnet wird, als Zahl pro Seite und Tag; nichts über Sie wird damit gespeichert' },
      visitors: { name: 'Verschiedene Besucher', what: 'eine Schätzung, wie viele verschiedene Besucher an einem Tag kamen, gebildet aus Ihrer Netzwerkadresse und Ihrem Browser nur für diesen Tag' },
      source: { name: 'Herkunft der Besuche', what: 'die Website oder Suchmaschine, von der ein Besuch kam, als Summe pro Tag' },
      campaign: { name: 'Kampagnen', what: 'die Kampagne, die der Link nennt, dem Sie gefolgt sind (seine utm-Angaben), als Summe pro Tag' },
      country: { name: 'Länder', what: 'das Land, zu dem Ihre Netzwerkadresse gehört, als Summe pro Tag' },
      device: { name: 'Geräte', what: 'die Art des Geräts, den Browser und das System, die Ihr Browser nennt, als Summen pro Tag' },
      language: { name: 'Sprachen', what: 'die Sprache, die Ihr Browser anfragt, als Summe pro Tag' },
      referrer: { name: 'Verweisende Seiten', what: 'die vollständige Adresse der Seite, die hierher verlinkt hat, als Summe pro Tag' },
      measure: { name: 'Bildschirm und Lesen', what: 'die Breite Ihres Bildschirms, die Zeit auf einer Seite und wie weit Sie gescrollt haben, gemessen von einem kleinen Skript, als Summen' },
      clicks: { name: 'Klicks', what: 'welche Links und Schaltflächen angeklickt werden, gemessen von einem kleinen Skript, als Summen' },
      appScreens: { name: 'App-Ansichten', what: 'welche Ansichten unserer App geöffnet werden, als Summen' },
      perVisitor: { name: 'Ihre Besuche merken', what: 'welche unserer Seiten Sie gesehen haben, über Besuche hinweg mit einem Cookie gemerkt; senden Sie uns danach ein Formular, wird es mit Ihrer Nachricht gespeichert' },
      customer: { name: 'Was Sie angemeldet angesehen haben', what: 'solange Sie als Kunde angemeldet sind, die Einträge, die Sie angesehen haben, bei Ihrem Konto gespeichert' },
    },
    basisInterest: 'Rechtsgrundlage: unser berechtigtes Interesse zu wissen, wie die Website genutzt wird (Art. 6 Abs. 1 lit. f DSGVO); Sie können widersprechen.',
    basisNotice: 'Rechtsgrundlage: unser berechtigtes Interesse zu wissen, wie die Website genutzt wird (Art. 6 Abs. 1 lit. f DSGVO); wir sagen es Ihnen auf der Seite, und Sie können Nein sagen.',
    basisConsent: 'Rechtsgrundlage: Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO; für das, was auf Ihrem Gerät gelesen oder gespeichert wird, § 25 Abs. 1 TDDDG bzw. Art. 5 Abs. 3 der ePrivacy-Richtlinie). Erst nachdem Sie Ja gesagt haben.',
    lowered: 'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz kann dies ohne vorherige Frage gezählt werden; Sie können trotzdem Nein sagen.',
    kept: 'Gespeichert für {months} Monate.',
    transient: 'Ihre Netzwerkadresse wird nur kurz verwendet: um Ihr Land zu bestimmen, damit ein Neuladen nicht doppelt zählt, und für die Tagesschätzung verschiedener Besucher, die einen Tag lang im Arbeitsspeicher unter einem täglich wechselnden Schlüssel liegt. Sie wird nie gespeichert.',
    totals: 'Monatssummen (Aufrufe pro Seite und Monat, ohne Angaben zu einzelnen Besuchern) werden dauerhaft aufbewahrt.',
    cookiesIntro: 'Cookies (nur von dieser Website gesetzt, nie von Dritten):',
    cookieChoice: '{name}: was Sie zum Zählen von Besuchen gewählt haben; {days} Tage.',
    cookieVisitor: '{name}: merkt sich Ihre Besuche, nur nachdem Sie Ja gesagt haben; {days} Tage.',
    object: 'Sie können dem Zählen jederzeit widersprechen und ein Ja so einfach zurücknehmen, wie Sie es gegeben haben: über „Zählen von Besuchen“ am Fuß jeder Seite.',
    gpcOn: 'Sendet Ihr Browser Global Privacy Control oder Do Not Track, lesen wir das als Nein zu allem über reine Zählungen hinaus, es sei denn, Sie haben selbst Ja gesagt.',
    gpcOff: 'Wir lesen Global Privacy Control und Do Not Track nicht; nutzen Sie stattdessen „Zählen von Besuchen“.',
    customer: 'Als angemeldeter Kunde können Sie verlangen, das über Sie Gespeicherte zu sehen, es löschen zu lassen oder Ihr Ja zurückzunehmen; ein Nein löscht das Gespeicherte.',
    complain: 'Sie haben das Recht, sich bei einer Datenschutzaufsichtsbehörde zu beschweren, insbesondere in dem Land, in dem Sie leben oder arbeiten.',
  },
  'fr-FR': {
    heading: 'Comptage des visites',
    controller: '{name} est responsable du comptage des visites de ce site (le responsable du traitement).',
    address: 'Adresse : {address}.',
    contact: 'Contact : {contact}.',
    dpo: 'Délégué à la protection des données : {dpo}.',
    software: 'Nous comptons les visites avec Adminium, un logiciel qui fonctionne sur notre propre serveur : rien n’est transmis à quiconque, il n’y a pas d’autres destinataires.',
    listIntro: 'Ce que nous comptons, pour savoir comment le site est utilisé et l’améliorer :',
    measures: {
      views: { name: 'Pages vues', what: 'combien de fois chaque page est ouverte, en nombre par page et par jour ; rien sur vous n’est conservé avec' },
      visitors: { name: 'Visiteurs différents', what: 'une estimation du nombre de visiteurs différents de chaque jour, faite à partir de votre adresse réseau et de votre navigateur pour ce jour seulement' },
      source: { name: 'Provenance des visites', what: 'le site ou le moteur de recherche d’où vient une visite, en total par jour' },
      campaign: { name: 'Campagnes', what: 'la campagne nommée dans le lien que vous avez suivi (ses balises utm), en total par jour' },
      country: { name: 'Pays', what: 'le pays auquel appartient votre adresse réseau, en total par jour' },
      device: { name: 'Appareils', what: 'le type d’appareil, le navigateur et le système que nomme votre navigateur, en totaux par jour' },
      language: { name: 'Langues', what: 'la langue que demande votre navigateur, en total par jour' },
      referrer: { name: 'Pages de provenance', what: 'l’adresse complète de la page qui a mené ici, en total par jour' },
      measure: { name: 'Écran et lecture', what: 'la largeur de votre écran, le temps passé sur une page et jusqu’où vous avez défilé, mesurés par un petit script, en totaux' },
      clicks: { name: 'Clics', what: 'quels liens et boutons sont cliqués, mesurés par un petit script, en totaux' },
      appScreens: { name: 'Écrans de l’application', what: 'quels écrans de notre application sont ouverts, en totaux' },
      perVisitor: { name: 'Mémoriser vos visites', what: 'les pages que vous avez vues, mémorisées d’une visite à l’autre avec un cookie ; si vous nous envoyez ensuite un formulaire, elles sont conservées avec votre message' },
      customer: { name: 'Ce que vous avez consulté, connecté', what: 'tant que vous êtes connecté comme client, les fiches que vous avez consultées, conservées avec votre compte' },
    },
    basisInterest: 'Base légale : notre intérêt légitime à savoir comment le site est utilisé (art. 6, par. 1, point f) du RGPD) ; vous pouvez vous y opposer.',
    basisNotice: 'Base légale : notre intérêt légitime à savoir comment le site est utilisé (art. 6, par. 1, point f) du RGPD) ; nous vous le disons sur la page et vous pouvez refuser.',
    basisConsent: 'Base légale : votre consentement (art. 6, par. 1, point a) du RGPD ; pour ce qui est lu ou conservé sur votre appareil, art. 5, par. 3, de la directive ePrivacy, en France art. 82 de la loi Informatique et Libertés). Seulement après votre accord.',
    lowered: 'Hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse, cela peut être compté sans demander d’abord ; vous pouvez toujours refuser.',
    kept: 'Conservé {months} mois.',
    transient: 'Votre adresse réseau n’est utilisée qu’un instant : pour trouver votre pays, pour qu’un rechargement ne compte pas deux fois, et pour l’estimation du jour des visiteurs différents, gardée en mémoire un jour sous une clé qui change chaque jour. Elle n’est jamais enregistrée.',
    totals: 'Les totaux mensuels (pages vues par page et par mois, sans rien sur aucun visiteur) sont conservés sans limite.',
    cookiesIntro: 'Cookies (déposés par ce site seulement, jamais par un tiers) :',
    cookieChoice: '{name} : ce que vous avez choisi pour le comptage des visites ; {days} jours.',
    cookieVisitor: '{name} : mémorise vos visites, seulement après votre accord ; {days} jours.',
    object: 'Vous pouvez vous opposer au comptage à tout moment, et retirer un accord aussi facilement que vous l’avez donné : avec « Comptage des visites » en bas de chaque page.',
    gpcOn: 'Si votre navigateur envoie Global Privacy Control ou Do Not Track, nous le lisons comme un refus de tout ce qui va au-delà des simples comptes, sauf si vous avez accepté vous-même.',
    gpcOff: 'Nous ne lisons ni Global Privacy Control ni Do Not Track ; utilisez plutôt « Comptage des visites ».',
    customer: 'En tant que client connecté, vous pouvez demander à voir ce qui a été conservé sur vous, le faire effacer ou retirer votre accord ; un refus efface ce qui a été conservé.',
    complain: 'Vous avez le droit d’introduire une réclamation auprès d’une autorité de contrôle de la protection des données, notamment dans le pays où vous vivez ou travaillez.',
  },
  'da-DK': {
    heading: 'Optælling af besøg',
    controller: '{name} er ansvarlig for optællingen af besøg på dette websted (den dataansvarlige).',
    address: 'Adresse: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Databeskyttelsesrådgiver: {dpo}.',
    software: 'Vi tæller besøg med Adminium, software der kører på vores egen server: intet sendes videre til andre, og der er ingen andre modtagere.',
    listIntro: 'Det vi tæller, så vi ved, hvordan webstedet bruges, og kan forbedre det:',
    measures: {
      views: { name: 'Sidevisninger', what: 'hvor ofte hver side åbnes, som et tal pr. side og dag; intet om dig gemmes sammen med det' },
      visitors: { name: 'Forskellige besøgende', what: 'et skøn over, hvor mange forskellige besøgende der kom hver dag, lavet ud fra din netværksadresse og browser for den dag alene' },
      source: { name: 'Hvor besøg kom fra', what: 'det websted eller den søgemaskine, et besøg kom fra, som en sum pr. dag' },
      campaign: { name: 'Kampagner', what: 'kampagnen, som linket du fulgte, nævner (dets utm-mærker), som en sum pr. dag' },
      country: { name: 'Lande', what: 'det land, din netværksadresse hører til, som en sum pr. dag' },
      device: { name: 'Enheder', what: 'den slags enhed, browser og system, din browser oplyser, som summer pr. dag' },
      language: { name: 'Sprog', what: 'det sprog, din browser beder om, som en sum pr. dag' },
      referrer: { name: 'Henvisende sider', what: 'den fulde adresse på siden, der linkede hertil, som en sum pr. dag' },
      measure: { name: 'Skærm og læsning', what: 'din skærms bredde, tiden på en side og hvor langt du rullede, målt af et lille script, som summer' },
      clicks: { name: 'Klik', what: 'hvilke links og knapper der klikkes på, målt af et lille script, som summer' },
      appScreens: { name: 'App-skærme', what: 'hvilke skærme i vores app der åbnes, som summer' },
      perVisitor: { name: 'Huske dine besøg', what: 'hvilke af vores sider du så, husket mellem besøg med en cookie; sender du os derefter en formular, gemmes det med din besked' },
      customer: { name: 'Det du så, logget ind', what: 'mens du er logget ind som kunde, de poster du så, gemt med din konto' },
    },
    basisInterest: 'Retsgrundlag: vores legitime interesse i at vide, hvordan webstedet bruges (art. 6, stk. 1, litra f, i GDPR); du kan gøre indsigelse.',
    basisNotice: 'Retsgrundlag: vores legitime interesse i at vide, hvordan webstedet bruges (art. 6, stk. 1, litra f, i GDPR); vi fortæller det på siden, og du kan sige nej.',
    basisConsent: 'Retsgrundlag: dit samtykke (art. 6, stk. 1, litra a, i GDPR; for det, der læses fra eller gemmes på din enhed, art. 5, stk. 3, i e-databeskyttelsesdirektivet, i Danmark cookiebekendtgørelsen). Først når du har sagt ja.',
    lowered: 'Uden for EU, EØS, Storbritannien og Schweiz kan dette tælles uden at spørge først; du kan stadig sige nej.',
    kept: 'Gemmes i {months} måneder.',
    transient: 'Din netværksadresse bruges kun et øjeblik: til at finde dit land, så en genindlæsning ikke tælles to gange, og til dagens skøn over forskellige besøgende, som ligger i hukommelsen en dag under en nøgle, der skifter dagligt. Den gemmes aldrig.',
    totals: 'Månedlige summer (visninger pr. side og måned, uden noget om nogen besøgende) gemmes for altid.',
    cookiesIntro: 'Cookies (sat af dette websted alene, aldrig af andre):',
    cookieChoice: '{name}: hvad du valgte om optælling af besøg; {days} dage.',
    cookieVisitor: '{name}: husker dine besøg, kun når du har sagt ja; {days} dage.',
    object: 'Du kan når som helst gøre indsigelse mod optællingen og trække et ja tilbage lige så let, som du gav det: brug "Optælling af besøg" nederst på hver side.',
    gpcOn: 'Sender din browser Global Privacy Control eller Do Not Track, læser vi det som et nej til alt ud over rene optællinger, medmindre du selv har sagt ja.',
    gpcOff: 'Vi læser ikke Global Privacy Control eller Do Not Track; brug i stedet "Optælling af besøg".',
    customer: 'Som logget ind kunde kan du bede om at se, hvad der er gemt om dig, få det slettet eller trække dit ja tilbage; et nej sletter det gemte.',
    complain: 'Du har ret til at klage til en tilsynsmyndighed for databeskyttelse, især i det land, hvor du bor eller arbejder.',
  },
  'cs-CZ': {
    heading: 'Počítání návštěv',
    controller: 'Za počítání návštěv tohoto webu odpovídá {name} (správce).',
    address: 'Adresa: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Pověřenec pro ochranu osobních údajů: {dpo}.',
    software: 'Návštěvy počítáme pomocí Adminium, softwaru na našem vlastním serveru: nic se nikomu dalšímu neposílá a žádní další příjemci nejsou.',
    listIntro: 'Co počítáme, abychom věděli, jak se web používá, a mohli ho zlepšovat:',
    measures: {
      views: { name: 'Zobrazení stránek', what: 'jak často se která stránka otevře, jako počet za stránku a den; nic o vás se s tím neukládá' },
      visitors: { name: 'Různí návštěvníci', what: 'odhad, kolik různých návštěvníků přišlo každý den, vytvořený z vaší síťové adresy a prohlížeče jen pro ten den' },
      source: { name: 'Odkud návštěvy přišly', what: 'web nebo vyhledávač, odkud návštěva přišla, jako součet za den' },
      campaign: { name: 'Kampaně', what: 'kampaň uvedená v odkazu, který jste otevřeli (jeho značky utm), jako součet za den' },
      country: { name: 'Země', what: 'země, ke které patří vaše síťová adresa, jako součet za den' },
      device: { name: 'Zařízení', what: 'druh zařízení, prohlížeč a systém, které váš prohlížeč uvádí, jako součty za den' },
      language: { name: 'Jazyky', what: 'jazyk, který váš prohlížeč požaduje, jako součet za den' },
      referrer: { name: 'Odkazující stránky', what: 'úplná adresa stránky, která sem odkázala, jako součet za den' },
      measure: { name: 'Obrazovka a čtení', what: 'šířka vaší obrazovky, čas na stránce a jak daleko jste posunuli, měřené malým skriptem, jako součty' },
      clicks: { name: 'Kliknutí', what: 'na které odkazy a tlačítka se kliká, měřené malým skriptem, jako součty' },
      appScreens: { name: 'Obrazovky aplikace', what: 'které obrazovky naší aplikace se otevírají, jako součty' },
      perVisitor: { name: 'Pamatování vašich návštěv', what: 'které naše stránky jste viděli, zapamatované mezi návštěvami pomocí cookie; pošlete-li nám pak formulář, uloží se s vaší zprávou' },
      customer: { name: 'Co jste si prohlédli přihlášeni', what: 'dokud jste přihlášeni jako zákazník, záznamy, které jste si prohlédli, uložené u vašeho účtu' },
    },
    basisInterest: 'Právní základ: náš oprávněný zájem vědět, jak se web používá (čl. 6 odst. 1 písm. f) GDPR); můžete vznést námitku.',
    basisNotice: 'Právní základ: náš oprávněný zájem vědět, jak se web používá (čl. 6 odst. 1 písm. f) GDPR); řekneme vám to na stránce a můžete odmítnout.',
    basisConsent: 'Právní základ: váš souhlas (čl. 6 odst. 1 písm. a) GDPR; pro to, co se čte z vašeho zařízení nebo na něm ukládá, čl. 5 odst. 3 směrnice o soukromí a elektronických komunikacích, v Česku § 89 zákona o elektronických komunikacích). Až když řeknete ano.',
    lowered: 'Mimo EU, EHP, Spojené království a Švýcarsko se to může počítat bez předchozího dotazu; i tak můžete odmítnout.',
    kept: 'Uchovává se {months} měsíců.',
    transient: 'Vaše síťová adresa se použije jen na okamžik: ke zjištění vaší země, aby se opětovné načtení nepočítalo dvakrát, a pro denní odhad různých návštěvníků, který je jeden den v paměti pod klíčem měněným každý den. Nikdy se neukládá.',
    totals: 'Měsíční součty (zobrazení za stránku a měsíc, bez čehokoli o kterémkoli návštěvníkovi) se uchovávají trvale.',
    cookiesIntro: 'Cookies (nastavuje jen tento web, nikdy nikdo jiný):',
    cookieChoice: '{name}: co jste zvolili k počítání návštěv; {days} dní.',
    cookieVisitor: '{name}: pamatuje si vaše návštěvy, jen když jste řekli ano; {days} dní.',
    object: 'Proti počítání můžete kdykoli vznést námitku a souhlas odvolat stejně snadno, jako jste ho dali: přes „Počítání návštěv“ v patičce každé stránky.',
    gpcOn: 'Pokud váš prohlížeč posílá Global Privacy Control nebo Do Not Track, bereme to jako ne ke všemu nad rámec prostých počtů, pokud jste sami neřekli ano.',
    gpcOff: 'Global Privacy Control ani Do Not Track nečteme; použijte místo toho „Počítání návštěv“.',
    customer: 'Jako přihlášený zákazník můžete požádat o nahlédnutí do toho, co se o vás uložilo, o jeho výmaz nebo odvolat svůj souhlas; ne uložené smaže.',
    complain: 'Máte právo podat stížnost u dozorového úřadu pro ochranu osobních údajů, zejména v zemi, kde žijete nebo pracujete.',
  },
  'ar-EG': {
    heading: 'إحصاء الزيارات',
    controller: '{name} مسؤول عن إحصاء زيارات هذا الموقع (المتحكم في البيانات).',
    address: 'العنوان: {address}.',
    contact: 'التواصل: {contact}.',
    dpo: 'مسؤول حماية البيانات: {dpo}.',
    software: 'نحصي الزيارات باستخدام Adminium، وهو برنامج يعمل على خادمنا الخاص: لا يُرسل شيء إلى أي جهة أخرى، ولا يوجد مستلمون آخرون.',
    listIntro: 'ما نحصيه لنعرف كيف يُستخدم الموقع ونحسّنه:',
    measures: {
      views: { name: 'مشاهدات الصفحات', what: 'عدد مرات فتح كل صفحة، كرقم لكل صفحة ويوم؛ لا يُحفظ معه أي شيء عنك' },
      visitors: { name: 'الزوار المختلفون', what: 'تقدير لعدد الزوار المختلفين في كل يوم، يُحسب من عنوان شبكتك ومتصفحك لذلك اليوم فقط' },
      source: { name: 'مصدر الزيارات', what: 'الموقع أو محرك البحث الذي جاءت منه الزيارة، كمجموع يومي' },
      campaign: { name: 'الحملات', what: 'الحملة المذكورة في الرابط الذي اتبعته (وسوم utm)، كمجموع يومي' },
      country: { name: 'الدول', what: 'الدولة التي ينتمي إليها عنوان شبكتك، كمجموع يومي' },
      device: { name: 'الأجهزة', what: 'نوع الجهاز والمتصفح والنظام كما يذكرها متصفحك، كمجاميع يومية' },
      language: { name: 'اللغات', what: 'اللغة التي يطلبها متصفحك، كمجموع يومي' },
      referrer: { name: 'الصفحات المحيلة', what: 'العنوان الكامل للصفحة التي أحالت إلى هنا، كمجموع يومي' },
      measure: { name: 'الشاشة والقراءة', what: 'عرض شاشتك والوقت على الصفحة ومدى التمرير، تقيسها شيفرة صغيرة، كمجاميع' },
      clicks: { name: 'النقرات', what: 'الروابط والأزرار التي يُنقر عليها، تقيسها شيفرة صغيرة، كمجاميع' },
      appScreens: { name: 'شاشات التطبيق', what: 'شاشات تطبيقنا التي تُفتح، كمجاميع' },
      perVisitor: { name: 'تذكّر زياراتك', what: 'صفحاتنا التي شاهدتها، تُتذكّر بين الزيارات بملف تعريف ارتباط؛ وإذا أرسلت إلينا نموذجًا بعد ذلك تُحفظ مع رسالتك' },
      customer: { name: 'ما شاهدته أثناء تسجيل الدخول', what: 'أثناء تسجيل دخولك كعميل، السجلات التي شاهدتها، محفوظة مع حسابك' },
    },
    basisInterest: 'الأساس القانوني: مصلحتنا المشروعة في معرفة كيفية استخدام الموقع (المادة 6(1)(و) من اللائحة العامة لحماية البيانات)؛ ويحق لك الاعتراض.',
    basisNotice: 'الأساس القانوني: مصلحتنا المشروعة في معرفة كيفية استخدام الموقع (المادة 6(1)(و) من اللائحة العامة لحماية البيانات)؛ نخبرك بذلك في الصفحة ويمكنك الرفض.',
    basisConsent: 'الأساس القانوني: موافقتك (المادة 6(1)(أ) من اللائحة العامة لحماية البيانات؛ ولما يُقرأ من جهازك أو يُحفظ عليه، المادة 5(3) من توجيه الخصوصية الإلكترونية). فقط بعد أن توافق.',
    lowered: 'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا قد يُحصى ذلك دون سؤالك أولًا؛ ويبقى بإمكانك الرفض.',
    kept: 'يُحفظ لمدة {months} شهرًا.',
    transient: 'يُستخدم عنوان شبكتك للحظة فقط: لمعرفة دولتك، ولكي لا تُحسب إعادة تحميل الصفحة مرتين، ولتقدير اليوم لعدد الزوار المختلفين الذي يبقى في الذاكرة يومًا واحدًا تحت مفتاح يتغير يوميًا. ولا يُخزَّن أبدًا.',
    totals: 'تُحفظ المجاميع الشهرية (المشاهدات لكل صفحة وشهر، دون أي شيء عن أي زائر) دائمًا.',
    cookiesIntro: 'ملفات تعريف الارتباط (يضعها هذا الموقع وحده، ولا تضعها أي جهة أخرى):',
    cookieChoice: '{name}: ما اخترته بشأن إحصاء الزيارات؛ {days} يومًا.',
    cookieVisitor: '{name}: يتذكر زياراتك، فقط بعد موافقتك؛ {days} يومًا.',
    object: 'يمكنك الاعتراض على الإحصاء في أي وقت، وسحب موافقتك بالسهولة نفسها التي أعطيتها بها: من خلال «إحصاء الزيارات» أسفل كل صفحة.',
    gpcOn: 'إذا أرسل متصفحك إشارة Global Privacy Control أو Do Not Track، نعتبرها رفضًا لكل ما يتجاوز الإحصاء المجرد، ما لم توافق بنفسك.',
    gpcOff: 'لا نقرأ إشارتي Global Privacy Control أو Do Not Track؛ استخدم «إحصاء الزيارات» بدلًا من ذلك.',
    customer: 'بصفتك عميلًا مسجّل الدخول يمكنك طلب الاطلاع على ما حُفظ عنك أو حذفه أو سحب موافقتك؛ والرفض يحذف ما حُفظ.',
    complain: 'يحق لك تقديم شكوى إلى سلطة رقابية لحماية البيانات، ولا سيما في البلد الذي تعيش أو تعمل فيه.',
  },
  'zh-CN': {
    heading: '访问统计',
    controller: '{name} 负责本网站的访问统计（数据控制者）。',
    address: '地址：{address}。',
    contact: '联系方式：{contact}。',
    dpo: '数据保护官：{dpo}。',
    software: '我们使用运行在自己服务器上的软件 Adminium 统计访问：不会向任何其他方发送任何内容，没有其他接收方。',
    listIntro: '为了解网站的使用情况并加以改进，我们统计以下内容：',
    measures: {
      views: { name: '页面浏览量', what: '每个页面被打开的次数，按页面和日期计数；不保存任何关于您的信息' },
      visitors: { name: '不同访客', what: '每天不同访客数量的估计，仅在当天根据您的网络地址和浏览器得出' },
      source: { name: '访问来源', what: '访问来自的网站或搜索引擎，按日汇总' },
      campaign: { name: '推广活动', what: '您所点击链接中注明的推广活动（其 utm 标记），按日汇总' },
      country: { name: '国家/地区', what: '您的网络地址所属的国家/地区，按日汇总' },
      device: { name: '设备', what: '您的浏览器所报告的设备类型、浏览器和系统，按日汇总' },
      language: { name: '语言', what: '您的浏览器所请求的语言，按日汇总' },
      referrer: { name: '来源页面', what: '链接到本站的页面的完整地址，按日汇总' },
      measure: { name: '屏幕与阅读', what: '您的屏幕宽度、页面停留时间和滚动深度，由一小段脚本测量，作为汇总' },
      clicks: { name: '点击', what: '哪些链接和按钮被点击，由一小段脚本测量，作为汇总' },
      appScreens: { name: '应用界面', what: '我们应用中哪些界面被打开，作为汇总' },
      perVisitor: { name: '记住您的访问', what: '您看过我们的哪些页面，通过 Cookie 在多次访问之间记住；如果您之后向我们提交表单，这些信息会与您的留言一起保存' },
      customer: { name: '您登录后查看的内容', what: '您以客户身份登录期间查看过的条目，保存在您的账户中' },
    },
    basisInterest: '法律依据：我们了解网站使用情况的正当利益（GDPR 第 6 条第 1 款 (f) 项）；您可以提出反对。',
    basisNotice: '法律依据：我们了解网站使用情况的正当利益（GDPR 第 6 条第 1 款 (f) 项）；我们会在页面上告知您，您可以拒绝。',
    basisConsent: '法律依据：您的同意（GDPR 第 6 条第 1 款 (a) 项；对于从您的设备读取或在其上保存的内容，适用《电子隐私指令》第 5 条第 3 款）。仅在您同意之后。',
    lowered: '在欧盟、欧洲经济区、英国和瑞士以外，此项可能未经事先询问即被统计；您仍可拒绝。',
    kept: '保存 {months} 个月。',
    transient: '您的网络地址只会被短暂使用：用于确定您所在的国家/地区、避免重复统计刷新，以及当天的不同访客估计，该估计在内存中保留一天，使用每天更换的密钥。它从不被存储。',
    totals: '月度汇总（每个页面每月的浏览量，不含任何访客的信息）将永久保存。',
    cookiesIntro: 'Cookie（仅由本网站设置，绝不由其他方设置）：',
    cookieChoice: '{name}：您对访问统计所做的选择；{days} 天。',
    cookieVisitor: '{name}：仅在您同意后记住您的访问；{days} 天。',
    object: '您可以随时反对统计，并以与给予同意同样简便的方式撤回同意：使用每个页面底部的“访问统计”。',
    gpcOn: '如果您的浏览器发送 Global Privacy Control 或 Do Not Track 信号，我们将其视为拒绝单纯计数以外的一切，除非您本人表示同意。',
    gpcOff: '我们不读取 Global Privacy Control 或 Do Not Track 信号；请改用“访问统计”。',
    customer: '作为已登录的客户，您可以要求查看所保存的关于您的内容、将其删除或撤回同意；拒绝即删除已保存的内容。',
    complain: '您有权向数据保护监管机构投诉，特别是您居住或工作所在国家的机构。',
  },
  'zh-TW': {
    heading: '造訪統計',
    controller: '{name} 負責本網站的造訪統計（資料控制者）。',
    address: '地址：{address}。',
    contact: '聯絡方式：{contact}。',
    dpo: '資料保護長：{dpo}。',
    software: '我們使用在自有伺服器上執行的軟體 Adminium 統計造訪：不會將任何內容傳送給其他方，沒有其他接收者。',
    listIntro: '為了解網站的使用情形並加以改善，我們統計以下內容：',
    measures: {
      views: { name: '頁面瀏覽次數', what: '每個頁面被開啟的次數，依頁面與日期計數；不保存任何關於您的資訊' },
      visitors: { name: '不同訪客', what: '每天不同訪客人數的估計，僅於當天依您的網路位址與瀏覽器得出' },
      source: { name: '造訪來源', what: '造訪來自的網站或搜尋引擎，依日彙總' },
      campaign: { name: '行銷活動', what: '您所點選連結中註明的行銷活動（其 utm 標記），依日彙總' },
      country: { name: '國家/地區', what: '您的網路位址所屬的國家/地區，依日彙總' },
      device: { name: '裝置', what: '您的瀏覽器所回報的裝置類型、瀏覽器與系統，依日彙總' },
      language: { name: '語言', what: '您的瀏覽器所要求的語言，依日彙總' },
      referrer: { name: '來源頁面', what: '連結到本站之頁面的完整位址，依日彙總' },
      measure: { name: '螢幕與閱讀', what: '您的螢幕寬度、頁面停留時間與捲動深度，由一小段指令碼測量，作為彙總' },
      clicks: { name: '點擊', what: '哪些連結與按鈕被點擊，由一小段指令碼測量，作為彙總' },
      appScreens: { name: '應用程式畫面', what: '我們應用程式中哪些畫面被開啟，作為彙總' },
      perVisitor: { name: '記住您的造訪', what: '您看過我們的哪些頁面，透過 Cookie 在多次造訪之間記住；若您之後向我們送出表單，這些資訊會與您的訊息一併保存' },
      customer: { name: '您登入後檢視的內容', what: '您以客戶身分登入期間檢視過的項目，保存在您的帳戶中' },
    },
    basisInterest: '法律依據：我們了解網站使用情形的正當利益（GDPR 第 6 條第 1 項 (f) 款）；您可以提出異議。',
    basisNotice: '法律依據：我們了解網站使用情形的正當利益（GDPR 第 6 條第 1 項 (f) 款）；我們會在頁面上告知您，您可以拒絕。',
    basisConsent: '法律依據：您的同意（GDPR 第 6 條第 1 項 (a) 款；對於從您的裝置讀取或於其上保存的內容，適用《電子隱私指令》第 5 條第 3 項）。僅於您同意之後。',
    lowered: '在歐盟、歐洲經濟區、英國與瑞士以外，此項可能未經事先詢問即被統計；您仍可拒絕。',
    kept: '保存 {months} 個月。',
    transient: '您的網路位址只會被短暫使用：用於判斷您所在的國家/地區、避免重新整理被重複統計，以及當天的不同訪客估計，該估計在記憶體中保留一天，使用每天更換的金鑰。它從不被儲存。',
    totals: '每月彙總（每個頁面每月的瀏覽次數，不含任何訪客的資訊）將永久保存。',
    cookiesIntro: 'Cookie（僅由本網站設定，絕不由其他方設定）：',
    cookieChoice: '{name}：您對造訪統計所做的選擇；{days} 天。',
    cookieVisitor: '{name}：僅於您同意後記住您的造訪；{days} 天。',
    object: '您可以隨時反對統計，並以與給予同意同樣簡便的方式撤回同意：使用每個頁面底部的「造訪統計」。',
    gpcOn: '若您的瀏覽器傳送 Global Privacy Control 或 Do Not Track 訊號，我們將其視為拒絕單純計數以外的一切，除非您本人表示同意。',
    gpcOff: '我們不讀取 Global Privacy Control 或 Do Not Track 訊號；請改用「造訪統計」。',
    customer: '作為已登入的客戶，您可以要求檢視所保存關於您的內容、將其刪除或撤回同意；拒絕即刪除已保存的內容。',
    complain: '您有權向資料保護監管機關申訴，特別是您居住或工作所在國家的機關。',
  },
};

export const VISIT_BANNER_WORDS: InEvery<VisitBannerWords> = {
  'en-US': {
    title: 'May we measure your visit?',
    text: 'Choose what we may do. Nothing below is on until you say yes, and you can change your mind at any time under "Visit counting" at the foot of the page.',
    acceptAll: 'Accept all',
    rejectAll: 'Reject all',
    choose: 'Choose',
    save: 'Save choices',
    groups: {
      measure: { name: 'Measure the site', text: 'Count where you came from, your screen and how you read and click, as totals only.', doing: 'measure the site with a small script' },
      remember: { name: 'Remember me between visits', text: 'Keep a cookie that remembers which of our pages you saw, and keep that with a form you send us.', doing: 'remember you between visits' },
      link: { name: 'Link to my account', text: 'While you are signed in, keep what you looked at with your account.', doing: 'keep what you looked at on your account while you’re signed in' },
    },
    footerLink: 'Visit counting',
    optOut: 'Don\'t measure my visits',
    deleteHistory: 'Delete my history',
    lead: 'We count visits without asking, as totals only.',
    withYes: 'With your yes, we also: {list}.',
    sheetTitle: 'Choose what we may do',
    sheetText: 'Page views are counted without asking. Nothing below is on until you turn it on.',
    sheetFoot: 'Change this any time under Visit counting at the foot of every page.',
    close: 'Close',
    panelText: 'Page views are counted without asking. You decide about the rest.',
    yes: 'Yes',
    yesSince: 'Yes, since {date}',
    no: 'No',
    panelHelp: '“Don’t measure my visits” stops everything but plain page views in this browser. “Delete my history” deletes the pages this browser was remembered for.',
    change: 'Change each choice',
    noticeLine: 'We measure visits',
    how: 'How',
    sayNo: 'Say no',
    saved: 'Saved. Change it any time under Visit counting.',
    optedOut: 'Saved: nothing but plain page views is measured in this browser.',
    deleted: 'Your history here is deleted.',
    failed: 'Your choice could not be saved. Try again.',
    privacyNotice: 'Privacy notice',
  },
  'de-DE': {
    title: 'Dürfen wir Ihren Besuch messen?',
    text: 'Wählen Sie, was wir tun dürfen. Nichts davon ist an, bevor Sie Ja sagen, und Sie können es jederzeit unter „Zählen von Besuchen“ am Fuß der Seite ändern.',
    acceptAll: 'Alle annehmen',
    rejectAll: 'Alle ablehnen',
    choose: 'Auswählen',
    save: 'Auswahl speichern',
    groups: {
      measure: { name: 'Die Website messen', text: 'Zählen, woher Sie kamen, Ihren Bildschirm und wie Sie lesen und klicken, nur als Summen.', doing: 'die Website mit einem kleinen Skript messen' },
      remember: { name: 'Mich zwischen Besuchen merken', text: 'Ein Cookie, das sich merkt, welche unserer Seiten Sie gesehen haben, und das mit einem Formular speichert, das Sie uns senden.', doing: 'Sie zwischen Besuchen wiedererkennen' },
      link: { name: 'Mit meinem Konto verbinden', text: 'Solange Sie angemeldet sind, bei Ihrem Konto speichern, was Sie angesehen haben.', doing: 'speichern, was Sie angesehen haben, bei Ihrem Konto, solange Sie angemeldet sind' },
    },
    footerLink: 'Zählen von Besuchen',
    optOut: 'Meine Besuche nicht messen',
    deleteHistory: 'Meinen Verlauf löschen',
    lead: 'Wir zählen Besuche ohne zu fragen, nur als Summen.',
    withYes: 'Mit Ihrem Ja tun wir außerdem Folgendes: {list}.',
    sheetTitle: 'Wählen Sie, was wir tun dürfen',
    sheetText: 'Seitenaufrufe werden ohne Nachfrage gezählt. Nichts davon ist an, bevor Sie es einschalten.',
    sheetFoot: 'Sie können das jederzeit unter „Zählen von Besuchen“ am Fuß jeder Seite ändern.',
    close: 'Schließen',
    panelText: 'Seitenaufrufe werden ohne Nachfrage gezählt. Über den Rest entscheiden Sie.',
    yes: 'Ja',
    yesSince: 'Ja, seit {date}',
    no: 'Nein',
    panelHelp: '„Meine Besuche nicht messen“ stoppt in diesem Browser alles außer einfachen Seitenaufrufen. „Meinen Verlauf löschen“ löscht die Seiten, für die sich dieser Browser gemerkt wurde.',
    change: 'Jede Auswahl ändern',
    noticeLine: 'Wir messen Besuche',
    how: 'Wie',
    sayNo: 'Nein sagen',
    saved: 'Gespeichert. Sie können es jederzeit unter „Zählen von Besuchen“ ändern.',
    optedOut: 'Gespeichert: In diesem Browser wird nur noch der einfache Seitenaufruf gezählt.',
    deleted: 'Ihr Verlauf hier ist gelöscht.',
    failed: 'Ihre Auswahl konnte nicht gespeichert werden. Versuchen Sie es erneut.',
    privacyNotice: 'Datenschutzerklärung',
  },
  'fr-FR': {
    title: 'Pouvons-nous mesurer votre visite ?',
    text: 'Choisissez ce que nous pouvons faire. Rien ci-dessous n’est actif avant votre accord, et vous pouvez changer d’avis à tout moment avec « Comptage des visites » en bas de la page.',
    acceptAll: 'Tout accepter',
    rejectAll: 'Tout refuser',
    choose: 'Choisir',
    save: 'Enregistrer mes choix',
    groups: {
      measure: { name: 'Mesurer le site', text: 'Compter d’où vous venez, votre écran et votre façon de lire et de cliquer, en totaux seulement.', doing: 'mesurer le site avec un petit script' },
      remember: { name: 'Me reconnaître d’une visite à l’autre', text: 'Garder un cookie qui mémorise les pages que vous avez vues, et le conserver avec un formulaire que vous nous envoyez.', doing: 'vous reconnaître d’une visite à l’autre' },
      link: { name: 'Lier à mon compte', text: 'Tant que vous êtes connecté, conserver avec votre compte ce que vous avez consulté.', doing: 'conserver avec votre compte ce que vous avez consulté tant que vous êtes connecté' },
    },
    footerLink: 'Comptage des visites',
    optOut: 'Ne pas mesurer mes visites',
    deleteHistory: 'Effacer mon historique',
    lead: 'Nous comptons les visites sans demander, en totaux seulement.',
    withYes: 'Avec votre accord, nous allons aussi : {list}.',
    sheetTitle: 'Choisissez ce que nous pouvons faire',
    sheetText: 'Les pages vues sont comptées sans demander. Rien ci-dessous n’est actif tant que vous ne l’activez pas.',
    sheetFoot: 'Modifiez cela à tout moment avec « Comptage des visites » en bas de chaque page.',
    close: 'Fermer',
    panelText: 'Les pages vues sont comptées sans demander. Vous décidez du reste.',
    yes: 'Oui',
    yesSince: 'Oui, depuis le {date}',
    no: 'Non',
    panelHelp: '« Ne pas mesurer mes visites » arrête tout sauf les simples pages vues dans ce navigateur. « Effacer mon historique » efface les pages pour lesquelles ce navigateur a été reconnu.',
    change: 'Modifier chaque choix',
    noticeLine: 'Nous mesurons les visites',
    how: 'Comment',
    sayNo: 'Refuser',
    saved: 'Enregistré. Modifiez-le à tout moment avec « Comptage des visites ».',
    optedOut: 'Enregistré : seules les simples pages vues sont comptées dans ce navigateur.',
    deleted: 'Votre historique ici est effacé.',
    failed: 'Votre choix n’a pas pu être enregistré. Réessayez.',
    privacyNotice: 'Politique de confidentialité',
  },
  'da-DK': {
    title: 'Må vi måle dit besøg?',
    text: 'Vælg, hvad vi må gøre. Intet nedenfor er slået til, før du siger ja, og du kan altid ændre det under "Optælling af besøg" nederst på siden.',
    acceptAll: 'Accepter alle',
    rejectAll: 'Afvis alle',
    choose: 'Vælg',
    save: 'Gem valg',
    groups: {
      measure: { name: 'Måle webstedet', text: 'Tælle hvor du kom fra, din skærm og hvordan du læser og klikker, kun som summer.', doing: 'måle webstedet med et lille script' },
      remember: { name: 'Huske mig mellem besøg', text: 'Gemme en cookie, der husker hvilke af vores sider du så, og gemme det med en formular, du sender os.', doing: 'huske dig mellem besøg' },
      link: { name: 'Knytte til min konto', text: 'Mens du er logget ind, gemme det du så, med din konto.', doing: 'gemme det, du så, på din konto, mens du er logget ind' },
    },
    footerLink: 'Optælling af besøg',
    optOut: 'Mål ikke mine besøg',
    deleteHistory: 'Slet min historik',
    lead: 'Vi tæller besøg uden at spørge, kun som summer.',
    withYes: 'Med dit ja gør vi også dette: {list}.',
    sheetTitle: 'Vælg, hvad vi må gøre',
    sheetText: 'Sidevisninger tælles uden at spørge. Intet nedenfor er slået til, før du slår det til.',
    sheetFoot: 'Du kan altid ændre det under "Optælling af besøg" nederst på hver side.',
    close: 'Luk',
    panelText: 'Sidevisninger tælles uden at spørge. Du bestemmer resten.',
    yes: 'Ja',
    yesSince: 'Ja, siden {date}',
    no: 'Nej',
    panelHelp: '"Mål ikke mine besøg" stopper alt andet end almindelige sidevisninger i denne browser. "Slet min historik" sletter de sider, denne browser blev husket for.',
    change: 'Skift hvert valg',
    noticeLine: 'Vi måler besøg',
    how: 'Hvordan',
    sayNo: 'Sig nej',
    saved: 'Gemt. Du kan altid ændre det under "Optælling af besøg".',
    optedOut: 'Gemt: kun almindelige sidevisninger tælles i denne browser.',
    deleted: 'Din historik her er slettet.',
    failed: 'Dit valg kunne ikke gemmes. Prøv igen.',
    privacyNotice: 'Privatlivspolitik',
  },
  'cs-CZ': {
    title: 'Smíme měřit vaši návštěvu?',
    text: 'Vyberte, co smíme dělat. Nic z toho není zapnuté, dokud neřeknete ano, a kdykoli to můžete změnit přes „Počítání návštěv“ v patičce stránky.',
    acceptAll: 'Přijmout vše',
    rejectAll: 'Odmítnout vše',
    choose: 'Vybrat',
    save: 'Uložit volbu',
    groups: {
      measure: { name: 'Měřit web', text: 'Počítat, odkud jste přišli, vaši obrazovku a jak čtete a klikáte, jen jako součty.', doing: 'měřit web malým skriptem' },
      remember: { name: 'Pamatovat si mě mezi návštěvami', text: 'Uložit cookie, které si pamatuje, které naše stránky jste viděli, a uložit to s formulářem, který nám pošlete.', doing: 'pamatovat si vás mezi návštěvami' },
      link: { name: 'Propojit s mým účtem', text: 'Dokud jste přihlášeni, ukládat k vašemu účtu, co jste si prohlédli.', doing: 'ukládat k vašemu účtu, co jste si prohlédli, dokud jste přihlášeni' },
    },
    footerLink: 'Počítání návštěv',
    optOut: 'Neměřit mé návštěvy',
    deleteHistory: 'Smazat mou historii',
    lead: 'Návštěvy počítáme bez ptaní, jen jako součty.',
    withYes: 'S vaším souhlasem navíc: {list}.',
    sheetTitle: 'Vyberte, co smíme dělat',
    sheetText: 'Zobrazení stránek se počítají bez ptaní. Nic z toho není zapnuté, dokud to nezapnete.',
    sheetFoot: 'Kdykoli to můžete změnit přes „Počítání návštěv“ v patičce každé stránky.',
    close: 'Zavřít',
    panelText: 'Zobrazení stránek se počítají bez ptaní. O zbytku rozhodujete vy.',
    yes: 'Ano',
    yesSince: 'Ano, od {date}',
    no: 'Ne',
    panelHelp: '„Neměřit mé návštěvy“ v tomto prohlížeči zastaví vše kromě prostých zobrazení stránek. „Smazat mou historii“ smaže stránky, pro které si nás tento prohlížeč pamatoval.',
    change: 'Změnit jednotlivé volby',
    noticeLine: 'Měříme návštěvy',
    how: 'Jak',
    sayNo: 'Odmítnout',
    saved: 'Uloženo. Kdykoli to můžete změnit přes „Počítání návštěv“.',
    optedOut: 'Uloženo: v tomto prohlížeči se počítají jen prostá zobrazení stránek.',
    deleted: 'Vaše historie zde je smazaná.',
    failed: 'Vaši volbu se nepodařilo uložit. Zkuste to znovu.',
    privacyNotice: 'Zásady ochrany osobních údajů',
  },
  'ar-EG': {
    title: 'هل نقيس زيارتك؟',
    text: 'اختر ما تسمح لنا به. لا يُفعَّل شيء مما يلي قبل موافقتك، ويمكنك تغيير رأيك في أي وقت من «إحصاء الزيارات» أسفل الصفحة.',
    acceptAll: 'قبول الكل',
    rejectAll: 'رفض الكل',
    choose: 'اختيار',
    save: 'حفظ الاختيارات',
    groups: {
      measure: { name: 'قياس الموقع', text: 'إحصاء مصدر قدومك وشاشتك وطريقة قراءتك ونقرك، كمجاميع فقط.', doing: 'قياس الموقع بنص برمجي صغير' },
      remember: { name: 'تذكّرني بين الزيارات', text: 'حفظ ملف تعريف ارتباط يتذكر صفحاتنا التي شاهدتها، وحفظ ذلك مع نموذج ترسله إلينا.', doing: 'تذكّرك بين الزيارات' },
      link: { name: 'الربط بحسابي', text: 'أثناء تسجيل دخولك، حفظ ما شاهدته مع حسابك.', doing: 'حفظ ما شاهدته في حسابك ما دمت مسجّل الدخول' },
    },
    footerLink: 'إحصاء الزيارات',
    optOut: 'لا تقِس زياراتي',
    deleteHistory: 'حذف سجلي',
    lead: 'نحصي الزيارات دون أن نسأل، كمجاميع فقط.',
    withYes: 'وبموافقتك نقوم أيضًا بما يلي: {list}.',
    sheetTitle: 'اختر ما تسمح لنا به',
    sheetText: 'تُحصى مشاهدات الصفحات دون سؤال. لا يُفعَّل شيء مما يلي حتى تفعّله أنت.',
    sheetFoot: 'غيّر ذلك في أي وقت من «إحصاء الزيارات» أسفل كل صفحة.',
    close: 'إغلاق',
    panelText: 'تُحصى مشاهدات الصفحات دون سؤال. والباقي قرارك.',
    yes: 'نعم',
    yesSince: 'نعم، منذ {date}',
    no: 'لا',
    panelHelp: '«لا تقِس زياراتي» يوقف كل شيء في هذا المتصفح عدا مشاهدات الصفحات العادية. «حذف سجلي» يحذف الصفحات التي تذكّرنا هذا المتصفح بها.',
    change: 'غيّر كل اختيار',
    noticeLine: 'نقيس الزيارات',
    how: 'كيف',
    sayNo: 'ارفض',
    saved: 'تم الحفظ. غيّره في أي وقت من «إحصاء الزيارات».',
    optedOut: 'تم الحفظ: لا يُحصى في هذا المتصفح إلا مشاهدات الصفحات العادية.',
    deleted: 'حُذف سجلك هنا.',
    failed: 'تعذّر حفظ اختيارك. حاول مرة أخرى.',
    privacyNotice: 'إشعار الخصوصية',
  },
  'zh-CN': {
    title: '我们可以统计您的访问吗？',
    text: '请选择允许我们做的事。在您同意之前，以下各项都不会开启；您可以随时通过页面底部的“访问统计”更改。',
    acceptAll: '全部接受',
    rejectAll: '全部拒绝',
    choose: '自行选择',
    save: '保存选择',
    groups: {
      measure: { name: '统计网站使用', text: '统计您从哪里来、您的屏幕以及阅读和点击方式，仅作为汇总。', doing: '用一个小脚本统计网站使用' },
      remember: { name: '在多次访问之间记住我', text: '保留一个 Cookie，记住您看过我们的哪些页面，并与您提交的表单一起保存。', doing: '在多次访问之间记住您' },
      link: { name: '关联到我的账户', text: '在您登录期间，将您查看过的内容保存到您的账户。', doing: '在您登录期间将您查看过的内容保存到您的账户' },
    },
    footerLink: '访问统计',
    optOut: '不要统计我的访问',
    deleteHistory: '删除我的记录',
    lead: '我们不经询问统计访问，仅作为汇总。',
    withYes: '在您同意后，我们还会：{list}。',
    sheetTitle: '选择允许我们做的事',
    sheetText: '页面浏览量不经询问即统计。以下各项在您开启前都不会生效。',
    sheetFoot: '您可以随时通过每个页面底部的“访问统计”更改。',
    close: '关闭',
    panelText: '页面浏览量不经询问即统计。其余由您决定。',
    yes: '是',
    yesSince: '是，自 {date} 起',
    no: '否',
    panelHelp: '“不要统计我的访问”会在此浏览器中停止除普通页面浏览外的一切统计。“删除我的记录”会删除此浏览器被记住的页面。',
    change: '逐项更改',
    noticeLine: '我们会统计访问',
    how: '如何统计',
    sayNo: '拒绝',
    saved: '已保存。您可以随时通过“访问统计”更改。',
    optedOut: '已保存：此浏览器中只统计普通页面浏览。',
    deleted: '您在这里的记录已删除。',
    failed: '无法保存您的选择。请重试。',
    privacyNotice: '隐私声明',
  },
  'zh-TW': {
    title: '我們可以統計您的造訪嗎？',
    text: '請選擇允許我們做的事。在您同意之前，以下各項都不會開啟；您可以隨時透過頁面底部的「造訪統計」變更。',
    acceptAll: '全部接受',
    rejectAll: '全部拒絕',
    choose: '自行選擇',
    save: '儲存選擇',
    groups: {
      measure: { name: '統計網站使用', text: '統計您從哪裡來、您的螢幕以及閱讀與點擊方式，僅作為彙總。', doing: '用一個小指令碼統計網站使用' },
      remember: { name: '在多次造訪之間記住我', text: '保留一個 Cookie，記住您看過我們的哪些頁面，並與您送出的表單一併保存。', doing: '在多次造訪之間記住您' },
      link: { name: '連結到我的帳戶', text: '在您登入期間，將您檢視過的內容保存到您的帳戶。', doing: '在您登入期間將您檢視過的內容保存到您的帳戶' },
    },
    footerLink: '造訪統計',
    optOut: '不要統計我的造訪',
    deleteHistory: '刪除我的紀錄',
    lead: '我們不經詢問統計造訪，僅作為彙總。',
    withYes: '在您同意後，我們還會：{list}。',
    sheetTitle: '選擇允許我們做的事',
    sheetText: '頁面瀏覽次數不經詢問即統計。以下各項在您開啟前都不會生效。',
    sheetFoot: '您可以隨時透過每個頁面底部的「造訪統計」變更。',
    close: '關閉',
    panelText: '頁面瀏覽次數不經詢問即統計。其餘由您決定。',
    yes: '是',
    yesSince: '是，自 {date} 起',
    no: '否',
    panelHelp: '「不要統計我的造訪」會在此瀏覽器中停止除一般頁面瀏覽外的一切統計。「刪除我的紀錄」會刪除此瀏覽器被記住的頁面。',
    change: '逐項變更',
    noticeLine: '我們會統計造訪',
    how: '如何統計',
    sayNo: '拒絕',
    saved: '已儲存。您可以隨時透過「造訪統計」變更。',
    optedOut: '已儲存：此瀏覽器中只統計一般頁面瀏覽。',
    deleted: '您在這裡的紀錄已刪除。',
    failed: '無法儲存您的選擇。請再試一次。',
    privacyNotice: '隱私權聲明',
  },
};

/** FNV-1a, 32 bits, as 8 hex digits: a fingerprint of words, never of a secret. */
function fnv(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Two FNV passes over the text and its reverse: 16 hex digits, so two drafts rarely meet. */
function digest(text: string): string {
  return fnv(text) + fnv([...text].reverse().join(''));
}

/** The lines every group's visitors read, whichever group they answer for. */
function sharedLines(words: VisitNoticeWords): Omit<VisitNoticeWords, 'measures'> {
  const { measures: _measures, ...rest } = words;
  return rest;
}

/**
 * The version of one group's words: its revision, its banner words, the words
 * of its measures and the lines every group shares, in every language. A
 * change to any of them asks that group's visitors again.
 */
export function visitWordingDigest(group: VisitGroup): string {
  const mine = VISIT_MEASURES.filter((id) => VISIT_MEASURE_GROUP[id] === group);
  const parts = LOCALES.map((locale) => {
    const banner = VISIT_BANNER_WORDS[locale];
    const notice = VISIT_NOTICE_WORDS[locale];
    return [banner.title, banner.lead, banner.withYes, banner.text, banner.groups[group], mine.map((id) => notice.measures[id]), sharedLines(notice)];
  });
  return `w${String(VISIT_WORDING_REVISION[group])}-${digest(JSON.stringify(parts))}`;
}

/** Fills `{name}` holes from the values given; a hole with no value is left as typed. */
function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-z]+)\}/g, (hole, name: string) => (values[name] === undefined ? hole : String(values[name])));
}

/** A value an admin typed, as one line of the paragraph (no line breaks, no Markdown list starts). */
function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** The measures on, once each, in the tracking setting's order. */
function measuresOn(facts: VisitNoticeFacts): VisitNoticeMeasure[] {
  const byId = new Map(facts.measures.map((one) => [one.id, one]));
  return VISIT_MEASURES.flatMap((id) => {
    const one = byId.get(id);
    return one === undefined ? [] : [one];
  });
}

/**
 * The paragraph, in the small Markdown of the legal texts (`markdown.ts`): a
 * heading, paragraphs and lists. AWAITING THE OWNER'S LEGAL READ (see the
 * header): never shown to anyone before it.
 */
export function visitNotice(facts: VisitNoticeFacts, tag: Locale | string): string {
  const locale = localeOf(tag);
  const words = VISIT_NOTICE_WORDS[locale];
  const on = measuresOn(facts);
  const has = (id: VisitMeasure): boolean => on.some((one) => one.id === id);
  const controller = facts.controller;
  const who = [fill(words.controller, { name: oneLine(controller.name) })];
  if (controller.address != null && controller.address.trim() !== '') who.push(fill(words.address, { address: oneLine(controller.address) }));
  if (controller.contact != null && controller.contact.trim() !== '') who.push(fill(words.contact, { contact: oneLine(controller.contact) }));
  if (controller.dpo != null && controller.dpo.trim() !== '') who.push(fill(words.dpo, { dpo: oneLine(controller.dpo) }));

  const blocks: string[] = [`## ${words.heading}`, who.join(' '), words.software];
  if (on.length > 0) {
    const items = on.map((one) => {
      const measure = words.measures[one.id];
      const basis = one.asking === 'yes' ? words.basisConsent : one.asking === 'notice' ? words.basisNotice : words.basisInterest;
      const parts = [`${measure.name}: ${measure.what}.`, basis, fill(words.kept, { months: one.months })];
      if (one.lowered === true && one.asking !== 'none') parts.push(words.lowered);
      return `- ${parts.join(' ')}`;
    });
    blocks.push(`${words.listIntro}\n\n${items.join('\n')}`);
  }
  blocks.push(words.transient);
  if (has('views')) blocks.push(words.totals);
  const cookies = [`- ${fill(words.cookieChoice, { name: facts.cookies.choice, days: facts.cookies.days })}`];
  if (has('perVisitor')) cookies.push(`- ${fill(words.cookieVisitor, { name: facts.cookies.visitor, days: facts.cookies.days })}`);
  blocks.push(`${words.cookiesIntro}\n\n${cookies.join('\n')}`);
  blocks.push([words.object, facts.honoursGpc ? words.gpcOn : words.gpcOff].join(' '));
  if (has('customer')) blocks.push(words.customer);
  blocks.push(words.complain);
  return `${blocks.join('\n\n')}\n`;
}

/** The banner's words in a language: the first layer, each group's name and sentence, and the footer's. */
export function visitBannerWords(tag: Locale | string): VisitBannerWords {
  return VISIT_BANNER_WORDS[localeOf(tag)];
}

/**
 * The paragraph's own version: the facts it was built from and every word in
 * every language, so a change of a switch, a keeping, the controller or the
 * words makes the admin's copy out of date. The same in every language.
 */
export function visitNoticeVersion(facts: VisitNoticeFacts): string {
  const c = facts.controller;
  const normal = {
    controller: [c.name, c.address ?? null, c.contact ?? null, c.dpo ?? null].map((one) => (one === null ? null : oneLine(one))),
    measures: measuresOn(facts).map((one) => [one.id, one.asking, one.lowered === true && one.asking !== 'none', one.months]),
    gpc: facts.honoursGpc,
    cookies: [facts.cookies.choice, facts.cookies.visitor, facts.cookies.days],
  };
  return `n-${digest(JSON.stringify([normal, VISIT_GROUPS.map(visitWordingDigest)]))}`;
}
