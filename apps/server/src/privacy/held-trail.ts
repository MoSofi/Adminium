// SPDX-License-Identifier: MIT
/**
 * WHAT HAPPENED TO WHAT A PERSON HOLDS: the add-on's rows that hang off a card,
 * a pass or a membership of theirs (its visits, its money in and out, what it
 * was used for), for their download.
 *
 * WHICH TABLES. The add-on's own that link to a table with `holders`, or to
 * one that does, three links deep. Not a table with holders of its own (its
 * rows say themselves whose they are) and not the add-on's outbox (its mail is
 * found by the address it went to).
 *
 * WHAT OF A ROW. As of the held row itself (`held-tables.ts`), and a row can
 * bring in somebody else that way too: points given to a friend link both. So
 * while the held row, or another link of this one, names somebody else, every
 * word on it is left out, and so is the link to that person's row. Also left
 * out: JSON (what a till sent, kept for the machine), a code typed to find the
 * card, a keyed hash, and any address that is not theirs.
 *
 * An erasure leaves these rows: once the held row names nobody, nothing on
 * them says whose they were.
 */
import type { Holders, KeptByLawReason } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { isWordless, keptBack, type DeclaredColumn } from './held-columns.js';
import { addFound } from './meta-sources.js';
import { exported } from './reading.js';
import type { FoundSource } from './types.js';
import { isAddress } from './values.js';

/** How many links away from the held row a table may be. */
const DEPTH = 3;
/** How many keys one `in` list carries. */
const CHUNK = 500;

/** A table of an add-on's, as its manifest and its database have it. */
export interface TrailCandidate {
  ref: string;
  table: ResolvedTable;
  columns: readonly DeclaredColumn[];
  /** Has holders of its own, or is the outbox: never part of a trail. */
  apart: boolean;
  law: KeptByLawReason | null;
}

/** The add-on's mail about a row: its address goes when the row's does. */
export interface HeldMail {
  table: ResolvedTable;
  link: string;
  to: string;
  status: string;
  error: string | undefined;
  skipReason: string | undefined;
}

/** A table of an add-on's that says who holds a row of it (`holders`). */
export interface HolderTable {
  addOn: string;
  ref: string;
  table: ResolvedTable;
  holders: Holders;
  columns: readonly DeclaredColumn[];
  mail: HeldMail[];
  /** Every table of the add-on's there is: what happened to a row hangs off it on some of them. */
  all: readonly TrailCandidate[];
}

/** The rows of one table with holders that are the person's: their keys, and those with somebody else on them. */
export interface HeldKeys {
  /** By the row's key as text. */
  keys: Map<string, unknown>;
  shared: Set<string>;
}

/** A keyed hash, as `customerKey` writes one. */
const HASH = /^[0-9a-f]{64}$/;
/** Something that reads like an address, wherever it stands in a value. */
const ADDRESS = /[^\s@<>"']+@[^\s@<>"']+/;

function trailColumns(one: TrailCandidate, row: Row, someoneElse: boolean, strangers: ReadonlySet<string>, address: string): Set<string> {
  const out = new Set<string>();
  // What was typed to look a card up is the card's code, though no rule says so of the column.
  const typed = new Set(one.columns.map((column) => (column.rules?.['lookup'] as { from?: unknown } | undefined)?.from));
  for (const column of one.columns) {
    if (keptBack(column) || typed.has(column.ref) || strangers.has(column.ref) || column.type === 'json') continue;
    if (!isWordless(column)) {
      if (someoneElse && column.rules?.['codeLast4'] === undefined) continue;
      if (column.rules?.['plainText'] !== undefined || column.rules?.['personal'] === true || one.table.columns.get(column.ref)?.masked === true) continue;
      const value = row[column.ref];
      if (typeof value === 'string' && (HASH.test(value) || (ADDRESS.test(value) && !isAddress(value, address)))) continue;
    }
    out.add(column.ref);
  }
  return out;
}

/**
 * The rows that hang off what a person holds on one add-on's tables, a source
 * per table. `held` is keyed by the table's name in the manifest. `seen` is
 * told of every row, for the read log.
 */
export async function findTrail(
  db: Kysely<SourceDatabase>,
  tables: readonly TrailCandidate[],
  held: ReadonlyMap<string, HeldKeys>,
  address: string,
  sourceOf: (one: TrailCandidate) => FoundSource,
  seen: (one: TrailCandidate, key: string, row: Row) => void,
): Promise<FoundSource[]> {
  const holding = new Set(tables.filter((one) => one.apart).map((one) => one.ref));
  const sources = new Map<string, FoundSource>();
  const taken = new Map<string, Set<string>>();
  let front = new Map(held);
  for (let step = 0; step < DEPTH && front.size > 0; step += 1) {
    const next = new Map<string, HeldKeys>();
    for (const one of tables) {
      if (one.apart || one.table.primaryKey.length === 0) continue;
      const links = one.columns.filter((column) => typeof column.references === 'string' && one.table.columns.has(column.ref));
      for (const link of links) {
        const parents = front.get(link.references!);
        if (parents === undefined || parents.keys.size === 0) continue;
        const values = [...parents.keys.values()];
        for (let at = 0; at < values.length; at += CHUNK) {
          const part = values.slice(at, at + CHUNK);
          const rows = (await db.selectFrom(one.table.id as never).selectAll().where(sql.ref(link.ref), 'in', part as never).orderBy(sql.ref(one.table.primaryKey[0]!) as never).execute()) as Row[];
          for (const row of rows) {
            const key = rowKeyOf(one.table, row);
            const known = taken.get(one.ref) ?? new Set<string>();
            taken.set(one.ref, known);
            if (known.has(key)) continue;
            known.add(key);
            // Another card or member this row names, that is not theirs.
            const strangers = new Set(links.filter((other) => holding.has(other.references!) && row[other.ref] !== null && row[other.ref] !== undefined && held.get(other.references!)?.keys.has(String(row[other.ref])) !== true).map((other) => other.ref));
            const someoneElse = strangers.size > 0 || parents.shared.has(String(row[link.ref]));
            const source = sources.get(one.ref) ?? sourceOf(one);
            sources.set(one.ref, source);
            addFound(source, key, () => exported(one.table, row, trailColumns(one, row, someoneElse, strangers, address)));
            seen(one, key, row);
            if (one.table.primaryKey.length !== 1) continue;
            const mine = next.get(one.ref) ?? { keys: new Map<string, unknown>(), shared: new Set<string>() };
            next.set(one.ref, mine);
            const own = row[one.table.primaryKey[0]!];
            mine.keys.set(String(own), own);
            if (someoneElse) mine.shared.add(String(own));
          }
        }
      }
    }
    front = next;
  }
  return [...sources.values()];
}
