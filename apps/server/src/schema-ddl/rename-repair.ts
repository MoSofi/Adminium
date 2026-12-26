// SPDX-License-Identifier: MIT
/**
 * Rename repair.
 *
 * ─── Why a rename needs a second act ───────────────────────────────────────
 *
 * The DDL statement renames the table in the customer's database. Everything
 * Adminium stores that NAMES that table still says the old thing: the page
 * envelope's `source.table`, the override rows, the `table:<conn>:<name>:*`
 * grant strings, `settings.includedTables`, the diagram layout's keys. None
 * of them errors. The page simply stops resolving, the grant stops matching,
 * and the table quietly disappears from the app the rename was supposed to
 * improve.
 *
 * So this runs in ONE meta-store transaction after the DDL succeeds. It is
 * deliberately not part of the apply's step list: those steps touch the
 * customer's database and are re-runnable; this touches Adminium's own store
 * and is transactional, and mixing the two would give one operation two
 * failure models.
 *
 * ─── What is deliberately NOT repaired, and why it is said out loud ────────
 *
 * D33 draws the line at "a record of what happened":
 *
 *   • **audit `entity_table`** — a denormalised, indexed column recording the
 *     table a past write touched. Rewriting it would falsify history: the row
 *     says what the table was called when the edit happened, and that is the
 *     point of an audit log.
 *   • **import history** — same reason.
 *   • **notification and file `RecordRef`s** — soft references into rows that
 *     may no longer exist; a rewrite would be a guess.
 *   • **saved-view FILTERS** — opaque JSON naming columns. A column rename
 *     leaves a filter pointing at a dead name, and there is no schema for the
 *     document that would let this rewrite it safely.
 *
 * Every one of those is reported to the operator in the confirm dialog
 * (`not-repaired` consequence) rather than silently left.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { splitTableName } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import { appTablesRepo, connectionsRepo, overridesRepo, pagesRepo, permissionActionsSchemaFor, permissionsRepo, publicApiStateRepo, snapshotsRepo, type RowLimit, type RowReach, type TableActions } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import { deskValue, leaveValue, mapTableRefs } from '../apps/real-refs.js';
import { defaultSchemaOf, recordIsTable } from '../installs/table-id.js';
import { applyOverrides, columnPolicyFor } from '../connections/effective-schema.js';
import { isUntouched, stamped } from '../pages/generated-stamp.js';

export interface RenameRepairInput {
  meta: MetaDb;
  connectionId: string;
  /** Qualified ids: what the table was called, and what it is called now. */
  renames: readonly { from: string; to: string }[];
  /**
   * Column renames that succeeded. `table` is the table's id AFTER any table
   * rename in the same edit — the id the planner's `rename-column` step
   * carries — which is also what the override rows say once the table half
   * above has run.
   */
  columnRenames?: readonly { table: string; from: string; to: string }[];
  crypto: Parameters<typeof connectionsRepo>[1];
}

export interface RenameRepairResult {
  includedTables: number;
  overrides: number;
  grants: number;
  pages: number;
  diagramLayout: number;
  /** Public endpoints whose `source` named the table. */
  endpoints: number;
  /** Public scope documents (hand-written or derived) with a resource on it. */
  scopes: number;
  /** An installed app's table records naming it. */
  appTables: number;
  /** Rows of the database itself that named a renamed table by its id, rewritten to the new one. */
  tableRefs: number;
  /** Columns holding such rows that could not be rewritten: their rows now name no table. */
  tableRefsFailed: number;
}

/**
 * The renamed columns that are secrets now and would not be by their new
 * name alone: a secret by its name, which no `column.secret` row declares.
 * Asked of the model as it stands before the rename (the latest snapshot and
 * the rows as they are); `table` is the table's id after the edit.
 */
async function undeclaredSecrets(
  meta: MetaDb,
  connectionId: string,
  columnRenames: readonly { table: string; from: string; to: string }[],
  renames: readonly { from: string; to: string }[],
): Promise<{ table: string; from: string; to: string }[]> {
  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  if (snapshot === null) return [];
  // The table half has already moved the rows to a renamed table's new id; the snapshot may still name it as it was.
  const asWas = (id: string) => renames.find((r) => r.to === id)?.from ?? id;
  const rows = (await overridesRepo(meta).listForConnection(connectionId, { status: 'active' })).map((row) => ({ ...row, tableName: asWas(row.tableName) }));
  const effective = applyOverrides(parseDatabaseModel(snapshot.schema), rows);
  return columnRenames.filter((rename) => {
    const ids = [rename.table, asWas(rename.table)];
    const table = effective.tables.find((candidate) => ids.includes(candidate.id));
    if (table === undefined || !columnPolicyFor(table).secret.has(rename.from)) return false;
    // Declared either way already: the row follows the column, and says it.
    return !rows.some((row) => row.op === 'column.secret' && ids.includes(row.tableName) && row.columnName === rename.from);
  });
}

/** The bare table name a grant string and `includedTables` use. */
const bare = (id: string): string => id.slice(id.lastIndexOf('.') + 1);

