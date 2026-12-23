// SPDX-License-Identifier: MIT
/** booksRepo — the owner's matching, switches and answers for one company's books (wave 0281). */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { affected, isDuplicateKeyError } from './util.js';

export interface BooksMatchRow {
  line: string;
  account: string;
  taxCode: string | null;
}

export const BOOKS_GEARS = ['off', 'first', 'self'] as const;
export type BooksGear = (typeof BOOKS_GEARS)[number];

export interface BooksRuleRow {
  rule: string;
  gear: BooksGear;
  /** Nothing of this rule before it. */
  sinceDay: string;
  setBy: string | null;
  setAt: number;
}

export interface BooksAnswerRow {
  question: string;
  /** Null: asked, and nobody has answered. */
  answer: string | null;
  about: string | null;
  setBy: string | null;
  setName: string | null;
  setAt: number | null;
  toldAbout: string | null;
  toldAt: number | null;
}

export function booksRepo(meta: MetaDb) {
  const { db } = meta;

  /** Changes the row, or makes it; two at once end as one of them. */
  async function put(change: () => Promise<{ numUpdatedRows: bigint } | undefined>, make: () => Promise<unknown>): Promise<void> {
    if (affected((await change())?.numUpdatedRows ?? 0n) > 0) return;
    try {
      await make();
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      await change();
    }
  }

  return {
    async matches(channelId: string): Promise<BooksMatchRow[]> {
      return db.selectFrom('adminium_books_matches').select(['line', 'account', 'taxCode']).where('channelId', '=', channelId).orderBy('line').execute();
    },

    async setMatch(channelId: string, match: BooksMatchRow, by: string, at: number): Promise<void> {
      const to = { account: match.account, taxCode: match.taxCode, setBy: by, setAt: at };
      await put(
        () => db.updateTable('adminium_books_matches').set(to).where('channelId', '=', channelId).where('line', '=', match.line).executeTakeFirst(),
        () => db.insertInto('adminium_books_matches').values({ id: newId('bkm'), channelId, line: match.line, ...to }).execute(),
      );
    },

    async dropMatch(channelId: string, line: string): Promise<void> {
      await db.deleteFrom('adminium_books_matches').where('channelId', '=', channelId).where('line', '=', line).execute();
    },

    async rules(channelId: string): Promise<BooksRuleRow[]> {
      const rows = await db.selectFrom('adminium_books_rules').select(['rule', 'gear', 'sinceDay', 'setBy', 'setAt']).where('channelId', '=', channelId).orderBy('rule').execute();
      return rows.map((row) => ({ ...row, gear: row.gear as BooksGear, setAt: Number(row.setAt) }));
    },

    async setRule(channelId: string, rule: { rule: string; gear: BooksGear; sinceDay: string }, by: string, at: number): Promise<void> {
      const to = { gear: rule.gear, sinceDay: rule.sinceDay, setBy: by, setAt: at };
      await put(
        () => db.updateTable('adminium_books_rules').set(to).where('channelId', '=', channelId).where('rule', '=', rule.rule).executeTakeFirst(),
        () => db.insertInto('adminium_books_rules').values({ id: newId('bkr'), channelId, rule: rule.rule, ...to }).execute(),
      );
    },

    async answers(channelId: string): Promise<BooksAnswerRow[]> {
      const rows = await db.selectFrom('adminium_books_answers').select(['question', 'answer', 'about', 'setBy', 'setName', 'setAt', 'toldAbout', 'toldAt']).where('channelId', '=', channelId).orderBy('question').execute();
      return rows.map((row) => ({ ...row, setAt: row.setAt === null ? null : Number(row.setAt), toldAt: row.toldAt === null ? null : Number(row.toldAt) }));
    },

    async setAnswer(channelId: string, said: { question: string; answer: string; about: string | null }, by: { id: string; name: string }, at: number): Promise<void> {
      const to = { answer: said.answer, about: said.about, setBy: by.id, setName: by.name.slice(0, 200), setAt: at };
      await put(
        () => db.updateTable('adminium_books_answers').set(to).where('channelId', '=', channelId).where('question', '=', said.question).executeTakeFirst(),
        () => db.insertInto('adminium_books_answers').values({ id: newId('bka'), channelId, question: said.question, ...to, toldAbout: null, toldAt: null }).execute(),
      );
    },

    /** People were told that this waits for an answer. */
    async markAsked(channelId: string, question: string, about: string | null, at: number): Promise<void> {
      const to = { toldAbout: about, toldAt: at };
      await put(
        () => db.updateTable('adminium_books_answers').set(to).where('channelId', '=', channelId).where('question', '=', question).executeTakeFirst(),
        () => db.insertInto('adminium_books_answers').values({ id: newId('bka'), channelId, question, answer: null, about: null, setBy: null, setName: null, setAt: null, ...to }).execute(),
      );
    },
  };
}
export type BooksRepo = ReturnType<typeof booksRepo>;
