// SPDX-License-Identifier: MIT
/**
 * WHAT AN APP UPDATE DOES ONCE WITH A COLUMN THE APP NO LONGER DECLARES
 * (`requiredSchema.tables[].retired`).
 *
 * An update is additive: the column stays in the table with what it holds.
 * The update that first retires it:
 *
 *  1. makes it optional where it requires a value and has no default (the
 *     app no longer fills it, so every new row would be refused): Postgres
 *     drops NOT NULL, MySQL modifies the column, SQLite rebuilds the table,
 *     each through the schema editor's own plan;
 *  2. with `link.rows`, writes them into the linked table while that table is
 *     still EMPTY, the way an app's seeds are written (checked as a create,
 *     its texts in the updating person's language): a table the owner filled,
 *     or one an earlier run filled, gets none;
 *  3. links each row whose link (`link.to`) is empty and whose old value names
 *     a row of the linked table by `link.by` (the same value, else the same
 *     once trimmed and folded to one case, where that finds one row). A value
 *     that names none is left unlinked and counted, never refused. A link
 *     already set is never moved.
 *
 * A stage of an update and of a folder apply, after the tables (the link
 * column and the linked table are there) and before the derived columns (a
 * copy read through the new link is worked out from the links made here),
 * before the new version is recorded. Run on the update that first retires the
 * column: one the version before already retired is not run again, whatever
 * its entry says now. Run twice (an update finished again) it writes nothing
 * more. A fresh install never runs it: the app's `seeds` say what a new
 * install starts with.
 *
 * The links are written directly, in one transaction of the app's database,
 * never through a save: nobody changed the row, so no stamp moves and no rule
 * is told.
 */
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { retiredSchema, type Manifest, type RetiredColumn } from '@adminium/manifest';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { canonicalJson, type OwnWriter } from './sample-ledger.js';

type Db = Kysely<SourceDatabase>;
type Row = Record<string, unknown>;

/** One retired column of one table. */
export interface RetiredStep {
  /** The app's short name of the table that keeps the column. */
  table: string;
  retired: RetiredColumn;
  /** The table the link points at (`references`), when the step links. */
  linked: string | null;
}

export interface RetiredResult {
  /** `<table>.<column>` made optional. */
  relaxed: string[];
  /** Rows written into a linked table, by its short name. */
  written: Record<string, number>;
  /** Rows given their link. */
  linked: number;
  /** Rows whose old value names no row: left unlinked. */
  unmatched: number;
  /** What was left alone, and why. */
  skipped: { table: string; column: string; reason: string }[];
}

interface TableDoc {
  ref?: unknown;
  retired?: unknown;
  columns?: { ref?: unknown; references?: unknown }[];
}

/** The retired columns of a manifest document, by table; none where it does not read. */
function retiredOf(document: unknown): { table: string; retired: RetiredColumn; columns: TableDoc['columns'] }[] {
  const tables = (document as { requiredSchema?: { tables?: TableDoc[] } } | null)?.requiredSchema?.tables;
  if (!Array.isArray(tables)) return [];
  return tables.flatMap((table) => {
    if (typeof table.ref !== 'string') return [];
    const parsed = retiredSchema.safeParse(table.retired);
    return parsed.success ? parsed.data.map((retired) => ({ table: table.ref as string, retired, columns: table.columns })) : [];
  });
}

/**
 * The columns this version retires that the version before did not. By the
 * table and the column alone: a later version that changes the entry (its
 * rows, its link) does not run it again, so a product the owner took out of
 * its category since is never filed back.
 */
export function addedRetirements(previous: unknown, manifest: Manifest): RetiredStep[] {
  const key = (table: string, retired: RetiredColumn): string => canonicalJson({ table, column: retired.column });
  const before = new Set(retiredOf(previous).map(({ table, retired }) => key(table, retired)));
  return retiredOf(manifest)
    .filter(({ table, retired }) => !before.has(key(table, retired)))
    .map(({ table, retired, columns }) => {
      const to = retired.link === undefined ? undefined : (columns ?? []).find((column) => column.ref === retired.link!.to);
      return { table, retired, linked: typeof to?.references === 'string' ? to.references : null };
    });
}

