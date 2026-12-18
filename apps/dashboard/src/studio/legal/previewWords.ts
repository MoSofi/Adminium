// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The words of the customer's page the preview draws a text inside: the
 * back link, the page's heading, the version chip and the legal band. They
 * are the APP's words in the language the preview shows (an English page, or
 * an Arabic one that runs right to left), not the console's, so they are not
 * console messages: they stay the same whatever language the owner reads
 * Studio in. The owner's own text keeps its own direction inside the page.
 */
import type { LegalKind } from './legalApi.js';

export type PreviewLanguage = 'en' | 'ar';

export interface PreviewWords {
  dir: 'ltr' | 'rtl';
  back: string;
  kinds: Record<LegalKind, string>;
  version: (number: number) => string;
  draft: (number: number) => string;
  band: string;
  empty: string;
}

export const PREVIEW_WORDS: Record<PreviewLanguage, PreviewWords> = {
  en: {
    dir: 'ltr',
    back: 'Back',
    kinds: { legal_notice: 'Legal notice', privacy: 'Privacy', terms: 'Terms', withdrawal_info: 'Withdrawal information', accessibility: 'Accessibility' },
    version: (number) => `Version ${String(number)}`,
    draft: (number) => `Draft preview · version ${String(number)}`,
    band: 'Legal links',
    empty: 'Nothing written yet.',
  },
  ar: {
    dir: 'rtl',
    back: 'العودة',
    kinds: { legal_notice: 'الإشعار القانوني', privacy: 'الخصوصية', terms: 'الشروط', withdrawal_info: 'معلومات الانسحاب', accessibility: 'إمكانية الوصول' },
    version: (number) => `الإصدار ${String(number)}`,
    draft: (number) => `معاينة المسودة · الإصدار ${String(number)}`,
    band: 'روابط قانونية',
    empty: 'لم يُكتب شيء بعد.',
  },
};
