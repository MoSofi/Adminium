// SPDX-License-Identifier: MIT
/**
 * LEDGERS AND POSTINGS.
 *
 * A ledger is an add-on's own set of tables that only Adminium writes, from
 * rows the add-on's code works out (stock movements, a gift card's spends).
 * The add-on declares it under `addOn.ledgers`: its receipt table, the tables
 * and columns that may be written, and its ACTIONS (use, receive, spend …) —
 * each with the inputs it takes, the rows it reads first and the rows a lock
 * is named by.
 *
 * A posting is the other half, declared on any table of any manifest
 * (`postings`): "when a row of this table reaches this point, hand these
 * columns to that action". An order line reserving stock at checkout and
 * taking it when the order is picked up is one posting with two points.
 *
 * This file holds the words and what one manifest can check of them by
 * itself. Whether a host's posting fits the ledger it names is checked with
 * both manifests at hand (`postingFitIssues`), at install and when an owner
 * stores a rule.
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file, so
 * that file may import this one.
 */
import { z } from 'zod';

import { hearingIssues, hearsIssues, hearsSchema, tellsIssues, tellsSchema } from './answers.js';
import { holdsPeopleIssues, holdsPeopleSchema } from './posted-people.js';
import { refSchema, scalarSchema, type ReferenceIssue } from './refs.js';

const kebab = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'a kebab-case id');
const addOnKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an add-on key');
const inputName = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'a snake_case name');
const readName = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'a snake_case name');
const stateName = z.string().min(1).max(40);

// ── limits ───────────────────────────────────────────────────────────────────

/** The most ledgers one add-on declares. */
export const LEDGERS_MAX = 4;
/** The most actions one ledger declares. */
export const LEDGER_ACTIONS_MAX = 24;
/** The most tables one ledger may write. */
export const LEDGER_WRITES_MAX = 12;
/** The most reads one action declares. */
export const LEDGER_READS_MAX = 10;
/** The most reads in a chain, each looking for what the one before it found. */
export const LEDGER_READS_DEEP = 4;
/** The most rows one read returns when it says no `limit`, and the most it may say. */
export const LEDGER_READ_ROWS = 1000;
export const LEDGER_READ_ROWS_MOST = 3000;
/** The most columns one read asks for. */
export const LEDGER_READ_COLUMNS_MAX = 40;
/** The most postings one table carries. */
export const POSTINGS_PER_TABLE = 6;

// ── the ledger ───────────────────────────────────────────────────────────────

/** What an action's input is: a link, a number, text, a day, a moment, a yes/no, a table's stored name, or a row of any table. */
export const LEDGER_INPUT_TYPES = ['link', 'link?', 'number', 'number?', 'decimal', 'decimal?', 'text', 'text?', 'date?', 'timestamp?', 'bool?', 'tableRef', 'rowRef', 'rowRef?'] as const;
export type LedgerInputType = (typeof LEDGER_INPUT_TYPES)[number];

/** Whether the input takes a row of any table, by its table's stored name and its key. */
export const rowInput = (type: LedgerInputType | undefined): boolean => type === 'rowRef' || type === 'rowRef?';

/** Whether a posting may leave the input unmapped. */
export const optionalInput = (type: LedgerInputType): boolean => type.endsWith('?');

/** The phases of a posting round: held, taken, given back. */
export const POSTING_PHASES = ['reserve', 'post', 'reverse'] as const;
export type PostingPhase = (typeof POSTING_PHASES)[number];

/**
 * Where a read's key comes from: an input of the action (`input.item`; a
 * `rowRef` input as `input.what.table` / `input.what.row`), a column of an
 * earlier read (`items.unit_id`), the source row (`source.table`,
 * `source.row`, `source.line`), the round's receipt (`receipt.id`), a column
 * of the add-on's settings row (`setting.low_below`), or what a price
 * question recorded (`uses.offer`, `uses.code`, `uses.voucher`).
 */
