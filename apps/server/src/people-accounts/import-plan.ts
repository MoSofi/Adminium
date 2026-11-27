// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BRINGING PEOPLE IN FROM A FILE, PASS 1: what each line is, before anything
 * is written.
 *
 * The app's `personImport` block says which table a line is a person of, the
 * columns that tell people apart (`keys`), and which column names their
 * manager. This pass reads the WHOLE file into key to line, then refuses, by
 * line and before any row is made:
 *
 *  - a line with none of the keys, and two lines sharing one;
 *  - a manager cell naming nobody: neither a line of the file nor a person
 *    the importer can see. A manager is named by a key, never by a name: two
 *    people can share a name, and a name that picks the wrong manager gives
 *    away somebody's leave. A cell that reads as a name is refused as one;
 *  - lines that manage each other, however long the ring ("Line 12 and line 31
 *    manage each other"), and a line managing itself.
 *
 * A line already there by one of its keys is HERE, and the run leaves it as it
 * is, so a second run makes nobody twice. A line whose manager is a refused
 * line WAITS on it. The preview and the job share this code.
 *
 * What a line may fill is narrow. Which account a row is (an `identity`
 * column, on the root or a copy on a part), a column holding a staff member's
 * id, a part's link to the person and a table's own key are never a file's:
 * a mapping naming one is refused whole.
 */
import type { PersonImport } from '@adminium/manifest';
import type { DataImport } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowLimitFor, type RowLimitContext } from '../crud/row-limit.js';
import { normalizeText } from '../crud/write-service.js';
import { coerceCell } from '../data-io/coerce.js';
import { sameAs } from '../data-io/import-judge.js';
import { ValidationFailedError } from '../errors.js';
import { rowKeyOf } from '../payments/payables.js';
import type { Dialect } from '@adminium/engine';

/** A people file is one company's staff: past this, it is refused whole rather than read. */
export const PEOPLE_IMPORT_MAX_LINES = 5000;

/** How many values one key lookup asks the database about. */
const LOOKUP_BATCH = 200;

/** The columns a person's name is kept in, when a table does not say (`keyField`). */
const NAME_COLUMNS = ['full_name', 'display_name', 'name', 'preferred_name'];

/** The block, as this install's tables are named in its database. */
export interface PeopleImportShape {
  block: PersonImport;
  root: ResolvedTable;
  /** Every table a mapping may name, by the app's own ref: the root, the parts and the tables cells look a row up in. */
  tables: ReadonlyMap<string, ResolvedTable>;
}

/** The block of this install, with its tables found; null when the app brings in no people. */
export function peopleImportShape(document: unknown, view: SnapshotView, realNames: Readonly<Record<string, string>>): PeopleImportShape | null {
  const block = (document as { personImport?: PersonImport } | null)?.personImport;
  if (block === undefined) return null;
  const tables = new Map<string, ResolvedTable>();
  const refs = [block.root, ...(block.parts ?? []).map((part) => part.table), ...(block.find ?? []).map((one) => one.table), ...(block.findOrCreate ?? []).flatMap((one) => [one.table, ...(one.within === undefined ? [] : [one.within.table])])];
  for (const ref of refs) {
    const real = realNames[ref];
    if (real === undefined) return null;
    try {
      tables.set(ref, view.table(real));
    } catch {
      return null;
    }
  }
  return { block, root: tables.get(block.root)!, tables };
}

/** What one cell of a line fills. */
export type CellKind =
  /** A value written into its column. */
  | 'value'
  /** A name the run finds a row by (`find`, `findOrCreate`): the column it fills links to that row. */
  | 'lookup'
  /** The department of a new position (`findOrCreate[].within`), by name. */
  | 'within';

export interface MappedCell {
  /** Where the cell is in a line. */
  index: number;
  header: string;
  /** The app's ref of the table it fills. */
  table: string;
  column: string;
  kind: CellKind;
  resolved: ResolvedColumn;
}

