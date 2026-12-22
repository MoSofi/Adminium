// SPDX-License-Identifier: MIT
/**
 * A FORM'S DEFINITION: what the forms add-on's builder writes and the engine
 * draws, checks and stores answers against.
 *
 * The engine reads every form for a stranger (no add-on code runs for one),
 * so this one schema is the whole of what a form may say: the eleven question
 * kinds and their own checks, "show if" on an earlier answer, sections, a
 * version of every text per language, the agreement tick with its wording's
 * version, the hidden source field, and the ending. The builder previews with
 * it and the engine parses with it at publish and at every draw, so the two
 * can never disagree.
 *
 * A refusal is a CODE at a path, never a sentence: the dashboard and the
 * stranger's page word it in the reader's language. The codes this file adds
 * are in {@link FORM_DEFINITION_CODES}; the rest are Zod's own
 * (`invalid_type`, `too_big`, …).
 *
 * Pure: no I/O.
 */
import { z } from 'zod';

import { FORM_FILES_MAX, SCALE_OF } from './scales.js';
import { FORM_LANGUAGES_MAX, FORM_WORDS_MAX, formLanguageSchema, wordsSchema, type FormLanguage, type Words } from './words.js';

export { FORM_FILES_MAX, SCALE_OF };

/** The version of this vocabulary. A form says which one it was written in (`v`). */
export const FORMS_VOCABULARY_VERSION = 1;

/** The most questions, sections and choices a form holds. */
export const FORM_QUESTIONS_MAX = 60;
export const FORM_SECTIONS_MAX = 12;
export const FORM_CHOICES_MIN = 2;
export const FORM_CHOICES_MAX = 30;

/** The eleven kinds of question. */
export const FORM_QUESTION_KINDS = ['short', 'long', 'one', 'several', 'date', 'number', 'score', 'stars', 'file', 'tick', 'hidden'] as const;
export type FormQuestionKind = (typeof FORM_QUESTION_KINDS)[number];

/**
 * The kinds of form: a `form` (an answer that may become a row), a `survey`
 * (answers counted), a `quiz` (a student's attempt, scored by the engine
 * against a key it keeps apart) and `health` (what a signed-in person says
 * of their health, for one app, under a consent of its own). Neither a quiz
 * nor a health form is ever served by a forms door: a quiz's questions leave
 * the server only through an app's quiz door, after the quiz opens, and only
 * the ones drawn for that attempt; a health form's only to a person signed in
 * to the app it is for, and its answers are kept apart from every other.
 */
export const FORM_KINDS = ['form', 'survey', 'quiz', 'health'] as const;
export type FormKind = (typeof FORM_KINDS)[number];

/**
 * The kinds of question a quiz asks: a pick of one or of several, a short
 * answer, a number (each scored by the engine), and a long answer (an essay,
 * marked by a teacher).
 */
export const QUIZ_QUESTION_KINDS = ['one', 'several', 'short', 'number', 'long'] as const satisfies readonly FormQuestionKind[];
export type QuizQuestionKind = (typeof QUIZ_QUESTION_KINDS)[number];

/**
 * The kinds of question a health form asks. No file (a doctor's letter is
 * nobody's to collect here), no agreement to anything else, no score, and
 * nothing filled from the page's address.
 */
export const HEALTH_QUESTION_KINDS = ['short', 'long', 'one', 'several', 'date', 'number'] as const satisfies readonly FormQuestionKind[];
export type HealthQuestionKind = (typeof HEALTH_QUESTION_KINDS)[number];

/** The kinds a "show if" may name: the ones whose answer is a pick or a number. */
export const SHOW_IF_KINDS = ['one', 'several', 'score', 'stars', 'number'] as const satisfies readonly FormQuestionKind[];

/**
 * The two purposes a tick may give consent for. A closed list on purpose: the
 * unsubscribe page, the audience and the stop list know these two and no
 * others (the manifest's `CONSENT_PURPOSES` is the same list).
 */
export const FORM_TICK_PURPOSES = ['newsletter', 'surveys'] as const;
export type FormTickPurpose = (typeof FORM_TICK_PURPOSES)[number];

/** The kinds of file a file question may take: pictures, PDF and plain text only. */
export const FORM_FILE_KINDS = ['pdf', 'jpg', 'png', 'text'] as const;
export type FormFileKind = (typeof FORM_FILE_KINDS)[number];

