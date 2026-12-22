// SPDX-License-Identifier: MIT
/**
 * WHETHER WHOEVER HOLDS A PASS MAY COME IN NOW, and why not.
 *
 * In this order, so the first thing that is wrong is the one said:
 *
 *   unknown    no pass has this code
 *   elsewhere  it is good at another place (the reader's own places are asked first, so nothing else of it is said)
 *   in         somebody came in on it already
 *   none       the row holds no place any more, or not yet (called off, unpaid)
 *   over       its time has passed
 *   early      it opens later: `at` says when
 *   rules      its person has not agreed to the text everybody agrees to
 *
 * An address may stand in for a code where the app says so. It proves nothing
 * of who types it, so on a screen every miss is one answer (`none`): it never
 * says whether somebody is known here, booked elsewhere, or come and gone. A
 * desk is told of the rows it reaches, and of any other nothing: only the code
 * itself, in somebody's hand, says where it is good.
 *
 * Plain reads: nothing is written, and nothing is held.
 */
import { sql } from 'kysely';

import { canonicalCode, findByCode, plausibleCode, spellingOf } from '../crud/code-lookup.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { fetchVisible, type RowLimitContext } from '../crud/row-limit.js';
import { normaliseAddress, plausibleAddress } from '../public-api/claim-code.js';
import type { PassSetup } from './word.js';

export const PASS_WHYS = ['unknown', 'elsewhere', 'in', 'none', 'over', 'early', 'rules'] as const;
export type PassWhy = (typeof PASS_WHYS)[number];

export type PassJudged =
  | { ok: true; row: Row }
  /** `row`: only where the reader reaches it. */
  | { ok: false; why: PassWhy; row: Row | null; at?: string | undefined; place?: string | undefined };

const MINUTE = 60_000;
/** Rows of one person looked through for the one they came for. */
const PERSON_ROWS = 200;

const iso = (value: unknown): string | undefined => readInstant(value)?.toISOString();
export const keyOf = (setup: PassSetup, row: Row): unknown => row[setup.table.primaryKey[0]!];

/** The name of the place a row is at. */
export async function placeOf(setup: PassSetup, row: Row): Promise<string | undefined> {
  const { word, places, db } = setup;
  const link = word.place === undefined ? null : row[word.place.column];
  if (places === null || word.place === undefined || link === null || link === undefined) return undefined;
  const found = (await db.selectFrom(places.table.id as never).select(sql.ref(word.place.name).as('name') as never).where(sql.ref(places.key), '=', link as never).limit(1).executeTakeFirst()) as { name?: unknown } | undefined;
  return typeof found?.name === 'string' ? found.name : undefined;
}

/** The person a row is of; null when they are gone. */
export async function personOf(setup: PassSetup, row: Row): Promise<Row | null> {
  const link = row[setup.word.person.column];
  if (link === null || link === undefined) return null;
  return ((await setup.db.selectFrom(setup.people.id as never).selectAll().where(sql.ref(setup.personKey), '=', link as never).limit(1).executeTakeFirst()) as Row | undefined) ?? null;
}

/** The text everybody agrees to, as it is now: the newest of those in force. Null when the app asks for none, or none is in force. */
export async function textNow(setup: PassSetup): Promise<unknown> {
  const { signed, word, db } = setup;
  if (signed === null || word.signed === undefined) return null;
  let query = db.selectFrom(signed.texts.id as never).select(sql.ref(signed.textKey).as('key') as never);
  for (const one of word.signed.where) query = query.where(sql.ref(one.column), 'in', one.in as never);
  const found = (await query.orderBy(sql.ref(signed.textKey), 'desc').limit(1).executeTakeFirst()) as { key?: unknown } | undefined;
  return found?.key ?? null;
}

