// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A QUIZ'S KEY, ITS DRAW AND ITS SCORE (plan 92, LA4; CR-FORMS-1 writes it).
 *
 * A quiz is a form of `kind: quiz` (the questions) plus a key the engine
 * keeps apart, in its own store: never in the definition, a door, an export
 * or a sample file. The key says, per question, what is right and what it is
 * worth; a pass mark; and pools, each of which asks a few of its questions.
 * Forms' builder writes it through the engine's key route; the quiz door
 * reads it to score a hand-in.
 *
 * Everything here is pure: the same answers on the same copy score the same,
 * in the dashboard's preview and on the server. The server draws at start
 * (`drawQuiz`, with its own random), keeps the copy as drawn, and scores a
 * hand-in against that copy (`scoreQuiz`), never against a key written
 * later.
 *
 * Scoring:
 * - `one`: the right choice, or nothing.
 * - `several`: every right choice and no wrong one; with `partial`, each
 *   right pick earns its share and each wrong pick takes one away, never
 *   below nothing.
 * - `short`: one of the accepted words, compared with spaces trimmed and
 *   folded, and case ignored unless `caseSensitive`.
 * - `number`: the value, within `tolerance` either way.
 * - `long`: a person grades it; until then it counts in `scoreOf` and not
 *   in `score`, and the attempt waits.
 */
import { z } from 'zod';

import { choiceIdSchema, questionIdSchema, QUIZ_QUESTION_KINDS, type FormDefinition, type FormQuestion, type QuizQuestionKind } from './definition.js';

export const QUIZ_KEY_VERSION = 1;
/** The most a question is worth, and the most words a short answer accepts. */
export const QUIZ_POINTS_MAX = 100;
export const QUIZ_ACCEPTED_MAX = 20;
export const QUIZ_ACCEPTED_LENGTH_MAX = 200;
export const QUIZ_POOLS_MAX = 12;
/** A hand-in's answers: the longest text answer, the most picks. */
export const QUIZ_ANSWER_TEXT_MAX = 5000;
const NUMBER_MAGNITUDE = 1e12;

const points = z.number().min(0).max(QUIZ_POINTS_MAX).multipleOf(0.01).default(1);

export const quizKeyEntrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('one'), points, right: choiceIdSchema }).strict(),
  z.object({ kind: z.literal('several'), points, right: z.array(choiceIdSchema).min(1).max(30), partial: z.boolean().default(false) }).strict(),
  z.object({ kind: z.literal('short'), points, accepted: z.array(z.string().trim().min(1).max(QUIZ_ACCEPTED_LENGTH_MAX)).min(1).max(QUIZ_ACCEPTED_MAX), caseSensitive: z.boolean().default(false) }).strict(),
  z.object({ kind: z.literal('number'), points, value: z.number().min(-NUMBER_MAGNITUDE).max(NUMBER_MAGNITUDE), tolerance: z.number().min(0).max(NUMBER_MAGNITUDE).default(0) }).strict(),
  z.object({ kind: z.literal('long'), points }).strict(),
]);
export type QuizKeyEntry = z.infer<typeof quizKeyEntrySchema>;
export type QuizKeyEntryInput = z.input<typeof quizKeyEntrySchema>;

export const quizPoolSchema = z.object({ questions: z.array(questionIdSchema).min(2).max(60), ask: z.number().int().min(1).max(60) }).strict();
export type QuizPool = z.infer<typeof quizPoolSchema>;

export const quizKeySchema = z
  .object({
    v: z.literal(QUIZ_KEY_VERSION),
    questions: z.record(questionIdSchema, quizKeyEntrySchema),
    /** The share of the points that passes, in percent; absent: no pass mark. */
    pass: z.number().min(0).max(100).optional(),
    pools: z.array(quizPoolSchema).max(QUIZ_POOLS_MAX).optional(),
  })
  .strict();
export type QuizKey = z.infer<typeof quizKeySchema>;
export type QuizKeyInput = z.input<typeof quizKeySchema>;

export const QUIZ_KEY_CODES = [
  /** The form is no quiz. */
  'key-not-quiz',
  /** A question of the quiz has no entry in the key. */
  'key-missing',
  /** The key names a question the quiz does not ask. */
  'key-unknown',
  /** An entry's kind is not its question's. */
  'key-kind',
  /** A right choice the question does not offer. */
  'key-choice',
  /** A several-choice question's right picks do not fit its least and most. */
  'key-picks',
  /** A number outside its question's bounds, or not whole when the question asks a whole one. */
  'key-number',
  /** A pool names a question that does not exist, or one another pool names, or asks more than it holds. */
  'key-pool',
  /** Every question is worth nothing. */
  'key-no-points',
] as const;
export type QuizKeyCode = (typeof QUIZ_KEY_CODES)[number];
export interface QuizKeyIssue {
  code: QuizKeyCode;
  path: (string | number)[];
}

