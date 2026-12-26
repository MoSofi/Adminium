// SPDX-License-Identifier: MIT
/**
 * `roles[].limits` — what a role's `update` on one of the app's tables may
 * write, when it may not write everything.
 *
 * A clinician moves a visit along and does nothing else to it:
 *
 * ```json
 * "limits": {
 *   "appointments": {
 *     "writable": ["status"],
 *     "writableValues": { "status": ["roomed", "with_clinician", "ready"] }
 *   }
 * }
 * ```
 *
 * The names are the public-access entries' (`writable`, `writableValues`).
 * A limit narrows the role's own `table:@<ref>:update`, so a role must grant
 * that update (itself or through `cloneFrom`) for a limit on the table to
 * mean anything. Roles add up: someone who also holds a role with a plain
 * update on the table is not held to the limit. Creating rows is not limited.
 *
 * `readable` limits the role's READ of the table to some columns, the same
 * way: housekeeping reads a stay's room and dates, and none of its guest or
 * its money. The key is always read; a link to another row only when it is
 * listed, as any column (before 0.3.35 every link was read). A column the role may not read is not written
 * through it either, unless `writable` names it.
 *
 * `writableFrom` says which rows the update reaches at all, by the value a
 * column of the row holds NOW: a clinician moves a visit along while it is
 * checked in, roomed or with them, and a visit already seen is not theirs to
 * take back —
 *
 * ```json
 * "writableFrom": { "status": ["checked_in", "roomed", "with_clinician"] }
 * ```
 *
 * `writableValues` holds what a column is moved TO; this, what it is moved
 * FROM. It is judged on the stored row, whatever columns the update changes.
 *
 * `rows` says which ROWS the role's read, update or delete reaches, when it
 * does not reach every row. A rep reads the deals they own and a manager the
 * deals of the teams they lead:
 *
 * ```json
 * "rows": { "read": { "reach": "own" }, "update": { "reach": "own" } }
 * ```
 *
 * A row is somebody's by what its table says of it (`belongs`, below): a
 * column that holds a staff member, a table that lists people against the
 * row, or the row it hangs off. `unowned` adds the rows that are nobody's
 * yet, and `while` keeps only the rows whose column holds one of some values
 * now. Roles add up here too: someone whose other role reads the table with
 * no `rows` reads every row.
 *
 * An action may also name SEVERAL reaches, any one of which is enough: an
 * account manager reads every won deal, and an open one only while he is
 * listed on it —
 *
 * ```json
 * "rows": { "read": [{ "reach": "all", "while": { "column": "state", "in": ["won"] } }, { "reach": "own" }] }
 * ```
 *
 * Each reach is its own whole test (its `while` and its `by` hold for it
 * alone), as two roles' reaches are.
 *
 * `notBy` on an update (or a delete) reach takes out the rows a staff column
 * names the person in — of the row itself, or of the row one of its links
 * names (`starter_id.user_id`): a sales manager changes her team's targets
 * but never her own, whatever door the change comes through —
 *
 * ```json
 * "rows": { "update": { "reach": "team", "notBy": "rep_id" } }
 * ```
 *
 * It judges the person alone, never the people they lead, and it judges the
 * row as the change leaves it too: nobody names themselves into it.
 *
 * `via` beside `by`, on a table whose rows are whoever's their parent is
 * (`belongs: [{ "via": "deal_id" }]`), judges the row by a staff column of
 * that PARENT and by nothing else: a sales manager reaches the visits of the
 * deals somebody she leads OWNS, and not a visit on another team's deal, even
 * where her rep helps on that deal or the visit names her rep —
 *
 * ```json
 * "rows": { "read": { "reach": "team", "via": "deal_id", "by": "owner_id" } }
 * ```
 *
 * Without it, a child row is reached by every way its table and its parent
 * say (a helper listed on the deal, the visit's own rep), as before.
 *
 * `notThrough` on an update (or a delete) reach names a listing the reach
 * does not count: a `through` way of the table, or of a row it hangs off
 * (`via`, up to two links up), whose table is that listing. A helper listed
 * on a deal reads it and its quotes and comments on them, and changes none
 * of them; whoever covers for the deal's owner, and the owner, change them as
 * before —
 *
 * ```json
 * "rows": { "update": { "reach": "own", "notThrough": "deal_members" } }
 * ```
 *
 * Every other way counts as it did: a staff column, another listing, the
 * rows nobody owns.
 *
 * `listedWhile` keeps a listing, but counts only its rows that also hold a
 * value (plan 92, LA5): a teacher listed on a course reads its marks, and
 * changes them only where their listing says they grade —
 *
 * ```json
 * "rows": { "update": { "reach": "own", "listedWhile": { "table": "course_staff", "column": "grades", "in": [true] } } }
 * ```
 *
 * The listing is a `through` way of the table or of a row it hangs off, as
 * for `notThrough`; its own `while` holds as well.
 */
import { z } from 'zod';

import { refSchema, scalarSchema, valueFits, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { giveVias, isGiveEffect } from './state-exchange.js';

/** How far one action reaches: the person's own rows, their teams', or every row (only `while` some value). */
export const ROW_REACHES = ['own', 'team', 'all'] as const;

/** The most listings one reach's `notThrough` names. */
export const NOT_THROUGH_MAX = 4;

/** A listing a reach counts only while one of its rows holds a value, or a column empty (or not): `listedWhile`. */
export const listedWhileSchema = z.union([
  z.object({ table: refSchema, column: refSchema, in: z.array(scalarSchema).min(1).max(32) }).strict(),
  z.object({ table: refSchema, column: refSchema, isNull: z.boolean() }).strict(),
]);
export type ListedWhile = z.infer<typeof listedWhileSchema>;

/**
 * A person a row names: a staff column of the row (`rep_id`), or
 * `<link>.<staff column>`, the staff column of the row one of its links names
 * (`deal_id.owner_id`, the deal's owner).
 */
export const personPathSchema = z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)?$/, 'a staff column, or <link>.<staff column> of the row a link of it names');

/**
 * What is wrong with a person path on a table of the manifest, or null: the
 * column is not there, holds no staff member, or (with a link) the first
 * column links nowhere the manifest can read.
 */
export function personPathIssue<C extends ColumnShape>(index: TableIndex<C>, table: string, path: string): string | null {
  const [first, second] = path.split('.') as [string, string | undefined];
  const own = index.column(table, first);
  if (own === undefined) return `"${table}" has no column "${first}"`;
  const staff = (column: C): boolean => (column as { rules?: { staff?: boolean } }).rules?.staff === true;
  if (second === undefined) return staff(own) ? null : `"${table}.${first}" does not hold a staff member (rules.staff)`;
  if (own.type !== 'fk' || own.references === undefined || index.table(own.references) === undefined) return `"${table}.${first}" is not a link to another of the app's tables, so it names no row to read "${second}" of`;
  const far = index.column(own.references, second);
  if (far === undefined) return `"${own.references}" has no column "${second}"`;
  return staff(far) ? null : `"${own.references}.${second}" does not hold a staff member (rules.staff)`;
}

/**
 * The app's rows a reach on an add-on's table goes through (`host`): a link of
 * one of the app's tables to this add-on table, or (`via`) to the add-on
 * table one of this table's own columns links to.
 */
export const hostReachSchema = z.object({ table: refSchema, column: refSchema, via: refSchema.optional() }).strict();
export type HostReach = z.infer<typeof hostReachSchema>;

