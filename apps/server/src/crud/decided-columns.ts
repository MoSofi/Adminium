// SPDX-License-Identifier: MIT
/**
 * THE COLUMNS ADMINIUM DECIDES — a copied price, a running number, a code.
 *
 * Run by `crud/write-service.ts` on every write, whoever writes: a till's
 * session, a guest through the public API, an import, an automation. So a
 * browser never picks a price, a number or a code — and a public endpoint may
 * not list one of these columns as writable at all.
 *
 *     FILL → RESOLVE → before hooks → CHECK → SEQUENCE → statement
 *
 *  - RESOLVE (`column.lookup`, `column.band`, `column.copy`, `column.code`),
 *    before the hooks, so a hook sees the values that will be written:
 *      · a code a person typed is found first (`crud/code-lookup.ts`), so a
 *        copy through the link it fills reads the row just found;
 *      · a band whose number the write itself sets is picked just before the
 *        first copy that reads through it (`crud/band.ts`), after the copies
 *        that fill the number;
 *      · a copy reads the linked row's column through the write's own handle
 *        (the transaction, inside one). A value the writer sent wins in
 *        `default` mode and never in `always` mode. On an update it runs only
 *        when the link itself changes.
 *      · a code is random Crockford base 32 — no I, L, O or U to misread —
 *        after its prefix. The column's unique index is the arbiter: a create
 *        that collides is tried again with a fresh code (see the service).
 *  - SEQUENCE (`column.sequence`), after CHECK and immediately before the
 *    statement, so a refused write burns no number. The counter lives in the
 *    meta store's document sequences, keyed `app:<connection>:<table>.<column>`,
 *    and starts past the column's largest number on first use. Gaps are
 *    accepted: a statement that fails after its claim leaves one.
 *
 * A value the writer supplied always wins over a code or a number, so a
 * sample row keeps its `S-1042`. An EMPTY code is none: a sample row or an
 * import that brings `share_token: null` gets one made, as a create that
 * leaves the column out does — a shared link with no code opens nothing. Only
 * an undo puts an empty one back, as it was.
 */
import { randomInt } from 'node:crypto';

import { heardColumns, LEAVE_DECIDED, timetableDecidedColumns } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import { bandMoved, linkOf, markPicked, pickBand, type ColumnBand } from './band.js';
import { linkByMoved, pickLink } from './link-by.js';
import { canonicalCode, clearedLinks, reservedStart, resolveLookups, type LookupOptions } from './code-lookup.js';
import type { ColumnCode, ColumnSequence, TableRules } from './column-rules.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import { settingValue } from './rule-settings.js';
import type { WriteAction } from './write-context.js';
import { visitorCell } from '../demo/per-visitor.js';

/**
 * The inputs of a ledger action that Adminium decides (an amount a card may
 * pay), by where a posting goes; `null` when the ledger is not at hand.
 */
export type DecidedInputs = (into: { addOn: string; ledger: string; action: string }) => readonly string[] | null;

/**
 * THE COLUMNS A TABLE'S RULES MAKE ADMINIUM'S, beside each column's own rule.
 *
 * A price rule (`adjust`) names the columns Adminium writes from the add-on's
 * answer. A posting hands columns of a row to an add-on's ledger; two kinds of them
 * are written by Adminium and by nobody else: the column a posting's
 * `heldUntil` reads (a guest never sets how long a hold lasts), and a column
 * mapped to an input the ledger's action decides. Either may sit on the row
 * itself, or — for a posting whose rows are lines (`via`) — on the parent the
 * lines belong to (`{parent: <column>}`).
 *
 * One function, so every reader that asks "may a guest write this column"
 * gives the same answer: a public entry's check, the key a manifest grants,
 * the definition an operator edits.
 */
