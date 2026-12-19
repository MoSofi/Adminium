// SPDX-License-Identifier: MIT
/**
 * WHAT AN INSTALL STILL NEEDS OF ITS LEGAL TEXTS, IN WORDS: the lines an
 * app's own staff screen shows (a desk's Today, a till's back office) from
 * the needs Adminium reads out for the install (`GET /api/v1/legal/apps/<key>`
 * `needs`): a heading, a line per needed text that has none, one when nothing
 * names the business, one when earlier texts could not be copied yet, and
 * where to write them. The same words as Adminium's own Studio card, in every
 * language, so every app says it alike; the drawing stays the app's.
 *
 * Never a pause: nothing here stops an order or a booking.
 */
import { localeOf, type InEvery, type Locale } from './locales.js';

/** The texts an install can need. */
export const NEEDED_KINDS = ['legal_notice', 'privacy', 'terms', 'withdrawal_info', 'accessibility'] as const;
export type NeededKind = (typeof NEEDED_KINDS)[number];

/** What one line is about. */
export type NeedKey = NeededKind | 'identity' | 'import';

/** The needs as Adminium reads them out; an older server leaves `importFailed` out. */
export interface LegalNeedsFacts {
  /** The needed kinds with no published text. Unknown kinds are passed over. */
  missing: readonly string[];
  /** Nothing names the business the customers deal with. */
  identityMissing?: boolean | undefined;
  /** Copying the texts an earlier version of the app kept failed last time. */
  importFailed?: boolean | undefined;
}

export interface LegalNeedWords {
  title: string;
  legal_notice: string;
  privacy: string;
  terms: string;
  withdrawal_info: string;
  accessibility: string;
  identity: string;
  import: string;
  where: string;
}

/** The words, in every language: Adminium's Studio card's, so an app and Studio agree. */
export const LEGAL_NEED_WORDS: InEvery<LegalNeedWords> = {
  'en-US': {
    title: "Legal texts this app still needs",
    legal_notice: "no legal notice",
    privacy: "no privacy notice",
    terms: "no terms",
    withdrawal_info: "no withdrawal information",
    accessibility: "no accessibility statement",
    identity: "no business identity",
    import: "earlier texts not copied yet",
    where: "Write them in Adminium: Admin › Legal texts.",
  },
  'de-DE': {
    title: "Rechtstexte, die diese App noch braucht",
    legal_notice: "kein Impressum",
    privacy: "keine Datenschutzerklärung",
    terms: "keine AGB",
    withdrawal_info: "keine Widerrufsbelehrung",
    accessibility: "keine Erklärung zur Barrierefreiheit",
    identity: "keine Angaben zum Unternehmen",
    import: "bisherige Texte noch nicht übernommen",
    where: "Schreiben Sie sie im Adminium unter Verwaltung › Rechtstexte.",
  },
  'fr-FR': {
    title: "Textes juridiques dont cette application a encore besoin",
    legal_notice: "pas de mentions légales",
    privacy: "pas de politique de confidentialité",
    terms: "pas de conditions générales",
    withdrawal_info: "pas d’informations sur la rétractation",
    accessibility: "pas de déclaration d’accessibilité",
    identity: "pas d’informations sur l’entreprise",
    import: "textes précédents pas encore repris",
    where: "Rédigez-les dans Adminium : Administration › Textes juridiques.",
  },
  'da-DK': {
    title: "Juridiske tekster, som denne app stadig mangler",
    legal_notice: "ingen juridisk meddelelse",
    privacy: "ingen privatlivspolitik",
    terms: "ingen handelsbetingelser",
    withdrawal_info: "ingen fortrydelsesoplysninger",
    accessibility: "ingen tilgængelighedserklæring",
    identity: "ingen virksomhedsoplysninger",
    import: "tidligere tekster ikke overført endnu",
    where: "Skriv dem i Adminium: Administration › Juridiske tekster.",
  },
  'cs-CZ': {
    title: "Právní texty, které tato aplikace ještě potřebuje",
    legal_notice: "žádné právní informace",
    privacy: "žádné zásady ochrany osobních údajů",
    terms: "žádné obchodní podmínky",
    withdrawal_info: "žádné poučení o odstoupení od smlouvy",
    accessibility: "žádné prohlášení o přístupnosti",
    identity: "žádné údaje o firmě",
    import: "dřívější texty zatím nepřevzaty",
    where: "Napište je v Adminiu: Administrace › Právní texty.",
  },
  'ar-EG': {
    title: "النصوص القانونية التي لا يزال هذا التطبيق بحاجة إليها",
    legal_notice: "بلا إشعار قانوني",
    privacy: "بلا إشعار خصوصية",
    terms: "بلا شروط",
    withdrawal_info: "بلا معلومات انسحاب",
    accessibility: "بلا بيان إمكانية الوصول",
    identity: "بلا بيانات نشاط تجاري",
    import: "لم تُنسخ النصوص السابقة بعد",
    where: "اكتبها في Adminium: لوحة الإدارة › النصوص القانونية.",
  },
  'zh-CN': {
    title: "该应用仍需要的法律文本",
    legal_notice: "没有法律声明",
    privacy: "没有隐私声明",
    terms: "没有条款",
    withdrawal_info: "没有撤回信息",
    accessibility: "没有无障碍声明",
    identity: "没有商家信息",
    import: "之前的文本尚未复制",
    where: "请在 Adminium 中填写：管理后台 › 法律文本。",
  },
  'zh-TW': {
    title: "此應用程式仍需要的法律文字",
    legal_notice: "沒有法律聲明",
    privacy: "沒有隱私權聲明",
    terms: "沒有條款",
    withdrawal_info: "沒有撤回資訊",
    accessibility: "沒有無障礙聲明",
    identity: "沒有商家資訊",
    import: "先前的文字尚未複製",
    where: "請在 Adminium 中填寫：管理後台 › 法律文本。",
  },
};

export interface LegalNeedLines {
  /** The heading: "Legal texts this app still needs". */
  title: string;
  /** One line per need, in the order Adminium gave them, then the business, then the copy. */
  lines: { key: NeedKey; text: string }[];
  /** Where they are written: "Write them in Adminium: Admin › Legal texts." */
  where: string;
}

const isNeeded = (kind: string): kind is NeededKind => (NEEDED_KINDS as readonly string[]).includes(kind);

/** The lines to show for an install's needs, in a language; null when it needs nothing. */
export function legalNeedLines(needs: LegalNeedsFacts | null | undefined, locale: Locale | string): LegalNeedLines | null {
  if (needs === null || needs === undefined) return null;
  const words = LEGAL_NEED_WORDS[localeOf(locale)];
  const kinds = [...new Set(needs.missing.filter(isNeeded))];
  const lines: LegalNeedLines['lines'] = kinds.map((kind) => ({ key: kind, text: words[kind] }));
  if (needs.identityMissing === true) lines.push({ key: 'identity', text: words.identity });
  if (needs.importFailed === true) lines.push({ key: 'import', text: words.import });
  return lines.length === 0 ? null : { title: words.title, lines, where: words.where };
}
