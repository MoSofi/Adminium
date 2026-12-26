// SPDX-License-Identifier: MIT
/**
 * The scope document and its compiler.
 *
 * A scope is the whole of what a publishable key may reach. It is authored by
 * the OPERATOR — not by a manifest publisher — because it describes their
 * production database, and because the shipped customer pages are meant to be
 * replaceable by pages that need a column the publisher never listed.
 *
 * ── WHY THIS IS A COMPILER AND NOT A VALIDATOR ─────────────────────────────
 * Every refusal below is BOOT-FATAL and happens once, at write time and at
 * load time, never per request. A scope that compiles is one the request path
 * can trust without re-deriving anything, which is what keeps the hot path free
 * of authorization logic. A scope that does not compile takes the whole public
 * surface down loudly rather than serving a narrower version of itself quietly.
 *
 * ── THE ONE PROPERTY THIS FILE EXISTS TO HOLD ──────────────────────────────
 * A caller can ADD conditions and can never REMOVE one. `where` compiles to the
 * same `RecordFilter` grammar the dashboard uses and is ANDed first, server
 * side; `expose` is the complete column set, not a default. Everything else
 * here is in service of that sentence.
 */

import { bookEntrySchema, linkedConditionSchema, SELF_UNLOCK_MIN_LENGTH, SHOPPER_OPS, stateConditionSchema, type BookEntry, type ShopperOp, type StateCondition } from '@adminium/manifest';
import { ANONYMOUS_PER_IP_HOUR, plainColumns, plainTextListSchema, type AnonymousCaps } from './anonymous-caps.js';
import type { WithholdWhen } from './withhold-when.js';
import { rememberDefinitionSchema } from './remember.js';
import { z } from 'zod';

import type { CodeUnlock } from '../crud/code-lookup.js';
import { FILTER_OPS, type RecordFilter } from '../crud/filters.js';
import { PUBLIC_GENERATORS, readGenerator } from './generate.js';
import { guardiansWireSchema, guardianWireSchema, type GuardianReach, type GuardiansSpec } from './guardians.js';
import { measuredWireSchema, type Measured } from './measured.js';
import { holdsWireSchema, type HoldsSpec } from './holds.js';
import { seatsWireSchema, type SeatsSpec } from './seats.js';
import { enrolWireSchema, type EnrolSpec } from './enrol.js';
import { sessionCodeWireSchema, type SessionCodeSpec } from './session-code.js';
import {
  RELATIVE_FILTER_OPS,
  TIME_WINDOW_MAX_MINUTES,
  isMomentWindow,
  isRelativeOp,
  isTimeWindow,
  type RelativeCondition,
  type ScopeWhere,
  type MomentWindow,
  type MomentWindowEnd,
  type WritableState,
} from './relative-filters.js';

/* --------------------------------------------------------------- vocabulary */

export const PUBLIC_SIDES = ['staff', 'customer'] as const;
export type PublicSide = (typeof PUBLIC_SIDES)[number];

/**
 * One action per public method: GET → `read` (a list AND one row by
 * key), POST → `create`, PATCH → `update`, PUT → `replace`, DELETE → `delete`,
 * BATCH → `batch`.
 *
 * v1 had no `delete`, and said the vocabulary was closed so that adding it
 * would be a spec change rather than a config change. Adding `delete`,
 * `replace` and `batch` was that spec change. The list is still closed: a verb
 * nobody wrote a route and a rule for does not arrive through a scope document.
 */
export const PUBLIC_ACTIONS = ['read', 'create', 'update', 'replace', 'delete', 'batch'] as const;
export type PublicAction = (typeof PUBLIC_ACTIONS)[number];

/** How many rows one signed-in person makes in an hour and in a day (`person-caps.ts`). */
export interface PersonCaps {
  hour?: number | undefined;
  day?: number | undefined;
}

/** What one answer to "what becomes of what you made" does to one table's rows of the person who leaves (`forget.choices`). */
export interface ForgetStep {
  /** The table's real id. */
  table: string;
  /** The link that says whose a row is; `self` in its place is the person's own row. */
  by?: string | undefined;
  self?: true | undefined;
  empty?: readonly string[] | undefined;
  set?: Readonly<Record<string, string | boolean>> | undefined;
  /** The link goes too. */
  unlink?: true | undefined;
}

/** The actions that send column values, and so need something `writable`. */
const WRITING_ACTIONS: ReadonlySet<PublicAction> = new Set(['create', 'update', 'replace', 'batch']);

/**
 * How a list answers. `wrapped` is `{ data, page, cursor }`,
 * which is what every published client reads; `array` is the bare rows with
 * the cursor in a header; `single` is exactly one row. Only the LIST route
 * reads it — one row by key and every write always answer `{ data }`.
 */
export const PUBLIC_RESPONSE_SHAPES = ['wrapped', 'array', 'single'] as const;
export type PublicResponseShape = (typeof PUBLIC_RESPONSE_SHAPES)[number];

/**
 * Claim tiers. `lookup` is possession-of-a-reference and is permitted only on
 * tables the operator has NOT marked sensitive. `email-code` needs SMTP.
 * `external` is declared and unimplemented so the durable path is additive
 * rather than a rewrite. `email-link`: the person types only an address and
 * a one-use link is emailed to it; a session is opened by the link alone,
 * never by `POST /public/claim` (which would be an address lookup). `token`:
 * an unguessable code in one column opens that one row, while it has not
 * expired or been stopped (a handover page shared by link), on a key that
 * only reads.
 */
export const CLAIM_STRATEGIES = ['lookup', 'email-code', 'external', 'email-link', 'token'] as const;
export type ClaimStrategy = (typeof CLAIM_STRATEGIES)[number];

/**
 * `none` only, and `estimated` is gone too (sharpened 2026-08-20).
 *
 * `exact` was always banned — a full COUNT(*) is a free amplification
 * primitive. `estimated` looked like the safe middle and is not: `runList`
 * consults catalog statistics ONLY for an unfiltered list, because table-level
 * statistics cannot see a filter, and otherwise **falls through to the exact
 * COUNT(*)** (`crud/list.ts`). A mandatory predicate makes every public list
 * filtered by construction, so `estimated` would have reached the exact count
 * on every single public request.
 *
 * `runList` now also refuses the fall-through whenever a mandatory predicate is
 * present, so this vocabulary and that guard say the same thing in two places —
 * deliberately, because either one alone is a single point of failure for a
 * property that is measured in query cost against an anonymous caller.
 */
export const PUBLIC_COUNT_MODES = ['none'] as const;

const LIMIT_CEILING = 200;

/**
 * Logical ref: what the caller names. Never a physical table name.
 *
 * Widened to admit `_`, so a generated endpoint keeps a
 * snake_case table's own name (`order_details`). Every ref the old grammar
 * accepted still parses; the dot and the schema stay out.
 */
const refSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][A-Za-z0-9_]*$/, 'a ref starts with a lower-case letter and carries no schema or dots');

const columnSchema = z.string().min(1).max(128);

/**
 * A mandatory condition. Deliberately FLAT — no `and`/`or` nesting, even though
 * `RecordFilter` supports it. A scope predicate is an authorization boundary,
 * and a boundary a reader cannot evaluate by eye is one nobody audits. The
 * conditions are ANDed; that is the only combinator.
 */
const mandatoryConditionSchema = z.object({
  column: columnSchema,
  /** `today` and `from-today` are the venue's calendar, worked out per request (`relative-filters.ts`). */
  op: z.enum([...FILTER_OPS, ...RELATIVE_FILTER_OPS]),
  value: z.unknown().optional(),
  /** `from-today` only: how many days, today included. */
  days: z.number().int().min(1).max(366).optional(),
  /** `not-after-now` and `not-before-now` only: an empty value passes too. */
  or_empty: z.literal(true).optional(),
});

const scalarSchema = z.union([z.string().max(256), z.number(), z.boolean()]);

/**
 * The state a row must be in for an update to touch it: one of some values,
 * `from-now` (a time still ahead) or `{within: n}` (a time no more than n
 * minutes ahead). One window at most: a change refused as too early names
 * the one time it waits for.
 */
/*
 * A window read from moments (`MomentWindow`): strict at every level, so a
 * key the store does not know is refused, never dropped. Settings and hours
 * tables are named by their id in the snapshot.
 */
const whenTable = z.string().min(1).max(256);
const whenSetting = z.object({ table: whenTable, column: columnSchema }).strict();
const whenAmount = z.union([z.number().int().min(0).max(1_000_000), whenSetting]);
const whenOffset = z.object({ minutes: whenAmount.optional(), hours: whenAmount.optional(), days: whenAmount.optional() }).strict();
const whenTime = z.union([
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  whenSetting,
  z
    .object({
      hours: z.object({ table: whenTable, weekday: columnSchema, open: columnSchema.optional(), opens: columnSchema.optional(), closes: columnSchema }).strict(),
      edge: z.enum(['opens', 'closes']),
    })
    .strict(),
  // A time of day kept on the row the end's date is read from (a guest's arrival time).
  z.object({ column: columnSchema }).strict(),
]);
const whenMoment = { time: whenTime.optional(), plus: whenOffset.optional(), minus: whenOffset.optional() };
const whenEnd = z
  .object({
    column: columnSchema.optional(),
    ...whenMoment,
    or: z.array(z.object({ column: columnSchema, via: columnSchema.optional(), ...whenMoment }).strict()).min(1).max(3).optional(),
  })
  .strict();
const whenCondition = z
  .object({
    column: columnSchema,
    eq: scalarSchema.optional(),
    in: z.array(scalarSchema).min(1).max(32).optional(),
    isNull: z.boolean().optional(),
    gt: z.number().optional(),
    gte: z.number().optional(),
    lt: z.number().optional(),
    lte: z.number().optional(),
  })
  .strict();
export const momentWindowSchema = z
  .object({ after: whenEnd.optional(), before: whenEnd.optional(), where: z.array(whenCondition).min(1).max(8).optional() })
  .strict()
  .refine((w) => w.after !== undefined || w.before !== undefined || w.where !== undefined, { message: 'a window says after, before or where' });

/** A window with a time in it: `{within}`, or a moment window with an end. */
const timesAChange = (when: WritableState) => isTimeWindow(when) || (isMomentWindow(when) && (when.after !== undefined || when.before !== undefined));

export const writableWhenSchema = z
  .record(
    columnSchema,
    z.union([
      // `null` among the values: the column is still empty (a payment not yet claimed as sent).
      z.array(z.union([scalarSchema, z.null()])).min(1).max(32),
      z.literal('from-now'),
      // A date today or later, on the venue's calendar (an offer still in date).
      z.literal('from-today'),
      // A date before today, on the venue's calendar (an offer out of date, which may be asked about again).
      z.literal('before-today'),
      z.object({ within: z.number().int().min(1).max(TIME_WINDOW_MAX_MINUTES) }).strict(),
      momentWindowSchema,
    ]),
  )
  .refine((when) => Object.values(when as Record<string, WritableState>).filter(timesAChange).length <= 1, {
    message: 'one time window at most: a change refused as too early names one time',
  });

/**
 * How a claimed session narrows this resource.
 *
 * `column` is matched against a value the CLAIM resolved (e.g. `patient_id`).
 * `via` is one hop and one hop only: `{ ref, localColumn, foreignColumn }`.
 * Two hops is a join planner with an authorization boundary inside it,
 * refuses it on purpose.
 */
const claimScopeSchema = z
  .object({
    column: columnSchema.optional(),
    via: z
      .object({ ref: refSchema, localColumn: columnSchema, foreignColumn: columnSchema })
      .strict()
      .optional(),
    /** The identity a session must have been claimed through; any other reaches nothing here. */
    ref: refSchema.optional(),
    /** A create that goes through without a session as well — only a create. */
    optional: z.literal(true).optional(),
  })
  .strict();

/**
 * Rows readable only where a PARENT resource of the same scope reads the row
 * they belong to: `localColumn` of this table equals `foreignColumn` of the
 * parent's table — either this table's foreign key to the parent, or the
 * parent's foreign key to this one. Compiled into an EXISTS over the parent's
 * whole scope (its claim, its conditions, its own parent), two steps at most
 * (`visible-with.ts`).
 */
const visibleWithSchema = z.object({ ref: refSchema, localColumn: columnSchema, foreignColumn: columnSchema, holds: z.literal(true).optional() }).strict();

/*
 * ── A create with its child rows, and a person found by address ─────────
 * What the request path will read (none of it is enforced yet): each child
 * table by the name the wire uses, the agreements and counts its rows pass,
 * the dry run, the price check, the retry key; the person a create finds by
 * address, the new row's own link, a read for a session's holder alone, and
 * what "delete my details" empties.
 */
const scopePathSchema = z.array(columnSchema).min(1).max(3);
export const scopeAgreeTargetSchema = z.union([
  z.object({ parent: columnSchema, path: scopePathSchema.optional() }).strict(),
  z.object({ via: columnSchema, column: columnSchema }).strict(),
  z.object({ value: scalarSchema }).strict(),
]);
export const scopeAgreeSchema = z
  .object({
    column: columnSchema,
    path: scopePathSchema.optional(),
    /** Compares how many characters the text has (with `lte`): refused as `too-long`. */
    length: z.literal(true).optional(),
    when: z.object({ path: scopePathSchema.optional(), in: z.array(scalarSchema).min(1).max(32) }).strict().optional(),
    eq: scopeAgreeTargetSchema.optional(),
    lte: scopeAgreeTargetSchema.optional(),
    gte: scopeAgreeTargetSchema.optional(),
  })
  .strict();
export const scopeCountsSchema = z
  .object({
    by: scopePathSchema,
    every: z.object({ column: columnSchema, eq: z.object({ parent: columnSchema }).strict() }).strict().optional(),
    min: columnSchema,
    max: columnSchema,
  })
  .strict();
/** `requiresWhen`: a column → the one other column, and its values, a write must carry it with. */
export const requiresWhenSchema = (column: z.ZodType<string>) =>
  z
    .record(column, z.record(column, z.array(scalarSchema).min(1).max(32)).refine((when) => Object.keys(when).length === 1, { message: 'one other column' }))
    .refine((asked) => Object.keys(asked).length >= 1 && Object.keys(asked).length <= 8, { message: '1 to 8 columns' });