/** Codes this file refuses a definition with, beside Zod's own. */
export const FORM_DEFINITION_CODES = [
  /** Two questions, sections, choices of one question or hidden fields share an id (or a parameter). */
  'id-duplicate',
  'languages-duplicate',
  /** The default language is not one the form lists. */
  'default-language',
  /** A listed language has no version of this text (the path ends in the language). */
  'words-missing',
  /** A text has a version in a language the form does not list. */
  'words-unlisted',
  'section-unknown',
  /** Questions without a section come first, then each section's in the sections' order. */
  'section-order',
  /** A "show if" names no question of the form. */
  'show-if-unknown',
  /** A "show if" names its own question or a later one. */
  'show-if-forward',
  /** A "show if" names a question whose kind it cannot test. */
  'show-if-kind',
  /** A "show if" gives no test, more than one, or one its question's kind does not take. */
  'show-if-test',
  /** A "show if" names a choice its question does not have. */
  'show-if-choice',
  /** A "show if" names a number its question can never hold. */
  'show-if-range',
  /** A hidden field is never shown, so it has no "show if". */
  'hidden-show-if',
  /** A hidden field is filled from the page's address, so nobody can be asked for it. */
  'hidden-required',
  /** An agreement is given freely: a tick is never required. */
  'tick-required',
  /** Two ticks give consent for one purpose. */
  'tick-purpose-twice',
  /**
   * A tick that waits for the click in a confirmation mail, on a form that
   * asks for no e-mail address (a short answer that checks for one): the
   * mail has nowhere to go, so the yes could never be proved.
   */
  'tick-confirm-email',
  /** `recommend` marks a survey's score; a form has none. */
  'recommend-on-form',
  'recommend-twice',
  /** Surveys take no files. */
  'survey-file',
  /** Surveys sign nobody up. */
  'survey-tick',
  /** A several-choice question's least and most picks do not fit its choices. */
  'several-picks',
  /** A number question's least is above its most. */
  'number-bounds',
  'file-kinds-duplicate',
  /** A question marked as the e-mail address checks for one. */
  'role-email-check',
  /** The page an ending sends to is not an https address. */
  'ending-https',
  /** A quiz asks only questions the engine scores or a teacher marks ({@link QUIZ_QUESTION_KINDS}). */
  'quiz-question-kind',
  /** A quiz's questions are drawn and ordered per attempt, so none is shown on another's answer. */
  'quiz-show-if',
  /** A quiz's questions are drawn and ordered per attempt, so it has no sections. */
  'quiz-sections',
  /** A health form says which app it is for, and the consent it is answered under (`health`). */
  'health-missing',
  /** Only a health form has a `health` part. */
  'health-on-form',
  /** A health form asks only {@link HEALTH_QUESTION_KINDS}. */
  'health-question-kind',
  /** A health form never asks who somebody is: that is known from their sign-in. */
  'health-identity',
] as const;
export type FormDefinitionCode = (typeof FORM_DEFINITION_CODES)[number];

export const questionIdSchema = z.string().regex(/^q[a-z0-9]{1,15}$/, 'a question id is q and 1 to 15 lower-case letters or digits');
export const sectionIdSchema = z.string().regex(/^s[a-z0-9]{1,15}$/, 'a section id is s and 1 to 15 lower-case letters or digits');
/** A choice's id: what an answer stores, so a column a form fills may take it as it is. */
export const choiceIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, 'a choice id is 1 to 40 lower-case letters, digits, _ or -');

/** The one test a "show if" makes of an earlier answer. */
export const showIfSchema = z
  .object({
    question: questionIdSchema,
    /** A pick of a one-choice question, or a score, a star count or a number. */
    is: z.union([choiceIdSchema, z.number()]).optional(),
    /** A several-choice question's picks include this choice. */
    includes: choiceIdSchema.optional(),
    atLeast: z.number().optional(),
    atMost: z.number().optional(),
  })
  .strict();
export type ShowIf = z.infer<typeof showIfSchema>;

export const choiceSchema = z.object({ id: choiceIdSchema, label: wordsSchema(FORM_WORDS_MAX.choice) }).strict();
export type FormChoice = z.infer<typeof choiceSchema>;