export const rowReachSchema = z
  .object({
    reach: z.enum(ROW_REACHES),
    /** Also the rows nobody belongs to yet (an inbox everyone picks from). */
    unowned: z.literal(true).optional(),
    /** Only rows whose column holds, now, one of these values. */
    while: z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(32) }).strict().optional(),
    /**
     * And only the rows this staff column of the table names the person in (with `team`, somebody they lead). For a
     * table reached through a parent: "the notes of the deals they reach" to read, "the notes they wrote" to change.
     */
    by: refSchema.optional(),
    /**
     * And never the rows this staff column (or `<link>.<staff column>`) names the person in: a target's change is
     * `notBy` its rep, so a manager changes her team's targets and never her own. The person alone, never their team.
     */
    notBy: personPathSchema.optional(),
    /**
     * With `by`: a link of the table to the row it hangs off (one of its `belongs` `via` ways), and `by` a staff column
     * of THAT row. The row is reached only where its parent's `by` names the person (with `team`, somebody they lead),
     * whoever else the row or its parent names: a manager reaches the visits of the deals her team owns.
     */
    via: refSchema.optional(),
    /**
     * A change (update or delete) that does not count these listings: a `through` way of the table, or of a parent it
     * hangs off (`via`), whose table is one of them makes no row the person's for this reach. A helper listed on a deal
     * reads it and changes nothing of it; whoever covers for its owner changes it as before.
     */
    notThrough: z.union([refSchema, z.array(refSchema).min(1).max(NOT_THROUGH_MAX)]).optional(),
    /**
     * On a table of an add-on (plan 92, LA18): the rows the app's own rows link to, of those the person reaches. `table`
     * is one of the app's tables, `column` its link to this table (`rules.addOnLink`), or to the add-on table this one's
     * `via` column links to; `reach` is then judged on the app's rows: a teacher reaches the quizzes of the assignments
     * of their own courses (`own`), and their answers. Nothing else of the reach goes beside it.
     */
    host: hostReachSchema.optional(),
    /**
     * Listings that count for this reach only while their row holds a value (plan 92, LA5): a teacher listed on a
     * course changes its marks only where the listing says they grade. Each names the table of a `through` way of the
     * table, or of a row it hangs off, as `notThrough` does; the way's own `while` holds as well.
     */
    listedWhile: z.union([listedWhileSchema, z.array(listedWhileSchema).min(1).max(NOT_THROUGH_MAX)]).optional(),
  })
  .strict()
  .refine(
    (reach) =>
      reach.host === undefined ||
      (reach.unowned === undefined && reach.while === undefined && reach.by === undefined && reach.notBy === undefined && reach.via === undefined && reach.notThrough === undefined && reach.listedWhile === undefined),
    { message: 'a reach through the app\'s rows (`host`) is judged on those rows alone: leave the rest out' },
  )
  .refine((reach) => reach.via === undefined || reach.by !== undefined, { message: '`via` names the parent whose `by` column judges the row: say `by` too' })
  .refine((reach) => reach.via === undefined || reach.unowned === undefined, { message: 'a reach judged by the parent\'s person takes no `unowned`: a row whose parent names nobody is nobody\'s to reach' })
  .refine((reach) => reach.reach !== 'all' || reach.by === undefined, { message: '`by` narrows the person\'s own rows or their team\'s: with every row, say `while`' })
  .refine((reach) => reach.reach !== 'all' || reach.while !== undefined || reach.notBy !== undefined || reach.host !== undefined, { message: 'a reach of every row is no limit: leave the action out, or say `while` or `notBy`' })
  .refine((reach) => reach.reach !== 'all' || reach.unowned === undefined, { message: 'every row includes the rows nobody owns' })
  .refine((reach) => reach.reach !== 'all' || reach.notThrough === undefined, { message: '`notThrough` takes a listing out of the person\'s own rows or their team\'s: every row is reached by no listing' })
  .refine((reach) => reach.via === undefined || reach.notThrough === undefined, { message: 'a reach judged by the parent\'s person (`via`) counts no listing already: leave `notThrough` out' })
  .refine((reach) => reach.reach !== 'all' || reach.listedWhile === undefined, { message: '`listedWhile` narrows a listing of the person\'s own rows or their team\'s: every row is reached by no listing' })
  .refine((reach) => reach.via === undefined || reach.listedWhile === undefined, { message: 'a reach judged by the parent\'s person (`via`) counts no listing already: leave `listedWhile` out' });
export type RowReach = z.infer<typeof rowReachSchema>;

/** The listings a reach's `notThrough` names, as a list, however it was written. */
export function notThroughList(reach: { notThrough?: string | readonly string[] | undefined }): readonly string[] {
  const written = reach.notThrough;
  return written === undefined ? [] : typeof written === 'string' ? [written] : written;
}

/** The listings a reach's `listedWhile` narrows, as a list, however it was written. */
export function listedWhileList(reach: { listedWhile?: ListedWhile | readonly ListedWhile[] | undefined }): readonly ListedWhile[] {
  const written = reach.listedWhile;
  return written === undefined ? [] : Array.isArray(written) ? written : [written as ListedWhile];
}

/** The actions a row limit narrows. A create makes a new row: it is held by the links and people it names. */
export const ROW_LIMIT_ACTIONS = ['read', 'update', 'delete'] as const;

/** The most reaches one action names. */
export const ROW_REACHES_MAX = 4;

/** One action's reach, or several of which any one is enough (every won deal, or an open one the person is listed on). */
export const rowReachesSchema = z.union([rowReachSchema, z.array(rowReachSchema).min(1).max(ROW_REACHES_MAX)]);
export type RowReaches = z.infer<typeof rowReachesSchema>;

/** An action's reaches as a list, whether the manifest wrote one or several. */
export function reachList(reaches: RowReaches | undefined): readonly RowReach[] {
  return reaches === undefined ? [] : Array.isArray(reaches) ? reaches : [reaches as RowReach];
}

/** Which rows a role's read, update and delete reach, each on its own. */
export const rowsLimitSchema = z
  .object({ read: rowReachesSchema.optional(), update: rowReachesSchema.optional(), delete: rowReachesSchema.optional() })
  .strict()
  .refine((rows) => rows.read !== undefined || rows.update !== undefined || rows.delete !== undefined, { message: 'name the action whose rows are limited: read, update or delete' });
export type RowsLimit = z.infer<typeof rowsLimitSchema>;

/** Who a person who is limited to some rows may put in a staff column: themselves, someone they reach, or anyone. */
export const STAFF_SET_RULES = ['self', 'team', 'anyone'] as const;

/** What a listing row must hold to count: one of some values in a column, or a column empty (or not). */
export const listingWhileSchema = z.union([
  z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(32) }).strict(),
  z.object({ column: refSchema, isNull: z.boolean() }).strict(),
]);
export type ListingWhile = z.infer<typeof listingWhileSchema>;

/**
 * One way a person belongs to a row of the table:
 *
 *  - `column`: the staff member this column holds; with `person`, the column
 *    is a link and `person` the staff column of the row it points at (a
 *    ticket's agent, whose own row holds the staff member);
 *  - `through`: a table that lists people against the row — its `link` holds
 *    this row's key (or this row's `on` column), its `user` the staff member
 *    (or, with `person`, a link to the row that holds one), `from` / `to`
 *    the days the listing counts on, both `date` columns (cover for a colleague on leave),
 *    and `while` a column of the listing it counts only while it holds one of
 *    some values, or while it is empty or not (`isNull`): a member row whose
 *    `ended_at` is set lists nobody;
 *    `near` counts it around the day of a moment the listing holds (`{ "column":
 *    "starts_at", "daysBefore": 1, "daysAfter": 0 }`: from the day before a
 *    class to its last minute), on the business's own calendar, whatever the
 *    time of the class.
 *    In place of `user`, `via`: a link of the listing, and the people of the
 *    row it points at are the people of this row while the listing counts —
 *    a person is a teacher's while they hold a place in a class of the
 *    teacher's (`class_members`, `via: "class_id"`). From Adminium 0.4.0-rc.19;
 *  - `via`: whoever belongs to the row this link points at (a quote's deal).
 *
 * A `column` way marked `identity` says the column is WHO THE ROW IS ABOUT, not
 * who looks after it: a leaver's leave days stay theirs, so a hand-over neither
 * counts nor moves it. It holds the person directly and is never set by a writer.
 */
/** A listing counted only around the day of a moment it holds: from so many days before that day to so many after it. */
const listingNearSchema = z.object({ column: refSchema, daysBefore: z.number().int().min(0).max(31), daysAfter: z.number().int().min(0).max(31) }).strict();

/**
 * `standIn`, on a way whose `column` links to a person's row (a class's teacher): who may put ANOTHER person there. A
 * holder of one of `roles` who is listed at the row's `place` by one of the table's own listings (the front desk of the
 * location), and only a person `among` lists at that place (somebody who teaches there). The person themself still
 * neither gives the row away nor takes one: whoever reaches the row by being in that column is not listed at its place.
 */
const standInSchema = z
  .object({
    roles: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/, 'a role key')).min(1).max(8),
    place: refSchema,
    among: z.object({ table: refSchema, link: refSchema, place: refSchema }).strict(),
  })
  .strict();
export type StandIn = z.infer<typeof standInSchema>;

export const belongsWaySchema = z.union([
  z.object({ column: refSchema, person: refSchema.optional(), set: z.enum(STAFF_SET_RULES).optional(), identity: z.literal(true).optional(), standIn: standInSchema.optional() }).strict(),
  z
    .object({
      through: z
        .object({
          table: refSchema,
          link: refSchema,
          on: refSchema.optional(),
          user: refSchema.optional(),
          person: refSchema.optional(),
          via: refSchema.optional(),
          from: refSchema.optional(),
          to: refSchema.optional(),
          near: listingNearSchema.optional(),
          while: listingWhileSchema.optional(),
        })
        .strict(),
    })
    .strict(),
  z.object({ via: refSchema }).strict(),
]);
export type BelongsWay = z.infer<typeof belongsWaySchema>;