export function ruleDecidedColumns(
  table: Pick<EffectiveTable, 'id' | 'postings' | 'adjust'> & { booking?: EffectiveTable['booking']; timetable?: EffectiveTable['timetable']; leave?: EffectiveTable['leave']; membership?: EffectiveTable['membership']; quiz?: EffectiveTable['quiz']; columns?: readonly { name: string; customerKey?: unknown; ledgerOnly?: true | undefined }[] | undefined },
  model: Pick<EffectiveModel, 'tables' | 'relations'>,
  decides?: DecidedInputs,
): Set<string> {
  const out = new Set<string>();
  // A customer's key: a keyed hash of the address beside it, which Adminium alone makes.
  for (const column of table.columns ?? []) if (column.customerKey !== undefined) out.add(column.name);
  // A column only a ledger's own code writes.
  for (const column of table.columns ?? []) if (column.ledgerOnly === true) out.add(column.name);
  // Whether "anyone" picked the person: the booking guard's to say.
  if (table.booking?.anyone?.flag !== undefined) out.add(table.booking.anyone.flag);
  // When booking of a timetable's row opens and until when a cancel is free: worked out in every save (`timetable/fill.ts`).
  if (table.timetable !== undefined) for (const column of timetableDecidedColumns(table.timetable)) out.add(column);
  // A leave request's state, count and person: the leave rules'.
  if (table.leave !== undefined) for (const column of LEAVE_DECIDED) out.add(column);
  // A membership's mirrored columns, on its member row and its periods: the membership door's.
  if (table.membership !== undefined) for (const column of table.membership.columns) out.add(column);
  // An attempt's columns: the quiz door's (plan 92, LA5).
  if (table.quiz !== undefined) for (const column of table.quiz.columns) out.add(column);
  // A price rule: every reduction, who gave one by hand, whether the customer was proved, the links a
  // typed code fills, a refund's amount and tax — on the order's table, and on each child table the rule names.
  for (const order of model.tables.some((candidate) => candidate.id === table.id) ? model.tables : [...model.tables, table as EffectiveTable]) {
    const adjust = order.adjust;
    if (adjust === undefined) continue;
    const add = (of: string, column: string | undefined) => {
      if (of === table.id && column !== undefined) out.add(column);
    };
    add(order.id, adjust.order.discount);
    add(order.id, adjust.order.staff?.by);
    add(order.id, adjust.order.customer?.proved);
    for (const part of adjust.lines) add('self' in part ? order.id : part.table, part.discount);
    add(adjust.codes?.table ?? '', adjust.codes?.code);
    add(adjust.codes?.table ?? '', adjust.codes?.voucher);
    add(adjust.refunds?.table ?? '', adjust.refunds?.amount);
    add(adjust.refunds?.table ?? '', adjust.refunds?.tax);
  }
  const decidedOf = (posting: NonNullable<EffectiveTable['postings']>[number]): ReadonlySet<string> => new Set(decides?.(posting.into) ?? []);
  // The table's own postings: a column of the row itself.
  for (const posting of table.postings ?? []) {
    if (typeof posting.heldUntil === 'string') out.add(posting.heldUntil);
    // What an add-on's row answered: written back by Adminium (`answers/`).
    for (const column of heardColumns([posting])) out.add(column);
    const decided = decidedOf(posting);
    for (const [input, mapping] of Object.entries(posting.map)) {
      if (decided.has(input) && typeof mapping === 'string') out.add(mapping);
    }
  }
  // Postings of the tables whose rows are this table's lines: a column of the parent.
  for (const child of model.tables) {
    for (const posting of child.postings ?? []) {
      if (posting.via === undefined) continue;
      const toHere = model.relations.some(
        (relation) => relation.through === null && relation.from.tableId === child.id && relation.from.columns.length === 1 && relation.from.columns[0] === posting.via && relation.to.tableId === table.id,
      );
      if (!toHere) continue;
      const ofParent = (mapping: unknown): string | null =>
        typeof mapping === 'object' && mapping !== null && typeof (mapping as { parent?: unknown }).parent === 'string' ? (mapping as { parent: string }).parent : null;
      const held = ofParent(posting.heldUntil);
      if (held !== null) out.add(held);
      const decided = decidedOf(posting);
      for (const [input, mapping] of Object.entries(posting.map)) {
        const column = ofParent(mapping);
        if (decided.has(input) && column !== null) out.add(column);
      }
    }
  }
  return out;
}