export const readFromSchema = z
  .string()
  .regex(
    /^(input\.[a-z][a-z0-9_]*(\.(table|row))?|source\.(table|row|line)|receipt\.id|setting\.[a-z][a-z0-9_]*|uses\.(offer|code|voucher)|[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*)$/,
    'input.<name>, <read>.<column>, source.table | source.row | source.line, receipt.id, setting.<column> or uses.offer | uses.code | uses.voucher',
  );

const readWhereSchema = z
  .object({ column: refSchema, eq: scalarSchema.optional(), in: z.array(scalarSchema).min(1).max(16).optional() })
  .strict()
  .refine((w) => (w.eq === undefined) !== (w.in === undefined), { message: 'a condition gives one of `eq` or `in`' });

/** One read an action makes before its code runs: rows of an own table, by up to three keys. */
export const ledgerReadSchema = z
  .object({
    as: readName,
    table: refSchema,
    /** Each key column and where its values come from; several sources are read together. */
    by: z.array(z.object({ column: refSchema, from: z.union([readFromSchema, z.array(readFromSchema).min(1).max(3)]) }).strict()).max(3),
    where: z.array(readWhereSchema).max(3).optional(),
    limit: z.number().int().min(1).max(LEDGER_READ_ROWS_MOST).optional(),
    /** The columns handed to the code, beside those Adminium needs itself ({@link readColumnsOf}). Left out: every one. */
    columns: z
      .array(refSchema)
      .min(1)
      .max(LEDGER_READ_COLUMNS_MAX)
      .refine((columns) => new Set(columns).size === columns.length, { message: 'a column is named once' })
      .optional(),
  })
  .strict();
export type LedgerRead = z.infer<typeof ledgerReadSchema>;

/**
 * The columns a read brings besides the table's key, or null when it brings
 * every one (it names none): those it names, and what Adminium itself goes by
 * — its own keys, what a later read, a lock, a decided amount's ceiling and
 * the `unavailable` switch take from it, what an answer's change of a row of
 * the table names it by (`changedBy`), and what a dry run judges a cap with
 * (`capped`).
 */
export function readColumnsOf(
  read: LedgerRead,
  action: Pick<LedgerAction, 'reads'> & Partial<Pick<LedgerAction, 'locks' | 'decides' | 'unavailable'>>,
  table: { changedBy?: readonly string[] | undefined; capped?: readonly string[] | undefined } = {},
): string[] | null {
  if (read.columns === undefined) return null;
  const out = new Set<string>([...read.columns, ...read.by.map((by) => by.column), ...(table.changedBy ?? []), ...(table.capped ?? [])]);
  for (const other of action.reads) {
    for (const from of other.by.flatMap((by) => by.from)) {
      const [head, name] = from.split('.') as [string, string];
      if (head === read.as) out.add(name);
    }
  }
  for (const lock of action.locks ?? []) if (lock.read === read.as) out.add(lock.column);
  for (const { max } of action.decides ?? []) if ('read' in max && max.read === read.as) out.add(max.column);
  const allow = action.unavailable?.allow;
  if (allow?.read === read.as) {
    out.add(allow.column);
    if (allow.unless?.rows !== undefined) out.add(allow.unless.rows.column);
  }
  return [...out];
}

/** What Adminium fills in for the action, between a floor of zero and a ceiling it reads itself. */
const decidesSchema = z
  .object({
    input: inputName,
    min: z.literal('0'),
    max: z.union([z.object({ input: inputName }).strict(), z.object({ read: readName, column: refSchema }).strict()]),
  })
  .strict();

/**
 * An input somebody types to prove who a person is (their address, the last
 * digits of their mobile), and the inputs that say who is asked about. What
 * is typed is counted before anything of the person is read, and a wrong one
 * stays counted: after a few, for that person or by that user, nothing more
 * is tried for a while.
 */
const proofSchema = z.object({ input: inputName, of: z.array(inputName).min(1).max(3) }).strict();

export const ledgerActionSchema = z
  .object({
    inputs: z.record(inputName, z.enum(LEDGER_INPUT_TYPES)),
    phases: z.array(z.enum(POSTING_PHASES)).min(1).max(3),
    reads: z.array(ledgerReadSchema).max(LEDGER_READS_MAX),
    /** What a lock is named by: a column of a read's rows, standing for a row of `table`. */
    locks: z.array(z.object({ read: readName, column: refSchema, table: refSchema }).strict()).min(1).max(4),
    decides: z.array(decidesSchema).min(1).max(4).optional(),
    proof: proofSchema.optional(),
    /** A reserve writes rows that expire: a posting into this action says until when. */
    holds: z.literal(true).optional(),
    /**
     * While the add-on cannot answer: a yes/no column of a read that lets the save through unplanned. `public`: a
     * save from outside (a guest, a customer, a browser's key) stands as well when the code was asked and failed;
     * without it such a save is refused, or an order made too large to be answered would pass every check. `unless`: a
     * setting of the add-on's under which its code would refuse what the column allows (for the rows whose `rows`
     * column says so, or for every row): what is newly taken does not stand under it when the code was asked and failed.
     */
    unavailable: z.object({ allow: z.object({ read: readName, column: refSchema, unless: z.object({ setting: refSchema, is: z.string().min(1).max(64), rows: z.object({ column: refSchema, is: z.string().min(1).max(64) }).strict().optional() }).strict().optional() }).strict(), public: z.literal(true).optional() }).strict().optional(),
    /**
     * A save into this action needs every row before it worked out (a stock count: what was sold must be in the books
     * it is laid beside). What waits is worked out at once; a save that would come before it is refused.
     */
    settledFirst: z.literal(true).optional(),
    /** The tables of the ledger's `writes` this action writes; absent, all of them. */
    writes: z.array(refSchema).min(1).max(LEDGER_WRITES_MAX).optional(),
    /**
     * An app's sample rows may post into this action, as a real row would: what it writes is listed with the
     * sample and leaves with it. The add-on's own code works the rows out, so no check of it is passed by. Never
     * an action that decides an amount (what a card may pay) or holds, and only its `post` phase is run.
     */
    sample: z.literal(true).optional(),
    /** What a posting into this action may hear of the row it wrote (`answers.ts`). */
    tells: tellsSchema.optional(),
    /** Which of the add-on's rows hold the person a posting is about, and what of them is theirs (`posted-people.ts`). */
    holdsPeople: holdsPeopleSchema.optional(),
    /**
     * A person may ask for a row that produced nothing to be worked out again, when they hold this right on
     * this table of the add-on: whoever may put its rows right by hand. Absent, nobody is asked for.
     */
    again: z.object({ table: refSchema, may: z.enum(['create', 'update']) }).strict().optional(),
  })
  .strict()
  .refine((a) => new Set(a.phases).size === a.phases.length, { message: 'a phase is listed once', path: ['phases'] })
  .refine((a) => new Set(a.reads.map((read) => read.as)).size === a.reads.length, { message: 'two reads share a name', path: ['reads'] });
export type LedgerAction = z.infer<typeof ledgerActionSchema>;

/**
 * The table a `link` input names a row of: the table of the action's read
 * that is keyed by its own primary key and fed by that input. Null when no
 * read says so (an input the add-on's code looks up by another column).
 * `keyOf` answers a table's primary-key column.
 */
export function linkInputTable(action: Pick<LedgerAction, 'inputs' | 'reads'>, input: string, keyOf: (table: string) => string | undefined): string | null {
  const type = action.inputs[input];
  if (type !== 'link' && type !== 'link?') return null;
  const fed = (from: string | readonly string[]): boolean => (typeof from === 'string' ? [from] : from).includes(`input.${input}`);
  return action.reads.find((read) => read.by.some((by) => fed(by.from) && by.column === keyOf(read.table)))?.table ?? null;
}

const writeScopeSchema = z
  .object({
    insert: z.array(refSchema).min(1).max(40).optional(),
    update: z.object({ by: z.array(refSchema).min(1).max(4), set: z.array(refSchema).min(1).max(20) }).strict().optional(),
  })
  .strict()
  .refine((scope) => scope.insert !== undefined || scope.update !== undefined, { message: 'a written table takes inserts, updates, or both' });

export const ledgerSchema = z
  .object({
    id: kebab,
    /** The receipt table: one row per source, line, posting, phase and round, written by Adminium alone. */
    receipts: refSchema,
    /** Which public answer a refusal becomes: out of stock, or a refused card. */
    refusal: z.enum(['stock', 'value']),
    writes: z.record(refSchema, writeScopeSchema).refine((writes) => Object.keys(writes).length >= 1 && Object.keys(writes).length <= LEDGER_WRITES_MAX, {
      message: `a ledger writes 1 to ${String(LEDGER_WRITES_MAX)} tables`,
    }),
    actions: z.record(kebab, ledgerActionSchema).refine((actions) => Object.keys(actions).length >= 1 && Object.keys(actions).length <= LEDGER_ACTIONS_MAX, {
      message: `a ledger declares 1 to ${String(LEDGER_ACTIONS_MAX)} actions`,
    }),
  })
  .strict();
export type Ledger = z.infer<typeof ledgerSchema>;

export const ledgersSchema = z
  .array(ledgerSchema)
  .min(1)
  .max(LEDGERS_MAX)
  .refine((ledgers) => new Set(ledgers.map((ledger) => ledger.id)).size === ledgers.length, { message: 'two ledgers share an id' });

// ── the posting ──────────────────────────────────────────────────────────────

/**
 * The moment a posting's phase fires: the row's own create; a move of its
 * state; a column reaching a value; a column being filled. Under `via` every
 * point but a create is judged on the parent row, unless it says `own`.
 */
export const postingPointSchema = z.union([
  z.object({ create: z.literal(true) }).strict(),
  z.object({ to: z.array(stateName).min(1).max(16), from: z.array(stateName).min(1).max(16).optional() }).strict(),
  z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(16), from: z.array(scalarSchema).min(1).max(16).optional(), own: z.literal(true).optional() }).strict(),
  z.object({ column: refSchema, set: z.literal(true), own: z.literal(true).optional() }).strict(),
]);
export type PostingPoint = z.infer<typeof postingPointSchema>;

/** What an input is filled from: a column of the row, the row itself, a column of the `via` parent, a setting of the add-on, or a fixed value. */
export const postingMappingSchema = z.union([
  refSchema,
  z.object({ row: z.literal(true) }).strict(),
  z.object({ parent: refSchema }).strict(),
  z.object({ setting: refSchema }).strict(),
  z.object({ value: scalarSchema }).strict(),
]);
export type PostingMapping = z.infer<typeof postingMappingSchema>;

const phaseSchema = z.object({ on: postingPointSchema }).strict();
/**
 * The give-back, with inputs of its own: read only then, from the row as it
 * is given back, so they are never frozen (whether the business called it
 * off). An input the posting hands over anyway is said in its `map` alone.
 */
const reversePhaseSchema = phaseSchema.extend({ map: z.record(inputName, postingMappingSchema).refine((map) => Object.keys(map).length > 0, { message: 'name one input at least' }).optional() }).strict();

