// SPDX-License-Identifier: MIT
/**
 * WHAT A PERSON STILL HOLDS, WHEN THEY ASK TO BE FORGOTTEN: a pack of visits,
 * a gift card, store credit, on an add-on's table that declares `holders`.
 *
 *  - A row with NO VALUE LEFT (used up, expired, refunded, voided) loses the
 *    person's name, address and key at once, and the address on the mail sent
 *    about it. Its amounts and its ledger stay.
 *  - A row with VALUE LEFT keeps them, so it stays spendable by the person who
 *    holds it, and its `forgotten` mark is set. The mark says nothing about
 *    them. Once a day the sweep finds marked rows whose value has ended and
 *    empties them, so the promise holds without anybody remembering it.
 *
 * Which rows are theirs:
 *
 *  - on the public door, by a link and never by a typed address: the keyed
 *    hash of the address they proved (`key`), or their own purchase (`sale`),
 *    and then only if the address on the row is the one they proved. A gift
 *    they bought for somebody else stays that person's, whole. A card somebody
 *    else bought for them names them by a typed address alone, so the door
 *    cannot reach it;
 *  - in the staff erasure, by the address, or by the rows that are theirs
 *    (`held-who.ts`), as that erasure finds everything;
 *  - on both, what hangs on a row of theirs by a declared link and names
 *    nobody else (`held-links.ts`).
 *
 * The writes are direct, as the erasure's are (`erase-rows.ts`): no save, no
 * rule, no mail. A table the law keeps is never touched.
 */
import type { Dialect } from '@adminium/engine';
import type { Holders } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import { resolveTableRef, tableRefIndex, type TableRefIndex } from '../apps/table-ref.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { scrubAuditImages, type ImageTarget } from './erase-meta.js';
import { blankRow, pkOf } from './erase-rows.js';
import type { ErasedRole } from './erase-values.js';
import { partsOf, withParts } from './held-links.js';
import { heldDatabases, holderTablesOn, type HolderTable } from './held-tables.js';
import { isBlank, nameOnRow, rowsNaming, whoOnRow, type HeldPerson, type HeldTarget, type HolderPerson } from './held-who.js';
import { addressIs } from './reading.js';
import type { AppScope } from './scope.js';
import { again } from './again.js';
import { isAddress } from './values.js';

export { holderTablesOn, type HolderTable } from './held-tables.js';

/** Who is asking, on the public door. `person` is their own row, for what they bought. */
export interface HeldAsker {
  address: string;
  key: string | null;
  person?: { table: ResolvedTable; key: unknown };
}

export interface HeldOutcome {
  /** Rows that still have value and keep the person's details. */
  kept: number;
  /** Rows with none left, emptied now. */
  emptied: number;
}

/** What the staff erasure does to one row: whose details go or stay. */
interface TheirRow {
  row: Row;
  theirs: HolderPerson[];
}

/** How many keys one `in` list carries. */
const CHUNK = 500;
/** How many rows one round of the sweep reads. */
const BATCH = 200;
const DAY_MS = 86_400_000;

const normal = (address: string): string => address.trim().toLowerCase();
const chunks = <T>(items: readonly T[]): T[][] => {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += CHUNK) out.push(items.slice(at, at + CHUNK));
  return out;
};
const set = (value: unknown): boolean => value !== null && value !== undefined && value !== '';
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 't';
/** A yes as each engine keeps one: SQLite and MySQL as a number. */
const yesOn = (dialect: Dialect): boolean | number => (dialect === 'postgres' ? true : 1);

const dayOf = (value: unknown): string | null => {
  if (!set(value)) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
};

/**
 * Whether a row is still worth something. A day's grace on the last day, for
 * a business in any timezone: a row is emptied a day late, never a day early.
 * A figure not worked out yet counts as live for the same reason.
 */
export function isLive(live: Holders['live'], row: Row, now: number): boolean {
  const status = String(row[live.status] ?? '');
  if (!live.open.includes(status)) return false;
  if (live.until !== undefined) {
    const last = dayOf(row[live.until]);
    if (last !== null && last < new Date(now - DAY_MS).toISOString().slice(0, 10)) return false;
  }
  if (live.waiting?.includes(status) === true) return true;
  const left = row[live.left];
  return !set(left) || Number(left) > 0;
}