/** The meta store's counters, as far as a write uses them (`documentSequencesRepo`). */
export interface SequenceStore {
  read(key: string): Promise<{ next: number } | null>;
  claim(key: string): Promise<number>;
  raiseTo(key: string, floor: number): Promise<number>;
  /** Claim `next` itself, if the counter stands at it: one statement, for whoever claimed the number before it. */
  claimAt?(key: string, next: number): Promise<boolean>;
}

/** Crockford's base 32: digits and letters, without I, L, O and U. */
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * A new code. `avoid`: words a code of this column may not start with (a
 * discount code never starts as a voucher's or a card's does) — one that
 * happens to is made again, so a made code is never refused for it.
 */
export function generateCode(prefix: string, length: number, avoid: readonly string[] = []): string {
  for (let attempt = 0; ; attempt += 1) {
    let out = prefix;
    for (let i = 0; i < length; i += 1) out += CROCKFORD[randomInt(CROCKFORD.length)];
    if (attempt >= 50 || reservedStart(canonicalCode(out), avoid) === null) return out;
  }
}

/**
 * A code made for a column, with what follows it: the last four characters
 * kept beside it. Every place that makes a code makes it here, so no way of
 * making one — a new row, a collision tried again, a change of hands, an undo
 * of one — leaves the four characters of the code before.
 */
export function madeCode(code: Pick<ColumnCode, 'column' | 'prefix' | 'length' | 'avoid' | 'last4'>): Row {
  const made = generateCode(code.prefix, code.length, code.avoid);
  const out: Row = { [code.column]: made };
  for (const column of code.last4 ?? []) out[column] = lastFourOf(made);
  return out;
}

const has = (values: Row, column: string) => Object.prototype.hasOwnProperty.call(values, column);

/** Whether the writer gave a code: a value, not a column left out, `null` or `''` (unless an undo keeps those). */
function codeGiven(values: Row, column: string, keepEmpty: boolean): boolean {
  if (!has(values, column)) return false;
  const value = values[column];
  return keepEmpty || (value !== null && value !== undefined && value !== '');
}

/** Reads shared by the rows of one multi-row write: the same menu item is read once. */
export type CopyMemo = Map<string, unknown>;

const COPIED = Symbol('adminium.copied');

/** What a copy read, as it read it: `<via>` → `<from>` → the value. */
export type CopiedValues = Record<string, Record<string, unknown>>;

type Copying = Row & { [COPIED]?: CopiedValues };

/**
 * What this write's copies read from the rows its links point at, as read —
 * before any rounding — so a writer holding a linked row later can tell it
 * changed in between (`crud/states.ts`). The symbol survives every spread on
 * the way to the statement, and no statement writes it.
 */
export function copiedOf(row: Row): CopiedValues | undefined {
  return (row as Copying)[COPIED];
}

/**
 * The same row, with what was copied through each of `vias` forgotten: a
 * before hook that points a link at another row leaves no copy read from the
 * row it pointed at before, so nothing is told against that row (in place).
 */
export function forgetCopiesThrough<T extends Row>(row: T, vias: readonly string[]): T {
  const read = (row as Copying)[COPIED];
  if (read === undefined || !vias.some((via) => via in read)) return row;
  (row as Copying)[COPIED] = Object.fromEntries(Object.entries(read).filter(([via]) => !vias.includes(via)));
  return row;
}

interface ResolveTarget {
  db: Kysely<SourceDatabase>;
  table: ResolvedTable;
}

