// SPDX-License-Identifier: MIT
/**
 * Override document model + dirty-state buffer for the schema remap editor
 * (overrides).
 *
 * The op/value vocabulary below MIRRORS the server contract — the Zod shapes
 * in `apps/server/src/routes/schema/schema.ts` (`overridesPutBody`) and
 * `@adminium/meta` `overridePatchSchema` are not importable from the
 * dashboard (dep-cruiser: apps/dashboard must not depend on apps/server or
 * @adminium/meta). The contract is pinned twice: `overrides.test.ts` asserts
 * the exact document this module emits, and
 * `apps/server/test/remap-payload-contract.test.ts` re-validates the same
 * literals against the real server schemas.
 *
 * Buffer model: `baseline` (rows currently persisted, from
 * `GET /connections/:id/overrides`) + `overlay` (local edits). An overlay
 * entry of `null` deletes the baseline op; an entry deep-equal to its
 * baseline row is not a change. Save = `PUT /connections/:id/overrides` with
 * the FULL document (the route replaces the connection's override set).
 */

import type { EffectiveColumn, StampRule } from './model.js';

// --- op vocabulary (mirror) -------------------------------------------

export const RELATION_OP_CARDINALITIES = [
  'many-to-one',
  'one-to-one',
  'one-to-many',
  'many-to-many',
] as const;
export type RelationOpCardinality = (typeof RELATION_OP_CARDINALITIES)[number];

