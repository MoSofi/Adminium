// SPDX-License-Identifier: MIT
/** booksRepo — the owner's matching, switches and answers for one company's books (wave 0281). */
import { createHash } from 'node:crypto';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { PartFigures } from './outside-sends.js';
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

/** What of a row counts as entered in the books by hand: figures as its own part of an entry would have. */
export interface BooksSeenPart {
  row: string;
  key: string;
  aspect: string;
  figures: PartFigures;
}

/** A line of the comparison with the books, as a person saw it when they said that it is seen to. */
export interface BooksSeenLine {
  place: string;
  /** In the list of its days, or beside the months because it has no day. */
  scope: 'month' | 'undated';
  why: string;
  connectionId: string;
  tableName: string;
  rowKey: string;
  /** The order whose matter it is, as in `outside_parts`. Null: none, or the row is not an order's. */
  owner: string | null;
  label: string;
  currency: string;
  figures: PartFigures;
  /** Null: it is only no longer shown, and counts for no sum. */
  parts: readonly BooksSeenPart[] | null;
  /** What it said, by its digest. Another figure is another line. */
  seen: string;
}
export interface BooksSeen extends BooksSeenLine {
  id: string;
  nth: number;
  note: string | null;
  setBy: string;
  setName: string;
  setAt: number;
}

/** `code` is a word of whoever writes the file. */
export interface BooksFileNote {
  code: string;
  ref: string | null;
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
  /** What its writer says of it as a whole. */
  notes: readonly BooksFileNote[];
  madeBy: string | null;
  madeAt: number;
  /** Somebody said that the adviser has it: from then on it stays as it is. */
  handedBy: string | null;
  handedAt: number | null;
}
const FILE_COLUMNS = ['id', 'channelId', 'service', 'name', 'fromDay', 'toDay', 'kinds', 'part', 'sha256', 'lineCount', 'notes', 'madeBy', 'madeAt', 'handedBy', 'handedAt'] as const;
const fileOf = <T extends { part: unknown; lineCount: unknown; notes: string | null; madeAt: unknown; handedAt: unknown }>(row: T) => ({ ...row, part: Number(row.part), lineCount: Number(row.lineCount), notes: row.notes === null ? [] : (JSON.parse(row.notes) as BooksFileNote[]), madeAt: Number(row.madeAt), handedAt: row.handedAt === null ? null : Number(row.handedAt) });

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
    async matches(channelId: string): Promise<(BooksMatchRow & { setAt: number })[]> {
      const rows = await db.selectFrom('adminium_books_matches').select(['line', 'account', 'taxCode', 'rateBp', 'setAt']).where('channelId', '=', channelId).orderBy('line').execute();
      return rows.map((row) => ({ ...row, setAt: Number(row.setAt) }));
    },

    /** Said again as it was, it is as old as before. */
    async setMatch(channelId: string, match: BooksMatchRow, by: string, at: number): Promise<void> {
      const was = await db.selectFrom('adminium_books_matches').select(['account', 'taxCode', 'rateBp']).where('channelId', '=', channelId).where('line', '=', match.line).executeTakeFirst();
      if (was !== undefined && was.account === match.account && was.taxCode === match.taxCode && was.rateBp === (match.rateBp ?? null)) return;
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

    async realSales(channelId: string, place: string): Promise<{ id: string; entry: string; rowKey: string; setBy: string; setName: string; setAt: number }[]> {
      const rows = await db.selectFrom('adminium_books_real').select(['id', 'entry', 'rowKey', 'setBy', 'setName', 'setAt']).where('channelId', '=', channelId).where('place', '=', place).orderBy('id').execute();
      return rows.map((row) => ({ ...row, setAt: Number(row.setAt) }));
    },

    /** The lines that somebody has seen to by hand, the oldest first. */
    async seen(channelId: string, place?: string): Promise<BooksSeen[]> {
      let read = db.selectFrom('adminium_books_seen').selectAll().where('channelId', '=', channelId);
      if (place !== undefined) read = read.where('place', '=', place);
      return (await read.orderBy('setAt').orderBy('id').execute()).map(({ channelId: _channel, ...row }) => ({
        ...row,
        scope: row.scope === 'undated' ? ('undated' as const) : ('month' as const),
        figures: JSON.parse(row.figures) as PartFigures,
        parts: row.parts === null ? null : (JSON.parse(row.parts) as BooksSeenPart[]),
        nth: Number(row.nth),
        setAt: Number(row.setAt),
      }));
    },

    /**
     * Keeps that somebody has seen to these lines: all of them, or none.
     * `nth` is one more than the row had when the lines were read, so two
     * people at the same moment say it once: its figures never count twice.
     */
    async see(channelId: string, lines: readonly (BooksSeenLine & { nth: number })[], said: { by: { id: string; name: string }; note: string | null }, at: number): Promise<number> {
      const keep = () => db.transaction().execute(async (trx) => {
        let made = 0;
        for (const { figures, parts, label, ...line } of lines) {
          const id = createHash('sha256').update(JSON.stringify([channelId, line.place, line.connectionId, line.tableName, line.rowKey, line.seen, line.nth])).digest('hex');
          const known = await trx.selectFrom('adminium_books_seen').select('id').where('id', '=', id).executeTakeFirst();
          if (known !== undefined) continue;
          await trx
            .insertInto('adminium_books_seen')
            .values({ id, channelId, ...line, label: label.slice(0, 255), figures: JSON.stringify(figures), parts: parts === null ? null : JSON.stringify(parts), note: said.note === null ? null : said.note.slice(0, 500), setBy: said.by.id, setName: said.by.name.slice(0, 200), setAt: at })
            .execute();
          made += 1;
        }
        return made;
      });
      try {
        return await keep();
      } catch (error) {
        // Somebody said the same in this very moment: now it is known.
        if (!isDuplicateKeyError(error)) throw error;
        return keep();
      }
    },

    /** Takes back what somebody said of these: that they are seen to, or that they are real sales. */
    async takeBack(channelId: string, ids: readonly string[]): Promise<{ id: string; place: string; rowKey: string; as: 'seen' | 'real' }[]> {
      return db.transaction().execute(async (trx) => {
        const out: { id: string; place: string; rowKey: string; as: 'seen' | 'real' }[] = [];
        for (const [table, as] of [['adminium_books_seen', 'seen'], ['adminium_books_real', 'real']] as const) {
          const mine = await trx.selectFrom(table).select(['id', 'place', 'rowKey']).where('channelId', '=', channelId).where('id', 'in', [...ids]).execute();
          if (mine.length === 0) continue;
          await trx.deleteFrom(table).where('channelId', '=', channelId).where('id', 'in', mine.map((one) => one.id)).execute();
          out.push(...mine.map((one) => ({ ...one, as })));
        }
        return out;
      });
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
