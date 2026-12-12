// SPDX-License-Identifier: MIT
/**
 * WORDS FROM THE SWITCHES: the paragraph a business adds to its
 * privacy notice for how Adminium counts visits, built from what is switched
 * on, in every language; and the visitor banner's words per group.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ REVIEWED. These words follow a product review of the wording against │
 * │ what the code does, which the owner accepted on 2026-12-10. It is    │
 * │ not a lawyer's opinion: the points it left open for one stay open. A │
 * │ change to a group's words raises {@link VISIT_WORDING_REVISION}.     │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * What the paragraph says: who the controller is (name, address,
 * contact, data protection officer where set); that the counting runs on a
 * server the business controls, goes to no other company (a hosting company
 * acts only on its instructions) and is never sold, shared or used for
 * advertising; each measure that is on, in plain words, with its purpose, its
 * legal basis and how long it is kept; that the network address is never
 * stored, what it is used for while a visit is counted, and the 30 minutes a
 * scrambled form of it is held in memory; each part of the monthly totals kept
 * for good, and the fold of a rare site or campaign; the cookies (name,
 * purpose, each one's days, this site's own), and how a visitor remembered by
 * a cookie alone finds and deletes their visits (Art. 11 GDPR); how to object
 * to everything beyond plain page views and withdraw, and where; how Global
 * Privacy Control and Do Not Track are read (always as an objection in the
 * strict regions); a signed-in customer's rights; a pointer to the other
 * rights; the right to complain.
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
 * group shares asks that group's visitors again (the wording ledger keeps each
 * version). The facts and every word make the paragraph's own version
 * (`visitNoticeVersion`), which tells the admin their copy is out of date.
 *
 * Product research, not legal advice. Pure data and functions, safe in a
 * browser: the hash is FNV-1a, not a secret's.
 */
import { isLocale, localeOf, LOCALES, type InEvery, type Locale } from './locales.js';
import { overlayWords } from './overlay.js';

/**
 * Whether these words still wait for a review before anything shows them to
 * an admin or a visitor. False: they follow the review the owner accepted on
 * 2026-12-10 (see the header).
 */
export const VISIT_WORDING_AWAITS_LEGAL_READ: boolean = false;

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
  /** The cookies' names as the site sets them, and their days: `days` the choice cookie's, `visitorDays` the visitor cookie's (else `days`). */
  cookies: { choice: string; visitor: string; days: number; visitorDays?: number | undefined };
}

export interface VisitMeasureWords {
  name: string;
  what: string;
}

/** The measures whose monthly totals are kept for good, each named in the totals line. */
export const VISIT_TOTALS_MEASURES = ['views', 'visitors', 'source', 'campaign'] as const;
export type VisitTotalsMeasure = (typeof VISIT_TOTALS_MEASURES)[number];

/** A site or campaign seen fewer times than this in a month is kept only as "other" (the monthly totals' fold). */
export const VISIT_MONTH_FEW = 5;

