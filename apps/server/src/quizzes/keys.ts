// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A QUIZ'S KEY, KEPT APART (plan 92, LA4).
 *
 * The key is in the engine's meta store (`adminium_quiz_keys`), never in a
 * forms add-on's own tables: so no forms door, Forms role, export, sample
 * file or row link of the source database carries it. Staff write it through
 * the key route (`routes/quiz-keys`); the quiz door reads it at an attempt's
 * start and keeps the copy it drew (`adminium_quiz_draws`).
 *
 * Once a form has a copy, what an attempt was drawn from is held: its key,
 * its published copy, its kind, and the row itself. {@link quizFormsJudge}
 * answers the write service that question for a forms add-on's forms table.
 */
import { createHash } from 'node:crypto';

import { quizStoreRepo, type MetaDb } from '@adminium/meta';

import type { AddOnInstalls } from '../apps/table-ref.js';
import { formsTablesOn } from '../forms/files.js';

/** SHA-256 of a key as stored, hex: what the audit log and a copy's hash keep of it. */
export function hashOf(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** The columns of a forms row a quiz with attempts holds: its published copy and its kind (a draft stays the builder's). */
export const QUIZ_HELD_FORM_COLUMNS = ['published', 'kind'] as const;

/** What the write service asks of a forms add-on's forms table ({@link WriteServiceOptions.quizForms}). */
export interface QuizFormsJudge {
  /** The forms add-on whose forms table this is, with its primary key; null for any other table. */
  formsTable(connectionId: string, tableId: string): Promise<{ addOn: string; key: string } | null>;
  /** Which of these forms an attempt was drawn from. */
  attempted(connectionId: string, addOn: string, formKeys: readonly string[]): Promise<string[]>;
}

export function quizFormsJudge(meta: MetaDb, installs: () => Promise<AddOnInstalls>): QuizFormsJudge {
  return {
    async formsTable(connectionId, tableId) {
      const found = formsTablesOn(await installs(), connectionId).find((one) => one.forms === tableId);
      return found === undefined ? null : { addOn: found.addOn, key: found.formsKey };
    },
    attempted: async (connectionId, addOn, formKeys) => quizStoreRepo(meta).attempted(connectionId, addOn, formKeys),
  };
}