export type RemapOverride =
  | { op: 'table.label'; tableName: string; value: { label: LabelText; labelPlural?: LabelText; icon?: string } }
  | { op: 'table.exclude'; tableName: string; value: { excluded: boolean } }
  | { op: 'table.keyField'; tableName: string; value: { column: string } }
  | { op: 'column.label'; tableName: string; columnName: string; value: { label: LabelText } }
  | {
      op: 'column.semanticType';
      tableName: string;
      columnName: string;
      value: { semanticType: string; currency?: string };
    }
  | {
      op: 'column.enumLabels';
      tableName: string;
      columnName: string;
      /** Each value's label, one string or one per locale when an app installed it in every language it speaks. */
      value: { labels: Record<string, LabelText>; tones?: Record<string, string> };
    }
  | { op: 'column.pii'; tableName: string; columnName: string; value: { masked: boolean; kind?: string } }
  | { op: 'column.hidden'; tableName: string; columnName: string; value: { hidden: boolean } }
  | { op: 'column.secret'; tableName: string; columnName: string; value: { secret: boolean } }
  /*
   * ─── The four column RULES (plan 50 phase C) ─────────────────────────────
   * Unlike the ops above, these change what the WRITE PATH does rather than
   * what a reader sees: the create dialog, a CSV import, an automation and the
   * public API all obey them.
   */
  | {
      op: 'column.default';
      tableName: string;
      columnName: string;
      value: {
        kind: 'now' | 'uuid' | 'literal' | 'current-user' | 'database' | 'none' | 'from';
        text?: string;
        userField?: 'id' | 'name';
        onUpdate?: boolean;
        /** `from` only: the connection's currency, a settings column, or an add-on's setting. */
        from?: 'connection.currency' | { table: string; column: string } | { addOn: string; setting: string };
      };
    }
  | {
      op: 'column.options';
      tableName: string;
      columnName: string;
      /** An inline value's label is one string, or one per locale when an app installed it in every language it speaks. */
      value:
        | { list: string }
        | { values: { value: string; label?: LabelText; tone?: string; description?: string }[] };
    }
  /** `required: true` only — "not required" is the absence of the row. */
  | { op: 'column.required'; tableName: string; columnName: string; value: { required: true } }
  /** Required only while another column of the row holds one of `in`. Kept whole through a save. */
  | { op: 'column.requiredWhen'; tableName: string; columnName: string; value: { column: string; in: (string | number | boolean)[] } }
  | {
      op: 'column.validation';
      tableName: string;
      columnName: string;
      value: {
        format?: 'email' | 'url' | 'phone';
        min?: number;
        max?: number;
        minLength?: number;
        maxLength?: number;
        /** A refused range an app brings, with its words. Kept whole through a save. */
        not?: { from: number; to: number; say: Record<string, string> };
      };
    }
  /*
   * ─── The columns Adminium DECIDES ────────────────────────────────────────
   * Filled by the write path whoever writes; never publicly writable.
   */
  | {
      op: 'column.copy';
      tableName: string;
      columnName: string;
      value: { via: string; from: string; mode?: 'default' | 'always' };
    }
  | {
      op: 'column.sequence';
      tableName: string;
      columnName: string;
      value: { start?: number; gapless?: true; startSetting?: Record<string, string>; scope?: string };
    }
  | { op: 'column.code'; tableName: string; columnName: string; value: { prefix?: string; length: number; renew?: Record<string, unknown> } }
  /** A link filled from a code a person types. Kept whole through a save; not edited here. */
  | { op: 'column.lookup'; tableName: string; columnName: string; value: Record<string, unknown> }
  /** A link filled with the band a number of the row falls in. Kept whole through a save; not edited here. */
  | { op: 'column.band'; tableName: string; columnName: string; value: Record<string, unknown> }
  /** A link filled with the one row whose columns match the row's own. Kept whole through a save; not edited here. */
  | { op: 'column.linkBy'; tableName: string; columnName: string; value: Record<string, unknown> }
  /** A number with a prefix, written from a running number of the row. Kept whole through a save. */
  | { op: 'column.format'; tableName: string; columnName: string; value: Record<string, unknown> }
  /** A value worked out from the row's other columns. Kept whole through a save. */
  | { op: 'column.formula'; tableName: string; columnName: string; value: { formula: unknown } }
  /** The places a decimal keeps. */
  | { op: 'column.scale'; tableName: string; columnName: string; value: { scale: number | 'currency' } }
  /** A price worked out night by night, as an app's install keeps it. Kept whole through a save. */
  | { op: 'column.perNight'; tableName: string; columnName: string; value: Record<string, unknown> }
  /** A text value stored trimmed, or trimmed and in lower case. */
  | { op: 'column.normalize'; tableName: string; columnName: string; value: { normalize: 'trim' | 'email' | 'code' } }
  | { op: 'column.retryKey'; tableName: string; columnName: string; value: { retryKey: true } }
  /*
   * Rules an app's or an add-on's install keeps on a column: a link into an
   * add-on's table, a column holding a table's stored name, a total whose
   * change is told, a column only a ledger's code writes, the last four of a code, plain text, a customer's key.
   * Each is kept whole through a save, with its column; none is edited here.
   */
  | { op: 'column.addOnLink'; tableName: string; columnName: string; value: { addOn: string; table: string } }
  | { op: 'column.tableRef'; tableName: string; columnName: string; value: { tableRef: true } }
  | { op: 'column.announce'; tableName: string; columnName: string; value: { announce: true } }
  | { op: 'column.ledgerOnly'; tableName: string; columnName: string; value: { ledgerOnly: true } }
  | { op: 'column.codeLast4'; tableName: string; columnName: string; value: { of: string } }
  | { op: 'column.plainText'; tableName: string; columnName: string; value: { plainText: true | { digits?: number; max?: number } } }
  | { op: 'column.customerKey'; tableName: string; columnName: string; value: { of: string } }
  /** A column whose earlier values only the audit log keeps. */
  | { op: 'column.history'; tableName: string; columnName: string; value: { history: 'audit' } }
  /** A value kept within bounds: never after today or another column (at most so many days after it), never before another column or now. */
  | {
      op: 'column.bounds';
      tableName: string;
      columnName: string;
      value: { notAfter?: 'today' | { column: string; via?: string; days?: number }; notBefore?: 'now' | { column: string; via?: string } };
    }
  | {
      op: 'column.rollup';
      tableName: string;
      columnName: string;
      value: NonNullable<EffectiveColumn['rollup']>;
    }
  /** A zone-less wall time is the venue's. */
  | { op: 'column.venueLocal'; tableName: string; columnName: string; value: { venueLocal: true } }
  /** A whole-number column that holds a yes or a no (SQLite keeps one as `integer`). Kept by an app's install. */
  | { op: 'column.yesNo'; tableName: string; columnName: string; value: { yesNo: true } }
  | { op: 'column.stamp'; tableName: string; columnName: string; value: StampRule }
  /** The booking guard, one per table. Kept whole through a save; not edited here. */
  | { op: 'table.capacity'; tableName: string; value: Record<string, unknown> }
  /** Booking people, one per table. Kept whole through a save; not edited here. */
  | { op: 'table.booking'; tableName: string; value: Record<string, unknown> }
  /** A document's states, moves and locks, one per table. Kept whole through a save; not edited here. */
  | { op: 'table.states'; tableName: string; value: Record<string, unknown> }
  /** What a row hands to an add-on's ledger, and the owner's switch on it. Kept whole through a save. */
  | { op: 'table.postings'; tableName: string; value: { postings: Record<string, unknown>[] } }
  | { op: 'table.switchedOff'; tableName: string; value: { postings: string[]; adjust?: true } }
  /** Where an add-on lowers the price of the table's rows. Kept whole through a save. */
  | { op: 'table.adjust'; tableName: string; value: Record<string, unknown> }
  /** A place booked by what a person holds. Kept whole through a save. */
  | { op: 'table.book'; tableName: string; value: Record<string, unknown> }
  | {
      op: 'relation.add';
      tableName: string;
      value: { fromColumn: string; toTable: string; toColumn: string; cardinality: RelationOpCardinality };
    }
  | { op: 'relation.remove'; tableName: string; value: { fromColumn: string; toTable: string } }
  | { op: 'relation.label'; tableName: string; value: { fromColumn: string; label: string } };

