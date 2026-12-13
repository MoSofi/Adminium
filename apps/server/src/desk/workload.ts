// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PERSON COLUMNS: a desk's columns that say whose work a row is (who works a
 * ticket, who wrote a reply, who decided on held mail), and the app's own it
 * names in its word's `workload`.
 *
 * No generic figure groups, filters, orders or counts by one: not a card,
 * not a board, not a figure alert, not Milo, not a board's mail. A team lead
 * who could chart replies by author would have a league table of their
 * colleagues, which the desk's rule of team figures rules out. The desk's
 * per-person switch (`settings.per_person`) lifts this for the whole desk;
 * the refusal names it, by the label the switch goes by.
 *
 * A list of rows is not a figure: a page may still show who works each
 * ticket, and the queue its "Mine". What is refused is a figure that splits
 * by a person.
 */
import type { QueryDescriptor } from '@adminium/engine/config';
import { DESK_TICKET_WORKLOAD, DESK_WORKLOAD, type DeskTableKey } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { EffectiveModel, EffectiveTable, TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { AppError } from '../errors.js';

/** A figure would split by a person while the desk keeps its figures to teams. */
export class PerPersonOffError extends AppError {
  override readonly name = 'PerPersonOffError';
  constructor(message: string, details: { columns: string[]; switch: string }) {
    super(403, 'DESK_PER_PERSON_OFF', message, details);
  }
}

/** One person column, by its table's id. */
export interface PersonColumn {
  table: string;
  column: string;
}

interface DeskOf {
  ticket: string;
  rule: TableDeskRule;
}

const desksOf = (model: Pick<EffectiveModel, 'tables'>): DeskOf[] =>
  (model.tables ?? []).flatMap((table) => (table.desk === undefined ? [] : [{ ticket: table.id, rule: table.desk }]));

/** Per model, its person columns and the desk each belongs to. A snapshot's model is never edited in place. */
const KNOWN = new WeakMap<object, ReadonlyMap<string, { columns: ReadonlySet<string>; desk: DeskOf }>>();

function personColumnsOf(model: Pick<EffectiveModel, 'tables'>): ReadonlyMap<string, { columns: ReadonlySet<string>; desk: DeskOf }> {
  const known = KNOWN.get(model);
  if (known !== undefined) return known;
  const out = new Map<string, { columns: Set<string>; desk: DeskOf }>();
  const add = (desk: DeskOf, table: string | undefined, column: string) => {
    if (table === undefined) return;
    const entry = out.get(table) ?? { columns: new Set<string>(), desk };
    entry.columns.add(column);
    out.set(table, entry);
  };
  for (const desk of desksOf(model)) {
    for (const column of DESK_TICKET_WORKLOAD) add(desk, desk.ticket, column);
    for (const [key, columns] of Object.entries(DESK_WORKLOAD)) for (const column of columns ?? []) add(desk, desk.rule.tables[key as DeskTableKey], column);
    for (const one of desk.rule.workload ?? []) add(desk, one.table, one.column);
  }
  KNOWN.set(model, out);
  return out;
}

/** Whether `column` of `tableId` is a person column. */
export function isPersonColumn(model: Pick<EffectiveModel, 'tables'>, tableId: string, column: string): boolean {
  return personColumnsOf(model).get(tableId)?.columns.has(column) === true;
}

/** Every person column of a model, table by table. */
export function personColumns(model: Pick<EffectiveModel, 'tables'>): PersonColumn[] {
  return [...personColumnsOf(model)].flatMap(([table, entry]) => [...entry.columns].map((column) => ({ table, column })));
}

/** The table `name` reads from: the source's own column, or the one a link `fk.column` reaches. */
function columnsNamed(view: SnapshotView, table: ResolvedTable, name: string): PersonColumn[] {
  if (!name.includes('.') || table.columns.has(name)) return [{ table: table.id, column: name }];
  const [link, column] = [name.slice(0, name.indexOf('.')), name.slice(name.indexOf('.') + 1)];
  const reference = table.table.columns.find((candidate) => candidate.name === link)?.references;
  const out: PersonColumn[] = [{ table: table.id, column: link }];
  if (reference !== undefined && reference !== null) out.push({ table: reference.tableId, column });
  return out;
}

const filterColumns = (nodes: readonly unknown[] | undefined): string[] =>
  (nodes ?? []).flatMap((node) => {
    if (typeof node !== 'object' || node === null) return [];
    const doc = node as { column?: unknown; and?: unknown[]; or?: unknown[] };
    if (Array.isArray(doc.and)) return filterColumns(doc.and);
    if (Array.isArray(doc.or)) return filterColumns(doc.or);
    return typeof doc.column === 'string' ? [doc.column] : [];
  });

/**
 * The person columns a figure splits by: what it groups by, filters on,
 * orders by or counts, on its own table or one link away, and the owner of a
 * team's figures. What a list of rows shows is not among them.
 */
export function personColumnsTouched(view: SnapshotView, table: ResolvedTable, descriptor: QueryDescriptor): PersonColumn[] {
  const names = [
    ...(descriptor.groupBy ?? []),
    ...filterColumns(descriptor.filters as readonly unknown[] | undefined),
    ...(descriptor.orderBy ?? []).map((one) => one.column),
    ...(descriptor.aggregations ?? []).flatMap((one) => (one.column === undefined ? [] : [one.column])),
  ];
  const team = (descriptor as { team?: { owner?: unknown; figures?: { column?: unknown; where?: { column?: unknown }[] }[] } }).team;
  if (team !== undefined) {
    if (typeof team.owner === 'string') names.push(team.owner);
    for (const figure of team.figures ?? []) {
      if (typeof figure.column === 'string') names.push(figure.column);
      for (const where of figure.where ?? []) if (typeof where.column === 'string') names.push(where.column);
    }
  }
  const seen = new Set<string>();
  return names
    .flatMap((name) => columnsNamed(view, table, name))
    .filter((one) => isPersonColumn(view.model, one.table, one.column))
    .filter((one) => {
      const key = `${one.table}\u0000${one.column}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Whether a desk's per-person switch is on: its one settings row says so. */
/** Whether a desk's per-person switch is on: its settings' first row says so. */
export async function deskSwitchOn(db: Kysely<SourceDatabase>, rule: TableDeskRule): Promise<boolean> {
  const rows = (await db
    .selectFrom(rule.tables.settings as never)
    .select('per_person' as never)
    .orderBy('id' as never)
    .limit(1)
    .execute()) as { per_person?: unknown }[];
  const value = rows[0]?.per_person;
  return value === true || value === 1 || value === '1' || value === 't' || value === 'true' || (typeof value === 'bigint' && value === 1n);
}

/** The label the per-person switch goes by in this view, so a refusal names it as the desk admin sees it. */
function switchLabel(model: Pick<EffectiveModel, 'tables'>, rule: TableDeskRule): string {
  const settings = (model.tables ?? []).find((table) => table.id === rule.tables.settings) as EffectiveTable | undefined;
  const label = settings?.columns.find((column) => column.name === 'per_person')?.label;
  return typeof label === 'string' && label.trim() !== '' ? label : 'per-person workload';
}

/**
 * The person columns a figure would split by while their desk keeps figures
 * to teams: refused by name, before anything is read. A figure that splits
 * by none, or only by those of a desk whose switch is on, passes.
 */
export async function refusePersonSplit(db: Kysely<SourceDatabase>, view: SnapshotView, table: ResolvedTable, descriptor: QueryDescriptor): Promise<void> {
  const touched = personColumnsTouched(view, table, descriptor);
  if (touched.length === 0) return;
  const known = personColumnsOf(view.model);
  const desks = new Map<string, DeskOf>();
  for (const one of touched) {
    const desk = known.get(one.table)?.desk;
    if (desk !== undefined) desks.set(desk.ticket, desk);
  }
  for (const desk of desks.values()) {
    if (await deskSwitchOn(db, desk.rule)) continue;
    const columns = touched.filter((one) => known.get(one.table)?.desk.ticket === desk.ticket).map((one) => one.column);
    const named = switchLabel(view.model, desk.rule);
    throw new PerPersonOffError(`This figure splits by a person (${columns.join(', ')}). The desk keeps its figures to teams while "${named}" is off.`, { columns, switch: named });
  }
}