export const postingSchema = z
  .object({
    id: kebab,
    into: z.object({ addOn: addOnKey, ledger: kebab, action: kebab }).strict(),
    /** The rule is live only while this feature's add-ons are there (an app's `addOns.features`). */
    needs: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'a feature id').optional(),
    /** This table's rows are lines of the row this foreign key names. */
    via: refSchema.optional(),
    reserve: phaseSchema.optional(),
    post: phaseSchema.optional(),
    reverse: reversePhaseSchema.optional(),
    map: z.record(inputName, postingMappingSchema),
    multipliers: z.record(inputName, postingMappingSchema).optional(),
    /** Until when a hold lasts; needed when the action holds. */
    heldUntil: postingMappingSchema.optional(),
    /** The save is refused while a sibling line has this column filled (a card never pays for a card). */
    refuses: z
      .array(z.object({ table: refSchema.optional(), via: refSchema.optional(), column: refSchema, set: z.literal(true) }).strict())
      .min(1)
      .max(4)
      .optional(),
    /** A line with this column filled is left out of every call (a voided line). */
    unlessSet: refSchema.optional(),
    /** Only such lines are handed over (a payment by card, not by cash). */
    only: z
      .union([
        z.object({ column: refSchema, eq: scalarSchema }).strict(),
        z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(16) }).strict(),
        z.object({ column: refSchema, set: z.literal(true) }).strict(),
      ])
      .optional(),
    /**
     * `"repost"`: while the posting stands, a change of a column it reads
     * (its `map`, its multipliers, `only`, `unlessSet`) gives the round back,
     * planned on the row as it was posted, and posts again on the row as it
     * is now (a member moved to a plan with another group leaves the old one
     * and joins the new). Without it such a change is refused while a round
     * is open. A row's own rule only (no `via`), with a `post` and a
     * `reverse` and no `reserve`.
     */
    onChange: z.literal('repost').optional(),
    /**
     * What became of the row at the add-on, written back onto it: a column of
     * this table → a column the action tells (`answers.ts`). Adminium alone
     * writes these columns, after the add-on's own save and whoever made it.
     */
    hears: hearsSchema.optional(),
    /**
     * The column of this table that keeps the receipt this posting's round
     * began with, written by Adminium in the same save. An answer reaches the
     * row that holds it and no other. Required beside `hears`.
     */
    receipt: refSchema.optional(),
  })
  .strict();
export type Posting = z.infer<typeof postingSchema>;

/** What a posting hands over at a phase: its `map`, and at the give-back the give-back's own inputs beside it. */
export function postingMapAt(posting: Pick<Posting, 'map' | 'reverse'>, phase: (typeof POSTING_PHASES)[number]): Posting['map'] {
  return phase === 'reverse' && posting.reverse?.map !== undefined ? { ...posting.reverse.map, ...posting.map } : posting.map;
}

/** The columns of its own row a posting reads: what it maps, multiplies by, holds until and is filtered by. */
export function postingReads(posting: Posting): string[] {
  const mapped = [...Object.values(posting.map), ...Object.values(posting.reverse?.map ?? {}), ...Object.values(posting.multipliers ?? {}), ...(posting.heldUntil === undefined ? [] : [posting.heldUntil])];
  return [...mapped.filter((mapping): mapping is string => typeof mapping === 'string'), ...(posting.via === undefined ? [] : [posting.via]), ...(posting.unlessSet === undefined ? [] : [posting.unlessSet]), ...(posting.only === undefined ? [] : [posting.only.column])];
}

export const postingsSchema = z
  .array(postingSchema)
  .min(1)
  .max(POSTINGS_PER_TABLE)
  .refine((postings) => new Set(postings.map((posting) => posting.id)).size === postings.length, { message: 'two postings of the table share an id' });

/** The owner's switch, stored apart from the rule so an app update never switches it back on. */
export const switchedOffSchema = z.object({ postings: z.array(kebab).max(POSTINGS_PER_TABLE), adjust: z.literal(true).optional() }).strict();
export type SwitchedOff = z.infer<typeof switchedOffSchema>;

// ── what one manifest can check ──────────────────────────────────────────────

/** What the checks read of a table. */
export interface LedgerTableShape {
  ref: string;
  columns: readonly {
    ref: string;
    type: string;
    role?: string | undefined;
    nullable?: boolean | undefined;
    enum?: readonly string[] | undefined;
    references?: string | undefined;
    maxLength?: number | undefined;
    rules?:
      | {
          rollup?: { balance?: { column: string } | undefined } | undefined;
          copy?: { follow?: unknown } | undefined;
          tableRef?: true | undefined;
        }
      | undefined;
  }[];
  states?: { column: string; initial: string; moves: Readonly<Record<string, readonly unknown[]>>; timed?: unknown } | undefined;
  postings?: readonly Posting[] | undefined;
}

/** Every state a table's `states` names. */
function statesOf(table: LedgerTableShape): Set<string> {
  const out = new Set<string>();
  if (table.states === undefined) return out;
  out.add(table.states.initial);
  for (const [from, moves] of Object.entries(table.states.moves)) {
    out.add(from);
    for (const move of moves) out.add(typeof move === 'string' ? move : String((move as { to: unknown }).to));
  }
  return out;
}

/** The columns of a table that are a balance another column's total keeps. */
function balanceColumns(table: LedgerTableShape): Set<string> {
  return new Set(table.columns.flatMap((column) => (column.rules?.rollup?.balance === undefined ? [] : [column.rules.rollup.balance.column])));
}

/**
 * Everything wrong with a table's postings that this manifest can see: its
 * points, its `via`, the columns it maps, and — for an add-on posting into
 * its own ledger — the fit with the action it names.
 */
