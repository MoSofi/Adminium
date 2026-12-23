// SPDX-License-Identifier: MIT
/**
 * `people-import-run`: A FILE OF PEOPLE WRITTEN, A PERSON AT A TIME.
 *
 * Asked for at the app's people door (`POST /apps/:key/people/import/:id/run`)
 * and run as its requester's roles stand when it runs: the door's grant, the
 * person table's read, and the whole judgement of the file (passes 1 and 2,
 * `import-open.ts`) are asked again here, so a role taken away since the
 * preview ends the run, and a line made by an earlier run is HERE and left.
 *
 * Pass 2 writes:
 *
 *  1. The rows the lines need made, the ones others hang from first (a
 *     department before its position), each a create by the importer. One
 *     that cannot be made refuses the lines that need it.
 *  2. Each new person as ONE tree (`createTree`): their row, with their
 *     manager when the file names one, and a row of every part, filled or
 *     empty, as the desk's own create of a new person writes them: a
 *     person brought in with no private detail still has the row of it they
 *     fill in themselves. A dated part's one row starts on the file's date or
 *     their first day. All of a person or none of them. People are written
 *     managers first, so a manager named by line is there when their people
 *     are; a line whose manager could not be written waits on it, and is
 *     not written.
 *
 * Every row is a create by the importer (`origin: 'import'`, stamps on the
 * columns a line leaves out), judged as a line of any import is: the rows it
 * links to and the people it names, as the importer reaches them. No column
 * saying which account a row is is ever written, on the person or a part:
 * an account comes only from that person's own invitation. Nobody is
 * invited.
 *
 * Pass 3 sets the manager of each person already there whose line changes it,
 * as an update by the importer (their update of that row, with a column
 * limit that lets the manager be set, was asked line by line in pass 1):
 * the stamp of when the manager changed and the copy of who they are follow.
 * Then the roles that follow the people table are brought in line once, and
 * every line not written as it asked goes into the import's error report.
 */
import { auditRepo, filesRepo, importsRepo, manifestsRepo, newId, type DataImport } from '@adminium/meta';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { RowLimitContext } from '../crud/row-limit.js';
import { bindValue, type RecordWriteService } from '../crud/write-service.js';
import type { TreeNode } from '../crud/write-tree.js';
import { coerceCell } from '../data-io/coerce.js';
import { EXPORT_BOM, serializeCsvRow } from '../data-io/csv.js';
import { openImportJudge, type ImportJudge } from '../data-io/import-judge.js';
import { ForbiddenError, NotFoundError } from '../errors.js';
import type { FileStore } from '../files/store.js';
import { grantKeyOf } from '../installs/resolve.js';
import { JobCancelledError, type JobHandlerContext, type JobRegistry } from '../jobs/registry.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { appPeoplePermission } from '../rbac/permissions.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { assertWithinLimit, updateLimitOf } from '../rbac/update-limits.js';
import { widgetDataChannel, type RealtimeHub } from '../realtime/hub.js';
import { tableFrameReach } from '../widget-data/stream-publisher.js';
import { peopleDoorOf } from './guard.js';
import { openPeopleImport, peopleFileText, peopleShapeFor } from './import-open.js';
import type { Linked, PlannedRow } from './import-pass-two.js';
import { countLines, rowsHoldingOf, settleWaiting, storedMappingOf, type LineVerdict, type PeopleImportShape } from './import-plan.js';
import { reconcileAccountRoles } from './reconcile.js';
import { personTableOf, type PeopleDeps, type PersonTable } from './service.js';

export const PEOPLE_IMPORT_RUN_JOB = 'people-import-run';

export const peopleImportRunPayload = z.object({ importId: z.string().min(1).max(64), userId: z.string().min(1).max(64) }).strict();
export type PeopleImportRunPayload = z.infer<typeof peopleImportRunPayload>;

