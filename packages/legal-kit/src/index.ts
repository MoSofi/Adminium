// SPDX-License-Identifier: MIT
/**
 * `@adminiumjs/legal-kit`: the EU consumer-law parts Adminium apps share, so
 * each app builds its legal pages and its "Cancel a contract" door from one
 * source. Pure data and functions: the drawing stays in each app.
 *
 * The manifest builders are their own entry, `@adminiumjs/legal-kit/manifest`;
 * the legal pages' names (`labels`) are on both.
 * Product research, not legal advice.
 */
export { EU_LANGUAGES, LOCALES, isLocale, localeOf, type InEvery, type Locale } from './locales.js';
export { GUARANTEE, MODEL_FORM, modelFormFor, traderLine, type BusinessIdentity, type Guarantee, type ModelForm } from './texts.js';
export { GUARANTEE_NOTICE, NOTICE_LANGUAGES, noticeLanguageOf, noticeLink, type GuaranteeNoticeWords, type NoticeLanguage } from './guarantee-notice.js';
export { inline, linkable, parse, sectionsOf, TOC_FROM, written, type Block, type Inline, type Section } from './markdown.js';
export { EU_COLUMNS, EU_COUNTRIES, EU_SWITCH_FLOOR, euLegalSwitch, euOn, euOnFormula, isEuCountry, type EuColumns, type EuCountry } from './eu.js';
export {
  checkWithdrawal,
  fieldProblem,
  WITHDRAW_FIELDS,
  WITHDRAW_REQUIRED,
  WITHDRAW_SCOPES,
  type FieldProblem,
  type FieldRule,
  type WithdrawField,
  type WithdrawScope,
  type WithdrawValues,
} from './withdraw-form.js';
export { CANCEL_FIELDS, CANCEL_KINDS, cancelFieldProblem, checkCancellation, type CancelField, type CancelKind, type CancelValues } from './cancel-form.js';
export { LEGAL_NEED_WORDS, legalNeedLines, NEEDED_KINDS, type LegalNeedLines, type LegalNeedsFacts, type LegalNeedWords, type NeedKey, type NeededKind } from './needs.js';
export { labels, LANGUAGE_NAMES, type LabelKey, type Labels } from './manifest-words.js';
export { LEGAL_EMAIL_WORDS, type EmailForm, type LegalEmailWords, type ReceiptWords } from './email-words.js';
export {
  BUTTON_KINDS,
  BUTTON_WORDS,
  buttonWords,
  CANCEL_PAGE_WORDS,
  CHECKOUT_WORDS,
  CONTRACT_KINDS,
  EARLY_ACCESS_DIGITAL,
  EARLY_START_REQUEST,
  ECOMMERCE_STEPS,
  ecommerceSteps,
  FULL_STOP,
  NO_WITHDRAWAL,
  NO_WITHDRAWAL_BASIS,
  NO_WITHDRAWAL_REASONS,
  noWithdrawalLine,
  PAYMENT_WAYS,
  summaryHeading,
  WITHDRAWAL_BUTTONS,
  type ButtonKind,
  type CancelPageWords,
  type CheckoutWords,
  type ContractKind,
  type EcommerceInfo,
  type NoWithdrawalReason,
  type PaymentWay,
  type WithdrawalButtons,
} from './lines.js';
export {
  CONTRACT_POINTS,
  CONTRACT_STEP_WORDS,
  CONTRACT_STEPS_MAX,
  contractSteps,
  LANGUAGE_NAMES_IN,
  type CodeOfConduct,
  type ContractFacts,
  type ContractPage,
  type ContractPoint,
  type ContractStepWords,
  type ContractSteps,
} from './contract-steps.js';
export {
  VISIT_BANNER_WORDS,
  VISIT_GROUPS,
  VISIT_LOWERING_WARNING,
  VISIT_MEASURE_GROUP,
  VISIT_MEASURES,
  VISIT_MONTH_FEW,
  VISIT_NOTICE_WORDS,
  VISIT_TOTALS_MEASURES,
  VISIT_WORDING_AWAITS_LEGAL_READ,
  VISIT_WORDING_REVISION,
  visitBannerWords,
  visitGroupWords,
  visitLoweringWarning,
  visitNotice,
  visitNoticeVersion,
  visitWordingDigest,
  type VisitAsking,
  type VisitBannerGroupWords,
  type VisitBannerWords,
  type VisitGroup,
  type VisitGroupWordsShown,
  type VisitMeasure,
  type VisitMeasureWords,
  type VisitNoticeFacts,
  type VisitNoticeMeasure,
  type VisitNoticeWords,
  type VisitTotalsMeasure,
} from './visit-notice.js';
export { KIT_ENGLISH, KIT_LANGUAGES, KIT_LEGAL_SCOPE, KIT_WORD_SETS, kitSetIn, kitWords, kitWordsIn, shipsKitLanguage, type KitWordSet } from './kit-words.js';