/** Whether the row's person agreed to the text in force; null when nothing is asked. */
export async function hasSigned(setup: PassSetup, row: Row): Promise<boolean | null> {
  const text = await textNow(setup);
  if (text === null || setup.signed === null || setup.word.signed === undefined) return null;
  const found = await setup.db
    .selectFrom(setup.signed.table.id as never)
    .select(sql.lit(1).as('one'))
    .where(sql.ref(setup.word.signed.person), '=', row[setup.word.person.column] as never)
    .where(sql.ref(setup.word.signed.of), '=', text as never)
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

/** What time and state say of one row, before anything of its person. */
export function timely(setup: PassSetup, row: Row, minutes: number, now: number): { ok: true } | { ok: false; why: 'in' | 'none' | 'over' | 'early'; at?: string | undefined } {
  const { state } = setup.word;
  const value = String(row[state.column] ?? '');
  if (value === state.in) return { ok: false, why: 'in', at: state.at === undefined ? undefined : iso(row[state.at]) };
  const starts = readInstant(row[setup.word.starts]);
  const ends = readInstant(row[setup.word.ends]);
  if (!state.good.includes(value) || starts === null || ends === null) return { ok: false, why: 'none' };
  if (now >= ends.getTime()) return { ok: false, why: 'over' };
  const opens = starts.getTime() - minutes * MINUTE;
  return now < opens ? { ok: false, why: 'early', at: new Date(opens).toISOString() } : { ok: true };
}

/** One row, judged for a reader held to `rows` (null: every row is theirs to read). */
export async function judge(setup: PassSetup, row: Row, rows: RowLimitContext | null, now: number): Promise<PassJudged> {
  const key = setup.table.primaryKey[0]!;
  if (rows !== null && (await fetchVisible(rows, setup.db as never, setup.table, { [key]: row[key] }, 'read')) === undefined) {
    return { ok: false, why: 'elsewhere', row: null, place: await placeOf(setup, row) };
  }
  const time = timely(setup, row, await setup.opens(), now);
  if (!time.ok) return { ok: false, why: time.why, row, at: time.at };
  return (await hasSigned(setup, row)) === false ? { ok: false, why: 'rules', row } : { ok: true, row };
}

/** The row this code is the pass of, or null. Only the whole code finds one: a number, a piece of a code or a list's key makes no query. */
export async function rowOfCode(setup: PassSetup, typed: string): Promise<Row | null> {
  const column = setup.table.table.columns?.find((one) => one.name === setup.word.code);
  const canonical = canonicalCode(typed);
  const whole = canonicalCode(column?.code?.prefix ?? '').length + (column?.code?.length ?? Number.POSITIVE_INFINITY);
  if (!plausibleCode(canonical) || canonical.length !== whole) return null;
  return findByCode(setup.db as never, setup.table.id, setup.word.code, spellingOf(column), canonical);
}

/** What a person's address finds: their rows still to come or running, the soonest first, judged one after another; the first that is good, else the first of all. Null: nobody, or nothing. */
export async function judgeAddress(setup: PassSetup, typed: string, rows: RowLimitContext | null, now: number): Promise<PassJudged | null> {
  const { word, db } = setup;
  if (word.person.email === undefined || !plausibleAddress(typed)) return null;
  const people = (await db.selectFrom(setup.people.id as never).select(sql.ref(setup.personKey).as('key') as never).where(sql`lower(trim(${sql.ref(word.person.email)}))`, '=', normaliseAddress(typed) as never).limit(2).execute()) as { key: unknown }[];
  if (people.length !== 1) return null;
  const found = (await db
    .selectFrom(setup.table.id as never)
    .selectAll()
    .where(sql.ref(word.person.column), '=', people[0]!.key as never)
    .where(sql.ref(word.state.column), 'in', [...word.state.good, word.state.in] as never)
    .orderBy(sql.ref(word.starts), 'desc')
    .limit(PERSON_ROWS)
    .execute()) as Row[];
  const ahead = found.filter((row) => (readInstant(row[word.ends])?.getTime() ?? 0) > now).reverse();
  let first: PassJudged | null = null;
  for (const row of ahead) {
    const judged = await judge(setup, row, rows, now);
    // Out of the reader's reach: as if they had no such row. An address proves nothing of who types it, so it never tells where somebody is.
    if (!judged.ok && judged.why === 'elsewhere') continue;
    // Agreeing to the rules is all that is missing: this is the one they came for.
    if (judged.ok || judged.why === 'rules') return judged;
    first ??= judged;
  }
  return first;
}
