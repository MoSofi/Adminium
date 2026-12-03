// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A set of columns the installed version kept unique together and the new
 * version no longer declares comes off the app's own table on an update
 * (`drop-unique`): only a set the installed manifest declared and the table
 * still keeps, never the operator's own rule, a column's `unique`, the key,
 * an adopted table or one shared under a shape. On MySQL, a linked column the
 * set was the only index for is indexed first.
 */
import { describe, expect, it } from 'vitest';

import { planInstall, type Manifest, type PlanContext, type SchemaModelView } from '../src/index.js';

const shop = (version: string, unique?: string[][], over: Record<string, unknown> = {}) =>
  ({
    kind: 'app',
    key: 'shop',
    version,
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }] },
        { ref: 'variants', columns: [{ ref: 'id', type: 'int', role: 'pk' }] },
        {
          ref: 'order_lines',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'order_id', type: 'fk', references: 'orders' },
            { ref: 'variant_id', type: 'fk', references: 'variants' },
            { ref: 'sku', type: 'text', maxLength: 40, nullable: true },
            { ref: 'words', type: 'text', maxLength: 200, nullable: true },
          ],
          ...(unique === undefined ? {} : { unique }),
          ...over,
        },
      ],
    },
  }) as unknown as Manifest;

const records = {
  orders: { table: 'shop_orders', owned: true, state: 'created' },
  variants: { table: 'shop_variants', owned: true, state: 'created' },
  order_lines: { table: 'shop_order_lines', owned: true, state: 'created' },
};
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ prefix: 'shop_', records, others: [], dialect: 'postgres', ...over });
const key = (ref: string) => ({ ref, isPrimaryKey: true, logicalType: 'integer', isIdentity: true, nullable: false });
const live = (lines: { uniques?: string[][]; indexSets?: string[][]; linksTo?: boolean } = {}): SchemaModelView => ({
  tables: [
    { ref: 'shop_orders', columns: [key('id')], uniques: [], indexSets: [['id']] },
    { ref: 'shop_variants', columns: [key('id')], uniques: [], indexSets: [['id']] },
    {
      ref: 'shop_order_lines',
      columns: [
        key('id'),
        { ref: 'order_id', logicalType: 'integer', nullable: false, ...(lines.linksTo === false ? {} : { linksTo: 'shop_orders' }) },
        { ref: 'variant_id', logicalType: 'integer', nullable: false, ...(lines.linksTo === false ? {} : { linksTo: 'shop_variants' }) },
        { ref: 'sku', logicalType: 'varchar', maxLength: 40, nullable: true },
        { ref: 'words', logicalType: 'varchar', maxLength: 200, nullable: true },
      ],
      ...(lines.uniques === undefined ? {} : { uniques: lines.uniques }),
      indexSets: lines.indexSets ?? [['id'], ['order_id', 'variant_id'], ['variant_id']],
    },
  ],
});
const lineEdits = (manifest: Manifest, model: SchemaModelView, over: Partial<PlanContext> = {}) =>
  planInstall(manifest, model, ctx(over)).tables?.find((t) => t.ref === 'order_lines')?.edits;

const before = shop('0.2.8', [['order_id', 'variant_id']]);
const after = shop('0.2.9');