export interface PeopleMapping {
  cells: MappedCell[];
  /** The key columns the file brings, each with its place in a line. */
  keys: { column: string; index: number; resolved: ResolvedColumn }[];
  /** The place of the manager's cell, or null when the file names no managers. */
  manager: number | null;
  /** The mapping as it is stored: each header to `<table>.<column>`. */
  stored: DataImport['mapping'];
}

/** Why a mapping is refused whole: 422, naming the header. */
function refuse(header: string, reason: string, message: string): never {
  throw new ValidationFailedError(message, { header, reason });
}

const isIdentity = (table: ResolvedTable, column: string): boolean => (table.table.belongs ?? []).some((way) => 'column' in way && way.column === column && way.identity === true);

/**
 * The file's headers resolved against the block: each mapped header to the
 * column it fills. A header not mapped is not read. Refused whole when a
 * header names a column no line may fill.
 */
export function resolvePeopleMapping(shape: PeopleImportShape, header: readonly string[], mapping: Readonly<Record<string, string | null>>): PeopleMapping {
  const { block } = shape;
  const at = new Map<string, number>();
  header.forEach((name, index) => {
    if (!at.has(name.trim())) at.set(name.trim(), index);
  });
  const parts = new Map((block.parts ?? []).map((part) => [part.table, part]));
  const lookups = [...(block.find ?? []), ...(block.findOrCreate ?? [])];
  const withins = new Map<string, NonNullable<PersonImport['findOrCreate']>[number]>((block.findOrCreate ?? []).flatMap((one) => (one.within === undefined ? [] : [[`${one.table}.${one.within.column}`, one] as const])));
  const cells: MappedCell[] = [];
  const taken = new Set<string>();
  let manager: number | null = null;
  const stored: DataImport['mapping'] = { columns: [] };

  for (const [rawHeader, target] of Object.entries(mapping)) {
    const name = rawHeader.trim();
    const index = at.get(name);
    if (index === undefined) refuse(name, 'NOT_IN_FILE', `The file has no column "${name}".`);
    stored.columns.push({ from: name, to: target });
    if (target === null) continue;
    const dot = target.indexOf('.');
    const ref = dot < 0 ? target : target.slice(0, dot);
    const column = dot < 0 ? '' : target.slice(dot + 1);
    if (taken.has(target)) refuse(name, 'MAPPED_TWICE', `"${target}" is filled by two columns of the file.`);
    taken.add(target);

    if (withins.has(target)) {
      const within = shape.tables.get(ref)!;
      cells.push({ index, header: name, table: ref, column, kind: 'within', resolved: within.columns.get(column)! });
      continue;
    }
    const table = ref === block.root || parts.has(ref) ? shape.tables.get(ref) : undefined;
    if (table === undefined) refuse(name, 'UNKNOWN_TABLE', `"${ref}" is not a table a person is brought into.`);
    const resolved = table.columns.get(column);
    if (resolved === undefined || resolved.secret) refuse(name, 'UNKNOWN_COLUMN', `"${ref}" has no column "${column}".`);
    const effective = table.table.columns.find((one) => one.name === column);
    // Which account a row is, on the root or as a copy on a part, and any staff member's id: only an invitation says so, never a file.
    if (isIdentity(table, column) || effective?.staff === true) refuse(name, 'ACCOUNT_COLUMN', `"${target}" says which account a row is, and a file never names that.`);
    if (resolved.isPrimaryKey) refuse(name, 'FILLED_BY_IMPORT', `"${target}" is the row's own key, which the database gives.`);
    if (effective?.code !== undefined) refuse(name, 'FILLED_BY_IMPORT', `"${target}" is a code Adminium makes.`);
    if (parts.get(ref)?.via === column) refuse(name, 'FILLED_BY_IMPORT', `"${target}" links the row to its person, which the import does.`);
    if (ref === block.root && column === block.self.column) {
      manager = index;
      continue;
    }
    const lookup = lookups.find((one) => (one.in ?? block.root) === ref && one.column === column);
    cells.push({ index, header: name, table: ref, column, kind: lookup === undefined ? 'value' : 'lookup', resolved });
  }

  // The manager's column by its header, when the mapping does not name it and does not leave that header out.
  if (manager === null) {
    const wanted = block.self.header.trim().toLowerCase();
    const found = header.findIndex((one) => one.trim().toLowerCase() === wanted);
    const named = header[found]?.trim();
    if (found >= 0 && named !== undefined && !Object.keys(mapping).some((one) => one.trim() === named)) {
      manager = found;
      stored.columns.push({ from: named, to: `${block.root}.${block.self.column}` });
    }
  }

  for (const cell of cells) {
    if (cell.kind !== 'within') continue;
    const owner = withins.get(`${cell.table}.${cell.column}`)!;
    const home = owner.in ?? block.root;
    if (!cells.some((one) => one.kind === 'lookup' && one.table === home && one.column === owner.column)) {
      refuse(cell.header, 'WITHIN_ALONE', `"${cell.table}.${cell.column}" is the department of a new "${cell.table}" row, and the file names none.`);
    }
  }

  const keys = block.keys.flatMap((column) => {
    const cell = cells.find((one) => one.table === block.root && one.column === column);
    return cell === undefined ? [] : [{ column, index: cell.index, resolved: cell.resolved }];
  });
  if (keys.length === 0) refuse('', 'NO_KEY_COLUMN', `The file must bring one of ${block.keys.map((key) => `"${block.root}.${key}"`).join(', ')}: they tell one person from another.`);
  return { cells, keys, manager, stored };
}

