// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A FILE OF PEOPLE JUDGED WHOLE, as its importer's roles stand now: the one
 * path the door's routes (make, preview, run) and the `people-import-run` job
 * all take, so the preview and the run can never disagree.
 *
 * Refused whole (403) for an importer who does not hold, now: the read of
 * every table a cell looks a row up in (a line called found or new says
 * whether a name is there), and the `create` of the person table and of
 * every part, filled or empty (each new person gets a row of each),
 * within each create's column limit (the manager's column and a dated part's
 * first date among the columns written). Then passes 1 and 2, line by line.
 */
import { appTablesRepo, filesRepo, type MetaDb } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { unmaskAllows } from '../crud/mask.js';
import { assertImportReadable, readViewOf } from '../crud/read-view.js';
import { rowLimitContextOf } from '../crud/row-limit-context.js';
import { assertNotPrivate, writerReaches, type RowLimitContext } from '../crud/row-limit.js';
import { parseCsv } from '../data-io/csv.js';
import { defaultedColumns } from '../data-io/import-judge.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import type { FileStore } from '../files/store.js';
import { permissionSetAllows, type PermissionSet } from '../rbac/resolver.js';
import { assertImportCreatable, createLimitOf, updateLimitOf } from '../rbac/update-limits.js';
import type { PeopleDoor } from './guard.js';
import { passTwo, type PassTwoResult } from './import-pass-two.js';
import {
  PEOPLE_IMPORT_MAX_LINES,
  countLines,
  keyLookupOf,
  managersOf,
  passOne,
  peopleImportShape,
  personRecords,
  resolvePeopleMapping,
  rowsHoldingOf,
  sameKeyOf,
  settleWaiting,
  updatableOf,
  type LineVerdict,
  type PassOneResult,
  type PeopleImportShape,
  type PeopleMapping,
} from './import-plan.js';
import type { PersonTable } from './service.js';

/** The door's block, with its tables found, and everything that refuses the import as a whole before a file is read. */
export async function peopleShapeFor(meta: MetaDb, manager: Pick<ConnectionManager, 'mustFind'>, door: PeopleDoor, person: PersonTable): Promise<PeopleImportShape> {
  const names = await appTablesRepo(meta).realNames(person.connectionId, door.install.row.manifestKey);
  const shape = peopleImportShape(door.install.document, person.view, names);
  if (shape === null) throw new NotFoundError('This app brings in no people from a file.');
  if ((await manager.mustFind(person.connectionId)).readOnly) {
    throw new ForbiddenError('This connection is read-only — Adminium never writes to it.', 'READ_ONLY_MODE', { connectionId: person.connectionId });
  }
  for (const ref of [shape.block.root, ...(shape.block.parts ?? []).map((part) => part.table)]) assertNotPrivate(shape.tables.get(ref)!, 'no file is brought in to it');
  return shape;
}

/** An uploaded file's text: its uploader's alone. */
export async function peopleFileText(meta: MetaDb, storage: FileStore, fileId: string, actorId: string): Promise<string> {
  const upload = await filesRepo(meta).findById(fileId);
  if (upload === null || upload.kind !== 'import' || upload.deletedAt !== null) throw new NotFoundError(`Upload ${fileId} not found.`);
  if (upload.uploadedBy !== actorId) throw new ForbiddenError('You can only import files you uploaded.', 'FORBIDDEN', {});
  const stream = await storage.read(upload);
  stream.setEncoding('utf8');
  let text = '';
  for await (const chunk of stream) text += chunk as string;
  return text;
}

export interface OpenPeopleImportInput {
  meta: MetaDb;
  person: PersonTable;
  shape: PeopleImportShape;
  door: PeopleDoor;
  /** The importer's roles, as they stand now. */
  permissions: PermissionSet;
  text: string;
  mapping: Readonly<Record<string, string | null>>;
}

export interface OpenedPeopleImport {
  mapping: PeopleMapping;
  header: readonly string[];
  records: (readonly string[])[];
  result: PassOneResult;
  two: PassTwoResult;
  /** The lines that set or change the manager of a person already there: the importer's update of that row. */
  needsUpdate: number[];
  /** The importer's row limits on this connection, as they stand now. */
  reach: RowLimitContext | null;
}