export function postingIssues(
  table: LedgerTableShape,
  ctx: {
    /** This manifest's key and kind. */
    key: string;
    kind: 'app' | 'add-on';
    tables: ReadonlyMap<string, LedgerTableShape>;
    /** The add-ons the manifest names (`requires` and `suggests`). */
    named: ReadonlySet<string>;
    /** An app's `addOns.features`, by id, with the add-ons each needs. */
    features: ReadonlyMap<string, readonly string[]>;
    /** The manifest's own ledgers, when it is an add-on. */
    ledgers: readonly Ledger[];
  },
  at: (...rest: (string | number)[]) => (string | number)[],
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const has = (ref: string, of: LedgerTableShape = table) => of.columns.find((column) => column.ref === ref);
  (table.postings ?? []).forEach((posting, p) => {
    const here = (...rest: (string | number)[]) => at('postings', p, ...rest);

    // Where it goes.
    const own = posting.into.addOn === ctx.key;
    if (own && ctx.kind !== 'add-on') out.push({ path: here('into', 'addOn'), message: 'a posting goes into an add-on\'s ledger, not into the app itself' });
    if (!own && !ctx.named.has(posting.into.addOn)) {
      out.push({ path: here('into', 'addOn'), message: `"${posting.into.addOn}" is not an add-on this manifest names: add it to addOns.requires or addOns.suggests` });
    }
    if (posting.needs !== undefined) {
      const feature = ctx.features.get(posting.needs);
      if (feature === undefined) out.push({ path: here('needs'), message: `"${posting.needs}" is not one of the app's addOns.features` });
      else if (!feature.includes(posting.into.addOn)) out.push({ path: here('needs'), message: `the feature "${posting.needs}" does not need "${posting.into.addOn}", so it cannot switch this posting` });
    }

    // Whose rows the points are judged on.
    let parent: LedgerTableShape | undefined;
    if (posting.via !== undefined) {
      const link = has(posting.via);
      if (link === undefined || link.type !== 'fk' || link.references === undefined) {
        out.push({ path: here('via'), message: `"${table.ref}.${posting.via}" is not a foreign key of the table, so its rows are no lines of anything` });
      } else {
        parent = ctx.tables.get(link.references);
        if (parent === undefined) out.push({ path: here('via'), message: `"${link.references}" is not one of this manifest's tables` });
      }
    }
    if (posting.reserve === undefined && posting.post === undefined) out.push({ path: here(), message: 'a posting declares when it reserves, when it posts, or both' });
    if (posting.onChange === 'repost') {
      if (posting.via !== undefined) out.push({ path: here('onChange'), message: 'a posting of lines ("via") is never posted again on a change: only a row\'s own posting is' });
      if (posting.reserve !== undefined) out.push({ path: here('onChange'), message: 'a posting that holds first ("reserve") is never posted again on a change' });
      if (posting.post === undefined || posting.reverse === undefined) out.push({ path: here('onChange'), message: 'a posting posted again on a change says when it posts ("post") and when it is given back ("reverse")' });
    }

    for (const phase of POSTING_PHASES) {
      const point = posting[phase]?.on;
      if (point === undefined) continue;
      const path = here(phase, 'on');
      if ('create' in point) continue;
      if ('own' in point && point.own === true && posting.via === undefined) {
        out.push({ path: [...path, 'own'], message: '"own" judges a point on the line itself: it is said under "via"' });
      }
      // Under `via` a point is the parent's, unless it says it is the line's own.
      const judged = posting.via !== undefined && !('own' in point && point.own === true) ? parent : table;
      if (judged === undefined) continue;
      if ('to' in point) {
        if (judged.states === undefined) {
          out.push({ path: [...path, 'to'], message: `"${judged.ref}" declares no states to move between: name a column and its values instead ({"column": …, "in": […]})` });
          continue;
        }
        const states = statesOf(judged);
        for (const state of [...point.to, ...(point.from ?? [])]) {
          if (!states.has(state)) out.push({ path, message: `"${state}" is not a state of "${judged.ref}"` });
        }
        continue;
      }
      const column = has(point.column, judged);
      if (column === undefined) {
        out.push({ path: [...path, 'column'], message: `"${judged.ref}" has no column "${point.column}"` });
      } else if ('set' in point) {
        if (column.nullable !== true) out.push({ path: [...path, 'column'], message: `"${judged.ref}.${point.column}" is never empty, so it is never "set": make it nullable` });
        if (phase === 'reverse' && 'from' in point) out.push({ path, message: 'a column being set has no "from"' });
      }
    }

    // What it maps.
    const mapped = (mapping: PostingMapping, path: (string | number)[], what: string) => {
      if (typeof mapping === 'string') {
        const column = has(mapping);
        if (column === undefined) {
          out.push({ path, message: `"${table.ref}" has no column "${mapping}"` });
          return;
        }
        if (balanceColumns(table).has(mapping) || column.rules?.rollup !== undefined) {
          out.push({ path, message: `"${table.ref}.${mapping}" is a total Adminium settles in the same save, so ${what} is not read from it` });
        } else if (column.rules?.copy?.follow !== undefined) {
          out.push({ path, message: `"${table.ref}.${mapping}" follows another row and is settled in the same save, so ${what} is not read from it` });
        }
        return;
      }
      if ('parent' in mapping) {
        if (posting.via === undefined) out.push({ path, message: 'a column of the parent is read under "via"' });
        else if (parent !== undefined && has(mapping.parent, parent) === undefined) out.push({ path, message: `"${parent.ref}" has no column "${mapping.parent}"` });
      }
    };
    for (const [input, mapping] of Object.entries(posting.map)) mapped(mapping, here('map', input), `the input "${input}"`);
    for (const [input, mapping] of Object.entries(posting.reverse?.map ?? {})) mapped(mapping, here('reverse', 'map', input), `the input "${input}"`);
    for (const [name, mapping] of Object.entries(posting.multipliers ?? {})) mapped(mapping, here('multipliers', name), `the multiplier "${name}"`);
    if (posting.heldUntil !== undefined) {
      mapped(posting.heldUntil, here('heldUntil'), 'how long a hold lasts');
      // A hold ends at a moment a row keeps: nothing else can be read as one, and a hold with no end is never given back.
      if (typeof posting.heldUntil !== 'string' && !('parent' in posting.heldUntil)) out.push({ path: here('heldUntil'), message: 'how long a hold lasts is read from a column of the row, or of the row its lines belong to ({"parent": …})' });
    }

    if (posting.unlessSet !== undefined && has(posting.unlessSet) === undefined) out.push({ path: here('unlessSet'), message: `"${table.ref}" has no column "${posting.unlessSet}"` });
    if (posting.only !== undefined && has(posting.only.column) === undefined) out.push({ path: here('only', 'column'), message: `"${table.ref}" has no column "${posting.only.column}"` });
    (posting.refuses ?? []).forEach((refusal, r) => {
      const path = here('refuses', r);
      if ((refusal.table === undefined) !== (refusal.via === undefined)) {
        out.push({ path, message: 'lines of another table are named by that table and its foreign key to the same parent ("table" and "via" together)' });
        return;
      }
      const sibling = refusal.table === undefined ? table : ctx.tables.get(refusal.table);
      if (sibling === undefined) {
        out.push({ path: [...path, 'table'], message: `"${String(refusal.table)}" is not one of this manifest's tables` });
        return;
      }
      if (posting.via === undefined) out.push({ path, message: 'sibling lines are lines of one parent: said under "via"' });
      if (has(refusal.column, sibling) === undefined) out.push({ path: [...path, 'column'], message: `"${sibling.ref}" has no column "${refusal.column}"` });
      if (refusal.via !== undefined) {
        const link = has(refusal.via, sibling);
        if (link === undefined || link.type !== 'fk' || (parent !== undefined && link.references !== parent.ref)) {
          out.push({ path: [...path, 'via'], message: `"${sibling.ref}.${refusal.via}" is not a foreign key to the same parent` });
        }
      }
    });

    // An add-on posting into its own ledger: the action is at hand.
    if (own && ctx.kind === 'add-on') {
      const ledger = ctx.ledgers.find((candidate) => candidate.id === posting.into.ledger);
      if (ledger === undefined) out.push({ path: here('into', 'ledger'), message: `this add-on declares no ledger "${posting.into.ledger}"` });
      else {
        out.push(...postingFitIssues(posting, ledger, { timed: parentTimed(posting, table, parent), typeOf: (mapping) => (typeof mapping === 'string' ? has(mapping)?.type : 'parent' in mapping && parent !== undefined ? has(mapping.parent, parent)?.type : undefined) }).map((issue) => ({ path: here(...issue.path), message: issue.message })));
        const action = ledger.actions[posting.into.action];
        if (action !== undefined && posting.hears !== undefined) {
          const side = (of: LedgerTableShape | undefined) => (ref: string) => {
            const column = of?.columns.find((one) => one.ref === ref);
            return column === undefined ? undefined : { type: column.type, values: column.enum, maxLength: (column as { maxLength?: number }).maxLength };
          };
          for (const issue of hearingIssues(posting.hears, { name: posting.into.action, tells: action.tells }, { told: side(action.tells === undefined ? undefined : ctx.tables.get(action.tells.table)), hearing: side(table) })) {
            // A column that is not there is said below, once.
            if (has(issue.column) !== undefined) out.push({ path: here('hears', issue.column), message: issue.message });
          }
        }
      }
    }
  });
  if ((table.postings ?? []).some((posting) => posting.hears !== undefined || posting.receipt !== undefined)) {
    const postings = (table.postings ?? []).map((posting) => ({ id: posting.id, hears: posting.hears, receipt: posting.receipt, reads: postingReads(posting) }));
    for (const issue of hearsIssues({ ref: table.ref, columns: table.columns as Parameters<typeof hearsIssues>[0]['columns'], states: table.states, postings })) out.push({ path: at('postings', issue.posting, ...issue.path), message: issue.message });
  }
  return out;
}

/** A moment as text, with its zone. */
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** What a `timestamp?` input takes, for the refusal of anything else. */
export const MOMENT_WANTED = 'takes a moment: a column that keeps a date and a time, or {"value": …} with its time zone ("2026-05-01T08:00:00Z")';

/** Whether a mapping gives a moment, as far as the caller can say what its column keeps. */
export function givesMoment(mapping: PostingMapping, typeOf: ((mapping: PostingMapping) => string | undefined) | undefined): boolean {
  if (typeof mapping === 'object' && 'row' in mapping) return false;
  if (typeof mapping === 'object' && 'value' in mapping) return typeof mapping.value === 'string' && MOMENT.test(mapping.value) && !Number.isNaN(Date.parse(mapping.value));
  const type = typeOf?.(mapping);
  return type === undefined || type === 'timestamptz' || type === 'timestamp';
}

/** Whether the row a posting's points are judged on moves by itself in time (`states.timed`). */
function parentTimed(posting: Posting, table: LedgerTableShape, parent: LedgerTableShape | undefined): boolean {
  const judged = posting.via === undefined ? table : parent;
  return judged?.states?.timed !== undefined;
}

/**
 * Whether a posting fits the ledger action it names: the action exists, every
 * input it needs is mapped and nothing else is, its phases are ones the
 * action has, and a hold has an end.
 *
 * `timed`: whether the judged row's table moves by itself in time — a round
 * that Adminium decides at the create must be given back by something.
 * `typeOf`: the type of the column a mapping names, where the caller has the
 * tables at hand; a moment is read of a column that keeps one.
 */
