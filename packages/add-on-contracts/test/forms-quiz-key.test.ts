// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A quiz's key, its draw and its score (plan 92, LA4): the pure rules the
 * quiz door and Forms' builder share.
 */
import { describe, expect, it } from 'vitest';

import { drawQuiz, formDefinitionSchema, quizAnswersIssue, quizKeyIssues, quizKeySchema, scoreAnswer, scoreQuiz, type FormDefinition, type QuizKey, type QuizKeyInput } from '../src/forms/index.js';

const en = (value: string) => ({ 'en-US': value });
const choices = (...ids: string[]) => ids.map((id) => ({ id, label: en(id) }));

function quiz(): FormDefinition {
  return formDefinitionSchema.parse({
    v: 1,
    kind: 'quiz',
    languages: ['en-US'],
    defaultLanguage: 'en-US',
    title: en('Unit 3'),
    questions: [
      { id: 'qcap', kind: 'one', label: en('Capital?'), choices: choices('paris', 'lyon', 'nice') },
      { id: 'qprime', kind: 'several', label: en('Primes?'), choices: choices('two', 'three', 'four', 'five') },
      { id: 'qgo', kind: 'short', label: en('Past of go?') },
      { id: 'qpi', kind: 'number', label: en('Pi, two places?'), min: 0, max: 10 },
      { id: 'qwhy', kind: 'long', label: en('Why?') },
    ],
    ending: { kind: 'words', words: en('Handed in.') },
  });
}

const KEY: QuizKeyInput = {
  v: 1,
  questions: {
    qcap: { kind: 'one', right: 'paris' },
    qprime: { kind: 'several', right: ['two', 'three', 'five'], points: 3, partial: true },
    qgo: { kind: 'short', accepted: ['went'] },
    qpi: { kind: 'number', value: 3.14, tolerance: 0.005, points: 2 },
    qwhy: { kind: 'long', points: 4 },
  },
  pass: 50,
};
const key = (over: Partial<QuizKeyInput> = {}): QuizKey => quizKeySchema.parse({ ...KEY, ...over });

describe("a quiz's key", () => {
  it('fits its quiz', () => {
    expect(quizKeyIssues(quiz(), key())).toEqual([]);
  });

  it('is refused for a form, and names each question it misses, mistypes or does not know', () => {
    expect(quizKeyIssues({ ...quiz(), kind: 'form' }, key())).toEqual([{ code: 'key-not-quiz', path: [] }]);
    const { qgo: _left, ...rest } = KEY.questions;
    const codes = (k: QuizKey) => quizKeyIssues(quiz(), k).map((issue) => `${issue.code} ${issue.path.join('.')}`);
    expect(codes(key({ questions: rest }))).toEqual(['key-missing questions.qgo']);
    expect(codes(key({ questions: { ...KEY.questions, qgo: { kind: 'one', right: 'went' } } }))).toEqual(['key-kind questions.qgo.kind']);
    expect(codes(key({ questions: { ...KEY.questions, qzz: { kind: 'long' } } }))).toEqual(['key-unknown questions.qzz']);
    expect(codes(key({ questions: { ...KEY.questions, qcap: { kind: 'one', right: 'rome' } } }))).toEqual(['key-choice questions.qcap.right']);
    expect(codes(key({ questions: { ...KEY.questions, qprime: { kind: 'several', right: ['two', 'two'] } } }))).toEqual(['key-picks questions.qprime.right']);
    expect(codes(key({ questions: { ...KEY.questions, qpi: { kind: 'number', value: 11 } } }))).toEqual(['key-number questions.qpi.value']);
  });

  it('refuses pools that name a question twice, an unknown one, or ask more than they hold; and a key worth nothing', () => {
    const codes = (k: QuizKey) => quizKeyIssues(quiz(), k).map((issue) => `${issue.code} ${issue.path.join('.')}`);
    expect(codes(key({ pools: [{ questions: ['qcap', 'qgo'], ask: 1 }, { questions: ['qgo', 'qpi'], ask: 1 }] }))).toEqual(['key-pool pools.1.questions.0']);
    expect(codes(key({ pools: [{ questions: ['qcap', 'qzz'], ask: 1 }] }))).toEqual(['key-pool pools.0.questions.1']);
    expect(codes(key({ pools: [{ questions: ['qcap', 'qgo'], ask: 3 }] }))).toEqual(['key-pool pools.0.ask']);
    const nothing = Object.fromEntries(Object.entries(KEY.questions).map(([id, entry]) => [id, { ...entry, points: 0 }]));
    expect(codes(key({ questions: nothing as QuizKeyInput['questions'] }))).toEqual(['key-no-points questions']);
  });

  it('takes no more than a hundred points a question, in cents', () => {
    expect(quizKeySchema.safeParse({ ...KEY, questions: { ...KEY.questions, qcap: { kind: 'one', right: 'paris', points: 101 } } }).success).toBe(false);
    expect(quizKeySchema.safeParse({ ...KEY, questions: { ...KEY.questions, qcap: { kind: 'one', right: 'paris', points: 0.001 } } }).success).toBe(false);
  });
});