/** The ways people belong to a table's rows: any one is enough. */
export const belongsSchema = z.array(belongsWaySchema).min(1).max(6);

/** How many links a `via` may follow before it reaches a table people belong to directly. */
export const BELONGS_VIA_MAX_STEPS = 2;

/** One table's limit. */
export const roleLimitSchema = z
  .object({
    /** The only columns the update may change. */
    writable: z.array(refSchema).min(1).optional(),
    /** For some of those columns, the only values it may set. */
    writableValues: z.record(refSchema, z.array(scalarSchema).min(1).max(32)).optional(),
    /** For some columns of the table, the only values a row may hold for the update to reach it. */
    writableFrom: z.record(refSchema, z.array(scalarSchema).min(1).max(32)).optional(),
    /** The only columns the read shows (with the key; a link only when listed). */
    readable: z.array(refSchema).min(1).max(200).optional(),
    /** The only columns a new row it creates may be given (the rest take their defaults). */
    creatable: z.array(refSchema).min(1).optional(),
    /** For some of those columns, the only values a new row may be given. */
    creatableValues: z.record(refSchema, z.array(scalarSchema).min(1).max(32)).optional(),
    /** The only rows its read, update or delete reaches. */
    rows: rowsLimitSchema.optional(),
  })
  .strict()
  .refine((limit) => limit.writable !== undefined || limit.readable !== undefined || limit.creatable !== undefined || limit.rows !== undefined, {
    message: 'a limit names what the role may write (writable), read (readable) or create with (creatable), or which rows it reaches (rows)',
  });
export type RoleLimit = z.infer<typeof roleLimitSchema>;

/** Per table ref, the limit on the role's update there. */
export const roleLimitsSchema = z.record(refSchema, roleLimitSchema);

/** What the checks read of a role. */
export interface RoleShape {
  key: string;
  cloneFrom?: string | undefined;
  permissions?: readonly string[] | undefined;
  limits?: Readonly<Record<string, RoleLimit>> | undefined;
}

/** The grants a role ends up with: its own and the ones of the role it clones. */
export function grantsOf(role: RoleShape, roles: readonly RoleShape[]): Set<string> {
  const from = role.cloneFrom === undefined ? undefined : roles.find((other) => other.key === role.cloneFrom);
  return new Set([...(from?.permissions ?? []), ...(role.permissions ?? [])]);
}

/**
 * Whether a role may itself write a listing's column to a value that counts
 * (`listedWhile`): by a change of a row of the listing table, or a new row.
 * A limit that keeps the column out, or its values off every counted value,
 * says no. `counted` null: any value counts (an "is empty" test).
 */
function writesListingColumn(role: RoleShape, roles: readonly RoleShape[], grants: ReadonlySet<string>, table: string, column: string, counted: readonly unknown[] | null): boolean {
  const limit = role.limits?.[table] ?? (role.cloneFrom === undefined ? undefined : roles.find((other) => other.key === role.cloneFrom)?.limits?.[table]);
  const reaches = (columns: readonly string[] | undefined, values: Readonly<Record<string, readonly unknown[]>> | undefined): boolean => {
    if (columns !== undefined && !columns.includes(column)) return false;
    const allowed = values?.[column];
    return allowed === undefined || counted === null || counted.some((value) => allowed.includes(value));
  };
  return (grants.has(`table:@${table}:update`) && reaches(limit?.writable, limit?.writableValues)) || (grants.has(`table:@${table}:create`) && reaches(limit?.creatable, limit?.creatableValues));
}

/** A table's state machine, as far as {@link opensListing} reads it. */
export interface ListingStates {
  column: string;
  moves: Readonly<Record<string, readonly (string | { to: string; roles?: readonly string[] | undefined })[]>>;
}

/**
 * Whether a role may change a row of a listing that does not count into one
 * that does (a cancelled booking set back to booked), and by which value. Says
 * nothing of a role whose changes cannot do that: the column or its values are
 * kept out, the update reaches only rows that count already, or the table's
 * states list no such move, or not for this role.
 */
export function opensListing(role: RoleShape, roles: readonly RoleShape[], table: string, when: ListingWhile, states: ListingStates | undefined): string | null {
  if (!grantsOf(role, roles).has(`table:@${table}:update`)) return null;
  const limit = role.limits?.[table] ?? (role.cloneFrom === undefined ? undefined : roles.find((other) => other.key === role.cloneFrom)?.limits?.[table]);
  if (limit?.writable !== undefined && !limit.writable.includes(when.column)) return null;
  const values = limit?.writableValues?.[when.column];
  if (!('in' in when)) return when.isNull ? (values === undefined ? 'empty' : null) : 'a value';
  const counts = (value: unknown): boolean => (when.in as readonly unknown[]).includes(value);
  const from = limit?.writableFrom?.[when.column];
  if (from !== undefined && from.every(counts)) return null;
  for (const to of when.in) {
    if (values !== undefined && !(values as readonly unknown[]).includes(to)) continue;
    if (states?.column !== when.column) return String(to);
    const moved = Object.entries(states.moves).some(
      ([state, moves]) =>
        !counts(state) &&
        (from === undefined || (from as readonly unknown[]).includes(state)) &&
        moves.some((move) => (typeof move === 'string' ? move === to : move.to === to && (move.roles === undefined || move.roles.includes(role.key)))),
    );
    if (moved) return String(to);
  }
  return null;
}

