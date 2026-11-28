// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BRINGING PEOPLE IN FROM A FILE, PASS 2: the rows each new person needs
 * found, or planned to be made, before anything is written.
 *
 * - A `find` cell names a row that must be there: a name no row the importer
 *   reaches holds is refused (`NOT_FOUND`), saying nothing of a row outside
 *   their reach.
 * - A `findOrCreate` cell names a row made when it is not there. Names are
 *   compared as the database compares the column. A name held by a row the
 *   importer does not reach is told only as taken: making it would be refused.
 * - `within`: a new position's department, found or made first. A position
 *   already there keeps its department, and a line naming another is refused
 *   (`WITHIN_DIFFERS`). Two lines giving one new position two departments are
 *   both refused, each naming the other (`WITHIN_DISAGREES`), and neither is
 *   made. A new position whose department must be given, and no line gives
 *   one, is refused (`WITHIN_NEEDED`).
 * - A new row of a table the importer may not add that row to refuses the
 *   lines that need it (`CANNOT_CREATE`).
 * - Every part is written for every new person, filled or empty, as the
 *   desk's own create of a new person writes it: nobody is left without
 *   a row of theirs they are meant to fill in later (their private details).
 *   A dated part (`firstFrom`) gets its one row, starting on the date the file
 *   gives it, else on the person's start date, NEVER on the day of the
 *   import: a line with neither is refused (`NO_FIRST_DATE`).
 * - A row the person needs and the line leaves a column empty that the row
 *   cannot be made without, and nothing fills, refuses the line here as the
 *   write would (`INVALID_CELL`, `REQUIRED`): the preview and the run agree.
 *
 * Then the lines waiting on a refused line are settled again, and what would
 * be made is what the lines still open need: the preview lists every one.
 */
import type { PersonImport } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { settleWaiting, type LineReason, type LineVerdict, type MappedCell, type PeopleImportShape, type PeopleMapping, type RowHit } from './import-plan.js';

type Lookup = NonNullable<PersonImport['find']>[number];
type MadeLookup = NonNullable<PersonImport['findOrCreate']>[number];

/** A row a cell links to: one already there (its key), or one the run makes (its plan's id). */
export type Linked = { row: string } | { make: string };

/** A row the run makes for the lines that name it. */
export interface PlannedRow {
  id: string;
  /** The app's ref of its table. */
  table: string;
  /** The column the name is written to. */
  by: string;
  /** The name, as the first line naming it spells it. */
  name: string;
  /** The row it hangs from (a position's department), with the column that holds the link. */
  within?: { column: string; table: string; linked: Linked; name: string } | undefined;
}

/** What the run writes for one line. */
export interface LinePlan {
  /** Each lookup cell's row, by `<table>.<column>`. */
  links: Map<string, Linked>;
  /** The parts the line writes a row of, by ref: every part of the block. */
  parts: string[];
  /** The parts the line gives a cell of; every other part is written empty (but for a dated part's first date). */
  filled: string[];
  /** A dated part's first date, by the part's ref, as the file's text. */
  firstFrom: Map<string, string>;
}

export interface PassTwoInput {
  shape: PeopleImportShape;
  mapping: PeopleMapping;
  records: readonly (readonly string[])[];
  /** Pass 1's verdicts, judged further in place. */
  lines: LineVerdict[];
  /** Where a person's first day is kept (`staffAccounts.start`), by the app's refs. */
  start?: { table: string; column: string } | undefined;
  /** A name as a table's column compares it. */
  sameName: (table: string, column: string) => (value: string) => string;
  /** The rows of a table holding these names in a column, by {@link sameName}, with the other columns asked for. */
  findNames: (table: string, column: string, names: readonly string[], also: readonly string[]) => Promise<ReadonlyMap<string, RowHit>>;
  /** Whether the importer may add a row to this table holding these columns. */
  mayCreate: (table: string, columns: readonly string[]) => boolean;
  /** The columns of a table (the root's or a part's) that a new row cannot be made without and nothing fills. Absent: none. */
  needs?: ((table: string) => readonly string[]) | undefined;
}