/** The file read, the importer's grants asked, and every line judged. Writes nothing. */
export async function openPeopleImport(input: OpenPeopleImportInput): Promise<OpenedPeopleImport> {
  const { meta, person, shape, door, permissions } = input;
  const { block } = shape;
  const rows = parseCsv(input.text);
  const header = rows[0];
  if (header === undefined) throw new ValidationFailedError('The file is empty.', {});
  const records = personRecords(rows.slice(1));
  if (records.length === 0) throw new ValidationFailedError('There are no people in the file.', {});
  if (records.length > PEOPLE_IMPORT_MAX_LINES) {
    throw new ValidationFailedError(`A file brings in at most ${String(PEOPLE_IMPORT_MAX_LINES)} people at a time.`, { reason: 'TOO_MANY_LINES', lines: records.length, max: PEOPLE_IMPORT_MAX_LINES });
  }
  const mapping = resolvePeopleMapping(shape, header, input.mapping);
  const connectionId = person.connectionId;
  const allows = (permission: string): boolean => permissionSetAllows(permissions, permission);
  const tableOf = (ref: string) => shape.tables.get(ref)!;

  // Every table a cell looks a row up in is read by the lookup: its read is needed, as a match's is.
  const looked = new Set<string>();
  for (const cell of mapping.cells) {
    if (cell.kind === 'within') {
      const owner = (block.findOrCreate ?? []).find((one) => one.table === cell.table && one.within?.column === cell.column);
      looked.add(cell.table);
      if (owner?.within !== undefined) looked.add(owner.within.table);
      continue;
    }
    if (cell.kind !== 'lookup') continue;
    const lookup = [...(block.find ?? []), ...(block.findOrCreate ?? [])].find((one) => (one.in ?? block.root) === cell.table && one.column === cell.column);
    if (lookup !== undefined) looked.add(lookup.table);
  }
  for (const ref of looked) {
    const permission = `table:${connectionId}:${tableOf(ref).id}:read`;
    if (!allows(permission)) throw new ForbiddenError('A cell of this file names rows of a table you may not read.', 'TABLE_FORBIDDEN', { permission });
  }

  // Every table a new person is written to: the person's, and every part (filled or empty), with each column the file writes.
  const readView = readViewOf(person.view, permissions);
  const written = new Set([block.root, ...(block.parts ?? []).map((part) => part.table)]);
  for (const ref of written) {
    const table = tableOf(ref);
    const permission = `table:${connectionId}:${table.id}:create`;
    if (!allows(permission)) throw new ForbiddenError('You may not add rows to a table this file fills.', 'TABLE_FORBIDDEN', { permission });
    const columns = mapping.cells.filter((cell) => cell.table === ref && cell.kind !== 'within').map((cell) => ({ to: cell.column }));
    assertImportReadable(readView, table.id, columns, null, null, unmaskAllows(permissions, connectionId, table.id));
    // A new person's manager is part of their create; a dated part's first date is written by the run.
    const firstFrom = (block.parts ?? []).find((part) => part.table === ref)?.firstFrom;
    const extra = [...(ref === block.root && mapping.manager !== null ? [{ to: block.self.column }] : []), ...(firstFrom === undefined ? [] : [{ to: firstFrom }])];
    assertImportCreatable(createLimitOf(permissions, connectionId, table.id), table.id, [...columns, ...extra]);
  }

  const reach = await rowLimitContextOf(meta, permissions, connectionId, person.view.model);
  // A change to the manager of somebody already there: the update of the person table, a limit that lets the manager be set, and that row in its reach.
  const rootUpdate = updateLimitOf(permissions, connectionId, shape.root.id);
  const mayUpdateManager = allows(`table:${connectionId}:${shape.root.id}:update`) && (rootUpdate === null || (rootUpdate.writable.includes(block.self.column) && rootUpdate.writableValues?.[block.self.column] === undefined));
  const updatable = updatableOf(person, shape.root, reach);
  const result = await passOne({
    shape,
    mapping,
    records,
    sameKey: sameKeyOf(person, shape.root),
    lookup: keyLookupOf(person, shape.root, reach, block.self.column),
    mayChangeManager: async (asked) => (mayUpdateManager ? updatable(asked) : new Set<string>()),
    above: managersOf(person, shape.root, block.self.column),
  });
  refuseNobodysRows(result.lines, shape, reach);
  const needsUpdate = result.lines.filter((line) => line.changesManager === true || line.reason === 'MANAGER_NEEDS_UPDATE').map((line) => line.line);

  const holding = new Map<string, ReturnType<typeof rowsHoldingOf>>();
  const two = await passTwo({
    shape,
    mapping,
    records,
    lines: result.lines,
    start: door.block.start === undefined ? undefined : { table: door.block.start.table, column: door.block.start.column },
    sameName: (ref, column) => sameKeyOf(person, tableOf(ref))(column),
    findNames: (ref, column, names, also) => {
      let find = holding.get(ref);
      if (find === undefined) {
        find = rowsHoldingOf(person, tableOf(ref), reach);
        holding.set(ref, find);
      }
      return find(column, names, also);
    },
    needs: neededColumns(person, shape),
    mayCreate: (ref, columns) => {
      const table = tableOf(ref);
      if (!allows(`table:${connectionId}:${table.id}:create`)) return false;
      try {
        assertImportCreatable(createLimitOf(permissions, connectionId, table.id), table.id, columns.map((to) => ({ to })));
        return true;
      } catch {
        return false;
      }
    },
  });
  result.counts = countLines(result.lines);
  return { mapping, header, records, result, two, needsUpdate, reach };
}

