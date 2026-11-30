// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `dropUniques` — a rule that no two rows hold the same values in several
 * columns together, taken off an existing table by the name the database
 * keeps it under: a constraint or a unique index over exactly those columns,
 * never one the table lacks, never the key, never one the same edit adds.
 */
import { describe, expect, it } from 'vitest';

import { isReservedWord, schemaEditSchema, validateSchemaEdit, type EditValidationContext, type SchemaEdit } from '../src/index.js';

const index = (name: string, columns: string[], over: Record<string, unknown> = {}) => ({ name, columns, expression: null, unique: true, primary: false, method: null, partial: false, ...over });
const table = {
  id: 'public.lines',
  schema: 'public',
  name: 'lines',
  kind: 'table' as const,
  system: false,
  columns: [
    { name: 'order_id', isPrimaryKey: true, logicalType: 'integer', maxLength: null } as never,
    { name: 'variant_id', isPrimaryKey: true, logicalType: 'integer', maxLength: null } as never,
    { name: 'sku', isPrimaryKey: false, logicalType: 'varchar', maxLength: 40 } as never,
  ],
  primaryKey: ['order_id', 'variant_id'],
  uniques: [{ name: 'uq_lines_order_id_sku', columns: ['order_id', 'sku'] }],
  indexes: [
    index('lines_pkey', ['order_id', 'variant_id'], { primary: true }),
    index('uq_lines_order_id_sku', ['order_id', 'sku']),
    index('ux_lines_variant_id_sku', ['variant_id', 'sku']),
  ],
};
const ctx = (over: Partial<EditValidationContext> = {}): EditValidationContext => ({
  dialect: 'postgres',
  maxIdentifierLength: 63,
  actual: [table as never],
  metaSharesDatabase: false,
  isReserved: isReservedWord,
  ...over,
});
const edit = (over: Partial<SchemaEdit> = {}): SchemaEdit => ({
  baseSnapshotId: 'snap_1',
  renames: { tables: [], columns: [] },
  upsertTables: [],
  addColumns: [],
  alterColumns: [],
  dropTables: [],
  ...over,
});
const codes = (e: SchemaEdit) => validateSchemaEdit(e, ctx()).map((i) => i.code);

describe('dropUniques', () => {
  it('takes a constraint or a unique index off by its name, the columns named in any order', () => {
    expect(codes(edit({ dropUniques: [{ table: 'public.lines', columns: ['order_id', 'sku'], name: 'uq_lines_order_id_sku' }] }))).toEqual([]);
    expect(codes(edit({ dropUniques: [{ table: 'lines', columns: ['sku', 'variant_id'], name: 'ux_lines_variant_id_sku' }] }))).toEqual([]);
    // SQLite's own name for an inline rule parses.
    expect(schemaEditSchema.safeParse({ baseSnapshotId: 's', dropUniques: [{ table: 't', columns: ['a', 'b'], name: 'sqlite_autoindex_t_2' }] }).success).toBe(true);
  });

  it('refuses a rule the table does not keep, over other columns, the key, and one the edit adds back', () => {
    expect(codes(edit({ dropUniques: [{ table: 'public.lines', columns: ['order_id', 'sku'], name: 'uq_gone' }] }))).toEqual(['UNKNOWN_COLUMN']);
    expect(codes(edit({ dropUniques: [{ table: 'public.lines', columns: ['variant_id', 'sku'], name: 'uq_lines_order_id_sku' }] }))).toEqual(['UNKNOWN_COLUMN']);
    expect(codes(edit({ dropUniques: [{ table: 'public.lines', columns: ['order_id', 'variant_id'], name: 'lines_pkey' }] }))).toEqual(['UNKNOWN_COLUMN']);
    const back = edit({
      dropUniques: [{ table: 'public.lines', columns: ['order_id', 'sku'], name: 'uq_lines_order_id_sku' }],
      addUniques: [{ table: 'public.lines', columns: ['order_id', 'sku'], name: 'uq_lines_order_id_sku' }],
    });
    expect(codes(back)).toEqual(['DUPLICATE_COLUMN']);
    expect(codes(edit({ dropUniques: [{ table: 'public.gone', columns: ['a', 'b'], name: 'uq_x' }] }))).toEqual(['UNKNOWN_TABLE']);
  });

  it('refuses a unique that is the key itself', () => {
    const keyed = { ...table, uniques: [...table.uniques, { name: 'uq_key', columns: ['variant_id', 'order_id'] }] };
    const issues = validateSchemaEdit(edit({ dropUniques: [{ table: 'public.lines', columns: ['order_id', 'variant_id'], name: 'uq_key' }] }), ctx({ actual: [keyed as never] }));
    expect(issues.map((i) => i.code)).toEqual(['COLUMN_IN_USE']);
  });
});
