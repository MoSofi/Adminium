// SPDX-License-Identifier: AGPL-3.0-only
/**
 * quizStoreRepo — adminium_quiz_keys and adminium_quiz_draws (0200): a
 * quiz's answer key by its form, and each attempt's copy by its attempt row
 * (plan 92, LA4).
 *
 * Values are kept as the caller gives them (JSON text, a hex hash): the
 * engine checks a key against its quiz and hashes it; this store only keeps
 * it. A form with a copy is a form with attempts ({@link attempted}).
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { QUIZ_ADD_ON_WIDTH, QUIZ_APP_WIDTH, QUIZ_ATTEMPT_KEY_WIDTH, QUIZ_ATTEMPT_TABLE_WIDTH, QUIZ_FORM_KEY_WIDTH } from '../migrations/0200_quiz_store.js';
import { isDuplicateKeyError, readBool, writeBool } from './util.js';

/** A quiz's form, by its add-on on a connection. */
export interface QuizFormName {
  connectionId: string;
  addOn: string;
  formKey: string;
}

export interface QuizKeyRecord extends QuizFormName {
  /** The key as JSON text. */
  key: string;
  hash: string;
  sample: boolean;
  updatedBy: string | null;
  updatedAt: number;
}

/** An attempt, by the app's row. */
export interface QuizAttemptName {
  connectionId: string;
  app: string;
  attemptTable: string;
  attemptKey: string;
}

export interface QuizDrawRecord extends QuizAttemptName {
  addOn: string;
  formKey: string;
  /** The questions as drawn and their key, as JSON text. */
  copy: string;
  copyHash: string;
  answers: string | null;
  savedAt: number | null;
  graded: string | null;
  createdAt: number;
}

function fitsForm(name: QuizFormName): void {
  if (name.addOn.length > QUIZ_ADD_ON_WIDTH || name.formKey.length > QUIZ_FORM_KEY_WIDTH) throw new Error('A quiz form name is longer than its columns.');
}
function fitsAttempt(name: QuizAttemptName): void {
  if (name.app.length > QUIZ_APP_WIDTH || name.attemptTable.length > QUIZ_ATTEMPT_TABLE_WIDTH || name.attemptKey.length > QUIZ_ATTEMPT_KEY_WIDTH) throw new Error('A quiz attempt name is longer than its columns.');
}
const nullableNumber = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