/** What finding a typed code needs of the write (`crud/code-lookup.ts`); absent: a write that finds none. */
export type ResolveOptions = LookupOptions & {
  /** A column's own `default {from}` as it stands now: what a change of link falls back on where the new row holds nothing. */
  defaultOf?: (column: string) => Promise<unknown>;
  /** The fill job's own write (`link-fill/watch.ts`): the matched link it carries is Adminium's pick, kept. */
  linkFill?: boolean | undefined;
  /** The timetable's own write: a copy that always wins is read again though its link is the one the row has (a teacher given a pay rule since). */
  again?: boolean | undefined;
};

/** Whether two values of a link name the same row: a key reads as a number from one door and as text from another. */
export const sameLink = (a: unknown, b: unknown): boolean =>
  a === null || a === undefined || b === null || b === undefined ? (a ?? null) === (b ?? null) : String(a) === String(b);

/**
 * The values with every copy and code resolved. Returns the SAME OBJECT when
 * nothing was added, like `fillRow`.
 */
export async function resolveRow(
  rules: TableRules | null,
  action: WriteAction,
  target: ResolveTarget,
  values: Row,
  memo: CopyMemo = new Map(),
  /** An undo: an empty code is put back as it was. */
  keepEmptyCodes = false,
  /** A code a person typed, found first: the copies below read through the link it fills. */
  lookups?: ResolveOptions,
): Promise<Row> {
  if (rules === null || action === 'delete') return values;
  const looked = lookups === undefined ? values : await resolveLookups(rules.codeLookups ?? [], action, target, values, lookups);
  let out: Row | null = looked === values ? null : looked;
  // A link a typed code filled, emptied by this write: what was copied through it goes with it.
  const cleared = new Set(clearedLinks(looked));
  let storedOnce: Promise<Row | null> | null = null;
  const storedRow = () => (storedOnce ??= lookups?.stored?.() ?? Promise.resolve(null));
  // The bands whose number the write itself sets, each picked once: before the first copy through its link, or after the copies.
  const pending = new Set((rules.bands ?? []).filter((band) => band.when === 'resolve'));
  const pick = async (band: ColumnBand): Promise<void> => {
    pending.delete(band);
    const current = out ?? looked;
    // History brings its own link (an import, an undo), as it does for a typed code's.
    if ((lookups?.origin === 'import' || lookups?.origin === 'undo') && has(current, band.column)) return;
    if (!bandMoved(band, action === 'create' ? 'create' : 'update', current)) return;
    const row = action === 'create' ? current : { ...((await storedRow()) ?? {}), ...current };
    const link = linkOf(band, await pickBand(target.db, band, row));
    out ??= { ...looked };
    out[band.column] = link;
    if (lookups?.origin === 'import') markPicked(out, band.column);
    // An empty band takes what was copied through it with it.
    if (link === null || link === undefined) cleared.add(band.column);
    else cleared.delete(band.column);
  };
  for (const copy of rules.copies ?? []) {
    const band = [...pending].find((one) => one.column === copy.via);
    if (band !== undefined) await pick(band);
    // The values so far: a link an earlier copy filled (a ticket's show, from
    // its type) is read here like one the writer sent — the copies run in
    // that order (`column-rules.ts`).
    const current = out ?? looked;
    // On an update, only a change of the link copies again.
    if (!has(current, copy.via)) continue;
    /*
     * A link SENT is not a link CHANGED. A person's own write through the
     * public API carries the link that makes the row theirs (an invoice's
     * client), unchanged; copied again, the client's tax rate — empty on a
     * new client, where the invoice holds 0 — read as a change of a sent
     * invoice, and the lock refused "I've sent a payment" for a column the
     * write never named.
     */
    if (action === 'update' && lookups?.stored !== undefined) {
      const before = await storedRow();
      if (before !== null && sameLink(before[copy.via], current[copy.via]) && !(lookups.again === true && copy.mode === 'always')) continue;
    }
    if (copy.mode === 'default' && has(current, copy.column)) continue;
    const link = current[copy.via];
    // `clearsWithLink`, and only with it: an update that empties the link empties the copy. Left, a copy that names a person
    // would go on naming whoever that row named (a report's old manager, who would keep reaching them).
    // The timetable's own write reads every such copy anew: a teacher with no pay rule leaves no figures of the one before.
    const emptiedWithLink = action === 'update' && (copy.clearsWithLink === true || (lookups?.again === true && copy.mode === 'always'));
    if ((link === null || link === undefined) && (cleared.has(copy.via) || emptiedWithLink)) {
      out ??= { ...looked };
      out[copy.column] = null;
      continue;
    }
    if (link === null || link === undefined) continue;
    const key = `${copy.toTable}|${copy.toColumn}|${copy.from}|${String(link)}`;
    let copied = memo.get(key);
    if (!memo.has(key)) {
      // Every column the row takes the same way through this link, read together.
      const together = (rules.copies ?? []).filter((one) => one === copy || (one.via === copy.via && one.mode === copy.mode && one.toTable === copy.toTable && one.toColumn === copy.toColumn && !(one.mode === 'default' && has(current, one.column))));
      const from = [...new Set(together.map((one) => one.from))];
      const row = (await target.db
        .selectFrom(copy.toTable)
        .select(from.map((column, index) => sql<unknown>`${sql.ref(column)}`.as(`value_${String(index)}`)))
        .where((eb) => eb(target.db.dynamic.ref(copy.toColumn), '=', link))
        .executeTakeFirst()) as Row | undefined;
      for (const [index, column] of from.entries()) {
        const name = `${copy.toTable}|${copy.toColumn}|${column}|${String(link)}`;
        if (!memo.has(name)) memo.set(name, row?.[`value_${String(index)}`]);
      }
      copied = memo.get(key);
    }
    // A link to nothing is the database's to refuse, with its own words.
    if (copied === undefined) continue;
    // A move to a row that holds nothing is no reason to empty a column with a default of its own: an order moved
    // to a home postage service takes the shop's country, and keeps what it has where the shop names none.
    if (copied === null && action === 'update' && copy.mode === 'default' && lookups?.defaultOf !== undefined && rules.defaultsFrom?.some((one) => one.column === copy.column)) {
      const fallback = await lookups.defaultOf(copy.column);
      if (fallback === null || fallback === undefined || fallback === '') continue;
      out ??= { ...looked };
      out[copy.column] = fallback;
      continue;
    }
    out ??= { ...looked };
    out[copy.column] = copied;
    if ((rules.bands ?? []).some((one) => one.column === copy.via)) markPicked(out, copy.column, looked);
    const read = ((out as Copying)[COPIED] = { ...((out as Copying)[COPIED] ?? {}) });
    read[copy.via] = { ...(read[copy.via] ?? {}), [copy.from]: copied };
  }
  // A band nothing is copied through is picked all the same.
  for (const band of [...pending]) await pick(band);
  // A link matched by columns of the row, read after the copies (a course copied in from the lesson).
  for (const rule of rules.linkBys ?? []) {
    const current = out ?? looked;
    // History brings its own link (an import, an undo); the fill job brings Adminium's own pick.
    if ((lookups?.origin === 'import' || lookups?.origin === 'undo' || lookups?.linkFill === true) && has(current, rule.column)) continue;
    if (!linkByMoved(rule, action === 'create' ? 'create' : 'update', current)) continue;
    const row = action === 'create' ? current : { ...((await storedRow()) ?? {}), ...current };
    out ??= { ...looked };
    out[rule.column] = await pickLink(target.db, rule, row);
  }
  if (action === 'create') {
    for (const code of rules.codes ?? []) {
      if (codeGiven(values, code.column, keepEmptyCodes)) continue;
      out = { ...(out ?? looked), ...madeCode(code) };
    }
  }
  return out ?? values;
}

