// SPDX-License-Identifier: MIT
/**
 * THE KEY AND THE INDEXES ADMINIUM MAKES FOR A LEDGER.
 *
 * An add-on declares its receipt table's columns and nothing about how the
 * table is keyed. Adminium derives that itself, from the ledger declaration,
 * so no manifest can get it wrong — and so the one unique key that makes a
 * posting happen once (source, line, posting, phase and round) is always
 * there, on a new table and on one an install reuses:
 *
 *  - the receipt table: unique on its six key columns; an index on
 *    (`line_table`, `source_line`), which a line's guard reads by; an index
 *    on `held_until`, which the timed job scans;
 *  - every ledger table an action inserts into: an index on `receipt_id`,
 *    which a reverse reads the round's rows by.
 *
 * With or without a ledger, a table whose rows name a row of another table
 * by its number (`named-rows.ts`) gets an index on the two columns: each new
 * row anywhere is asked for by them, so that nothing old is taken for its own.
 *
 * One function, called by the path that creates the tables and by the
 * planner that edits a reused one. Pure.
 */
import { RECEIPT_KEY, type Ledger } from './ledgers.js';
import { MYSQL_UNIQUE_KEY_BYTES, uniqueSetBytes } from './key-bytes.js';
import { namedRowColumn } from './named-rows.js';
import { ledgersOf, type Manifest, type RequiredColumn, type RequiredTable } from './schema.js';

export interface LedgerIndex {
  /** The add-on's own short name for the table. */
  table: string;
  columns: string[];
  unique: boolean;
}

/** Every key and index a manifest's ledgers need, each table and column set once, in declaration order. */
export function ledgerIndexes(manifest: Manifest): LedgerIndex[] {
  const ledgers = indexesOf(ledgersOf(manifest));
  return [...ledgers, ...namedRowIndexes(manifest, ledgers)];
}

/** The index of each place a row is named at, but where one the manifest or a ledger has begins with the same two columns. */
function namedRowIndexes(manifest: Manifest, ledgers: readonly LedgerIndex[]): LedgerIndex[] {
  const tables = (manifest.requiredSchema?.tables ?? []) as readonly RequiredTable[];
  return tables.flatMap((table) => {
    const text = (ref: string): boolean => table.columns.some((column) => column.ref === ref && column.type === 'text' && column.maxLength !== undefined);
    const has = [...(table.unique ?? []), ...(table.indexes ?? []), ...ledgers.filter((index) => index.table === table.ref).map((index) => index.columns)];
    return table.columns.flatMap((column) => {
      const row = column.rules?.tableRef === true ? namedRowColumn(column.ref, text) : undefined;
      // A text with no width, or too wide, is one MySQL makes no index of: such rows are found without.
      if (row === undefined || !text(column.ref) || uniqueSetBytes([column.ref, row], table, tables) > MYSQL_UNIQUE_KEY_BYTES) return [];
      if (has.some((columns) => columns[0] === column.ref && columns[1] === row)) return [];
      return [{ table: table.ref, columns: [column.ref, row], unique: false }];
    });
  });
}

function indexesOf(ledgers: readonly Ledger[]): LedgerIndex[] {
  const out: LedgerIndex[] = [];
  const seen = new Set<string>();
  const add = (table: string, columns: readonly string[], unique: boolean) => {
    const key = `${table}|${columns.join(',')}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ table, columns: [...columns], unique });
  };
  for (const ledger of ledgers) {
    add(ledger.receipts, RECEIPT_KEY, true);
    add(ledger.receipts, ['line_table', 'source_line'], false);
    add(ledger.receipts, ['held_until'], false);
    for (const [table, scope] of Object.entries(ledger.writes)) {
      if (scope.insert !== undefined) add(table, ['receipt_id'], false);
    }
  }
  return out;
}

/**
 * A receipt key too wide for MySQL to index (3,072 bytes, four a character of
 * text): the widths of its text columns are the add-on's to choose, so the
 * manifest is refused before any database is asked to make the key.
 */
export function ledgerIndexIssues(manifest: Manifest): { path: string; message: string }[] {
  const out: { path: string; message: string }[] = [];
  const tables = (manifest.requiredSchema?.tables ?? []) as readonly { ref: string; columns: readonly RequiredColumn[] }[];
  for (const index of ledgerIndexes(manifest)) {
    if (!index.unique) continue;
    const t = tables.findIndex((candidate) => candidate.ref === index.table);
    const table = tables[t];
    if (table === undefined) continue;
    const bytes = uniqueSetBytes(index.columns, table, tables);
    if (bytes > MYSQL_UNIQUE_KEY_BYTES) {
      const widths = index.columns.map((ref) => `${ref} ${String(table.columns.find((column) => column.ref === ref)?.maxLength ?? '')}`.trim()).join(', ');
      out.push({
        path: `requiredSchema.tables.${String(t)}.columns`,
        message: `the key of the receipt table "${index.table}" (${widths}) takes ${String(bytes)} bytes, and MySQL indexes at most ${String(MYSQL_UNIQUE_KEY_BYTES)}: shorten its text columns (four bytes a character)`,
      });
    }
  }
  return out;
}