/** What every question has. */
const base = {
  id: questionIdSchema,
  label: wordsSchema(FORM_WORDS_MAX.label),
  help: wordsSchema(FORM_WORDS_MAX.help).optional(),
  required: z.boolean().default(false),
  /** The section it sits in; absent, it sits before the first. */
  section: sectionIdSchema.optional(),
  showIf: showIfSchema.optional(),
};

/** A bound a number question may say: a sensible magnitude, so a stored answer fits any number column. */
const NUMBER_MAGNITUDE = 1e12;
const bound = z.number().min(-NUMBER_MAGNITUDE).max(NUMBER_MAGNITUDE);

export const shortQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('short'),
    /** The answer must be an e-mail address, or a phone number. */
    check: z.enum(['email', 'phone']).optional(),
    maxLength: z.number().int().min(1).max(500).default(200),
    /** What the answer is of the person: the engine keeps the name and the e-mail address on the answer itself. */
    role: z.enum(['name', 'email', 'company']).optional(),
  })
  .strict();

export const longQuestionSchema = z.object({ ...base, kind: z.literal('long'), maxLength: z.number().int().min(1).max(5000).default(2000) }).strict();

const choices = z.array(choiceSchema).min(FORM_CHOICES_MIN).max(FORM_CHOICES_MAX);

export const oneQuestionSchema = z.object({ ...base, kind: z.literal('one'), choices }).strict();

export const severalQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('several'),
    choices,
    /** The fewest and the most picks an answer may make. */
    min: z.number().int().min(1).max(FORM_CHOICES_MAX).optional(),
    max: z.number().int().min(1).max(FORM_CHOICES_MAX).optional(),
  })
  .strict();

export const dateQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('date'),
    /** The earliest day an answer may name, counted in the business's time zone. */
    from: z.enum(['any', 'today', 'tomorrow']).default('any'),
  })
  .strict();

export const numberQuestionSchema = z.object({ ...base, kind: z.literal('number'), min: bound.optional(), max: bound.optional(), whole: z.boolean().optional() }).strict();

export const scoreQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('score'),
    /** "How likely are you to recommend us?": the survey's one score its results call the recommend score. */
    recommend: z.boolean().optional(),
  })
  .strict();

export const starsQuestionSchema = z.object({ ...base, kind: z.literal('stars') }).strict();

export const fileQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('file'),
    /** The largest file taken, in megabytes, per file. */
    maxMb: z.number().int().min(1).max(10),
    kinds: z.array(z.enum(FORM_FILE_KINDS)).min(1).max(FORM_FILE_KINDS.length),
    /** Up to {@link FORM_FILES_MAX} files; absent, one. */
    many: z.boolean().optional(),
  })
  .strict();

/**
 * The agreement tick. Its `label` IS the wording the visitor agrees to, and
 * its version is what the consent log keeps with the yes. It is never ticked
 * before the visitor ticks it, so the vocabulary has no default value for it.
 */
export const tickQuestionSchema = z
  .object({
    ...base,
    label: wordsSchema(FORM_WORDS_MAX.wording),
    kind: z.literal('tick'),
    purpose: z.enum(FORM_TICK_PURPOSES),
    wordingVersion: z.number().int().min(1),
    wordingChangedAt: z.iso.date(),
    /** A yes waits for the click in a confirmation mail (on by default). */
    confirm: z.boolean().default(true),
  })
  .strict();

/** The hidden source field: filled from the page address's query (`?from=flyer`), never shown. */
export const hiddenQuestionSchema = z
  .object({
    ...base,
    kind: z.literal('hidden'),
    param: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/, 'a parameter is 1 to 32 lower-case letters, digits or _'),
  })
  .strict();

export const formQuestionSchema = z.discriminatedUnion('kind', [
  shortQuestionSchema,
  longQuestionSchema,
  oneQuestionSchema,
  severalQuestionSchema,
  dateQuestionSchema,
  numberQuestionSchema,
  scoreQuestionSchema,
  starsQuestionSchema,
  fileQuestionSchema,
  tickQuestionSchema,
  hiddenQuestionSchema,
]);
export type FormQuestion = z.infer<typeof formQuestionSchema>;
export type FormQuestionOf<K extends FormQuestionKind> = Extract<FormQuestion, { kind: K }>;

