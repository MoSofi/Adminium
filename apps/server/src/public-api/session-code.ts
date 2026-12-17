// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SESSION CODE: a create through an entry with `sessionCode` (an
 * attendance mark) is taken only with the code of the session it names, typed
 * in the `x-adminium-code` header, while that code is open. Checked on the
 * server against the session's row as stored now: a code of another session,
 * one renewed since, one not yet opened or past its minutes, opens nothing.
 * The route holds every typed code to the visitor's guess limits.
 */
import { timingSafeEqual } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { wallTimesAsInstants } from '../crud/instants.js';
import { parseRecordId } from '../crud/records.js';

const column = z.string().min(1).max(128);

export const sessionCodeWireSchema = z.object({ table: z.string().min(1).max(200), link: column, column, opened: column, minutes: z.number().int().min(1).max(240) }).strict();
export type SessionCodeSpec = z.infer<typeof sessionCodeWireSchema>;

/** How a typed code stands against the session named. */
export type SessionCodeAnswer = 'open' | 'wrong' | 'closed';

/** A code as typed or kept, compared the same way: no spaces or dashes, upper case. */
const plain = (code: string): string => code.replace(/[\s-]+/g, '').toUpperCase();

function same(a: string, b: string): boolean {
  const x = Buffer.from(plain(a));
  const y = Buffer.from(plain(b));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/** A moment as read back from any engine. */
function instant(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.getTime();
  // A count of milliseconds (an engine that keeps a moment as a number).
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value);
  // SQLite and MySQL hand a wall time with no zone: it was written as UTC.
  const parsed = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Whether `typed` is the open code of the session `session` names. A session
 * not there, a key that is no key: wrong. The right code, not open: closed.
 */
export async function sessionCodeAnswer(input: { db: Kysely<never>; view: SnapshotView; dialect: Dialect; spec: SessionCodeSpec; session: unknown; typed: string; now: number }): Promise<SessionCodeAnswer> {
  let table: ResolvedTable;
  try {
    table = input.view.table(input.spec.table);
  } catch {
    return 'wrong';
  }
  if (input.session === null || input.session === undefined || table.primaryKey.length !== 1) return 'wrong';
  let pk: Record<string, unknown>;
  try {
    pk = parseRecordId(table, String(input.session));
  } catch {
    return 'wrong';
  }
  const key = table.primaryKey[0]!;
  const db = input.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const row = (await db
    .selectFrom(table.id)
    .select([sql.ref(input.spec.column).as('c'), sql.ref(input.spec.opened).as('o')] as never)
    .where((eb) => eb(db.dynamic.ref(key), '=', pk[key] as never))
    .limit(1)
    .executeTakeFirst()) as { c?: unknown; o?: unknown } | undefined;
  if (row === undefined || typeof row.c !== 'string' || !same(row.c, input.typed)) return 'wrong';
  // As the engine keeps it: SQLite a wall time on this server's clock, the others an instant.
  const opened = instant(wallTimesAsInstants({ [input.spec.opened]: row.o }, table.columns, input.dialect)[input.spec.opened]);
  // A second's grace before it opened: an engine that keeps whole seconds rounds a moment up (MySQL).
  if (opened === null || input.now + 1_000 < opened || input.now > opened + input.spec.minutes * 60_000) return 'closed';
  return 'open';
}