describe("an attempt's draw", () => {
  const counter = (values: number[]) => {
    let at = 0;
    return () => values[at++ % values.length]!;
  };

  it('asks every question with no pool and no draw, in the form order', () => {
    const copy = drawQuiz(quiz(), key(), {}, Math.random);
    expect(copy.questions.map((question) => question.id)).toEqual(['qcap', 'qprime', 'qgo', 'qpi', 'qwhy']);
    expect(Object.keys(copy.key)).toEqual(['qcap', 'qprime', 'qgo', 'qpi', 'qwhy']);
    expect(copy.pass).toBe(50);
  });

  it('asks a pool its count, and a draw caps the rest, the form order kept', () => {
    const pooled = drawQuiz(quiz(), key({ pools: [{ questions: ['qcap', 'qgo', 'qpi'], ask: 1 }] }), {}, counter([0.99]));
    expect(pooled.questions.map((question) => question.id)).toEqual(['qprime', 'qpi', 'qwhy']);
    const drawn = drawQuiz(quiz(), key(), { draw: 2 }, counter([0, 0]));
    expect(drawn.questions.map((question) => question.id)).toEqual(['qcap', 'qprime']);
    for (let run = 0; run < 50; run += 1) {
      const copy = drawQuiz(quiz(), key({ pools: [{ questions: ['qcap', 'qgo', 'qpi'], ask: 2 }] }), { draw: 3 }, Math.random);
      expect(copy.questions).toHaveLength(3);
      expect(new Set(copy.questions.map((question) => question.id)).size).toBe(3);
    }
  });

  it('never carries a question nobody drew into the key it keeps', () => {
    const copy = drawQuiz(quiz(), key(), { draw: 1 }, counter([0.5]));
    expect(Object.keys(copy.key)).toEqual(copy.questions.map((question) => question.id));
  });
});

describe('answers, by shape', () => {
  const copy = drawQuiz(quiz(), key(), {}, Math.random);
  it('takes answers that fit, and nothing that is not asked', () => {
    expect(quizAnswersIssue(copy, { qcap: 'paris', qprime: ['two'], qgo: 'went', qpi: 3.14, qwhy: 'Because.', })).toBeNull();
    expect(quizAnswersIssue(copy, { qcap: null })).toBeNull();
    expect(quizAnswersIssue(copy, [])).not.toBeNull();
    expect(quizAnswersIssue(copy, { qzz: 'x' })).toContain('not asked');
    expect(quizAnswersIssue(copy, { qcap: 'rome' })).not.toBeNull();
    expect(quizAnswersIssue(copy, { qprime: ['two', 'two'] })).not.toBeNull();
    expect(quizAnswersIssue(copy, { qgo: 'x'.repeat(201) })).not.toBeNull();
    expect(quizAnswersIssue(copy, { qpi: '3.14' })).not.toBeNull();
    expect(quizAnswersIssue(copy, { qpi: Number.NaN })).not.toBeNull();
  });
});

describe('the score', () => {
  const copy = drawQuiz(quiz(), key(), {}, Math.random);

  it('scores each kind by its rule', () => {
    const entry = (id: string) => copy.key[id]!;
    expect(scoreAnswer(entry('qcap'), 'paris')).toBe(1);
    expect(scoreAnswer(entry('qcap'), 'lyon')).toBe(0);
    expect(scoreAnswer(entry('qcap'), undefined)).toBe(0);
    expect(scoreAnswer(entry('qprime'), ['two', 'three', 'five'])).toBe(3);
    expect(scoreAnswer(entry('qprime'), ['two', 'three'])).toBe(2);
    expect(scoreAnswer(entry('qprime'), ['two', 'four'])).toBe(0);
    expect(scoreAnswer(entry('qprime'), ['two', 'three', 'four', 'five'])).toBe(2);
    expect(scoreAnswer({ kind: 'several', right: ['two', 'three'], points: 2, partial: false }, ['two'])).toBe(0);
    expect(scoreAnswer(entry('qgo'), '  WENT ')).toBe(1);
    expect(scoreAnswer(entry('qgo'), 'gone')).toBe(0);
    expect(scoreAnswer({ kind: 'short', accepted: ['Paris'], caseSensitive: true, points: 1 }, 'paris')).toBe(0);
    expect(scoreAnswer(entry('qpi'), 3.144)).toBe(2);
    expect(scoreAnswer(entry('qpi'), 3.15)).toBe(0);
    expect(scoreAnswer(entry('qwhy'), 'Because.')).toBeNull();
  });

  it('waits for a person on a long answer, then passes by the mark', () => {
    const answers = { qcap: 'paris', qprime: ['two', 'three', 'five'], qgo: 'went', qpi: 3.14, qwhy: 'Because.' };
    const waiting = scoreQuiz(copy, answers);
    expect(waiting).toMatchObject({ score: 7, scoreOf: 11, passed: null, waiting: ['qwhy'] });
    expect(scoreQuiz(copy, answers, { qwhy: 9 })).toMatchObject({ score: 11, scoreOf: 11, passed: true, waiting: [] });
    expect(scoreQuiz(copy, { qcap: 'lyon' }, { qwhy: 1 })).toMatchObject({ score: 1, scoreOf: 11, passed: false });
    const noMark = drawQuiz(quiz(), key({ pass: undefined }), {}, Math.random);
    expect(scoreQuiz(noMark, answers, { qwhy: 2 }).passed).toBeNull();
  });
});