export type RemapOverrideOp = RemapOverride['op'];

/**
 * A label as the store keeps it: one string, or one per locale (`{en_US: …}`)
 * when an app installed its names in every language it speaks.
 */
export type LabelText = string | Readonly<Record<string, string>>;

/** A stored label as the person editing it reads it: theirs, else English, else any. */
export function labelText(label: LabelText | undefined, locale: string): string {
  if (label === undefined) return '';
  if (typeof label === 'string') return label;
  return label[locale] ?? label['en_US'] ?? Object.values(label)[0] ?? '';
}

/** Ops that carry `columnName` in the PUT item (all others send none). */
export const COLUMN_OPS: ReadonlySet<string> = new Set([
  'column.label',
  'column.semanticType',
  'column.enumLabels',
  'column.pii',
  'column.secret',
  'column.hidden',
  'column.default',
  'column.options',
  'column.required',
  'column.requiredWhen',
  'column.validation',
  'column.copy',
  'column.sequence',
  'column.code',
  'column.rollup',
  'column.venueLocal',
  'column.stamp',
  'column.format',
  'column.formula',
  'column.scale',
  'column.normalize',
  'column.retryKey',
  'column.bounds',
  'column.lookup',
  'column.band',
  'column.linkBy',
  // Kept by an app's install; a Studio save carries it back with its column.
  'column.perNight',
  'column.yesNo',
  // Kept by an install too: without its column a save would send it to the table, and two of one table would be one.
  'column.addOnLink',
  'column.tableRef',
  'column.announce',
  'column.ledgerOnly',
  'column.codeLast4',
  'column.plainText',
  'column.customerKey',
  'column.staff',
  'column.mentions',
  'column.place',
  'column.area',
  'column.linkable',
  'column.file',
  'column.changes',
  'column.history',
]);

/** One staged op + its persistence status (`disabled` rows survive a PUT). */
export interface BufferEntry {
  item: RemapOverride;
  status?: 'active' | 'disabled';
}

/** Row shape of `GET /connections/:id/overrides` (server `overrideDto`). */
export interface OverrideDto {
  id: string;
  op: string;
  tableName: string;
  columnName: string | null;
  value: Record<string, unknown>;
  origin: string;
  status: string;
  createdAt: number;
  updatedAt: number;
}

/** Item shape of the PUT document (server `overridePutItem`). */
export interface OverridePutItem {
  op: string;
  tableName: string;
  columnName?: string;
  value: Record<string, unknown>;
  status?: 'active' | 'disabled';
}

export interface OverridesPutDocument {
  overrides: OverridePutItem[];
}

// --- keying ------------------------------------------------------------------

function columnKeyPart(item: RemapOverride): string {
  if (COLUMN_OPS.has(item.op)) return (item as { columnName: string }).columnName;
  // Relation ops target a (fromColumn[, toTable]) pair on the table; several
  // may coexist per table, so the value participates in the key.
  if (item.op === 'relation.add' || item.op === 'relation.remove') {
    return `${item.value.fromColumn}->${item.value.toTable}`;
  }
  if (item.op === 'relation.label') return `${item.value.fromColumn}->`;
  return '';
}