/** Every `limits` problem across the app's roles. */
export function roleLimitIssues<C extends ColumnShape>(roles: readonly RoleShape[], index: TableIndex<C>, rowTables?: RowTables): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  roles.forEach((role, r) => {
    const grants = grantsOf(role, roles);
    for (const [ref, limit] of Object.entries(role.limits ?? {})) {
      const at = (...rest: (string | number)[]) => ['roles', r, 'limits', ref, ...rest];
      if (index.table(ref) === undefined) {
        out.push({ path: at(), message: `"${ref}" is not a table of this app` });
        continue;
      }
      if (limit.writable !== undefined && !grants.has(`table:@${ref}:update`)) {
        out.push({ path: at(), message: `the role does not grant table:@${ref}:update, so there is nothing to limit` });
      }
      if (limit.writable === undefined && limit.writableValues !== undefined) {
        out.push({ path: at('writableValues'), message: 'values are limited for the columns the role may write: name them (writable)' });
      }
      if (limit.writable === undefined && limit.writableFrom !== undefined) {
        out.push({ path: at('writableFrom'), message: 'rows are limited for an update that is limited itself: name the columns it may write (writable)' });
      }
      if (limit.writableFrom !== undefined && Object.keys(limit.writableFrom).length === 0) {
        out.push({ path: at('writableFrom'), message: 'name at least one column the row is judged by' });
      }
      for (const [column, values] of Object.entries(limit.writableFrom ?? {})) {
        const found = index.column(ref, column);
        if (found === undefined) {
          out.push({ path: at('writableFrom', column), message: `"${ref}" has no column "${column}"` });
          continue;
        }
        for (const value of values) {
          if (!valueFits(found, value)) out.push({ path: at('writableFrom', column), message: `${JSON.stringify(value)} is not a value of "${ref}.${column}"` });
        }
      }
      const writable = new Set(limit.writable ?? []);
      for (const column of limit.writable ?? []) {
        if (index.column(ref, column) === undefined) out.push({ path: at('writable'), message: `"${ref}" has no column "${column}"` });
      }
      if (limit.readable !== undefined) {
        if (!grants.has(`table:@${ref}:read`)) out.push({ path: at('readable'), message: `the role does not grant table:@${ref}:read, so there is nothing to limit` });
        limit.readable.forEach((column, c) => {
          if (index.column(ref, column) === undefined) out.push({ path: at('readable', c), message: `"${ref}" has no column "${column}"` });
          else if (limit.readable!.indexOf(column) !== c) out.push({ path: at('readable', c), message: `"${column}" is listed twice` });
        });
      }
      for (const [column, values] of Object.entries(limit.writableValues ?? {})) {
        if (!writable.has(column)) out.push({ path: at('writableValues', column), message: `"${column}" is not writable` });
        const found = index.column(ref, column);
        if (found === undefined) continue;
        for (const value of values) {
          if (!valueFits(found, value)) out.push({ path: at('writableValues', column), message: `${JSON.stringify(value)} is not a value of "${ref}.${column}"` });
        }
      }
      if (limit.creatable !== undefined && !grants.has(`table:@${ref}:create`)) {
        out.push({ path: at('creatable'), message: `the role does not grant table:@${ref}:create, so there is nothing to limit` });
      }
      if (limit.creatable === undefined && limit.creatableValues !== undefined) {
        out.push({ path: at('creatableValues'), message: 'values are limited for the columns a new row may be given: name them (creatable)' });
      }
      for (const column of limit.creatable ?? []) {
        if (index.column(ref, column) === undefined) out.push({ path: at('creatable'), message: `"${ref}" has no column "${column}"` });
      }
      const creatable = new Set(limit.creatable ?? []);
      for (const [column, values] of Object.entries(limit.creatableValues ?? {})) {
        if (!creatable.has(column)) out.push({ path: at('creatableValues', column), message: `"${column}" is not creatable` });
        const found = index.column(ref, column);
        if (found === undefined) continue;
        for (const value of values) {
          if (!valueFits(found, value)) out.push({ path: at('creatableValues', column), message: `${JSON.stringify(value)} is not a value of "${ref}.${column}"` });
        }
      }
      for (const action of ROW_LIMIT_ACTIONS) {
        const written = limit.rows?.[action];
        if (written === undefined) continue;
        if (!grants.has(`table:@${ref}:${action}`)) out.push({ path: at('rows', action), message: `the role does not grant table:@${ref}:${action}, so there is nothing to limit` });
        const several = Array.isArray(written);
        const seen = new Set<string>();
        reachList(written).forEach((reach, n) => {
          // Where one reach of several is written: its place in the list.
          const where = (...rest: string[]) => at('rows', action, ...(several ? [n] : []), ...rest);
          if (reach.host !== undefined) out.push({ path: where('host'), message: 'a reach through the app\'s own rows ("host") is for a table of an add-on (roles[].tables)' });
          const key = JSON.stringify(reach);
          if (seen.has(key)) out.push({ path: where(), message: 'this reach is written twice' });
          seen.add(key);
          if (reach.reach !== 'all' && rowTables?.belongs(ref) !== true) {
            out.push({ path: where('reach'), message: `"${ref}" does not say how people belong to its rows: give the table "belongs"` });
          }
          if (reach.unowned === true && rowTables?.belongs(ref) !== true) {
            out.push({ path: where('unowned'), message: `"${ref}" does not say how people belong to its rows, so none is unowned` });
          }
          if (reach.while !== undefined) {
            const found = index.column(ref, reach.while.column);
            if (found === undefined) out.push({ path: where('while', 'column'), message: `"${ref}" has no column "${reach.while.column}"` });
            else for (const value of reach.while.in) {
              if (!valueFits(found, value)) out.push({ path: where('while', 'in'), message: `${JSON.stringify(value)} is not a value of "${ref}.${reach.while.column}"` });
            }
          }
          if (reach.via !== undefined) {
            // A link to the row this one hangs off, named among the table's own ways; `by` is then a column of that row.
            const link = index.column(ref, reach.via);
            const parent = link?.type === 'fk' && link.references !== undefined && index.table(link.references) !== undefined ? link.references : undefined;
            if (link === undefined) out.push({ path: where('via'), message: `"${ref}" has no column "${reach.via}"` });
            else if (parent === undefined) out.push({ path: where('via'), message: `"${ref}.${reach.via}" is not a link to another of the app's tables` });
            else if (rowTables?.ways !== undefined && !rowTables.ways(ref).some((way) => 'via' in way && way.via === reach.via)) {
              out.push({ path: where('via'), message: `"${ref}" does not belong through "${reach.via}": add { "via": "${reach.via}" } to its "belongs"` });
            }
            if (parent !== undefined && reach.by !== undefined) {
              const found = index.column(parent, reach.by);
              if (found === undefined) out.push({ path: where('by'), message: `"${parent}" has no column "${reach.by}"` });
              else if ((found as { rules?: { staff?: boolean } }).rules?.staff !== true) out.push({ path: where('by'), message: `"${parent}.${reach.by}" does not hold a staff member (rules.staff): \`by\` names the column of the parent that says whose the row is` });
            }
          } else if (reach.by !== undefined) {
            const found = index.column(ref, reach.by);
            if (found === undefined) out.push({ path: where('by'), message: `"${ref}" has no column "${reach.by}"` });
            else if ((found as { rules?: { staff?: boolean } }).rules?.staff !== true) out.push({ path: where('by'), message: `"${ref}.${reach.by}" does not hold a staff member (rules.staff): \`by\` names the column that says who a row is by` });
          }
          if (reach.notBy !== undefined) {
            // A change the person may not make; their read of the row is theirs as ever.
            if (action === 'read') out.push({ path: where('notBy'), message: '`notBy` holds a change (update or delete): a person still reads the rows that name them' });
            const issue = personPathIssue(index, ref, reach.notBy);
            if (issue !== null) out.push({ path: where('notBy'), message: `${issue}: \`notBy\` names the person who may not change the row` });
          }
          if (reach.listedWhile !== undefined) {
            // A listing counted only while its row holds a value: a table of a `through` way, with that column.
            const listings = rowTables?.ways === undefined ? null : listingsOf(ref, index, rowTables.ways);
            const named = listedWhileList(reach);
            named.forEach((one, l) => {
              const at = Array.isArray(reach.listedWhile) ? [...where('listedWhile'), l] : where('listedWhile');
              if (named.findIndex((other) => other.table === one.table) !== l) out.push({ path: at, message: `"${one.table}" is named twice` });
              else if (listings !== null && !listings.has(one.table)) {
                out.push({ path: [...at, 'table'], message: `"${one.table}" is no listing "${ref}" is read through: name the table of a "through" way of "${ref}", or of a row it hangs off ("via")` });
              } else {
                const found = index.column(one.table, one.column);
                if (found === undefined) out.push({ path: [...at, 'column'], message: `"${one.table}" has no column "${one.column}"` });
                else if ('in' in one) {
                  for (const value of one.in) if (!valueFits(found, value)) out.push({ path: [...at, 'in'], message: `${JSON.stringify(value)} is not a value of "${one.table}.${one.column}"` });
                } else if (one.isNull && found.nullable !== true) out.push({ path: [...at, 'isNull'], message: `"${one.table}.${one.column}" is never empty` });
                // A reach the role could widen by its own write is no limit: a teacher who may tick their own listing's "grades" grades every course they list on.
                if (found !== undefined && writesListingColumn(role, roles, grants, one.table, one.column, 'in' in one ? one.in : null)) {
                  out.push({ path: [...at, 'column'], message: `the role may write "${one.table}.${one.column}" itself, so it would widen its own reach: keep the column out of its "writable" and "creatable" on "${one.table}", or its values off the ones counted` });
                }
              }
            });
          }
          if (reach.notThrough !== undefined) {
            // A change the listed person may not make; they still read the row, by the listing, as before.
            if (action === 'read') out.push({ path: where('notThrough'), message: '`notThrough` holds a change (update or delete): a person listed on a row still reads it' });
            const listings = rowTables?.ways === undefined ? null : listingsOf(ref, index, rowTables.ways);
            const names = notThroughList(reach);
            names.forEach((listing, l) => {
              const at = typeof reach.notThrough === 'string' ? where('notThrough') : [...where('notThrough'), l];
              if (names.indexOf(listing) !== l) out.push({ path: at, message: `"${listing}" is named twice` });
              else if (listings !== null && !listings.has(listing)) {
                out.push({ path: at, message: `"${listing}" is no listing "${ref}" is read through: name the table of a "through" way of "${ref}", or of a row it hangs off ("via")` });
              }
            });
          }
        });
      }
    }
    // A private table: every action the role holds there reaches the person's own rows, and no others.
    for (const ref of rowTables?.privateTables() ?? []) {
      const limit = role.cloneFrom === undefined ? role.limits?.[ref] : (role.limits?.[ref] ?? roles.find((other) => other.key === role.cloneFrom)?.limits?.[ref]);
      for (const action of ROW_LIMIT_ACTIONS) {
        if (!grants.has(`table:@${ref}:${action}`)) continue;
        const written = limit?.rows?.[action];
        const reach = Array.isArray(written) ? (written.length === 1 ? written[0] : undefined) : written;
        if (reach === undefined || reach.reach !== 'own' || reach.unowned !== undefined || reach.while !== undefined || reach.by !== undefined || reach.notBy !== undefined || reach.via !== undefined || reach.notThrough !== undefined || reach.listedWhile !== undefined) {
          out.push({ path: ['roles', r, 'limits', ref, 'rows', action], message: `"${ref}" is private: the role's ${action} reaches the person's own rows only ({ "reach": "own" })` });
        }
      }
      for (const action of ['export', 'import'] as const) {
        if (grants.has(`table:@${ref}:${action}`)) out.push({ path: ['roles', r, 'permissions'], message: `"${ref}" is private: it is not ${action}ed (table:@${ref}:${action})` });
      }
    }
  });
  return out;
}