/** The keys of one table's rows that lead to the person, by one link or by two. */
async function keysLeadingTo(db: Kysely<SourceDatabase>, view: SnapshotView, tableId: string, person: NonNullable<HeldAsker['person']>): Promise<unknown[]> {
  const table = view.table(tableId);
  if (table.primaryKey.length !== 1) return [];
  const links = view.model.relations.filter((relation) => relation.through === null && relation.from.columns.length === 1);
  const pick = async (from: ResolvedTable, column: string, values: readonly unknown[]): Promise<unknown[]> => {
    const out: unknown[] = [];
    for (const part of chunks(values)) {
      const rows = (await db.selectFrom(from.id as never).select(sql.ref(from.primaryKey[0]!).as('k') as never).where(sql.ref(column), 'in', part as never).execute()) as { k: unknown }[];
      out.push(...rows.map((row) => row.k));
    }
    return out;
  };
  const direct = links.find((relation) => relation.from.tableId === table.id && relation.to.tableId === person.table.id);
  if (direct !== undefined) return pick(table, direct.from.columns[0]!, [person.key]);
  for (const step of links.filter((relation) => relation.from.tableId === table.id)) {
    const middle = view.table(step.to.tableId);
    if (middle.primaryKey.length !== 1) continue;
    const up = links.find((relation) => relation.from.tableId === middle.id && relation.to.tableId === person.table.id);
    if (up === undefined) continue;
    const parents = await pick(middle, up.from.columns[0]!, [person.key]);
    return parents.length === 0 ? [] : pick(table, step.from.columns[0]!, parents);
  }
  return [];
}

/** The rows of a table that name this person, on the public door: by their key, or by what they bought. */
async function rowsOf(db: Kysely<SourceDatabase>, view: SnapshotView, index: TableRefIndex, held: HolderTable, holder: HolderPerson, asker: HeldAsker): Promise<Row[]> {
  const address = normal(asker.address);
  const found = new Map<string, Row>();
  const pk = held.table.primaryKey[0]!;
  const keep = (rows: readonly Row[]) => {
    for (const row of rows) found.set(String(row[pk]), row);
  };
  const from = () => db.selectFrom(held.table.id as never).selectAll();
  if (holder.key !== undefined && asker.key !== null) keep((await from().where(sql.ref(holder.key), '=', asker.key as never).execute()) as Row[]);
  if (holder.sale !== undefined && asker.person !== undefined) {
    const sale = holder.sale;
    const named = (await db.selectFrom(held.table.id as never).select(sql.ref(sale.table).as('t') as never).distinct().execute()) as { t: unknown }[];
    for (const { t } of named) {
      if (typeof t !== 'string' || t === '') continue;
      const tableId = resolveTableRef(index, t)?.tableId;
      if (tableId === undefined) continue;
      const keys = await keysLeadingTo(db, view, tableId, asker.person);
      for (const part of chunks(keys.map(String))) {
        const rows = (await from().where(sql.ref(sale.table), '=', t as never).where(sql.ref(sale.row), 'in', part as never).execute()) as Row[];
        // Bought by them, and for them: a gift for somebody else keeps that person's details.
        keep(rows.filter((row) => typeof row[holder.email] === 'string' && normal(row[holder.email] as string) === address));
      }
    }
  }
  return [...found.values()];
}

/** The entry, and those that share its mark with no address of their own: one person (`held-who.ts`). */
const withSamePerson = (held: HolderTable, holder: HolderPerson, row: Row): HolderPerson[] => [holder, ...held.holders.people.filter((one) => one !== holder && one.forgotten === holder.forgotten && !set(row[one.email]))];