const isQuizQuestion = (question: FormQuestion): question is Extract<FormQuestion, { kind: QuizQuestionKind }> => (QUIZ_QUESTION_KINDS as readonly string[]).includes(question.kind);

/** What is wrong with a key for a quiz's definition. Empty: it fits. */
export function quizKeyIssues(definition: FormDefinition, key: QuizKey): QuizKeyIssue[] {
  const out: QuizKeyIssue[] = [];
  if (definition.kind !== 'quiz') return [{ code: 'key-not-quiz', path: [] }];
  const asked = new Map(definition.questions.map((question) => [question.id, question]));
  for (const question of definition.questions) {
    if (!isQuizQuestion(question)) continue;
    const entry = key.questions[question.id];
    if (entry === undefined) {
      out.push({ code: 'key-missing', path: ['questions', question.id] });
      continue;
    }
    const at = (...rest: (string | number)[]) => ['questions', question.id, ...rest];
    if (entry.kind !== question.kind) {
      out.push({ code: 'key-kind', path: at('kind') });
      continue;
    }
    if (entry.kind === 'one' && question.kind === 'one' && !question.choices.some((choice) => choice.id === entry.right)) out.push({ code: 'key-choice', path: at('right') });
    if (entry.kind === 'several' && question.kind === 'several') {
      const offered = new Set(question.choices.map((choice) => choice.id));
      entry.right.forEach((id, index) => {
        if (!offered.has(id)) out.push({ code: 'key-choice', path: at('right', index) });
      });
      const picks = new Set(entry.right).size;
      if (picks !== entry.right.length || picks < (question.min ?? 1) || picks > (question.max ?? question.choices.length)) out.push({ code: 'key-picks', path: at('right') });
    }
    if (entry.kind === 'number' && question.kind === 'number') {
      if ((question.min !== undefined && entry.value < question.min) || (question.max !== undefined && entry.value > question.max) || (question.whole === true && !Number.isInteger(entry.value))) {
        out.push({ code: 'key-number', path: at('value') });
      }
    }
  }
  for (const id of Object.keys(key.questions)) if (!asked.has(id) || !isQuizQuestion(asked.get(id)!)) out.push({ code: 'key-unknown', path: ['questions', id] });
  const pooled = new Set<string>();
  (key.pools ?? []).forEach((pool, p) => {
    pool.questions.forEach((id, q) => {
      if (!asked.has(id) || pooled.has(id)) out.push({ code: 'key-pool', path: ['pools', p, 'questions', q] });
      pooled.add(id);
    });
    if (pool.ask > new Set(pool.questions).size) out.push({ code: 'key-pool', path: ['pools', p, 'ask'] });
  });
  if (out.length === 0 && Object.values(key.questions).every((entry) => entry.points === 0)) out.push({ code: 'key-no-points', path: ['questions'] });
  return out;
}

/** A copy of a quiz as one attempt was given it: the questions in their order, and their key. */
export interface QuizCopy {
  questions: FormQuestion[];
  key: Record<string, QuizKeyEntry>;
  pass: number | null;
}

/**
 * The questions one attempt asks. Each pool asks `ask` of its questions, at
 * random; every question in no pool is asked; `draw` (the host's rule), when
 * smaller, asks that many of those at random. The questions keep the form's
 * order. `random` gives a number in [0, 1), as `Math.random` does: the
 * server passes a strong one.
 */
export function drawQuiz(definition: FormDefinition, key: QuizKey, rules: { draw?: number | null }, random: () => number): QuizCopy {
  const pick = <T>(from: readonly T[], count: number): Set<T> => {
    const left = [...from];
    const out = new Set<T>();
    while (out.size < count && left.length > 0) out.add(left.splice(Math.min(left.length - 1, Math.floor(random() * left.length)), 1)[0]!);
    return out;
  };
  const questions = definition.questions.filter(isQuizQuestion);
  const pooled = new Set((key.pools ?? []).flatMap((pool) => pool.questions));
  let asked = new Set(questions.filter((question) => !pooled.has(question.id)).map((question) => question.id));
  for (const pool of key.pools ?? []) for (const id of pick([...new Set(pool.questions)], pool.ask)) asked.add(id);
  const draw = rules.draw;
  if (draw !== undefined && draw !== null && Number.isInteger(draw) && draw >= 1 && draw < asked.size) asked = pick([...asked], draw);
  const kept = questions.filter((question) => asked.has(question.id));
  return {
    questions: kept,
    key: Object.fromEntries(kept.map((question) => [question.id, key.questions[question.id]!])),
    pass: key.pass ?? null,
  };
}

/** One answer as a student gives it: a choice, the picks, words, a number. */
export type QuizAnswer = string | string[] | number;
export type QuizAnswers = Record<string, QuizAnswer>;