const filled = (value: unknown): boolean => value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '');
const folded = (value: unknown): string => String(value).trim().toLocaleLowerCase('en');

export async function retireColumns(input: {
  steps: readonly RetiredStep[];
  /** The connection's tables, read after the update's tables were made. */
  view: SnapshotView;
  db: Db;
  dialect: Dialect;
  /** The app's short table names, mapped to the real ones. */
  names: Readonly<Record<string, string>>;
  /** Makes the column optional when it is required with no default; true when it changed. */
  relax: (table: ResolvedTable, column: string) => Promise<boolean>;
  /** Writes the rows into the linked table when it is empty (as seeds are); how many it wrote. */
  writeRows: (table: string, rows: readonly Row[]) => Promise<number>;
  /** Tells the sample lists of the links made: nobody made them by hand. */
  own?: OwnWriter | undefined;
}): Promise<RetiredResult> {
  const out: RetiredResult = { relaxed: [], written: {}, linked: 0, unmatched: 0, skipped: [] };
  const tableOf = (short: string): ResolvedTable | null => {
    try {
      return input.view.table(input.names[short] ?? short);
    } catch {
      return null;
    }
  };

  for (const step of input.steps) {
    const column = step.retired.column;
    const table = tableOf(step.table);
    // An install that never had the column (made by a version that already retired it) has nothing to carry.
    if (table === null || !table.columns.has(column)) {
      out.skipped.push({ table: step.table, column, reason: 'the column is not there' });
      continue;
    }
    if (await input.relax(table, column)) out.relaxed.push(`${step.table}.${column}`);

    const link = step.retired.link;
    if (link === undefined) continue;
    const linked = step.linked === null ? null : tableOf(step.linked);
    if (linked === null || !table.columns.has(link.to) || !linked.columns.has(link.by) || linked.primaryKey.length !== 1) {
      out.skipped.push({ table: step.table, column, reason: 'the link or the table it points at is not there' });
      continue;
    }
    if (link.rows !== undefined) {
      const written = await input.writeRows(step.linked!, link.rows);
      if (written > 0) out.written[step.linked!] = (out.written[step.linked!] ?? 0) + written;
    }

    // The linked rows by the value they are found by: exactly, and folded where that finds one row.
    const key = linked.primaryKey[0]!;
    const targets = (await input.db.selectFrom(linked.id).select([key, link.by] as never).execute()) as Row[];
    const exact = new Map<string, unknown>();
    const loose = new Map<string, unknown>();
    const looseTwice = new Set<string>();
    for (const target of targets) {
      if (!filled(target[link.by])) continue;
      exact.set(String(target[link.by]), target[key]);
      const near = folded(target[link.by]);
      if (loose.has(near)) looseTwice.add(near);
      loose.set(near, target[key]);
    }
    const found = (value: unknown): unknown => exact.get(String(value)) ?? (looseTwice.has(folded(value)) ? undefined : loose.get(folded(value)));

    // Each old value still waiting for its link, once, with how many rows hold it.
    const waiting = (await input.db
      .selectFrom(table.id)
      .select((eb) => [eb.ref(column).as('old'), eb.fn.countAll().as('rows')] as never)
      .where((eb) => eb.and([eb(eb.ref(link.to), 'is', null), eb(eb.ref(column), 'is not', null)]))
      .groupBy(column as never)
      .execute()) as { old: unknown; rows: unknown }[];
    const matched = waiting.filter((entry) => filled(entry.old) && found(entry.old) !== undefined);
    out.unmatched += waiting.filter((entry) => !matched.includes(entry)).reduce((sum, entry) => sum + Number(entry.rows), 0);
    if (matched.length === 0) continue;
    const own: OwnWriter = input.own ?? ((_about, run) => run((_db, work) => work()));
    await own([{ table, set: new Set([link.to]) }], (around) => input.db.transaction().execute((trx) => around(trx, async () => {
      for (const entry of matched) {
        const result = await trx
          .updateTable(table.id)
          .set({ [link.to]: found(entry.old) } as never)
          .where((eb) => eb.and([eb(eb.ref(link.to), 'is', null), eb(eb.ref(column), '=', entry.old as never)]))
          .executeTakeFirst();
        out.linked += Number(result.numUpdatedRows);
      }
    })));
  }
  return out;
}