/** Sets a row's mark, empties this person's details from it when `empty`, and takes the address off the mail about it. */
async function writeRow(db: Kysely<SourceDatabase>, dialect: Dialect, held: HolderTable, holder: HolderPerson, row: Row, empty: boolean): Promise<void> {
  const { table } = held;
  if (!table.columns.has(holder.forgotten)) return;
  const values: Row = yes(row[holder.forgotten]) ? {} : { [holder.forgotten]: yesOn(dialect) };
  if (empty) {
    const columns = new Map<string, ErasedRole>([[holder.email, 'email']]);
    if (holder.name !== undefined) columns.set(holder.name, 'name');
    if (holder.key !== undefined) columns.set(holder.key, 'other');
    if (holder.phone !== undefined) columns.set(holder.phone, 'other');
    Object.assign(values, blankRow(table, row, columns, dialect, '', new Map()).values);
  }
  if (Object.keys(values).length > 0) {
    let update = db.updateTable(table.id as never).set(values as never);
    for (const [column, value] of Object.entries(pkOf(table, row))) update = update.where(sql.ref(column), '=', value as never);
    await update.execute();
  }
  const address = row[holder.email];
  if (!empty || typeof address !== 'string' || address === '') return;
  const key = row[table.primaryKey[0]!];
  for (const mail of held.mail) {
    const sent = (await db.selectFrom(mail.table.id as never).selectAll().where(sql.ref(mail.link), '=', key as never).where(addressIs(mail.to, normal(address))).execute()) as Row[];
    for (const message of sent.filter((one) => isAddress(one[mail.to], normal(address)))) {
      const blank = blankRow(mail.table, message, new Map<string, ErasedRole>([[mail.to, 'email']]), dialect, '', new Map()).values;
      const waiting = message[mail.status] === 'queued';
      if (waiting) {
        // Skipped, as a message to a person who deleted their details is (`outbox/forgotten.ts`).
        blank[mail.status] = 'skipped';
        if (mail.error !== undefined) blank[mail.error] = 'No email on file';
        const reason = mail.skipReason === undefined ? undefined : mail.table.table.columns.find((column) => column.name === mail.skipReason);
        if (reason !== undefined) blank[mail.skipReason!] = 'no-longer-needed';
      }
      if (Object.keys(blank).length === 0) continue;
      let change = db.updateTable(mail.table.id as never).set(blank as never);
      for (const [column, value] of Object.entries(pkOf(mail.table, message))) change = change.where(sql.ref(column), '=', value as never);
      await change.execute();
    }
  }
}

/**
 * A person's address changed, by their own proved change or at the desk: what
 * they hold by their key goes with them. Left behind, the old mailbox's next
 * owner could prove that address and spend it, and the person could neither
 * spend it nor have it found when they delete their details. A row that only
 * holds a typed address, with no key, proves nothing and stays as typed.
 *
 * Row by row: a table may keep one row for an address (a loyalty member), and
 * the new address may have its own there already. That row stays where it is,
 * and is said; everything else they hold still goes with them.
 */
export async function moveHeldToAddress(
  deps: {
    meta: MetaDb;
    db: Kysely<SourceDatabase>;
    keyOf: (connectionId: string, address: string) => string;
    log?: { warn(details: object, message: string): void } | undefined;
  },
  connectionId: string,
  view: SnapshotView,
  from: string,
  to: string,
): Promise<number> {
  if (normal(from) === normal(to)) return 0;
  const tables = await holderTablesOn(deps.meta, connectionId, view);
  if (tables.length === 0) return 0;
  const fromKey = deps.keyOf(connectionId, from);
  const toKey = deps.keyOf(connectionId, to);
  let moved = 0;
  for (const held of tables) {
    const pk = held.table.primaryKey[0]!;
    let stayed = 0;
    for (const holder of held.holders.people) {
      if (holder.key === undefined) continue;
      const theirs = (await deps.db.selectFrom(held.table.id as never).select(sql.ref(pk).as('key') as never).where(sql.ref(holder.key), '=', fromKey as never).execute()) as { key: unknown }[];
      for (const { key } of theirs) {
        try {
          // Still theirs: read a moment ago, outside any transaction.
          const changed = await deps.db
            .updateTable(held.table.id as never)
            .set({ [holder.key]: toKey, [holder.email]: to.trim() } as never)
            .where(sql.ref(pk), '=', key as never)
            .where(sql.ref(holder.key), '=', fromKey as never)
            .executeTakeFirst();
          moved += Number(changed.numUpdatedRows);
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          stayed += 1;
        }
      }
    }
    if (stayed > 0) deps.log?.warn({ connectionId, table: held.table.id, rows: stayed }, 'what a person holds stayed at their old address: the new one has its own row in this table');
  }
  return moved;
}

/** How stored table names read on this database: asked before a transaction opens, where nothing may wait on another pool. */
export const heldIndex = (meta: MetaDb, connectionId: string, view: SnapshotView): Promise<TableRefIndex> => tableRefIndex(meta, connectionId, view.model);

/** Whether a table names a person by a typed address and a sale alone: a card somebody else bought for them, which the public door cannot reach. */
export const reachesGiftsOnlyBySale = (tables: readonly HolderTable[]): boolean => tables.some((held) => held.holders.people.some((holder) => holder.key === undefined && holder.sale !== undefined));

