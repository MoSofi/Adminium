// SPDX-License-Identifier: MIT
/**
 * IS THIS POSTING LIVE? — asked on every write that reaches a posting's
 * point, answered from memory.
 *
 * A table's rule is declared once and stored. Whether it runs now turns on
 * things that change with no change of the model: is its add-on installed in
 * this database, connected to the app whose rule it is, switched on for it;
 * is its package there and its deciding code loaded; did the owner switch the
 * rule off. So the write path asks here, each time, and gets one of four
 * answers:
 *
 *  - `idle` — the rule reads as not there. Nothing is asked, nothing refused:
 *    the add-on is not installed here, or it is an app's rule and the add-on
 *    is not connected to that app.
 *  - `live` — the ledger, the action and the loaded code that decides.
 *  - `off` — the owner switched the rule off: no new round starts; one that
 *    is open is still given back (when the code can be asked).
 *  - `unavailable` — it should run and cannot be asked: the add-on is switched
 *    off for the app, is being updated, or its code did not load. Never
 *    skipped: what a save does then is the write path's to say. (`paused`
 *    beside it: an add-on that lowers prices, switched off by the owner.)
 *
 * Synchronous on purpose: it is asked inside a transaction, where nothing may
 * wait on a pool.
 */
import { checkerOf, type AddOnManifest, type Adjuster, type Checker, type Ledger, type LedgerAction } from '@adminium/manifest';

import { deciderGate, type DeciderGate, type InstalledDecider } from '../add-ons/decide.js';
import type { AddOnInstalls } from '../apps/table-ref.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { DeclaredPosting } from '../crud/ledger-points.js';
import { createProofTries, type ProofTries } from './proof-tries.js';
import { ledgersOf, storedAdjustIssue, storedPostingIssue } from './rules.js';

export type { LedgerAction };
export type WriteScope = Ledger['writes'][string];