/** The codes this create generated (not sent), to be made again after a collision. */
export function generatedCodes(rules: TableRules | null, sent: Row, keepEmptyCodes = false): ColumnCode[] {
  return (rules?.codes ?? []).filter((code) => !codeGiven(sent, code.column, keepEmptyCodes));
}

/** The last four letters or digits of a code, as codes are kept (upper case); null for a value that holds none. */
export function lastFourOf(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  const bare = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return bare === '' ? null : bare.slice(-4);
}

/**
 * The last four characters of a code, kept beside it: on a create, and on any
 * change that writes the code (a new one made in its place). Cut here, after
 * the code is made and with the formulas, because no writer's value for them
 * is kept. A row with no code has none.
 */
export function lastFours(rules: Pick<TableRules, 'lastFours'> | null, action: WriteAction, values: Row): Row {
  const lasts = (rules?.lastFours ?? []).filter((last) => action === 'create' || Object.prototype.hasOwnProperty.call(values, last.of));
  if (lasts.length === 0 || action === 'delete') return values;
  const out = { ...values };
  for (const last of lasts) out[last.column] = lastFourOf(values[last.of]);
  return out;
}

/** The same values with each generated code made again. */
export function regenerateCodes(values: Row, codes: readonly ColumnCode[]): Row {
  let out = { ...values };
  for (const code of codes) out = { ...out, ...madeCode(code) };
  return out;
}