const scopeChildShape = {
  /** Physical `schema.table` of the child rows. */
  table: z.string().min(1).max(256),
  via: columnSchema,
  writable: z.array(columnSchema),
  select: z.array(columnSchema).optional(),
  defaults: z.record(columnSchema, z.unknown()).optional(),
  writableValues: z.record(columnSchema, z.array(scalarSchema).min(1).max(32)).optional(),
  requires: z.array(columnSchema).min(1).max(8).optional(),
  position: columnSchema.optional(),
  min: z.number().int().min(0).optional(),
  max: z.number().int().min(1).max(200),
  agrees: z.array(scopeAgreeSchema).min(1).max(8).optional(),
  counts: z.array(scopeCountsSchema).min(1).max(2).optional(),
  plainText: plainTextListSchema(columnSchema).optional(),
  /** File columns of the child a guest may upload into (`POST /public/uploads`). */
  uploads: z.array(columnSchema).min(1).max(8).optional(),
  sumMax: z
    .object({ column: columnSchema, max: z.union([z.number().int().min(1), z.object({ table: z.string().min(1).max(256), column: columnSchema }).strict()]) })
    .strict()
    .optional(),
};
const scopeGrandchildSchema = z.object(scopeChildShape).strict();
export const scopeChildSchema = z.object({ ...scopeChildShape, children: z.record(z.string().min(1).max(64), scopeGrandchildSchema).optional() }).strict();
export type ScopeChild = z.infer<typeof scopeChildSchema>;
export type ScopeAgree = z.infer<typeof scopeAgreeSchema>;