/** The mapping a stored import was made with, as the route took it. */
export function storedMappingOf(row: Pick<DataImport, 'mapping'>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const entry of row.mapping.columns) out[entry.from] = entry.to;
  return out;
}

// --- pass 1 --------------------------------------------------------------------

export type LineOutcome = 'new' | 'here' | 'refused' | 'waiting';

export type LineReason =
  /** A cell that cannot be read as its column's type. */
  | 'INVALID_CELL'
  /** None of the keys. */
  | 'NO_KEY'
  /** Another line has the same key. */
  | 'DUPLICATE_KEY'
  /** A key is held by a row the importer does not reach: nothing of that row is said. */
  | 'ALREADY_EXISTS'
  /** Two keys of the line name two different people already there. */
  | 'KEYS_DISAGREE'
  | 'MANAGER_NOT_FOUND'
  | 'MANAGER_IS_A_NAME'
  /** The manager's cell fits two people. */
  | 'MANAGER_AMBIGUOUS'
  | 'MANAGES_SELF'
  | 'MANAGER_LOOP';

export interface LineVerdict {
  /** The line's number among the file's lines, the header not counted. */
  line: number;
  outcome: LineOutcome;
  reason?: LineReason;
  /** The column a refusal is about, as `<table>.<column>`. */
  column?: string;
  /** For `INVALID_CELL`, how the cell failed. */
  detail?: string;
  /** The other lines a refusal names: the ones sharing a key, or the rest of a ring. */
  lines?: number[];
  /** The line this one waits on: its manager, refused or waiting itself. */
  waitingOn?: number;
  /** The first key the line brings, to tell the person by. */
  key?: string;
  /** For a HERE line, the row it is. */
  row?: string;
  /** For a new line, its manager: a line of the file, or a person already there. */
  manager?: { line: number } | { row: string };
}

export interface PassOneResult {
  total: number;
  counts: Record<LineOutcome, number>;
  lines: LineVerdict[];
}

/** A key value found in the person table: the row's key, and whether the importer reaches it. */
export interface KeyHit {
  row: string;
  reached: boolean;
}

export interface PassOneInput {
  shape: PeopleImportShape;
  mapping: PeopleMapping;
  /** The file's lines, the header left out. */
  records: readonly (readonly string[])[];
  /** A key cell as the database compares it, for that key column. */
  sameKey: (column: string) => (value: string) => string;
  /** The rows holding these values in a key column, by {@link sameKey}. */
  lookup: (column: string, values: readonly string[]) => Promise<ReadonlyMap<string, KeyHit>>;
}