/** Stable identity of an op target — later edits to the same target replace. */
export function overrideKey(item: RemapOverride): string {
  return `${item.op}::${item.tableName}::${columnKeyPart(item)}`;
}

// --- deep equality (small JSON payloads) --------------------------------------

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
  return `{${entries.join(',')}}`;
}

export function entriesEqual(a: BufferEntry | null, b: BufferEntry | null): boolean {
  if (a === null || b === null) return a === b;
  return stableStringify({ ...a.item, status: a.status ?? 'active' }) ===
    stableStringify({ ...b.item, status: b.status ?? 'active' });
}

// --- baseline / overlay -------------------------------------------------------

export type Baseline = ReadonlyMap<string, BufferEntry>;
/** `null` = delete the baseline op on save. */
export type Overlay = ReadonlyMap<string, BufferEntry | null>;

export function baselineFromRows(rows: readonly OverrideDto[]): Map<string, BufferEntry> {
  const map = new Map<string, BufferEntry>();
  for (const row of rows) {
    const item = {
      op: row.op,
      tableName: row.tableName,
      ...(row.columnName === null ? {} : { columnName: row.columnName }),
      value: row.value,
    } as RemapOverride;
    map.set(overrideKey(item), {
      item,
      ...(row.status === 'disabled' ? { status: 'disabled' as const } : {}),
    });
  }
  return map;
}

/** Stage an edit; entries equal to their baseline collapse back out. */
export function stageEntry(baseline: Baseline, overlay: Overlay, entry: BufferEntry): Map<string, BufferEntry | null> {
  const key = overrideKey(entry.item);
  const next = new Map(overlay);
  if (entriesEqual(baseline.get(key) ?? null, entry)) next.delete(key);
  else next.set(key, entry);
  return next;
}

/** Remove the op for `key` entirely (deletes a baseline row on save). */
export function dropEntry(baseline: Baseline, overlay: Overlay, key: string): Map<string, BufferEntry | null> {
  const next = new Map(overlay);
  if (baseline.has(key)) next.set(key, null);
  else next.delete(key);
  return next;
}

/** Undo the local edit for `key` (baseline row, if any, is kept). */
export function revertEntry(overlay: Overlay, key: string): Map<string, BufferEntry | null> {
  const next = new Map(overlay);
  next.delete(key);
  return next;
}

/** Effective entry for a target: overlay wins, `null` means removed. */
export function effectiveEntry(baseline: Baseline, overlay: Overlay, key: string): BufferEntry | null {
  if (overlay.has(key)) return overlay.get(key) ?? null;
  return baseline.get(key) ?? null;
}

export interface RemapChange {
  key: string;
  kind: 'add' | 'edit' | 'remove';
  next: BufferEntry | null;
  previous: BufferEntry | null;
}

/** The diff the diff-bar renders; stale overlay entries are filtered out. */
export function bufferChanges(baseline: Baseline, overlay: Overlay): RemapChange[] {
  const changes: RemapChange[] = [];
  for (const [key, next] of overlay) {
    const previous = baseline.get(key) ?? null;
    if (entriesEqual(previous, next)) continue;
    if (previous === null && next === null) continue;
    changes.push({
      key,
      kind: previous === null ? 'add' : next === null ? 'remove' : 'edit',
      next,
      previous,
    });
  }
  return changes.sort((a, b) => (a.key < b.key ? -1 : 1));
}

/**
 * The FULL document for `PUT /connections/:id/overrides` — baseline with the
 * overlay applied, deterministically ordered. `columnName` is present only
 * for column-level ops (table-level ops with a column are a server 422).
 */
export function buildPutDocument(baseline: Baseline, overlay: Overlay): OverridesPutDocument {
  const effective = new Map(baseline);
  for (const [key, entry] of overlay) {
    if (entry === null) effective.delete(key);
    else effective.set(key, entry);
  }
  const keys = [...effective.keys()].sort();
  return {
    overrides: keys.map((key) => {
      const { item, status } = effective.get(key) as BufferEntry;
      return {
        op: item.op,
        tableName: item.tableName,
        ...(COLUMN_OPS.has(item.op) ? { columnName: (item as { columnName: string }).columnName } : {}),
        value: item.value as Record<string, unknown>,
        ...(status === 'disabled' ? { status } : {}),
      };
    }),
  };
}
