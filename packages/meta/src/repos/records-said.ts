// SPDX-License-Identifier: MIT
/**
 * recordsSaidRepo — the rows of a record class that somebody was told of
 * before they go for good, and from which day each may go. Written and read by
 * the nightly deletion only (`retention/counted-first.ts` in the server).
 */
import { createHash } from 'node:crypto';
import { sql } from 'kysely';

import type { MetaDb } from '../connect.js';
import { affected } from './util.js';

/** How many lines one statement names. */
export const SAID_AT_ONCE = 200;

const digest = (...parts: readonly string[]): string => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
/** A class (`<connection>/<app>/<class>`), as its lines name it. */
export const saidClass = (name: string): string => digest(name);
/** One row of a class, by its table, its key and the day it counts from: a later row that was given the number of a deleted one is another. */
export const saidRow = (name: string, tableId: string, key: string, day: string): string => digest(name, tableId, key, day);

export function recordsSaidRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Writes lines ({@link saidRow}, at most {@link SAID_AT_ONCE}) of a class. One that is there keeps its day. */
    async add(name: string, ids: readonly string[], goesOn: string): Promise<void> {
      if (ids.length === 0) return;
      if (ids.length > SAID_AT_ONCE) throw new RangeError(`At most ${String(SAID_AT_ONCE)} lines are written at a time.`);
      const insert = db.insertInto('adminium_records_said').values(ids.map((id) => ({ id, classId: saidClass(name), goesOn })));
      if (meta.dialect === 'mysql') await insert.onDuplicateKeyUpdate({ id: sql.ref('id') }).execute();
      else await insert.onConflict((conflict) => conflict.column('id').doNothing()).execute();
    },

    /** Of these lines, the ones that are there, each with its day. */
    async among(ids: readonly string[]): Promise<Map<string, string>> {
      const out = new Map<string, string>();
      for (let from = 0; from < ids.length; from += SAID_AT_ONCE) {
        const rows = await db.selectFrom('adminium_records_said').select(['id', 'goesOn']).where('id', 'in', ids.slice(from, from + SAID_AT_ONCE)).execute();
        for (const row of rows) out.set(row.id, row.goesOn);
      }
      return out;
    },

    /** Whether anything was said of a class. */
    async any(name: string): Promise<boolean> {
      return (await db.selectFrom('adminium_records_said').select('id').where('classId', '=', saidClass(name)).limit(1).executeTakeFirst()) !== undefined;
    },

    /** A page of a class's lines, after `after`; with `day`, only those whose day has come. */
    async page(name: string, after: string | null, day?: string): Promise<string[]> {
      let query = db.selectFrom('adminium_records_said').select('id').where('classId', '=', saidClass(name));
      if (after !== null) query = query.where('id', '>', after);
      if (day !== undefined) query = query.where('goesOn', '<=', day);
      return (await query.orderBy('id', 'asc').limit(SAID_AT_ONCE).execute()).map((row) => row.id);
    },

    async drop(ids: readonly string[]): Promise<number> {
      if (ids.length === 0) return 0;
      return affected((await db.deleteFrom('adminium_records_said').where('id', 'in', [...ids]).executeTakeFirst()).numDeletedRows);
    },

    /** Lines of a class that is not among these (an app that was removed). */
    async ofOthers(names: readonly string[]): Promise<string[]> {
      const there = new Set(names.map(saidClass));
      // A class after another, so nobody's lines are read but those that are answered.
      for (let after = ''; ; ) {
        const next = await db.selectFrom('adminium_records_said').select('classId').where('classId', '>', after).orderBy('classId', 'asc').limit(1).executeTakeFirst();
        if (next === undefined) return [];
        if (!there.has(next.classId)) return (await db.selectFrom('adminium_records_said').select('id').where('classId', '=', next.classId).orderBy('id', 'asc').limit(SAID_AT_ONCE).execute()).map((row) => row.id);
        after = next.classId;
      }
    },
  };
}