export interface PeopleImportRunDeps extends PeopleDeps {
  manager: ConnectionManager;
  storage: FileStore;
  writes: RecordWriteService;
  hub?: RealtimeHub | undefined;
  /** Drops a table's cached widget figures once rows are written. */
  invalidate?: ((connectionId: string, tableId: string) => void) | undefined;
  /**
   * Each row the run makes, told to its table's create rules once its write
   * has committed, as a row made at the desk is: a joiner brought in from a
   * file gets the joining checklist the desk's create would give them.
   */
  rules?: ((made: { connectionId: string; table: ResolvedTable; row: Row }) => Promise<void>) | undefined;
  log: { warn(fields: object, message: string): void };
  now?: (() => number) | undefined;
}

/** What a run did with each line. */
export interface PeopleRunReport {
  total: number;
  counts: Record<LineVerdict['outcome'], number>;
  /** People written. */
  written: number;
  /** People already there whose manager the file changed. */
  changed: number;
  /** The CSV of every line not written as it asked, when there is one. */
  errorReportFileId: string | null;
  /** Rows made for them, by table ref. */
  made: Record<string, number>;
  lines: LineVerdict[];
}

export function registerPeopleImportRunJob(registry: JobRegistry, deps: PeopleImportRunDeps): void {
  registry.registerJobHandler(
    PEOPLE_IMPORT_RUN_JOB,
    peopleImportRunPayload,
    async (payload, ctx) => {
      const report = await executePeopleImport(deps, payload, ctx);
      return { importId: payload.importId, ...(report === null ? {} : { counts: report.counts, written: report.written }) };
    },
    { internal: true },
  );
}

