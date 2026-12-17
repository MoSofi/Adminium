// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SEATS: a buyer hands out what they bought by address, read through
 * their purchase (`publicAccess.seats`, see the manifest's `seats.ts`).
 *
 * Every rule is read from the rows now, inside the request:
 *   - an invite needs the purchase open, fewer holders not removed than its
 *     count, fewer invites today than the entry allows, and an address not
 *     already holding one of its seats. A second look after the row is made
 *     takes it back if two invites raced past the count together;
 *   - a taken seat freed by the buyer is a move: in any `movesWithinDays`
 *     days a purchase frees at most `count` of them. An invite nobody took is
 *     withdrawn freely;
 *   - the holder takes a seat only signed in with the address it went to.
 */
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { z } from 'zod';

import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { normaliseAddress } from './claim-code.js';

const column = z.string().min(1).max(128);
const scalar = z.union([z.string().max(256), z.number(), z.boolean()]);

export const seatsWireSchema = z
  .object({
    count: column,
    open: z.array(z.union([z.object({ column, in: z.array(scalar).min(1).max(8) }).strict(), z.object({ column, empty: z.boolean() }).strict()])).min(1).max(4),
    email: column,
    person: column,
    invited: column,
    accepted: column,
    removed: column,
    invitesPerDay: z.number().int().min(1).max(200),
    movesWithinDays: z.number().int().min(1).max(366),
  })
  .strict();
export type SeatsSpec = z.infer<typeof seatsWireSchema>;

/** Why a seat write is refused: the purchase is not open, every seat is held, today's invites are spent, the address holds one already, a taken seat moved too often. */
export type SeatRefusal = 'closed' | 'full' | 'invites' | 'taken' | 'moved';

const DAY_MS = 86_400_000;

export interface SeatStore {
  db: Kysely<never>;
  view: SnapshotView;
  dialect: Dialect;
}

/** The purchase and its holders: which tables, and how a holder names its purchase. */
export interface SeatPlace {
  spec: SeatsSpec;
  purchase: ResolvedTable;
  holders: ResolvedTable;
  /** The holders' column naming the purchase, and the purchase's column it holds. */
  via: { local: string; foreign: string };
}

type Db = Kysely<Record<string, Record<string, unknown>>>;

const where = (store: SeatStore, table: ResolvedTable, filter: RecordFilter) => (eb: never) =>
  compileFilter(eb, { view: store.view, table, canReadPii: true, dynamic: (store.db as unknown as Db).dynamic as never, dialect: store.dialect }, filter) as never;

/** Holders of one purchase that `filter` keeps, counted. */
async function holdersCount(store: SeatStore, place: SeatPlace, purchase: unknown, filter: RecordFilter | null): Promise<number> {
  const db = store.db as unknown as Db;
  const all: RecordFilter = { and: [{ column: place.via.local, op: 'eq', value: purchase }, ...(filter === null ? [] : [filter])] };
  const row = (await db
    .selectFrom(place.holders.id)
    .select(sql<number>`count(*)`.as('n') as never)
    .where(where(store, place.holders, all) as never)
    .executeTakeFirst()) as { n?: unknown } | undefined;
  return Number(row?.n ?? 0);
}

/** The purchase as stored, with how many seats it has; null when there is none, or it is not open. */
export async function openPurchase(store: SeatStore, place: SeatPlace, purchase: unknown): Promise<{ count: number } | null> {
  const db = store.db as unknown as Db;
  const open: RecordFilter = {
    and: [
      { column: place.via.foreign, op: 'eq', value: purchase },
      ...place.spec.open.map((condition): RecordFilter => ('in' in condition ? { column: condition.column, op: 'in', value: [...condition.in] } : { column: condition.column, op: condition.empty ? 'is_null' : 'not_null' })),
    ],
  };
  const row = (await db
    .selectFrom(place.purchase.id)
    .select(sql.ref(place.spec.count).as('n') as never)
    .where(where(store, place.purchase, open) as never)
    .limit(1)
    .executeTakeFirst()) as { n?: unknown } | undefined;
  if (row === undefined) return null;
  const count = Number(row.n ?? 0);
  return { count: Number.isFinite(count) ? count : 0 };
}

const live = (spec: SeatsSpec): RecordFilter => ({ column: spec.removed, op: 'is_null' });

/** A moment as the column keeps it, for a comparison every engine reads the same way. */
const momentOf = (table: ResolvedTable, column: string, at: number): unknown => {
  const found = table.columns.get(column);
  return found === undefined ? new Date(at).toISOString() : normalizeWriteValue(found, new Date(at).toISOString());
};

/** Why an invite of `email` to `purchase` is refused now, or null when it may go. */
export async function inviteRefusal(store: SeatStore, place: SeatPlace, purchase: unknown, email: string, now: number): Promise<SeatRefusal | null> {
  const open = await openPurchase(store, place, purchase);
  if (open === null) return 'closed';
  if ((await holdersCount(store, place, purchase, live(place.spec))) >= open.count) return 'full';
  if ((await holdersCount(store, place, purchase, { column: place.spec.invited, op: 'gte', value: momentOf(place.holders, place.spec.invited, now - DAY_MS) })) >= place.spec.invitesPerDay) return 'invites';
  const db = store.db as unknown as Db;
  const held = (await db
    .selectFrom(place.holders.id)
    .select(sql.ref(place.spec.email).as('e') as never)
    .where(where(store, place.holders, { and: [{ column: place.via.local, op: 'eq', value: purchase }, live(place.spec)] }) as never)
    .limit(open.count + 1)
    .execute()) as { e?: unknown }[];
  const asked = normaliseAddress(email);
  if (held.some((row) => typeof row.e === 'string' && normaliseAddress(row.e) === asked)) return 'taken';
  return null;
}

/** After an invite: whether the purchase now holds more seats than it has (two invites raced past the count). */
export async function overfull(store: SeatStore, place: SeatPlace, purchase: unknown): Promise<boolean> {
  const open = await openPurchase(store, place, purchase);
  return open === null || (await holdersCount(store, place, purchase, live(place.spec))) > open.count;
}

/** Why freeing a taken seat is refused now (it moved too often), or null. A seat nobody took is not asked. */
export async function moveRefusal(store: SeatStore, place: SeatPlace, purchase: unknown, now: number): Promise<SeatRefusal | null> {
  const db = store.db as unknown as Db;
  const row = (await db
    .selectFrom(place.purchase.id)
    .select(sql.ref(place.spec.count).as('n') as never)
    .where(where(store, place.purchase, { column: place.via.foreign, op: 'eq', value: purchase }) as never)
    .limit(1)
    .executeTakeFirst()) as { n?: unknown } | undefined;
  const count = Number(row?.n ?? 0);
  const since = momentOf(place.holders, place.spec.removed, now - place.spec.movesWithinDays * DAY_MS);
  const moved = await holdersCount(store, place, purchase, { and: [{ column: place.spec.accepted, op: 'not_null' }, { column: place.spec.removed, op: 'gte', value: since }] });
  return moved >= count ? 'moved' : null;
}