export function sequenceKey(connectionId: string, table: ResolvedTable, column: string): string {
  return `app:${connectionId}:${table.id}.${column}`;
}

/** The largest number already in the column, or 0: text like `S-1042` counts as none. */
async function largestNumber(target: ResolveTarget, sequence: ColumnSequence): Promise<number> {
  const row = (await target.db
    .selectFrom(target.table.id)
    .select((eb) => eb.fn.max(target.db.dynamic.ref(sequence.column) as never).as('top'))
    .executeTakeFirst()) as { top?: unknown } | undefined;
  const top = Number(row?.top);
  return Number.isFinite(top) ? Math.floor(top) : 0;
}

/**
 * The largest number a series is moved past. A counter is a 32-bit whole
 * number in the meta store; a row somebody wrote with a number near its end
 * (a typo, or on purpose) would leave the next claim nowhere to go and stop
 * every numbered create on the table. Such a row keeps its number and moves
 * nothing.
 */
const SERIES_FOLLOWS_UP_TO = 2_000_000_000;

/**
 * The series whose counter was held against its table since this server
 * started: the table is read for its largest number once for each, on the
 * first number it hands out, and not on every create after.
 */
const seriesReadThisRun = visitorCell(() => new Set<string>());
/**
 * Where a series stood after the number this server last claimed from it. The
 * next claim tries that number first: claimed in the statement that finds the
 * counter still there, or, moved on by anybody else, read as ever.
 */
const seriesStoodAt = visitorCell(() => new Map<string, number>());
/** For a test that stands in for a server starting again. */
export function forgetSeriesRead(): void {
  seriesReadThisRun.value.clear();
  seriesStoodAt.value.clear();
}

/**
 * A row that brings its own number (an import, a sample, a number somebody
 * typed) moves the series past it. The counter is made from the table's
 * largest number only once; a number written beside it afterwards was handed
 * out again later, and that create failed on the number's own uniqueness.
 * Only a counter that exists is raised: one not made yet reads the table when
 * it is.
 */
async function keepAhead(rules: TableRules | null, target: ResolveTarget & { connectionId: string }, values: Row, store: SequenceStore): Promise<void> {
  for (const sequence of rules?.sequences ?? []) {
    if (!has(values, sequence.column)) continue;
    const given = Number(values[sequence.column]);
    if (!Number.isFinite(given)) continue;
    const key = sequenceKey(target.connectionId, target.table, sequence.column);
    const counter = await store.read(key);
    if (counter !== null && counter.next <= given && given <= SERIES_FOLLOWS_UP_TO) await store.raiseTo(key, Math.floor(given) + 1);
  }
}

