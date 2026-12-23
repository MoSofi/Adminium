// SPDX-License-Identifier: MIT
/**
 * A row the payment code writes for a sample row (a rehearsal's payment, its
 * refund), entered as sample data beside it. In a file of its own: the
 * recording and the refunds both use it.
 */
import type { PayableRef } from '@adminium/meta';

import { listMadeRow, type SampleList } from '../apps/sample-ledger.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { WriteTarget } from '../crud/write-context.js';
import { pkOfRowKey } from './payables.js';
import type { RecordDeps } from './record-deps.js';

/** A row the engine wrote for a sample row, entered beside it as the same rehearsal's. The row stands whether or not it could be. */
export async function enterOf(deps: Pick<RecordDeps, 'meta' | 'sources'> & { log?: RecordDeps['log'] | undefined; now?: RecordDeps['now'] | undefined }, at: { target: WriteTarget; table: ResolvedTable }, pk: Row, lists: readonly SampleList[], of: PayableRef): Promise<void> {
  try {
    const parent = of.connectionId === null || of.tableName === null ? null : await deps.sources.table(of.connectionId, of.tableName);
    const key = parent === null ? null : pkOfRowKey(parent.table, of.rowKey);
    await listMadeRow(deps.meta, { ...at.target, table: at.table }, pk, lists, (deps.now ?? Date.now)(), parent === null || key === null ? [] : [{ table: parent.table, pk: key }]);
  } catch (error) {
    deps.log?.warn({ table: at.table.id, err: error }, 'a row written for a sample row could not be entered as sample data');
  }
}
