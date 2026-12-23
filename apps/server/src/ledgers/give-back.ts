// SPDX-License-Identifier: MIT
/**
 * WHAT AN APP'S ROWS STILL HOLD, GIVEN BACK BEFORE THEY GO.
 *
 * A row that is dropped with its table can let go of nothing any more: no
 * move of it comes, and the clock (`states/timed-moves.ts`) finds no row to
 * give a hold back for. The stock kept for an order nobody has would stay
 * kept. So before an uninstall drops the tables, every round of theirs that
 * is only held is given back, by the same write the clock uses: the add-on's
 * own code is asked, and its receipt written.
 *
 * What was taken for good stays taken: the app's sales were real.
 */
import { connectionTenantConfig, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { receiptsOfSource, roundOf, type Receipt } from '../crud/ledger-receipts.js';
import type { PostedOutcome } from '../crud/ledger-write.js';
import type { Row } from '../crud/mask.js';
import type { RecordWriteService, WriteContext } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { isConnectionWideError } from '../errors.js';
import type { LedgerRuntime } from './registry.js';

const CONTEXT: WriteContext = { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'Uninstall' }, request: null };

export interface GiveBackDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  ledgers: LedgerRuntime;
  writes: RecordWriteService;
  /** Told as any posting is. */
  released?: ((input: { connectionId: string; view: SnapshotView; table: ResolvedTable; row: Row; postings: readonly PostedOutcome[] }) => Promise<unknown> | unknown) | undefined;
  warn: (fields: Record<string, unknown>, message: string) => void;
}

/**
 * Gives back what the rows of these tables (`shop:orders`) still hold. Never
 * throws and never stops the uninstall: a round that could not be given back
 * is said in the log, and stays held in the add-on for somebody to release.
 */
export async function giveBackHeld(deps: GiveBackDeps, connectionId: string, refs: readonly string[]): Promise<{ given: number; left: number }> {
  const out = { given: 0, left: 0 };
  try {
    const view = await deps.viewFor(connectionId);
    await deps.ledgers.refresh?.();
    const holding = view === null || refs.length === 0 ? [] : (deps.ledgers.holdingLedgers?.(view) ?? []);
    if (view === null || holding.length === 0) return out;
    const { db, dialect } = await deps.manager.data(connectionId);
    const timezone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
    for (const ledger of holding) {
      // A hold nothing took or gave back, and whatever is kept until a time.
      const later = db
        .selectFrom(`${ledger.receipts.id} as later` as never)
        .select(sql`1`.as('n'))
        .where(sql<boolean>`${sql.join(['source_table', 'source_row', 'source_line', 'posting', 'round'].map((name) => sql`${sql.ref(`later.${name}`)} = ${sql.ref(`held.${name}`)}`), sql` and `)}`)
        .where(sql.ref('later.phase'), 'in', ['post', 'reverse']);
      const rows = (await db
        .selectFrom(`${ledger.receipts.id} as held` as never)
        .select([sql.ref('held.source_table').as('source_table'), sql.ref('held.source_row').as('source_row'), sql.ref('held.posting').as('posting')])
        .distinct()
        .where(sql.ref('held.source_table'), 'in', refs as never)
        .where((eb) => eb.or([eb(sql.ref('held.held_until'), 'is not', null), eb.and([eb(sql.ref('held.phase'), '=', 'reserve'), eb.not(eb.exists(later))])]))
        .execute()) as { source_table: string; source_row: string; posting: string }[];
      for (const { source_table: ref, source_row: key, posting } of rows) {
        try {
          const tableId = deps.ledgers.tableOfRef?.(connectionId, ref) ?? null;
          if (tableId === null) throw new Error('its table is not there');
          const table = view.table(tableId);
          const parts = table.primaryKey.length === 1 ? [key] : key.split('/');
          const pk: Row = Object.fromEntries(table.primaryKey.map((name, index) => [name, normalizeWriteValue(table.columns.get(name)!, parts[index] ?? '')]));
          const receipts = (await receiptsOfSource(db, ledger, { table: ref, row: key })).filter((receipt) => receipt.posting === posting);
          const open = openOf(receipts);
          const timed = open.filter((receipt) => receipt.heldUntil !== null);
          // Lines of one row part of which was taken for good: only what is kept until a time can be named apart from it.
          const whole = open.every((receipt) => receipt.phase === 'reserve' || receipt.heldUntil !== null);
          if (!whole && timed.length === 0) {
            out.left += 1;
            deps.warn({ connectionId, ledger: ledger.id, source: ref, row: key, posting }, 'an uninstall could not give back what a row held: part of the row was taken for good');
            continue;
          }
          const posted = await deps.writes.post({
            target: { connectionId, view, table, db, dialect, timezone },
            pk,
            posting,
            phase: 'reverse',
            ...(whole ? {} : { kept: timed.map((receipt) => receipt.id) }),
            context: CONTEXT,
            announce: async (row, postings) => {
              await deps.released?.({ connectionId, view, table, row, postings });
            },
          });
          if (posted.length > 0) out.given += 1;
          else if (openOf((await receiptsOfSource(db, ledger, { table: ref, row: key })).filter((receipt) => receipt.posting === posting)).length > 0) throw new Error('its rule cannot be asked');
        } catch (error) {
          if (isConnectionWideError(error)) throw error;
          out.left += 1;
          deps.warn({ err: error, connectionId, ledger: ledger.id, source: ref, row: key, posting }, 'an uninstall could not give back what a row held; it stays held in the add-on');
        }
      }
    }
  } catch (error) {
    deps.warn({ err: error, connectionId, tables: refs }, 'an uninstall could not look for what the rows of its tables still held');
  }
  return out;
}

/** The receipt each open round stands on now: its taking when there is one, else its hold. */
function openOf(receipts: readonly Receipt[]): Receipt[] {
  const lines = new Map(receipts.map((receipt) => [`${receipt.lineTable} ${receipt.sourceLine}`, receipt] as const));
  return [...lines.values()].flatMap((line) => {
    const round = roundOf(receipts, line.posting, line.sourceLine, line.lineTable);
    const standing = round.posted ?? round.reserved;
    return standing === null ? [] : [standing];
  });
}