export function quizStoreRepo(meta: MetaDb) {
  const { db } = meta;
  const drawOf = (row: Record<string, unknown>): QuizDrawRecord => ({
    connectionId: String(row['connectionId']),
    app: String(row['app']),
    attemptTable: String(row['attemptTable']),
    attemptKey: String(row['attemptKey']),
    addOn: String(row['addOn']),
    formKey: String(row['formKey']),
    copy: String(row['copy']),
    copyHash: String(row['copyHash']),
    answers: (row['answers'] as string | null) ?? null,
    savedAt: nullableNumber(row['savedAt']),
    graded: (row['graded'] as string | null) ?? null,
    createdAt: Number(row['createdAt']),
  });
  return {
    /** A form's key, or null when none is written. */
    async keyOf(name: QuizFormName): Promise<QuizKeyRecord | null> {
      const row = await db.selectFrom('adminium_quiz_keys').selectAll().where('connectionId', '=', name.connectionId).where('addOn', '=', name.addOn).where('formKey', '=', name.formKey).executeTakeFirst();
      if (row === undefined) return null;
      return { connectionId: row.connectionId, addOn: row.addOn, formKey: row.formKey, key: row.key, hash: row.hash, sample: readBool(row.sample), updatedBy: row.updatedBy, updatedAt: Number(row.updatedAt) };
    },

    /** A form's key written, over the one it had. */
    async writeKey(record: Omit<QuizKeyRecord, 'updatedAt'>, at: number = Date.now()): Promise<void> {
      fitsForm(record);
      const values = { key: record.key, hash: record.hash, sample: writeBool(meta, record.sample), updatedBy: record.updatedBy, updatedAt: at };
      await db.transaction().execute(async (trx) => {
        const changed = await trx
          .updateTable('adminium_quiz_keys')
          .set(values)
          .where('connectionId', '=', record.connectionId)
          .where('addOn', '=', record.addOn)
          .where('formKey', '=', record.formKey)
          .executeTakeFirst();
        if (Number(changed.numUpdatedRows) > 0) return;
        await trx.insertInto('adminium_quiz_keys').values({ id: newId('qzk'), connectionId: record.connectionId, addOn: record.addOn, formKey: record.formKey, ...values }).execute();
      });
    },

    /** Which of these forms have an attempt's copy: their key, published copy, kind and row are held. */
    async attempted(connectionId: string, addOn: string, formKeys: readonly string[]): Promise<string[]> {
      if (formKeys.length === 0) return [];
      const rows = await db
        .selectFrom('adminium_quiz_draws')
        .select('formKey')
        .distinct()
        .where('connectionId', '=', connectionId)
        .where('addOn', '=', addOn)
        .where('formKey', 'in', [...new Set(formKeys)])
        .execute();
      return rows.map((row) => row.formKey);
    },

    /** How many attempts' copies a form has. */
    async countDraws(name: QuizFormName): Promise<number> {
      const row = await db
        .selectFrom('adminium_quiz_draws')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('connectionId', '=', name.connectionId)
        .where('addOn', '=', name.addOn)
        .where('formKey', '=', name.formKey)
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** The sample keys of these forms, gone with their sample rows; a key staff wrote stays. */
    async dropSampleKeys(connectionId: string, addOn: string, formKeys: readonly string[]): Promise<number> {
      if (formKeys.length === 0) return 0;
      const result = await db
        .deleteFrom('adminium_quiz_keys')
        .where('connectionId', '=', connectionId)
        .where('addOn', '=', addOn)
        .where('formKey', 'in', [...formKeys])
        .where('sample', '=', writeBool(meta, true) as never)
        .executeTakeFirst();
      return Number(result.numDeletedRows);
    },

    /** An attempt's copy, kept as it was drawn. False when the attempt has one already. */
    async keepDraw(draw: Omit<QuizDrawRecord, 'answers' | 'savedAt' | 'graded' | 'createdAt'>, at: number = Date.now()): Promise<boolean> {
      fitsAttempt(draw);
      fitsForm(draw);
      try {
        await db
          .insertInto('adminium_quiz_draws')
          .values({ id: newId('qzd'), connectionId: draw.connectionId, app: draw.app, attemptTable: draw.attemptTable, attemptKey: draw.attemptKey, addOn: draw.addOn, formKey: draw.formKey, copy: draw.copy, copyHash: draw.copyHash, answers: null, savedAt: null, graded: null, createdAt: at })
          .execute();
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) return false;
        throw error;
      }
    },

    /** An attempt's copy, or null. */
    async drawOf(name: QuizAttemptName): Promise<QuizDrawRecord | null> {
      const row = await db
        .selectFrom('adminium_quiz_draws')
        .selectAll()
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('attemptTable', '=', name.attemptTable)
        .where('attemptKey', '=', name.attemptKey)
        .executeTakeFirst();
      return row === undefined ? null : drawOf(row as unknown as Record<string, unknown>);
    },

    /** An attempt's answers saved, over the ones it had. */
    async saveAnswers(name: QuizAttemptName, answers: string, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_quiz_draws')
        .set({ answers, savedAt: at })
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('attemptTable', '=', name.attemptTable)
        .where('attemptKey', '=', name.attemptKey)
        .execute();
    },

    /** The points a person gave an attempt's graded questions, over the ones it had. */
    async grade(name: QuizAttemptName, graded: string): Promise<void> {
      await db
        .updateTable('adminium_quiz_draws')
        .set({ graded })
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('attemptTable', '=', name.attemptTable)
        .where('attemptKey', '=', name.attemptKey)
        .execute();
    },
  };
}

export type QuizStoreRepo = ReturnType<typeof quizStoreRepo>;
