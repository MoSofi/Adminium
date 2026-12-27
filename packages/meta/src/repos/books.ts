// SPDX-License-Identifier: MIT
/** booksRepo — the owner's matching, switches and answers for one company's books (wave 0281). */
import { createHash } from 'node:crypto';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { affected, isDuplicateKeyError } from './util.js';

export interface BooksMatchRow {
  line: string;
  account: string;
  taxCode: string | null;
  /** The rate of that tax code when it was matched, in hundredths of a percent. */
  rateBp?: number | null;
}

export const BOOKS_GEARS = ['off', 'first', 'self'] as const;
export type BooksGear = (typeof BOOKS_GEARS)[number];

export interface BooksRuleRow {
  rule: string;
  gear: BooksGear;
  /** Nothing of this rule before it. */
  sinceDay: string;
  /** The last day up to which its days were put together, without a gap. Null: none yet. */
  doneTo: string | null;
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

/** A file made for an adviser, without its bytes. */
export interface BooksFile {
  id: string;
  channelId: string;
  service: string;
  name: string;
  fromDay: string;
  toDay: string;
  kinds: string;
  part: number;
  sha256: string;
  lineCount: number;
  madeBy: string | null;
  madeAt: number;
  /** Somebody said that the adviser has it: from then on it stays as it is. */
  handedBy: string | null;
  handedAt: number | null;
}
const FILE_COLUMNS = ['id', 'channelId', 'service', 'name', 'fromDay', 'toDay', 'kinds', 'part', 'sha256', 'lineCount', 'madeBy', 'madeAt', 'handedBy', 'handedAt'] as const;
const fileOf = <T extends { part: unknown; lineCount: unknown; madeAt: unknown; handedAt: unknown }>(row: T) => ({ ...row, part: Number(row.part), lineCount: Number(row.lineCount), madeAt: Number(row.madeAt), handedAt: row.handedAt === null ? null : Number(row.handedAt) });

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
      return db.selectFrom('adminium_books_matches').select(['line', 'account', 'taxCode', 'rateBp']).where('channelId', '=', channelId).orderBy('line').execute();
    },

    async setMatch(channelId: string, match: BooksMatchRow, by: string, at: number): Promise<void> {
      const to = { account: match.account, taxCode: match.taxCode, rateBp: match.rateBp ?? null, setBy: by, setAt: at };
      await put(
        () => db.updateTable('adminium_books_matches').set(to).where('channelId', '=', channelId).where('line', '=', match.line).executeTakeFirst(),
        () => db.insertInto('adminium_books_matches').values({ id: newId('bkm'), channelId, line: match.line, ...to }).execute(),
      );
    },

    async dropMatch(channelId: string, line: string): Promise<void> {
      await db.deleteFrom('adminium_books_matches').where('channelId', '=', channelId).where('line', '=', line).execute();
    },

    async rules(channelId: string): Promise<BooksRuleRow[]> {
      const rows = await db.selectFrom('adminium_books_rules').select(['rule', 'gear', 'sinceDay', 'doneTo', 'setBy', 'setAt']).where('channelId', '=', channelId).orderBy('rule').execute();
      return rows.map((row) => ({ ...row, gear: row.gear as BooksGear, setAt: Number(row.setAt) }));
    },

    async setRule(channelId: string, rule: { rule: string; gear: BooksGear; sinceDay: string }, by: string, at: number): Promise<void> {
      const to = { gear: rule.gear, sinceDay: rule.sinceDay, setBy: by, setAt: at };
      await put(
        () => db.updateTable('adminium_books_rules').set(to).where('channelId', '=', channelId).where('rule', '=', rule.rule).executeTakeFirst(),
        () => db.insertInto('adminium_books_rules').values({ id: newId('bkr'), channelId, rule: rule.rule, doneTo: null, ...to }).execute(),
      );
    },

    /** The days of a rule are put together up to this one. Null: none is, and they begin anew. */
    async doneTo(channelId: string, rule: string, day: string | null): Promise<void> {
      const change = db.updateTable('adminium_books_rules').set({ doneTo: day }).where('channelId', '=', channelId).where('rule', '=', rule);
      await (day === null ? change : change.where((eb) => eb.or([eb('doneTo', 'is', null), eb('doneTo', '<', day)]))).execute();
    },

    /** Another first day for everything: no day is put together yet, and nothing was noticed. */
    async beginAnew(channelId: string): Promise<void> {
      await db.updateTable('adminium_books_rules').set({ doneTo: null }).where('channelId', '=', channelId).execute();
      await db.deleteFrom('adminium_books_notes').where('channelId', '=', channelId).execute();
    },

    /** Somebody says that an order whose only money is a test payment is a real sale. Said twice is said once. */
    async sayReal(channelId: string, order: { place: string; entry: string; rowKey: string }, by: { id: string; name: string }, at: number): Promise<void> {
      const id = createHash('sha256').update(JSON.stringify([channelId, order.place, order.entry, order.rowKey])).digest('hex');
      const row = { id, channelId, ...order, setBy: by.id, setName: by.name.slice(0, 200), setAt: at };
      await db.insertInto('adminium_books_real').values(row).execute().catch((error: unknown) => {
        if (!isDuplicateKeyError(error)) throw error;
      });
    },

    async realSales(channelId: string, place: string): Promise<{ entry: string; rowKey: string; setBy: string; setName: string; setAt: number }[]> {
      const rows = await db.selectFrom('adminium_books_real').select(['entry', 'rowKey', 'setBy', 'setName', 'setAt']).where('channelId', '=', channelId).where('place', '=', place).orderBy('id').execute();
      return rows.map((row) => ({ ...row, setAt: Number(row.setAt) }));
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

    /** Notes orders for a day. The same one twice is one note. */
    async note(channelId: string, place: string, day: string, orders: readonly { entry: string; rowKey: string }[], at: number): Promise<void> {
      const rows = orders.map((one) => ({ id: createHash('sha256').update(JSON.stringify([channelId, place, day, one.entry, one.rowKey])).digest('hex'), channelId, place, day, ...one, createdAt: at }));
      for (let from = 0; from < rows.length; from += 200) {
        const some = rows.slice(from, from + 200);
        const known = new Set((await db.selectFrom('adminium_books_notes').select('id').where('id', 'in', some.map((one) => one.id)).execute()).map((one) => one.id));
        for (const row of some) {
          if (known.has(row.id)) continue;
          await db
            .insertInto('adminium_books_notes')
            .values(row)
            .execute()
            .catch((error: unknown) => {
              if (!isDuplicateKeyError(error)) throw error;
            });
        }
      }
    },

    /** The days of a place begin anew. */
    async forgetNotes(channelId: string, place: string): Promise<void> {
      await db.deleteFrom('adminium_books_notes').where('channelId', '=', channelId).where('place', '=', place).execute();
    },

    async notesOn(channelId: string, place: string, day: string): Promise<{ entry: string; rowKey: string }[]> {
      return db.selectFrom('adminium_books_notes').select(['entry', 'rowKey']).where('channelId', '=', channelId).where('place', '=', place).where('day', '=', day).orderBy('id').execute();
    },

    /** The files made for a company, the newest first. */
    async files(channelId: string): Promise<BooksFile[]> {
      return (await db.selectFrom('adminium_books_files').select([...FILE_COLUMNS]).where('channelId', '=', channelId).orderBy('madeAt', 'desc').orderBy('id', 'desc').execute()).map(fileOf);
    },

    /** One, with the bytes it was made with. */
    async file(id: string): Promise<(BooksFile & { bytes: Buffer }) | null> {
      const row = await db.selectFrom('adminium_books_files').select([...FILE_COLUMNS, 'bytes']).where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : { ...fileOf(row), bytes: Buffer.from(row.bytes, 'base64') };
    },

    /** The adviser has it. Said twice is said once. */
    async handFile(id: string, by: string, at: number): Promise<boolean> {
      const done = await db.updateTable('adminium_books_files').set({ handedBy: by, handedAt: at }).where('id', '=', id).where('handedAt', 'is', null).executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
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