/** A ledger of an installed add-on, with its tables as they are in this database. */
export interface ResolvedLedger {
  addOn: string;
  version: string;
  id: string;
  refusal: Ledger['refusal'];
  receipts: ResolvedTable;
  /** The add-on's one-row settings table, when it declares one. */
  settings: ResolvedTable | null;
  /** One of the add-on's own tables, by its short name. */
  table(ref: string): ResolvedTable | null;
  /** What its code may write, by the real table's id. */
  writes: ReadonlyMap<string, WriteScope>;
  /** The add-on's short name for one of its tables; the id itself for a table that is not its own. */
  refOf(tableId: string): string;
  /**
   * What the add-on declares its own columns to be, where an engine may not
   * say: SQLite keeps json as text and a decimal as a number. Read from the
   * manifest, a value is handed the same on every engine.
   */
  typesOf(tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>;
  /** The columns a dry run judges a capped total of the table by: each balance, and the switch that lifts its cap. */
  cappedBy(tableId: string): readonly string[];
}

export type PostingState =
  | { state: 'idle' }
  | { state: 'off' }
  | { state: 'live' | 'off'; ledger: ResolvedLedger; action: LedgerAction; decider: InstalledDecider }
  /** Switched off while the add-on cannot answer: nothing starts, and a round still open is given back unasked. */
  | { state: 'off'; ledger: ResolvedLedger; action: LedgerAction; decider: null }
  | {
      state: 'unavailable';
      cause: string;
      ledger?: ResolvedLedger;
      action?: LedgerAction;
      /** Not a fault: the owner switched an add-on that lowers prices off for the app, and what an app's rows do then is said in `crud/ledger-paused.ts`. */
      paused?: true;
    };

/** An installed add-on that answers a price question, with its own tables as they are in this database. */
export interface ResolvedAdjuster {
  addOn: string;
  version: string;
  /** What it reads to answer, and where it keeps codes, vouchers and what was applied (`addOn.adjuster`). */
  declared: Adjuster;
  /** The add-on's one-row settings table, when it declares one. */
  settings: ResolvedTable | null;
  /** One of the add-on's own tables, by its short name. */
  table(ref: string): ResolvedTable | null;
  /** The add-on's short name for one of its tables; the id itself for a table that is not its own. */
  refOf(tableId: string): string;
  /** What the add-on declares its own columns to be, where an engine may not say (see {@link ResolvedLedger.typesOf}). */
  typesOf(tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>;
}

/**
 * Whether a table's price rule runs now — the four answers a posting has:
 * `idle` (reads as not there), `off` (the owner switched it off: nothing is
 * asked and nothing refused), `live`, and `unavailable` (it should run and
 * nobody can be asked: money is then never taken at full price in silence).
 * And a fifth, `paused`: the owner switched the add-on off for the app and
 * left it connected. Nobody is asked, an order that has something of it keeps
 * it, and nothing new is put on (`crud/adjust/paused.ts`).
 */
export type AdjusterState = { state: 'idle' } | { state: 'off' } | { state: 'live'; adjuster: ResolvedAdjuster; decider: InstalledDecider } | { state: 'paused'; adjuster: ResolvedAdjuster } | { state: 'unavailable'; cause: string };

/** An installed add-on that answers whether a design may be ordered, with its own tables as they are in this database. */
export interface ResolvedChecker {
  addOn: string;
  version: string;
  /** Its designs table and keyed reads (`addOn.checker`). */
  declared: Checker;
  /** The add-on's table of designs: what a line's design link points at. */
  design: ResolvedTable;
  /** Each keyed read, in order, with its table as it is here and what it is keyed by (`design`, or an earlier read's id). */
  reads: { id: string; table: ResolvedTable; column: string; from: { read: string; column: string } }[];
  /** The add-on's one-row settings table, when it declares one. */
  settings: ResolvedTable | null;
  /** What the add-on declares its own columns to be, where an engine may not say (see {@link ResolvedLedger.typesOf}). */
  typesOf(tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>;
}

/**
 * Whether a line table's design rule runs now: `idle` (reads as not there:
 * the add-on is not installed here, or not connected to the app whose rule it
 * is), `live`, or `unavailable` (it should run and cannot be asked). There is
 * no switch to turn it off: a design no one checked is never ordered.
 */
export type CheckerState = { state: 'idle' } | { state: 'live'; checker: ResolvedChecker; decider: InstalledDecider } | { state: 'unavailable'; addOn: string; cause: string };

/** What a write asks of the add-ons its postings name. Absent on a server with no add-on runtime: a posting table then refuses every write. */
export interface LedgerRuntime {
  resolve(view: SnapshotView, table: ResolvedTable, posting: DeclaredPosting): PostingState;
  /** The loaded code that plans an add-on's rows, or null. */
  deciderFor(addOnKey: string): InstalledDecider | null;
  /** Whether the price rule of an order's table runs now, and the add-on that answers it. Absent on a runtime that answers no price. */
  adjuster?(view: SnapshotView, table: ResolvedTable): AdjusterState;
  /** Whether the design rule of an order line's table runs now, and the add-on that answers it. Absent on a runtime that checks no design. */
  checker?(view: SnapshotView, table: ResolvedTable): CheckerState;
  /** For a table an installed add-on keeps its discount codes in: the code column, and the words no code there may start with. Null for any other table. */
  reservedStarts?(view: SnapshotView, table: ResolvedTable): { column: string; words: readonly string[] } | null;
  /** The add-on's update gate: a save enters as a reader. */
  gate(addOnKey: string): DeciderGate;
  /** The version and status the store holds now, of the install the save's database uses: read inside a save before its first statement on an add-on's table. */
  versionNow(addOnKey: string, connectionId: string): Promise<{ version: string; status: string } | null>;
  /** Whether anything listens to changes of a table (an outbox, a rule): only then are a posting's rows announced. */
  watches(connectionId: string, tableId: string): Promise<boolean>;
  /** Reads what is installed again when it moved: asked before a save opens its transaction, never inside one. */
  refresh?(): Promise<void>;
  /** How a table is named in a receipt (`<maker>:<ref>`, or its id when nobody made it): a rename keeps the receipt pointing at it. */
  refOf(connectionId: string, tableId: string): string;
  /** The installed add-on's manifest, for what its tables link to. */
  manifestOf(connectionId: string, addOnKey: string): AddOnManifest | null;
  /**
   * A ledger's action as it can be asked right now, for a question that is no
   * posting (what is left of these rows): null when the add-on is not here,
   * not installed, without that ledger or action, or its code cannot be asked.
   */
  actionOf?(view: SnapshotView, addOnKey: string, ledgerId: string, actionId: string): { ledger: ResolvedLedger; action: LedgerAction; decider: InstalledDecider } | null;
  /**
   * The ledgers installed on a connection whose rounds may be kept until a
   * time (an action that holds, or decides): what the minute's job looks
   * through for holds whose time has passed.
   */
  holdingLedgers?(view: SnapshotView): ResolvedLedger[];
  /** Whether an add-on that lowers prices is connected to the app that made this table and switched off for it: what a link into it is refused for. */
  pausedFor?(view: SnapshotView, table: ResolvedTable, addOnKey: string): boolean;
  /** Every ledger of the add-ons installed here, whatever state they are in: whose receipts may wait for an answer. */
  ledgersHere?(view: SnapshotView): ResolvedLedger[];
  /** Whether an add-on is installed, attached to this app and switched on for it: what an app's own page may ask it about. */
  onFor?(connectionId: string, addOnKey: string, appKey: string): boolean;
  /** The table a stored name stands for here, or null when it is not there any more. */
  tableOfRef?(connectionId: string, tableRef: string): string | null;
  /** An installed add-on's ledger with its tables as they are here, whatever its code can answer; null when it or one of its tables is not there. */
  ledgerOf?(view: SnapshotView, addOnKey: string, ledgerId: string): ResolvedLedger | null;
  /** Whose rule a posting is: the app whose manifest stored it (`app` when it cannot be told which), or null for one the owner drew. */
  ownerOf?(view: SnapshotView, table: ResolvedTable, posting: DeclaredPosting): string | null;
  /** The wrong proofs counted, for each person asked about and each user (`proof-tries.ts`). */
  proofs?: ProofTries;
  /**
   * Has what waits in a ledger for its add-on's answer worked out now, for a
   * save that needs it first, and answers how many rows still hold that save
   * back (`work: false` only counts). Never asked with a lock held.
   */
  settle?(view: SnapshotView, ledger: ResolvedLedger, options: { work: boolean }): Promise<number>;
  /** Records a refusal an operator can act on (a plan that failed, a table that cannot be written): one audit row, after the save is gone. */
  refused?(event: LedgerRefusal): Promise<void>;
}

/** A save a ledger refused for a fault of the add-on or of the setup, as the audit log keeps it. */
export interface LedgerRefusal {
  connectionId: string;
  /** The table whose row was being saved. */
  table: string;
  reason: string;
  /** Which check a failed plan missed (`scope-table`, `threw`, …): told here and never to the person saving. */
  cause?: string;
  detail?: string;
  ledger?: string;
  posting?: string;
  /** The add-on's table that could not be written. */
  ledgerTable?: string;
  actor: { kind: string; id: string | null; label: string } | null;
}

export interface LedgerRuntimeDeps {
  /** What is installed, as it stands now (rebuilt, never patched). */
  installs: () => AddOnInstalls;
  /** The loaded deciding code of an add-on, or null: not loaded, not trusted, or its file is gone. */
  decider: (addOnKey: string) => InstalledDecider | null;
  /** The loaded code of an add-on that answers a price question, or null. */
  adjustDecider?: ((addOnKey: string) => InstalledDecider | null) | undefined;
  /** The loaded code of an add-on that answers whether a design may be ordered, or null. */
  checkDecider?: ((addOnKey: string) => InstalledDecider | null) | undefined;
  versionNow: (addOnKey: string, connectionId: string) => Promise<{ version: string; status: string } | null>;
  watches?: ((connectionId: string, tableId: string) => Promise<boolean>) | undefined;
  /** Reads what is installed again when it moved (the kept instance's `fresh`). */
  refresh?: (() => Promise<unknown>) | undefined;
  refused?: ((event: LedgerRefusal) => Promise<void>) | undefined;
  now?: (() => number) | undefined;
  settle?: LedgerRuntime['settle'] | undefined;
}

/**
 * Whether a stored rule names only what is here, asked once a rule and
 * version of its add-on: a rule that came by a project's file, or was stored
 * before the add-on changed, may name an action, an input or a column this
 * install does not have. Kept by the rule itself, so a rule read again (a
 * view rebuilt) is judged again.
 */
const JUDGED = new WeakMap<object, Map<string, string | null>>();
function ruleIssue(view: SnapshotView, table: ResolvedTable, posting: DeclaredPosting, addOn: { manifest: AddOnManifest; version: string }): string | null {
  const known = JUDGED.get(posting) ?? new Map<string, string | null>();
  JUDGED.set(posting, known);
  const once = `${addOn.manifest.key}@${addOn.version}`;
  if (!known.has(once)) known.set(once, table.table === undefined ? null : storedPostingIssue({ model: view.model, table: table.table, posting: posting as never, manifest: addOn.manifest }));
  return known.get(once) ?? null;
}

/** The app whose manifest stored a rule on this table, or null for a rule the owner made. */
function ruleOwner(installs: AddOnInstalls, view: SnapshotView, table: ResolvedTable, posting: DeclaredPosting): string | null {
  if (table.table?.managedPostings?.includes(posting.id) !== true) return null;
  // An app's rule sits on a table that app made: the table's stored name says who.
  const stored = installs.refOf(view.connectionId, table.id);
  const cut = stored.indexOf(':');
  return stored === table.id || cut <= 0 ? null : stored.slice(0, cut);
}

/** Whether an add-on lowers prices: what a shop goes on selling without, for as long as its owner switches it off. */
const lowersPrices = (addOn: { manifest: { addOn: unknown } }): boolean => (addOn.manifest.addOn as { adjuster?: unknown }).adjuster !== undefined;

/** Whether the owner switched an add-on off for an app it is connected to, or the feature of the app a rule belongs to. */
function switchedOffFor(installs: AddOnInstalls, view: SnapshotView, addOn: { hosts: ReadonlyMap<string, boolean> }, app: string, needs: string | undefined): boolean {
  return addOn.hosts.get(app) !== true || (needs !== undefined && !installs.featureOn(view.connectionId, app, needs));
}

/** A ledger with its tables resolved here, or the name of what is missing. */
function resolveLedger(installs: AddOnInstalls, view: SnapshotView, addOn: { manifest: AddOnManifest; version: string }, id: string): ResolvedLedger | string {
  const key = addOn.manifest.key;
  const ledger = ledgersOf(addOn.manifest).find((candidate) => candidate.id === id);
  if (ledger === undefined) return 'no-such-ledger';
  const byRef = new Map<string, ResolvedTable>();
  const refs = new Map<string, string>();
  const table = (ref: string): ResolvedTable | null => {
    const hit = byRef.get(ref);
    if (hit !== undefined) return hit;
    const tableId = installs.tableOf(view.connectionId, key, ref);
    if (tableId === null) return null;
    try {
      const resolved = view.table(tableId);
      byRef.set(ref, resolved);
      refs.set(resolved.id, ref);
      return resolved;
    } catch {
      return null;
    }
  };
  const receipts = table(ledger.receipts);
  if (receipts === null) return 'tables-missing';
  const writes = new Map<string, WriteScope>();
  for (const [ref, scope] of Object.entries(ledger.writes)) {
    const written = table(ref);
    if (written === null) return 'tables-missing';
    writes.set(written.id, scope);
  }
  const settingsRef = addOn.manifest.addOn.settingsTable;
  const settings = settingsRef === undefined ? null : table(settingsRef);
  if (settingsRef !== undefined && settings === null) return 'tables-missing';
  const hints = new Map<string, ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>>();
  const HINT: Readonly<Record<string, 'json' | 'decimal' | 'boolean' | 'date'>> = { json: 'json', decimal: 'decimal', money: 'decimal', bool: 'boolean', date: 'date' };
  const typesOf = (tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'> => {
    const hit = hints.get(tableId);
    if (hit !== undefined) return hit;
    const ref = refs.get(tableId);
    const declared = ref === undefined ? undefined : (addOn.manifest.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === ref);
    const found = new Map((declared?.columns ?? []).flatMap((column) => (HINT[column.type] === undefined ? [] : [[column.ref, HINT[column.type]!] as const])));
    hints.set(tableId, found);
    return found;
  };
  const cappedBy = (tableId: string): readonly string[] => {
    const ref = refs.get(tableId);
    const declared = ref === undefined ? undefined : (addOn.manifest.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === ref);
    return (declared?.columns ?? []).flatMap((column) => {
      const rollup = column.rules?.rollup;
      return [...(rollup?.balance === undefined ? [] : [rollup.balance.column]), ...(rollup?.capUnless === undefined ? [] : [rollup.capUnless.column])];
    });
  };
  return { addOn: key, version: addOn.version, id, refusal: ledger.refusal, receipts, settings, table, writes, refOf: (tableId) => refs.get(tableId) ?? tableId, typesOf, cappedBy };
}

const HINTS: Readonly<Record<string, 'json' | 'decimal' | 'boolean' | 'date'>> = { json: 'json', decimal: 'decimal', money: 'decimal', bool: 'boolean', date: 'date' };

/** An add-on's price side with its tables resolved here, or the name of what is missing. */
function resolveAdjuster(installs: AddOnInstalls, view: SnapshotView, addOn: { manifest: AddOnManifest; version: string }): ResolvedAdjuster | string {
  const key = addOn.manifest.key;
  const declared = addOn.manifest.addOn.adjuster as Adjuster | undefined;
  if (declared === undefined) return 'no-adjuster';
  const byRef = new Map<string, ResolvedTable>();
  const refs = new Map<string, string>();
  const table = (ref: string): ResolvedTable | null => {
    const hit = byRef.get(ref);
    if (hit !== undefined) return hit;
    const tableId = installs.tableOf(view.connectionId, key, ref);
    if (tableId === null) return null;
    try {
      const resolved = view.table(tableId);
      byRef.set(ref, resolved);
      refs.set(resolved.id, ref);
      return resolved;
    } catch {
      return null;
    }
  };
  const settingsRef = addOn.manifest.addOn.settingsTable;
  const named = [
    ...declared.offers.map((read) => read.table),
    declared.codes.table,
    declared.vouchers.table,
    declared.applied.table,
    ...(declared.person === undefined ? [] : [declared.person.groups.table, declared.person.uses.table]),
    ...(declared.ceilings === undefined ? [] : [declared.ceilings.table]),
    ...(settingsRef === undefined ? [] : [settingsRef]),
  ];
  if (named.some((ref) => table(ref) === null)) return 'tables-missing';
  // A code and a voucher are told apart by the table a row is found in: in one table neither could be.
  if (declared.codes.table === declared.vouchers.table) return 'tables-clash';
  // Every column it names is one this database has: a read of one that is not would fail inside a save.
  const columns: [string, readonly (string | undefined)[]][] = [
    ...declared.offers.map((read): [string, (string | undefined)[]] => [read.table, [...read.by.map((by) => by.column), ...(read.where ?? []).map((where) => where.column)]]),
    [declared.codes.table, [declared.codes.column, ...(declared.codes.where ?? []).map((where) => where.column)]],
    [declared.vouchers.table, [declared.vouchers.column, ...(declared.vouchers.unheld?.where ?? []).map((where) => where.column)]],
    [declared.applied.table, [...Object.values(declared.applied.source), ...Object.values(declared.applied.columns)]],
    ...(declared.person === undefined ? [] : ([[declared.person.groups.table, [declared.person.groups.member, declared.person.groups.group, declared.person.groups.active]], [declared.person.uses.table, [declared.person.uses.customer, declared.person.uses.offer, declared.person.uses.state]]] as [string, (string | undefined)[]][])),
    ...(declared.ceilings === undefined ? [] : ([[declared.ceilings.table, [declared.ceilings.role, declared.ceilings.maxPercent, declared.ceilings.maxAmount, declared.ceilings.comp]]] as [string, (string | undefined)[]][])),
  ];
  for (const [ref, names] of columns) {
    const of = table(ref)!;
    if (names.some((name) => name !== undefined && !of.columns.has(name))) return 'columns-missing';
  }
  const hints = new Map<string, ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>>();
  const typesOf = (tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'> => {
    const hit = hints.get(tableId);
    if (hit !== undefined) return hit;
    const ref = refs.get(tableId);
    const own = ref === undefined ? undefined : (addOn.manifest.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === ref);
    const found = new Map((own?.columns ?? []).flatMap((column) => (HINTS[column.type] === undefined ? [] : [[column.ref, HINTS[column.type]!] as const])));
    hints.set(tableId, found);
    return found;
  };
  return { addOn: key, version: addOn.version, declared, settings: settingsRef === undefined ? null : table(settingsRef), table, refOf: (tableId) => refs.get(tableId) ?? tableId, typesOf };
}

/** An add-on's design checker with its tables resolved here, or the name of what is missing. */
function resolveChecker(installs: AddOnInstalls, view: SnapshotView, addOn: { manifest: AddOnManifest; version: string }): ResolvedChecker | string {
  const key = addOn.manifest.key;
  const declared = checkerOf(addOn.manifest);
  if (declared === null) return 'no-checker';
  const refs = new Map<string, string>();
  const table = (ref: string): ResolvedTable | null => {
    const tableId = installs.tableOf(view.connectionId, key, ref);
    if (tableId === null) return null;
    try {
      const resolved = view.table(tableId);
      refs.set(resolved.id, ref);
      return resolved;
    } catch {
      return null;
    }
  };
  const design = table(declared.design);
  if (design === null) return 'tables-missing';
  const settingsRef = addOn.manifest.addOn.settingsTable;
  const settings = settingsRef === undefined ? null : table(settingsRef);
  if (settingsRef !== undefined && settings === null) return 'tables-missing';
  const of = new Map<string, ResolvedTable>([['design', design]]);
  const reads: ResolvedChecker['reads'] = [];
  for (const read of declared.reads) {
    const found = table(read.table);
    if (found === null) return 'tables-missing';
    const [head = '', column = ''] = read.by.from.split('.');
    const source = of.get(head);
    // Every column a read names is one this database has: a read of one that is not would fail inside a save.
    if (source === undefined || !source.columns.has(column) || !found.columns.has(read.by.column)) return 'columns-missing';
    reads.push({ id: read.id, table: found, column: read.by.column, from: { read: head, column } });
    of.set(read.id, found);
  }
  const hints = new Map<string, ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>>();
  const typesOf = (tableId: string): ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'> => {
    const hit = hints.get(tableId);
    if (hit !== undefined) return hit;
    const ref = refs.get(tableId);
    const own = ref === undefined ? undefined : (addOn.manifest.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === ref);
    const found = new Map((own?.columns ?? []).flatMap((column) => (HINTS[column.type] === undefined ? [] : [[column.ref, HINTS[column.type]!] as const])));
    hints.set(tableId, found);
    return found;
  };
  return { addOn: key, version: addOn.version, declared, design, reads, settings, typesOf };
}

/** Whether a stored price rule names only what is here, asked once a rule and version of its add-on (see {@link ruleIssue}). */
function adjustIssue(view: SnapshotView, table: ResolvedTable, addOn: { manifest: AddOnManifest; version: string }): string | null {
  const adjust = table.table.adjust!;
  const known = JUDGED.get(adjust) ?? new Map<string, string | null>();
  JUDGED.set(adjust, known);
  const once = `${addOn.manifest.key}@${addOn.version}`;
  if (!known.has(once)) known.set(once, storedAdjustIssue({ model: view.model, table: table.table, adjust, manifest: addOn.manifest }));
  return known.get(once) ?? null;
}

export function createLedgerRuntime(deps: LedgerRuntimeDeps): LedgerRuntime {
  return {
    adjuster(view, table) {
      const adjust = table.table?.adjust;
      if (adjust === undefined) return { state: 'idle' };
      const installs = deps.installs();
      const addOn = installs.installed(view.connectionId, adjust.by.addOn);
      // Not installed in this database: the rule reads as not there.
      if (addOn === null) return { state: 'idle' };
      // An app's rule sits on a table that app made: the table's stored name says who.
      const stored = installs.refOf(view.connectionId, table.id);
      const cut = stored.indexOf(':');
      const owner = table.table.managedAdjust !== true || stored === table.id || cut <= 0 ? null : stored.slice(0, cut);
      // An app's rule for an add-on that is not connected to that app is inert, like the rest of what the app keeps for it.
      if (owner !== null && !addOn.hosts.has(owner)) return { state: 'idle' };
      // The owner's switch is the way through an add-on that cannot answer: off asks nothing, and refuses nothing.
      if (table.table.switchedOff?.adjust === true) return { state: 'off' };
      const cannot = (cause: string): AdjusterState => ({ state: 'unavailable', cause });
      if (owner !== null && switchedOffFor(installs, view, addOn, owner, adjust.needs)) {
        // Its tables are read for what an order already has; one whose tables are not there can say nothing of it.
        const kept = resolveAdjuster(installs, view, addOn);
        return typeof kept === 'string' ? cannot(kept) : { state: 'paused', adjuster: kept };
      }
      if (addOn.status !== 'installed') return cannot(addOn.status);
      const adjuster = resolveAdjuster(installs, view, addOn);
      if (typeof adjuster === 'string') return cannot(adjuster);
      // What the rule names must be here: one that names a column, a table or a posting that is not is never half-run.
      if (adjustIssue(view, table, addOn) !== null) return cannot('rule-invalid');
      const decider = deps.adjustDecider?.(adjust.by.addOn) ?? null;
      // Its file is gone or was changed, nobody vouches for it, or it did not load.
      if (decider === null) return cannot('no-decider');
      // Loaded from another version than the one installed: an update is half way, or the add-ons were not loaded again.
      if (decider.version !== addOn.version) return cannot('version-moved');
      return { state: 'live', adjuster, decider };
    },
    checker(view, table) {
      const check = table.table?.check;
      if (check === undefined) return { state: 'idle' };
      const installs = deps.installs();
      const addOn = installs.installed(view.connectionId, check.by.addOn);
      // Not installed in this database: the rule reads as not there.
      if (addOn === null) return { state: 'idle' };
      // An app's rule sits on a table that app made: the table's stored name says who.
      const stored = installs.refOf(view.connectionId, table.id);
      const cut = stored.indexOf(':');
      const owner = stored === table.id || cut <= 0 ? null : stored.slice(0, cut);
      // An app's rule for an add-on that is not connected to that app is inert, like the rest of what the app keeps for it.
      if (owner !== null && owner !== check.by.addOn && !addOn.hosts.has(owner)) return { state: 'idle' };
      const cannot = (cause: string): CheckerState => ({ state: 'unavailable', addOn: check.by.addOn, cause });
      if (owner !== null && owner !== check.by.addOn) {
        if (addOn.hosts.get(owner) !== true) return cannot('switched-off-for-app');
        if (check.needs !== undefined && !installs.featureOn(view.connectionId, owner, check.needs)) return cannot('switched-off-for-app');
      }
      if (addOn.status !== 'installed') return cannot(addOn.status);
      const checker = resolveChecker(installs, view, addOn);
      if (typeof checker === 'string') return cannot(checker);
      // The line's design link must point at the add-on's designs: a rule that names another column is never half-run.
      const link = table.table.columns.find((column) => column.name === check.design)?.addOnLink;
      if (link === undefined || link.addOn !== check.by.addOn || link.table !== checker.declared.design) return cannot('rule-invalid');
      const decider = deps.checkDecider?.(check.by.addOn) ?? null;
      // Its file is gone or was changed, nobody vouches for it, or it did not load.
      if (decider === null) return cannot('no-decider');
      // Loaded from another version than the one installed: an update is half way, or the add-ons were not loaded again.
      if (decider.version !== addOn.version) return cannot('version-moved');
      return { state: 'live', checker, decider };
    },
    reservedStarts(view, table) {
      const installs = deps.installs();
      // A table an add-on made is named `<its key>:<its own name for the table>`.
      const stored = installs.refOf(view.connectionId, table.id);
      const cut = stored.indexOf(':');
      if (stored === table.id || cut <= 0) return null;
      const codes = (installs.installed(view.connectionId, stored.slice(0, cut))?.manifest.addOn?.adjuster as Adjuster | undefined)?.codes;
      if (codes === undefined || codes.table !== stored.slice(cut + 1) || (codes.reserved ?? []).length === 0) return null;
      return { column: codes.column, words: codes.reserved ?? [] };
    },
    resolve(view, table, posting) {
      const installs = deps.installs();
      const addOn = installs.installed(view.connectionId, posting.into.addOn);
      // Not installed in this database: the rule reads as not there.
      if (addOn === null) return { state: 'idle' };
      const off = table.table?.switchedOff?.postings.includes(posting.id) === true;
      // The ledger and the action as far as they can be found, whatever stops the add-on answering: a round already open is still given back.
      const found = resolveLedger(installs, view, addOn, posting.into.ledger);
      const known = ledgersOf(addOn.manifest).find((candidate) => candidate.id === posting.into.ledger)?.actions[posting.into.action];
      const cannot = (cause: string, more: { ledger?: ResolvedLedger; action?: LedgerAction; paused?: true } = {}): PostingState =>
        // The owner's switch is the way through an add-on that cannot answer: off starts nothing, and refuses nothing.
        off
          ? typeof found === 'string' || known === undefined
            ? { state: 'off' }
            : { state: 'off', ledger: found, action: known, decider: null }
          : { state: 'unavailable', cause, ...(typeof found === 'string' || known === undefined ? {} : { ledger: found, action: known }), ...more };
      const owner = ruleOwner(installs, view, table, posting);
      // A rule the add-on ships on one of its OWN tables (a receipt line that receives stock) is the add-on's
      // own: it stands on no app, so it needs none connected. An add-on is never a host of itself.
      if (owner !== null && owner !== posting.into.addOn) {
        // An app's rule for an add-on that is not connected to that app is inert, like the rest of what the app keeps for it.
        if (!addOn.hosts.has(owner)) return { state: 'idle' };
        if (switchedOffFor(installs, view, addOn, owner, posting.needs)) return cannot('switched-off-for-app', lowersPrices(addOn) ? { paused: true } : {});
      }
      if (addOn.status !== 'installed') return cannot(addOn.status);
      const ledger = found;
      if (typeof ledger === 'string') return cannot(ledger);
      const action = known;
      if (action === undefined) return cannot('no-such-action', { ledger });
      // What the rule names must be here: one that names an input, a column, a setting or a state that is not is never half-run.
      if (ruleIssue(view, table, posting, addOn) !== null) return cannot('rule-invalid', { ledger, action });
      const decider = deps.decider(posting.into.addOn);
      // Its file is gone or was changed, nobody vouches for it, or it did not load.
      if (decider === null) return cannot('no-decider', { ledger, action });
      // Loaded from another version than the one installed: an update is half way, or the add-ons were not loaded again.
      if (decider.version !== addOn.version) return cannot('version-moved', { ledger, action });
      return { state: off ? 'off' : 'live', ledger, action, decider };
    },
    deciderFor: (addOnKey) => deps.decider(addOnKey),
    gate: (addOnKey) => deciderGate(addOnKey),
    versionNow: (addOnKey, connectionId) => deps.versionNow(addOnKey, connectionId),
    watches: (connectionId, tableId) => deps.watches?.(connectionId, tableId) ?? Promise.resolve(false),
    refresh: async () => {
      await deps.refresh?.();
    },
    refOf: (connectionId, tableId) => deps.installs().refOf(connectionId, tableId),
    manifestOf: (connectionId, addOnKey) => deps.installs().installed(connectionId, addOnKey)?.manifest ?? null,
    holdingLedgers(view) {
      const installs = deps.installs();
      const out: ResolvedLedger[] = [];
      for (const key of installs.keys?.(view.connectionId) ?? []) {
        const addOn = installs.installed(view.connectionId, key);
        if (addOn === null || addOn.status !== 'installed') continue;
        for (const declared of ledgersOf(addOn.manifest)) {
          if (!Object.values(declared.actions).some((action) => action.holds === true || action.decides !== undefined)) continue;
          const ledger = resolveLedger(installs, view, addOn, declared.id);
          if (typeof ledger !== 'string') out.push(ledger);
        }
      }
      return out;
    },
    ledgersHere(view) {
      const installs = deps.installs();
      const addOns = (installs.keys?.(view.connectionId) ?? []).map((key) => installs.installed(view.connectionId, key)).filter((addOn) => addOn !== null);
      return addOns.flatMap((addOn) => ledgersOf(addOn.manifest).map((declared) => resolveLedger(installs, view, addOn, declared.id)).filter((ledger) => typeof ledger !== 'string'));
    },
    tableOfRef: (connectionId, tableRef) => deps.installs().tableOfRef(connectionId, tableRef),
    pausedFor(view, table, addOnKey) {
      const installs = deps.installs();
      const stored = installs.refOf(view.connectionId, table.id);
      const cut = stored.indexOf(':');
      const addOn = stored === table.id || cut <= 0 ? null : installs.installed(view.connectionId, addOnKey);
      return addOn !== null && lowersPrices(addOn) && addOn.hosts.get(stored.slice(0, cut)) === false;
    },
    onFor(connectionId, addOnKey, appKey) {
      const addOn = deps.installs().installed(connectionId, addOnKey);
      return addOn !== null && addOn.status === 'installed' && addOn.hosts.get(appKey) === true;
    },
    ledgerOf(view, addOnKey, ledgerId) {
      const installs = deps.installs();
      const addOn = installs.installed(view.connectionId, addOnKey);
      if (addOn === null) return null;
      const ledger = resolveLedger(installs, view, addOn, ledgerId);
      return typeof ledger === 'string' ? null : ledger;
    },
    ownerOf: (view, table, posting) => (table.table?.managedPostings?.includes(posting.id) === true ? (ruleOwner(deps.installs(), view, table, posting) ?? 'app') : null),
    actionOf(view, addOnKey, ledgerId, actionId) {
      const installs = deps.installs();
      const addOn = installs.installed(view.connectionId, addOnKey);
      if (addOn === null || addOn.status !== 'installed') return null;
      const ledger = resolveLedger(installs, view, addOn, ledgerId);
      const action = ledgersOf(addOn.manifest).find((candidate) => candidate.id === ledgerId)?.actions[actionId];
      const decider = deps.decider(addOnKey);
      if (typeof ledger === 'string' || action === undefined || decider === null || decider.version !== addOn.version) return null;
      return { ledger, action, decider };
    },
    proofs: createProofTries(deps.now),
    ...(deps.refused === undefined ? {} : { refused: deps.refused }),
    ...(deps.settle === undefined ? {} : { settle: deps.settle }),
  };
}
