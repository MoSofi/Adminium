// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHICH QUESTIONS A VISITOR IS SHOWN, given the answers so far ("show if").
 *
 * Its own entry (`@adminium/add-on-contracts/forms/visible`): a stranger's
 * page draws its questions with this alone, and loads the whole answer check
 * (`./check.ts`, which re-exports it) only when Send is pressed.
 *
 * Pure: no I/O.
 */
import type { FormQuestion, ShowIf } from './definition.js';
import type { Form } from './parse.js';

/** What an answer to one question is, once checked (`./check.ts` names it too). */
type FormAnswerValue = string | string[] | number | true;

/** Whether a "show if" holds for an answer given. */
function holds(showIf: ShowIf, value: FormAnswerValue | undefined): boolean {
  if (value === undefined) return false;
  if (showIf.includes !== undefined) return Array.isArray(value) && value.includes(showIf.includes);
  if (showIf.is !== undefined) return value === showIf.is;
  if (typeof value !== 'number') return false;
  if (showIf.atLeast !== undefined) return value >= showIf.atLeast;
  if (showIf.atMost !== undefined) return value <= showIf.atMost;
  return false;
}

/**
 * Whether a question is shown, given the answers so far and which earlier
 * questions are: one whose "show if" names a question not shown is not shown
 * either, so no chain ever runs through a hidden question.
 */
export function shown(question: FormQuestion, values: Readonly<Record<string, unknown>>, visible: ReadonlySet<string>): boolean {
  if (question.kind === 'hidden') return false;
  const showIf = question.showIf;
  if (showIf === undefined) return true;
  return visible.has(showIf.question) && holds(showIf, values[showIf.question] as FormAnswerValue | undefined);
}

/**
 * The questions a visitor is shown, in order, given the answers so far. A
 * hidden field is never among them.
 */
export function visibleQuestions(form: Pick<Form, 'definition'>, values: Readonly<Record<string, unknown>>): FormQuestion[] {
  const visible = new Set<string>();
  const out: FormQuestion[] = [];
  for (const question of form.definition.questions) {
    if (!shown(question, values, visible)) continue;
    visible.add(question.id);
    out.push(question);
  }
  return out;
}