/** Whether answers fit a copy's questions by shape only: never whether they are right. Null: they fit. */
export function quizAnswersIssue(copy: Pick<QuizCopy, 'questions'>, answers: unknown): string | null {
  if (answers === null || typeof answers !== 'object' || Array.isArray(answers)) return 'answers are an object, by question';
  const byId = new Map(copy.questions.map((question) => [question.id, question]));
  for (const [id, value] of Object.entries(answers as Record<string, unknown>)) {
    const question = byId.get(id);
    if (question === undefined) return `"${id}" is not asked here`;
    if (value === null) continue;
    switch (question.kind) {
      case 'one':
        if (typeof value !== 'string' || !question.choices.some((choice) => choice.id === value)) return `"${id}" takes one of its choices`;
        break;
      case 'several':
        if (!Array.isArray(value) || value.length > question.choices.length || value.some((pick) => typeof pick !== 'string' || !question.choices.some((choice) => choice.id === pick)) || new Set(value).size !== value.length) {
          return `"${id}" takes some of its choices, each once`;
        }
        break;
      case 'short':
        if (typeof value !== 'string' || value.length > question.maxLength) return `"${id}" takes words, up to ${question.maxLength}`;
        break;
      case 'long':
        if (typeof value !== 'string' || value.length > Math.min(question.maxLength, QUIZ_ANSWER_TEXT_MAX)) return `"${id}" takes words, up to ${question.maxLength}`;
        break;
      case 'number':
        if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > NUMBER_MAGNITUDE) return `"${id}" takes a number`;
        break;
      default:
        return `"${id}" is not asked here`;
    }
  }
  return null;
}

/** How one question went. `got` is null while a person has still to grade it. */
export interface QuizQuestionScore {
  id: string;
  worth: number;
  got: number | null;
}

export interface QuizScore {
  /** The points earned on the questions scored so far. */
  score: number;
  /** The points the whole copy is worth, graded questions included. */
  scoreOf: number;
  /** Against the pass mark, once nothing waits; null with no pass mark or while a question waits. */
  passed: boolean | null;
  /** The questions a person grades (`long`). */
  waiting: string[];
  questions: QuizQuestionScore[];
}

const cents = (value: number): number => Math.round(value * 100) / 100;
const fold = (words: string, caseSensitive: boolean): string => {
  const folded = words.normalize('NFKC').trim().replace(/\s+/g, ' ');
  return caseSensitive ? folded : folded.toLocaleLowerCase('und');
};

/** What one answer earns on its key entry; null for a question a person grades. */
export function scoreAnswer(entry: QuizKeyEntry, answer: QuizAnswer | null | undefined): number | null {
  if (entry.kind === 'long') return null;
  if (answer === null || answer === undefined) return 0;
  switch (entry.kind) {
    case 'one':
      return answer === entry.right ? entry.points : 0;
    case 'several': {
      if (!Array.isArray(answer)) return 0;
      const right = new Set(entry.right);
      const picks = new Set(answer);
      const hits = [...picks].filter((pick) => right.has(pick)).length;
      const misses = picks.size - hits;
      if (!entry.partial) return hits === right.size && misses === 0 ? entry.points : 0;
      return cents(Math.max(0, ((hits - misses) / right.size) * entry.points));
    }
    case 'short':
      if (typeof answer !== 'string') return 0;
      return entry.accepted.some((words) => fold(words, entry.caseSensitive) === fold(answer, entry.caseSensitive)) ? entry.points : 0;
    case 'number':
      return typeof answer === 'number' && Math.abs(answer - entry.value) <= entry.tolerance + 1e-9 ? entry.points : 0;
  }
}

/** A hand-in's score on its own copy; `graded` holds the points a person gave the questions they grade. */
export function scoreQuiz(copy: QuizCopy, answers: QuizAnswers, graded: Record<string, number> = {}): QuizScore {
  const questions: QuizQuestionScore[] = copy.questions.map((question) => {
    const entry = copy.key[question.id]!;
    const automatic = scoreAnswer(entry, answers[question.id]);
    const byHand = graded[question.id];
    const got = automatic ?? (byHand === undefined ? null : cents(Math.min(entry.points, Math.max(0, byHand))));
    return { id: question.id, worth: entry.points, got };
  });
  const score = cents(questions.reduce((sum, question) => sum + (question.got ?? 0), 0));
  const scoreOf = cents(questions.reduce((sum, question) => sum + question.worth, 0));
  const waiting = questions.filter((question) => question.got === null).map((question) => question.id);
  const passed = copy.pass === null || waiting.length > 0 ? null : scoreOf === 0 ? true : (score / scoreOf) * 100 >= copy.pass - 1e-9;
  return { score, scoreOf, passed, waiting, questions };
}