export const formSectionSchema = z.object({ id: sectionIdSchema, title: wordsSchema(FORM_WORDS_MAX.section) }).strict();

/** Whether a text is an https address with a host and no user name or password in it. */
export function isHttpsAddress(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const url = new URL(text);
  return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
}

/**
 * What a health form is answered under: the app it is for, and the words of
 * its own consent, with their version. The box is drawn unticked, alone,
 * under the questions; the person's yes is kept with the version they saw.
 */
export const formHealthSchema = z
  .object({
    /** The key of the app whose people answer it. */
    app: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an app key'),
    consent: wordsSchema(FORM_WORDS_MAX.wording),
    /** One more each time the consent's words change: a yes to an older one is asked for again. */
    version: z.number().int().min(1),
  })
  .strict();
export type FormHealth = z.infer<typeof formHealthSchema>;

/** The kinds of ending a form may have, in the order the builder offers them. */
export const FORM_ENDING_KINDS = ['words', 'page', 'landing'] as const;
export type FormEndingKind = (typeof FORM_ENDING_KINDS)[number];

/** A row's key, as a landing ending names its page: letters, digits, `_` and `-` (the landing vocabulary's own rule). */
export const ENDING_PAGE_KEY = /^[A-Za-z0-9_-]{1,64}$/;
/** An add-on's key, as a landing ending names the pages add-on: the manifest's key rule. */
export const ENDING_ADD_ON_KEY = /^[a-z][a-z0-9-]{1,79}$/;

/**
 * What a visitor sees after sending:
 *  - `words`: the owner's words;
 *  - `page`: another page, by its absolute https address;
 *  - `landing`: one of the business's own landing pages, by its row key in
 *    the pages add-on named (`addOn`). The engine turns it into the page's
 *    address on the host the form is served on, each time it serves the form,
 *    so a page's new address or host never breaks it; a page that is not
 *    live is met by the form's default thanks instead.
 */
export const formEndingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('words'), words: wordsSchema(FORM_WORDS_MAX.ending) }).strict(),
  z.object({ kind: z.literal('page'), url: z.string().min(1).max(2048) }).strict(),
  z.object({ kind: z.literal('landing'), page: z.string().regex(ENDING_PAGE_KEY, 'a page key'), addOn: z.string().regex(ENDING_ADD_ON_KEY, 'an add-on key') }).strict(),
]);
export type FormEnding = z.infer<typeof formEndingSchema>;

const definitionShape = z
  .object({
    v: z.literal(FORMS_VOCABULARY_VERSION),
    kind: z.enum(FORM_KINDS),
    languages: z.array(formLanguageSchema).min(1).max(FORM_LANGUAGES_MAX),
    defaultLanguage: formLanguageSchema,
    title: wordsSchema(FORM_WORDS_MAX.title),
    intro: wordsSchema(FORM_WORDS_MAX.intro).optional(),
    sections: z.array(formSectionSchema).max(FORM_SECTIONS_MAX).optional(),
    questions: z.array(formQuestionSchema).min(1).max(FORM_QUESTIONS_MAX),
    ending: formEndingSchema,
    /** On a health form alone: the app it is for, and its consent. */
    health: formHealthSchema.optional(),
  })
  .strict();

type Path = (string | number)[];
type Report = (code: FormDefinitionCode, path: Path) => void;
type DefinitionShape = z.infer<typeof definitionShape>;

/** The kinds of test each kind of question takes in a "show if". */
const TESTS_OF: Readonly<Record<(typeof SHOW_IF_KINDS)[number], readonly ('is' | 'includes' | 'atLeast' | 'atMost')[]>> = {
  one: ['is'],
  several: ['includes'],
  score: ['is', 'atLeast', 'atMost'],
  stars: ['is', 'atLeast', 'atMost'],
  number: ['is', 'atLeast', 'atMost'],
};