/** What a person's request does to what they hold, inside the caller's transaction. */
export async function forgetHeld(db: Kysely<SourceDatabase>, dialect: Dialect, view: SnapshotView, index: TableRefIndex, tables: readonly HolderTable[], asker: HeldAsker, now: number): Promise<HeldOutcome> {
  if (tables.length === 0) return { kept: 0, emptied: 0 };
  const kept = new Set<string>();
  const emptied = new Set<string>();
  const forget = async (held: HolderTable, row: Row, theirs: readonly HolderPerson[]): Promise<void> => {
    const live = isLive(held.holders.live, row, now);
    for (const one of theirs) await writeRow(db, dialect, held, one, row, !live);
    (live ? kept : emptied).add(`${held.table.id}\u0000${String(row[held.table.primaryKey[0]!])}`);
  };
  const theirs: { held: HolderTable; holder: HolderPerson; row: Row }[] = [];
  for (const held of tables) for (const holder of held.holders.people) for (const row of await rowsOf(db, view, index, held, holder, asker)) theirs.push({ held, holder, row });
  // What hangs on those rows, asked while they still say whose they are.
  const rows = theirs.map(({ held, holder, row }): HeldTarget => ({ connectionId: '', table: held.table.id, key: rowKeyOf(held.table, row), as: holder.forgotten, holds: typeof row[holder.email] === 'string' ? (row[holder.email] as string) : '' }));
  const parts = await partsOf(db, '', tables, { address: '', known: normal(asker.address), rows });
  for (const { held, holder, row } of theirs) await forget(held, row, withSamePerson(held, holder, row));
  for (const held of parts.length === 0 ? [] : tables) for (const part of await theirRowsOn(db, '', held, { address: '', rows: parts })) await forget(held, part.row, part.theirs);
  for (const id of kept) emptied.delete(id);
  return { kept: kept.size, emptied: emptied.size };
}

/** The rows of one table the staff erasure finds, with what of each is this person. */
const theirRowsOn = async (db: Kysely<SourceDatabase>, connectionId: string, held: HolderTable, who: HeldPerson): Promise<TheirRow[]> => (await rowsNaming(db, connectionId, held, who)).map((row) => ({ row, theirs: whoOnRow(held, connectionId, row, who) }));

/** What the audit log says of these people on this row goes with it: their columns, in every entry about the row. */
const imageOf = (connectionId: string, held: HolderTable, row: Row, theirs: readonly HolderPerson[]): ImageTarget => {
  const key = rowKeyOf(held.table, row);
  const columns = theirs.flatMap((one) => [one.email, one.name, one.key, one.phone]).filter((one): one is string => one !== undefined);
  return { connectionId, table: held.table.id, keys: [key], columns: new Map([[key, columns]]), own: false };
};

/**
 * The staff erasure's half: every database that has such a table (`apps`: only
 * the add-ons of these apps alone), each in its own transaction. `images`:
 * what the audit log says of them on the rows that were emptied.
 */
export async function forgetHeldOf(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; now: () => number }, who: HeldPerson, apps: AppScope = null): Promise<HeldOutcome & { images: ImageTarget[] }> {
  const out = { kept: 0, emptied: 0, images: [] as ImageTarget[] };
  for (const one of await heldDatabases(deps, apps)) {
    const { db, dialect } = await deps.manager.data(one.connectionId);
    const done = await again(() =>
      db.transaction().execute(async (trx) => {
        const now = deps.now();
        const count = { kept: 0, emptied: 0, images: [] as ImageTarget[] };
        const whole = await withParts(trx, one.connectionId, one.tables, who);
        for (const held of one.tables) {
          for (const found of await theirRowsOn(trx, one.connectionId, held, whole)) {
            const live = isLive(held.holders.live, found.row, now);
            for (const holder of found.theirs) await writeRow(trx, dialect, held, holder, found.row, !live);
            count[live ? 'kept' : 'emptied'] += 1;
            if (!live) count.images.push(imageOf(one.connectionId, held, found.row, found.theirs));
          }
        }
        return count;
      }),
    );
    out.kept += done.kept;
    out.emptied += done.emptied;
    out.images.push(...done.images);
  }
  return out;
}

/** What somebody holds on one add-on's table. */
export interface HeldCount {
  connectionId: string;
  table: string;
  addOn: string;
  label: string;
  /** Whether opening its rows is written to the read log: a name on it is not said to whoever did not ask for it. */
  readLogged: boolean;
  kept: number;
  emptied: number;
  /** Each row, and which of its people they are. `left`: its value has ended, and it still says who they are. */
  rows: { key: string; left: boolean; people: { as: string; address: string | null; number: string | null; name: string | null }[] }[];
}