/**
 * The listings a table's rows are read through: the table of each of its
 * `through` ways, and of the rows it hangs off (`via`), as far up as a row is
 * followed ({@link BELONGS_VIA_MAX_STEPS} links), and of the rows a listing's
 * own link points at (`through.via`, once on a path).
 */
export function listingsOf<C extends ColumnShape>(ref: string, index: TableIndex<C>, ways: (ref: string) => readonly BelongsWay[]): Set<string> {
  const out = new Set<string>();
  const walk = (table: string, steps: number, seen: ReadonlySet<string>, listed: boolean): void => {
    for (const way of ways(table)) {
      if ('through' in way) {
        out.add(way.through.table);
        // A listing's own link: the rows it points at are read through too, a hop that takes no step (once a path).
        const via = way.through.via;
        if (via === undefined || listed) continue;
        const link = index.column(way.through.table, via);
        const parent = link?.type === 'fk' ? link.references : undefined;
        if (parent === undefined || seen.has(parent)) continue;
        walk(parent, steps, new Set([...seen, table]), true);
      } else if ('via' in way && steps < BELONGS_VIA_MAX_STEPS) {
        const link = index.column(table, way.via);
        const parent = link?.type === 'fk' ? link.references : undefined;
        if (parent === undefined || seen.has(parent)) continue;
        walk(parent, steps + 1, new Set([...seen, table]), listed);
      }
    }
  };
  walk(ref, 0, new Set([ref]), false);
  return out;
}

/** What the row checks read of a table beside its columns. */
export interface BelongsTableShape {
  ref: string;
  belongs?: readonly BelongsWay[] | undefined;
  private?: true | undefined;
}

/** What `roleLimitIssues` asks of the tables' row words. */
export interface RowTables {
  belongs: (ref: string) => boolean;
  privateTables: () => readonly string[];
  /** A table's own ways, as written (none for a table with no `belongs`). */
  ways?: (ref: string) => readonly BelongsWay[];
}

export function rowTablesOf(tables: readonly BelongsTableShape[]): RowTables {
  const byRef = new Map(tables.map((table) => [table.ref, table]));
  return {
    belongs: (ref) => byRef.get(ref)?.belongs !== undefined,
    privateTables: () => tables.filter((table) => table.private === true).map((table) => table.ref),
    ways: (ref) => byRef.get(ref)?.belongs ?? [],
  };
}

/**
 * Every problem of the tables' `belongs` and `private`: a column that is not
 * there or not of the kind the way needs, a `via` that never reaches a table
 * people belong to directly, and a private table that is reached any way but
 * by its own staff columns.
 */
export function belongsIssues<C extends ColumnShape>(tables: readonly BelongsTableShape[], index: TableIndex<C>, isStaff: (table: string, column: string) => boolean, roles: readonly RoleShape[] = []): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const byRef = new Map(tables.map((table) => [table.ref, table]));
  // A listing counts by the day: a time of day would make "today" a question of whose clock.
  const DATES: readonly string[] = ['date'];
  /** The staff column `column` of `table`, or — with `person` — the link `column` and the staff column of the row it points at. */
  const person = (table: string, column: string, personRef: string | undefined, at: (string | number)[], key: string): void => {
    const found = index.column(table, column);
    if (found === undefined) {
      out.push({ path: [...at, key], message: `"${table}" has no column "${column}"` });
      return;
    }
    if (personRef === undefined) {
      if (!isStaff(table, column)) out.push({ path: [...at, key], message: `"${table}.${column}" does not hold a staff member: mark it (rules.staff), or say which column of the row it links to does (person)` });
      return;
    }
    if (found.type !== 'fk' || found.references === undefined) {
      out.push({ path: [...at, key], message: `"${table}.${column}" is not a link, so there is no row to read "${personRef}" from` });
      return;
    }
    if (index.column(found.references, personRef) === undefined) out.push({ path: [...at, 'person'], message: `"${found.references}" has no column "${personRef}"` });
    else if (!isStaff(found.references, personRef)) out.push({ path: [...at, 'person'], message: `"${found.references}.${personRef}" does not hold a staff member (rules.staff)` });
  };
  /** The table a `via` of `table` points at, when it is a link. */
  const parentOf = (table: string, via: string): string | undefined => {
    const found = index.column(table, via);
    return found?.type === 'fk' ? found.references : undefined;
  };
  /**
   * Followed until a table people belong to directly, within the steps a read can afford: a `via` takes a step, a
   * listing's own link (`through.via`) none, but a path crosses one such link at most.
   */
  const reaches = (ref: string, steps: number, seen: ReadonlySet<string>, listed: boolean): 'ok' | 'none' | 'far' | 'loop' => {
    const ways = byRef.get(ref)?.belongs;
    if (ways === undefined) return 'none';
    if (seen.has(ref)) return 'loop';
    let worst: 'ok' | 'none' | 'far' | 'loop' = 'ok';
    for (const other of ways) {
      const hop = 'via' in other ? { next: parentOf(ref, other.via), steps: steps + 1, listed } : 'through' in other && other.through.via !== undefined ? { next: parentOf(other.through.table, other.through.via), steps, listed: true } : null;
      if (hop === null) continue;
      if ('via' in other ? steps >= BELONGS_VIA_MAX_STEPS : listed) return 'far';
      if (hop.next === undefined) continue;
      const answer = reaches(hop.next, hop.steps, new Set([...seen, ref]), hop.listed);
      if (answer !== 'ok') worst = answer;
    }
    return worst;
  };
  // A calendar's busy times, kept by Adminium for a booking rule: their rows are nobody's to read, so they name no one.
  const keptBusy = new Set(
    tables.flatMap((table) => ((table as { booking?: { busy?: readonly { table: string; engine?: unknown }[] } }).booking?.busy ?? []).filter((source) => source.engine !== undefined).map((source) => source.table)),
  );
  tables.forEach((table, t) => {
    const here = ['requiredSchema', 'tables', t];
    if (table.private === true && table.belongs === undefined && !keptBusy.has(table.ref)) out.push({ path: [...here, 'private'], message: 'a private table says whose its rows are: give it "belongs"' });
    (table.belongs ?? []).forEach((way, w) => {
      const at = [...here, 'belongs', w];
      if ('column' in way) {
        person(table.ref, way.column, way.person, at, 'column');
        if (table.private === true && way.person !== undefined) out.push({ path: [...at, 'person'], message: 'a private table is reached by its own staff columns only' });
        if (way.identity === true && way.person !== undefined) out.push({ path: [...at, 'identity'], message: 'an identity column holds the person itself: not a link to a row that names them' });
        if (way.identity === true && way.set !== undefined) out.push({ path: [...at, 'identity'], message: 'an identity column says who the row is about, so no writer picks it: remove "set"' });
        if (way.standIn !== undefined) out.push(...standInIssues(table, way, way.standIn, index, roles, [...at, 'standIn']));
        return;
      }
      if (table.private === true) {
        out.push({ path: at, message: 'a private table is reached by its own staff columns only' });
        return;
      }
      if ('through' in way) {
        const through = way.through;
        const list = byRef.get(through.table);
        if (list === undefined) {
          out.push({ path: [...at, 'through', 'table'], message: `"${through.table}" is not a table of this manifest` });
          return;
        }
        if (through.table === table.ref) out.push({ path: [...at, 'through', 'table'], message: 'a table does not list the people of its own rows: use a column' });
        const link = index.column(through.table, through.link);
        if (link === undefined) out.push({ path: [...at, 'through', 'link'], message: `"${through.table}" has no column "${through.link}"` });
        const on = through.on === undefined ? index.pk(table.ref) : index.column(table.ref, through.on);
        if (on === undefined) out.push({ path: [...at, 'through', through.on === undefined ? 'link' : 'on'], message: through.on === undefined ? `"${table.ref}" declares no key for "${through.table}.${through.link}" to hold: name the column it matches (on)` : `"${table.ref}" has no column "${through.on}"` });
        // The two columns are compared as they are stored: a link to this table when it holds its key, else the same kind of column.
        if (link !== undefined && on !== undefined && through.on === undefined && !(link.type === 'fk' && link.references === table.ref)) {
          out.push({ path: [...at, 'through', 'link'], message: `"${through.table}.${through.link}" is not a link to "${table.ref}": name the column of "${table.ref}" it matches (on)` });
        }
        // Whom the listing names: a staff member (`user`), or the people of the row its own link points at (`via`).
        if ((through.user === undefined) === (through.via === undefined)) {
          out.push({ path: [...at, 'through'], message: 'a listing names whom it lists: a staff column (user), or a link to a row whose people it lists (via), one of the two' });
        } else if (through.user !== undefined) person(through.table, through.user, through.person, [...at, 'through'], 'user');
        else {
          if (through.person !== undefined) out.push({ path: [...at, 'through', 'person'], message: 'a listing that lists the people of a row it links to names no staff column of its own: remove "person"' });
          const via = through.via!;
          const target = parentOf(through.table, via);
          if (index.column(through.table, via) === undefined) out.push({ path: [...at, 'through', 'via'], message: `"${through.table}" has no column "${via}"` });
          else if (target === undefined || byRef.get(target) === undefined) out.push({ path: [...at, 'through', 'via'], message: `"${through.table}.${via}" is not a link to a table of this manifest` });
          else if (byRef.get(target)?.belongs === undefined) out.push({ path: [...at, 'through', 'via'], message: `"${target}" does not say how people belong to its rows: give it "belongs"` });
          else if (byRef.get(target)?.private === true) out.push({ path: [...at, 'through', 'via'], message: `"${target}" is private: no other table's rows are reached through it` });
          else if (target === table.ref) out.push({ path: [...at, 'through', 'via'], message: `"${table.ref}" is reached through "${target}", which is itself` });
          else {
            const answer = reaches(target, 0, new Set([table.ref]), true);
            if (answer === 'loop') out.push({ path: [...at, 'through', 'via'], message: `"${table.ref}" is reached through "${target}", which is reached through "${table.ref}"` });
            else if (answer === 'far') out.push({ path: [...at, 'through', 'via'], message: `a row is reached through at most ${String(BELONGS_VIA_MAX_STEPS)} links, and one listing's` });
          }
        }
        for (const key of ['from', 'to'] as const) {
          const ref = through[key];
          if (ref === undefined) continue;
          const found = index.column(through.table, ref);
          if (found === undefined) out.push({ path: [...at, 'through', key], message: `"${through.table}" has no column "${ref}"` });
          else if (!DATES.includes(found.type)) out.push({ path: [...at, 'through', key], message: `"${through.table}.${ref}" is not a date` });
        }
        if (through.near !== undefined) {
          const found = index.column(through.table, through.near.column);
          if (found === undefined) out.push({ path: [...at, 'through', 'near', 'column'], message: `"${through.table}" has no column "${through.near.column}"` });
          else if (found.type !== 'timestamptz') out.push({ path: [...at, 'through', 'near', 'column'], message: `"${through.table}.${through.near.column}" is not a moment (timestamptz): a listing between two days says "from" and "to"` });
        }
        // Counts only while a column of the listing holds some values, or is empty (or not).
        const when = through.while;
        if (when !== undefined) {
          const found = index.column(through.table, when.column);
          if (found === undefined) out.push({ path: [...at, 'through', 'while', 'column'], message: `"${through.table}" has no column "${when.column}"` });
          else if ('in' in when) {
            for (const value of when.in) {
              if (!valueFits(found, value)) out.push({ path: [...at, 'through', 'while', 'in'], message: `${JSON.stringify(value)} is not a value of "${through.table}.${when.column}"` });
            }
          } else if (found.nullable !== true) {
            // A column that is never empty: the listing would count always, or never.
            out.push({ path: [...at, 'through', 'while', 'isNull'], message: `"${through.table}.${when.column}" is never empty, so the listing would count ${when.isNull ? 'never' : 'always'}: make it nullable, or name the values it counts for (in)` });
          }
          if (when.column === through.user || when.column === through.link || when.column === through.via) out.push({ path: [...at, 'through', 'while', 'column'], message: 'the listing counts while one of its other columns holds a value: not the person, nor the link' });
        }
        return;
      }
      const parent = parentOf(table.ref, way.via);
      if (index.column(table.ref, way.via) === undefined) {
        out.push({ path: [...at, 'via'], message: `"${table.ref}" has no column "${way.via}"` });
        return;
      }
      if (parent === undefined || byRef.get(parent) === undefined) {
        out.push({ path: [...at, 'via'], message: `"${table.ref}.${way.via}" is not a link to a table of this manifest` });
        return;
      }
      const answer = reaches(parent, 1, new Set([table.ref]), false);
      if (answer === 'none') out.push({ path: [...at, 'via'], message: `"${parent}" does not say how people belong to its rows: give it "belongs"` });
      else if (answer === 'loop') out.push({ path: [...at, 'via'], message: `"${table.ref}" is reached through "${parent}", which is reached through "${table.ref}"` });
      else if (answer === 'far') out.push({ path: [...at, 'via'], message: `a row is reached through at most ${String(BELONGS_VIA_MAX_STEPS)} links` });
      if (byRef.get(parent)?.private === true) out.push({ path: [...at, 'via'], message: `"${parent}" is private: no other table's rows are reached through it` });
    });
  });
  return out;
}

