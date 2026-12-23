// SPDX-License-Identifier: MIT
/**
 * WHO HEARS WHAT AN ADD-ON'S ROW SAYS (`hears` on a posting, `tells` on the
 * ledger's action), read from the rules as they are stored here and the
 * add-ons as they are installed now.
 *
 * Nothing here reads a row. A rule whose add-on is gone, or not connected to
 * the app, hears nothing; a column the installed version does not tell is
 * left out and the others still come, so an app that is ahead of the add-on
 * keeps working and fills up once the add-on is updated. That is why a fault
 * in `hears` never stops the posting itself.
 */
import type { Tells } from '@adminium/manifest';

import type { EffectiveTable } from '../connections/effective-schema.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { LedgerRuntime, ResolvedLedger } from '../ledgers/registry.js';
import { hearsMisfits } from './rules.js';

type StoredPosting = NonNullable<EffectiveTable['postings']>[number];

/** One rule that hears: the row it writes, the add-on's table that tells, and the pairs of columns that are there on both sides. */
export interface Hearing {
  table: ResolvedTable;
  posting: StoredPosting;
  /** The view its table was read from. */
  view: SnapshotView;
  /** The column of the hearing row that keeps the receipt its round began with. */
  receipt: string;
  ledger: ResolvedLedger;
  tells: Tells;
  told: ResolvedTable;
  /** Column of the hearing row → column of the row that tells. */
  pairs: readonly (readonly [string, string])[];
  /** What it hears and the add-on does not tell, by the rule's own names. */
  missing: readonly string[];
}

/** The model's rules that hear anything: a model is never changed in place, so they are looked for once. */
const RULES = new WeakMap<object, { table: string; posting: StoredPosting }[]>();
function rulesOf(view: SnapshotView): { table: string; posting: StoredPosting }[] {
  let found = RULES.get(view.model);
  if (found === undefined) {
    found = view.model.tables.flatMap((table) => (table.postings ?? []).flatMap((posting) => (posting.hears === undefined ? [] : [{ table: table.id, posting }])));
    RULES.set(view.model, found);
  }
  return found;
}

/** One rule as it can be heard now, or null: its add-on is not here for it, or tells nothing of its rows. */
export function hearingOf(ledgers: LedgerRuntime, view: SnapshotView, table: ResolvedTable, posting: StoredPosting): Hearing | null {
  if (posting.hears === undefined || posting.receipt === undefined || !table.columns.has(posting.receipt)) return null;
  const state = ledgers.resolve(view, table, posting);
  // Switched off, or unable to answer for the moment, it still tells what its rows say; an add-on that is not here has none.
  if (!('ledger' in state) || state.ledger === undefined || !('action' in state) || state.action === undefined) return null;
  const { ledger } = state;
  const tells = state.action.tells;
  const told = tells === undefined ? null : ledger.table(tells.table);
  if (tells === undefined || told === null || !told.columns.has('receipt_id')) return null;
  if (tells.only !== undefined && !told.columns.has(tells.only.column)) return null;
  const manifest = ledgers.manifestOf(view.connectionId, ledger.addOn);
  if (manifest === null || table.table === undefined) return null;
  const all = Object.entries(posting.hears);
  // By kind alone: a value the column's own list does not take is refused by the save, and the owner is told.
  const misfits = new Set(hearsMisfits(posting, table.table, manifest, state.action, undefined, false).map((one) => one.column));
  // A secret or personal data of the add-on, whoever marked it so since the manifest was read, is told to nobody.
  const open = (name: string): boolean => {
    const column = told.columns.get(name);
    return column !== undefined && !column.secret && !column.masked;
  };
  const pairs = all.filter(([column, from]) => !misfits.has(column) && open(from) && table.columns.has(column));
  return { view, table, posting, receipt: posting.receipt, ledger, tells, told, pairs, missing: all.filter((pair) => !pairs.includes(pair)).map(([column]) => column) };
}

/** Every rule of a database that hears an add-on now. */
export function hearingsIn(ledgers: LedgerRuntime, view: SnapshotView): Hearing[] {
  return rulesOf(view).flatMap(({ table, posting }) => {
    let at: ResolvedTable;
    try {
      at = view.table(table);
    } catch {
      return [];
    }
    const hearing = hearingOf(ledgers, view, at, posting);
    return hearing === null ? [] : [hearing];
  });
}

/** Whether a table's rows are told to somebody: their writes are then events, whoever made them. */
export const isTold = (ledgers: LedgerRuntime, view: SnapshotView, tableId: string): boolean => rulesOf(view).length > 0 && hearingsIn(ledgers, view).some((one) => one.told.id === tableId);