export interface VisitNoticeWords {
  heading: string;
  controller: string;
  address: string;
  contact: string;
  dpo: string;
  software: string;
  /** What is counted is never sold, shared or used for advertising. */
  noSale: string;
  listIntro: string;
  measures: Record<VisitMeasure, VisitMeasureWords>;
  basisInterest: string;
  basisNotice: string;
  basisConsent: string;
  lowered: string;
  kept: string;
  /** `kept` for a number of months the language says another way (Arabic 3 to 10, Czech 2 to 4). */
  keptFew?: { min: number; max: number; text: string };
  transient: string;
  /** `{list}`: the parts kept for good, from {@link VisitNoticeWords.totalsParts}. */
  totals: string;
  totalsParts: Record<VisitTotalsMeasure, string>;
  /** Where a site or campaign is kept: the fold of the rare ones. */
  totalsFew: string;
  cookiesIntro: string;
  cookieChoice: string;
  cookieVisitor: string;
  /** A visitor remembered by a cookie alone: how they find and delete their visits (Art. 11 GDPR). */
  cookieOnly: string;
  object: string;
  gpcOn: string;
  gpcOff: string;
  customer: string;
  /** The other rights, set out in the notice this paragraph sits in. */
  rights: string;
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
    software: 'We count visits with Adminium, software that runs on a server we control. What it counts is not sent to any other company; if a hosting company runs that server for us, it acts only on our instructions.',
    noSale: 'We do not sell or share what we count, and we do not use it for advertising.',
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
      measure: { name: 'Screen and reading', what: 'your screen\'s width, the time spent on a page and how far you scrolled, in ranges, measured by a small script, as totals' },
      clicks: { name: 'Clicks', what: 'which links and buttons are clicked, measured by a small script, as totals' },
      appScreens: { name: 'App screens', what: 'which screens of our app are opened, as totals' },
      perVisitor: { name: 'Remembering your visits', what: 'which of our pages you saw, remembered between visits with a cookie; if you then send us a form, those pages are linked to the e-mail address you gave and kept with your message' },
      customer: { name: 'What you looked at, signed in', what: 'while you are signed in as a customer, the entries you looked at, kept with your account' },
    },
    basisInterest: 'Legal basis: our legitimate interest in knowing how the site is used (Art. 6(1)(f) GDPR); you may object.',
    basisNotice: 'Legal basis: our legitimate interest in knowing how the site is used (Art. 6(1)(f) GDPR); we tell you on the page, and you may say no.',
    basisConsent: 'Legal basis: your consent (Art. 6(1)(a) GDPR; for what is read from or kept on your device, Art. 5(3) of the ePrivacy Directive, in Germany § 25(1) TDDDG, in the United Kingdom regulation 6 PECR). Only after you say yes.',
    lowered: 'Outside the EU, the EEA, the United Kingdom and Switzerland this may be counted without asking first; you may still say no.',
    kept: 'Kept for {months} months.',
    transient: 'Your network address is never stored. We use it only while your visit is being counted: to find your country, and, together with your browser\'s name and a random key that is deleted at the end of each day, to estimate how many different visitors came that day. So that a reload is not counted twice, and to match a visit with the site it came from, a scrambled form of it is kept in memory for at most 30 minutes.',
    totals: 'Monthly totals are kept for good: {list}. They hold nothing about any visitor.',
    totalsParts: {
      views: 'views per page',
      visitors: 'the day\'s estimates of different visitors, added up per month',
      source: 'the sites visits came from',
      campaign: 'the campaigns named in their links',
    },
    totalsFew: 'A site or campaign seen fewer than {few} times in a month is kept only as "other".',
    cookiesIntro: 'Cookies (set by this site only, never by anyone else):',
    cookieChoice: '{name}: remembers your answers about visit counting, set only when you answer; {days} days.',
    cookieVisitor: '{name}: remembers your visits, only after you said yes; {days} days.',
    cookieOnly: 'If we remembered your visits with a cookie, only that browser can show which visits are yours. To delete them, use "Delete my history" under "Visit counting" in that browser; taking back your yes deletes them too. Without the cookie we cannot tell which visits were yours (Art. 11 GDPR).',
    object: 'You may object at any time to everything we count about your visits beyond plain page views, and withdraw a yes as easily as you gave it: use "Visit counting" at the foot of every page and choose "Don\'t measure my visits". Plain page views are still counted, with nothing about you.',
    gpcOn: 'If your browser sends Global Privacy Control or Do Not Track, we treat it as your objection, as if you had chosen "Don\'t measure my visits", unless you said yes yourself.',
    gpcOff: 'Outside the EU, the EEA, the United Kingdom and Switzerland we do not read Global Privacy Control or Do Not Track; use "Visit counting" instead. Inside them we always treat it as your objection.',
    customer: 'As a signed-in customer you may ask to see what was kept of you, have it deleted, or take your yes back; a no deletes what was kept.',
    rights: 'Your other rights, such as access and erasure, are set out in this privacy notice.',
    complain: 'You have the right to complain to a data protection supervisory authority, in particular in the country where you live or work.',
  },
  'de-DE': {
    heading: 'Zählen von Besuchen',
    controller: '{name} ist für das Zählen der Besuche dieser Website verantwortlich (Verantwortlicher).',
    address: 'Anschrift: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Datenschutzbeauftragte(r): {dpo}.',
    software: 'Wir zählen Besuche mit Adminium, einer Software, die auf einem Server unter unserer Kontrolle läuft. Was sie zählt, wird an kein anderes Unternehmen übermittelt; betreibt ein Hosting-Anbieter diesen Server für uns, handelt er nur nach unseren Weisungen.',
    noSale: 'Wir verkaufen oder teilen nicht, was wir zählen, und nutzen es nicht für Werbung.',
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
      measure: { name: 'Bildschirm und Lesen', what: 'die Breite Ihres Bildschirms, die Zeit auf einer Seite und wie weit Sie gescrollt haben, in Bereichen, gemessen von einem kleinen Skript, als Summen' },
      clicks: { name: 'Klicks', what: 'welche Links und Schaltflächen angeklickt werden, gemessen von einem kleinen Skript, als Summen' },
      appScreens: { name: 'App-Ansichten', what: 'welche Ansichten unserer App geöffnet werden, als Summen' },
      perVisitor: { name: 'Ihre Besuche merken', what: 'welche unserer Seiten Sie gesehen haben, über Besuche hinweg mit einem Cookie gemerkt; senden Sie uns danach ein Formular, werden diese Seiten mit der angegebenen E-Mail-Adresse verknüpft und mit Ihrer Nachricht gespeichert' },
      customer: { name: 'Was Sie angemeldet angesehen haben', what: 'solange Sie als Kunde angemeldet sind, die Einträge, die Sie angesehen haben, bei Ihrem Konto gespeichert' },
    },
    basisInterest: 'Rechtsgrundlage: unser berechtigtes Interesse zu wissen, wie die Website genutzt wird (Art. 6 Abs. 1 lit. f DSGVO); Sie können widersprechen.',
    basisNotice: 'Rechtsgrundlage: unser berechtigtes Interesse zu wissen, wie die Website genutzt wird (Art. 6 Abs. 1 lit. f DSGVO); wir sagen es Ihnen auf der Seite, und Sie können Nein sagen.',
    basisConsent: 'Rechtsgrundlage: Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO; für das, was auf Ihrem Gerät gelesen oder gespeichert wird, § 25 Abs. 1 TDDDG bzw. Art. 5 Abs. 3 der ePrivacy-Richtlinie, im Vereinigten Königreich Regulation 6 PECR). Erst nachdem Sie Ja gesagt haben.',
    lowered: 'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz kann dies ohne vorherige Frage gezählt werden; Sie können trotzdem Nein sagen.',
    kept: 'Gespeichert für {months} Monate.',
    transient: 'Ihre Netzwerkadresse wird nie gespeichert. Wir verwenden sie nur, während Ihr Besuch gezählt wird: um Ihr Land zu bestimmen, und, zusammen mit dem Namen Ihres Browsers und einem zufälligen Schlüssel, der am Ende jedes Tages gelöscht wird, um zu schätzen, wie viele verschiedene Besucher an diesem Tag kamen. Damit ein Neuladen nicht doppelt zählt und ein Besuch der Website zugeordnet werden kann, von der er kam, wird eine unkenntlich gemachte Form der Adresse höchstens 30 Minuten im Arbeitsspeicher gehalten.',
    totals: 'Monatssummen werden dauerhaft aufbewahrt: {list}. Sie enthalten nichts über einzelne Besucher.',
    totalsParts: {
      views: 'Aufrufe pro Seite',
      visitors: 'die Tagesschätzungen verschiedener Besucher, pro Monat zusammengezählt',
      source: 'die Websites, von denen Besuche kamen',
      campaign: 'die Kampagnen, die ihre Links nannten',
    },
    totalsFew: 'Eine Website oder Kampagne, die in einem Monat seltener als {few}-mal vorkommt, wird nur als „Sonstige“ aufbewahrt.',
    cookiesIntro: 'Cookies (nur von dieser Website gesetzt, nie von Dritten):',
    cookieChoice: '{name}: merkt sich Ihre Antworten zum Zählen von Besuchen, nur gesetzt, wenn Sie antworten; {days} Tage.',
    cookieVisitor: '{name}: merkt sich Ihre Besuche, nur nachdem Sie Ja gesagt haben; {days} Tage.',
    cookieOnly: 'Haben wir Ihre Besuche mit einem Cookie gemerkt, kann nur dieser Browser zeigen, welche Besuche Ihre sind. Um sie zu löschen, nutzen Sie in diesem Browser „Meinen Verlauf löschen“ unter „Zählen von Besuchen“; auch das Zurücknehmen Ihres Ja löscht sie. Ohne das Cookie können wir nicht erkennen, welche Besuche Ihre waren (Art. 11 DSGVO).',
    object: 'Sie können allem, was wir über reine Seitenaufrufe hinaus über Ihre Besuche zählen, jederzeit widersprechen und ein Ja so einfach zurücknehmen, wie Sie es gegeben haben: über „Zählen von Besuchen“ am Fuß jeder Seite und dort „Meine Besuche nicht messen“. Reine Seitenaufrufe werden weiter gezählt, ohne etwas über Sie.',
    gpcOn: 'Sendet Ihr Browser Global Privacy Control oder Do Not Track, behandeln wir das als Ihren Widerspruch, als hätten Sie „Meine Besuche nicht messen“ gewählt, es sei denn, Sie haben selbst Ja gesagt.',
    gpcOff: 'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz lesen wir Global Privacy Control und Do Not Track nicht; nutzen Sie stattdessen „Zählen von Besuchen“. Innerhalb dieser Gebiete behandeln wir es immer als Ihren Widerspruch.',
    customer: 'Als angemeldeter Kunde können Sie verlangen, das über Sie Gespeicherte zu sehen, es löschen zu lassen oder Ihr Ja zurückzunehmen; ein Nein löscht das Gespeicherte.',
    rights: 'Ihre weiteren Rechte, etwa auf Auskunft und Löschung, sind in dieser Datenschutzerklärung beschrieben.',
    complain: 'Sie haben das Recht, sich bei einer Datenschutzaufsichtsbehörde zu beschweren, insbesondere in dem Land, in dem Sie leben oder arbeiten.',
  },
  'fr-FR': {
    heading: 'Comptage des visites',
    controller: '{name} est responsable du comptage des visites de ce site (le responsable du traitement).',
    address: 'Adresse : {address}.',
    contact: 'Contact : {contact}.',
    dpo: 'Délégué à la protection des données : {dpo}.',
    software: 'Nous comptons les visites avec Adminium, un logiciel qui fonctionne sur un serveur que nous contrôlons. Ce qu’il compte n’est transmis à aucune autre entreprise ; si un hébergeur exploite ce serveur pour nous, il n’agit que sur nos instructions.',
    noSale: 'Nous ne vendons ni ne partageons ce que nous comptons, et nous ne l’utilisons pas pour la publicité.',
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
      measure: { name: 'Écran et lecture', what: 'la largeur de votre écran, le temps passé sur une page et jusqu’où vous avez défilé, par tranches, mesurés par un petit script, en totaux' },
      clicks: { name: 'Clics', what: 'quels liens et boutons sont cliqués, mesurés par un petit script, en totaux' },
      appScreens: { name: 'Écrans de l’application', what: 'quels écrans de notre application sont ouverts, en totaux' },
      perVisitor: { name: 'Mémoriser vos visites', what: 'les pages que vous avez vues, mémorisées d’une visite à l’autre avec un cookie ; si vous nous envoyez ensuite un formulaire, ces pages sont reliées à l’adresse e-mail que vous avez donnée et conservées avec votre message' },
      customer: { name: 'Ce que vous avez consulté, connecté', what: 'tant que vous êtes connecté comme client, les fiches que vous avez consultées, conservées avec votre compte' },
    },
    basisInterest: 'Base légale : notre intérêt légitime à savoir comment le site est utilisé (art. 6, par. 1, point f) du RGPD) ; vous pouvez vous y opposer.',
    basisNotice: 'Base légale : notre intérêt légitime à savoir comment le site est utilisé (art. 6, par. 1, point f) du RGPD) ; nous vous le disons sur la page et vous pouvez refuser.',
    basisConsent: 'Base légale : votre consentement (art. 6, par. 1, point a) du RGPD ; pour ce qui est lu ou conservé sur votre appareil, art. 5, par. 3, de la directive ePrivacy, en France art. 82 de la loi Informatique et Libertés, au Royaume-Uni règlement 6 du PECR). Seulement après votre accord.',
    lowered: 'Hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse, cela peut être compté sans demander d’abord ; vous pouvez toujours refuser.',
    kept: 'Conservé {months} mois.',
    transient: 'Votre adresse réseau n’est jamais enregistrée. Nous ne l’utilisons que pendant le comptage de votre visite : pour trouver votre pays, et, avec le nom de votre navigateur et une clé aléatoire supprimée à la fin de chaque jour, pour estimer combien de visiteurs différents sont venus ce jour-là. Pour qu’un rechargement ne compte pas deux fois, et pour rattacher une visite au site d’où elle vient, une forme brouillée de l’adresse est gardée en mémoire 30 minutes au plus.',
    totals: 'Les totaux mensuels sont conservés sans limite : {list}. Ils ne contiennent rien sur aucun visiteur.',
    totalsParts: {
      views: 'les pages vues par page',
      visitors: 'les estimations quotidiennes de visiteurs différents, additionnées par mois',
      source: 'les sites d’où venaient les visites',
      campaign: 'les campagnes nommées dans leurs liens',
    },
    totalsFew: 'Un site ou une campagne vu moins de {few} fois dans un mois n’est conservé que sous « autre ».',
    cookiesIntro: 'Cookies (déposés par ce site seulement, jamais par un tiers) :',
    cookieChoice: '{name} : mémorise vos réponses sur le comptage des visites, déposé seulement quand vous répondez ; {days} jours.',
    cookieVisitor: '{name} : mémorise vos visites, seulement après votre accord ; {days} jours.',
    cookieOnly: 'Si nous avons mémorisé vos visites avec un cookie, seul ce navigateur peut montrer quelles visites sont les vôtres. Pour les effacer, utilisez « Effacer mon historique » sous « Comptage des visites » dans ce navigateur ; retirer votre accord les efface aussi. Sans le cookie, nous ne pouvons pas savoir quelles visites étaient les vôtres (art. 11 du RGPD).',
    object: 'Vous pouvez vous opposer à tout moment à tout ce que nous comptons sur vos visites au-delà des simples pages vues, et retirer un accord aussi facilement que vous l’avez donné : avec « Comptage des visites » en bas de chaque page, puis « Ne pas mesurer mes visites ». Les simples pages vues restent comptées, sans rien sur vous.',
    gpcOn: 'Si votre navigateur envoie Global Privacy Control ou Do Not Track, nous le traitons comme votre opposition, comme si vous aviez choisi « Ne pas mesurer mes visites », sauf si vous avez accepté vous-même.',
    gpcOff: 'Hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse, nous ne lisons ni Global Privacy Control ni Do Not Track ; utilisez plutôt « Comptage des visites ». À l’intérieur de ces pays, nous le traitons toujours comme votre opposition.',
    customer: 'En tant que client connecté, vous pouvez demander à voir ce qui a été conservé sur vous, le faire effacer ou retirer votre accord ; un refus efface ce qui a été conservé.',
    rights: 'Vos autres droits, comme l’accès et l’effacement, sont décrits dans cette politique de confidentialité.',
    complain: 'Vous avez le droit d’introduire une réclamation auprès d’une autorité de contrôle de la protection des données, notamment dans le pays où vous vivez ou travaillez.',
  },
  'da-DK': {
    heading: 'Optælling af besøg',
    controller: '{name} er ansvarlig for optællingen af besøg på dette websted (den dataansvarlige).',
    address: 'Adresse: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Databeskyttelsesrådgiver: {dpo}.',
    software: 'Vi tæller besøg med Adminium, software der kører på en server, vi har kontrol over. Det, den tæller, sendes ikke til nogen anden virksomhed; hvis et hostingfirma driver serveren for os, handler det kun efter vores instrukser.',
    noSale: 'Vi sælger eller deler ikke det, vi tæller, og vi bruger det ikke til reklame.',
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
      measure: { name: 'Skærm og læsning', what: 'din skærms bredde, tiden på en side og hvor langt du rullede, i intervaller, målt af et lille script, som summer' },
      clicks: { name: 'Klik', what: 'hvilke links og knapper der klikkes på, målt af et lille script, som summer' },
      appScreens: { name: 'App-skærme', what: 'hvilke skærme i vores app der åbnes, som summer' },
      perVisitor: { name: 'Huske dine besøg', what: 'hvilke af vores sider du så, husket mellem besøg med en cookie; sender du os derefter en formular, knyttes disse sider til den e-mailadresse, du angav, og gemmes med din besked' },
      customer: { name: 'Det du så, logget ind', what: 'mens du er logget ind som kunde, de poster du så, gemt med din konto' },
    },
    basisInterest: 'Retsgrundlag: vores legitime interesse i at vide, hvordan webstedet bruges (art. 6, stk. 1, litra f, i GDPR); du kan gøre indsigelse.',
    basisNotice: 'Retsgrundlag: vores legitime interesse i at vide, hvordan webstedet bruges (art. 6, stk. 1, litra f, i GDPR); vi fortæller det på siden, og du kan sige nej.',
    basisConsent: 'Retsgrundlag: dit samtykke (art. 6, stk. 1, litra a, i GDPR; for det, der læses fra eller gemmes på din enhed, art. 5, stk. 3, i e-databeskyttelsesdirektivet, i Danmark cookiebekendtgørelsen, i Storbritannien regulation 6 i PECR). Først når du har sagt ja.',
    lowered: 'Uden for EU, EØS, Storbritannien og Schweiz kan dette tælles uden at spørge først; du kan stadig sige nej.',
    kept: 'Gemmes i {months} måneder.',
    transient: 'Din netværksadresse gemmes aldrig. Vi bruger den kun, mens dit besøg tælles: til at finde dit land og, sammen med din browsers navn og en tilfældig nøgle, der slettes ved slutningen af hver dag, til at anslå, hvor mange forskellige besøgende der kom den dag. For at en genindlæsning ikke tælles to gange, og for at knytte et besøg til det websted, det kom fra, holdes en sløret form af adressen i hukommelsen i højst 30 minutter.',
    totals: 'Månedlige summer gemmes for altid: {list}. De indeholder intet om nogen besøgende.',
    totalsParts: {
      views: 'visninger pr. side',
      visitors: 'dagens skøn over forskellige besøgende, lagt sammen pr. måned',
      source: 'de websteder, besøgene kom fra',
      campaign: 'de kampagner, som deres links nævnte',
    },
    totalsFew: 'Et websted eller en kampagne, der ses færre end {few} gange i en måned, gemmes kun som "andet".',
    cookiesIntro: 'Cookies (sat af dette websted alene, aldrig af andre):',
    cookieChoice: '{name}: husker dine svar om optælling af besøg, sat kun når du svarer; {days} dage.',
    cookieVisitor: '{name}: husker dine besøg, kun når du har sagt ja; {days} dage.',
    cookieOnly: 'Har vi husket dine besøg med en cookie, kan kun den browser vise, hvilke besøg der er dine. Brug "Slet min historik" under "Optælling af besøg" i den browser for at slette dem; at trække dit ja tilbage sletter dem også. Uden cookien kan vi ikke se, hvilke besøg der var dine (art. 11 i GDPR).',
    object: 'Du kan når som helst gøre indsigelse mod alt, hvad vi tæller om dine besøg ud over rene sidevisninger, og trække et ja tilbage lige så let, som du gav det: brug "Optælling af besøg" nederst på hver side og vælg "Mål ikke mine besøg". Rene sidevisninger tælles stadig, uden noget om dig.',
    gpcOn: 'Sender din browser Global Privacy Control eller Do Not Track, behandler vi det som din indsigelse, som om du havde valgt "Mål ikke mine besøg", medmindre du selv har sagt ja.',
    gpcOff: 'Uden for EU, EØS, Storbritannien og Schweiz læser vi ikke Global Privacy Control eller Do Not Track; brug i stedet "Optælling af besøg". Inden for dem behandler vi det altid som din indsigelse.',
    customer: 'Som logget ind kunde kan du bede om at se, hvad der er gemt om dig, få det slettet eller trække dit ja tilbage; et nej sletter det gemte.',
    rights: 'Dine øvrige rettigheder, såsom indsigt og sletning, er beskrevet i denne privatlivspolitik.',
    complain: 'Du har ret til at klage til en tilsynsmyndighed for databeskyttelse, især i det land, hvor du bor eller arbejder.',
  },
  'cs-CZ': {
    heading: 'Počítání návštěv',
    controller: 'Za počítání návštěv tohoto webu odpovídá {name} (správce).',
    address: 'Adresa: {address}.',
    contact: 'Kontakt: {contact}.',
    dpo: 'Pověřenec pro ochranu osobních údajů: {dpo}.',
    software: 'Návštěvy počítáme pomocí Adminium, softwaru, který běží na serveru pod naší kontrolou. Co započítá, se neposílá žádné jiné společnosti; pokud nám tento server provozuje poskytovatel hostingu, jedná jen podle našich pokynů.',
    noSale: 'To, co počítáme, neprodáváme ani nesdílíme a nepoužíváme to k reklamě.',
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
      measure: { name: 'Obrazovka a čtení', what: 'šířka vaší obrazovky, čas na stránce a jak daleko jste stránku posunuli, v rozmezích, měřené malým skriptem, jako součty' },
      clicks: { name: 'Kliknutí', what: 'na které odkazy a tlačítka se kliká, měřené malým skriptem, jako součty' },
      appScreens: { name: 'Obrazovky aplikace', what: 'které obrazovky naší aplikace se otevírají, jako součty' },
      perVisitor: { name: 'Pamatování vašich návštěv', what: 'které naše stránky jste viděli, zapamatované mezi návštěvami pomocí cookie; pošlete-li nám pak formulář, propojí se tyto stránky s e-mailovou adresou, kterou jste uvedli, a uloží se s vaší zprávou' },
      customer: { name: 'Co jste si prohlédli přihlášeni', what: 'dokud jste přihlášeni jako zákazník, záznamy, které jste si prohlédli, uložené u vašeho účtu' },
    },
    basisInterest: 'Právní základ: náš oprávněný zájem vědět, jak se web používá (čl. 6 odst. 1 písm. f) GDPR); můžete vznést námitku.',
    basisNotice: 'Právní základ: náš oprávněný zájem vědět, jak se web používá (čl. 6 odst. 1 písm. f) GDPR); řekneme vám to na stránce a můžete odmítnout.',
    basisConsent: 'Právní základ: váš souhlas (čl. 6 odst. 1 písm. a) GDPR; pro to, co se čte z vašeho zařízení nebo na něm ukládá, čl. 5 odst. 3 směrnice o soukromí a elektronických komunikacích, v Česku § 89 zákona o elektronických komunikacích, ve Spojeném království nařízení 6 PECR). Až když řeknete ano.',
    lowered: 'Mimo EU, EHP, Spojené království a Švýcarsko se to může počítat bez předchozího dotazu; i tak můžete odmítnout.',
    kept: 'Uchovává se {months} měsíců.',
    keptFew: { min: 2, max: 4, text: 'Uchovává se {months} měsíce.' },
    transient: 'Vaše síťová adresa se nikdy neukládá. Používáme ji jen během započítání vaší návštěvy: ke zjištění vaší země a, spolu s názvem vašeho prohlížeče a náhodným klíčem, který se na konci každého dne maže, k odhadu, kolik různých návštěvníků ten den přišlo. Aby se opětovné načtení nepočítalo dvakrát a aby šlo návštěvu přiřadit k webu, ze kterého přišla, uchovává se nečitelná podoba adresy v paměti nejvýše 30 minut.',
    totals: 'Měsíční součty se uchovávají trvale: {list}. Neobsahují nic o žádném návštěvníkovi.',
    totalsParts: {
      views: 'zobrazení za stránku',
      visitors: 'denní odhady různých návštěvníků sečtené za měsíc',
      source: 'weby, odkud návštěvy přišly',
      campaign: 'kampaně uvedené v jejich odkazech',
    },
    totalsFew: 'Web nebo kampaň, které se za měsíc objeví méně než {few}krát, se uchovají jen jako „ostatní“.',
    cookiesIntro: 'Cookies (nastavuje jen tento web, nikdy nikdo jiný):',
    cookieChoice: '{name}: pamatuje si vaše odpovědi k počítání návštěv, nastaví se jen, když odpovíte; {days} dní.',
    cookieVisitor: '{name}: pamatuje si vaše návštěvy, jen když jste řekli ano; {days} dní.',
    cookieOnly: 'Pokud jsme si vaše návštěvy pamatovali pomocí cookie, jen tento prohlížeč může ukázat, které návštěvy jsou vaše. Ke smazání použijte v tomto prohlížeči „Smazat mou historii“ v „Počítání návštěv“; smaže je i odvolání souhlasu. Bez cookie nepoznáme, které návštěvy byly vaše (čl. 11 GDPR).',
    object: 'Proti všemu, co o vašich návštěvách počítáme nad rámec prostých zobrazení stránek, můžete kdykoli vznést námitku a souhlas odvolat stejně snadno, jako jste ho dali: přes „Počítání návštěv“ v patičce každé stránky a volbu „Neměřit mé návštěvy“. Prostá zobrazení stránek se počítají dál, bez čehokoli o vás.',
    gpcOn: 'Pokud váš prohlížeč posílá Global Privacy Control nebo Do Not Track, bereme to jako vaši námitku, jako byste zvolili „Neměřit mé návštěvy“, pokud jste sami neřekli ano.',
    gpcOff: 'Mimo EU, EHP, Spojené království a Švýcarsko Global Privacy Control ani Do Not Track nečteme; použijte místo toho „Počítání návštěv“. Uvnitř nich to vždy bereme jako vaši námitku.',
    customer: 'Jako přihlášený zákazník můžete požádat o nahlédnutí do toho, co se o vás uložilo, o jeho výmaz nebo odvolat svůj souhlas; odmítnutí smaže, co bylo uloženo.',
    rights: 'Vaše další práva, například na přístup a výmaz, popisují tyto zásady ochrany osobních údajů.',
    complain: 'Máte právo podat stížnost u dozorového úřadu pro ochranu osobních údajů, zejména v zemi, kde žijete nebo pracujete.',
  },
  'ar-EG': {
    heading: 'إحصاء الزيارات',
    controller: '{name} مسؤول عن إحصاء زيارات هذا الموقع (المتحكم في البيانات).',
    address: 'العنوان: {address}.',
    contact: 'التواصل: {contact}.',
    dpo: 'مسؤول حماية البيانات: {dpo}.',
    software: 'نحصي الزيارات باستخدام Adminium، وهو برنامج يعمل على خادم نتحكم فيه. لا يُرسل ما يحصيه إلى أي شركة أخرى؛ وإذا كانت شركة استضافة تشغّل هذا الخادم لصالحنا، فإنها لا تتصرف إلا وفق تعليماتنا.',
    noSale: 'لا نبيع ما نحصيه ولا نشاركه، ولا نستخدمه للإعلان.',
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
      measure: { name: 'الشاشة والقراءة', what: 'عرض شاشتك والوقت على الصفحة ومدى التمرير، ضمن نطاقات، تقيسها شيفرة صغيرة، كمجاميع' },
      clicks: { name: 'النقرات', what: 'الروابط والأزرار التي يُنقر عليها، تقيسها شيفرة صغيرة، كمجاميع' },
      appScreens: { name: 'شاشات التطبيق', what: 'شاشات تطبيقنا التي تُفتح، كمجاميع' },
      perVisitor: { name: 'تذكّر زياراتك', what: 'صفحاتنا التي شاهدتها، تُتذكّر بين الزيارات بملف تعريف ارتباط؛ وإذا أرسلت إلينا نموذجًا بعد ذلك، تُربط هذه الصفحات بعنوان البريد الإلكتروني الذي قدّمته وتُحفظ مع رسالتك' },
      customer: { name: 'ما شاهدته أثناء تسجيل الدخول', what: 'أثناء تسجيل دخولك كعميل، السجلات التي شاهدتها، محفوظة مع حسابك' },
    },
    basisInterest: 'الأساس القانوني: مصلحتنا المشروعة في معرفة كيفية استخدام الموقع (المادة 6(1)(و) من اللائحة العامة لحماية البيانات)؛ ويحق لك الاعتراض.',
    basisNotice: 'الأساس القانوني: مصلحتنا المشروعة في معرفة كيفية استخدام الموقع (المادة 6(1)(و) من اللائحة العامة لحماية البيانات)؛ نخبرك بذلك في الصفحة ويمكنك الرفض.',
    basisConsent: 'الأساس القانوني: موافقتك (المادة 6(1)(أ) من اللائحة العامة لحماية البيانات؛ ولما يُقرأ من جهازك أو يُحفظ عليه، المادة 5(3) من توجيه الخصوصية الإلكترونية، وفي المملكة المتحدة اللائحة 6 من PECR). فقط بعد أن توافق.',
    lowered: 'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا قد يُحصى ذلك دون سؤالك أولًا؛ ويبقى بإمكانك الرفض.',
    kept: 'يُحفظ لمدة {months} شهرًا.',
    keptFew: { min: 3, max: 10, text: 'يُحفظ لمدة {months} أشهر.' },
    transient: 'لا يُخزَّن عنوان شبكتك أبدًا. نستخدمه فقط أثناء إحصاء زيارتك: لمعرفة دولتك، ومع اسم متصفحك ومفتاح عشوائي يُحذف في نهاية كل يوم، لتقدير عدد الزوار المختلفين في ذلك اليوم. ولكي لا تُحسب إعادة تحميل الصفحة مرتين، ولربط الزيارة بالموقع الذي جاءت منه، تُحفظ صيغة مموّهة منه في الذاكرة لمدة 30 دقيقة على الأكثر.',
    totals: 'تُحفظ المجاميع الشهرية دائمًا: {list}. ولا تتضمن شيئًا عن أي زائر.',
    totalsParts: {
      views: 'المشاهدات لكل صفحة',
      visitors: 'تقديرات الزوار المختلفين اليومية مجموعةً لكل شهر',
      source: 'المواقع التي جاءت منها الزيارات',
      campaign: 'الحملات المذكورة في روابطها',
    },
    totalsFew: 'الموقع أو الحملة التي تظهر أقل من {few} مرات في الشهر تُحفظ فقط تحت «أخرى».',
    cookiesIntro: 'ملفات تعريف الارتباط (يضعها هذا الموقع وحده، ولا تضعها أي جهة أخرى):',
    cookieChoice: '{name}: يتذكر إجاباتك بشأن إحصاء الزيارات، ولا يُوضع إلا عند إجابتك؛ {days} يومًا.',
    cookieVisitor: '{name}: يتذكر زياراتك، فقط بعد موافقتك؛ {days} يومًا.',
    cookieOnly: 'إذا تذكّرنا زياراتك بملف تعريف ارتباط، فلا يستطيع إلا ذلك المتصفح إظهار الزيارات التي تخصك. لحذفها، استخدم «حذف سجلي» ضمن «إحصاء الزيارات» في ذلك المتصفح؛ كما أن سحب موافقتك يحذفها أيضًا. ومن دون ملف تعريف الارتباط لا يمكننا معرفة الزيارات التي كانت لك (المادة 11 من اللائحة العامة لحماية البيانات).',
    object: 'يمكنك في أي وقت الاعتراض على كل ما نحصيه عن زياراتك بخلاف مشاهدات الصفحات المجردة، وسحب موافقتك بالسهولة نفسها التي أعطيتها بها: من خلال «إحصاء الزيارات» أسفل كل صفحة ثم اختيار «لا تقِس زياراتي». وتبقى مشاهدات الصفحات المجردة محسوبة، دون أي شيء عنك.',
    gpcOn: 'إذا أرسل متصفحك إشارة Global Privacy Control أو Do Not Track، نعاملها كاعتراض منك، كما لو أنك اخترت «لا تقِس زياراتي»، ما لم توافق بنفسك.',
    gpcOff: 'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا لا نقرأ إشارتي Global Privacy Control أو Do Not Track؛ استخدم «إحصاء الزيارات» بدلًا من ذلك. أما داخلها فنعاملها دائمًا كاعتراض منك.',
    customer: 'بصفتك عميلًا مسجّل الدخول يمكنك طلب الاطلاع على ما حُفظ عنك أو حذفه أو سحب موافقتك؛ والرفض يحذف ما حُفظ.',
    rights: 'حقوقك الأخرى، مثل الاطلاع والمحو، مبيّنة في إشعار الخصوصية هذا.',
    complain: 'يحق لك تقديم شكوى إلى سلطة رقابية لحماية البيانات، ولا سيما في البلد الذي تعيش أو تعمل فيه.',
  },
  'zh-CN': {
    heading: '访问统计',
    controller: '{name} 负责本网站的访问统计（数据控制者）。',
    address: '地址：{address}。',
    contact: '联系方式：{contact}。',
    dpo: '数据保护官：{dpo}。',
    software: '我们使用 Adminium 统计访问，这是一款运行在我们所控制的服务器上的软件。它统计的内容不会发送给任何其他公司；如果由托管公司为我们运行该服务器，该公司只按我们的指示行事。',
    noSale: '我们不会出售或共享我们统计的内容，也不会将其用于广告。',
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
      measure: { name: '屏幕与阅读', what: '您的屏幕宽度、页面停留时间和滚动深度，按区间划分，由一小段脚本测量，作为汇总' },
      clicks: { name: '点击', what: '哪些链接和按钮被点击，由一小段脚本测量，作为汇总' },
      appScreens: { name: '应用界面', what: '我们应用中哪些界面被打开，作为汇总' },
      perVisitor: { name: '记住您的访问', what: '您看过我们的哪些页面，通过 Cookie 在多次访问之间记住；如果您之后向我们提交表单，这些页面会与您填写的电子邮件地址关联，并与您的留言一起保存' },
      customer: { name: '您登录后查看的内容', what: '您以客户身份登录期间查看过的条目，保存在您的账户中' },
    },
    basisInterest: '法律依据：我们了解网站使用情况的正当利益（GDPR 第 6 条第 1 款 (f) 项）；您可以提出反对。',
    basisNotice: '法律依据：我们了解网站使用情况的正当利益（GDPR 第 6 条第 1 款 (f) 项）；我们会在页面上告知您，您可以拒绝。',
    basisConsent: '法律依据：您的同意（GDPR 第 6 条第 1 款 (a) 项；对于从您的设备读取或在其上保存的内容，适用《电子隐私指令》第 5 条第 3 款，在英国适用 PECR 第 6 条）。仅在您同意之后。',
    lowered: '在欧盟、欧洲经济区、英国和瑞士以外，此项可能未经事先询问即被统计；您仍可拒绝。',
    kept: '保存 {months} 个月。',
    transient: '您的网络地址从不被存储。我们只在统计您的访问时使用它：用于确定您所在的国家/地区；并与您的浏览器名称以及一个在每天结束时删除的随机密钥一起，用于估计当天有多少不同的访客。为避免刷新被重复统计，并将一次访问与其来源网站对应起来，它的一种混淆形式会在内存中保留最多 30 分钟。',
    totals: '月度汇总将永久保存：{list}。其中不含任何访客的信息。',
    totalsParts: {
      views: '每个页面的浏览量',
      visitors: '按月累加的每日不同访客估计',
      source: '访问来源的网站',
      campaign: '链接中注明的推广活动',
    },
    totalsFew: '一个月内出现少于 {few} 次的网站或推广活动只作为“其他”保存。',
    cookiesIntro: 'Cookie（仅由本网站设置，绝不由其他方设置）：',
    cookieChoice: '{name}：记住您对访问统计的回答，仅在您回答时设置；{days} 天。',
    cookieVisitor: '{name}：仅在您同意后记住您的访问；{days} 天。',
    cookieOnly: '如果我们通过 Cookie 记住了您的访问，只有该浏览器能显示哪些访问属于您。要删除它们，请在该浏览器中使用“访问统计”下的“删除我的记录”；撤回同意也会删除它们。没有该 Cookie，我们无法分辨哪些访问是您的（GDPR 第 11 条）。',
    object: '您可以随时反对我们对您的访问所做的单纯页面浏览以外的一切统计，并以与给予同意同样简便的方式撤回同意：使用每个页面底部的“访问统计”，并选择“不要统计我的访问”。单纯的页面浏览仍会被统计，但不含任何关于您的信息。',
    gpcOn: '如果您的浏览器发送 Global Privacy Control 或 Do Not Track 信号，我们将其视为您的反对，如同您选择了“不要统计我的访问”，除非您本人表示同意。',
    gpcOff: '在欧盟、欧洲经济区、英国和瑞士以外，我们不读取 Global Privacy Control 或 Do Not Track 信号；请改用“访问统计”。在这些地区以内，我们始终将其视为您的反对。',
    customer: '作为已登录的客户，您可以要求查看所保存的关于您的内容、将其删除或撤回同意；拒绝即删除已保存的内容。',
    rights: '您的其他权利，例如访问和删除，载于本隐私声明。',
    complain: '您有权向数据保护监管机构投诉，特别是您居住或工作所在国家的机构。',
  },
  'zh-TW': {
    heading: '造訪統計',
    controller: '{name} 負責本網站的造訪統計（資料控制者）。',
    address: '地址：{address}。',
    contact: '聯絡方式：{contact}。',
    dpo: '資料保護長：{dpo}。',
    software: '我們使用 Adminium 統計造訪，這是一款在我們所控制的伺服器上執行的軟體。它統計的內容不會傳送給任何其他公司；若由主機代管公司為我們執行該伺服器，該公司僅依我們的指示行事。',
    noSale: '我們不會出售或分享我們統計的內容，也不會將其用於廣告。',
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
      measure: { name: '螢幕與閱讀', what: '您的螢幕寬度、頁面停留時間與捲動深度，依區間劃分，由一小段指令碼測量，作為彙總' },
      clicks: { name: '點擊', what: '哪些連結與按鈕被點擊，由一小段指令碼測量，作為彙總' },
      appScreens: { name: '應用程式畫面', what: '我們應用程式中哪些畫面被開啟，作為彙總' },
      perVisitor: { name: '記住您的造訪', what: '您看過我們的哪些頁面，透過 Cookie 在多次造訪之間記住；若您之後向我們送出表單，這些頁面會與您填寫的電子郵件地址連結，並與您的訊息一併保存' },
      customer: { name: '您登入後檢視的內容', what: '您以客戶身分登入期間檢視過的項目，保存在您的帳戶中' },
    },
    basisInterest: '法律依據：我們了解網站使用情形的正當利益（GDPR 第 6 條第 1 項 (f) 款）；您可以提出異議。',
    basisNotice: '法律依據：我們了解網站使用情形的正當利益（GDPR 第 6 條第 1 項 (f) 款）；我們會在頁面上告知您，您可以拒絕。',
    basisConsent: '法律依據：您的同意（GDPR 第 6 條第 1 項 (a) 款；對於從您的裝置讀取或於其上保存的內容，適用《電子隱私指令》第 5 條第 3 項，在英國適用 PECR 第 6 條）。僅於您同意之後。',
    lowered: '在歐盟、歐洲經濟區、英國與瑞士以外，此項可能未經事先詢問即被統計；您仍可拒絕。',
    kept: '保存 {months} 個月。',
    transient: '您的網路位址從不被儲存。我們只在統計您的造訪時使用它：用於判斷您所在的國家/地區；並與您的瀏覽器名稱以及一個在每天結束時刪除的隨機金鑰一起，用於估計當天有多少不同的訪客。為避免重新整理被重複統計，並將一次造訪與其來源網站對應起來，它的一種混淆形式會在記憶體中保留最多 30 分鐘。',
    totals: '每月彙總將永久保存：{list}。其中不含任何訪客的資訊。',
    totalsParts: {
      views: '每個頁面的瀏覽次數',
      visitors: '按月加總的每日不同訪客估計',
      source: '造訪來源的網站',
      campaign: '連結中註明的行銷活動',
    },
    totalsFew: '一個月內出現少於 {few} 次的網站或行銷活動僅以「其他」保存。',
    cookiesIntro: 'Cookie（僅由本網站設定，絕不由其他方設定）：',
    cookieChoice: '{name}：記住您對造訪統計的回答，僅於您回答時設定；{days} 天。',
    cookieVisitor: '{name}：僅於您同意後記住您的造訪；{days} 天。',
    cookieOnly: '若我們透過 Cookie 記住了您的造訪，只有該瀏覽器能顯示哪些造訪屬於您。若要刪除，請在該瀏覽器中使用「造訪統計」下的「刪除我的紀錄」；撤回同意也會將其刪除。沒有該 Cookie，我們無法分辨哪些造訪是您的（GDPR 第 11 條）。',
    object: '您可以隨時反對我們對您的造訪所做的單純頁面瀏覽以外的一切統計，並以與給予同意同樣簡便的方式撤回同意：使用每個頁面底部的「造訪統計」，並選擇「不要統計我的造訪」。單純的頁面瀏覽仍會被統計，但不含任何關於您的資訊。',
    gpcOn: '若您的瀏覽器傳送 Global Privacy Control 或 Do Not Track 訊號，我們將其視為您的異議，如同您選擇了「不要統計我的造訪」，除非您本人表示同意。',
    gpcOff: '在歐盟、歐洲經濟區、英國與瑞士以外，我們不讀取 Global Privacy Control 或 Do Not Track 訊號；請改用「造訪統計」。在這些地區以內，我們一律將其視為您的異議。',
    customer: '作為已登入的客戶，您可以要求檢視所保存關於您的內容、將其刪除或撤回同意；拒絕即刪除已保存的內容。',
    rights: '您的其他權利，例如查閱與刪除，載於本隱私權聲明。',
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
      measure: { name: 'Measure the site', text: 'With a small script, measure your screen size, time on a page, how far you scroll, what you click and which screens of our app you open; and note the full address of the page that linked here. As totals only.', doing: 'measure the site with a small script' },
      remember: { name: 'Remember me between visits', text: 'Keep a cookie that remembers which of our pages you saw; if you send us a form, link those pages to it.', doing: 'remember you between visits' },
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
    text: 'Wählen Sie, was wir tun dürfen. Nichts davon ist aktiv, bevor Sie Ja sagen, und Sie können es jederzeit unter „Zählen von Besuchen“ am Fuß der Seite ändern.',
    acceptAll: 'Alle annehmen',
    rejectAll: 'Alle ablehnen',
    choose: 'Auswählen',
    save: 'Auswahl speichern',
    groups: {
      measure: { name: 'Die Website messen', text: 'Mit einem kleinen Skript Ihre Bildschirmgröße, die Zeit auf einer Seite, wie weit Sie scrollen, was Sie anklicken und welche Ansichten unserer App Sie öffnen, messen; und die vollständige Adresse der Seite notieren, die hierher verlinkt hat. Nur als Summen.', doing: 'die Website mit einem kleinen Skript messen' },
      remember: { name: 'Mich zwischen Besuchen merken', text: 'Ein Cookie speichern, das sich merkt, welche unserer Seiten Sie gesehen haben; senden Sie uns ein Formular, diese Seiten damit verknüpfen.', doing: 'Sie zwischen Besuchen wiedererkennen' },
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
      measure: { name: 'Mesurer le site', text: 'Avec un petit script, mesurer la taille de votre écran, le temps passé sur une page, jusqu’où vous faites défiler, ce sur quoi vous cliquez et les écrans de notre application que vous ouvrez ; et noter l’adresse complète de la page qui a mené ici. En totaux seulement.', doing: 'mesurer le site avec un petit script' },
      remember: { name: 'Se souvenir de moi entre deux visites', text: 'Garder un cookie qui mémorise les pages que vous avez vues ; si vous nous envoyez un formulaire, relier ces pages à celui-ci.', doing: 'vous reconnaître d’une visite à l’autre' },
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
      measure: { name: 'Måle webstedet', text: 'Med et lille script måle din skærmstørrelse, tiden på en side, hvor langt du ruller, hvad du klikker på, og hvilke skærme i vores app du åbner; og notere den fulde adresse på siden, der linkede hertil. Kun som summer.', doing: 'måle webstedet med et lille script' },
      remember: { name: 'Huske mig mellem besøg', text: 'Gemme en cookie, der husker, hvilke af vores sider du så; sender du os en formular, knytte de sider til den.', doing: 'huske dig mellem besøg' },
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
      measure: { name: 'Měřit web', text: 'Malým skriptem měřit velikost vaší obrazovky, čas na stránce, jak daleko stránku posunete, na co kliknete a které obrazovky naší aplikace otevřete; a zaznamenat úplnou adresu stránky, která sem odkázala. Jen jako součty.', doing: 'měřit web malým skriptem' },
      remember: { name: 'Pamatovat si mě mezi návštěvami', text: 'Uložit cookie, které si pamatuje, které naše stránky jste viděli; pošlete-li nám formulář, propojit tyto stránky s ním.', doing: 'pamatovat si vás mezi návštěvami' },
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
    title: 'هل تسمح لنا بقياس زيارتك؟',
    text: 'اختر ما تسمح لنا به. لا يُفعَّل شيء مما يلي قبل موافقتك، ويمكنك تغيير رأيك في أي وقت من «إحصاء الزيارات» أسفل الصفحة.',
    acceptAll: 'قبول الكل',
    rejectAll: 'رفض الكل',
    choose: 'اختيار',
    save: 'حفظ الاختيارات',
    groups: {
      measure: { name: 'قياس الموقع', text: 'باستخدام شيفرة صغيرة، قياس حجم شاشتك والوقت على الصفحة ومدى التمرير وما تنقر عليه وشاشات تطبيقنا التي تفتحها؛ وتسجيل العنوان الكامل للصفحة التي أحالت إلى هنا. كمجاميع فقط.', doing: 'قياس الموقع بنص برمجي صغير' },
      remember: { name: 'تذكّرني بين الزيارات', text: 'حفظ ملف تعريف ارتباط يتذكر صفحاتنا التي شاهدتها؛ وإذا أرسلت إلينا نموذجًا، ربط هذه الصفحات به.', doing: 'تذكّرك بين الزيارات' },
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
      measure: { name: '统计网站使用', text: '通过一小段脚本，测量您的屏幕尺寸、页面停留时间、滚动深度、您点击的内容以及您打开的我们应用中的界面；并记录链接到本站的页面的完整地址。仅作为汇总。', doing: '用一个小脚本统计网站使用' },
      remember: { name: '在多次访问之间记住我', text: '保留一个 Cookie，记住您看过我们的哪些页面；如果您向我们提交表单，将这些页面与该表单关联。', doing: '在多次访问之间记住您' },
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
      measure: { name: '統計網站使用', text: '透過一小段指令碼，測量您的螢幕尺寸、頁面停留時間、捲動深度、您點擊的內容以及您開啟的我們應用程式中的畫面；並記錄連結到本站之頁面的完整位址。僅作為彙總。', doing: '用一個小指令碼統計網站使用' },
      remember: { name: '在多次造訪之間記住我', text: '保留一個 Cookie，記住您看過我們的哪些頁面；若您向我們送出表單，將這些頁面與該表單連結。', doing: '在多次造訪之間記住您' },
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

/**
 * What the admin of a business established in the EU, the EEA, the UK or Switzerland reads beside every lowering
 * and in the typed-sentence dialog: the GDPR follows the business, so a lowering for visitors elsewhere is still
 * the controller's own decision under it (Art. 3(1) GDPR), and possibly under its own country's cookie rules.
 */
export const VISIT_LOWERING_WARNING: InEvery<string> = {
  'en-US': 'Your business is in the EU, the EEA, the UK or Switzerland. The GDPR, and possibly your own country\'s cookie rules, still apply to visitors elsewhere. Lowering this is your decision as the controller.',
  'de-DE': 'Ihr Unternehmen hat seinen Sitz in der EU, im EWR, im Vereinigten Königreich oder in der Schweiz. Die DSGVO und möglicherweise die Cookie-Regeln Ihres eigenen Landes gelten auch für Besucher anderswo. Dies abzusenken ist Ihre Entscheidung als Verantwortlicher.',
  'fr-FR': 'Votre entreprise est établie dans l’UE, l’EEE, au Royaume-Uni ou en Suisse. Le RGPD, et peut-être les règles de votre propre pays sur les cookies, s’appliquent aussi aux visiteurs d’ailleurs. L’abaisser est votre décision en tant que responsable du traitement.',
  'da-DK': 'Din virksomhed er etableret i EU, EØS, Storbritannien eller Schweiz. GDPR og muligvis dit eget lands cookieregler gælder stadig for besøgende andre steder. At sænke dette er din beslutning som dataansvarlig.',
  'cs-CZ': 'Vaše firma sídlí v EU, EHP, Spojeném království nebo Švýcarsku. GDPR a možná i pravidla vaší vlastní země pro cookies platí i pro návštěvníky odjinud. Toto snížení je vaše rozhodnutí jako správce.',
  'ar-EG': 'نشاطك التجاري قائم في الاتحاد الأوروبي أو المنطقة الاقتصادية الأوروبية أو المملكة المتحدة أو سويسرا. تظل اللائحة العامة لحماية البيانات، وربما قواعد ملفات تعريف الارتباط في بلدك، سارية على الزوار في أماكن أخرى. وخفض هذا قرارك بصفتك المتحكم في البيانات.',
  'zh-CN': '您的企业位于欧盟、欧洲经济区、英国或瑞士。GDPR，以及可能还有您本国的 Cookie 规则，仍然适用于其他地区的访客。降低此项是您作为数据控制者的决定。',
  'zh-TW': '您的企業位於歐盟、歐洲經濟區、英國或瑞士。GDPR，以及可能還有您本國的 Cookie 規則，仍然適用於其他地區的訪客。降低此項是您作為資料控制者的決定。',
};

/** The lowering warning in a language, English for one this package does not know. */
export function visitLoweringWarning(tag: Locale | string): string {
  return VISIT_LOWERING_WARNING[localeOf(tag)];
}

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

/** One group's words in one language: the banner's first layer and the group's own, its measures', and the shared lines. */
export interface VisitGroupWordsShown {
  title: string;
  lead: string;
  withYes: string;
  text: string;
  group: VisitBannerGroupWords;
  measures: Partial<Record<VisitMeasure, VisitMeasureWords>>;
  shared: Omit<VisitNoticeWords, 'measures'>;
}

/**
 * Every word a visitor answering one group is shown, in every language: what its version covers, and what the
 * wording ledger keeps with that version, so the words a "yes" was given to can be shown without this package.
 */
export function visitGroupWords(group: VisitGroup): InEvery<VisitGroupWordsShown> {
  const mine = VISIT_MEASURES.filter((id) => VISIT_MEASURE_GROUP[id] === group);
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const banner = VISIT_BANNER_WORDS[locale];
      const notice = VISIT_NOTICE_WORDS[locale];
      const shown: VisitGroupWordsShown = { title: banner.title, lead: banner.lead, withYes: banner.withYes, text: banner.text, group: banner.groups[group], measures: Object.fromEntries(mine.map((id) => [id, notice.measures[id]])), shared: sharedLines(notice) };
      return [locale, shown];
    }),
  ) as InEvery<VisitGroupWordsShown>;
}