/**
 * Every counter of a table moved past the largest number the table holds:
 * for rows written beside the write path (sample data goes in as history,
 * with the numbers it was written with). A counter not made yet is left to
 * be made from the table.
 */
export async function countersPastTheTable(rules: TableRules | null, target: ResolveTarget & { connectionId: string }, store: SequenceStore): Promise<void> {
  for (const sequence of rules?.sequences ?? []) {
    const key = sequenceKey(target.connectionId, target.table, sequence.column);
    const counter = await store.read(key);
    if (counter === null) continue;
    const top = await largestNumber(target, sequence);
    if (counter.next <= top && top <= SERIES_FOLLOWS_UP_TO) await store.raiseTo(key, top + 1);
  }
}

/**
 * The values with every absent numbered column given its next number. Run
 * after CHECK, immediately before the statement. Creates only.
 */
export async function claimSequences(
  rules: TableRules | null,
  action: WriteAction,
  target: ResolveTarget & { connectionId: string },
  values: Row,
  store: SequenceStore | undefined,
): Promise<Row> {
  if (action === 'create' && store !== undefined) await keepAhead(rules, target, values, store);
  const sequences = action === 'create' ? (rules?.sequences ?? []).filter((s) => !has(values, s.column)) : [];
  if (sequences.length === 0) return values;
  if (store === undefined) {
    throw new Error(`${target.table.id} numbers ${sequences[0]!.column}, and this write has no counter to number it from.`);
  }
  const out = { ...values };
  for (const sequence of sequences) {
    const next = await claimNext(sequence, target, sequenceKey(target.connectionId, target.table, sequence.column), store);
    out[sequence.column] = sequence.logicalType === 'text' || sequence.logicalType === 'varchar' ? String(next) : next;
    // The number as people read it, written with it: its prefix (the setting's, when a settings row names one) and its digits.
    const format = sequence.format;
    if (format !== undefined && !has(values, format.column)) {
      const set = format.prefixSetting === undefined ? undefined : await settingValue(target.db, format.prefixSetting, undefined);
      out[format.column] = `${typeof set === 'string' ? set : (format.prefix ?? '')}${String(next).padStart(format.pad, '0')}`;
    }
  }
  return out;
}

/** A series' next number, claimed. */
async function claimNext(sequence: ColumnSequence, target: ResolveTarget, key: string, store: SequenceStore): Promise<number> {
  const stood = seriesReadThisRun.value.has(key) ? seriesStoodAt.value.get(key) : undefined;
  if (stood !== undefined && (await store.claimAt?.(key, stood)) === true) {
    seriesStoodAt.value.set(key, stood + 1);
    return stood;
  }
  const counter = await store.read(key);
  if (counter === null) {
    const top = await largestNumber(target, sequence);
    await store.raiseTo(key, Math.max(sequence.start, top <= SERIES_FOLLOWS_UP_TO ? top + 1 : 0));
  } else if (!seriesReadThisRun.value.has(key)) {
    // A counter kept from before may be behind its table: rows restored from a backup, written by hand, or
    // left by an uninstall that dropped the table and an install that made it again. Read once, then trusted.
    const top = await largestNumber(target, sequence);
    if (counter.next <= top && top <= SERIES_FOLLOWS_UP_TO) await store.raiseTo(key, top + 1);
  }
  seriesReadThisRun.value.add(key);
  const next = await store.claim(key);
  seriesStoodAt.value.set(key, next + 1);
  return next;
}

/** A unique index refused the row, on any of the three engines. */
export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown };
  return e.code === '23505' || e.code === 'ER_DUP_ENTRY' || (typeof e.message === 'string' && e.message.includes('UNIQUE constraint failed'));
}
