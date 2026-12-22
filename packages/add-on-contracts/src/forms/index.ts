// SPDX-License-Identifier: MIT
/**
 * `@adminium/add-on-contracts/forms` — the forms vocabulary: a form's
 * definition and settings, the check an answer is held to, which questions
 * are shown, and the results counted.
 *
 * Both the engine and the forms add-on import it, so the builder's preview,
 * the page a stranger fills and the server's check can never disagree. Pure:
 * no I/O, no `node:` import.
 */
export { FORM_LANGUAGE_TAG, FORM_LANGUAGES, FORM_LANGUAGES_MAX, FORM_WORDS_MAX, formLanguageSchema, isFormLanguage, wordsSchema, type FormLanguage, type Words } from './words.js';

export {
  ENDING_ADD_ON_KEY,
  ENDING_PAGE_KEY,
  FORMS_VOCABULARY_VERSION,
  FORM_CHOICES_MAX,
  FORM_CHOICES_MIN,
  FORM_DEFINITION_CODES,
  FORM_ENDING_KINDS,
  FORM_FILES_MAX,
  FORM_FILE_KINDS,
  FORM_KINDS,
  FORM_QUESTIONS_MAX,
  FORM_QUESTION_KINDS,
  FORM_SECTIONS_MAX,
  FORM_TICK_PURPOSES,
  HEALTH_QUESTION_KINDS,
  SCALE_OF,
  QUIZ_QUESTION_KINDS,
  SHOW_IF_KINDS,
  choiceIdSchema,
  choiceSchema,
  dateQuestionSchema,
  fileQuestionSchema,
  formDefinitionSchema,
  formEndingSchema,
  formHealthSchema,
  formQuestionSchema,
  formSectionSchema,
  hiddenQuestionSchema,
  isHttpsAddress,
  longQuestionSchema,
  numberQuestionSchema,
  oneQuestionSchema,
  questionIdSchema,
  scoreQuestionSchema,
  sectionIdSchema,
  severalQuestionSchema,
  shortQuestionSchema,
  showIfSchema,
  starsQuestionSchema,
  tickQuestionSchema,
  type FormChoice,
  type FormDefinition,
  type FormDefinitionCode,
  type FormDefinitionInput,
  type FormEnding,
  type FormEndingKind,
  type FormFileKind,
  type FormHealth,
  type FormKind,
  type FormQuestion,
  type FormQuestionKind,
  type FormQuestionOf,
  type FormTickPurpose,
  type HealthQuestionKind,
  type QuizQuestionKind,
  type ShowIf,
} from './definition.js';

export {
  FORM_PER_HOUR_DEFAULT,
  FORM_PER_HOUR_MAX,
  FORM_TELL_MAX,
  SURVEY_STOP_AFTER_DAYS_DEFAULT,
  formBecomesSchema,
  formColumnRefSchema,
  formSettingsSchema,
  formTellSchema,
  keepsNames,
  type FormBecomes,
  type FormSettings,
  type FormSettingsInput,
} from './settings.js';

export { FORM_SETTINGS_CODES, parseForm, type Form, type FormIssue, type FormSettingsCode, type ParsedForm } from './parse.js';

export {
  ANSWER_NAME_MAX,
  EMAIL_MAX,
  FORM_ANSWER_CODES,
  HIDDEN_VALUE_MAX,
  UPLOAD_ID,
  WHOLE_ANSWER,
  checkAnswer,
  cleanText,
  isEmailAddress,
  isPhoneNumber,
  visibleQuestions,
  type CheckedAnswer,
  type FormAnswerCode,
  type FormAnswerValue,
  type FormAnswerValues,
} from './check.js';

export { recommendScoreOf, summarise, type FormSummary, type QuestionSummary } from './summary.js';

export {
  WEBSITES_MAX,
  WEBSITE_LINE_CODES,
  WEBSITE_LINE_MAX,
  WEBSITE_ORIGIN_MAX,
  checkWebsiteLine,
  checkWebsiteLines,
  isWebsiteOrigin,
  type WebsiteCheckContext,
  type WebsiteLine,
  type WebsiteLineCode,
} from './websites.js';

export { FORM_SLUG, FORM_SLUG_MAX, FORM_SLUGS_RESERVED, isFormSlug } from './slug.js';

export {
  QUIZ_ACCEPTED_LENGTH_MAX,
  QUIZ_ACCEPTED_MAX,
  QUIZ_ANSWER_TEXT_MAX,
  QUIZ_KEY_CODES,
  QUIZ_KEY_VERSION,
  QUIZ_POINTS_MAX,
  QUIZ_POOLS_MAX,
  drawQuiz,
  quizAnswersIssue,
  quizKeyEntrySchema,
  quizKeyIssues,
  quizKeySchema,
  quizPoolSchema,
  scoreAnswer,
  scoreQuiz,
  type QuizAnswer,
  type QuizAnswers,
  type QuizCopy,
  type QuizKey,
  type QuizKeyCode,
  type QuizKeyEntry,
  type QuizKeyEntryInput,
  type QuizKeyInput,
  type QuizKeyIssue,
  type QuizPool,
  type QuizQuestionScore,
  type QuizScore,
} from './quiz.js';