/** A listing that names its staff member itself and always counts: the only kind a stand-in's place is judged by. */
const plainListing = (way: BelongsWay): { table: string; on: string } | null =>
  'through' in way && way.through.on !== undefined && way.through.user !== undefined && [way.through.person, way.through.via, way.through.from, way.through.to, way.through.near, way.through.while].every((part) => part === undefined) ? { table: way.through.table, on: way.through.on } : null;

/** Everything wrong with a way's `standIn`, as the manifest can see it. */
function standInIssues<C extends ColumnShape>(table: BelongsTableShape, way: Extract<BelongsWay, { column: string }>, rule: StandIn, index: TableIndex<C>, roles: readonly RoleShape[], at: (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const say = (path: (string | number)[], message: string) => void out.push({ path: [...at, ...path], message });
  if (way.person === undefined) say([], `"${table.ref}.${way.column}" holds a staff member itself: a stand-in is put in a link to a person's row (person)`);
  if (way.set === 'anyone') say([], '"set": "anyone" already lets everybody who may change the row put anybody there: remove one of the two');
  const place = index.column(table.ref, rule.place);
  if (place === undefined) say(['place'], `"${table.ref}" has no column "${rule.place}"`);
  else if (!(table.belongs ?? []).some((other) => plainListing(other)?.on === rule.place)) say(['place'], `nobody is listed at "${table.ref}.${rule.place}": the table's "belongs" needs a listing on it that names its staff member (through with on and user, and nothing else)`);
  const among = rule.among;
  if (index.table(among.table) === undefined) say(['among', 'table'], `"${among.table}" is not a table of this manifest`);
  else {
    const same = (mine: ColumnShape | undefined, ref: string, key: 'link' | 'place') => {
      const theirs = index.column(among.table, ref);
      if (theirs === undefined) say(['among', key], `"${among.table}" has no column "${ref}"`);
      else if (mine !== undefined && (mine.type !== theirs.type || (mine.type === 'fk' && mine.references !== theirs.references))) say(['among', key], `"${among.table}.${ref}" does not hold what "${table.ref}.${mine.ref}" holds`);
    };
    same(index.column(table.ref, way.column), among.link, 'link');
    same(place, among.place, 'place');
  }
  rule.roles.forEach((key, r) => {
    const role = roles.find((one) => one.key === key);
    if (role === undefined) say(['roles', r], `"${key}" is not a role of this app`);
    else if (![`table:@${table.ref}:update`, `table:@${table.ref}:create`].some((grant) => grantsOf(role, roles).has(grant))) say(['roles', r], `"${key}" may not change "${table.ref}", so it puts nobody there`);
  });
  return out;
}

/**
 * What a role may do on a table of an add-on: read it, see its personal
 * columns in clear (`read_pii`, beside `read`), read what happened to its
 * rows where the table keeps that to who names it (`history`, beside
 * `read`; see `row-history.ts`), add rows, change rows, remove
 * rows. Never export or import. A remove, and an add or a change on a table a
 * ledger's code writes, only where the add-on allows it (`appGrants`).
 */
export const ROLE_ADD_ON_ACTIONS = ['read', 'create', 'update', 'read_pii', 'delete', 'history'] as const;

/** The actions a grant's column lists narrow: what a read shows, what an update changes, what a new row is given. */
export const ROLE_ADD_ON_COLUMN_ACTIONS = ['read', 'create', 'update'] as const;

/**
 * The most add-on tables one role is granted. A shop's owner reads a
 * designer's tables (about a dozen), a stock add-on's, a carrier's and a
 * calendar's besides: some twenty, with room for one more add-on.
 */
export const ROLE_ADD_ON_TABLES_MAX = 24;

/**
 * A grant on a table of an add-on the app names, by the add-on's key and the
 * table's own short name, with the same limit an own table takes. Written
 * when the add-on is connected to the app and taken back when it leaves; the
 * table and its columns are the add-on's, so they are checked then.
 */
export const roleAddOnTableSchema = z
  .object({
    addOn: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an add-on key'),
    table: refSchema,
    actions: z.array(z.enum(ROLE_ADD_ON_ACTIONS)).min(1).max(ROLE_ADD_ON_ACTIONS.length),
    limit: roleLimitSchema.optional(),
  })
  .strict();
export type RoleAddOnTable = z.infer<typeof roleAddOnTableSchema>;

export const roleAddOnTablesSchema = z.array(roleAddOnTableSchema).min(1).max(ROLE_ADD_ON_TABLES_MAX);

/** Every problem of the roles' grants on add-on tables that the app's own manifest can see. */
/** What the add-on grants' checks read of the app's own tables: whether people belong to their rows, and their links to add-ons. */
export interface HostTableShape {
  ref: string;
  belongs: boolean;
  columns: readonly { ref: string; addOnLink?: { addOn: string; table: string } | undefined }[];
}

export function roleAddOnTableIssues(roles: readonly { key: string; tables?: readonly RoleAddOnTable[] | undefined }[], named: ReadonlySet<string>, hosts: readonly HostTableShape[] = []): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  roles.forEach((role, r) => {
    const seen = new Set<string>();
    (role.tables ?? []).forEach((grant, g) => {
      const at = (...rest: (string | number)[]) => ['roles', r, 'tables', g, ...rest];
      if (!named.has(grant.addOn)) out.push({ path: at('addOn'), message: `"${grant.addOn}" is not an add-on this app names: add it to addOns.requires or addOns.suggests` });
      const pair = `${grant.addOn}/${grant.table}`;
      if (seen.has(pair)) out.push({ path: at('table'), message: `"${role.key}" is granted "${grant.table}" of "${grant.addOn}" twice` });
      seen.add(pair);
      if (new Set(grant.actions).size !== grant.actions.length) out.push({ path: at('actions'), message: 'an action is listed once' });
      // Personal columns in clear are a way of reading: never without the read itself.
      if (grant.actions.includes('read_pii') && !grant.actions.includes('read')) out.push({ path: at('actions'), message: '"read_pii" shows the personal columns of what the role reads: give it "read" too' });
      if (grant.actions.includes('history') && !grant.actions.includes('read')) out.push({ path: at('actions'), message: '"history" shows what happened to the rows the role reads: give it "read" too' });
      // A limit narrows what the grant gives: there must be something to narrow.
      const limit = grant.limit;
      if (limit === undefined) return;
      for (const [key, action] of [['writable', 'update'], ['writableValues', 'update'], ['writableFrom', 'update'], ['readable', 'read'], ['creatable', 'create'], ['creatableValues', 'create']] as const) {
        if (limit[key] !== undefined && !grant.actions.includes(action)) out.push({ path: at('limit', key), message: `the grant has no "${action}", so there is nothing for "${key}" to limit` });
      }
      for (const action of ROW_LIMIT_ACTIONS) {
        const written = limit.rows?.[action];
        if (written === undefined) continue;
        // Which rows a remove reaches narrows a grant that removes.
        if (!(grant.actions as readonly string[]).includes(action)) out.push({ path: at('limit', 'rows', action), message: `the grant has no "${action}", so there is nothing for its rows to limit` });
        reachList(written).forEach((reach, n) => {
          const where = (...rest: (string | number)[]) => at('limit', 'rows', action, ...(Array.isArray(written) ? [n] : []), ...rest);
          // Through the app's own rows (LA18): judged on those rows, which this manifest sees.
          if (reach.host !== undefined) {
            const host = hosts.find((table) => table.ref === reach.host!.table);
            const link = host?.columns.find((column) => column.ref === reach.host!.column)?.addOnLink;
            if (host === undefined) out.push({ path: where('host', 'table'), message: `"${reach.host.table}" is not a table of this app` });
            else if (link === undefined) out.push({ path: where('host', 'column'), message: `"${reach.host.table}.${reach.host.column}" is not a link to a table of "${grant.addOn}" (rules.addOnLink)` });
            else if (link.addOn !== grant.addOn || (reach.host.via === undefined && link.table !== grant.table)) {
              out.push({ path: where('host', 'column'), message: `"${reach.host.table}.${reach.host.column}" links to "${link.table}" of "${link.addOn}": ${reach.host.via === undefined ? `a reach of "${grant.table}" goes through a link to it, or names the column of "${grant.table}" that links where it does (via)` : `"${grant.table}" is a table of "${grant.addOn}"`}` });
            }
            if (host !== undefined && reach.reach !== 'all' && !host.belongs) out.push({ path: where('reach'), message: `"${host.ref}" does not say how people belong to its rows: give the table "belongs"` });
            return;
          }
          // Whose its rows are, the add-on says (`belongs`): judged against it when it is connected (`roleTableHold`).
          // Its links and its listings are its own to change: no app's role is given rows by them.
          for (const key of ['via', 'notThrough', 'listedWhile'] as const) {
            if (reach[key] !== undefined) out.push({ path: where(key), message: `"${key}" names a link or a listing inside the add-on, which only the add-on's own roles are limited by: use "reach", "unowned", "while", "by" or "notBy", or reach the rows through the app's own ("host")` });
          }
          if (reach.notBy !== undefined && action === 'read') out.push({ path: where('notBy'), message: '`notBy` holds a change (update or delete): a person still reads the rows that name them' });
        });
      }
      for (const [values, columns] of [['writableValues', 'writable'], ['creatableValues', 'creatable']] as const) {
        for (const column of Object.keys(limit[values] ?? {})) {
          if (!(limit[columns] ?? []).includes(column)) out.push({ path: at('limit', values, column), message: `"${column}" takes only some values where it may be written at all: list it in "${columns}" too` });
        }
      }
      if (limit.writableFrom !== undefined && limit.writable === undefined) {
        out.push({ path: at('limit', 'writableFrom'), message: 'rows are limited for an update that is limited itself: name the columns it may write (writable)' });
      }
    });
  });
  return out;
}