const blank = (record: readonly string[]): boolean => record.length === 0 || (record.length === 1 && record[0]?.trim() === '');

/** The lines of a file that hold anything, in order. */
export function personRecords(records: readonly (readonly string[])[]): (readonly string[])[] {
  return records.filter((record) => !blank(record));
}

/**
 * Pass 1: every line judged against the whole file and the people already
 * there. Writes nothing.
 */
export async function passOne(input: PassOneInput): Promise<PassOneResult> {
  const { shape, mapping, records, sameKey, lookup } = input;
  const root = shape.block.root;
  const cell = (record: readonly string[], index: number): string => (record[index] ?? '').trim();
  const verdicts: LineVerdict[] = records.map((_, at) => ({ line: at + 1, outcome: 'new' }));
  const open = (verdict: LineVerdict): boolean => verdict.outcome === 'new';
  const refuseLine = (verdict: LineVerdict, reason: LineReason, extra: Omit<LineVerdict, 'line' | 'outcome'> = {}): void => {
    if (!open(verdict)) return;
    Object.assign(verdict, { outcome: 'refused', reason, ...extra });
  };
  const keyOf = new Map(mapping.keys.map((key) => [key.column, sameKey(key.column)]));

  // Each cell read as its column's type. A lookup's cell is a name, and the manager's a key: both are read later.
  records.forEach((record, at) => {
    const verdict = verdicts[at]!;
    for (const one of mapping.cells) {
      if (one.kind !== 'value') continue;
      const raw = cell(record, one.index);
      if (raw === '') continue;
      const read = coerceCell(raw, one.resolved);
      if (!read.ok) {
        refuseLine(verdict, 'INVALID_CELL', { column: `${one.table}.${one.column}`, detail: read.code });
        break;
      }
    }
    const first = mapping.keys.map((key) => cell(record, key.index)).find((value) => value !== '');
    if (first !== undefined) verdict.key = first;
    else refuseLine(verdict, 'NO_KEY');
  });

  // Key to line, per key column, as the database compares the column.
  const index = new Map<string, Map<string, number[]>>();
  for (const key of mapping.keys) {
    const same = keyOf.get(key.column)!;
    const held = new Map<string, number[]>();
    records.forEach((record, at) => {
      const value = cell(record, key.index);
      if (value === '') return;
      const k = same(value);
      held.set(k, [...(held.get(k) ?? []), at + 1]);
    });
    index.set(key.column, held);
  }
  for (const key of mapping.keys) {
    for (const lines of index.get(key.column)!.values()) {
      if (lines.length < 2) continue;
      for (const line of lines) refuseLine(verdicts[line - 1]!, 'DUPLICATE_KEY', { column: `${root}.${key.column}`, lines: lines.filter((other) => other !== line) });
    }
  }

  // The people already there, by each key the file brings, and by each manager cell the file does not hold.
  const managerCells = mapping.manager === null ? [] : records.map((record) => cell(record, mapping.manager!));
  const stored = new Map<string, ReadonlyMap<string, KeyHit>>();
  for (const key of mapping.keys) {
    const same = keyOf.get(key.column)!;
    const held = index.get(key.column)!;
    const values = new Set<string>();
    for (const record of records) {
      const value = cell(record, key.index);
      if (value !== '') values.add(value);
    }
    for (const value of managerCells) if (value !== '' && !held.has(same(value))) values.add(value);
    stored.set(key.column, values.size === 0 ? new Map() : await lookup(key.column, [...values]));
  }

  // A line already there is HERE; one whose key a row outside the importer's reach holds is refused, saying nothing of that row.
  records.forEach((record, at) => {
    const verdict = verdicts[at]!;
    if (!open(verdict)) return;
    const rows = new Set<string>();
    for (const key of mapping.keys) {
      const value = cell(record, key.index);
      if (value === '') continue;
      const hit = stored.get(key.column)!.get(keyOf.get(key.column)!(value));
      if (hit === undefined) continue;
      if (!hit.reached) {
        refuseLine(verdict, 'ALREADY_EXISTS', { column: `${root}.${key.column}` });
        return;
      }
      rows.add(hit.row);
    }
    if (rows.size > 1) refuseLine(verdict, 'KEYS_DISAGREE');
    else if (rows.size === 1) Object.assign(verdict, { outcome: 'here', row: [...rows][0]! });
  });

  // Each line's manager, by key alone: a line of the file, else a person the importer sees.
  const names = nameCells(shape, mapping, records);
  const managerOf = new Map<number, number>();
  if (mapping.manager !== null) {
    records.forEach((_, at) => {
      const verdict = verdicts[at]!;
      if (verdict.outcome === 'here') return;
      const value = managerCells[at]!;
      if (value === '') return;
      const targets = new Set<string>();
      for (const key of mapping.keys) {
        const same = keyOf.get(key.column)!(value);
        const lines = index.get(key.column)!.get(same);
        // Lines sharing the key are one target: the first, which is refused, and this line waits on it.
        if (lines !== undefined) {
          targets.add(`line:${String(Math.min(...lines))}`);
          continue;
        }
        const hit = stored.get(key.column)!.get(same);
        if (hit?.reached === true) targets.add(`row:${hit.row}`);
      }
      if (targets.size === 0) {
        refuseLine(verdict, names.has(value.toLowerCase()) || /\s/.test(value) ? 'MANAGER_IS_A_NAME' : 'MANAGER_NOT_FOUND', { column: `${root}.${shape.block.self.column}` });
        return;
      }
      // A line already there is its row: the manager is that person.
      const resolved = new Set([...targets].map((target) => {
        if (!target.startsWith('line:')) return target;
        const line = verdicts[Number(target.slice(5)) - 1]!;
        return line.outcome === 'here' ? `row:${line.row!}` : target;
      }));
      if (resolved.size > 1) {
        refuseLine(verdict, 'MANAGER_AMBIGUOUS', { column: `${root}.${shape.block.self.column}` });
        return;
      }
      const target = [...resolved][0]!;
      if (target.startsWith('row:')) {
        if (open(verdict)) verdict.manager = { row: target.slice(4) };
        return;
      }
      const line = Number(target.slice(5));
      if (line === at + 1) {
        refuseLine(verdict, 'MANAGES_SELF', { column: `${root}.${shape.block.self.column}` });
        return;
      }
      managerOf.set(at + 1, line);
      if (open(verdict)) verdict.manager = { line };
    });
  }

  // Rings, over every line that names another, refused or not: a loop is found before anything is written.
  const state = new Map<number, 'walking' | 'done'>();
  for (const start of managerOf.keys()) {
    if (state.has(start)) continue;
    const path: number[] = [];
    let at: number | undefined = start;
    while (at !== undefined && !state.has(at)) {
      state.set(at, 'walking');
      path.push(at);
      at = managerOf.get(at);
    }
    if (at !== undefined && state.get(at) === 'walking') {
      const ring = path.slice(path.indexOf(at));
      for (const line of ring) refuseLine(verdicts[line - 1]!, 'MANAGER_LOOP', { column: `${root}.${shape.block.self.column}`, lines: ring.filter((other) => other !== line).sort((a, b) => a - b) });
    }
    for (const line of path) state.set(line, 'done');
  }

  // A line whose manager is refused, or waits, waits on that line. The lines still open form no ring by now.
  const settled = new Map<number, LineOutcome>();
  const outcomeOf = (line: number): LineOutcome => {
    const chain: number[] = [];
    let at: number | undefined = line;
    while (at !== undefined && !settled.has(at)) {
      const verdict: LineVerdict = verdicts[at - 1]!;
      if (!open(verdict)) {
        settled.set(at, verdict.outcome);
        break;
      }
      chain.push(at);
      at = managerOf.get(at);
    }
    let below: LineOutcome | undefined = at === undefined ? undefined : settled.get(at);
    for (const one of chain.reverse()) {
      const verdict = verdicts[one - 1]!;
      const boss = managerOf.get(one);
      if (boss !== undefined && (below === 'refused' || below === 'waiting')) {
        Object.assign(verdict, { outcome: 'waiting', waitingOn: boss });
        delete verdict.manager;
      }
      settled.set(one, verdict.outcome);
      below = verdict.outcome;
    }
    return settled.get(line)!;
  };
  for (const verdict of verdicts) outcomeOf(verdict.line);

  const counts: Record<LineOutcome, number> = { new: 0, here: 0, refused: 0, waiting: 0 };
  for (const verdict of verdicts) counts[verdict.outcome] += 1;
  return { total: verdicts.length, counts, lines: verdicts };
}