export function postingFitIssues(posting: Posting, ledger: Ledger, facts: { timed: boolean; typeOf?: (mapping: PostingMapping) => string | undefined }): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const action = ledger.actions[posting.into.action];
  if (action === undefined) {
    out.push({ path: ['into', 'action'], message: `the ledger "${ledger.id}" has no action "${posting.into.action}": it has ${Object.keys(ledger.actions).map((name) => `"${name}"`).join(', ')}` });
    return out;
  }
  for (const [input, type] of Object.entries(action.inputs)) {
    const decided = (action.decides ?? []).some((rule) => rule.input === input);
    if (posting.map[input] === undefined && !optionalInput(type) && !decided) {
      out.push({ path: ['map'], message: `the action "${posting.into.action}" needs "${input}" (${type}): map it to a column, {"row": true}, {"parent": …}, {"setting": …} or {"value": …}` });
    }
  }
  for (const [at, map] of [[['map'], posting.map], [['reverse', 'map'], posting.reverse?.map ?? {}]] as const) {
    for (const [input, mapping] of Object.entries(map)) {
      if (action.inputs[input] === 'timestamp?' && !givesMoment(mapping, facts.typeOf)) out.push({ path: [...at, input], message: `"${input}" ${MOMENT_WANTED}` });
    }
  }
  for (const input of Object.keys(posting.map)) {
    if (action.inputs[input] === undefined) out.push({ path: ['map', input], message: `the action "${posting.into.action}" takes no input "${input}"` });
  }
  for (const input of Object.keys(posting.reverse?.map ?? {})) {
    if (action.inputs[input] === undefined) out.push({ path: ['reverse', 'map', input], message: `the action "${posting.into.action}" takes no input "${input}"` });
    else if (posting.map[input] !== undefined) out.push({ path: ['reverse', 'map', input], message: `"${input}" is handed over by the posting itself ("map"): the give-back names only inputs of its own` });
    else if ((action.decides ?? []).some((rule) => rule.input === input)) out.push({ path: ['reverse', 'map', input], message: `"${input}" is decided by Adminium when it is taken: the give-back does not say it` });
  }
  for (const phase of POSTING_PHASES) {
    if (posting[phase] !== undefined && !action.phases.includes(phase)) {
      out.push({ path: [phase], message: `the action "${posting.into.action}" has no "${phase}" phase` });
    }
  }
  if (action.holds === true) {
    if (posting.reverse === undefined) out.push({ path: ['reverse'], message: `the action "${posting.into.action}" holds: say when the hold is given back ("reverse")` });
    if (posting.reserve !== undefined && posting.heldUntil === undefined) out.push({ path: ['heldUntil'], message: `the action "${posting.into.action}" holds: say until when ("heldUntil")` });
  }
  if (posting.onChange === 'repost' && action.decides !== undefined) {
    out.push({ path: ['onChange'], message: `the action "${posting.into.action}" decides an amount: it is never posted again on a change` });
  }
  if (action.decides !== undefined) {
    const onCreate = [posting.reserve, posting.post].some((phase) => phase !== undefined && 'create' in phase.on);
    if (onCreate && posting.reverse === undefined) out.push({ path: ['reverse'], message: 'an amount Adminium decides at the create is given back by something: declare "reverse"' });
    if (onCreate && posting.heldUntil === undefined && !facts.timed) {
      out.push({ path: ['heldUntil'], message: 'an amount Adminium decides at the create needs an end: a timed move of the row\'s state that reaches the reverse point, or "heldUntil"' });
    }
    // An input another input caps is read from the parent's balance.
    for (const rule of action.decides) {
      if ('input' in rule.max && posting.map[rule.max.input] === undefined) {
        out.push({ path: ['map'], message: `"${rule.input}" is decided up to "${rule.max.input}": map "${rule.max.input}" to what is still due ({"parent": <the balance column>})` });
      }
    }
  }
  return out;
}

// ── the receipt table ────────────────────────────────────────────────────────

/** The columns of a receipt table Adminium keys by, in key order. */
export const RECEIPT_KEY = ['source_table', 'source_row', 'source_line', 'posting', 'phase', 'round'] as const;

/** Every column of a receipt table, with the type it must have. `held_until` is the one that may be empty. */
export const RECEIPT_COLUMNS: Readonly<Record<string, { type: readonly string[]; nullable?: true; enum?: readonly string[]; tableRef?: true }>> = {
  source_table: { type: ['text'], tableRef: true },
  source_row: { type: ['text'] },
  source_line: { type: ['text'] },
  line_table: { type: ['text'], tableRef: true },
  ledger: { type: ['text'] },
  action: { type: ['text'] },
  posting: { type: ['text'] },
  phase: { type: ['enum'], enum: POSTING_PHASES },
  round: { type: ['int'] },
  state: { type: ['enum'], enum: ['planned', 'unplanned'] },
  rows: { type: ['int'] },
  add_on_version: { type: ['text'] },
  origin: { type: ['enum'], enum: ['staff', 'public', 'system'] },
  by: { type: ['text'] },
  at: { type: ['timestamptz'] },
  held_until: { type: ['timestamptz'], nullable: true },
};

/**
 * Whether a table is a receipt table as Adminium writes one: exactly the
 * columns of `RECEIPT_COLUMNS` beside its key, each of its type, none but
 * `held_until` nullable, and a bounded width on every text column of the key.
 */
export function receiptTableIssues(table: LedgerTableShape, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const columns = new Map(table.columns.map((column) => [column.ref, column]));
  for (const [name, want] of Object.entries(RECEIPT_COLUMNS)) {
    const column = columns.get(name);
    if (column === undefined) {
      out.push({ path: at('columns'), message: `a receipt table has a column "${name}" (${want.type.join(' or ')})` });
      continue;
    }
    const c = table.columns.indexOf(column);
    if (!want.type.includes(column.type)) out.push({ path: at('columns', c, 'type'), message: `"${table.ref}.${name}" is ${want.type.join(' or ')}, not ${column.type}` });
    if (want.enum !== undefined && (column.enum === undefined || want.enum.some((value) => !column.enum!.includes(value)) || column.enum.length !== want.enum.length)) {
      out.push({ path: at('columns', c, 'enum'), message: `"${table.ref}.${name}" takes exactly ${want.enum.map((value) => `"${value}"`).join(', ')}` });
    }
    if ((column.nullable === true) !== (want.nullable === true)) {
      out.push({ path: at('columns', c, 'nullable'), message: want.nullable === true ? `"${table.ref}.${name}" is empty while nothing is held: make it nullable` : `"${table.ref}.${name}" is part of every receipt: it is never nullable` });
    }
    if (column.type === 'text' && column.maxLength === undefined) out.push({ path: at('columns', c, 'maxLength'), message: `"${table.ref}.${name}" needs a maxLength: Adminium indexes it` });
    if (want.tableRef === true && column.rules?.tableRef !== true) out.push({ path: at('columns', c, 'rules'), message: `"${table.ref}.${name}" holds a table's stored name: give it rules.tableRef` });
  }
  for (const column of table.columns) {
    if (column.role === 'pk' || RECEIPT_COLUMNS[column.ref] !== undefined) continue;
    out.push({ path: at('columns', table.columns.indexOf(column)), message: `a receipt table holds what Adminium writes and nothing else: take out "${column.ref}"` });
  }
  return out;
}

// ── a ledger stays inside its own tables ─────────────────────────────────────

/** What the scope checks read of a table, beyond {@link LedgerTableShape}. */
export interface LedgerScopeTable extends LedgerTableShape {
  columns: readonly (LedgerTableShape['columns'][number] & {
    unique?: true | undefined;
    rules?:
      | (NonNullable<LedgerTableShape['columns'][number]['rules']> & {
          rollup?: { from?: string; cap?: true | undefined; balance?: { column: string; minus?: readonly string[] | undefined } | undefined } | undefined;
          formula?: unknown;
          stamp?: unknown;
          sequence?: { gapless?: true | undefined } | undefined;
          code?: unknown;
          copy?: { follow?: unknown } | undefined;
        })
      | undefined;
  })[];
  unique?: readonly (readonly string[])[] | undefined;
  booking?: unknown;
  capacity?: unknown;
}