/**
 * The ways a manifest's own tables could carry a private table's rows out
 * from under it, or lean on it and stop working: each is refused where it is
 * written. A private table's rows are read on the screen by the people they
 * belong to; nothing is kept from them elsewhere, nothing else is reached
 * through them but by those same people, and nothing Adminium does by itself
 * runs on them.
 */
export function privateShapeIssues(
  tables: readonly {
    ref: string;
    private?: true | undefined;
    readLog?: unknown;
    belongs?: readonly unknown[] | undefined;
    states?: { timed?: unknown; effects?: readonly object[] | undefined; children?: Readonly<Record<string, { moveOnCreate?: string | undefined }>> | undefined; supersedes?: unknown } | undefined;
    postings?: unknown;
    adjust?: unknown;
    check?: unknown;
    columns: readonly { ref: string; type?: string; references?: string | undefined; rules?: { rollup?: { from: string } | undefined; copy?: { via: string } | undefined; lookup?: { table: unknown } | undefined; band?: { table: string } | undefined } | undefined }[];
  }[],
): ReferenceIssue[] {
  // A read-logged table takes the same refusals: whatever reads it for somebody else would read it unlogged.
  const held = new Set(tables.filter((table) => table.private === true || table.readLog !== undefined).map((table) => table.ref));
  if (held.size === 0) return [];
  const logged = new Set(tables.filter((table) => table.private !== true && table.readLog !== undefined).map((table) => table.ref));
  const out: ReferenceIssue[] = [];
  const said = (ref: string, what: string): string =>
    logged.has(ref) ? `"${ref}" is read-logged: every open of it is logged, so ${what}` : `"${ref}" is private: only the people its rows belong to read it, so ${what}`;
  /** The staff columns that say whose a private table's row is: its own `belongs` columns. */
  const ownPeople = (ref: string): ReadonlySet<string> =>
    new Set(
      (tables.find((table) => table.ref === ref)?.belongs ?? []).flatMap((way) => {
        const own = way as { column?: unknown; person?: unknown };
        return typeof way === 'object' && way !== null && typeof own.column === 'string' && own.person === undefined ? [own.column] : [];
      }),
    );
  tables.forEach((table, t) => {
    const at = (...rest: (string | number)[]): (string | number)[] => ['requiredSchema', 'tables', t, ...rest];
    const pointsAt = (column: string): string | undefined => table.columns.find((candidate) => candidate.ref === column)?.references;
    if (table.private === true) {
      // What Adminium does by itself, for everybody: a ledger's postings, a price rule, a move when a moment passes.
      if (table.postings !== undefined) out.push({ path: at('postings'), message: said(table.ref, 'no ledger takes its rows') });
      if (table.adjust !== undefined) out.push({ path: at('adjust'), message: said(table.ref, 'no price rule reads its rows') });
      if (table.check !== undefined) out.push({ path: at('check'), message: said(table.ref, "no add-on's design check reads its rows") });
      if (table.states?.timed !== undefined) out.push({ path: at('states', 'timed'), message: said(table.ref, 'nothing moves its rows by itself') });
      // A row of another table made by somebody the private row is not theirs moves it no more than a move of one does.
      for (const [child, rule] of Object.entries(table.states?.children ?? {})) {
        if (rule.moveOnCreate !== undefined) out.push({ path: at('states', 'children', child, 'moveOnCreate'), message: said(table.ref, "another table's new row does not move its rows") });
      }
      // Nor does one person's new row move the rows of another it shares a link with.
      if (table.states?.supersedes !== undefined) out.push({ path: at('states', 'supersedes'), message: said(table.ref, "a new row does not move another person's rows") });
      return;
    }
    table.columns.forEach((column, c) => {
      const rules = column.rules;
      if (rules?.rollup !== undefined && held.has(rules.rollup.from)) out.push({ path: at('columns', c, 'rules', 'rollup', 'from'), message: said(rules.rollup.from, 'no total of its rows is kept on another table') });
      const copied = rules?.copy === undefined ? undefined : pointsAt(rules.copy.via);
      if (copied !== undefined && held.has(copied)) out.push({ path: at('columns', c, 'rules', 'copy', 'via'), message: said(copied, 'nothing is copied out of it') });
      const looked = rules?.lookup?.table;
      if (typeof looked === 'string' && held.has(looked)) out.push({ path: at('columns', c, 'rules', 'lookup', 'table'), message: said(looked, 'nothing is looked up in it') });
      const banded = rules?.band?.table;
      if (banded !== undefined && held.has(banded)) out.push({ path: at('columns', c, 'rules', 'band', 'table'), message: said(banded, 'no band is picked from it') });
    });
    (table.states?.effects ?? []).forEach((effect, e) => {
      const given = isGiveEffect(effect);
      const via = given ? giveVias(effect)[0] : (effect as { via?: string }).via;
      const target = via === undefined ? undefined : pointsAt(via);
      if (target !== undefined && held.has(target)) out.push({ path: given ? at('states', 'effects', e) : at('states', 'effects', e, 'via'), message: said(target, given ? "another table's move hands nothing over to its rows" : "another table's move does not move its rows") });
    });
    (table.belongs ?? []).forEach((way, w) => {
      if (typeof way !== 'object' || way === null) return;
      const through = (way as { through?: { table?: string } }).through;
      if (through?.table !== undefined && held.has(through.table)) out.push({ path: at('belongs', w, 'through', 'table'), message: said(through.table, "no other table's rows are reached through it") });
      const column = way as { column?: string; person?: string };
      const person = column.column !== undefined && column.person !== undefined ? pointsAt(column.column) : undefined;
      /*
       * A ROW HUNG ON A PRIVATE ROW, BY THAT ROW'S OWN PEOPLE. A link to a
       * private row and one of the columns that say whose that row is (its
       * own `belongs`): the person it names already reads the private row,
       * so the way reaches nobody new — a step of a coaching plan is the
       * rep's and the manager's whose plan it is. Any other person column of
       * the private row would reach somebody the row is not theirs.
       */
      if (person !== undefined && held.has(person) && !ownPeople(person).has(column.person!)) {
        out.push({ path: at('belongs', w, 'person'), message: said(person, `another table's rows are reached through it only by a person its own rows name: "${column.person!}" is not one of its "belongs" columns`) });
      }
    });
  });
  return out;
}

