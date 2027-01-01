// SPDX-License-Identifier: MIT
/**
 * The EU's harmonised notice on the legal guarantee of conformity, which
 * whoever sells goods to consumers in the EU shows before the order since
 * 27 September 2026 (Directive 2011/83/EU, Art. 5(1)(e) and 6(1)(l), as
 * amended by Directive (EU) 2024/825; Commission Implementing Regulation (EU)
 * 2025/1960).
 *
 * The notice itself is a picture with fixed words and a fixed look, one file
 * per official EU language in this package's `notice` folder, exactly as the
 * Commission publishes them. Here is what goes with it: which file a language
 * gets, where its QR code leads (the guidelines want a link beside it), and
 * the words around it.
 *
 * Product research, not legal advice.
 */
import type { InEvery } from './locales.js';

/** The official EU languages, each with its own file (`@adminiumjs/legal-kit/notice/de.svg`). */
export const NOTICE_LANGUAGES = [
  'bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'ga', 'hr',
  'hu', 'it', 'lt', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'sl', 'sv',
] as const;
export type NoticeLanguage = (typeof NOTICE_LANGUAGES)[number];

/** The notice's file for a language tag (`de-AT` gets `de`), the English one where the EU has none. */
export function noticeLanguageOf(tag: string): NoticeLanguage {
  const language = tag.toLowerCase().split('-')[0];
  return NOTICE_LANGUAGES.find((one) => one === language) ?? 'en';
}

/** Where the notice's own link leads, in its language: to be shown as a link beside the notice. */
export function noticeLink(language: NoticeLanguage): string {
  const page = language === 'en' ? 'guarantees' : 'guarantees-returns';
  return `https://europa.eu/youreurope/citizens/consumers/shopping/${page}/index_${language}.htm`;
}

/** The words around the notice; the notice's own are in its file. */
export interface GuaranteeNoticeWords {
  /** The line that opens the notice, where it isn't shown open. */
  open: string;
  /** What the notice is, for who can't see it. */
  name: string;
  /** The link beside it (`noticeLink`). */
  more: string;
  /** Set where the EU has no notice in the language: says that it is shown in English. */
  translation: string | null;
}

export const GUARANTEE_NOTICE: InEvery<GuaranteeNoticeWords> = {
  'en-US': {
    open: 'Your legal guarantee rights',
    name: "The EU's notice on the legal guarantee",
    more: 'More about your rights on europa.eu',
    translation: null,
  },
  'de-DE': {
    open: 'Ihre gesetzlichen Gewährleistungsrechte',
    name: 'EU-Hinweis zur gesetzlichen Gewährleistung',
    more: 'Mehr zu Ihren Rechten auf europa.eu',
    translation: null,
  },
  'fr-FR': {
    open: 'Vos droits au titre de la garantie légale',
    name: 'Avis de l’UE sur la garantie légale',
    more: 'En savoir plus sur vos droits sur europa.eu',
    translation: null,
  },
  'da-DK': {
    open: 'Dine rettigheder efter den retlige garanti',
    name: 'EU’s meddelelse om den retlige garanti',
    more: 'Læs mere om dine rettigheder på europa.eu',
    translation: null,
  },
  'cs-CZ': {
    open: 'Vaše práva ze zákonné záruky',
    name: 'Oznámení EU o zákonné záruce',
    more: 'Více o vašich právech na europa.eu',
    translation: null,
  },
  'ar-EG': {
    open: 'حقوقك بموجب الضمان القانوني',
    name: 'إشعار الاتحاد الأوروبي بشأن الضمان القانوني',
    more: 'المزيد عن حقوقك على europa.eu',
    translation: 'لا يتوفر إشعار الاتحاد الأوروبي بالعربية، ولذلك يظهر بالإنجليزية.',
  },
  'zh-CN': {
    open: '您的法定保证权利',
    name: '欧盟关于法定保证的告知',
    more: '在 europa.eu 上详细了解您的权利',
    translation: '欧盟没有中文版告知，因此以英文显示。',
  },
  'zh-TW': {
    open: '您的法定保固權利',
    name: '歐盟關於法定保固的告知',
    more: '在 europa.eu 上詳細了解您的權利',
    translation: '歐盟沒有中文版告知，因此以英文顯示。',
  },
};