/** Column rules that fill a column on a create, so a line need not. */
const FILLED_BY_A_RULE = ['fill', 'copy', 'sequence', 'code', 'rollup', 'stamp', 'formula', 'perNight', 'lookup', 'addOnLookup'] as const;

/**
 * The columns a new row of the root or a part cannot be made without, and
 * nothing fills: NOT NULL, no default, no rule that writes it, not its key,
 * and never one saying which account a row is or naming a staff member (only
 * an invitation writes those). Asked once per table.
 */
function neededColumns(person: PersonTable, shape: PeopleImportShape): (ref: string) => readonly string[] {
  const memo = new Map<string, readonly string[]>();
  return (ref) => {
    let held = memo.get(ref);
    if (held === undefined) {
      const table = shape.tables.get(ref)!;
      const defaulted = defaultedColumns(person.view, table);
      const identity = new Set((table.table.belongs ?? []).flatMap((way) => ('column' in way ? [way.column] : [])));
      held = table.table.columns
        .filter((column) => {
          const resolved = table.columns.get(column.name);
          if (resolved === undefined || resolved.nullable || resolved.isPrimaryKey || defaulted.has(column.name) || identity.has(column.name)) return false;
          const loose = column as unknown as Record<string, unknown>;
          return loose['isGenerated'] !== true && column.staff !== true && FILLED_BY_A_RULE.every((rule) => loose[rule] === undefined);
        })
        .map((column) => column.name);
      memo.set(ref, held);
    }
    return held;
  };
}

/**
 * A NEW PERSON IS NOBODY'S until their own invitation says who they are: no
 * file writes which account a row is, nor any staff member's id. So an
 * importer held to some rows of the person table (their own, their team's),
 * who does not also reach the rows nobody owns, could never open again a
 * person they bring in, and the write refuses it. Each new line is refused
 * here instead, by the preview as by the run; a person already there is
 * judged as before.
 */
function refuseNobodysRows(lines: LineVerdict[], shape: PeopleImportShape, reach: RowLimitContext | null): void {
  if (reach === null) return;
  const reaches = writerReaches(reach, shape.root.id, 'create');
  if (reaches === null || reaches.some((one) => one.reach === 'all' || one.unowned === true)) return;
  const table = shape.root.table;
  const deciding = (table.belongs ?? []).flatMap((way) => ('column' in way && way.person === undefined ? [way.column] : []));
  if (deciding.length === 0) return;
  // …unless a rule of the table puts the writer there itself as the row is made.
  const stampedByWriter = deciding.some((column) => {
    const stamp = table.columns.find((one) => one.name === column)?.stamp as { set?: unknown; on?: unknown } | undefined;
    return stamp?.set === 'user-id' && stamp.on === 'create';
  });
  if (stampedByWriter) return;
  const column = `${shape.block.root}.${deciding[0]!}`;
  for (const line of lines) {
    if (line.outcome !== 'new') continue;
    Object.assign(line, { outcome: 'refused', reason: 'NOBODYS_ROW', column });
    delete line.manager;
  }
  settleWaiting(lines);
}