/** Every text of the definition, with its path, to hold against the form's languages. */
function textsOf(d: DefinitionShape): { words: Words; path: Path }[] {
  const out: { words: Words; path: Path }[] = [{ words: d.title, path: ['title'] }];
  if (d.intro !== undefined) out.push({ words: d.intro, path: ['intro'] });
  (d.sections ?? []).forEach((section, s) => out.push({ words: section.title, path: ['sections', s, 'title'] }));
  d.questions.forEach((question, q) => {
    out.push({ words: question.label, path: ['questions', q, 'label'] });
    if (question.help !== undefined) out.push({ words: question.help, path: ['questions', q, 'help'] });
    if (question.kind === 'one' || question.kind === 'several') {
      question.choices.forEach((choice, c) => out.push({ words: choice.label, path: ['questions', q, 'choices', c, 'label'] }));
    }
  });
  if (d.ending.kind === 'words') out.push({ words: d.ending.words, path: ['ending', 'words'] });
  if (d.health !== undefined) out.push({ words: d.health.consent, path: ['health', 'consent'] });
  return out;
}

/** The rules across a definition's parts, each a code at a path. */
function definitionIssues(d: DefinitionShape, report: Report): void {
  // Languages: listed once, the default among them, and every text in exactly those.
  const listed = new Set<FormLanguage>(d.languages);
  if (listed.size !== d.languages.length) report('languages-duplicate', ['languages']);
  if (!listed.has(d.defaultLanguage)) report('default-language', ['defaultLanguage']);
  for (const { words, path } of textsOf(d)) {
    for (const language of listed) if (words[language] === undefined) report('words-missing', [...path, language]);
    for (const language of Object.keys(words) as FormLanguage[]) if (!listed.has(language)) report('words-unlisted', [...path, language]);
  }

  // Sections: unique, named by their questions, and drawn in order.
  const sections = d.sections ?? [];
  const sectionAt = new Map<string, number>();
  sections.forEach((section, s) => {
    if (sectionAt.has(section.id)) report('id-duplicate', ['sections', s, 'id']);
    else sectionAt.set(section.id, s);
  });
  let lastSection = -1;
  d.questions.forEach((question, q) => {
    if (question.section === undefined) {
      if (lastSection !== -1) report('section-order', ['questions', q, 'section']);
      return;
    }
    const at = sectionAt.get(question.section);
    if (at === undefined) {
      report('section-unknown', ['questions', q, 'section']);
      return;
    }
    if (at < lastSection) report('section-order', ['questions', q, 'section']);
    lastSection = Math.max(lastSection, at);
  });

  // Questions: ids, choices and hidden parameters unique.
  const questionAt = new Map<string, number>();
  const params = new Set<string>();
  d.questions.forEach((question, q) => {
    if (questionAt.has(question.id)) report('id-duplicate', ['questions', q, 'id']);
    else questionAt.set(question.id, q);
    if (question.kind === 'one' || question.kind === 'several') {
      const seen = new Set<string>();
      question.choices.forEach((choice, c) => {
        if (seen.has(choice.id)) report('id-duplicate', ['questions', q, 'choices', c, 'id']);
        seen.add(choice.id);
      });
    }
    if (question.kind === 'hidden') {
      if (params.has(question.param)) report('id-duplicate', ['questions', q, 'param']);
      params.add(question.param);
    }
  });

  // Each kind's own rules.
  const asksEmail = d.questions.some((question) => question.kind === 'short' && question.check === 'email');
  const purposes = new Set<FormTickPurpose>();
  let recommends = 0;
  d.questions.forEach((question, q) => {
    const at = (...rest: Path): Path => ['questions', q, ...rest];
    switch (question.kind) {
      case 'short':
        if (question.role === 'email' && question.check !== 'email') report('role-email-check', at('role'));
        break;
      case 'several': {
        const most = question.max ?? question.choices.length;
        if (most > question.choices.length || (question.min ?? 1) > most) report('several-picks', at(question.max === undefined ? 'min' : 'max'));
        break;
      }
      case 'number':
        if (question.min !== undefined && question.max !== undefined && question.min > question.max) report('number-bounds', at('min'));
        break;
      case 'score':
        if (question.recommend === true) {
          if (d.kind === 'form') report('recommend-on-form', at('recommend'));
          else if (++recommends > 1) report('recommend-twice', at('recommend'));
        }
        break;
      case 'file':
        if (new Set(question.kinds).size !== question.kinds.length) report('file-kinds-duplicate', at('kinds'));
        if (d.kind === 'survey') report('survey-file', at('kind'));
        break;
      case 'tick':
        if (question.required) report('tick-required', at('required'));
        if (purposes.has(question.purpose)) report('tick-purpose-twice', at('purpose'));
        purposes.add(question.purpose);
        if (d.kind === 'survey') report('survey-tick', at('kind'));
        else if (question.confirm && !asksEmail) report('tick-confirm-email', at('confirm'));
        break;
      case 'hidden':
        if (question.required) report('hidden-required', at('required'));
        if (question.showIf !== undefined) report('hidden-show-if', at('showIf'));
        break;
      default:
        break;
    }
  });

  // "Show if": one test, of an earlier question it can test, naming what that question can hold.
  d.questions.forEach((question, q) => {
    const showIf = question.showIf;
    if (showIf === undefined || question.kind === 'hidden') return;
    const at = (...rest: Path): Path => ['questions', q, 'showIf', ...rest];
    const target = questionAt.get(showIf.question);
    if (target === undefined) {
      report('show-if-unknown', at('question'));
      return;
    }
    if (target >= q) {
      report('show-if-forward', at('question'));
      return;
    }
    const named = d.questions[target]!;
    if (!(SHOW_IF_KINDS as readonly string[]).includes(named.kind)) {
      report('show-if-kind', at('question'));
      return;
    }
    const given = (['is', 'includes', 'atLeast', 'atMost'] as const).filter((test) => showIf[test] !== undefined);
    const takes = TESTS_OF[named.kind as (typeof SHOW_IF_KINDS)[number]];
    if (given.length !== 1 || !takes.includes(given[0]!)) {
      report('show-if-test', at());
      return;
    }
    const test = given[0]!;
    const value = showIf[test]!;
    if (named.kind === 'one' || named.kind === 'several') {
      if (typeof value !== 'string' || !named.choices.some((choice) => choice.id === value)) report('show-if-choice', at(test));
      return;
    }
    if (typeof value !== 'number') {
      report('show-if-test', at(test));
      return;
    }
    if (named.kind === 'score' || named.kind === 'stars') {
      const scale = SCALE_OF[named.kind];
      if (!Number.isInteger(value) || value < scale.min || value > scale.max) report('show-if-range', at(test));
    } else if (named.kind === 'number' && ((named.min !== undefined && value < named.min) || (named.max !== undefined && value > named.max))) {
      report('show-if-range', at(test));
    }
  });

  if (d.ending.kind === 'page' && !isHttpsAddress(d.ending.url)) report('ending-https', ['ending', 'url']);

  // A quiz: questions the engine scores or a teacher marks, each standing alone, so any of them may be drawn.
  if (d.kind === 'quiz') {
    if ((d.sections ?? []).length > 0) report('quiz-sections', ['sections']);
    d.questions.forEach((question, q) => {
      if (!(QUIZ_QUESTION_KINDS as readonly string[]).includes(question.kind)) report('quiz-question-kind', ['questions', q, 'kind']);
      if (question.showIf !== undefined) report('quiz-show-if', ['questions', q, 'showIf']);
    });
  }

  // Health questions: under a consent of their own, for one app, and never asking who somebody is.
  if (d.kind !== 'health') {
    if (d.health !== undefined) report('health-on-form', ['health']);
    return;
  }
  if (d.health === undefined) report('health-missing', ['health']);
  d.questions.forEach((question, q) => {
    if (!(HEALTH_QUESTION_KINDS as readonly string[]).includes(question.kind)) report('health-question-kind', ['questions', q, 'kind']);
    if (question.kind === 'short' && (question.role !== undefined || question.check !== undefined)) report('health-identity', ['questions', q, question.role !== undefined ? 'role' : 'check']);
  });
}

/**
 * A form's definition. Its defaults filled in (`required: false`, a short
 * answer's 200 characters, a tick's confirmation on), and every rule across
 * its parts held: a value that parses here is one the engine can draw in each
 * of its languages and check an answer against.
 */
export const formDefinitionSchema = definitionShape.superRefine((d, ctx) => {
  definitionIssues(d, (code, path) => ctx.addIssue({ code: 'custom', message: code, path, params: { code } }));
});
export type FormDefinition = z.infer<typeof formDefinitionSchema>;
export type FormDefinitionInput = z.input<typeof formDefinitionSchema>;