const resourceSchema = z
  .object({
    ref: refSchema,
    /** Physical `schema.table`, resolved server-side. Never sent to the browser. */
    table: z.string().min(1).max(256),
    actions: z.array(z.enum(PUBLIC_ACTIONS)).min(1),
    /** The COMPLETE readable column set. Not a default — see the header. */
    expose: z.array(columnSchema).min(1),
    /** Columns `where=` may name. Defaults to EMPTY. */
    filterable: z.array(columnSchema).default([]),
    /** Columns `q=` may search. Absent ⇒ `q=` is refused. */
    searchable: z.array(columnSchema).default([]),
    orderable: z.array(columnSchema).default([]),
    /**
     * A shopper's list (a manifest's catalogue entry): each filterable
     * column's operators — no `or`, no pattern, an `in` of at most fifty —
     * a search from two characters on its own counter, offsets no deeper than
     * a thousand; a filter through another resource's rows (`via`, ONE EXISTS
     * on that resource's table, under its own filters); and a capped count on
     * the first page. Absent: the lists as a designer-made endpoint has them.
     */
    shopper: z
      .object({
        ops: z.record(columnSchema, z.array(z.enum(SHOPPER_OPS)).min(1).max(SHOPPER_OPS.length)),
        via: z
          .object({ ref: refSchema, on: columnSchema, ops: z.record(columnSchema, z.array(z.enum(SHOPPER_OPS)).min(1).max(SHOPPER_OPS.length)) })
          .strict()
          .optional(),
        count: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    /** ANDed server-side, always. */
    where: z.array(mandatoryConditionSchema).default([]),
    /** Writable columns for create/update. Empty ⇒ the action is declared but inert. */
    writable: z.array(columnSchema).default([]),
    /**
     * Server-injected on create; a caller may not supply these.
     *
     * A value is ordinarily a literal. Since it may instead be a SENTINEL — `{
     * "$generate": "uuid" }` or `{ "$generate": "now" }` — which the server
     * resolves per request, per dialect. That is what makes an anonymous
     * create possible without a writable primary key; see `generate.ts` for
     * the whole account, including the one thing it costs (a `json` column can
     * no longer default to an object with a `$generate` key).
     *
     * The shape is checked in `compileScope` rather than here, because zod
     * cannot see the resource's `writable` list from inside a record's value
     * schema and half of what makes a sentinel legal is what else the resource
     * says about the same column.
     */
    defaults: z.record(columnSchema, z.unknown()).default({}),
    claim: claimScopeSchema.optional(),
    /** Readable only with a parent resource's row — see {@link visibleWithSchema}. */
    visibleWith: visibleWithSchema.optional(),
    /** Operator flag: this table carries data a `lookup` claim may not gate. */
    sensitive: z.boolean().default(false),
    limit: z.number().int().min(1).max(LIMIT_CEILING).default(50),
    /*
     * ── WHAT PLAN 54 ADDED, ALL OPTIONAL ──────────────────────────────────
     * A scope written before these existed parses unchanged and behaves as it
     * did: `limit` stays both the default page and the cap, the order is the
     * caller's or the database's, and a list is wrapped. `version` stays 1.
     */
    /** The page size when the caller names none. Absent ⇒ `limit`. */
    defaultLimit: z.number().int().min(1).max(LIMIT_CEILING).optional(),
    /** `column.asc` / `column.desc`, used when the caller names no order. */
    defaultOrder: z
      .string()
      .regex(/^[^.,\s]+\.(asc|desc)$/, 'an order is "column.asc" or "column.desc"')
      .max(160)
      .optional(),
    /** This resource's own ceiling, per the rules in `limiter.ts`. */
    rate: z
      .object({
        max: z.number().int().min(1),
        windowMs: z.union([z.literal(1_000), z.literal(60_000), z.literal(3_600_000)]),
        /** The usual rate, which nobody chose. */
        usual: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    response: z.object({ shape: z.enum(PUBLIC_RESPONSE_SHAPES) }).strict().optional(),
    count: z.enum(PUBLIC_COUNT_MODES).default('none'),
    /** `availability`: free or full per slot, from the table's booking limit; never a row. */
    kind: z.enum(['records', 'availability']).optional(),
    /** On an availability resource: the kind of limit it answers, so a page knows which question to ask. */
    capacity: z.enum(['slot', 'parent', 'night']).optional(),
    /** On an availability resource: which of the table's limits it answers (absent: the first). */
    capacityRule: z.number().int().min(0).max(2).optional(),
    /** On an availability resource: what is left is said only below a number, or a share of the pool. */
    showLeft: z.union([z.object({ below: z.number().int().min(1) }).strict(), z.object({ belowShare: z.number().int().min(1).max(100) }).strict()]).optional(),
    /** On an availability resource of a parent limit: the column of the pools' rows a page asks by. */
    under: columnSchema.optional(),
    /** On an availability resource answered by an add-on's stock words: the add-on's key and the words' id. */
    words: z.object({ addOn: z.string().min(1).max(80), id: z.string().min(1).max(40) }).strict().optional(),
    /** The email sent when a guest creates a row (see the endpoint's `confirm`). */
    confirm: z.record(z.string(), z.unknown()).optional(),
    /** The only values a caller may write into these columns. */
    writableValues: z.record(columnSchema, z.array(scalarSchema).min(1).max(32)).optional(),
    /** Columns a write here must fill: a write without one is refused, never stored half. */
    requires: z.array(columnSchema).min(1).max(8).optional(),
    /** Columns a write fills only when it sets another column to one of some values, and writes at no other time. */
    requiresWhen: requiresWhenSchema(columnSchema).optional(),
    /**
     * File columns a signed-in person may download: the file the row's column
     * names, read through this resource's whole scope (`GET /public/files`).
     */
    files: z.array(columnSchema).min(1).max(8).optional(),
    /**
     * File columns a page plays by a signed media link (`POST /public/media`,
     * then `GET /public/media/:token` with byte ranges): bound to the key, the
     * session (none on a resource anyone may read), the row, the column and
     * the file (`routes/public/media.ts`).
     */
    media: z.array(columnSchema).min(1).max(8).optional(),
    /**
     * File columns a guest may upload into (`POST /public/uploads`): the
     * upload is named by the guest's next create or change here, and becomes
     * the row's own file. Writable columns only.
     */
    uploads: z.array(columnSchema).min(1).max(8).optional(),
    /**
     * The state a row must be IN for an update to touch it — ANDed into the
     * UPDATE, never into a read. `from-now`: a time still ahead; `{within}`:
     * no more than that many minutes ahead.
     */
    writableWhen: writableWhenSchema.optional(),
    /** The session level this resource needs; `verified` only where the claim sends a code. */
    level: z.enum(['lookup', 'verified']).optional(),
    /** On an optional claim: the columns a signed-in create empties. */
    onClaim: z.object({ clear: z.array(columnSchema).min(1).max(12) }).strict().optional(),
    /** A claimed person may hold at most `n` rows whose column is one of `values`. */
    maxOpen: z
      .object({
        column: columnSchema,
        values: z.array(scalarSchema).min(1).max(32),
        n: z.number().int().min(1).max(50),
        upcoming: columnSchema.optional(),
      })
      .strict()
      .optional(),
    /** A create answers how many matching rows are ordered at or before it. */
    rank: z.object({ orderBy: columnSchema, where: z.object({ column: columnSchema, eq: scalarSchema }).strict().optional() }).strict().optional(),
    /** A create with no session carries a proof of work. */
    humanCheck: z.literal(true).optional(),
    /** A create answers the new row's pay link. */
    pay: z.literal(true).optional(),
    /** Writes open only while the app takes payments online for this table (`on`), or only while it does not (`off`). */
    requirePayments: z.enum(['on', 'off']).optional(),
    /** Reads and creates open only to a person who holds a current membership, or one of the rows naming them (`holds.ts`). */
    holds: holdsWireSchema.optional(),
    /** On an identity: the link table that makes a person another's guardian (`guardians.ts`). */
    guardians: guardiansWireSchema.optional(),
    /** On a person's own rows: a linked guardian reads them, or writes for the student (`guardians.ts`). */
    guardian: guardianWireSchema.optional(),
    /** Rows for families alone: a person a guardian link joins to somebody now (`guardians.ts` `inAFamily`). */
    family: z.literal(true).optional(),
    /** On a screen's key: only the rows that belong to the staff member signed in on it. */
    ofStaff: z.literal(true).optional(),
    /** A number the server measures between saves, not the browser (`measured.ts`). */
    measured: measuredWireSchema.optional(),
    /** Seats a buyer hands out by address, through their purchase (`seats.ts`). */
    seats: seatsWireSchema.optional(),
    /** A person enrols free or by a credit through Adminium's door (`enrol.ts`). */
    enrol: enrolWireSchema.optional(),
    /** The booking door (`routes/public/book.ts`). */
    book: bookEntrySchema.optional(),
    /** A create taken only with its session's open code (`session-code.ts`). */
    sessionCode: sessionCodeWireSchema.optional(),
    /** Writes refused while a bool in the settings row is false, or (`in`) while a choice there holds none of those values. */
    requireSetting: z
      .array(z.object({ table: z.string().min(1).max(200), column: columnSchema, when: z.literal('anonymous').optional(), in: z.array(z.string().min(1).max(64)).min(1).max(8).optional() }).strict())
      .min(1)
      .max(4)
      .optional(),
    /** A plain create and a change name only rows this session may see (`shown-names.ts`). */
    namesShown: z.literal(true).optional(),
    /** How many rows one signed-in person makes in an hour and in a day (`person-caps.ts`). */
    perPerson: z.object({ hour: z.number().int().min(1).max(1000).optional(), day: z.number().int().min(1).max(5000).optional() }).strict().optional(),
    /** The limits on a create nobody signed in for. */
    anonymous: z
      .object({
        perValue: z.object({ columns: z.array(columnSchema).min(1).max(4), n: z.number().int().min(1).max(20) }).strict().optional(),
        perKeyHour: z.number().int().min(1).max(1000).optional(),
        /** At most this many an hour from one visitor through this entry: only ever fewer than the 60 any visitor may make. */
        perIpHour: z.number().int().min(1).max(ANONYMOUS_PER_IP_HOUR).optional(),
        plainText: plainTextListSchema(columnSchema).optional(),
      })
      .strict()
      .optional(),
    /** The limits on a change a guest makes: per value a day (an address a ticket is sent on to), plain-text columns. */
    limits: z
      .object({
        perValue: z.object({ columns: z.array(columnSchema).min(1).max(4), n: z.number().int().min(1).max(20) }).strict().optional(),
        plainText: plainTextListSchema(columnSchema).optional(),
      })
      .strict()
      .optional(),
    /** The rows a create carries, by the name the wire uses. */
    children: z.record(z.string().min(1).max(64), scopeChildSchema).optional(),
    /** Checks the created row's own values pass. */
    agrees: z.array(scopeAgreeSchema).min(1).max(8).optional(),
    /** The create (or change) may be tried without writing. */
    dryRun: z.literal(true).optional(),
    /** The money column a write may send its expected value for. */
    expect: columnSchema.optional(),
    /** The column a retried create is found by. */
    clientKey: columnSchema.optional(),
    /** The person a create finds by address, or makes. */
    findOrCreate: z
      .object({
        identityRef: refSchema,
        email: columnSchema,
        link: columnSchema,
        fill: z.record(columnSchema, columnSchema).optional(),
        /** Found only on the save that moves `column` to `to` (a change through the row's own link). */
        on: z.object({ column: columnSchema, to: z.string().min(1).max(64) }).strict().optional(),
      })
      .strict()
      .optional(),
    /** The new row's own link, answered once by its create: opened through the key of `key` (an add-on's own when `addOn` names it). */
    shareLink: z.object({ column: columnSchema, key: z.string().min(1).max(64), addOn: z.string().min(1).max(80).optional() }).strict().optional(),
    /** Read only by the holder of a live session. */
    sessionOnly: z.literal(true).optional(),
    /** Of those, only the rows this column holds the session's proved address in; on a create, the column that address is written into. */
    heldBy: columnSchema.optional(),
    /** A date column: until that day a held row is not shown yet. */
    heldFrom: columnSchema.optional(),
    /** On the identity: the person downloads their own data (plan 92 LA25). */
    download: z.literal(true).optional(),
    /** On the identity: what "delete my details" empties, and the time it stamps. */
    forget: z
      .object({
        columns: z.array(columnSchema).min(1).max(16),
        stamp: columnSchema.optional(),
        /** Of `columns`, the yes/no ones kept as a number: emptied to no. */
        flags: z.array(columnSchema).min(1).max(16).optional(),
        /** What becomes of what they made, by the choice they send with the delete: each table by its real id. */
        choices: z
          .record(
            z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/),
            z
              .array(
                z
                  .object({
                    table: z.string().min(1).max(256),
                    by: columnSchema.optional(),
                    self: z.literal(true).optional(),
                    empty: z.array(columnSchema).min(1).max(16).optional(),
                    set: z.record(columnSchema, z.union([z.string().max(64), z.boolean()])).optional(),
                    unlink: z.literal(true).optional(),
                  })
                  .strict(),
              )
              .min(1)
              .max(12),
          )
          .optional(),
        /** Also stopped: the own links of the person's rows. */
        links: z
          .array(z.object({ table: z.string().min(1).max(256), column: columnSchema, people: z.array(columnSchema).min(1).max(8) }).strict())
          .min(1)
          .max(8)
          .optional(),
        /** Also blanked: the person's copies on the rows linked to them. */
        copies: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    /** On a signed-in person's rows: "Make a new link" for a row's own link, emailed as the outbox's `kind`. */
    newLink: z
      .object({ column: columnSchema, kind: z.string().min(1).max(40), when: z.object({ where: z.array(stateConditionSchema).min(1).max(8) }).strict().optional(), stopped: columnSchema.optional() })
      .strict()
      .optional(),
    /** On rows read through a parent: columns left out unless `unlessHolder` is empty or names the session's own person. */
    withhold: z
      .object({
        columns: z.array(columnSchema).min(1).max(8),
        unlessHolder: columnSchema.optional(),
        /** Withheld from whoever reads while this holds of the row, or of a row it links to. */
        when: z
          .object({ where: z.array(stateConditionSchema).min(1).max(8).optional(), linked: z.array(linkedConditionSchema).min(1).max(4).optional() })
          .strict()
          .refine((w) => w.where !== undefined || w.linked !== undefined, { message: 'a when names where, linked, or both' })
          .optional(),
      })
      .strict()
      .refine((w) => w.unlessHolder !== undefined || w.when !== undefined, { message: 'a withhold names its holder, a when, or both' })
      .optional(),
    /** Rows read only with a code that unlocks them: a row of `table` whose `column` holds the code typed and whose `link` points at the row. */
    unlockBy: z
      .object({
        table: z.string().min(1).max(256),
        column: columnSchema,
        link: columnSchema,
        /** The code is the row's own (`table` is the resource's own, `link` its key); `length` is the code's, without its prefix. */
        self: z.literal(true).optional(),
        length: z.number().int().min(SELF_UNLOCK_MIN_LENGTH).max(16).optional(),
        where: z
          .array(
            z.union([
              z.object({ column: columnSchema, eq: scalarSchema }).strict(),
              z.object({ column: columnSchema, notBefore: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
              z.object({ column: columnSchema, notAfter: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
            ]),
          )
          .max(4)
          .optional(),
      })
      .strict()
      .optional(),
    /** Image columns any visitor may see, through the rows this resource reads (`GET /public/pictures`). */
    pictures: z.array(columnSchema).min(1).max(4).optional(),
    /** File columns of product assets any visitor's browser may load, through the rows this resource reads (`GET /public/assets`). */
    assets: z.array(columnSchema).min(1).max(8).optional(),
    /** Open on every customer surface of the app, a closed one too: what a shop must keep reachable. */
    everySurface: z.literal(true).optional(),
    /** A look at one row is counted for the Visitors tab, under this name (`publicAccess.counted`). */
    counted: z.string().min(1).max(40).optional(),
  })
  .strict();

export const publicScopeDocumentSchema = z
  .object({
    version: z.literal(1),
    side: z.enum(PUBLIC_SIDES),
    /**
     * IANA zone. OPTIONAL since, and an OVERRIDE rather than the home: the
     * zone belongs to the connection, and a scope that omits it inherits from
     * there.
     *
     * Optional is not lax. `compileScope` still refuses when NEITHER source
     * yields a canonical zone, so this boot-fatal guarantee is unchanged — the
     * reason is in the pilot: a `timestamptz` rendered through the READER's
     * zone put a 15:00 booking at 16:00 with no error anywhere. There is no
     * defensible default; a wrong timezone is worse than a missing one because
     * it looks like data.
     *
     * It stays overridable because one connection can legitimately be read by
     * two scopes for businesses in different places — a franchise database, a
     * shared tenant — and that is the reason it is not made global.
     */
    timezone: z.string().min(1).max(64).optional(),
    /**
     * ISO-4217 currency, when this scope serves money.
     *
     * Same argument as `timezone`, and the audit measured the same absence: a
     * `money` column comes back as a bare decimal string — `"45.00"` — with
     * nothing saying whether that is pounds or dollars, so the page cannot
     * format it. Fifteen of fifteen apps hardcode a currency and one models it
     * per row; three of them already disagree with each other.
     *
     * OPTIONAL, unlike `timezone`: a scope that exposes no money needs none,
     * and requiring it would be ceremony. `timezone` is required because every
     * scope that returns a timestamp needs it and there is no safe default —
     * a wrong zone looks like data.
     *
     * The rest of what this document's closed key set listed did NOT need
     * building: `displayName` and the logo already have a home in
     * `adminium_settings` (`branding.appName`, `branding.logoFileId`) served
     * publicly at `/api/v1/branding`, and the address is app-owned —
     * Adminium serves only what it needs to serve correct data.
     */
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/, 'currency must be a three-letter ISO-4217 code, e.g. GBP')
      .optional(),
    claim: z
      .object({
        strategy: z.enum(CLAIM_STRATEGIES),
        /** The resource a claim is made against. */
        ref: refSchema,
        /** Columns the claimant must match, ALL of them, equality only. */
        match: z.array(columnSchema).min(1),
        /**
         * `email-code`: a code emailed to the claimed row's `email` column raises
         * a found session to `verified`. `email-link` (strategy `email-link`):
         * sessions come only from an emailed link, already `verified`.
         */
        verify: z.enum(['email-code', 'email-link']).optional(),
        email: columnSchema.optional(),
        /** Every claim start carries a proof of work. */
        humanCheck: z.literal(true).optional(),
        /** `token`: the date or time after which the link opens nothing. */
        expires: columnSchema.optional(),
        /** `token`: the yes/no that stops the link at once. */
        stopped: columnSchema.optional(),
        /** `token`: the owner's own link — a verified session that may change its row. */
        own: z.literal(true).optional(),
        /** An own link: the text columns of its row whose addresses the link may be emailed to. */
        address: z.array(columnSchema).min(1).max(2).optional(),
        /** `email-link`: "keep me signed in on this device" (LA13), with its limits. */
        remember: rememberDefinitionSchema.optional(),
      })
      .strict()
      .optional(),
    /**
     * May this key ASK for a document to be drawn?
     *
     * Default off, and off is the only safe default: a publishable key ships in
     * the page bundle by design, so with this on, anybody holding it can put
     * text in front of the operator's letterhead. What keeps that from being an
     * email relay is that the drawn row's `delivery` starts `pending-review`
     * and a person settles it.
     */
    documents: z
      .object({ create: z.boolean().default(false) })
      .strict()
      .optional(),
    resources: z.array(resourceSchema).min(1),
  })
  .strict();

/**
 * A DERIVED document may hold no resources at all: every
 * endpoint its key was granted can be narrowed to nothing, and the key must
 * then answer the one 404 on every ref rather than make each endpoint save
 * refuse. A hand-written scope keeps `.min(1)`.
 */
const derivedScopeDocumentSchema = publicScopeDocumentSchema.extend({ resources: z.array(resourceSchema) });

export type PublicScopeDocument = z.infer<typeof publicScopeDocumentSchema>;
export type VisibleWith = z.infer<typeof visibleWithSchema>;

/** How many `visibleWith` steps a resource may be from the resource its person claims. */
export const VISIBLE_WITH_MAX_STEPS = 2;
/**
 * What a child does: reads, makes rows, and changes the rows it reaches — the
 * EXISTS rides in the UPDATE's own WHERE. It never replaces or removes one.
 */
const VISIBLE_WITH_ACTIONS: ReadonlySet<PublicAction> = new Set(['read', 'create', 'batch', 'update']);
export type PublicScopeResource = z.infer<typeof resourceSchema>;

/* ---------------------------------------------------------------- compiling */

export interface ScopeIssue {
  code: string;
  message: string;
  ref?: string;
  column?: string;
}

export class ScopeCompileError extends Error {
  readonly issues: readonly ScopeIssue[];
  constructor(issues: readonly ScopeIssue[]) {
    super(`scope failed to compile: ${issues.map((i) => i.code).join(', ')}`);
    this.name = 'ScopeCompileError';
    this.issues = issues;
  }
}

/** What the request path is handed. Every field is already checked. */
/** What a shopper may ask of a list (see the resource's `shopper`). */
export interface CompiledShopper {
  ops: ReadonlyMap<string, ReadonlySet<ShopperOp>>;
  via: { ref: string; on: string; ops: ReadonlyMap<string, ReadonlySet<ShopperOp>> } | null;
  count: boolean;
}

export interface CompiledResource {
  ref: string;
  table: string;
  actions: ReadonlySet<PublicAction>;
  expose: readonly string[];
  filterable: ReadonlySet<string>;
  searchable: readonly string[];
  orderable: ReadonlySet<string>;
  /** A shopper's list: the operators each column takes, a filter through another resource, a capped count; null for a designer-made endpoint's lists (absent in a resource built by hand: the same). */
  shopper?: CompiledShopper | null | undefined;
  writable: ReadonlySet<string>;
  defaults: Readonly<Record<string, unknown>>;
  /**
   * The mandatory filter: fixed conditions already in the dashboard's own
   * grammar, and calendar ones a request works out with `mandatoryAt`.
   */
  where: ScopeWhere;
  /** The only values a caller may write into these columns. */
  writableValues: Readonly<Record<string, readonly (string | number | boolean)[]>>;
  /** Columns every write here must fill (absent in a resource built by hand: none). */
  requires?: readonly string[];
  /** Columns a write fills only when it sets the other column to one of the values, and writes at no other time (absent: none). */
  requiresWhen?: Readonly<Record<string, Readonly<Record<string, readonly (string | number | boolean)[]>>>>;
  /** File columns a signed-in person may download (absent: none). */
  files?: readonly string[];
  /** File columns played by a signed media link (absent: none). */
  media?: readonly string[];
  /** File columns a guest may upload into, named by a write here (absent: none). */
  uploads?: readonly string[];
  /** The state a row must be in for an update to touch it. */
  writableWhen: Readonly<Record<string, WritableState>>;
  /** The session level this resource needs. */
  level: 'lookup' | 'verified';
  /** The columns a signed-in create empties, on an optional claim. */
  onClaim: { clear: readonly string[] } | null;
  /** How many open rows a claimed person may hold. */
  maxOpen: { column: string; values: readonly (string | number | boolean)[]; n: number; upcoming?: string | undefined } | null;
  /** What a create answers about where it stands. */
  rank: { orderBy: string; where?: { column: string; eq: string | number | boolean } | undefined } | null;
  /** A create with no session (or one this resource does not cap) carries a proof of work. */
  humanCheck: boolean;
  /** A create answers the new row's pay link, when its app takes payments online right now. */
  pay?: boolean | undefined;
  /** Writes open only while the app takes payments online for this table (`on`), or only while it does not (`off`). */
  requirePayments?: 'on' | 'off' | undefined;
  /** Open only to a person who holds something (`holds.ts`); absent: to anyone the entry opens to. */
  holds?: HoldsSpec | undefined;
  /** On an identity: its guardians' link table (`guardians.ts`); absent: none. */
  guardians?: GuardiansSpec | undefined;
  /** A linked guardian's reach on these rows (`guardians.ts`); absent: none. */
  guardian?: GuardianReach | undefined;
  /** Read only by a person a guardian link joins to somebody now; absent: by anybody the entry opens to. */
  family?: true | undefined;
  /** Only the rows that belong to the staff member signed in on this screen (`belongs`); absent: every row the entry shows. */
  ofStaff?: true | undefined;
  /** A number the server measures between saves (`measured.ts`); absent: the browser's number is written as sent. */
  measured?: Measured | undefined;
  /** Seats a buyer hands out (`seats.ts`); absent: none. */
  seats?: SeatsSpec | undefined;
  /** The enrol door (`enrol.ts`); absent: none. */
  enrol?: EnrolSpec | undefined;
  /** The booking door (`routes/public/book.ts`); absent: none. */
  book?: BookEntry | undefined;
  /** A create taken only with its session's open code (`session-code.ts`); absent: none. */
  sessionCode?: SessionCodeSpec | undefined;
  /** A plain create and a change name only rows this session may see; absent: they are not asked. */
  namesShown?: true | undefined;
  /** The limit on one signed-in person's creates; absent: none. */
  perPerson?: PersonCaps | undefined;
  /** The limits on a create nobody signed in for; null when there are none. */
  anonymous: AnonymousCaps | null;
  /** The limits on a change: per value a day, plain text (absent in a resource built by hand: none). */
  limits?: Pick<AnonymousCaps, 'perValue' | 'plainText'> | null | undefined;
  /** The settings switches a write here needs on (`in`: a choice that must hold one of these values). */
  requireSetting: readonly { table: string; column: string; when?: 'anonymous' | undefined; in?: readonly string[] | undefined }[];
  claim: z.infer<typeof claimScopeSchema> | null;
  /**
   * The parent whose visible rows this resource's rows belong to; null (or
   * absent, in a resource built by hand) for none.
   */
  visibleWith?: VisibleWith | null;
  sensitive: boolean;
  /** The cap. A caller may ask for fewer rows, never more. */
  limit: number;
  /** The page size when the caller names none; never above `limit`. */
  defaultLimit: number;
  /** `column.dir`, or null to leave the order to the caller and the database. */
  defaultOrder: string | null;
  rate: { max: number; windowMs: number; usual?: true | undefined } | null;
  response: { shape: PublicResponseShape };
  /** `none` is the whole vocabulary (see `PUBLIC_COUNT_MODES`). */
  count: 'none';
  /** `availability` answers free or full per slot and never a row. */
  kind: 'records' | 'availability';
  /** On an availability resource: the kind of limit it answers (absent: a booking rule, or not known). */
  capacity?: 'slot' | 'parent' | 'night';
  /** Which of the table's limits it answers, what is left it may say, and the column a parent limit is asked by. */
  capacityRule?: number;
  showLeft?: { below: number } | { belowShare: number };
  under?: string;
  /** Answered by an add-on's stock words, in place of a limit of the table. */
  words?: { addOn: string; id: string };
  /** The confirmation a guest's create sends, or null. */
  confirm: Record<string, unknown> | null;
  /*
   * What a create with its child rows and a person found by address need,
   * carried for the request path (absent in a resource built by hand).
   */
  /** The rows a create carries, by the name the wire uses. */
  children?: ReadonlyMap<string, ScopeChild> | undefined;
  agrees?: readonly ScopeAgree[] | undefined;
  dryRun?: boolean | undefined;
  expect?: string | null | undefined;
  clientKey?: string | null | undefined;
  findOrCreate?: { identityRef: string; email: string; link: string; fill: Readonly<Record<string, string>>; on?: { column: string; to: string } | undefined } | null | undefined;
  shareLink?: { column: string; key: string; addOn?: string | undefined } | null | undefined;
  sessionOnly?: boolean | undefined;
  heldBy?: string | undefined;
  heldFrom?: string | undefined;
  /** On the identity: the person downloads their own data (`GET /public/account/data`). */
  download?: true | undefined;
  forget?: { columns: readonly string[]; stamp?: string | undefined; flags?: readonly string[] | undefined; copies?: true | undefined; choices?: Readonly<Record<string, readonly ForgetStep[]>> | undefined; links?: readonly { table: string; column: string; people: readonly string[] }[] | undefined } | null | undefined;
  /** "Make a new link" for a signed-in person's row: the own link's code column, and the outbox kind that emails it. */
  newLink?: { column: string; kind: string; when?: { where: readonly StateCondition[] } | undefined; stopped?: string | undefined } | null | undefined;
  /** Columns left out of rows read through a parent unless the row's holder is the session's own person. */
  withhold?: { columns: readonly string[]; unlessHolder?: string | undefined; when?: WithholdWhen | undefined } | null | undefined;
  /** Rows read only with a code that unlocks them (`routes/public/code-guesses.ts`); null for none. */
  unlockBy?: CodeUnlock | null | undefined;
  /** Image columns any visitor may see (`routes/public/pictures.ts`). */
  pictures?: readonly string[] | undefined;
  /** File columns of product assets any visitor's browser may load (`routes/public/assets.ts`). */
  assets?: readonly string[] | undefined;
  /** Answers on every customer surface, whatever its audience, and on one switched off. */
  everySurface?: boolean | undefined;
  /** A look at one row is counted, shown under this name (`publicAccess.counted`); null or absent: never. */
  counted?: string | null | undefined;
}

export interface CompiledScope {
  version: 1;
  side: PublicSide;
  timezone: string;
  /** ISO-4217, when the scope serves money. */
  currency: string | null;
  claim: PublicScopeDocument['claim'] | null;
  /** The door, already defaulted — the request path reads one boolean. */
  documents: { create: boolean };
  byRef: ReadonlyMap<string, CompiledResource>;
}

/** A column set a table is known to have, supplied by the caller from the snapshot. */
export type TableColumnLookup = (table: string) => ReadonlySet<string> | null;

/**
 * Canonical IANA zone check.
 *
 * ── WHY NOT `new Intl.DateTimeFormat({ timeZone })` AND CATCH ──────────────
 * Because it accepts legacy aliases and SILENTLY REMAPS THEM, which is the
 * exact failure mode this field exists to prevent. Measured on this runtime:
 *
 *     "BST"  → Asia/Dhaka        (an operator means British Summer Time; they
 *                                 get Bangladesh Standard Time — SIX hours)
 *     "EST"  → America/Panama     (a real zone that never observes DST, so the
 *                                 error appears only half the year)
 *     "Zulu" → UTC
 *     "GMT"  → UTC
 *
 * Every one of those constructs without throwing. A validator built on the
 * throw would have passed "BST" and shipped a six-hour offset that looks like
 * data — the same shape as the one-hour bug that made this field mandatory in
 * the first place, only larger and harder to spot.
 *
 * So membership in the canonical list is the test. `Intl.supportedValuesOf`
 * returns the 400-odd canonical zones and deliberately excludes the aliases;
 * `UTC` is added back because it is canonical in every other sense and is what
 * a UTC-native deployment will write.
 *
 * Matching is case-insensitive and returns the CANONICAL spelling, so
 * `europe/london` is accepted and stored as `Europe/London` — a spelling
 * difference is a typo worth fixing for the operator, whereas an alias is a
 * meaning difference that only they can resolve.
 */
let canonicalZones: Map<string, string> | null = null;

function zoneIndex(): Map<string, string> {
  if (canonicalZones) return canonicalZones;
  const index = new Map<string, string>();
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  for (const z of supported) index.set(z.toLowerCase(), z);
  index.set('utc', 'UTC');
  canonicalZones = index;
  return index;
}

/** The canonical spelling of `tz`, or null when it is not a canonical IANA zone. */
export function canonicalTimeZone(tz: string): string | null {
  const index = zoneIndex();
  const hit = index.get(tz.toLowerCase());
  if (hit !== undefined) return hit;
  /*
   * Fallback for a runtime without `supportedValuesOf` (the index is then just
   * `UTC`). Require a `Region/City` shape and that Intl accepts it: that still
   * rejects every bare alias above, which is the property worth keeping.
   */
  if (index.size <= 1 && tz.includes('/')) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return tz;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Compile a scope document, or throw with every issue found — not just the
 * first. An operator fixing a scope in Studio should see the whole list.
 *
 * `columnsOf` is optional so a scope can be checked for internal consistency
 * before a connection is reachable (Studio authoring, unit tests). When it is
 * supplied, every named column is additionally checked to EXIST.
 */
/**
 * Tenant facts the CONNECTION carries, which a scope inherits when it does not
 * state its own. Absent in Studio authoring, where no connection has been
 * chosen yet — which is exactly why they are optional here.
 */
export interface InheritedTenantConfig {
  timezone?: string | null;
  currency?: string | null;
}

export interface CompileScopeOptions {
  /** The document was derived from a key's endpoint grants. */
  derived?: boolean;
}

export function compileScope(
  input: unknown,
  columnsOf?: TableColumnLookup,
  inherited?: InheritedTenantConfig,
  opts: CompileScopeOptions = {},
): CompiledScope {
  const parsed = (opts.derived === true ? derivedScopeDocumentSchema : publicScopeDocumentSchema).safeParse(input);
  if (!parsed.success) {
    throw new ScopeCompileError(
      parsed.error.issues.map((i) => {
        const path = i.path.join('.');
        // `exactOptionalPropertyTypes` is on: an optional property may be
        // ABSENT but may not be present-and-undefined. Spread it in or leave
        // it out; never write `column: undefined`.
        return path === ''
          ? { code: 'SCOPE_SHAPE_INVALID', message: i.message }
          : { code: 'SCOPE_SHAPE_INVALID', message: i.message, column: path };
      }),
    );
  }
  const doc = parsed.data;
  const issues: ScopeIssue[] = [];

  /*
   * Scope first, connection second. The scope is the narrower statement and the
   * operator wrote it more recently; inheritance is the default, not a
   * fallback that silently wins.
   */
  const declaredZone = doc.timezone ?? inherited?.timezone ?? null;
  const timezone = declaredZone === null ? null : canonicalTimeZone(declaredZone);
  if (timezone === null) {
    issues.push({
      code: 'SCOPE_TIMEZONE_INVALID',
      message:
        declaredZone === null
          ? // Naming both places matters: an operator told only "the scope has
            // no timezone" will add one to every scope instead of setting it
            // once on the connection, which is the whole point of the setting.
            'no time zone is configured. Set one on the connection, or state a ' +
            '`timezone` on this scope to override it.'
          : `"${declaredZone}" is not a canonical IANA time zone. Use a Region/City name such as ` +
            `"Europe/London". Abbreviations are refused because they are ambiguous: "BST" resolves ` +
            `to Asia/Dhaka, and "EST" to a zone that never observes daylight saving.`,
    });
  }

  const seen = new Set<string>();
  for (const r of doc.resources) {
    if (seen.has(r.ref)) {
      issues.push({ code: 'SCOPE_REF_DUPLICATE', message: `ref "${r.ref}" is declared twice`, ref: r.ref });
    }
    seen.add(r.ref);
  }

  for (const r of doc.resources) {
    /*
     * The meta namespace is not reachable through this door at any time. The
     * public surface addresses the DATA connection; a ref pointed at an
     * `adminium_` table would be asking the records API to serve the meta store
     * to the internet. Refused by name rather than by permission, because a
     * permission is something someone can grant. The table's own name is what
     * counts: every meta table starts with `adminium_`, while a MySQL database
     * named `adminium_shop` holds the operator's tables.
     */
    if (/(^|\.)adminium_[^.]*$/.test(r.table)) {
      issues.push({
        code: 'SCOPE_REF_META_NAMESPACE',
        message: `ref "${r.ref}" maps into the adminium_ namespace, which is never publishable`,
        ref: r.ref,
      });
    }

    /*
     * `columnsOf` returns null for a table the snapshot does not have.
     *
     * That USED to compile silently, and the failure surfaced at request time
     * as `PUBLIC_UPSTREAM_UNAVAILABLE` — a live probe hit it on a table created
     * after the last introspection. A scope naming a table that does not exist
     * is not a narrower scope; it is a broken one, and the operator authoring it
     * is the only person who can fix it. So it refuses here, where they can see
     * it, rather than at 3am to somebody anonymous.
     *
     * Only when a lookup was SUPPLIED: `compileScope` is also called without one
     * (Studio authoring before a connection is reachable, and unit tests), and
     * there "unknown" means "not checked" rather than "absent".
     */
    const known = columnsOf === undefined ? null : columnsOf(r.table);
    if (columnsOf !== undefined && known === null) {
      issues.push({
        code: 'SCOPE_TABLE_UNKNOWN',
        message: `${r.table} is not in this connection's schema snapshot — re-introspect, or correct the name`,
        ref: r.ref,
      });
    }
    const check = (col: string, code: string): void => {
      if (known && !known.has(col)) {
        issues.push({ code, message: `"${col}" is not a column of ${r.table}`, ref: r.ref, column: col });
      }
    };

    for (const c of r.expose) check(c, 'SCOPE_EXPOSE_UNKNOWN_COLUMN');
    for (const c of r.filterable) check(c, 'SCOPE_FILTERABLE_UNKNOWN_COLUMN');
    for (const c of r.searchable) check(c, 'SCOPE_SEARCHABLE_UNKNOWN_COLUMN');
    for (const c of r.orderable) check(c, 'SCOPE_ORDERABLE_UNKNOWN_COLUMN');
    for (const c of r.writable) check(c, 'SCOPE_WRITABLE_UNKNOWN_COLUMN');
    for (const c of Object.keys(r.writableWhen ?? {})) check(c, 'SCOPE_WRITABLE_WHEN_UNKNOWN_COLUMN');
    // The columns a create with children, a found person and a row's own link name: this table's, and each child's.
    for (const c of [r.expect, r.clientKey, r.findOrCreate?.email, r.findOrCreate?.link, r.shareLink?.column, ...(r.forget?.columns ?? []), r.forget?.stamp, ...(r.limits?.perValue?.columns ?? []), ...plainColumns(r.limits?.plainText)]) {
      if (c !== undefined) check(c, 'SCOPE_COLUMN_UNKNOWN');
    }
    const childColumns = (children: Readonly<Record<string, ScopeChild | z.infer<typeof scopeGrandchildSchema>>>): void => {
      for (const [name, child] of Object.entries(children)) {
        const own = columnsOf?.(child.table) ?? null;
        const named = [child.via, ...child.writable, ...(child.select ?? []), ...(child.requires ?? []), ...plainColumns(child.plainText), ...(child.position === undefined ? [] : [child.position])];
        for (const c of named) {
          if (own !== null && !own.has(c)) issues.push({ code: 'SCOPE_CHILD_UNKNOWN_COLUMN', message: `"${c}" is not a column of ${child.table} (${name})`, ref: r.ref, column: c });
        }
        if ('children' in child && child.children !== undefined) childColumns(child.children);
      }
    };
    childColumns(r.children ?? {});
    // A create for the address a session proved: alone, at that level, the column nobody's to send or read.
    const heldCreate = r.heldBy !== undefined && r.actions.length === 1 && r.actions[0] === 'create';
    if (r.heldBy !== undefined && r.actions.some((action) => action !== 'read')) {
      const named = r.writable.includes(r.heldBy) || r.expose.includes(r.heldBy) || Object.hasOwn(r.writableValues ?? {}, r.heldBy) || Object.hasOwn(r.defaults, r.heldBy);
      if (!heldCreate || r.level !== 'verified' || r.sessionOnly !== true || r.claim !== undefined || r.visibleWith !== undefined || named) {
        issues.push({ code: 'SCOPE_HELD_BY_CREATE', message: `ref "${r.ref}" adds rows for the address a session proved: a create alone, at level "verified", which neither takes nor answers "${r.heldBy}"`, ref: r.ref, column: r.heldBy });
      }
    }
    if (r.sessionOnly === true && !heldCreate && r.actions.some((action) => action !== 'read')) {
      issues.push({ code: 'SCOPE_SESSION_ONLY_WRITES', message: `ref "${r.ref}" is read by a session's holder alone, so it only reads`, ref: r.ref });
    }
    // A new link asked for only while the row holds these: columns of the table.
    for (const condition of r.newLink?.when?.where ?? []) check(condition.column, 'SCOPE_COLUMN_UNKNOWN');
    if (r.newLink?.stopped !== undefined) check(r.newLink.stopped, 'SCOPE_COLUMN_UNKNOWN');
    // Withheld columns: shown ones, on a signed-in person's rows reached through a parent (or another person's column).
    if (r.withhold !== undefined) {
      if (r.withhold.unlessHolder !== undefined) check(r.withhold.unlessHolder, 'SCOPE_COLUMN_UNKNOWN');
      for (const condition of r.withhold.when?.where ?? []) check(condition.column, 'SCOPE_COLUMN_UNKNOWN');
      for (const link of r.withhold.when?.linked ?? []) check(link.via, 'SCOPE_COLUMN_UNKNOWN');
      for (const c of r.withhold.columns) {
        if (!r.expose.includes(c)) issues.push({ code: 'SCOPE_WITHHOLD_SHAPE', message: `"${c}" is withheld by ref "${r.ref}", so it is one of the columns it shows`, ref: r.ref, column: c });
        // Filtering, searching or ordering by it would tell a reader what it holds without showing it.
        if ((r.filterable ?? []).includes(c) || (r.searchable ?? []).includes(c) || (r.orderable ?? []).includes(c)) {
          issues.push({ code: 'SCOPE_WITHHOLD_SHAPE', message: `"${c}" is withheld by ref "${r.ref}", so it is never filtered, searched or ordered by`, ref: r.ref, column: c });
        }
      }
      const throughParent = r.visibleWith !== undefined || (r.claim?.column !== undefined && r.claim.column !== r.withhold.unlessHolder);
      // A row's own link may hold back columns while a condition holds (it names nobody, so no holder).
      const ownLink = doc.claim?.ref === r.ref && doc.claim.strategy === 'token' && r.withhold.when !== undefined && r.withhold.unlessHolder === undefined;
      if (doc.side !== 'customer' || (!throughParent && !ownLink) || (doc.claim?.ref === r.ref && !ownLink)) {
        issues.push({ code: 'SCOPE_WITHHOLD_SHAPE', message: `ref "${r.ref}" withholds columns only from a signed-in person's rows read through a parent`, ref: r.ref });
      }
    }
    /*
     * A file is a person's own, downloaded through the row that names it: a
     * column the resource shows, on a resource a claim or a parent opens.
     */
    for (const c of r.files ?? []) {
      // A caller who wrote the column would choose which file the next download serves — unless all they may name there is their own upload.
      if (r.writable.includes(c) && !(r.uploads ?? []).includes(c)) {
        issues.push({ code: 'SCOPE_FILES_WRITABLE', message: `"${c}" is offered for download, so a caller never writes it`, ref: r.ref, column: c });
      }
      if (!r.expose.includes(c)) {
        issues.push({ code: 'SCOPE_FILES_NOT_EXPOSED', message: `"${c}" offers its file for download, so it is one of the columns shown`, ref: r.ref, column: c });
      }
    }
    // Media is played by a link the server hands out for the file the row names: a column shown, which no caller writes.
    for (const c of r.media ?? []) {
      if (r.writable.includes(c)) issues.push({ code: 'SCOPE_MEDIA_WRITABLE', message: `"${c}" is played by a signed link, so a caller never writes it`, ref: r.ref, column: c });
      if (!r.expose.includes(c)) issues.push({ code: 'SCOPE_MEDIA_NOT_EXPOSED', message: `"${c}" is played by a signed link, so it is one of the columns shown`, ref: r.ref, column: c });
    }
    // A guest's upload is named by a write: a column the write may write.
    for (const c of r.uploads ?? []) {
      if (!r.writable.includes(c)) issues.push({ code: 'SCOPE_UPLOADS_NOT_WRITABLE', message: `"${c}" is filled by naming an upload, so it is writable`, ref: r.ref, column: c });
    }
    // A gated entry's files go to the person who holds the row, as the row does.
    if ((r.files ?? []).length > 0 && ((r.claim === undefined && r.visibleWith === undefined && r.holds === undefined) || r.claim?.optional === true)) {
      issues.push({ code: 'SCOPE_FILES_UNCLAIMED', message: `ref "${r.ref}" offers files, which are a signed-in person's own: it needs a claim, a parent or a holding`, ref: r.ref });
    }
    issues.push(...unlockShapeIssues(r));
    for (const c of r.requires ?? []) {
      if (!r.writable.includes(c)) {
        issues.push({ code: 'SCOPE_REQUIRES_NOT_WRITABLE', message: `"${c}" must be filled by a write here, but is not writable`, ref: r.ref, column: c });
      }
    }
    // Asked for only with some values of another column: both written here, and the other one held to listed values.
    for (const [c, when] of Object.entries(r.requiresWhen ?? {})) {
      for (const [other, values] of Object.entries(when)) {
        const pinned = r.writableValues?.[other];
        const fits = r.writable.includes(c) && r.writable.includes(other) && other !== c && !(r.requires ?? []).includes(c) && pinned !== undefined && values.every((value) => pinned.some((allowed) => allowed === value));
        if (!fits) {
          issues.push({ code: 'SCOPE_REQUIRES_NOT_WRITABLE', message: `"${c}" is asked for with some values of "${other}": both must be writable, "${other}" must list its values, and "${c}" is not required by every write too`, ref: r.ref, column: c });
        }
      }
    }
    for (const c of Object.keys(r.writableValues ?? {})) {
      if (!r.writable.includes(c)) {
        issues.push({ code: 'SCOPE_WRITABLE_VALUES_NOT_WRITABLE', message: `"${c}" lists the values a caller may write, but is not writable`, ref: r.ref, column: c });
      }
    }
    for (const c of r.where) check(c.column, 'SCOPE_WHERE_UNKNOWN_COLUMN');
    /*
     * Defaults were the one list not checked against the snapshot, and the
     * omission became load-bearing with `$generate`: a default on a mistyped
     * column used to fail at insert time as an unhelpful "that write was
     * refused", and a MINTED default on a mistyped column would fail the same
     * way while the row it was supposed to identify looked correctly declared.
     */
    for (const c of Object.keys(r.defaults)) check(c, 'SCOPE_DEFAULT_UNKNOWN_COLUMN');

    /*
     * A filterable/searchable/orderable column that is not exposed is a read
     * primitive for a column the caller cannot see — the exact shape of the
     * `q=` oracle the `searchable` rule below exists to close, arrived at from
     * a different direction.
     */
    const exposed = new Set(r.expose);
    for (const c of r.filterable) {
      if (!exposed.has(c)) {
        issues.push({
          code: 'SCOPE_FILTERABLE_NOT_EXPOSED',
          message: `"${c}" is filterable but not exposed — that is a read primitive for a hidden column`,
          ref: r.ref,
          column: c,
        });
      }
    }
    for (const c of r.searchable) {
      if (!exposed.has(c)) {
        issues.push({
          code: 'SCOPE_SEARCHABLE_NOT_EXPOSED',
          message: `"${c}" is searchable but not exposed — substring matching leaks it a character at a time`,
          ref: r.ref,
          column: c,
        });
      }
    }
    for (const c of r.orderable) {
      if (!exposed.has(c)) {
        issues.push({
          code: 'SCOPE_ORDERABLE_NOT_EXPOSED',
          message: `"${c}" is orderable but not exposed — ordering reveals it comparison by comparison`,
          ref: r.ref,
          column: c,
        });
      }
    }

    /*
     * A caller must never be able to move a row out of its own scope — unless
     * the resource pins both ends of the change: the state the row must be in
     * (`writableWhen`, part of the UPDATE itself) and the values it may take
     * (`writableValues`). A kiosk reads today's visits from booked to ready
     * and may move one from booked to checked in, and nothing else.
     */
    const writable = new Set(r.writable);
    const pinned = (column: string) => r.writableWhen?.[column] !== undefined && r.writableValues?.[column] !== undefined;
    for (const c of r.where) {
      if (writable.has(c.column) && !pinned(c.column)) {
        issues.push({
          code: 'SCOPE_WHERE_COLUMN_WRITABLE',
          message: `"${c.column}" is constrained by the mandatory predicate and also writable — a caller could write itself out of scope`,
          ref: r.ref,
          column: c.column,
        });
      }
    }
    if (r.claim?.column !== undefined && writable.has(r.claim.column)) {
      issues.push({
        code: 'SCOPE_CLAIM_COLUMN_WRITABLE',
        message: `"${r.claim.column}" gates this resource for a claimed session and must not be writable`,
        ref: r.ref,
        column: r.claim.column,
      });
    }
    // A claim through another table's column gates the rows just the same: a caller who could write it would file a row under someone else.
    if (r.claim?.via !== undefined && writable.has(r.claim.via.localColumn)) {
      issues.push({
        code: 'SCOPE_CLAIM_COLUMN_WRITABLE',
        message: `"${r.claim.via.localColumn}" gates this resource for a claimed session and must not be writable`,
        ref: r.ref,
        column: r.claim.via.localColumn,
      });
    }
    /*
     * A row changeable only once its date is past (an offer out of date) must
     * not let the same caller move that date: they would write it forward and
     * the row would be in date again, on its old terms.
     */
    for (const [column, when] of Object.entries(r.writableWhen ?? {})) {
      if (isMomentWindow(when)) {
        // A child's create inside its parent's window: the link names the parent the create is for, so it is written.
        const createsUnder = !r.actions.includes('update') && r.visibleWith?.localColumn === column;
        issues.push(...momentWindowIssues(r.ref, column, when, createsUnder ? new Set([...writable].filter((c) => c !== column)) : writable, r.writableValues ?? {}, r.defaults));
        continue;
      }
      if (when !== 'before-today') continue;
      const reachable =
        writable.has(column) ||
        Object.prototype.hasOwnProperty.call(r.writableValues ?? {}, column) ||
        Object.prototype.hasOwnProperty.call(r.defaults, column);
      if (reachable) {
        issues.push({
          code: 'SCOPE_WRITABLE_WHEN_COLUMN_WRITABLE',
          message: `"${column}" decides when this row may change ("before-today"), so it must not be writable`,
          ref: r.ref,
          column,
        });
      }
    }

    /*
     * `$generate` SENTINELS — the shape, and the one place they may not sit.
     *
     * A malformed sentinel is refused rather than treated as a literal, for the
     * reason `generate.ts` gives at length: an object with a `$generate` key is
     * always an instruction here, so a typo in it must fail where the operator
     * is looking rather than be serialized into their column at 3am.
     *
     * ── AND WHY WRITABLE IS REFUSED FOR A SENTINEL AND NOT FOR A LITERAL ────
     *
     * A literal default on a writable column is merely useless: the caller may
     * send the column, and `prepareValues` throws their value away. Odd, and
     * nothing worse, which is why it has always been allowed.
     *
     * A MINTED default on a writable column is a different claim. Every one of
     * them exists because the value must be the SERVER's — an id nobody can
     * guess, a timestamp nobody can backdate — and listing the column writable
     * is the scope saying, in the same document, that a caller may choose it.
     * Today the default wins and the write is safe; the refusal is for the day
     * somebody reorders those two lines in `prepareValues`, or reads the scope
     * and believes the half of it that is a lie. A contradiction a reader can
     * resolve two ways does not belong in a security document.
     */
    for (const [column, value] of Object.entries(r.defaults)) {
      const reading = readGenerator(value);
      if (reading === null) continue;
      if (reading.problem === 'extra-keys') {
        issues.push({
          code: 'SCOPE_DEFAULT_GENERATE_SHAPE',
          message: `default for "${column}" carries "$generate" alongside other keys — a sentinel is exactly { "$generate": … }`,
          ref: r.ref,
          column,
        });
        continue;
      }
      if (reading.problem === 'unknown-generator') {
        issues.push({
          code: 'SCOPE_DEFAULT_GENERATE_UNKNOWN',
          message: `default for "${column}" asks for "${String(reading.raw)}" — the generators are ${PUBLIC_GENERATORS.join(', ')}`,
          ref: r.ref,
          column,
        });
        continue;
      }
      if (writable.has(column)) {
        issues.push({
          code: 'SCOPE_DEFAULT_GENERATE_WRITABLE',
          message: `"${column}" is generated by the server and also writable — a generated value exists because the caller may not choose it`,
          ref: r.ref,
          column,
        });
      }
    }

    for (const c of r.where) {
      const needsValue = c.op !== 'is_null' && c.op !== 'not_null' && !isRelativeOp(c.op);
      if (needsValue && c.value === undefined) {
        issues.push({
          code: 'SCOPE_WHERE_VALUE_MISSING',
          message: `condition on "${c.column}" uses "${c.op}" and needs a value`,
          ref: r.ref,
          column: c.column,
        });
      }
    }

    /* Declaring a write action with nothing writable is almost always a mistake. */
    for (const a of r.actions) {
      if (WRITING_ACTIONS.has(a) && r.writable.length === 0) {
        issues.push({
          code: 'SCOPE_ACTION_WITHOUT_WRITABLE',
          message: `ref "${r.ref}" declares "${a}" but lists no writable columns`,
          ref: r.ref,
        });
      }
    }

    if (r.defaultLimit !== undefined && r.defaultLimit > r.limit) {
      issues.push({
        code: 'SCOPE_DEFAULT_LIMIT_ABOVE_LIMIT',
        message: `ref "${r.ref}" pages ${r.defaultLimit} rows by default but caps a page at ${r.limit}`,
        ref: r.ref,
      });
    }
    /*
     * The default order is the SERVER's choice, so it needs no `orderable`
     * entry — but it still sorts by a column, and a sort by a hidden column
     * reveals it comparison by comparison, exactly as `orderable` would.
     */
    if (r.defaultOrder !== undefined) {
      const column = r.defaultOrder.slice(0, r.defaultOrder.lastIndexOf('.'));
      check(column, 'SCOPE_DEFAULT_ORDER_UNKNOWN_COLUMN');
      if (!exposed.has(column)) {
        issues.push({
          code: 'SCOPE_DEFAULT_ORDER_NOT_EXPOSED',
          message: `ref "${r.ref}" orders by "${column}", which it does not expose`,
          ref: r.ref,
          column,
        });
      }
    }

    /* `via` is one hop, and the hop must land on a ref this scope declares. */
    if (r.claim?.via && !seen.has(r.claim.via.ref)) {
      issues.push({
        code: 'SCOPE_CLAIM_VIA_UNKNOWN_REF',
        message: `claim.via points at "${r.claim.via.ref}", which this scope does not declare`,
        ref: r.ref,
      });
    }
    if (r.claim?.via && r.claim.column !== undefined) {
      issues.push({
        code: 'SCOPE_CLAIM_AMBIGUOUS',
        message: `ref "${r.ref}" sets both claim.column and claim.via — pick one`,
        ref: r.ref,
      });
    }

    /*
     * A customer-side resource with no mandatory predicate AND no claim is the
     * whole table, published. Sometimes that is right — a menu, a course
     * catalogue — so this refuses only when the resource is also `sensitive`.
     */
    if (doc.side === 'customer' && r.sensitive && r.where.length === 0 && !r.claim && !r.visibleWith) {
      issues.push({
        code: 'SCOPE_SENSITIVE_UNSCOPED',
        message: `ref "${r.ref}" is marked sensitive but has neither a mandatory predicate nor a claim`,
        ref: r.ref,
      });
    }
  }

  /*
   * The document door is a CUSTOMER-side affordance and nothing else.
   *
   * A staff-side key belongs to a person Adminium can authenticate, and the
   * staff surfaces already have `POST /api/v1/documents/render` behind a real
   * session and a real grant. Offering the same thing through a publishable key
   * would be a second, weaker door into the same pipeline — one whose whole
   * defence is that a human settles what comes out of it, which is
   * ceremony when the caller is already a known user.
   */
  if (doc.documents?.create === true && doc.side === 'staff') {
    issues.push({
      code: 'SCOPE_DOCUMENTS_STAFF_SIDE',
      message:
        'documents.create is a customer-side flag — a staff surface draws documents through the ' +
        'authenticated API',
    });
  }

  /*
   * The claim-tier rule, enforced here rather than documented. A `lookup`
   * claim is possession-of-a-reference; the pilot's own model app matched on a
   * mobile number and a date of birth, both low-entropy personal data, against
   * sequential references. That is acceptable for "track my order" and is not
   * acceptable for a medical record.
   */
  if (doc.claim) {
    const target = doc.resources.find((r) => r.ref === doc.claim?.ref);
    if (!target) {
      issues.push({
        code: 'SCOPE_CLAIM_UNKNOWN_REF',
        message: `claim targets ref "${doc.claim.ref}", which this scope does not declare`,
      });
    } else {
      /*
       * A `lookup` claim on a sensitive identity opens only the identity's
       * own select ("found you" — a name), never more: every OTHER sensitive
       * resource it opens must ask for a `verified` session, which only the
       * emailed code gives. Without a code to send, a sensitive identity
       * cannot be claimed by lookup at all.
       */
      if (doc.claim.strategy === 'lookup' && target.sensitive && doc.claim.verify === undefined) {
        issues.push({
          code: 'SCOPE_CLAIM_TIER_TOO_WEAK',
          message: `ref "${target.ref}" is sensitive, so it cannot be claimed by reference lookup — use "email-code" or "external"`,
          ref: target.ref,
        });
      }
      if (doc.claim.strategy === 'lookup' && target.sensitive) {
        for (const r of doc.resources) {
          if (r.ref === target.ref || !r.sensitive || (r.claim === undefined && r.visibleWith === undefined) || r.level === 'verified') continue;
          issues.push({
            code: 'SCOPE_CLAIM_TIER_TOO_WEAK',
            message: `ref "${r.ref}" is sensitive and opened by a lookup claim, so it needs a verified session`,
            ref: r.ref,
          });
        }
      }
      /*
       * Where a code proves the person, the address it goes to and the
       * details that find them are theirs alone to change — through the code
       * flow, never a PATCH: a found session that could write the address
       * would send the next code to itself. Nor may anyone make a row there
       * with a stranger's details, which would leave two matching rows and
       * lock the real person out of every claim.
       */
      /*
       * A token opens its row to whoever holds the link: the key reads, and
       * nothing through it changes a row — the page it serves is a
       * read-only handover.
       */
      if (doc.claim.strategy === 'token') {
        for (const r of doc.resources) {
          /*
           * The owner's own link reads and changes; it creates only rows that
           * belong to the one it opens, and removes only the row it opens,
           * while that row is in a state the resource lists (a draft).
           */
          const removes = r.ref === doc.claim.ref && r.visibleWith === undefined && Object.values(r.writableWhen ?? {}).some((when) => Array.isArray(when));
          const allowed =
            doc.claim.own === true
              ? (action: PublicAction) => action === 'read' || action === 'update' || (action === 'create' && r.visibleWith !== undefined) || (action === 'delete' && removes)
              : (action: PublicAction) => action === 'read';
          if (r.actions.some((action) => !allowed(action))) {
            issues.push({
              code: 'SCOPE_CLAIM_TOKEN_READ_ONLY',
              message: doc.claim.own === true ? `"${r.ref}" is opened by the row's own link, so it reads, changes, makes only child rows, and removes only its own row while it is in a state it lists` : `"${r.ref}" is opened by a shared link, so it only reads`,
              ref: r.ref,
            });
          }
        }
        if (doc.claim.match.length !== 1) {
          issues.push({ code: 'SCOPE_CLAIM_TOKEN_SHAPE', message: 'a shared link matches one column: the token' });
        }
        /*
         * The code opens the row and is never read back through it — not
         * shown, and not filtered, searched or ordered by, which would read it
         * a character at a time. A code column is no secret to the staff who
         * read the table (`effective-schema.ts`), so this is what keeps it
         * off the page it opens.
         */
        for (const r of doc.resources) {
          if (!sameTable(r.table, target.table)) continue;
          for (const column of doc.claim.match) {
            const lists = [r.expose, r.filterable, r.searchable, r.orderable].filter((list) => list.includes(column));
            if (lists.length > 0) {
              issues.push({ code: 'SCOPE_CLAIM_TOKEN_SHOWN', message: `"${r.ref}" shows "${column}", the code its shared link opens it with`, ref: r.ref, column });
            }
          }
        }
        const cols = columnsOf?.(target.table) ?? null;
        if (doc.claim.address !== undefined && doc.claim.own !== true) {
          issues.push({ code: 'SCOPE_CLAIM_TOKEN_SHAPE', message: "a link is emailed to its row's own address only when it is the owner's own" });
        }
        for (const column of [doc.claim.expires, doc.claim.stopped, ...(doc.claim.address ?? [])]) {
          if (column !== undefined && cols !== null && !cols.has(column)) {
            issues.push({ code: 'SCOPE_CLAIM_UNKNOWN_COLUMN', message: `"${column}" is not a column of ${target.table}`, column });
          }
        }
      } else if (doc.claim.expires !== undefined || doc.claim.stopped !== undefined || doc.claim.own !== undefined || doc.claim.address !== undefined) {
        issues.push({ code: 'SCOPE_CLAIM_TOKEN_SHAPE', message: 'only a shared link expires, is stopped, or is the owner\'s own' });
      }
      if (doc.claim.verify !== undefined || doc.claim.strategy === 'token') {
        // An own link's end and stop are the owner's to change only through Adminium, like its code.
        // So are the addresses it may be emailed to: whoever holds it could otherwise send it on.
        const ends = doc.claim.own === true ? [doc.claim.expires, doc.claim.stopped, ...(doc.claim.address ?? [])].filter((c): c is string => c !== undefined) : [];
        const guarded = new Set([...(doc.claim.email === undefined ? [] : [doc.claim.email]), ...doc.claim.match, ...ends]);
        for (const r of doc.resources) {
          if (!sameTable(r.table, target.table)) continue;
          for (const column of r.writable ?? []) {
            if (!guarded.has(column)) continue;
            issues.push({
              code: 'SCOPE_CLAIM_COLUMN_WRITABLE',
              message: `"${column}" proves who a person is, so "${r.ref}" may not write it`,
              ref: r.ref,
              column,
            });
          }
          if (r.actions.includes('create')) {
            issues.push({ code: 'SCOPE_CLAIM_TABLE_CREATE', message: `"${r.ref}" may not create rows where people prove who they are`, ref: r.ref });
          }
        }
      }
      if (doc.claim.verify !== undefined && (doc.claim.email === undefined || (columnsOf?.(target.table) ?? null)?.has(doc.claim.email) === false)) {
        issues.push({
          code: 'SCOPE_CLAIM_UNKNOWN_COLUMN',
          message: `a code is emailed to the claimed row, so the claim names a column of ${target.table} holding the address`,
          ...(doc.claim.email === undefined ? {} : { column: doc.claim.email }),
        });
      }
      /*
       * A link identity is one thing: the strategy, the verify and the proof
       * say it together. A link emailed on request is only as hard to farm as
       * the request, so the request always asks the human check.
       */
      if ((doc.claim.strategy === 'email-link') !== (doc.claim.verify === 'email-link')) {
        issues.push({ code: 'SCOPE_CLAIM_LINK_MISMATCH', message: 'a sign-in link is both the strategy and the verify of a claim, or neither' });
      }
      if (doc.claim.strategy === 'email-link' && doc.claim.humanCheck !== true) {
        issues.push({ code: 'SCOPE_CLAIM_LINK_PROOF', message: 'a sign-in link is emailed on request, so the request asks the human check' });
      }
      const cols = columnsOf?.(target.table) ?? null;
      for (const c of doc.claim.match) {
        if (cols && !cols.has(c)) {
          issues.push({
            code: 'SCOPE_CLAIM_UNKNOWN_COLUMN',
            message: `claim matches on "${c}", which is not a column of ${target.table}`,
            column: c,
          });
        }
      }
    }
  }

  for (const r of doc.resources) {
    // A session claimed through another identity must never open this one.
    // Judged where there is an identity to compare with: an endpoint alone has none.
    if (r.claim?.ref !== undefined && doc.claim !== undefined && r.claim.ref !== doc.claim.ref) {
      issues.push({
        code: 'SCOPE_CLAIM_REF_MISMATCH',
        message: `ref "${r.ref}" is opened by a claim on "${r.claim.ref}", which is not this scope's identity`,
        ref: r.ref,
      });
    }
    // Only a create may go through without a session: a read or a change that
    // did would reach every row.
    if (r.claim?.optional === true && r.actions.some((action) => action !== 'create')) {
      issues.push({ code: 'SCOPE_CLAIM_OPTIONAL_NOT_CREATE', message: `ref "${r.ref}" may go without a session only as a create`, ref: r.ref });
    }
    if (r.level === 'verified' && doc.claim !== undefined && doc.claim.verify === undefined && doc.claim.own !== true) {
      issues.push({
        code: 'SCOPE_LEVEL_UNREACHABLE',
        message: `ref "${r.ref}" needs a verified session, and this scope's claim sends no code to verify one`,
        ref: r.ref,
      });
    }
    // A proved create opened by a claim is only as proved as that claim: the claim must ask one too.
    if (r.humanCheck === true && r.claim?.ref !== undefined && doc.claim !== undefined && doc.claim.humanCheck !== true) {
      issues.push({ code: 'SCOPE_PROOF_CLAIM_MISSING', message: `ref "${r.ref}" asks a proof, and the claim that opens it does not`, ref: r.ref });
    }
    if (r.perPerson !== undefined) {
      // Counted on the single create alone: a door that makes rows another way would pass it by.
      if (!r.actions.includes('create') || r.actions.includes('batch') || r.enrol !== undefined || r.book !== undefined) {
        issues.push({ code: 'SCOPE_PER_PERSON_NO_CREATE', message: `ref "${r.ref}" limits what one person makes, so it takes creates one at a time: no batch, enrolment or booking`, ref: r.ref });
      }
      if (r.claim === undefined && r.visibleWith === undefined && r.holds === undefined && r.level === undefined) {
        issues.push({ code: 'SCOPE_CLAIM_MISSING', message: `ref "${r.ref}" limits what one signed-in person makes, and nobody signs in to use it`, ref: r.ref });
      }
    }
    if ((r.onClaim !== undefined || r.maxOpen !== undefined) && r.claim === undefined) {
      issues.push({ code: 'SCOPE_CLAIM_MISSING', message: `ref "${r.ref}" limits a signed-in create, and is opened by no claim`, ref: r.ref });
    }
  }

  issues.push(...visibleWithIssues(doc, columnsOf));
  issues.push(...shopperIssues(doc, columnsOf));

  if (issues.length > 0) throw new ScopeCompileError(issues);

  /*
   * `timezone` is non-null here: a null pushed an issue above, and any issue
   * threw. Restated rather than asserted with `!` so the invariant survives a
   * future edit that adds an early return between the two — the compiler then
   * keeps checking it instead of trusting a bang that has stopped being true.
   */
  if (timezone === null) {
    throw new ScopeCompileError([
      { code: 'SCOPE_TIMEZONE_INVALID', message: 'time zone did not resolve' },
    ]);
  }

  const byRef = new Map<string, CompiledResource>();
  for (const r of doc.resources) {
    byRef.set(r.ref, {
      ref: r.ref,
      table: r.table,
      actions: new Set(r.actions),
      expose: [...r.expose],
      filterable: new Set(r.filterable),
      searchable: [...r.searchable],
      orderable: new Set(r.orderable),
      shopper:
        r.shopper === undefined
          ? null
          : {
              ops: new Map(Object.entries(r.shopper.ops).map(([column, ops]) => [column, new Set(ops)])),
              via: r.shopper.via === undefined ? null : { ref: r.shopper.via.ref, on: r.shopper.via.on, ops: new Map(Object.entries(r.shopper.via.ops).map(([column, ops]) => [column, new Set(ops)])) },
              count: r.shopper.count === true,
            },
      writable: new Set(r.writable),
      defaults: { ...r.defaults },
      where: {
        fixed: toRecordFilter(r.where.filter((c) => !isRelativeOp(c.op))),
        relative: r.where.flatMap((c): RelativeCondition[] =>
          isRelativeOp(c.op) ? [{ column: c.column, op: c.op, ...(c.days === undefined ? {} : { days: c.days }), ...(c.or_empty === true ? { orEmpty: true as const } : {}) }] : [],
        ),
      },
      writableValues: { ...(r.writableValues ?? {}) },
      requires: [...(r.requires ?? [])],
      ...(r.requiresWhen === undefined ? {} : { requiresWhen: structuredClone(r.requiresWhen) }),
      files: [...(r.files ?? [])],
      media: [...(r.media ?? [])],
      uploads: [...(r.uploads ?? [])],
      writableWhen: { ...(r.writableWhen ?? {}) },
      level: r.level ?? 'lookup',
      onClaim: r.onClaim === undefined ? null : { clear: [...r.onClaim.clear] },
      maxOpen: r.maxOpen === undefined ? null : { ...r.maxOpen },
      rank: r.rank === undefined ? null : { ...r.rank },
      humanCheck: r.humanCheck === true,
      ...(r.pay === true ? { pay: true } : {}),
      ...(r.requirePayments === undefined ? {} : { requirePayments: r.requirePayments }),
      ...(r.holds === undefined ? {} : { holds: structuredClone(r.holds) }),
      ...(r.guardians === undefined ? {} : { guardians: structuredClone(r.guardians) }),
      ...(r.guardian === undefined ? {} : { guardian: structuredClone(r.guardian) }),
      ...(r.family === undefined ? {} : { family: true as const }),
      ...(r.ofStaff === undefined ? {} : { ofStaff: true as const }),
      ...(r.measured === undefined ? {} : { measured: { ...r.measured } }),
      ...(r.seats === undefined ? {} : { seats: structuredClone(r.seats) }),
      ...(r.enrol === undefined ? {} : { enrol: structuredClone(r.enrol) }),
      ...(r.book === undefined ? {} : { book: structuredClone(r.book) }),
      ...(r.sessionCode === undefined ? {} : { sessionCode: structuredClone(r.sessionCode) }),
      ...(r.namesShown === undefined ? {} : { namesShown: true as const }),
      ...(r.perPerson === undefined ? {} : { perPerson: { ...r.perPerson } }),
      anonymous: r.anonymous === undefined ? null : { ...r.anonymous },
      limits: r.limits === undefined ? null : { ...r.limits },
      requireSetting: (r.requireSetting ?? []).map((setting) => ({ ...setting })),
      claim: r.claim ?? null,
      visibleWith: r.visibleWith === undefined ? null : { ...r.visibleWith },
      sensitive: r.sensitive,
      limit: r.limit,
      defaultLimit: r.defaultLimit ?? r.limit,
      defaultOrder: r.defaultOrder ?? null,
      rate: r.rate === undefined ? null : { max: r.rate.max, windowMs: r.rate.windowMs, ...(r.rate.usual === true ? { usual: true as const } : {}) },
      response: { shape: r.response?.shape ?? 'wrapped' },
      count: r.count,
      kind: r.kind ?? 'records',
      ...(r.capacity === undefined ? {} : { capacity: r.capacity }),
      ...(r.capacityRule === undefined ? {} : { capacityRule: r.capacityRule }),
      ...(r.showLeft === undefined ? {} : { showLeft: { ...r.showLeft } }),
      ...(r.under === undefined ? {} : { under: r.under }),
      ...(r.words === undefined ? {} : { words: { addOn: r.words.addOn, id: r.words.id } }),
      confirm: r.confirm ?? null,
      children: new Map(Object.entries(r.children ?? {})),
      agrees: [...(r.agrees ?? [])],
      dryRun: r.dryRun === true,
      expect: r.expect ?? null,
      clientKey: r.clientKey ?? null,
      findOrCreate: r.findOrCreate === undefined ? null : { ...r.findOrCreate, fill: { ...(r.findOrCreate.fill ?? {}) } },
      shareLink: r.shareLink === undefined ? null : { ...r.shareLink },
      sessionOnly: r.sessionOnly === true,
      ...(r.heldBy === undefined ? {} : { heldBy: r.heldBy }),
      ...(r.heldFrom === undefined ? {} : { heldFrom: r.heldFrom }),
      ...(r.download === true ? { download: true as const } : {}),
      forget:
        r.forget === undefined
          ? null
          : {
              columns: [...r.forget.columns],
              ...(r.forget.stamp === undefined ? {} : { stamp: r.forget.stamp }),
              ...(r.forget.flags === undefined ? {} : { flags: [...r.forget.flags] }),
              ...(r.forget.copies === true ? { copies: true as const } : {}),
              ...(r.forget.choices === undefined ? {} : { choices: structuredClone(r.forget.choices) }),
              ...(r.forget.links === undefined ? {} : { links: r.forget.links.map((link) => ({ ...link, people: [...link.people] })) }),
            },
      newLink: r.newLink === undefined ? null : { column: r.newLink.column, kind: r.newLink.kind, ...(r.newLink.when === undefined ? {} : { when: structuredClone(r.newLink.when) as { where: StateCondition[] } }), ...(r.newLink.stopped === undefined ? {} : { stopped: r.newLink.stopped }) },
      withhold:
        r.withhold === undefined
          ? null
          : {
              columns: [...r.withhold.columns],
              ...(r.withhold.unlessHolder === undefined ? {} : { unlessHolder: r.withhold.unlessHolder }),
              ...(r.withhold.when === undefined ? {} : { when: structuredClone(r.withhold.when) as WithholdWhen }),
            },
      unlockBy: r.unlockBy === undefined ? null : { ...r.unlockBy, ...(r.unlockBy.where === undefined ? {} : { where: r.unlockBy.where.map((w) => ({ ...w })) }) },
      pictures: [...(r.pictures ?? [])],
      assets: [...(r.assets ?? [])],
      everySurface: r.everySurface === true,
      counted: r.counted ?? null,
    });
  }

  return {
    version: 1,
    side: doc.side,
    // The CANONICAL spelling, not what was written — see `canonicalTimeZone`.
    timezone: timezone,
    // Same inheritance as the zone, same order: the scope overrides, the
    // connection supplies. Null only when neither has one, which is legitimate
    // — a scope exposing no money needs no currency.
    currency: doc.currency ?? inherited?.currency ?? null,
    claim: doc.claim ?? null,
    // Defaulted HERE so the request path reads one boolean rather than three
    // levels of optional, and so "absent" and "false" cannot mean two things.
    documents: { create: doc.documents?.create ?? false },
    byRef,
  };
}

/**
 * Every refusal a `visibleWith` resource can meet, judged over the whole
 * document because a child is only as closed as the chain above it.
 *
 * The chain must reach a resource a person claims (a real claim, not an
 * optional one) in at most two steps, each parent must READ, and a child
 * reads and may create — it never changes or removes a row, and none of the
 * options that count a person's own rows (`rank`, `maxOpen`, `onClaim`,
 * `anonymous`) apply, since each of those reads `claim` and would count the
 * whole table. A create needs the child to point at its parent through a
 * column the caller writes: a child the parent points at cannot be made by a
 * guest (the parent would have to be changed to name it).
 */
/**
 * Whether two names name one table. A scope may spell a table with its schema
 * or without (`public.proposals`, `proposals`) and the snapshot finds both, so
 * a rule that compared the strings would let a door through by spelling it the
 * other way. The table's own name decides, whatever the schema: two schemas
 * with a table of one name count as one, which refuses more, never less.
 */
function sameTable(a: string, b: string): boolean {
  return a === b || a.slice(a.lastIndexOf('.') + 1) === b.slice(b.lastIndexOf('.') + 1);
}

/**
 * A shopper's list, checked against the scope it sits in: it is read by
 * anyone, or it is a member's (a verified session's, narrowed by a claim, a
 * parent or a holding, that only reads); the operators name filterable
 * columns; a filter through another resource reads one that
 * anyone reads (records, no claim, no parent, no level, no code, nothing
 * withheld), on another table, whose `on` column points here, and asks only
 * of columns it shows.
 */
function shopperIssues(doc: PublicScopeDocument, columnsOf: TableColumnLookup | undefined): ScopeIssue[] {
  const issues: ScopeIssue[] = [];
  const byRef = new Map(doc.resources.map((r) => [r.ref, r]));
  for (const r of doc.resources) {
    const shopper = r.shopper;
    if (shopper === undefined) continue;
    const push = (code: string, message: string, column?: string): void => {
      issues.push({ code, message, ref: r.ref, ...(column === undefined ? {} : { column }) });
    };
    // What a list is asked is ANDed with what its reader may read: so either everybody reads it, or a person proved who they are.
    const asksNobody = r.claim === undefined && r.visibleWith === undefined && r.level === undefined && r.holds === undefined && r.sessionOnly !== true;
    const members = r.level === 'verified' && (r.claim?.column !== undefined || r.visibleWith !== undefined || r.holds !== undefined) && doc.claim?.ref !== r.ref && doc.claim?.strategy !== 'token';
    const narrowed = r.ofStaff !== true && r.family !== true && r.heldBy === undefined && r.unlockBy === undefined;
    if (!(asksNobody || members) || !narrowed || r.actions.some((action) => action !== 'read')) {
      push('SCOPE_SHOPPER_NOT_A_LIST', `ref "${r.ref}" takes filters, a search or an order, so it only reads, and either anyone reads it or a verified person does (their claim, a parent's rows, or what they hold)`);
    }
    if (members && shopper.via !== undefined) push('SCOPE_SHOPPER_VIA_NOT_OPEN', `ref "${r.ref}" is a member's list, which filters through no other list`);
    for (const column of Object.keys(shopper.ops)) {
      if (!r.filterable.includes(column)) push('SCOPE_SHOPPER_NOT_FILTERABLE', `"${column}" has operators but is not filterable`, column);
    }
    for (const column of r.filterable) {
      if (shopper.ops[column] === undefined) push('SCOPE_SHOPPER_NO_OPS', `"${column}" is filterable on a shopper's list, so it names its operators`, column);
    }
    const via = shopper.via;
    if (via === undefined) continue;
    const through = byRef.get(via.ref);
    if (through === undefined) {
      push('SCOPE_SHOPPER_VIA_UNKNOWN_REF', `ref "${r.ref}" filters through "${via.ref}", which this scope does not declare`);
      continue;
    }
    const anyone =
      through.ref !== r.ref &&
      !sameTable(through.table, r.table) &&
      through.actions.includes('read') &&
      (through.kind ?? 'records') === 'records' &&
      through.claim === undefined &&
      through.visibleWith === undefined &&
      through.level === undefined &&
      through.unlockBy === undefined &&
      through.withhold === undefined &&
      through.sessionOnly !== true;
    if (!anyone) push('SCOPE_SHOPPER_VIA_NOT_OPEN', `ref "${r.ref}" filters through "${via.ref}", which is not a list of another table anyone reads`);
    const known = columnsOf?.(through.table) ?? null;
    if (known !== null && !known.has(via.on)) push('SCOPE_SHOPPER_VIA_UNKNOWN_COLUMN', `"${via.on}" is not a column of ${through.table}`, via.on);
    // The link it is joined by says which row of this list a row of that one belongs to: shown by that list, or no filter goes through it.
    if (!through.expose.includes(via.on)) push('SCOPE_SHOPPER_VIA_NOT_EXPOSED', `"${via.on}" joins "${via.ref}" to this list, and "${via.ref}" does not show it`, via.on);
    for (const column of Object.keys(via.ops)) {
      if (!through.expose.includes(column)) push('SCOPE_SHOPPER_VIA_NOT_EXPOSED', `"${column}" is asked of "${via.ref}", which does not show it`, column);
    }
  }
  return issues;
}

function visibleWithIssues(doc: PublicScopeDocument, columnsOf: TableColumnLookup | undefined): ScopeIssue[] {
  const issues: ScopeIssue[] = [];
  const byRef = new Map(doc.resources.map((r) => [r.ref, r]));
  for (const r of doc.resources) {
    const link = r.visibleWith;
    if (link === undefined) continue;
    const push = (code: string, message: string, column?: string) =>
      issues.push(column === undefined ? { code, message, ref: r.ref } : { code, message, ref: r.ref, column });
    if (r.claim !== undefined) push('SCOPE_VISIBLE_WITH_AND_CLAIM', `ref "${r.ref}" is opened by a claim and by a parent — pick one`);
    const changes = r.actions.filter((action) => !VISIBLE_WITH_ACTIONS.has(action));
    if (changes.length > 0) {
      push('SCOPE_VISIBLE_WITH_CHANGES', `ref "${r.ref}" is visible with a parent, so it reads, creates and changes rows; it may not ${changes.join(', ')}`);
    }
    for (const option of ['rank', 'maxOpen', 'onClaim', 'anonymous'] as const) {
      if (r[option] !== undefined) push('SCOPE_VISIBLE_WITH_OPTION', `ref "${r.ref}" is visible with a parent, so "${option}" does not apply`);
    }
    if ((r.actions.includes('create') || r.actions.includes('batch')) && !r.writable.includes(link.localColumn)) {
      push('SCOPE_VISIBLE_WITH_CREATE_UNLINKED', `ref "${r.ref}" creates rows, so "${link.localColumn}" must be the column a caller names its parent by`, link.localColumn);
    }
    const own = columnsOf?.(r.table) ?? null;
    if (own !== null && !own.has(link.localColumn)) {
      push('SCOPE_VISIBLE_WITH_UNKNOWN_COLUMN', `"${link.localColumn}" is not a column of ${r.table}`, link.localColumn);
    }

    const parent = byRef.get(link.ref);
    if (parent === undefined) {
      push('SCOPE_VISIBLE_WITH_UNKNOWN_REF', `ref "${r.ref}" is visible with "${link.ref}", which this scope does not declare`);
      continue;
    }
    const theirs = columnsOf?.(parent.table) ?? null;
    if (theirs !== null && !theirs.has(link.foreignColumn)) {
      push('SCOPE_VISIBLE_WITH_UNKNOWN_COLUMN', `"${link.foreignColumn}" is not a column of ${parent.table}`, link.foreignColumn);
    }
    /*
     * The parent's side of the link is what the child's rows are read by:
     * where the parent points AT the child (a proposal naming its terms), a
     * caller who could write that column on any door of this key would
     * re-point their own row at someone else's child and read it. So nothing
     * on the key writes it, chooses its values or fills it by default. The
     * other keys of the connection are held to the same rule when a key is
     * saved (`linkWrittenByAnotherKeyIssues`).
     */
    for (const door of doc.resources) {
      if (writesLink(door, { parentTable: parent.table, column: link.foreignColumn })) {
        push(
          'SCOPE_VISIBLE_WITH_PARENT_LINK_WRITABLE',
          `"${link.foreignColumn}" is the link "${r.ref}" reads its rows by, so "${door.ref}" may not write it`,
          link.foreignColumn,
        );
      }
    }
    // The parent's own gate asked too: a parent that has one, one level up, with nothing read under this child.
    if (link.holds === true) {
      if (parent.holds === undefined) push('SCOPE_VISIBLE_WITH_HOLDS', `ref "${r.ref}" asks what its reader holds for "${link.ref}", which is not open only to holders`);
      if (parent.visibleWith !== undefined || doc.resources.some((other) => other.visibleWith?.ref === r.ref)) {
        push('SCOPE_VISIBLE_WITH_HOLDS', `ref "${r.ref}" is seen with a parent open only to holders, which is one step: no parent above it, no child below`);
      }
    }
    // Walk up: every parent reads, the chain ends on a claimed resource, two steps at most.
    let steps = 0;
    let at: (typeof doc.resources)[number] | undefined = r;
    const seen = new Set<string>();
    let problem: 'unreadable' | 'deep' | 'unclaimed' | 'missing' | null = null;
    while (at?.visibleWith !== undefined) {
      if (seen.has(at.ref) || steps >= VISIBLE_WITH_MAX_STEPS) {
        problem = 'deep';
        break;
      }
      seen.add(at.ref);
      steps += 1;
      const up: (typeof doc.resources)[number] | undefined = byRef.get(at.visibleWith.ref);
      if (up === undefined) {
        problem = 'missing';
        break;
      }
      if (!up.actions.includes('read') || up.kind === 'availability') {
        problem = 'unreadable';
        break;
      }
      at = up;
    }
    // A child of a list anyone reads (LA24) only reads: its rows are anyone's where the list keeps the parent row.
    const openRoot = at !== undefined && at.claim === undefined && at.sessionOnly !== true && at.family !== true && at.ofStaff !== true && at.holds === undefined && at.unlockBy === undefined && r.actions.every((action) => action === 'read');
    // Rows that hang on a row held in the proved address: one step from it, read only, for a proved session.
    const addressedParent = parent.heldBy !== undefined;
    if (addressedParent && (r.actions.some((action) => action !== 'read') || r.level !== 'verified' || doc.resources.some((other) => other.visibleWith?.ref === r.ref))) {
      push('SCOPE_VISIBLE_WITH_HELD_BY', `ref "${r.ref}" is seen with rows a person holds by address, so it only reads, at level "verified", with no ref seen with it`);
    }
    const heldRoot = link.holds === true && at?.holds !== undefined && at.claim === undefined && at.heldBy === undefined && at.unlockBy === undefined;
    if (problem === null && !openRoot && !heldRoot && !(addressedParent && at === parent) && (at?.claim === undefined || at.claim.optional === true)) problem = 'unclaimed';
    if (problem === 'deep') push('SCOPE_VISIBLE_WITH_TOO_DEEP', `ref "${r.ref}" is more than ${String(VISIBLE_WITH_MAX_STEPS)} steps from the resource its person claims`);
    if (problem === 'unreadable') push('SCOPE_VISIBLE_WITH_PARENT_UNREADABLE', `ref "${r.ref}" is visible with a parent this scope does not read rows of`);
    if (problem === 'unclaimed') push('SCOPE_VISIBLE_WITH_UNCLAIMED', `ref "${r.ref}" is visible with parents that lead to no claimed person`);
    /*
     * A change carries its parent's EXISTS in the UPDATE itself, and MySQL
     * refuses an UPDATE whose WHERE reads the table it changes: a changing
     * child is never under a parent on its own table.
     */
    if (r.actions.includes('update')) {
      for (let up = byRef.get(link.ref), n = 0; up !== undefined && n < VISIBLE_WITH_MAX_STEPS; up = up.visibleWith === undefined ? undefined : byRef.get(up.visibleWith.ref), n += 1) {
        if (sameTable(up.table, r.table)) push('SCOPE_VISIBLE_WITH_SELF_CHANGE', `ref "${r.ref}" changes rows of the table its parent reads, which one statement cannot do on every database`);
      }
    }
  }
  return issues;
}

/** A column of a parent's table that a child's rows are read by. */
interface ParentLink {
  /** The child resource reading through it. */
  child: string;
  parentTable: string;
  column: string;
}

type LinkDoor = Pick<PublicScopeResource, 'table' | 'actions' | 'writable' | 'writableValues' | 'defaults'>;

/**
 * Whether a door writes the column a child is read by: it changes rows of the
 * parent's table, and names the column as one it writes, chooses the values
 * of or fills by default. A door that only reads writes no row of its table,
 * whatever columns it lists; any other action may.
 */
function writesLink(door: LinkDoor, link: Pick<ParentLink, 'parentTable' | 'column'>): boolean {
  if (!sameTable(door.table, link.parentTable)) return false;
  if (!door.actions.some((action) => action !== 'read')) return false;
  return (
    door.writable.includes(link.column) ||
    Object.prototype.hasOwnProperty.call(door.writableValues ?? {}, link.column) ||
    Object.prototype.hasOwnProperty.call(door.defaults, link.column)
  );
}

/** Every child of a document whose parent it declares, and the parent's column it is read by. */
function parentLinks(resources: readonly PublicScopeResource[]): ParentLink[] {
  const byRef = new Map(resources.map((r) => [r.ref, r]));
  return resources.flatMap((r): ParentLink[] => {
    const link = r.visibleWith;
    const parent = link === undefined ? undefined : byRef.get(link.ref);
    return link === undefined || parent === undefined ? [] : [{ child: r.ref, parentTable: parent.table, column: link.foreignColumn }];
  });
}

/**
 * A stored document's resources. One that no longer parses gives none: its
 * key answers nothing until it is saved again, and that save is checked.
 */
function resourcesOf(document: unknown): PublicScopeResource[] {
  const parsed = derivedScopeDocumentSchema.safeParse(document);
  return parsed.success ? parsed.data.resources : [];
}

/** Another live key of the same connection, as a refusal names it. */
export interface NeighbourKey {
  /** The key's name, as the operator sees it in the list of keys. */
  name: string;
  /** Its stored scope document. */
  document: unknown;
}

export const LINK_WRITTEN_BY_ANOTHER_KEY = 'SCOPE_VISIBLE_WITH_PARENT_LINK_WRITABLE_BY_KEY';

/**
 * The parent-link rule of {@link visibleWithIssues}, across keys.
 *
 * A session belongs to one key, but one person may hold a session on each of
 * two keys of a connection — an app's own and one an operator made by hand,
 * say — and a row re-pointed through one key is then read through the other.
 * So a key's document is refused where one of its doors writes the link a
 * child on another key of the connection is read by, and where one of its
 * children is read by a link a door on another key writes. Whichever of the
 * two is saved second is the one refused.
 */
export function linkWrittenByAnotherKeyIssues(document: unknown, others: readonly NeighbourKey[]): ScopeIssue[] {
  const own = resourcesOf(document);
  const ownLinks = parentLinks(own);
  const issues: ScopeIssue[] = [];
  for (const other of others) {
    const theirs = resourcesOf(other.document);
    for (const link of ownLinks) {
      for (const door of theirs) {
        if (!writesLink(door, link)) continue;
        issues.push({
          code: LINK_WRITTEN_BY_ANOTHER_KEY,
          message: `"${link.column}" is the link "${link.child}" reads its rows by, and "${door.ref}" on the key "${other.name}" writes it: a person signed in on both keys could point their own row at another person's`,
          ref: link.child,
          column: link.column,
        });
      }
    }
    for (const link of parentLinks(theirs)) {
      for (const door of own) {
        if (!writesLink(door, link)) continue;
        issues.push({
          code: LINK_WRITTEN_BY_ANOTHER_KEY,
          message: `"${link.column}" is the link "${link.child}" on the key "${other.name}" reads its rows by, so "${door.ref}" may not write it: a person signed in on both keys could point their own row at another person's`,
          ref: door.ref,
          column: link.column,
        });
      }
    }
  }
  return issues;
}

/** Flat conditions → the dashboard's own filter grammar, ANDed. */
function toRecordFilter(where: readonly z.infer<typeof mandatoryConditionSchema>[]): RecordFilter | null {
  if (where.length === 0) return null;
  const conditions = where.map((c) =>
    c.value === undefined
      ? ({ column: c.column, op: c.op } as RecordFilter)
      : ({ column: c.column, op: c.op, value: c.value } as RecordFilter),
  );
  return conditions.length === 1 ? (conditions[0] as RecordFilter) : { and: conditions };
}

/**
 * The browser-facing projection of a scope — what `GET /public/config` returns.
 *
 * Physical table names, mandatory predicates, claim columns and `sensitive` are
 * all ABSENT: a client needs to know what it may ask for, never how the server
 * decides. The predicate in particular is an authorization rule, and publishing
 * it tells an attacker exactly which rows they are being kept away from.
 */
export function publicConfigOf(scope: CompiledScope): {
  version: 1;
  side: PublicSide;
  timezone: string;
  currency: string | null;
  /** `verify` says a found session can be raised by an emailed code (the page offers the step). */
  claim: { strategy: ClaimStrategy; ref: string; match: string[]; verify?: 'email-code' | 'email-link'; remember?: { days: number; idleDays: number }; forgetChoices?: string[] } | null;
  /**
   * A capability, not a rule about rows — the page needs to know whether it
   * may offer "email me a copy" at all, and hiding that would make it
   * discover the refusal by being refused.
   */
  documents: { create: boolean };
  refs: Record<string, ReturnType<typeof projectResource>>;
} {
  const refs: Record<string, ReturnType<typeof projectResource>> = {};
  const forgetChoices = scope.claim ? scope.byRef.get(scope.claim.ref)?.forget?.choices : undefined;
  // A read for a session's holder alone (bank details) is not advertised to every visitor.
  for (const [ref, r] of scope.byRef) if (r.sessionOnly !== true) refs[ref] = projectResource(r);
  return {
    version: 1,
    side: scope.side,
    timezone: scope.timezone,
    currency: scope.currency,
    claim: scope.claim
      ? {
          strategy: scope.claim.strategy,
          ref: scope.claim.ref,
          match: [...scope.claim.match],
          ...(scope.claim.verify === undefined ? {} : { verify: scope.claim.verify }),
          // The page offers "keep me signed in" (LA13), unticked; the most it may last, before a school lowers it.
          ...(scope.claim.remember === undefined ? {} : { remember: { days: scope.claim.remember.days, idleDays: scope.claim.remember.idleDays } }),
          // What a person may answer as they delete their details: the names, never what each does to which table.
          ...(forgetChoices === undefined ? {} : { forgetChoices: Object.keys(forgetChoices) }),
        }
      : null,
    documents: { create: scope.documents.create },
    refs,
  };
}

function projectResource(r: CompiledResource): {
  actions: PublicAction[];
  expose: string[];
  filterable: string[];
  searchable: string[];
  orderable: string[];
  writable: string[];
  limit: number;
  /** A shopper's list: what each column may be asked, what may be asked through another ref's rows, and whether its first page counts. */
  shopper?: { ops: Record<string, ShopperOp[]>; via?: { ref: string; ops: Record<string, ShopperOp[]> }; count?: true };
  /**
   * How a list of this ref answers. A page detects it here rather than by
   * version: `version` is the constant 1.
   */
  response: { shape: PublicResponseShape };
  kind?: 'availability';
  capacity?: 'slot' | 'parent' | 'night';
  /** The child rows a create may carry: what each writes, shows, and how many at most (one level below, nested). */
  children?: Record<string, ProjectedChild>;
  /** The create (or change) may be tried without writing. */
  dryRun?: true;
  /** Rows listed only with the code that unlocks them, sent in the `x-adminium-code` header. */
  unlock?: true;
  /** Image columns any visitor may see, at `/public/pictures`. */
  pictures?: string[];
  /** Picture columns only signed-in people see, by the links of `/public/picture-links`. */
  memberPictures?: string[];
  /** File columns of product assets any visitor's browser may load, at `/public/assets`. */
  assets?: string[];
  /** File columns played by a signed media link, at `/public/media`. */
  media?: string[];
  /** Answers on every customer surface, a closed one too. */
  everySurface?: true;
} {
  // Copied, not aliased: this object is serialized straight onto the wire, and
  // handing out the compiled scope's own arrays would let a serializer or a
  // future caller mutate an authorization document in place.
  return {
    actions: [...r.actions],
    expose: [...r.expose],
    filterable: [...r.filterable],
    searchable: [...r.searchable],
    orderable: [...r.orderable],
    // Said only of a door that takes a write: a scope derived before this was
    // fixed still lists columns on its read-only resources.
    writable: [...r.actions].some((action) => WRITING_ACTIONS.has(action)) ? [...r.writable] : [],
    limit: r.limit,
    ...(r.shopper === null || r.shopper === undefined
      ? {}
      : {
          shopper: {
            ops: Object.fromEntries([...r.shopper.ops].map(([column, ops]) => [column, [...ops]])),
            ...(r.shopper.via === null ? {} : { via: { ref: r.shopper.via.ref, ops: Object.fromEntries([...r.shopper.via.ops].map(([column, ops]) => [column, [...ops]])) } }),
            ...(r.shopper.count ? { count: true as const } : {}),
          },
        }),
    response: { shape: r.response.shape },
    ...(r.kind === 'availability' ? { kind: 'availability' as const } : {}),
    ...(r.kind === 'availability' && r.capacity !== undefined ? { capacity: r.capacity } : {}),
    ...(r.children === undefined || r.children.size === 0 ? {} : { children: projectChildren(Object.fromEntries(r.children)) }),
    ...(r.dryRun === true ? { dryRun: true as const } : {}),
    ...(r.unlockBy === undefined || r.unlockBy === null ? {} : { unlock: true as const }),
    ...(r.pictures === undefined || r.pictures.length === 0 ? {} : { [r.level === 'verified' ? 'memberPictures' : 'pictures']: [...r.pictures] }),
    ...(r.assets === undefined || r.assets.length === 0 ? {} : { assets: [...r.assets] }),
    ...(r.media === undefined || r.media.length === 0 ? {} : { media: [...r.media] }),
    ...(r.everySurface === true ? { everySurface: true as const } : {}),
  };
}

/**
 * What is wrong with a window read from moments: its ends name the linked
 * row's column all or none (a link key, or the date itself), conditions on a
 * row are asked only through a link, and no write through the resource may
 * set a column that opens its own window.
 */
function momentWindowIssues(
  ref: string,
  column: string,
  when: MomentWindow,
  writable: ReadonlySet<string>,
  writableValues: Readonly<Record<string, unknown>>,
  defaults: Readonly<Record<string, unknown>>,
): ScopeIssue[] {
  const issues: ScopeIssue[] = [];
  const ends = [when.after, when.before].filter((end): end is MomentWindowEnd => end !== undefined);
  const linked = ends.filter((end) => end.column !== undefined).length;
  if (linked !== 0 && linked !== ends.length) {
    issues.push({ code: 'SCOPE_WRITABLE_WHEN_MOMENT_INVALID', message: `"${column}" is a link or a date: its window's ends all name a linked column, or none do`, ref, column });
  }
  if (when.where !== undefined && ends.length > 0 && linked === 0) {
    issues.push({ code: 'SCOPE_WRITABLE_WHEN_MOMENT_INVALID', message: `conditions on a linked row are keyed by a link, and "${column}" is read as a date`, ref, column });
  }
  // A time of day read from the row itself opens the window too: a guest typing a later arrival time would reopen it.
  const rowTime = (time: unknown): string[] =>
    typeof time === 'object' && time !== null && !('table' in time) && !('edge' in time) && typeof (time as { column?: unknown }).column === 'string' ? [(time as { column: string }).column] : [];
  const opening = [
    column,
    ...ends.flatMap((end) => [
      ...(end.column === undefined ? rowTime(end.time) : []),
      ...(end.or ?? []).filter((m) => m['via'] === undefined).flatMap((m) => [String(m['column']), ...rowTime(m['time'])]),
    ]),
  ];
  for (const own of new Set(opening)) {
    const reachable = writable.has(own) || Object.prototype.hasOwnProperty.call(writableValues, own) || Object.prototype.hasOwnProperty.call(defaults, own);
    if (reachable) {
      issues.push({ code: 'SCOPE_WRITABLE_WHEN_COLUMN_WRITABLE', message: `"${own}" decides when this row may change, so it must not be writable`, ref, column: own });
    }
  }
  return issues;
}

/** What `/public/config` says of one child table: never its real name. */
export interface ProjectedChild {
  writable: string[];
  select: string[];
  max: number;
  children?: Record<string, ProjectedChild>;
}

function projectChildren(children: Readonly<Record<string, ScopeChild | Omit<ScopeChild, 'children'>>>): Record<string, ProjectedChild> {
  const out: Record<string, ProjectedChild> = {};
  for (const [name, child] of Object.entries(children)) {
    out[name] = {
      writable: [...child.writable],
      select: [...(child.select ?? [])],
      max: child.max,
      ...('children' in child && child.children !== undefined ? { children: projectChildren(child.children) } : {}),
    };
  }
  return out;
}

/**
 * An unlock only reads, of its own (checked for a scope written by hand as the
 * endpoint checks it). Pictures are held to their shape where they are served
 * (`routes/public/pictures.ts`): never through a claim, a parent, a code or a
 * session's holder alone.
 */
function unlockShapeIssues(r: z.infer<typeof resourceSchema>): ScopeIssue[] {
  const out: ScopeIssue[] = [];
  const alone = r.claim === undefined && r.visibleWith === undefined && r.kind !== 'availability';
  if (r.unlockBy !== undefined && (r.actions.some((action) => action !== 'read') || !alone)) {
    out.push({ code: 'SCOPE_UNLOCK_SHAPE', message: `ref "${r.ref}" is read only with a code: it only reads, with no claim, parent or availability`, ref: r.ref });
  }
  return out;
}