export const LEDGER_ISSUE_CODES = [
  'LEDGER_OUT_OF_SCOPE',
  'LEDGER_WRITES_DECIDED',
  'LEDGER_UPDATE_KEY',
  'LEDGER_READ_CHAIN',
  'LEDGER_LOCK',
  'LEDGER_TABLE_GUARDED',
  'LEDGER_DECIDES_TYPE',
  'LEDGER_SAMPLE',
  'LEDGER_TELLS',
  'LEDGER_HOLDS_PEOPLE',
  'LEDGER_AGAIN',
  'LEDGER_PROOF',
  'LEDGER_SETTLED',
] as const;
export type LedgerIssueCode = (typeof LEDGER_ISSUE_CODES)[number];

export interface LedgerIssue {
  code: LedgerIssueCode;
  path: (string | number)[];
  message: string;
}

/** The kinds of a table's limits, however it spells them (one rule, or a list). */
function capacityKinds(capacity: unknown): string[] {
  if (capacity === undefined || capacity === null) return [];
  const rules = Array.isArray(capacity) ? capacity : [capacity];
  return rules.map((rule) => String((rule as { kind?: unknown }).kind ?? 'slot'));
}

/**
 * Everything that would let a ledger reach outside what it declares: a table
 * that is not the add-on's own, a written column Adminium decides, an update
 * that could name more than one row, a read whose key comes from nowhere, a
 * capped total nobody locks, a table another guard already rules, an amount
 * decided that is no number.
 *
 * `addOn.scopes` grants nothing and refuses nothing at run time; a ledger is
 * bounded by these checks and by the same ones made again on every answer.
 */