/**
 * NAMED ACCESS AND THE READ LOG. A read log says whose record was opened, so
 * it needs a real column to say it with, and it only means something on a
 * table no wildcard reaches: `readLog` requires `access: 'named'`.
 */
export function namedAccessIssues(
  tables: readonly { ref: string; access?: 'named' | undefined; readLog?: { subject: string } | undefined; columns: readonly { ref: string }[] }[],
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  tables.forEach((table, t) => {
    if (table.readLog === undefined) return;
    const at = ['requiredSchema', 'tables', t, 'readLog'];
    if (table.access !== 'named') out.push({ path: at, message: `"${table.ref}" is read-logged: give it "access": "named", or a wildcard grant would read it` });
    if (!table.columns.some((column) => column.ref === table.readLog?.subject)) {
      out.push({ path: [...at, 'subject'], message: `"${table.readLog.subject}" is not a column of "${table.ref}": the read log's subject names whose record a row is` });
    }
  });
  return out;
}

/**
 * A STORED TOTAL IS EVERY ROW'S. A `rollup` column is written whole — a count
 * or a sum over every child row, whoever reads it. Beside a list of those
 * child rows that its reader sees only part of, it says "14" over six rows,
 * and hands a rep the size of everybody else's book. So a role that reaches
 * only some rows of a table is not also shown a stored total of that table:
 * the app works the figure out when it is read (a measure, which counts the
 * reader's rows), or keeps the column from that role (`readable`).
 *
 * Not refused: a total over rows that are reached exactly as their parent is
 * (the child's `belongs` is `via` the very link the total counts by) —
 * whoever reads the parent reaches every one of them.
 */
export function storedTotalIssues(
  tables: readonly { ref: string; belongs?: readonly unknown[] | undefined; columns: readonly { ref: string; rules?: { rollup?: { from: string; via: string } | undefined } | undefined }[] }[],
  roles: readonly { key: string; permissions?: readonly string[] | undefined; limits?: Readonly<Record<string, { rows?: { read?: unknown } | undefined; readable?: readonly string[] | undefined } | undefined>> | undefined }[],
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const byRef = new Map(tables.map((table) => [table.ref, table]));
  tables.forEach((table, t) => {
    table.columns.forEach((column, c) => {
      const rollup = column.rules?.rollup;
      if (rollup === undefined) return;
      const child = byRef.get(rollup.from);
      // Reached through this parent, by this link: whoever reads the parent's row reaches all of them.
      if ((child?.belongs ?? []).some((way) => typeof way === 'object' && way !== null && (way as { via?: unknown }).via === rollup.via)) return;
      for (const role of roles) {
        if (role.limits?.[rollup.from]?.rows?.read === undefined) continue;
        const grants = new Set(role.permissions ?? []);
        const readsParent = grants.has(`table:@${table.ref}:read`) || grants.has('table:@*:read');
        const shown = role.limits?.[table.ref]?.readable;
        if (!readsParent || (shown !== undefined && !shown.includes(column.ref))) continue;
        out.push({
          path: ['requiredSchema', 'tables', t, 'columns', c, 'rules', 'rollup'],
          message: `"${table.ref}.${column.ref}" is a stored total of "${rollup.from}", of which "${role.key}" reaches only some rows: a stored total is every row's. Reach those rows through the row they are counted on (a way { "via": "${rollup.via}" } in "${rollup.from}".belongs), work it out when it is read (a measure), or keep the column from that role (limits.${table.ref}.readable)`,
        });
        return;
      }
    });
  });
  return out;
}

/** The blocks of a manifest that read rows for somebody other than the person signed in: a visitor, a rule, a mail, a printed page. */
const BLOCKS_THAT_READ_FOR_OTHERS = ['publicAccess', 'documents', 'outbox', 'emailTemplates', 'automations', 'statusPages'] as const;

/**
 * Every place one of those blocks names a private table. A private table's
 * rows are read by the people they belong to and by nothing that acts for
 * anyone else, so a rule, a public entry, a document or a mail that names
 * one is refused where it is written. Reads the plain document: a block it
 * does not know the shape of is walked all the same.
 */
export function privateTableIssues(
  document: Readonly<Record<string, unknown>>,
  privateTables: readonly string[],
  why = 'private: only the people its rows belong to read it',
): ReferenceIssue[] {
  if (privateTables.length === 0) return [];
  const held = new Set(privateTables);
  const out: ReferenceIssue[] = [];
  const walk = (value: unknown, path: (string | number)[]): void => {
    if (Array.isArray(value)) {
      value.forEach((entry, i) => walk(entry, [...path, i]));
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'table' && typeof inner === 'string' && held.has(inner)) {
        out.push({ path: [...path, key], message: `"${inner}" is ${why}, so no ${String(path[0])} entry names it` });
      } else walk(inner, [...path, key]);
    }
  };
  for (const block of BLOCKS_THAT_READ_FOR_OTHERS) walk(document[block], [block]);
  return out;
}