export interface PassTwoResult {
  /** Each open line's plan, by line. */
  plans: Map<number, LinePlan>;
  /** The rows the run makes, in the order it makes them: the rows others hang from first. */
  made: PlannedRow[];
  /** What the preview says will be made: each lookup table's new rows by name. */
  willCreate: Record<string, { name: string; within?: string }[]>;
}

interface Planning extends PlannedRow {
  /** The lines that need it. */
  lines: Set<number>;
  /** How the refusal of a line that needs it names the cell. */
  column: string;
  /** For a row with `within`: each name a line gives it to hang from, with the lines giving it. */
  withins: Map<string, { name: string; lines: number[] }>;
  lookup?: MadeLookup | undefined;
}

/** Is a column one a new row must be given: neither nullable nor defaulted. */
function required(shape: PeopleImportShape, table: string, column: string): boolean {
  const resolved = shape.tables.get(table)?.columns.get(column);
  const effective = shape.tables.get(table)?.table.columns.find((one) => one.name === column);
  return resolved !== undefined && !resolved.nullable && (effective?.default === null || effective?.default === undefined);
}

export async function passTwo(input: PassTwoInput): Promise<PassTwoResult> {
  const { shape, mapping, records, lines, sameName, findNames, mayCreate } = input;
  const { block } = shape;
  const cell = (record: readonly string[], index: number): string => (record[index] ?? '').trim();
  const open = lines.filter((verdict) => verdict.outcome === 'new');
  const refuse = (verdict: LineVerdict, reason: LineReason, extra: Omit<LineVerdict, 'line' | 'outcome'>): void => {
    if (verdict.outcome !== 'new') return;
    Object.assign(verdict, { outcome: 'refused', reason, ...extra });
    delete verdict.manager;
  };

  // Each lookup cell with the word that places it, and each `within` cell with the lookup it belongs to.
  const lookups: { cell: MappedCell; lookup: Lookup | MadeLookup; makes: boolean }[] = [];
  for (const one of mapping.cells) {
    if (one.kind !== 'lookup') continue;
    const found = (block.find ?? []).find((lookup) => (lookup.in ?? block.root) === one.table && lookup.column === one.column);
    if (found !== undefined) lookups.push({ cell: one, lookup: found, makes: false });
    const made = (block.findOrCreate ?? []).find((lookup) => (lookup.in ?? block.root) === one.table && lookup.column === one.column);
    if (made !== undefined) lookups.push({ cell: one, lookup: made, makes: true });
  }
  const withinCell = (lookup: MadeLookup): MappedCell | undefined =>
    lookup.within === undefined ? undefined : mapping.cells.find((one) => one.kind === 'within' && one.table === lookup.table && one.column === lookup.within!.column);

  // Every name the open lines give, asked of each table once.
  const asks = new Map<string, { table: string; by: string; also: Set<string>; names: Set<string> }>();
  const ask = (table: string, by: string, value: string, also: readonly string[] = []): void => {
    const key = `${table}.${by}`;
    const held = asks.get(key) ?? { table, by, also: new Set<string>(), names: new Set<string>() };
    asks.set(key, held);
    held.names.add(value);
    for (const column of also) held.also.add(column);
  };
  for (const verdict of open) {
    const record = records[verdict.line - 1]!;
    for (const { cell: one, lookup, makes } of lookups) {
      const value = cell(record, one.index);
      if (value === '') continue;
      const within = makes ? (lookup as MadeLookup).within : undefined;
      ask(lookup.table, lookup.by, value, within === undefined ? [] : [within.column]);
      const inner = makes ? withinCell(lookup as MadeLookup) : undefined;
      const named = inner === undefined ? '' : cell(record, inner.index);
      if (within !== undefined && named !== '') ask(within.table, within.by, named);
    }
  }
  const hits = new Map<string, ReadonlyMap<string, RowHit>>();
  for (const [key, held] of asks) hits.set(key, await findNames(held.table, held.by, [...held.names], [...held.also]));
  const hitOf = (table: string, by: string, value: string): RowHit | undefined => hits.get(`${table}.${by}`)?.get(sameName(table, by)(value));

  const planning = new Map<string, Planning>();
  const planOf = (table: string, by: string, value: string, column: string, lookup?: MadeLookup): Planning => {
    const id = `${table}\u0000${by}\u0000${sameName(table, by)(value)}`;
    let planned = planning.get(id);
    if (planned === undefined) {
      planned = { id, table, by, name: value, lines: new Set(), column, withins: new Map(), lookup };
      planning.set(id, planned);
    }
    return planned;
  };

  const plans = new Map<number, LinePlan>();
  for (const verdict of open) {
    const record = records[verdict.line - 1]!;
    const plan: LinePlan = { links: new Map(), parts: [], filled: [], firstFrom: new Map() };
    plans.set(verdict.line, plan);
    for (const { cell: one, lookup, makes } of lookups) {
      if (verdict.outcome !== 'new') break;
      const value = cell(record, one.index);
      if (value === '') continue;
      const column = `${one.table}.${one.column}`;
      const hit = hitOf(lookup.table, lookup.by, value);
      if (!makes) {
        if (hit?.reached === true) plan.links.set(column, { row: hit.row });
        else refuse(verdict, 'NOT_FOUND', { column });
        continue;
      }
      const made = lookup as MadeLookup;
      const inner = withinCell(made);
      const named = inner === undefined ? '' : cell(record, inner.index);
      const innerColumn = `${made.table}.${made.within?.column ?? ''}`;
      if (hit !== undefined) {
        if (!hit.reached) {
          refuse(verdict, 'ALREADY_EXISTS', { column });
          continue;
        }
        // A row already there keeps the row it hangs from: a line naming another is refused.
        if (made.within !== undefined && named !== '') {
          const home = hitOf(made.within.table, made.within.by, named);
          const held = hit.values[made.within.column];
          if (home === undefined || !home.reached || held === null || held === undefined || String(held) !== home.row) {
            refuse(verdict, 'WITHIN_DIFFERS', { column: innerColumn });
            continue;
          }
        }
        plan.links.set(column, { row: hit.row });
        continue;
      }
      const planned = planOf(made.table, made.by, value, column, made);
      planned.lines.add(verdict.line);
      if (made.within !== undefined && named !== '') {
        const key = sameName(made.within.table, made.within.by)(named);
        const given = planned.withins.get(key) ?? { name: named, lines: [] };
        given.lines.push(verdict.line);
        planned.withins.set(key, given);
      }
      plan.links.set(column, { make: planned.id });
    }
    if (verdict.outcome !== 'new') continue;

    /** The first column of a row the line writes that the row cannot be made without, and the line leaves empty. */
    const missing = (ref: string, filledByRun: readonly string[]): string | undefined =>
      input.needs?.(ref).find((column) => !filledByRun.includes(column) && !mapping.cells.some((one) => one.kind !== 'within' && one.table === ref && one.column === column && cell(record, one.index) !== ''));
    const rootMissing = missing(block.root, verdict.manager === undefined ? [] : [block.self.column]);
    if (rootMissing !== undefined) {
      refuse(verdict, 'INVALID_CELL', { column: `${block.root}.${rootMissing}`, detail: 'REQUIRED' });
      continue;
    }

    // Every part, filled or empty, and a dated part's first date: the file's, else the person's first day.
    for (const part of block.parts ?? []) {
      const cells = mapping.cells.filter((one) => one.table === part.table && one.kind !== 'within');
      plan.parts.push(part.table);
      if (cells.some((one) => cell(record, one.index) !== '')) plan.filled.push(part.table);
      const gap = missing(part.table, [part.via, ...(part.firstFrom === undefined ? [] : [part.firstFrom])]);
      if (gap !== undefined) {
        refuse(verdict, 'INVALID_CELL', { column: `${part.table}.${gap}`, detail: 'REQUIRED' });
        break;
      }
      if (part.firstFrom === undefined) continue;
      const own = cells.find((one) => one.kind === 'value' && one.column === part.firstFrom);
      const startCell = input.start === undefined ? undefined : mapping.cells.find((one) => one.kind === 'value' && one.table === input.start!.table && one.column === input.start!.column);
      const date = (own === undefined ? '' : cell(record, own.index)) || (startCell === undefined ? '' : cell(record, startCell.index));
      if (date === '') {
        refuse(verdict, 'NO_FIRST_DATE', { column: `${part.table}.${part.firstFrom}` });
        break;
      }
      plan.firstFrom.set(part.table, date);
    }
  }

  // Each new row with a row to hang from: one, agreed by its lines, found or made itself.
  for (const planned of [...planning.values()]) {
    const within = planned.lookup?.within;
    if (within === undefined) continue;
    const innerColumn = `${planned.table}.${within.column}`;
    if (planned.withins.size > 1) {
      // Two lines, two departments for one new position: neither is made, and each line names the others that disagree.
      const givers = [...planned.withins.values()];
      for (const line of planned.lines) {
        const mine = givers.find((given) => given.lines.includes(line));
        const others = givers.filter((given) => given !== mine).flatMap((given) => given.lines);
        refuse(lines[line - 1]!, 'WITHIN_DISAGREES', { column: innerColumn, lines: [...new Set(others)].sort((a, b) => a - b) });
      }
      continue;
    }
    const [given] = [...planned.withins.values()];
    if (given === undefined) {
      if (required(shape, planned.table, within.column)) for (const line of planned.lines) refuse(lines[line - 1]!, 'WITHIN_NEEDED', { column: innerColumn });
      continue;
    }
    const home = hitOf(within.table, within.by, given.name);
    if (home !== undefined && !home.reached) {
      for (const line of planned.lines) refuse(lines[line - 1]!, 'ALREADY_EXISTS', { column: innerColumn });
      continue;
    }
    if (home !== undefined) {
      planned.within = { column: within.column, table: within.table, linked: { row: home.row }, name: given.name };
      continue;
    }
    const parent = planOf(within.table, within.by, given.name, innerColumn);
    for (const line of planned.lines) parent.lines.add(line);
    planned.within = { column: within.column, table: within.table, linked: { make: parent.id }, name: given.name };
  }

  // A new row the importer may not add refuses every line that needs it.
  for (const planned of planning.values()) {
    const columns = [planned.by, ...(planned.within === undefined ? [] : [planned.within.column])];
    if (mayCreate(planned.table, columns)) continue;
    for (const line of planned.lines) refuse(lines[line - 1]!, 'CANNOT_CREATE', { column: planned.column });
  }

  settleWaiting(lines);

  // What is made is what the lines still open need.
  const needed = new Set<string>();
  for (const [line, plan] of plans) {
    if (lines[line - 1]!.outcome !== 'new') continue;
    for (const linked of plan.links.values()) {
      if (!('make' in linked)) continue;
      needed.add(linked.make);
      const within = planning.get(linked.make)?.within?.linked;
      if (within !== undefined && 'make' in within) needed.add(within.make);
    }
  }
  for (const line of [...plans.keys()]) if (lines[line - 1]!.outcome !== 'new') plans.delete(line);
  const parents = new Set([...planning.values()].flatMap((planned) => (planned.within !== undefined && 'make' in planned.within.linked ? [planned.within.linked.make] : [])));
  const made = [...planning.values()].filter((planned) => needed.has(planned.id)).sort((a, b) => Number(parents.has(b.id)) - Number(parents.has(a.id)));

  const willCreate: Record<string, { name: string; within?: string }[]> = {};
  for (const one of block.findOrCreate ?? []) {
    willCreate[one.table] = [];
    if (one.within !== undefined) willCreate[one.within.table] = [];
  }
  for (const planned of made) {
    (willCreate[planned.table] ??= []).push({ name: planned.name, ...(planned.within === undefined ? {} : { within: planned.within.name }) });
  }
  return { plans, made: made.map(({ id, table, by, name, within }): PlannedRow => ({ id, table, by, name, ...(within === undefined ? {} : { within }) })), willCreate };
}

/** The values a planned row is written with, once the row it hangs from is there. */
export function plannedValues(planned: PlannedRow, withinKey: unknown): Row {
  return { [planned.by]: planned.name, ...(planned.within === undefined ? {} : { [planned.within.column]: withinKey }) };
}