export function ledgerIssues(m: { tables: readonly LedgerScopeTable[]; ledgers: readonly Ledger[]; settingsTable?: string | undefined }): LedgerIssue[] {
  const out: LedgerIssue[] = [];
  const tables = new Map(m.tables.map((table) => [table.ref, table]));
  const column = (table: LedgerScopeTable | undefined, ref: string) => table?.columns.find((candidate) => candidate.ref === ref);
  const settings = m.settingsTable === undefined ? undefined : tables.get(m.settingsTable);

  /** The tables whose capped total a row of `ref` feeds: the parent, with the total's column. */
  const cappedParents = (ref: string): LedgerScopeTable[] =>
    m.tables.filter((parent) =>
      parent.columns.some((candidate) => {
        const rollup = candidate.rules?.rollup;
        if (rollup?.from !== ref) return false;
        // Capped itself, or taken away in a balance another capped total keeps.
        return rollup.cap === true || parent.columns.some((other) => other.rules?.rollup?.cap === true && other.rules.rollup.balance?.minus?.includes(candidate.ref) === true);
      }),
    );

  m.ledgers.forEach((ledger, l) => {
    const at = (...rest: (string | number)[]) => ['addOn', 'ledgers', l, ...rest];
    const outside = (ref: string, path: (string | number)[], what: string) => {
      if (tables.has(ref)) return false;
      out.push({ code: 'LEDGER_OUT_OF_SCOPE', path, message: `${what} "${ref}" is not one of this add-on's own tables: a ledger reads and writes its own tables and no others` });
      return true;
    };

    // Rule 1 (the receipt table), and rule 6: a ledger table is ruled by its ledger alone.
    outside(ledger.receipts, at('receipts'), 'the receipt table');
    for (const [ref, scope] of Object.entries(ledger.writes)) {
      const path = at('writes', ref);
      if (outside(ref, path, 'the written table')) continue;
      const table = tables.get(ref)!;
      if (ref === ledger.receipts) out.push({ code: 'LEDGER_OUT_OF_SCOPE', path, message: `"${ref}" is the receipt table, which Adminium alone writes: take it out of "writes"` });
      if (table.booking !== undefined) out.push({ code: 'LEDGER_TABLE_GUARDED', path, message: `"${ref}" carries a booking rule, so it cannot be a ledger table` });
      if ((table as { occupies?: unknown }).occupies !== undefined) out.push({ code: 'LEDGER_TABLE_GUARDED', path, message: `"${ref}" carries an occupies rule, so it cannot be a ledger table` });
      const kinds = capacityKinds(table.capacity).filter((kind) => kind === 'slot' || kind === 'night');
      if (kinds.length > 0) out.push({ code: 'LEDGER_TABLE_GUARDED', path, message: `"${ref}" carries a ${kinds[0]} limit, so it cannot be a ledger table (a parent limit may stay)` });
      const gapless = table.columns.find((candidate) => candidate.rules?.sequence?.gapless === true);
      if (gapless !== undefined) out.push({ code: 'LEDGER_TABLE_GUARDED', path, message: `"${ref}.${gapless.ref}" is numbered without gaps, so "${ref}" cannot be a ledger table` });

      // A row an answer adds is linked to the receipt of the call that added it: Adminium fills the link, the table declares it.
      if (scope.insert !== undefined) {
        const link = column(table, 'receipt_id');
        if (link === undefined || link.nullable !== true) {
          out.push({ code: 'LEDGER_TABLE_GUARDED', path: [...path, 'insert'], message: `"${ref}" takes rows an answer adds, so it carries "receipt_id": a link to "${ledger.receipts}" that may be empty` });
        }
      }

      // Rule 2: what an answer may write is never what Adminium decides.
      const decided = (ref2: string): string | null => {
        const found = column(table, ref2);
        if (found === undefined) return `"${ref}" has no column "${ref2}"`;
        if (found.role === 'pk') return `"${ref}.${ref2}" is the table's key`;
        if (ref2 === 'receipt_id') return `"${ref}.receipt_id" links a row to its receipt, which Adminium fills`;
        const rules = found.rules;
        for (const rule of ['rollup', 'formula', 'stamp', 'sequence', 'code', 'copy'] as const) if (rules?.[rule] !== undefined) return `"${ref}.${ref2}" is decided by its ${rule} rule`;
        if (table.columns.some((other) => other.rules?.rollup?.balance?.column === ref2)) return `"${ref}.${ref2}" is a balance Adminium keeps`;
        return null;
      };
      (scope.insert ?? []).forEach((ref2, i) => {
        // The one exception: a code its own rule lets a ledger's answer bring, on a row the answer adds (never on a change).
        if ((column(table, ref2)?.rules?.code as { givenByLedger?: unknown } | undefined)?.givenByLedger === true) return;
        const why = decided(ref2);
        if (why !== null) out.push({ code: 'LEDGER_WRITES_DECIDED', path: [...path, 'insert', i], message: `${why}: an answer never writes it` });
      });
      (scope.update?.set ?? []).forEach((ref2, i) => {
        const why = decided(ref2);
        if (why !== null) out.push({ code: 'LEDGER_WRITES_DECIDED', path: [...path, 'update', 'set', i], message: `${why}: an answer never writes it` });
      });
      // Rule 3: an update names one row — by the table's key, or by one of its unique sets.
      if (scope.update !== undefined) {
        const by = [...scope.update.by].sort().join('\u0000');
        const key = table.columns.filter((candidate) => candidate.role === 'pk').map((candidate) => candidate.ref);
        const sets = [key, ...table.columns.filter((candidate) => candidate.unique === true).map((candidate) => [candidate.ref]), ...(table.unique ?? []).map((set) => [...set])];
        if (!sets.some((set) => set.length > 0 && [...set].sort().join('\u0000') === by)) {
          out.push({ code: 'LEDGER_UPDATE_KEY', path: [...path, 'update', 'by'], message: `an update names one row of "${ref}": by its key (${key.join(', ') || 'none'}) or by one of its unique sets, not by ${scope.update.by.join(', ')}` });
        }
      }
    }

    for (const [name, action] of Object.entries(ledger.actions)) {
      const here = (...rest: (string | number)[]) => at('actions', name, ...rest);
      const written = action.writes ?? Object.keys(ledger.writes);
      (action.writes ?? []).forEach((ref, i) => {
        if (ledger.writes[ref] === undefined) out.push({ code: 'LEDGER_OUT_OF_SCOPE', path: here('writes', i), message: `the action "${name}" writes "${ref}", which the ledger's "writes" does not list` });
      });

      // Rule 4: every key of a read comes from something known before it.
      const readTables = new Map<string, LedgerScopeTable | undefined>();
      /** How many reads deep a read is: one more than the deepest read it takes a key from. */
      const depth = new Map<string, number>();
      action.reads.forEach((read, r) => {
        const path = here('reads', r);
        const table = outside(read.table, [...path, 'table'], 'the read table') ? undefined : tables.get(read.table);
        if (read.by.length === 0) out.push({ code: 'LEDGER_READ_CHAIN', path: [...path, 'by'], message: `the read "${read.as}" names no key: a ledger read finds its rows by at least one column` });
        let deepest = 0;
        read.by.forEach((by, b) => {
          const at2 = [...path, 'by', b];
          if (table !== undefined && column(table, by.column) === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'column'], message: `"${read.table}" has no column "${by.column}"` });
          for (const from of Array.isArray(by.from) ? by.from : [by.from]) {
            const [head, name2, part] = from.split('.') as [string, string, string | undefined];
            if (head === 'input') {
              const type = action.inputs[name2];
              if (type === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"${from}": the action "${name}" takes no input "${name2}"` });
              else if ((part !== undefined) !== rowInput(type)) {
                out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: rowInput(type) ? `"${name2}" is a row of any table: read it as "input.${name2}.table" or "input.${name2}.row"` : `"${name2}" is ${type}: read it as "input.${name2}"` });
              }
            } else if (head === 'source' || head === 'uses') {
              // The fixed words: the source row, and what a price question recorded.
            } else if (head === 'receipt') {
              if (!action.phases.includes('reverse')) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"receipt.id" is the round being given back: the action "${name}" has no "reverse" phase` });
            } else if (head === 'setting') {
              if (settings === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"${from}": this add-on declares no settings table (addOn.settingsTable)` });
              else if (column(settings, name2) === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"${from}": "${settings.ref}" has no column "${name2}"` });
            } else if (!readTables.has(head)) {
              out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"${from}": no read named "${head}" comes before "${read.as}"` });
            } else {
              const earlier = readTables.get(head);
              if (earlier !== undefined && column(earlier, name2) === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...at2, 'from'], message: `"${from}": "${earlier.ref}" has no column "${name2}"` });
              deepest = Math.max(deepest, depth.get(head) ?? 1);
            }
          }
        });
        for (const [w, condition] of (read.where ?? []).entries()) {
          if (table !== undefined && column(table, condition.column) === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...path, 'where', w, 'column'], message: `"${read.table}" has no column "${condition.column}"` });
        }
        for (const [w, ref] of (read.columns ?? []).entries()) {
          if (table !== undefined && column(table, ref) === undefined) out.push({ code: 'LEDGER_READ_CHAIN', path: [...path, 'columns', w], message: `"${read.table}" has no column "${ref}"` });
        }
        if (deepest + 1 > LEDGER_READS_DEEP) out.push({ code: 'LEDGER_READ_CHAIN', path, message: `the read "${read.as}" is ${String(deepest + 1)} reads deep: a chain of reads is at most ${String(LEDGER_READS_DEEP)}` });
        readTables.set(read.as, table);
        depth.set(read.as, deepest + 1);
      });
      if (action.settledFirst === true) {
        if (action.unavailable !== undefined) out.push({ code: 'LEDGER_SETTLED', path: here('settledFirst'), message: `the action "${name}" may stand without an answer (\`unavailable\`), so it cannot need every row before it to have one` });
        if (!action.phases.some((phase) => phase !== 'reverse')) out.push({ code: 'LEDGER_SETTLED', path: here('settledFirst'), message: `the action "${name}" only gives back: a giving back waits for nothing` });
      }
      const allow = action.unavailable?.allow;
      if (allow !== undefined) {
        const read = readTables.get(allow.read);
        const flag = column(read, allow.column);
        if (!readTables.has(allow.read)) out.push({ code: 'LEDGER_READ_CHAIN', path: here('unavailable', 'allow', 'read'), message: `the action "${name}" has no read "${allow.read}"` });
        else if (read !== undefined && (flag === undefined || !(flag.type === 'bool' || flag.type === 'int') || flag.nullable === true)) {
          out.push({ code: 'LEDGER_READ_CHAIN', path: here('unavailable', 'allow', 'column'), message: `"${read.ref}.${allow.column}" says yes or no for every row: a bool, or a whole number 0 or 1, that is not nullable` });
        }
        const { unless } = allow;
        if (unless !== undefined && (settings === undefined || column(settings, unless.setting) === undefined)) {
          out.push({ code: 'LEDGER_READ_CHAIN', path: here('unavailable', 'allow', 'unless', 'setting'), message: settings === undefined ? `"${unless.setting}": this add-on declares no settings table (addOn.settingsTable)` : `"${settings.ref}" has no column "${unless.setting}"` });
        }
        if (unless?.rows !== undefined && read !== undefined && column(read, unless.rows.column) === undefined) {
          out.push({ code: 'LEDGER_READ_CHAIN', path: here('unavailable', 'allow', 'unless', 'rows', 'column'), message: `"${read.ref}" has no column "${unless.rows.column}"` });
        }
      }

      // Rule 5: what a lock is named by, and every capped total the action's rows feed.
      const locked = new Set<string>();
      action.locks.forEach((lock, k) => {
        const path = here('locks', k);
        if (!readTables.has(lock.read)) {
          out.push({ code: 'LEDGER_LOCK', path: [...path, 'read'], message: `the action "${name}" has no read "${lock.read}" to name a lock by` });
        } else {
          const read = readTables.get(lock.read);
          if (read !== undefined && column(read, lock.column) === undefined) out.push({ code: 'LEDGER_LOCK', path: [...path, 'column'], message: `"${read.ref}" has no column "${lock.column}"` });
        }
        if (!outside(lock.table, [...path, 'table'], 'the locked table')) locked.add(lock.table);
      });
      for (const ref of written) {
        if (!tables.has(ref)) continue;
        for (const parent of cappedParents(ref)) {
          // The parent itself, or a table it always belongs to (an item stands for all of its levels).
          const stands = [parent.ref, ...parent.columns.filter((candidate) => candidate.type === 'fk' && candidate.nullable !== true && candidate.references !== undefined).map((candidate) => candidate.references as string)];
          if (stands.some((candidate) => locked.has(candidate))) continue;
          out.push({ code: 'LEDGER_LOCK', path: here('locks'), message: `the action "${name}" writes "${ref}", whose rows a capped total of "${parent.ref}" adds up: lock "${parent.ref}"${stands.length > 1 ? ` (or ${stands.slice(1).map((candidate) => `"${candidate}"`).join(', ')}, which it always belongs to)` : ''}` });
        }
      }

      // A sample's rows post only what a plain sale would: never an amount Adminium decides for a card, never a hold.
      if (action.sample === true) {
        if (action.decides !== undefined) out.push({ code: 'LEDGER_SAMPLE', path: here('sample'), message: `the action "${name}" decides an amount a card may pay: a sample's rows never post into it` });
        if (action.holds === true) out.push({ code: 'LEDGER_SAMPLE', path: here('sample'), message: `the action "${name}" holds until a time: a sample's rows never post into it` });
        if (!action.phases.includes('post')) out.push({ code: 'LEDGER_SAMPLE', path: here('sample'), message: `the action "${name}" has no "post" phase, the only one a sample's rows run` });
      }

      // What it tells of its row: a row it added, and columns a move of which is heard.
      if (action.tells !== undefined) {
        for (const issue of tellsIssues(action.tells, { action: name, tables: tables as unknown as Parameters<typeof tellsIssues>[1]['tables'], written, inserts: (ref) => ledger.writes[ref]?.insert !== undefined })) {
          out.push({ code: 'LEDGER_TELLS', path: here('tells', ...issue.path), message: issue.message });
        }
      }

      // Which of its rows hold a person: an erasure finds them by the receipts, and by the links between them.
      if (action.again !== undefined) {
        const { table: right } = action.again;
        if (!outside(right, here('again', 'table'), 'the table whose right "again" asks for') && right === ledger.receipts) {
          out.push({ code: 'LEDGER_AGAIN', path: here('again', 'table'), message: `"${right}" is the receipt table, which nobody writes by hand: name the table whoever corrects the rows writes` });
        }
        // Only what is taken, plainly: a hold runs out by itself, and an amount once decided is not decided anew.
        if (!action.phases.includes('post')) out.push({ code: 'LEDGER_AGAIN', path: here('again'), message: `the action "${name}" has no "post" phase, the only one that is worked out again` });
        if (action.decides !== undefined) out.push({ code: 'LEDGER_AGAIN', path: here('again'), message: `the action "${name}" decides an amount, which is decided once: it cannot be worked out again` });
        if (action.holds === true) out.push({ code: 'LEDGER_AGAIN', path: here('again'), message: `the action "${name}" holds until a time: a hold that ran out is not worked out again` });
      }
      if (action.holdsPeople !== undefined) {
        for (const issue of holdsPeopleIssues(action.holdsPeople, { action: name, tables: tables as unknown as Parameters<typeof holdsPeopleIssues>[1]['tables'], receipts: ledger.receipts, inserts: (ref) => written.includes(ref) && ledger.writes[ref]?.insert !== undefined })) {
          out.push({ code: 'LEDGER_HOLDS_PEOPLE', path: here('holdsPeople', ...issue.path), message: issue.message });
        }
      }

      // What proves who a person is: typed text, beside at least one input that says who.
      if (action.proof !== undefined) {
        const { input, of } = action.proof;
        const kind = action.inputs[input];
        if (kind !== 'text' && kind !== 'text?') out.push({ code: 'LEDGER_PROOF', path: here('proof', 'input'), message: kind === undefined ? `the action "${name}" takes no input "${input}"` : `"${input}" is ${kind}: a proof is typed, so it is a text` });
        of.forEach((who, i) => {
          const type = action.inputs[who];
          const at = here('proof', 'of', i);
          if (type === undefined) out.push({ code: 'LEDGER_PROOF', path: at, message: `the action "${name}" takes no input "${who}"` });
          else if (who === input) out.push({ code: 'LEDGER_PROOF', path: at, message: `"${who}" is the proof itself: name the input that says who the person is` });
          else if (!['link', 'link?', 'text', 'text?'].includes(type)) out.push({ code: 'LEDGER_PROOF', path: at, message: `"${who}" is ${type}: a person is named by a link or a text` });
          else if (of.indexOf(who) !== i) out.push({ code: 'LEDGER_PROOF', path: at, message: `"${who}" is named twice` });
        });
      }

      // Rule 7: an amount Adminium decides is a number, between zero and a number it reads.
      (action.decides ?? []).forEach((rule, d) => {
        const path = here('decides', d);
        const numeric = (type: LedgerInputType | undefined) => type === 'decimal' || type === 'number';
        const type = action.inputs[rule.input];
        if (!numeric(type)) out.push({ code: 'LEDGER_DECIDES_TYPE', path: [...path, 'input'], message: type === undefined ? `the action "${name}" takes no input "${rule.input}"` : `"${rule.input}" is ${type}: an amount Adminium decides is a decimal or a number` });
        if ('input' in rule.max) {
          const max = action.inputs[rule.max.input];
          if (max === undefined || !['decimal', 'decimal?', 'number', 'number?'].includes(max)) out.push({ code: 'LEDGER_DECIDES_TYPE', path: [...path, 'max', 'input'], message: `the ceiling "${rule.max.input}" is not a decimal or a number input of the action "${name}"` });
        } else if (!readTables.has(rule.max.read)) {
          out.push({ code: 'LEDGER_DECIDES_TYPE', path: [...path, 'max', 'read'], message: `the action "${name}" has no read "${rule.max.read}" to take a ceiling from` });
        } else {
          const read = readTables.get(rule.max.read);
          const ceiling = column(read, rule.max.column);
          if (read !== undefined && (ceiling === undefined || !['decimal', 'money', 'int', 'bigint', 'float'].includes(ceiling.type))) {
            out.push({ code: 'LEDGER_DECIDES_TYPE', path: [...path, 'max', 'column'], message: `"${read.ref}.${rule.max.column}" is not a number to take a ceiling from` });
          }
        }
      });
    }
  });
  return out;
}

