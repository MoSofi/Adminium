// SPDX-License-Identifier: MIT
/**
 * @adminium/i18n — 8-locale registry, i18next+ICU runtime factory, Intl
 * formatter layer, RTL utils. Framework-free; React bindings live in
 * the `@adminium/i18n/react` entry.
 */
export const PACKAGE_NAME = '@adminium/i18n';

export {
  BUILTIN_LOCALE_IDS,
  LOCALES,
  LOCALE_ID_RE,
  LOCALE_IDS,
  allLocales,
  availableLocales,
  dirForLocale,
  intlTagForLocale,
  isBuiltinLocaleId,
  isLocaleId,
  isRtlLocale,
  localeEntry,
  localeFromTag,
  pluralCategoriesForLocale,
  resetRuntimeLocales,
  setRuntimeLocales,
  tagForLocale,
  tagFromLocaleId,
} from './locales.js';
export type { BuiltinLocaleId, LocaleEntry, LocaleId, RuntimeLocaleEntry } from './locales.js';

export { createI18n, switchLocale } from './create-i18n.js';
export {
  createI18nWithOverrides,
  mergeOverrides,
  overrideTag,
  rebuildWithOverrides,
} from './overrides.js';
export type { CreateI18nWithOverridesOptions, OverrideMap } from './overrides.js';
export {
  clearFormatFailures,
  formatFailures,
  recordFormatFailure,
} from './format-errors.js';
export type { FormatFailure } from './format-errors.js';
export type { BundleLoader, CreateI18nOptions, I18nInstance } from './create-i18n.js';

// The namespace axis comes from the DATA-FREE module (./resources/namespaces.js).
// Re-exporting it from ./resources/index.js instead would put the complete
// en-US catalogue — the deferred `studio` bundle included — one unshaken
// binding away from every consumer's entry chunk.
export {
  DEFERRED_NAMESPACES,
  EAGER_NAMESPACES,
  NAMESPACES,
  COMMON_DEFERRED_GROUPS,
  DEFERRED_GROUPS,
  ERRORS_DEFERRED_GROUPS,
  UI_DEFERRED_GROUPS,
} from './resources/namespaces.js';
// The widget and template words: loaded on demand (a dynamic import — only the loader is in the entry).
export { hasUiWords, hasWords, uiWordsReady, wordsReady } from './ui-words.js';
export type {
  DeferredNamespace,
  EagerNamespace,
  Namespace,
  ResourceBundle,
} from './resources/namespaces.js';
export { loadLocaleBundle } from './resources/lazy.js';

// NOTE: the key index (`./keys.js`), the write validator
// (`./validate-message.js`), the generated a11y-critical key list
// (`./a11y-keys.js`) and the complete en-US catalogue (`EN_US_RESOURCES`) are
// deliberately NOT re-exported here. They are EDIT-TIME concerns — only the
// server's translation routes, the editor and the parity gate need them — and
// neither the 458-entry `Set` literal nor the catalogue is something Rollup
// will drop from the dashboard's entry chunk just because nothing references
// it. Import them from `@adminium/i18n/editing` and `@adminium/i18n/resources`
// instead; the dashboard's entry budget (`check-entry-budget.mjs`) is why.
//
// `EN_US_RESOURCES` was here until and it is exactly what that NOTE
// predicted: re-exported from the barrel, the deferred `studio` bundle stayed
// in the entry chunk — and worse, it dragged `overrides.ts`'s DYNAMIC import
// of the same module in with it, because a module that is also statically
// reachable cannot be split out. Removing the one line moved 46 KB.

export { formatFallback } from './fallback.js';

export {
  bumpI18nRevision,
  getI18nRevision,
  resetI18nRevision,
  subscribeI18nRevision,
} from './revision.js';

export { REVIEW_STATUS, isReviewed, reviewedFraction } from './review-status.js';
export type { LocaleReview, ReviewCoverage } from './review-status.js';

export { getFormatters, latnDataTag, weekInfo } from './format/index.js';
export type { FmtContext, Formatters, WeekInfo } from './format/index.js';