/**
 * The version of one group's words: its revision and every word {@link visitGroupWords} gives, in every language. A
 * change to any of them asks that group's visitors again.
 */
export function visitWordingDigest(group: VisitGroup): string {
  return `w${String(VISIT_WORDING_REVISION[group])}-${digest(JSON.stringify(visitGroupWords(group)))}`;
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
 * heading, paragraphs and lists, in the reviewed words (see the header). In a
 * language the kit does not ship, the English with the words a person wrote
 * there laid over it, by id (`visitNotice.controller`, `kitWordsIn`).
 */
export function visitNotice(facts: VisitNoticeFacts, tag: Locale | string, written: Readonly<Record<string, string>> = {}): string {
  const locale = localeOf(tag);
  const words = isLocale(tag) ? VISIT_NOTICE_WORDS[locale] : (overlayWords(VISIT_NOTICE_WORDS['en-US'], 'visitNotice', written) as VisitNoticeWords);
  const on = measuresOn(facts);
  const has = (id: VisitMeasure): boolean => on.some((one) => one.id === id);
  const controller = facts.controller;
  const who = [fill(words.controller, { name: oneLine(controller.name) })];
  if (controller.address != null && controller.address.trim() !== '') who.push(fill(words.address, { address: oneLine(controller.address) }));
  if (controller.contact != null && controller.contact.trim() !== '') who.push(fill(words.contact, { contact: oneLine(controller.contact) }));
  if (controller.dpo != null && controller.dpo.trim() !== '') who.push(fill(words.dpo, { dpo: oneLine(controller.dpo) }));

  const blocks: string[] = [`## ${words.heading}`, who.join(' '), `${words.software} ${words.noSale}`];
  if (on.length > 0) {
    const items = on.map((one) => {
      const measure = words.measures[one.id];
      const basis = one.asking === 'yes' ? words.basisConsent : one.asking === 'notice' ? words.basisNotice : words.basisInterest;
      const parts = [`${measure.name}: ${measure.what}.`, basis, keptFor(words, one.months)];
      if (one.lowered === true && one.asking !== 'none') parts.push(words.lowered);
      return `- ${parts.join(' ')}`;
    });
    blocks.push(`${words.listIntro}\n\n${items.join('\n')}`);
  }
  blocks.push(words.transient);
  // What is kept for good, named part by part: only the measures on.
  const forGood = VISIT_TOTALS_MEASURES.filter(has);
  if (forGood.length > 0) {
    const list = new Intl.ListFormat(locale, { type: 'conjunction' }).format(forGood.map((id) => words.totalsParts[id]));
    const few = has('source') || has('campaign') ? ` ${fill(words.totalsFew, { few: VISIT_MONTH_FEW })}` : '';
    blocks.push(`${fill(words.totals, { list })}${few}`);
  }
  const visitorDays = facts.cookies.visitorDays ?? facts.cookies.days;
  const cookies = [`- ${fill(words.cookieChoice, { name: facts.cookies.choice, days: facts.cookies.days })}`];
  if (has('perVisitor')) cookies.push(`- ${fill(words.cookieVisitor, { name: facts.cookies.visitor, days: visitorDays })}`);
  blocks.push(`${words.cookiesIntro}\n\n${cookies.join('\n')}`);
  if (has('perVisitor')) blocks.push(words.cookieOnly);
  blocks.push([words.object, facts.honoursGpc ? words.gpcOn : words.gpcOff].join(' '));
  if (has('customer')) blocks.push(words.customer);
  blocks.push(words.rights);
  blocks.push(words.complain);
  return `${blocks.join('\n\n')}\n`;
}

/** "Kept for N months", in the form the language takes for that number. */
function keptFor(words: VisitNoticeWords, months: number): string {
  const few = words.keptFew;
  return fill(few !== undefined && months >= few.min && months <= few.max ? few.text : words.kept, { months });
}

/**
 * The banner's words in a language: the first layer, each group's name and sentence, and the footer's. In a
 * language the kit does not ship, the English with the words written there laid over it (`visitBanner.…`).
 */
export function visitBannerWords(tag: Locale | string, written: Readonly<Record<string, string>> = {}): VisitBannerWords {
  return isLocale(tag) ? VISIT_BANNER_WORDS[tag] : (overlayWords(VISIT_BANNER_WORDS['en-US'], 'visitBanner', written) as VisitBannerWords);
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
    cookies: [facts.cookies.choice, facts.cookies.visitor, facts.cookies.days, facts.cookies.visitorDays ?? facts.cookies.days],
  };
  return `n-${digest(JSON.stringify([normal, VISIT_GROUPS.map(visitWordingDigest)]))}`;
}
