// SPDX-License-Identifier: MIT
/**
 * WHERE A TABLE NAMES A ROW OF ANOTHER BY ITS NUMBER.
 *
 * A column marked `tableRef` holds a table's stored name; which row of it is
 * meant stands in the column beside it. Nothing in a manifest ties the two:
 * the names do, and every published add-on follows them.
 *
 *   source_table + source_row        record_table + record_key
 *   for_table    + for_record        table_ref    + row_key
 *
 * A `tableRef` column with no such neighbour names a table and no row.
 */

const ENDS = ['row', 'key', 'record'] as const;

/** The column that says which row of the table `tableColumn` names, among a table's columns; undefined when it names no row. */
export function namedRowColumn(tableColumn: string, has: (column: string) => boolean): string | undefined {
  const stem = tableColumn === 'table_ref' ? 'row' : tableColumn.endsWith('_table') ? tableColumn.slice(0, -'_table'.length) : undefined;
  if (stem === undefined) return undefined;
  return ENDS.map((end) => `${stem}_${end}`).find(has);
}