/** The names the file gives its people, lower-cased: a manager cell that is one of them is a name, not a key. */
function nameCells(shape: PeopleImportShape, mapping: PeopleMapping, records: readonly (readonly string[])[]): Set<string> {
  const keyField = shape.root.table.keyField;
  const named = mapping.cells.filter((one) => one.table === shape.block.root && one.kind === 'value' && (one.column === keyField || NAME_COLUMNS.includes(one.column)));
  const out = new Set<string>();
  for (const record of records) {
    for (const one of named) {
      const value = (record[one.index] ?? '').trim().toLowerCase();
      if (value !== '') out.add(value);
    }
  }
  return out;
}

// --- the database ----------------------------------------------------------------

export interface PersonSource {
  connectionId: string;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
}

/**
 * How a key cell is compared, per key column: as the table stores it (an
 * address column kept in lower case) and as its engine compares text.
 */
export function sameKeyOf(source: PersonSource, root: ResolvedTable): (column: string) => (value: string) => string {
  const rules = tableRulesFor({ view: source.view, table: root });
  return (column) => {
    const same = sameAs(source.dialect, root.columns.get(column) ?? null, root.table.columns.find((one) => one.name === column)?.dbType);
    return (value) => {
      const stored = normalizeText(rules, { [column]: value })[column];
      return same(typeof stored === 'string' ? stored : value);
    };
  };
}