// ── stock words ──────────────────────────────────────────────────────────────

/**
 * A question asked of a ledger's action with nothing written: one line per
 * row asked about, a quantity of one, answered `in`, `low` or `out`. `input`
 * is the action's input that takes the row asked about; `showLeftBelow` names
 * the settings column holding the owner's "show how many are left below".
 */
export const wordsSchema = z
  .object({
    id: kebab,
    ledger: kebab,
    action: kebab,
    input: inputName,
    showLeftBelow: z.object({ setting: refSchema }).strict().optional(),
  })
  .strict();
export type StockWords = z.infer<typeof wordsSchema>;

export const wordsListSchema = z
  .array(wordsSchema)
  .min(1)
  .max(4)
  .refine((words) => new Set(words.map((one) => one.id)).size === words.length, { message: 'two words share an id' });

/** The most rows one words question asks about. */
export const WORDS_IDS_MAX = 60;

/** Everything wrong with an add-on's stock words that its own manifest can see. */
export function wordsIssues(m: { words: readonly StockWords[]; ledgers: readonly Ledger[]; tables: readonly LedgerTableShape[]; settingsTable?: string | undefined }): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const settings = m.settingsTable === undefined ? undefined : m.tables.find((table) => table.ref === m.settingsTable);
  m.words.forEach((words, w) => {
    const at = (...rest: (string | number)[]) => ['addOn', 'words', w, ...rest];
    const ledger = m.ledgers.find((candidate) => candidate.id === words.ledger);
    if (ledger === undefined) {
      out.push({ path: at('ledger'), message: `this add-on declares no ledger "${words.ledger}"` });
      return;
    }
    const action = ledger.actions[words.action];
    if (action === undefined) {
      out.push({ path: at('action'), message: `the ledger "${ledger.id}" has no action "${words.action}"` });
      return;
    }
    // The question is "what if one were taken now": the action's own taking phase, with a quantity of one.
    if (!action.phases.includes('post')) out.push({ path: at('action'), message: `words ask what a "post" of the action would do, and "${words.action}" has no "post" phase` });
    if (action.inputs['quantity'] === undefined) out.push({ path: at('action'), message: `words ask about a quantity of one, and "${words.action}" takes no input "quantity"` });
    const input = action.inputs[words.input];
    if (input === undefined) out.push({ path: at('input'), message: `the action "${words.action}" takes no input "${words.input}"` });
    else if (input !== 'rowRef' && input !== 'link') out.push({ path: at('input'), message: `words name the input that takes the row asked about: a row of any table (rowRef) or a link, and "${words.input}" is ${input}` });
    if (words.showLeftBelow !== undefined) {
      const column = settings?.columns.find((candidate) => candidate.ref === words.showLeftBelow!.setting);
      if (settings === undefined) out.push({ path: at('showLeftBelow', 'setting'), message: 'this add-on declares no settings table (addOn.settingsTable) to keep the number in' });
      else if (column === undefined) out.push({ path: at('showLeftBelow', 'setting'), message: `"${settings.ref}" has no column "${words.showLeftBelow.setting}"` });
      else if (!['int', 'bigint', 'decimal'].includes(column.type)) out.push({ path: at('showLeftBelow', 'setting'), message: `"${settings.ref}.${column.ref}" holds a number: how many may be left before the figure is shown` });
    }
  });
  return out;
}