/** What the staff erasure would keep for this person, and what it would empty, table by table; `only`: of the rows named, not of what hangs on them. Writes nothing. */
export async function countHeldOf(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; now: () => number }, asked: HeldPerson, apps: AppScope = null, only = false): Promise<HeldCount[]> {
  const out: HeldCount[] = [];
  for (const one of await heldDatabases(deps, apps)) {
    const { db } = await deps.manager.data(one.connectionId);
    const who = only ? asked : await withParts(db, one.connectionId, one.tables, asked);
    for (const held of one.tables) {
      const found = await theirRowsOn(db, one.connectionId, held, who);
      if (found.length === 0) continue;
      const kept = found.filter(({ row }) => isLive(held.holders.live, row, deps.now())).length;
      out.push({
        connectionId: one.connectionId,
        table: held.table.id,
        addOn: held.addOn,
        label: held.table.table.label ?? held.table.name,
        readLogged: held.table.table.readLog !== undefined,
        kept,
        emptied: found.length - kept,
        rows: found.map(({ row, theirs }) => ({ key: rowKeyOf(held.table, row), left: !isLive(held.holders.live, row, deps.now()) && theirs.some((holder) => !isBlank(holder, row)), people: theirs.map((holder) => ({ as: holder.forgotten, address: typeof row[holder.email] === 'string' ? (row[holder.email] as string) : null, number: holder.phone === undefined || !set(row[holder.phone]) ? null : String(row[holder.phone]), name: nameOnRow(holder, row) })) })),
      });
    }
  }
  return out;
}

/** Once a day: a kept row whose value has ended loses what was kept for it. Answers how many, per add-on and table. */
export async function sweepKeptHolders(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; now?: (() => number) | undefined; log?: { warn(details: object, message: string): void } | undefined }): Promise<Record<string, number>> {
  const now = (deps.now ?? Date.now)();
  const out: Record<string, number> = {};
  for (const one of await heldDatabases(deps)) {
    try {
      const { db, dialect } = await deps.manager.data(one.connectionId);
      for (const held of one.tables) {
        const pk = held.table.primaryKey[0]!;
        for (const holder of held.holders.people) {
          if (!held.table.columns.has(holder.forgotten)) continue;
          const marked = yesOn(dialect);
          let after: unknown;
          for (;;) {
            let query = db.selectFrom(held.table.id as never).selectAll().where(sql.ref(holder.forgotten), '=', marked as never).where(sql<boolean>`(${sql.join([holder.email, ...(holder.phone === undefined ? [] : [holder.phone])].map((column) => sql<boolean>`${sql.ref(column)} is not null`), sql` or `)})`);
            if (after !== undefined) query = query.where(sql.ref(pk), '>', after as never);
            const rows = (await query.orderBy(sql.ref(pk) as never).limit(BATCH).execute()) as Row[];
            for (const row of rows) {
              if (isLive(held.holders.live, row, now)) continue;
              await db.transaction().execute(async (trx) => {
                for (const one of withSamePerson(held, holder, row)) await writeRow(trx, dialect, held, one, row, true);
              });
              await scrubAuditImages(deps.meta, [imageOf(one.connectionId, held, row, withSamePerson(held, holder, row))]);
              const name = `${held.addOn}:${held.ref}`;
              out[name] = (out[name] ?? 0) + 1;
            }
            if (rows.length < BATCH) break;
            after = rows[rows.length - 1]![pk];
          }
          // Emptied before the log's images went with it, or in the log since: a marked row that is empty has nobody's name in its entries.
          for (after = undefined; ; ) {
            let query = db.selectFrom(held.table.id as never).selectAll().where(sql.ref(holder.forgotten), '=', marked as never).where(sql.ref(holder.email), 'is', null);
            if (after !== undefined) query = query.where(sql.ref(pk), '>', after as never);
            const rows = (await query.orderBy(sql.ref(pk) as never).limit(BATCH).execute()) as Row[];
            const images = rows.map((row) => imageOf(one.connectionId, held, row, withSamePerson(held, holder, row).filter((person) => !set(row[person.email]))));
            if (images.length > 0) await scrubAuditImages(deps.meta, [{ ...images[0]!, keys: images.flatMap((image) => image.keys), columns: new Map(images.flatMap((image) => [...image.columns])) }]);
            if (rows.length < BATCH) break;
            after = rows[rows.length - 1]![pk];
          }
        }
      }
    } catch (error) {
      // A database that cannot be read now is swept on a later day.
      deps.log?.warn({ err: error, connectionId: one.connectionId }, "a kept holder's details could not be emptied today");
    }
  }
  return out;
}