describe('an update dropping a unique set the installed version declared', () => {
  it('takes the set off the table that still keeps it', () => {
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }), { installed: before })).toEqual([
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
  });

  it('finds the set whatever order the database names its columns in', () => {
    expect(lineEdits(after, live({ uniques: [['variant_id', 'order_id']] }), { installed: before })).toEqual([
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
  });

  it('takes nothing off without the installed version, or with the rules unread', () => {
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }))).toEqual([]);
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }), { installed: null })).toEqual([]);
    expect(lineEdits(after, live(), { installed: before })).toEqual([]);
  });

  it('takes nothing off a set the new version still declares', () => {
    expect(lineEdits(before, live({ uniques: [['order_id', 'variant_id']] }), { installed: before })).toEqual([]);
    // …in the other order too.
    expect(lineEdits(shop('0.2.9', [['variant_id', 'order_id']]), live({ uniques: [['order_id', 'variant_id']] }), { installed: before })).toEqual([]);
  });

  it('never takes off the operator\'s own rule, nor one the table no longer keeps', () => {
    // A rule over (order_id, sku) the operator made: the installed version never declared it.
    expect(lineEdits(after, live({ uniques: [['order_id', 'sku'], ['order_id', 'variant_id']] }), { installed: before })).toEqual([
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
    expect(lineEdits(after, live({ uniques: [['order_id', 'sku']] }), { installed: before })).toEqual([]);
  });

  it('never takes off a set a column of the new version is unique with, nor the key', () => {
    // The set (order_id, sku) made a column's own rule: a number per order, say.
    const numbered = shop('0.2.9', undefined);
    const tables = (numbered.requiredSchema!.tables as unknown as { ref: string; columns: Record<string, unknown>[] }[]);
    const lines = tables.find((t) => t.ref === 'order_lines')!;
    lines.columns = lines.columns.map((c) => (c.ref === 'sku' ? { ...c, type: 'int', rules: { sequence: { gapless: true, scope: 'order_id' } } } : c));
    const was = shop('0.2.8', [['order_id', 'sku']]);
    expect(lineEdits(numbered, live({ uniques: [['order_id', 'sku']] }), { installed: was })).toEqual([]);
  });

  it('works across a version never installed: what counts is the one installed here', () => {
    // 0.2.8 installed; 0.2.9 dropped the set and 0.3.0 still leaves it out.
    expect(lineEdits(shop('0.3.0'), live({ uniques: [['order_id', 'variant_id']] }), { installed: before })).toEqual([
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
    // 0.2.9 dropped it, 0.3.0 declares it again: from 0.2.8 straight to 0.3.0 nothing changes.
    expect(lineEdits(shop('0.3.0', [['order_id', 'variant_id']]), live({ uniques: [['order_id', 'variant_id']] }), { installed: before })).toEqual([]);
  });

  it('is never re-added by the next update, once gone', () => {
    // The update after: 0.2.9 installed, the table without the set.
    expect(lineEdits(shop('0.3.0'), live({ uniques: [] }), { installed: after })).toEqual([]);
  });

  it('leaves a table found here and used as it is (no record, or a different prefix) as it is', () => {
    const found = live({ uniques: [['order_id', 'variant_id']] });
    // "Use the existing tables": the app's names here, but no record of the app making them.
    const reused = { orders: { action: 'reuse' as const }, variants: { action: 'reuse' as const }, order_lines: { action: 'reuse' as const } };
    const plan = planInstall(after, found, ctx({ installed: before, records: {}, choices: reused })).tables?.find((t) => t.ref === 'order_lines');
    expect(plan).toMatchObject({ class: 'taken', action: 'reuse' });
    expect(plan?.edits).toEqual([]);
    // A different prefix naming a table someone made by hand: its record is not the app's.
    const other: SchemaModelView = { tables: found.tables.map((table) => ({ ...table, ref: table.ref.replace(/^shop_/, 'old_'), columns: table.columns.map((c) => ('linksTo' in c && typeof c.linksTo === 'string' ? { ...c, linksTo: c.linksTo.replace(/^shop_/, 'old_') } : c)) })) };
    const prefixed = planInstall(after, other, ctx({ installed: before, altPrefix: 'old_', choices: reused })).tables?.find((t) => t.ref === 'order_lines');
    expect(prefixed).toMatchObject({ class: 'taken', action: 'reuse' });
    expect(prefixed?.edits).toEqual([]);
  });

  it('leaves an adopted table and a table shared under a shape as they are', () => {
    const adopted = { ...records, order_lines: { ...records.order_lines, owned: false, state: 'adopted' } };
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }), { installed: before, records: adopted })).toEqual([]);
    const shaped = shop('0.2.9', undefined, { shape: 'lines@1' });
    const shapedBefore = shop('0.2.8', [['order_id', 'variant_id']], { shape: 'lines@1' });
    expect(lineEdits(shaped, live({ uniques: [['order_id', 'variant_id']] }), { installed: shapedBefore })).toEqual([]);
  });
});

describe('on MySQL', () => {
  it('first indexes a linked column the set was the only index leading with', () => {
    // MySQL made no index of its own for order_id: the set leads with it. variant_id has its own.
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }), { installed: before, dialect: 'mysql' })).toEqual([
      { kind: 'add-index', column: 'order_id', name: 'ix_shop_order_lines_order_id' },
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
  });

  it('adds no index where another already leads with the column', () => {
    const indexSets = [['id'], ['order_id', 'variant_id'], ['variant_id'], ['order_id', 'sku']];
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']], indexSets }), { installed: before, dialect: 'mysql' })).toEqual([
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
  });

  it('adds no index for a column no foreign key keeps', () => {
    expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']], linksTo: false }), { installed: before, dialect: 'mysql' })).toEqual([
      { kind: 'add-index', column: 'order_id', name: 'ix_shop_order_lines_order_id' },
      { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
    ]);
    const plain = { ...live({ uniques: [['order_id', 'variant_id']] }) };
    const lines = plain.tables[2]!;
    const unlinked = { ...plain, tables: [plain.tables[0]!, plain.tables[1]!, { ...lines, columns: lines.columns.map((c) => (c.ref === 'order_id' ? { ...c, linksTo: null } : c)) }] };
    expect(lineEdits(after, unlinked, { installed: before, dialect: 'mysql' })).toEqual([{ kind: 'drop-unique', column: 'variant_id', with: ['order_id'] }]);
  });

  it('adds no index on Postgres or SQLite, where a foreign key needs none', () => {
    for (const dialect of ['postgres', 'sqlite'] as const) {
      expect(lineEdits(after, live({ uniques: [['order_id', 'variant_id']] }), { installed: before, dialect })).toEqual([
        { kind: 'drop-unique', column: 'variant_id', with: ['order_id'] },
      ]);
    }
  });
});
