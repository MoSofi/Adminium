// SPDX-License-Identifier: MIT
/**
 * WHAT A RULE DOES WHILE ITS ADD-ON IS SWITCHED OFF FOR THE APP.
 *
 * Of an add-on that lowers prices (offers, cards, packs, points), and only
 * while the owner has it switched off and left it connected: one that cannot
 * answer because something is wrong refuses, as ever. The add-on is asked
 * nothing, and each row the rule would hand over is one of three:
 *
 *  - `nothing` — the row names nothing of the add-on (a till's rule is on
 *    every line and means only the ones with a card): saved as if the add-on
 *    were not connected, with no receipt;
 *  - `waits` — the row has something of the add-on already, or is only moved
 *    on (an order made before, and paid now): it goes through and leaves a
 *    receipt marked as waiting, worked out once when the add-on is on again;
 *  - `new` — the row would put something new of the add-on on: a card to pay
 *    with, a card or a pack to make. Refused in a sentence.
 *
 * What was taken is always given back; that is not asked here.
 */
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedLedger } from '../ledgers/registry.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { DeclaredPosting, PostingPhaseName } from './ledger-points.js';
import type { Row } from './mask.js';

type Db = Kysely<SourceDatabase>;

export type PausedRow = 'nothing' | 'waits' | 'new';

export interface PausedInput {
  view: SnapshotView;
  posting: DeclaredPosting;
  phase: Exclude<PostingPhaseName, 'reverse'>;
  ledger: ResolvedLedger;
  /** The action works out an amount for the row: nobody can say it now. */
  decides: boolean;
  /** The rule records what an order used, and the order used something. */
  recordsUses: boolean;
  /** A round of the row is open: something was held for it before. */
  held: boolean;
  /** The save makes the row. */
  creating: boolean;
  line: { key: string; table: ResolvedTable; row: Row; parent: { table: ResolvedTable; row: Row } | null };
  refOf(table: ResolvedTable): string;
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** The columns a rule maps, each with the table its row is in. */
function mapped(input: Pick<PausedInput, 'posting' | 'line'>): { table: ResolvedTable; column: string; value: unknown }[] {
  const { line } = input;
  return Object.values(input.posting.map as Record<string, unknown>).flatMap((entry) => {
    if (typeof entry === 'string') return [{ table: line.table, column: entry, value: line.row[entry] }];
    const parent = (entry as { parent?: unknown } | null)?.parent;
    return typeof parent === 'string' && line.parent !== null ? [{ table: line.parent.table, column: parent, value: line.parent.row[parent] }] : [];
  });
}

/** Whether the ledger has a receipt of this row, as the row it was written for or as a line of it. */
async function hasReceipt(db: Db, ledger: ResolvedLedger, ref: string, key: string): Promise<boolean> {
  const found = await db
    .selectFrom(ledger.receipts.id as never)
    .select(sql<number>`1`.as('one'))
    .where(sql.ref('ledger'), '=', ledger.id as never)
    .where(sql.ref('phase'), '!=', 'reverse' as never)
    .where((eb) => eb.or([eb.and([eb(sql.ref('source_table'), '=', ref as never), eb(sql.ref('source_row'), '=', key as never)]), eb.and([eb(sql.ref('line_table'), '=', ref as never), eb(sql.ref('source_line'), '=', key as never)])]))
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

export async function pausedRow(db: Db, input: PausedInput): Promise<PausedRow> {
  const { posting, ledger, line, view } = input;
  if (input.recordsUses) return 'waits';
  const columns = mapped(input);
  const links = columns.filter((one) => one.table.table?.columns.find((column) => column.name === one.column)?.addOnLink?.addOn === ledger.addOn);
  // A rule on every row, of which only the ones that name a card are meant. (One that says itself which rows it is for means this one.)
  const unnamed = posting.only === undefined && links.length > 0 && links.every((link) => empty(link.value));
  if (unnamed && !input.held) return 'nothing';
  if (input.decides) return 'new';
  if (input.held || links.some((link) => !empty(link.value))) return 'waits';
  // It acts on a row the ledger knows (money back to the card that paid): what was begun there goes on — and nothing was, where that row could have posted there and did not.
  let unbegun = false;
  for (const one of columns) {
    if (empty(one.value)) continue;
    const link = view.model.relations.find((relation) => relation.through === null && relation.from.tableId === one.table.id && relation.from.columns.length === 1 && relation.from.columns[0] === one.column);
    if (link === undefined) continue;
    let table: ResolvedTable;
    try {
      table = view.table(link.to.tableId);
    } catch {
      continue;
    }
    if (await hasReceipt(db, ledger, input.refOf(table), String(one.value))) return 'waits';
    if ((table.table?.postings ?? []).some((other) => other.into.addOn === ledger.addOn && other.into.ledger === ledger.id)) unbegun = true;
  }
  if (unbegun) return 'nothing';
  // It takes back what was made for this very row: nothing was, where the ledger has no receipt of it.
  if (Object.values(posting.map as Record<string, unknown>).some((entry) => (entry as { row?: unknown } | null)?.row === true)) {
    const key = line.key === '' ? line.table.primaryKey.map((column) => String(line.row[column])).join('/') : line.key;
    return (await hasReceipt(db, ledger, input.refOf(line.table), key)) ? 'waits' : 'nothing';
  }
  return input.phase === 'post' && !input.creating ? 'waits' : 'new';
}