/** The run of one import: its row marked running, then succeeded, failed or cancelled. Null when it was not one to run. */
export async function executePeopleImport(deps: PeopleImportRunDeps, payload: PeopleImportRunPayload, ctx: Pick<JobHandlerContext, 'signal' | 'log' | 'progress'>): Promise<PeopleRunReport | null> {
  const now = deps.now ?? Date.now;
  const imports = importsRepo(deps.meta);
  const row = await imports.findById(payload.importId);
  if (row === null) throw new Error(`people-import-run: import not found: ${payload.importId}`);
  // Its requester's alone, and a file of people only.
  if (row.options.people === undefined || row.requestedBy !== payload.userId) {
    ctx.log('people-import-run: not a people import of this requester, skipping', { importId: row.id });
    return null;
  }
  if (!(await imports.markRunning(row.id, now()))) {
    ctx.log('people-import-run: import not in ready state, skipping', { status: row.status });
    return null;
  }
  try {
    const report = await writePeople(deps, row, payload.userId, ctx);
    await imports.markFinished(row.id, { status: 'succeeded', stats: { total: report.total, inserted: report.written, updated: report.changed, skipped: report.total - report.written - report.changed, alreadyHere: report.counts.here - report.changed }, errorReportFileId: report.errorReportFileId }, now());
    await auditRepo(deps.meta).append(
      {
        actorKind: 'user',
        actorId: payload.userId,
        actorLabel: payload.userId,
        category: 'data',
        action: 'people.import.written',
        connectionId: row.connectionId,
        changes: { after: { importId: row.id, table: row.tableName, total: report.total, written: report.written, changed: report.changed, counts: report.counts, made: report.made } },
      },
      now(),
    );
    ctx.progress(100, { step: 'done', message: `${String(report.written)} of ${String(report.total)} people written` });
    return report;
  } catch (error) {
    if (error instanceof JobCancelledError || ctx.signal.aborted) {
      await imports.markFinished(row.id, { status: 'cancelled' }, now());
      return null;
    }
    await imports.markFinished(row.id, { status: 'failed' }, now());
    ctx.log('people-import-run: failed', { importId: row.id, error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/** The door, as the requester stands now: the install's people grant and the read of its table of people. */
async function doorAsNow(deps: PeopleImportRunDeps, row: DataImport, userId: string) {
  const install = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).findById(row.options.people!.installId);
  if (install === null) throw new NotFoundError('The app this file was brought to is gone.');
  const permissions = await resolvePermissionSet(deps.meta, { kind: 'user', id: userId, label: userId });
  if (!permissionSetAllows(permissions, appPeoplePermission(grantKeyOf(install.row)))) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_PEOPLE_ACCESS' });
  const door = peopleDoorOf(install);
  if (door === null) throw new NotFoundError('This app keeps no staff accounts.');
  const person = await personTableOf(deps, door);
  if (person === null || person.connectionId !== row.connectionId || person.table.id !== row.tableName) throw new NotFoundError('This app\'s table of people is not there.');
  if (!permissionSetAllows(permissions, `table:${person.connectionId}:${person.table.id}:read`)) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_PEOPLE_ACCESS' });
  return { door, person, permissions };
}

const identityColumns = (shape: PeopleImportShape, ref: string): string[] =>
  (shape.tables.get(ref)?.table.belongs ?? []).flatMap((way) => ('column' in way && way.identity === true ? [way.column] : []));

async function writePeople(deps: PeopleImportRunDeps, row: DataImport, userId: string, ctx: Pick<JobHandlerContext, 'signal' | 'progress'>): Promise<PeopleRunReport> {
  const { door, person, permissions } = await doorAsNow(deps, row, userId);
  const shape = await peopleShapeFor(deps.meta, deps.manager, door, person);
  const { block } = shape;
  const text = await peopleFileText(deps.meta, deps.storage, row.fileId, userId);
  const opened = await openPeopleImport({ meta: deps.meta, person, shape, door, permissions, text, mapping: storedMappingOf(row) });
  const { mapping, header, records, result, two } = opened;
  const lines = result.lines;

  // A judge per table written: each line's cells read as the core import reads them, each row vetted as its rows are.
  const judges = new Map<string, ImportJudge>();
  const judgeOf = async (ref: string, columns: readonly string[]): Promise<ImportJudge> => {
    let judge = judges.get(ref);
    if (judge === undefined) {
      const table = shape.tables.get(ref)!;
      const cells = columns.length > 0 ? columns.map((to) => ({ from: to, to })) : mapping.cells.filter((cell) => cell.table === ref && cell.kind === 'value').map((cell) => ({ from: cell.header, to: cell.column }));
      judge = await openImportJudge({ meta: deps.meta, manager: deps.manager, writes: deps.writes }, { ...row, tableName: table.id, mapping: { columns: cells }, options: { mode: 'insert' } }, userId);
      judges.set(ref, judge);
    }
    return judge;
  };
  // The person's table and every part: each new person gets a row of each, filled or empty.
  const written = new Set([block.root, ...(block.parts ?? []).map((part) => part.table)]);
  for (const ref of written) await judgeOf(ref, []);
  const rootJudge = judges.get(block.root)!;
  const parsers = new Map([...written].map((ref) => [ref, mapping.cells.some((cell) => cell.table === ref && cell.kind === 'value') ? judges.get(ref)!.mapping(header) : []]));
  const touched = new Set<string>();

  // 1. The rows the lines need made, the ones others hang from first.
  const madeKeys = new Map<string, unknown>();
  const madeFailed = new Map<string, string>();
  const madeCount: Record<string, number> = {};
  const keyOf = (ref: string, linked: Linked): { ok: true; value: unknown } | { ok: false; message: string } => {
    const table = shape.tables.get(ref)!;
    if ('row' in linked) return { ok: true, value: pkOfRowKey(table, linked.row)?.[table.primaryKey[0]!] };
    if (madeKeys.has(linked.make)) return { ok: true, value: madeKeys.get(linked.make) };
    return { ok: false, message: madeFailed.get(linked.make) ?? 'the row it names could not be made' };
  };
  for (const planned of two.made) {
    if (ctx.signal.aborted) throw new JobCancelledError('people-import-run');
    await makeRow(deps, shape, person, opened.reach, planned, judgeOf, keyOf, madeKeys, madeFailed, touched);
    if (madeKeys.has(planned.id)) madeCount[planned.table] = (madeCount[planned.table] ?? 0) + 1;
  }

  // 2. Each new person, managers first.
  const rootTable = shape.root;
  const rootKey = rootTable.primaryKey[0]!;
  const people = new Map<number, unknown>();
  let done = 0;
  for (const line of managersFirst(lines)) {
    if (ctx.signal.aborted) throw new JobCancelledError('people-import-run');
    const verdict = lines[line - 1]!;
    const plan = two.plans.get(line);
    if (verdict.outcome !== 'new' || plan === undefined) continue;
    const boss = verdict.manager;
    if (boss !== undefined && 'line' in boss && !people.has(boss.line)) {
      Object.assign(verdict, { outcome: 'waiting', waitingOn: boss.line });
      delete verdict.manager;
      continue;
    }
    // A dated part's first day, where the file leaves its own cell empty: read as that cell would be.
    const record = [...records[line - 1]!];
    for (const [ref, date] of plan.firstFrom) {
      const from = (block.parts ?? []).find((one) => one.table === ref)?.firstFrom;
      const own = mapping.cells.find((one) => one.kind === 'value' && one.table === ref && one.column === from);
      if (own !== undefined && (record[own.index] ?? '').trim() === '') record[own.index] = date;
    }
    /** A row's values from the line, or why the line stops before its write. */
    const valuesOf = (ref: string): Row | Stopped => {
      const mapped = parsers.get(ref) ?? [];
      const values: Row = {};
      if (mapped.length > 0) {
        const parsed = judges.get(ref)!.parse(mapped, record, line);
        if (parsed.line === null) return { stopped: 'INVALID_CELL', column: `${ref}.${parsed.issues[0]!.column}`, detail: parsed.issues[0]!.code };
        Object.assign(values, parsed.line.values);
      }
      for (const [column, linked] of plan.links) {
        if (!column.startsWith(`${ref}.`)) continue;
        const lookup = [...(block.find ?? []), ...(block.findOrCreate ?? [])].find((one) => `${one.in ?? block.root}.${one.column}` === column)!;
        const key = keyOf(lookup.table, linked);
        if (!key.ok) return { stopped: 'WRITE_REFUSED', column, message: key.message };
        values[column.slice(ref.length + 1)] = key.value;
      }
      // Which account a row is: never a file's to write.
      for (const column of identityColumns(shape, ref)) delete values[column];
      return values;
    };
    const rootValues = valuesOf(block.root);
    if (isStopped(rootValues)) {
      stopLine(verdict, rootValues);
      continue;
    }
    if (boss !== undefined) rootValues[block.self.column] = 'line' in boss ? people.get(boss.line) : pkOfRowKey(rootTable, boss.row)?.[rootKey];
    const children: TreeNode[] = [];
    let stop: Stopped | null = null;
    for (const ref of plan.parts) {
      const part = (block.parts ?? []).find((one) => one.table === ref)!;
      const values = valuesOf(ref);
      if (isStopped(values)) {
        stop = values;
        break;
      }
      delete values[part.via];
      const date = plan.firstFrom.get(ref);
      if (part.firstFrom !== undefined && date !== undefined && (values[part.firstFrom] === undefined || values[part.firstFrom] === null)) {
        // The person's first day, read as the dated column's type.
        const read = coerceCell(date, shape.tables.get(ref)!.columns.get(part.firstFrom)!);
        if (!read.ok) {
          stop = { stopped: 'INVALID_CELL', column: `${ref}.${part.firstFrom}`, detail: read.code };
          break;
        }
        values[part.firstFrom] = bindValue(judges.get(ref)!.dialect, read.value);
      }
      children.push({ name: ref, target: judges.get(ref)!.writeTarget, values, via: { column: part.via, parentKey: rootKey }, at: [ref, 0], children: [] });
    }
    if (stop !== null) {
      stopLine(verdict, stop);
      continue;
    }
    try {
      // What each row names, as the importer reaches the rows: outside the write, as the desk's own tree is judged.
      await rootJudge.vet(rootValues, null);
      for (const child of children) await judges.get(child.name)!.vet(child.values, null);
      const outcome = await deps.writes.createTree({
        root: { name: rootTable.name, target: rootJudge.writeTarget, values: rootValues, at: [], children },
        context: rootJudge.context,
        mode: 'save',
        maxRows: children.length,
        announce: async (one) => {
          touched.add(one.node.target.table.id);
          await deps.rules?.({ connectionId: one.node.target.connectionId, table: one.node.target.table, row: one.record });
        },
        mapError: (error) => {
          throw error;
        },
      });
      people.set(line, outcome.root[rootKey]);
      verdict.row = rowKeyOf(rootTable, outcome.root);
      done += 1;
    } catch (error) {
      stopLine(verdict, { stopped: 'WRITE_REFUSED', column: '', message: await rootJudge.told(error) });
    }
    ctx.progress(Math.min(95, 5 + Math.floor((done / Math.max(1, lines.length)) * 90)), { step: 'importing', message: `${String(done)} people written` });
  }

  // 3. The managers of people already there: each an update by the importer, which stamps when the manager changed and copies who they are.
  const selfColumn = block.self.column;
  const updateLimit = updateLimitOf(permissions, person.connectionId, rootTable.id);
  let changed = 0;
  for (const verdict of lines) {
    if (ctx.signal.aborted) throw new JobCancelledError('people-import-run');
    if (verdict.outcome !== 'here' || verdict.changesManager !== true || verdict.manager === undefined || verdict.row === undefined) continue;
    const boss = verdict.manager;
    if ('line' in boss && !people.has(boss.line)) {
      Object.assign(verdict, { outcome: 'waiting', waitingOn: boss.line });
      delete verdict.manager;
      delete verdict.changesManager;
      continue;
    }
    const values: Row = { [selfColumn]: 'line' in boss ? people.get(boss.line) : pkOfRowKey(rootTable, boss.row)?.[rootKey] };
    const pk = pkOfRowKey(rootTable, verdict.row);
    try {
      const before = pk === null ? undefined : ((await rootJudge.db.selectFrom(rootTable.id).selectAll().where((eb) => eb(rootJudge.db.dynamic.ref(rootKey), '=', pk[rootKey])).executeTakeFirst()) as Row | undefined);
      if (pk === null || before === undefined) throw new NotFoundError('Record not found.');
      assertWithinLimit(updateLimit, rootTable.id, values, before);
      await rootJudge.vet(values, before);
      await deps.writes.update({
        target: rootJudge.writeTarget,
        pk,
        values,
        before,
        context: rootJudge.context,
        announce: async () => {
          touched.add(rootTable.id);
          await Promise.resolve();
        },
        mapError: (error) => {
          throw error;
        },
      });
      changed += 1;
    } catch (error) {
      stopLine(verdict, { stopped: 'WRITE_REFUSED', column: `${block.root}.${selfColumn}`, message: await rootJudge.told(error) });
      delete verdict.changesManager;
    }
  }
  settleWaiting(lines);

  // Who holds a role that follows the people table (a manager's), and who has started: brought in line once, for everybody.
  try {
    await reconcileAccountRoles({ meta: deps.meta, manager: deps.manager, viewFor: deps.viewFor, log: deps.log }, door.install);
  } catch (error) {
    deps.log.warn({ err: error, importId: row.id }, 'people-import-run: the roles that follow the people table were not brought in line');
  }
  const errorReportFileId = await errorReport(deps, row, userId, header, records, lines);

  for (const tableId of touched) {
    deps.invalidate?.(person.connectionId, tableId);
    const table = [...shape.tables.values()].find((one) => one.id === tableId);
    if (deps.hub !== undefined && table !== undefined) {
      deps.hub.publish(`table:${person.connectionId}:${tableId}`, 'record.bulk-create', { count: done });
      deps.hub.publish(widgetDataChannel(person.connectionId, tableId), 'record.bulk-create', { count: done }, undefined, tableFrameReach(table));
    }
  }
  return { total: lines.length, counts: countLines(lines), written: done, changed, made: madeCount, errorReportFileId, lines };
}

/**
 * The lines not written as they asked, each with why, and the line as the
 * file had it: kept as an import's error report, its requester's to download.
 */
async function errorReport(deps: PeopleImportRunDeps, row: DataImport, userId: string, header: readonly string[], records: readonly (readonly string[])[], lines: readonly LineVerdict[]): Promise<string | null> {
  const left = lines.filter((line) => line.outcome === 'refused' || line.outcome === 'waiting');
  if (left.length === 0) return null;
  let text = EXPORT_BOM + serializeCsvRow(['line', 'outcome', 'reason', 'column', 'lines', 'message', ...header]);
  for (const line of left) {
    const why = line.outcome === 'waiting' ? `waiting on line ${String(line.waitingOn)}` : (line.message ?? line.detail ?? '');
    text += serializeCsvRow([line.line, line.outcome, line.reason ?? 'WAITING', line.column ?? '', (line.lines ?? []).join(' '), why, ...(records[line.line - 1] ?? [])]);
  }
  const id = newId('file');
  const filename = `import-${row.id}-errors.csv`;
  const written = await deps.storage.write({ id, kind: 'import', filename, mime: 'text/csv; charset=utf-8', bytes: text });
  await filesRepo(deps.meta).create({ id, filename, mime: 'text/csv; charset=utf-8', sizeBytes: written.sizeBytes, sha256: written.sha256, kind: 'import', uploadedBy: userId, storageKey: written.storageKey, destinationId: written.destinationId, storage: written.storage });
  return id;
}

/** Why a line stops before, or at, its write. */
interface Stopped {
  stopped: 'INVALID_CELL' | 'WRITE_REFUSED';
  column: string;
  detail?: string;
  message?: string;
}

const isStopped = (value: Row | Stopped): value is Stopped => typeof (value as Stopped).stopped === 'string' && Object.keys(value).every((key) => ['stopped', 'column', 'detail', 'message'].includes(key));

function stopLine(verdict: LineVerdict, why: Stopped): void {
  const { stopped, ...rest } = why;
  Object.assign(verdict, { outcome: 'refused', reason: stopped, ...rest });
  delete verdict.manager;
}

/** The new lines, each after the line that manages it: no ring is left among them by now. */
function managersFirst(lines: readonly LineVerdict[]): number[] {
  const order: number[] = [];
  const seen = new Set<number>();
  for (const start of lines) {
    const chain: number[] = [];
    let at: LineVerdict | undefined = start;
    while (at !== undefined && !seen.has(at.line)) {
      seen.add(at.line);
      chain.push(at.line);
      at = at.manager !== undefined && 'line' in at.manager ? lines[at.manager.line - 1] : undefined;
    }
    order.push(...chain.reverse());
  }
  return order;
}

/**
 * One row a line needs made: a create by the importer. A name somebody made
 * meanwhile is found again; one that cannot be made refuses its lines.
 */
async function makeRow(
  deps: PeopleImportRunDeps,
  shape: PeopleImportShape,
  person: PersonTable,
  reach: RowLimitContext | null,
  planned: PlannedRow,
  judgeOf: (ref: string, columns: readonly string[]) => Promise<ImportJudge>,
  keyOf: (ref: string, linked: Linked) => { ok: true; value: unknown } | { ok: false; message: string },
  madeKeys: Map<string, unknown>,
  madeFailed: Map<string, string>,
  touched: Set<string>,
): Promise<void> {
  const table = shape.tables.get(planned.table)!;
  const values: Row = { [planned.by]: planned.name };
  if (planned.within !== undefined) {
    const key = keyOf(planned.within.table, planned.within.linked);
    if (!key.ok) {
      madeFailed.set(planned.id, key.message);
      return;
    }
    values[planned.within.column] = key.value;
  }
  let judge: ImportJudge | null = null;
  try {
    judge = await judgeOf(planned.table, Object.keys(values));
    await judge.vet(values, null);
    const target = judge.writeTarget;
    const made = await deps.writes.create({
      target,
      values,
      context: judge.context,
      announce: async (row) => {
        touched.add(table.id);
        await deps.rules?.({ connectionId: target.connectionId, table: target.table, row });
      },
      announceChild: async (of, row) => {
        touched.add(of.id);
        await deps.rules?.({ connectionId: target.connectionId, table: of, row });
      },
      mapError: (error) => {
        throw error;
      },
    });
    madeKeys.set(planned.id, made[table.primaryKey[0]!]);
  } catch (error) {
    // Made by somebody else since the preview: the row is there now, and is the one the lines name.
    const again = (await rowsHoldingOf(person, table, reach)(planned.by, [planned.name])).values().next().value;
    if (again?.reached === true) {
      madeKeys.set(planned.id, pkOfRowKey(table, again.row)?.[table.primaryKey[0]!]);
      return;
    }
    madeFailed.set(planned.id, judge === null ? (error instanceof Error ? error.message : String(error)) : await judge.told(error));
  }
}