/**
 * Rewrite Adminium's own references after a successful rename.
 *
 * Returns what it touched, so the apply summary can say so — an operator who
 * renames a table should be told their pages and grants followed, not left to
 * discover it.
 */
/** A formula with one column renamed; a literal an `eq` compares with is not a column, and is left alone. */
function renamedInFormula(node: unknown, from: string, to: string): unknown {
  if (typeof node === 'string') return node === from ? to : node;
  if (typeof node !== 'object' || node === null) return node;
  const [op, args] = Object.entries(node)[0] as [string, unknown];
  const again = (child: unknown) => renamedInFormula(child, from, to);
  if (op === 'eq' || op === 'neq') {
    const [column, literal] = args as [unknown, unknown];
    return { [op]: [again(column), literal] };
  }
  // `round`'s places is a number, which `again` leaves as it is.
  return { [op]: Array.isArray(args) ? args.map(again) : again(args) };
}

/**
 * A rule's value with a column of its own table renamed, or the same object
 * when it names no such column. Only the names that are this table's columns
 * are touched: a `copy`'s `from` and a `notBefore` read through a link are
 * columns of another table.
 */
export function renamedInRule(op: string, value: unknown, from: string, to: string): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const rule = value as Record<string, unknown>;
  const same = (name: unknown) => name === from;
  switch (op) {
    case 'column.requiredWhen':
      return same(rule['column']) ? { ...rule, column: to } : value;
    case 'column.copy':
      return same(rule['via']) ? { ...rule, via: to } : value;
    case 'column.band': {
      // The number placed and this side of each scope pair are this table's; the bounds are the band table's.
      const scope = rule['scope'] as Record<string, unknown>[] | undefined;
      const next = {
        ...rule,
        ...(same(rule['value']) ? { value: to } : {}),
        ...(scope === undefined ? {} : { scope: scope.map((pair) => (same(pair['equals']) ? { ...pair, equals: to } : pair)) }),
      };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    case 'column.linkBy': {
      // This side of each pair is this table's; the other side is the matched table's.
      const on = rule['on'] as Record<string, unknown>[] | undefined;
      if (on === undefined || !on.some((pair) => same(pair['equals']))) return value;
      return { ...rule, on: on.map((pair) => (same(pair['equals']) ? { ...pair, equals: to } : pair)) };
    }
    case 'column.perNight': {
      // Its dates and its rate's link are this table's; the rate and the adjustments are other tables'.
      const rate = rule['rate'] as Record<string, unknown> | undefined;
      const of = rule['of'] as Record<string, unknown> | undefined;
      if (!same(rule['from']) && !same(rule['to']) && !same(rate?.['via']) && !same(of?.['via'])) return value;
      return {
        ...rule,
        ...(same(rule['from']) ? { from: to } : {}),
        ...(same(rule['to']) ? { to } : {}),
        ...(rate !== undefined && same(rate['via']) ? { rate: { ...rate, via: to } } : {}),
        ...(of !== undefined && same(of['via']) ? { of: { ...of, via: to } } : {}),
      };
    }
    case 'column.bounds': {
      // Each side names a column of this row as its link or its date, and its conditions read this row.
      const renamed = (bound: unknown): unknown => {
        if (typeof bound !== 'object' || bound === null) return bound;
        const b = bound as Record<string, unknown>;
        const conditions = (list: unknown) => (Array.isArray(list) ? list.map((c: Record<string, unknown>) => (same(c['column']) ? { ...c, column: to } : c)) : list);
        return {
          ...b,
          ...(b['via'] !== undefined ? (same(b['via']) ? { via: to } : {}) : same(b['column']) ? { column: to } : {}),
          ...(b['when'] === undefined ? {} : { when: conditions(b['when']) }),
          ...(Array.isArray(b['strict']) ? { strict: conditions(b['strict']) } : {}),
        };
      };
      const next = { ...rule, ...(rule['notBefore'] === undefined ? {} : { notBefore: renamed(rule['notBefore']) }), ...(rule['notAfter'] === undefined ? {} : { notAfter: renamed(rule['notAfter']) }) };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    case 'column.formula': {
      const next = renamedInFormula(rule['formula'], from, to);
      return JSON.stringify(next) === JSON.stringify(rule['formula']) ? value : { ...rule, formula: next };
    }
    case 'column.changes': {
      // What a guard waits on, and the person it names (or the link the person is read through), are columns of this row.
      const path = (name: unknown): unknown => (typeof name === 'string' && name.split('.')[0] === from ? [to, ...name.split('.').slice(1)].join('.') : name);
      const next = {
        ...rule,
        guards: ((rule['guards'] ?? []) as Record<string, unknown>[]).map((guard) => {
          const waits = guard['while'] as Record<string, unknown> | undefined;
          return {
            ...guard,
            ...(waits !== undefined && same(waits['column']) ? { while: { ...waits, column: to } } : {}),
            ...(guard['by'] === undefined ? {} : { by: path(guard['by']) }),
            ...(Array.isArray(guard['notBy']) ? { notBy: (guard['notBy'] as unknown[]).map(path) } : {}),
          };
        }),
      };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    case 'column.customerKey':
    case 'column.codeLast4':
      // The address a key is worked out from, the code its last four are taken of: columns of this row.
      return same(rule['of']) ? { ...rule, of: to } : value;
    case 'column.secondFactor':
      // The staff member whose second factor it says: a column of this row.
      return same(rule['user']) ? { ...rule, user: to } : value;
    case 'column.rollup': {
      // The yes/no that lifts the cap is this table's; what is added up is the child's.
      const lift = rule['capUnless'] as Record<string, unknown> | undefined;
      // So is the column that holds the key of the row a "latest" took.
      const latest = rule['latest'] as Record<string, unknown> | undefined;
      if (latest !== undefined && same(latest['row'])) return { ...rule, latest: { ...latest, row: to } };
      return lift !== undefined && same(lift['column']) ? { ...rule, capUnless: { ...lift, column: to } } : value;
    }
    case 'table.belongs': {
      // What a way reads of the table's own row: the column a person or a parent is read from, and the one a listing matches.
      // A listing's own columns, and a person's on the row a link points at, are those tables' to rename.
      const next = {
        ...rule,
        ways: ((rule['ways'] ?? []) as Record<string, unknown>[]).map((way) => {
          if (way['column'] !== undefined) {
            const standIn = way['standIn'] as Record<string, unknown> | undefined;
            return { ...way, ...(same(way['column']) ? { column: to } : {}), ...(standIn !== undefined && same(standIn['place']) ? { standIn: { ...standIn, place: to } } : {}) };
          }
          if (same(way['via'])) return { ...way, via: to };
          const through = way['through'] as Record<string, unknown> | undefined;
          return through !== undefined && same(through['on']) ? { ...way, through: { ...through, on: to } } : way;
        }),
      };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    case 'table.adjust': {
      // What a price rule reads of the order's own table. A column of a child table is that table's to rename.
      const swap = (name: unknown): unknown => (same(name) ? to : name);
      const each = (group: unknown): unknown =>
        typeof group === 'object' && group !== null && !Array.isArray(group) ? Object.fromEntries(Object.entries(group as Record<string, unknown>).map(([key, name]) => [key, typeof name === 'string' ? swap(name) : name])) : group;
      const order = rule['order'] as Record<string, unknown>;
      const customer = order['customer'] as Record<string, unknown> | undefined;
      const counts = customer?.['counts'] as Record<string, unknown> | undefined;
      const frozen = rule['frozen'] as Record<string, unknown> | undefined;
      const refunds = rule['refunds'] as Record<string, unknown> | undefined;
      const next = {
        ...rule,
        lines: (rule['lines'] as Record<string, unknown>[]).map((part) =>
          part['self'] !== true
            ? part
            : {
                ...part,
                price: swap(part['price']),
                ...(part['quantity'] === undefined ? {} : { quantity: swap(part['quantity']) }),
                discount: swap(part['discount']),
                what: (part['what'] as Record<string, unknown>[]).map((what) => ({ ...what, column: swap(what['column']) })),
                ...(part['nights'] === undefined ? {} : { nights: each(part['nights']) }),
              },
        ),
        order: {
          ...order,
          discount: swap(order['discount']),
          // The address is a column of the customers' table, which the link points at.
          ...(customer === undefined ? {} : { customer: { ...customer, link: swap(customer['link']), proved: swap(customer['proved']), ...(counts === undefined ? {} : { counts: { ...counts, column: swap(counts['column']) } }) } }),
          ...(order['staff'] === undefined ? {} : { staff: each(order['staff']) }),
          ...(typeof order['currency'] === 'string' ? { currency: swap(order['currency']) } : {}),
        },
        ...(frozen !== undefined && frozen['column'] !== undefined ? { frozen: { ...frozen, column: swap(frozen['column']) } } : {}),
        ...(rule['expect'] === undefined ? {} : { expect: swap(rule['expect']) }),
        ...(refunds === undefined ? {} : { refunds: { ...refunds, of: swap(refunds['of']), ...(refunds['taxOf'] === undefined ? {} : { taxOf: swap(refunds['taxOf']) }) } }),
      };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    case 'table.check': {
      // A design rule reads one column of the line's own table: its design link. The paid features' columns are their table's.
      return same(rule['design']) ? { ...rule, design: to } : value;
    }
    case 'table.postings': {
      // Everything a posting reads of its own table: its link to the parent, what it maps, the columns
      // that leave a line out or fire a point of the line's own. A column of the parent is that table's.
      const mapped = (mapping: unknown): unknown => (same(mapping) ? to : mapping);
      const record = (entries: unknown): unknown =>
        typeof entries === 'object' && entries !== null ? Object.fromEntries(Object.entries(entries as Record<string, unknown>).map(([key, mapping]) => [key, mapped(mapping)])) : entries;
      const next = {
        ...rule,
        postings: ((rule['postings'] ?? []) as Record<string, unknown>[]).map((posting) => {
          const lines = posting['via'] !== undefined;
          const phase = (name: 'reserve' | 'post' | 'reverse'): Record<string, unknown> => {
            const { on, ...more } = (posting[name] ?? {}) as { on?: Record<string, unknown>; map?: unknown };
            const own = more.map === undefined ? more : { map: record(more.map) };
            // Under `via` a column point is the parent's unless it says `own`.
            if (on === undefined || !same(on['column']) || (lines && on['own'] !== true)) return on === undefined ? {} : { [name]: { on, ...own } };
            return { [name]: { on: { ...on, column: to }, ...own } };
          };
          const only = posting['only'] as Record<string, unknown> | undefined;
          return {
            ...posting,
            ...(same(posting['via']) ? { via: to } : {}),
            ...phase('reserve'),
            ...phase('post'),
            ...phase('reverse'),
            map: record(posting['map']),
            ...(posting['multipliers'] === undefined ? {} : { multipliers: record(posting['multipliers']) }),
            ...(posting['heldUntil'] === undefined ? {} : { heldUntil: mapped(posting['heldUntil']) }),
            ...(same(posting['unlessSet']) ? { unlessSet: to } : {}),
            ...(only !== undefined && same(only['column']) ? { only: { ...only, column: to } } : {}),
            // The columns that hear are this table's; what they hear is named as the add-on tells it.
            ...(posting['hears'] === undefined ? {} : { hears: Object.fromEntries(Object.entries(posting['hears'] as Record<string, unknown>).map(([column, from]) => [same(column) ? to : column, from])) }),
            ...(same(posting['receipt']) ? { receipt: to } : {}),
            ...(Array.isArray(posting['refuses'])
              ? { refuses: (posting['refuses'] as Record<string, unknown>[]).map((refusal) => (refusal['table'] === undefined && same(refusal['column']) ? { ...refusal, column: to } : refusal)) }
              : {}),
          };
        }),
      };
      return JSON.stringify(next) === JSON.stringify(rule) ? value : next;
    }
    default:
      return value;
  }
}

/**
 * A table's `belongs` with one column of a LISTING table renamed: the listing
 * a way goes through (`through.table`) names its own columns — the link back,
 * the person (or its link to the row whose people it lists), the dates it
 * holds from and to — and a rename of one of them
 * must follow in every table that reads the listing. Left alone the way reads
 * a column that is gone, and the row limit, which fails closed on a way it
 * cannot read, hides every row that way reached.
 *
 * Not followed here: `person`, the staff column of the row a link points at.
 * Which table that is takes the model to say; the test still fails closed.
 */
export function renamedInListing(value: unknown, table: string, from: string, to: string): unknown {
  const rule = value as { ways?: Record<string, unknown>[] } | null;
  if (rule === null || typeof rule !== 'object' || !Array.isArray(rule.ways)) return value;
  let changed = false;
  const ways = rule.ways.map((way) => {
    // …and the listing a stand-in is picked from.
    const standIn = way['standIn'] as Record<string, unknown> | undefined;
    const among = standIn?.['among'] as Record<string, unknown> | undefined;
    if (among !== undefined && among['table'] === table) {
      const next = { ...among, ...(among['link'] === from ? { link: to } : {}), ...(among['place'] === from ? { place: to } : {}) };
      changed ||= next.link !== among['link'] || next.place !== among['place'];
      return { ...way, standIn: { ...standIn, among: next } };
    }
    const through = way['through'] as Record<string, unknown> | undefined;
    if (through === undefined || through['table'] !== table) return way;
    const next = { ...through };
    for (const key of ['link', 'user', 'via', 'from', 'to'] as const) {
      if (next[key] === from) {
        next[key] = to;
        changed = true;
      }
    }
    // …and the moment it is counted around.
    const near = next['near'] as Record<string, unknown> | undefined;
    if (near !== undefined && near['column'] === from) {
      next['near'] = { ...near, column: to };
      changed = true;
    }
    // …and the column the listing counts only while it holds some values.
    const when = next['while'] as Record<string, unknown> | undefined;
    if (when !== undefined && when['column'] === from) {
      next['while'] = { ...when, column: to };
      changed = true;
    }
    return { ...way, through: next };
  });
  return changed ? { ...rule, ways } : value;
}

export async function repairAfterRename(input: RenameRepairInput): Promise<RenameRepairResult> {
  /*
   * ONE TRANSACTION, as the header has always said and the code never did:
   * each rewrite below was its own statement, so a failure part way left some
   * of Adminium's references on the new name and some on the old.
   */
  return input.meta.db.transaction().execute((trx) => repairIn({ ...input, meta: { ...input.meta, db: trx } as MetaDb }));
}

async function repairIn(input: RenameRepairInput): Promise<RenameRepairResult> {
  const { meta, connectionId, renames } = input;
  const result: RenameRepairResult = {
    includedTables: 0,
    overrides: 0,
    grants: 0,
    pages: 0,
    diagramLayout: 0,
    endpoints: 0,
    scopes: 0,
    appTables: 0,
    tableRefs: 0,
    tableRefsFailed: 0,
  };
  const columnRenames = input.columnRenames ?? [];
  if (renames.length === 0 && columnRenames.length === 0) return result;

  const byOldId = new Map(renames.map((r) => [r.from, r.to]));
  const byOldName = new Map(renames.map((r) => [bare(r.from), bare(r.to)]));

  const connections = connectionsRepo(meta, input.crypto);
  const connection = await connections.findById(connectionId);
  if (connection === null) return result;

  // --- settings.includedTables ---------------------------------------------
  const included = connection.settings.includedTables;
  if (included !== undefined && included.length > 0) {
    const next = included.map((entry) => byOldId.get(entry) ?? entry);
    const changed = next.some((value, i) => value !== included[i]);
    if (changed) {
      await connections.update(connectionId, {
        settings: { ...connection.settings, includedTables: next },
      });
      result.includedTables = next.filter((value, i) => value !== included[i]).length;
    }
  }

  // --- the diagram layout's keys --------------------------------------
  const layout = connection.diagramLayout;
  if (layout !== null && typeof layout === 'object') {
    const positions = layout as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    let moved = 0;
    for (const [key, value] of Object.entries(positions)) {
      const renamed = byOldId.get(key);
      if (renamed === undefined) next[key] = value;
      else {
        next[renamed] = value;
        moved += 1;
      }
    }
    if (moved > 0) {
      await connections.setDiagramLayout(
        connectionId,
        next as Record<string, { x: number; y: number }>,
      );
      result.diagramLayout = moved;
    }
  }

  // --- override rows --------------------------------------------------------
  // `table_name` on `adminium_schema_overrides` is the qualified id the remap
  // editor wrote; a rename leaves every label, mask and virtual relation on the
  // table orphaned, which is the most visible loss of the set.
  for (const [from, to] of byOldId) {
    const updated = await meta.db
      .updateTable('adminium_schema_overrides')
      .set({ tableName: to, updatedAt: Date.now() } as never)
      .where('connectionId', '=', connectionId)
      .where('tableName', '=', from)
      .executeTakeFirst();
    result.overrides += Number(updated.numUpdatedRows ?? 0n);
  }
  // A leave, desk or booking word names its tables by id, and the gate reads them: a kept table left under its old id would take anybody's write.
  if (byOldId.size > 0) {
    for (const row of await overridesRepo(meta).listForConnection(connectionId)) {
      if (row.op !== 'table.leave' && row.op !== 'table.desk' && row.op !== 'table.book') continue;
      const moved = (row.op === 'table.leave' ? leaveValue : row.op === 'table.desk' ? deskValue : mapTableRefs<Record<string, unknown>>)(row.value, (id) => byOldId.get(id) ?? id).value;
      if (JSON.stringify(moved) === JSON.stringify(row.value)) continue;
      await meta.db.updateTable('adminium_schema_overrides').set({ value: JSON.stringify(moved), updatedAt: Date.now() } as never).where('id', '=', row.id).execute();
      result.overrides += 1;
    }
  }

  // --- override rows keyed by a COLUMN ---------------------------------------
  // A label, a mask, a meaning (`column.semanticType`), an answer list — each
  // row names its column. Left alone, a column rename orphans every one: the
  // Column Inspector shows the column bare, and a calendar whose date column
  // was TAGGED as its event date stops composing, because the tag no longer
  // reaches the column it describes. Runs after the table half, so a table
  // renamed in the same edit is already under its new id here.
  //
  // NOT rewritten: page bodies that name the column (a crud `columns[]`, a
  // calendar's `startColumn`, a binding's `select`). Their shapes differ per
  // template and per widget, and the review says so rather than promising it.
  //
  // A SECRET STAYS ONE. A column the classifier took for a secret by its name
  // (`api_token`) is one by that name alone: renamed `reference`, nothing
  // would say so any more, and every reader of the table would see it. So a
  // secret nobody declared outright is declared now, under its new name — the
  // operator's word, which only a Super Admin takes back in Studio.
  const secretsNow = columnRenames.length === 0 ? [] : await undeclaredSecrets(meta, connectionId, columnRenames, renames);
  for (const rename of columnRenames) {
    const updated = await meta.db
      .updateTable('adminium_schema_overrides')
      .set({ columnName: rename.to, updatedAt: Date.now() } as never)
      .where('connectionId', '=', connectionId)
      .where('tableName', '=', rename.table)
      .where('columnName', '=', rename.from)
      .executeTakeFirst();
    result.overrides += Number(updated.numUpdatedRows ?? 0n);
  }
  for (const rename of secretsNow) {
    await overridesRepo(meta).create({ connectionId, op: 'column.secret', tableName: rename.table, columnName: rename.to, value: { secret: true }, origin: 'user' });
    result.overrides += 1;
  }

  // --- rules that NAME a renamed column in what they say ---------------------
  // A rule on another column of the same table may read this one: the column
  // a `requiredWhen` watches, the key a `copy` follows, the date a `notBefore`
  // is held to, a formula's inputs. Left alone, the rule reads a column that
  // no longer exists — a requirement that never asks, a formula that is
  // always empty — and nothing says so.
  if (columnRenames.length > 0) {
    const overrides = overridesRepo(meta);
    for (const row of await overrides.listForConnection(connectionId)) {
      let value: unknown = row.value;
      for (const rename of columnRenames) {
        if (rename.table === row.tableName) value = renamedInRule(row.op, value, rename.from, rename.to);
        // Whose a row is may be read from ANOTHER table's columns: the listing a way goes through.
        if (row.op === 'table.belongs') value = renamedInListing(value, rename.table, rename.from, rename.to);
      }
      if (value === row.value) continue;
      await meta.db
        .updateTable('adminium_schema_overrides')
        .set({ value: JSON.stringify(value), updatedAt: Date.now() } as never)
        .where('id', '=', row.id)
        .execute();
      result.overrides += 1;
    }
  }

  // --- page bindings --------------------------------------------------------
  // The envelope's `source.table`. Pages are stored as opaque JSON documents,
  // so this reads, rewrites and writes back rather than patching in SQL —
  // the same discipline `mergeEnvelopeMeta` follows.
  const pages = pagesRepo(meta);
  const all = await pages.listAll();
  for (const summary of all) {
    if (summary.connectionId !== connectionId) continue;
    const page = await pages.findById(summary.id);
    if (page === null) continue;
    const config = page.config as ({ source?: { table?: unknown } } & Record<string, unknown>) | null;
    if (config === null) continue;
    const table = config.source?.table;
    const renamed =
      typeof table !== 'string'
        ? undefined
        : (byOldId.get(table) ?? (byOldName.has(table) ? byOldName.get(table) : undefined));
    let next: Record<string, unknown> =
      renamed === undefined ? config : { ...config, source: { ...config.source, table: renamed } };
    /*
     * A form's relation fields name their relation by id —
     * `fk:public.orders(customer_id)->public.customers(id)` — and both ends
     * carry a table id. Rewritten as text between the two delimiters an id can
     * sit in, so a table whose name merely CONTAINS the old one is untouched.
     */
    // A dashboard card's query names its table (`source.name`), and a list's counts the limited one (`counts.table`).
    next = renamedCardQueries(next, byOldId, byOldName);
    const text = JSON.stringify(next);
    let relinked = text;
    for (const [from, to] of byOldId) {
      relinked = relinked.split(`fk:${from}(`).join(`fk:${to}(`).split(`->${from}(`).join(`->${to}(`);
    }
    if (relinked !== text) next = JSON.parse(relinked) as Record<string, unknown>;
    if (next === config) continue;
    // A generated page nobody edited stays "untouched": the repair is not an edit.
    if (isUntouched(config)) next = stamped(next);
    await meta.db
      .updateTable('adminium_pages')
      .set({ config: JSON.stringify(next) } as never)
      .where('id', '=', summary.id)
      .execute();
    result.pages += 1;
  }

  // --- public endpoints and scopes ------------------------------------------
  // An endpoint's `source` and a scope resource's `table` name the table; left
  // alone, every key granted them stops answering. The endpoint's `ref` — its
  // public URL segment — is NOT changed: that is a contract with callers.
  // Rewritten as a targeted text replacement, because a definition is stored
  // (and shown back) byte for byte.
  const quoteKey = (key: string, value: string) => new RegExp(`("${key}"\\s*:\\s*)"${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g');
  const endpoints = await meta.db
    .selectFrom('adminium_public_endpoints')
    .select(['id', 'definition'])
    .where('connectionId', '=', connectionId)
    .execute();
  for (const row of endpoints) {
    let text = row.definition;
    for (const [from, to] of [...byOldId, ...byOldName]) text = text.replace(quoteKey('source', from), `$1"${to}"`);
    if (text === row.definition) continue;
    await meta.db.updateTable('adminium_public_endpoints').set({ definition: text }).where('id', '=', row.id).execute();
    result.endpoints += 1;
  }
  const scopes = await meta.db
    .selectFrom('adminium_public_scopes')
    .select(['id', 'document'])
    .where('connectionId', '=', connectionId)
    .execute();
  for (const row of scopes) {
    const before = typeof row.document === 'string' ? row.document : JSON.stringify(row.document);
    let text = before;
    for (const [from, to] of [...byOldId, ...byOldName]) text = text.replace(quoteKey('table', from), `$1"${to}"`);
    if (text === before) continue;
    await meta.db.updateTable('adminium_public_scopes').set({ document: text } as never).where('id', '=', row.id).execute();
    result.scopes += 1;
  }
  if (result.endpoints + result.scopes > 0) await publicApiStateRepo(meta).bump();

  // --- an installed app's outbox ----------------------------------------------
  // Stored with its tables' real ids (`apps/manifest-outbox.ts`), at any depth:
  // the outbox table, its recipient's, a setting's row, a producer's. Left
  // alone, what reads it (the greeting on a sign-in link's page among them)
  // names a table that is not there any more.
  const outboxes = await meta.db
    .selectFrom('adminium_app_outboxes')
    .select(['id', 'definition'])
    .where('connectionId', '=', connectionId)
    .execute();
  for (const row of outboxes) {
    let definition: unknown;
    try {
      definition = JSON.parse(row.definition);
    } catch {
      continue;
    }
    const text = JSON.stringify(mapTableRefs(definition, (id) => byOldId.get(id) ?? id).value);
    if (text === JSON.stringify(definition)) continue;
    await meta.db.updateTable('adminium_app_outboxes').set({ definition: text, updatedAt: Date.now() }).where('id', '=', row.id).execute();
  }

  // --- an installed app's table record ----------------------------------------
  for (const [from, to] of byOldName) {
    const updated = await meta.db
      .updateTable('adminium_app_tables')
      .set({ tableName: to, updatedAt: Date.now() })
      .where('connectionId', '=', connectionId)
      .where('tableName', '=', from)
      .executeTakeFirst();
    result.appTables += Number(updated.numUpdatedRows ?? 0n);
  }

  // --- grant strings --------------------------------------------------------
  // `table:<connectionId>/<table>` is the stored `resource_ref`; a rename makes
  // every grant on it match nothing, which reads to an operator as "my role
  // lost access" with no cause they can see.
  const permissions = permissionsRepo(meta);
  for (const [from, to] of byOldName) {
    const rows = await permissions.listForResource('table', `${connectionId}/${from}`);
    for (const row of rows) {
      await meta.db
        .updateTable('adminium_role_permissions')
        .set({ resourceRef: `${connectionId}/${to}` } as never)
        .where('id', '=', row.id)
        .execute();
      result.grants += 1;
    }
  }
  // A row limit that takes a listing out of a reach (`notThrough`) names the listing by its id. Left on the old one it
  // names no table any more, and the listing would count again: the helper on a deal could change it.
  const limited = await meta.db
    .selectFrom('adminium_role_permissions')
    .select(['roleId', 'resourceRef', 'actions'])
    .where('resourceKind', '=', 'table')
    .where('resourceRef', 'like', `${connectionId}/%`)
    .execute();
  for (const row of limited) {
    const actions = permissionActionsSchemaFor('table').safeParse(typeof row.actions === 'string' ? JSON.parse(row.actions) : row.actions);
    if (!actions.success) continue;
    const { rowLimit, ownerRows } = actions.data as TableActions;
    if (rowLimit === undefined && ownerRows === undefined) continue;
    let changed = false;
    const moved = (given: RowReach): RowReach => {
      const one = (id: string): string => byOldId.get(id) ?? id;
      // …and a reach through the app's own rows (LA18) names their table by its id too.
      let reach = given;
      if (reach.host !== undefined && one(reach.host.table) !== reach.host.table) {
        changed = true;
        reach = { ...reach, host: { ...reach.host, table: one(reach.host.table) } };
      }
      // …and a listing counted only while its row holds a value (LA5): left on the old id it would count no listing at all.
      if (reach.listedWhile !== undefined && reach.listedWhile.some((listing) => one(listing.table) !== listing.table)) {
        changed = true;
        reach = { ...reach, listedWhile: reach.listedWhile.map((listing) => ({ ...listing, table: one(listing.table) })) };
      }
      if (reach.notThrough === undefined) return reach;
      const next = typeof reach.notThrough === 'string' ? one(reach.notThrough) : reach.notThrough.map(one);
      if (JSON.stringify(next) === JSON.stringify(reach.notThrough)) return reach;
      changed = true;
      return { ...reach, notThrough: next };
    };
    const movedAll = (limit: RowLimit): RowLimit => Object.fromEntries(Object.entries(limit).map(([action, written]) => [action, Array.isArray(written) ? written.map(moved) : moved(written as RowReach)]));
    // The limit in force, and what the owner set of it: an update copies the second back over the first.
    const next = rowLimit === undefined ? undefined : movedAll(rowLimit);
    const nextOwner = ownerRows === undefined ? undefined : movedAll(ownerRows);
    if (!changed) continue;
    await permissions.grant(row.roleId, 'table', row.resourceRef, { ...(actions.data as TableActions), ...(next === undefined ? {} : { rowLimit: next }), ...(nextOwner === undefined ? {} : { ownerRows: nextOwner }) });
    result.grants += 1;
  }

  return result;
}

/**
 * A page's dashboard card queries with a renamed table's new name: a query's
 * `source` (its `name`, with its `schema`), a list's `counts.table` and a
 * leave figure's `leave.confidential.table` (a name, or `schema.name`). The
 * same object when no card names one.
 */
function renamedCardQueries(config: Record<string, unknown>, byOldId: ReadonlyMap<string, string>, byOldName: ReadonlyMap<string, string>): Record<string, unknown> {
  let changed = false;
  const rename = (spelled: string): string | undefined => {
    const to = byOldId.get(spelled) ?? byOldName.get(spelled);
    return to === undefined ? undefined : spelled.includes('.') ? to : bare(to);
  };
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit);
    if (typeof value !== 'object' || value === null) return value;
    const node: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) node[key] = visit(child);
    const source = node['source'] as { name?: unknown; schema?: unknown } | undefined;
    if (node['shape'] !== undefined && typeof source?.name === 'string') {
      const to = rename(typeof source.schema === 'string' ? `${source.schema}.${source.name}` : source.name);
      if (to !== undefined) {
        node['source'] = { ...source, name: bare(to) };
        changed = true;
      }
      const counts = node['counts'] as { table?: unknown } | undefined;
      const limited = typeof counts?.table === 'string' ? rename(counts.table) : undefined;
      if (limited !== undefined) {
        node['counts'] = { ...counts, table: limited };
        changed = true;
      }
      // A leave figure's confidential count names the table it counts (`leave.confidential.table`).
      const leave = node['leave'] as { confidential?: { table?: unknown } } | undefined;
      const counted = typeof leave?.confidential?.table === 'string' ? rename(leave.confidential.table) : undefined;
      if (counted !== undefined) {
        node['leave'] = { ...leave, confidential: { ...leave!.confidential, table: counted } };
        changed = true;
      }
    }
    return node;
  };
  const next = visit(config) as Record<string, unknown>;
  return changed ? next : config;
}

// ─── rows of the database that name a table ──────────────────────────────────

/** One column whose rows may name a renamed table, and the two names. */
export interface TableRefRewrite {
  /** The id of the table that holds the column. */
  table: string;
  column: string;
  from: string;
  to: string;
}

export interface TableRefRepairInput {
  meta: MetaDb;
  connectionId: string;
  /** Qualified ids: what each table was called, and what it is called now. */
  renames: readonly { from: string; to: string }[];
}

/**
 * The rewrites a rename asks of the database's own rows.
 *
 * A column marked `column.tableRef` holds a table's stored name. A table some
 * manifest MADE is stored by its maker and short name, which a rename does
 * not change (the record follows the table). A table nobody made is stored by
 * its id — and the id is its name, so those rows are rewritten. One rewrite
 * per marked column per such table.
 *
 * Read after the meta repair or before the rename: a record is looked for
 * under both names, and a marked column is found on the table as the rule
 * rows name it at that moment.
 */
export async function tableRefRewrites(input: TableRefRepairInput): Promise<TableRefRewrite[]> {
  if (input.renames.length === 0) return [];
  const marked = (await overridesRepo(input.meta).listForConnection(input.connectionId, { status: 'active' })).filter((row) => row.op === 'column.tableRef' && row.columnName !== null);
  if (marked.length === 0) return [];
  const records = await appTablesRepo(input.meta).forConnection(input.connectionId);
  // A record of the table by its id: `sales.orders` was made by whoever made it, not by the maker of `public.orders`.
  const defaultSchema = await defaultSchemaOf(input.meta, input.connectionId);
  const made = (id: string): boolean => {
    const { schema, name } = splitTableName(id);
    return records.some((record) => recordIsTable(record, { schema: schema ?? defaultSchema ?? '', name }, defaultSchema) && record.owned && record.state !== 'dropped');
  };
  const out: TableRefRewrite[] = [];
  for (const rename of input.renames) {
    if (made(rename.from) || made(rename.to)) continue;
    for (const row of marked) out.push({ table: row.tableName, column: row.columnName as string, from: rename.from, to: rename.to });
  }
  return out;
}

const refEquals = (rewrite: TableRefRewrite) => sql`${sql.ref(rewrite.column)} = ${rewrite.from}`;

/** How many rows a rename of `tableId` would rewrite. Asked before the rename, for the review. */
export async function countTableRefs(input: Omit<TableRefRepairInput, 'renames'> & { tableId: string; db: Kysely<unknown> }): Promise<number> {
  let rows = 0;
  for (const rewrite of await tableRefRewrites({ ...input, renames: [{ from: input.tableId, to: input.tableId }] })) {
    const counted = await sql<{ n: number | string | bigint }>`select count(*) as n from ${sql.table(rewrite.table)} where ${refEquals(rewrite)}`.execute(input.db);
    rows += Number(counted.rows[0]?.n ?? 0);
  }
  return rows;
}

/**
 * Rewrites them, on the database's own handle, one statement per column —
 * after the rename and after Adminium's own references followed it. A column
 * that cannot be rewritten is counted, never thrown: the rename has happened,
 * and its rows read as naming no table until somebody fixes them.
 */
export async function repairTableRefs(input: TableRefRepairInput & { db: Kysely<unknown> }): Promise<{ rows: number; failed: number }> {
  let rows = 0;
  let failed = 0;
  for (const rewrite of await tableRefRewrites(input)) {
    try {
      const done = await sql`update ${sql.table(rewrite.table)} set ${sql.ref(rewrite.column)} = ${rewrite.to} where ${refEquals(rewrite)}`.execute(input.db);
      rows += Number(done.numAffectedRows ?? 0n);
    } catch {
      failed += 1;
    }
  }
  return { rows, failed };
}