/**
 * The rows of the person table holding these values in a key column: every
 * one, and whether the importer's read reaches it. A row they do not reach is
 * told only as taken, never as somebody.
 */
export function keyLookupOf(source: PersonSource, root: ResolvedTable, reach: RowLimitContext | null): (column: string, values: readonly string[]) => Promise<ReadonlyMap<string, KeyHit>> {
  const sameKey = sameKeyOf(source, root);
  const test = reach === null ? null : rowLimitFor(reach, root.id, 'read');
  const { db } = source;
  return async (column, values) => {
    const same = sameKey(column);
    const rules = tableRulesFor({ view: source.view, table: root });
    const asked = [...new Set(values.map((value) => {
      const stored = normalizeText(rules, { [column]: value })[column];
      return typeof stored === 'string' ? stored : value;
    }))];
    const out = new Map<string, KeyHit>();
    for (let at = 0; at < asked.length; at += LOOKUP_BATCH) {
      const batch = asked.slice(at, at + LOOKUP_BATCH);
      const select = () => db.selectFrom(root.id).select([...root.primaryKey, column].map((name) => db.dynamic.ref(name))).where((eb) => eb(db.dynamic.ref(column), 'in', batch));
      const all = (await select().execute()) as Row[];
      const reached = test === null ? null : new Set(((await select().where(test(db, root.name)).execute()) as Row[]).map((row) => rowKeyOf(root, row)));
      for (const row of all) {
        const value = row[column];
        if (typeof value !== 'string') continue;
        const key = rowKeyOf(root, row);
        const k = same(value);
        if (!out.has(k)) out.set(k, { row: key, reached: reached === null || reached.has(key) });
      }
    }
    return out;
  };
}
