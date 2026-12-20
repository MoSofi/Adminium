// SPDX-License-Identifier: MIT
/**
 * THE ENROL DOOR (plan 92 LA36; word `publicAccess.enrol`) — a signed-in
 * person enrols free, or by a credit of their own membership, and Adminium
 * writes the rows a course's gate reads. A browser never writes such a row
 * (the gate's sources are refused on every public entry); the door writes
 * them with the server's own values, checked against the course and the
 * membership now.
 *
 * On the person's own (claimed) read of the enrolments:
 *
 * ```json
 * "enrol": {
 *   "target": { "column": "course_id", "where": [{ "column": "state", "in": ["published"] }] },
 *   "values": { "state": "active" },
 *   "at": "starts_at",
 *   "free": { "where": [{ "column": "free_signup", "in": [true] }], "values": { "way": "free", "written_by": "engine" } },
 *   "credit": {
 *     "where": [{ "column": "credit_able", "in": [true] }],
 *     "membership": { "table": "memberships" },
 *     "plan": { "table": "membership_plans", "credits": "credits", "where": [{ "column": "covers", "in": ["credits"] }] },
 *     "unlocks": { "table": "course_unlocks", "by": "person_id", "target": "course_id", "membership": "membership_id", "period": "period", "where": [{ "column": "recalled_at", "empty": true }] },
 *     "values": { "way": "credit", "written_by": "membership" }
 *   }
 * }
 * ```
 *
 *  - `POST /public/enrol/<ref>/<target key>` `{ way: "free" }`: the target
 *    row meets `target.where` and `free.where`; the enrolment is written with
 *    `values`, `free.values` and `at` stamped now;
 *  - `{ way: "credit", membership? }`: the target meets `credit.where`; a
 *    membership of the person's own, current (a test one only while they
 *    rehearse), whose plan meets `plan.where` (and, with `cover`, covers the
 *    target), has spent fewer of the month's credits (`unlocks` of it this
 *    month on the venue's clock, meeting `unlocks.where`) than its plan's
 *    `credits`: an unlock row is written, then the enrolment if there is none;
 *  - `{ way: "membership", membership? }` (0.4.2): the target meets
 *    `membership.where`; a membership of the person's own, current and live
 *    (a test one only while they rehearse), whose plan meets `plan.where` and
 *    opens the target — every one (`everything`: a column of the plan row
 *    among some values) or the ones its link table names (`cover`): the
 *    enrolment is written naming that membership (`membership.column`). A
 *    gate's source on the enrolments opens on it only through a `member`
 *    condition on that column, so it shuts when the membership lapses;
 *  - `person`: conditions on the person's own row, each met, or no enrolment
 *    at all (a minor whose school asks a guardian first);
 *  - an enrolment already there is answered, never written again.
 */
import { z } from 'zod';

import { refSchema, scalarSchema, valueFits, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** A condition on a row the door reads: a value among some, or an empty or a filled column. */
export const enrolConditionSchema = z.union([z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(8) }).strict(), z.object({ column: refSchema, empty: z.boolean() }).strict()]);
export type EnrolCondition = z.infer<typeof enrolConditionSchema>;

const conditions = (most: number) => z.array(enrolConditionSchema).min(1).max(most);
const valuesSchema = z.record(refSchema, scalarSchema);

export const enrolSchema = z
  .object({
    /** This table's link naming what is enrolled into, and what that row must hold for any way in. */
    target: z.object({ column: refSchema, where: conditions(6).optional() }).strict(),
    /** What the person's own row must hold: none of the door's ways is open otherwise. */
    person: conditions(4).optional(),
    /** Values every enrolment the door writes holds (its state). */
    values: valuesSchema.optional(),
    /** A moment of the enrolment the door stamps now (its start). */
    at: refSchema.optional(),
    /** Free: what the target row must hold, and the enrolment's values for this way. */
    free: z.object({ where: conditions(6), values: valuesSchema.optional() }).strict().optional(),
    /** By a credit of the person's own current membership. */
    credit: z
      .object({
        where: conditions(6),
        /** The member table of the app's memberships the credit comes from. */
        membership: z.object({ table: refSchema }).strict(),
        /** That memberships' plans table: how many credits a month (`credits`), and what a plan that gives them holds. */
        plan: z.object({ table: refSchema, credits: refSchema, where: conditions(4).optional() }).strict(),
        /** The credits spent: a row per target, person, membership and month (`period`, YYYY-MM). */
        unlocks: z.object({ table: refSchema, by: refSchema, target: refSchema, membership: refSchema, period: refSchema, where: conditions(4).optional() }).strict(),
        /** The plans' link table naming what each plan's credits open (absent: every target the way allows). */
        cover: z.object({ table: refSchema, plan: refSchema, column: refSchema }).strict().optional(),
        values: valuesSchema.optional(),
      })
      .strict()
      .optional(),
    /**
     * By a membership of the person's own, current and live, whose plan covers the target: every target
     * (`everything`, a column of the plan row among some values) or the targets its plan's link table names
     * (`cover`). The enrolment names the membership (`membership.column`), and a gate opens on it only while
     * that membership is current (a `member` condition on the column).
     */
    membership: z
      .object({
        where: conditions(6).optional(),
        /** The member table, and the enrolment's link to it the door fills with the membership's member row. */
        membership: z.object({ table: refSchema, column: refSchema }).strict(),
        /** The member table's plans, and what a plan that opens targets this way holds. */
        plan: z.object({ table: refSchema, where: conditions(4).optional() }).strict(),
        /** The plans' link table naming the targets each plan opens (a collection). */
        cover: z.object({ table: refSchema, plan: refSchema, column: refSchema }).strict().optional(),
        /** A plan that opens every target: a column of the plan row holding one of these. */
        everything: z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(8) }).strict().optional(),
        values: valuesSchema.optional(),
      })
      .strict()
      .refine((way) => way.cover !== undefined || way.everything !== undefined, { message: 'a membership opens targets through its plan: by a link table (cover), every target (everything), or both' })
      .optional(),
  })
  .strict()
  .refine((enrol) => enrol.free !== undefined || enrol.credit !== undefined || enrol.membership !== undefined, { message: 'an enrol door opens free, by a credit, by a membership, or several of them' });
export type Enrol = z.infer<typeof enrolSchema>;

interface EnrolEntryShape {
  table: string;
  key?: string | undefined;
  methods: readonly string[];
  level?: string | undefined;
  claimedBy?: { table: string; column: string } | undefined;
  enrol?: Enrol | undefined;
  holds?: { rows?: readonly { table: string; by: string; where: readonly Record<string, unknown>[] }[] | undefined } | undefined;
}

/**
 * Whether a gate's row source opens on an enrolment holding `written` alone, with no membership behind it: each of
 * its conditions holds on the written values (a column left out read as its default, or empty). A time that has come
 * or not yet gone holds on the moment the door stamps, and on an empty column that `orEmpty` lets through; anything the
 * check cannot read is taken to hold, so a doubtful gate is refused rather than let through. A `member` condition
 * follows the membership: it never holds on the values alone.
 */
function opensAlone(where: readonly Record<string, unknown>[], written: Readonly<Record<string, unknown>>, defaultOf: (column: string) => unknown): boolean {
  const said = (value: unknown): string | null => (value === null || value === undefined ? null : value === true ? '1' : value === false ? '0' : String(value));
  return where.every((condition) => {
    const column = String(condition['column']);
    const value = Object.prototype.hasOwnProperty.call(written, column) ? written[column] : defaultOf(column);
    const empty = value === null || value === undefined;
    if ('member' in condition) return false;
    if (Array.isArray(condition['in'])) return !empty && (condition['in'] as unknown[]).some((one) => said(one) === said(value));
    if (typeof condition['empty'] === 'boolean') return condition['empty'] === empty;
    if ('notAfter' in condition || 'notBefore' in condition) return empty ? condition['orEmpty'] === true : true;
    return true;
  });
}

const MOMENTS = ['timestamptz', 'timestamp', 'datetime', 'date'];

/**
 * Everything wrong with an entry's enrol door: the entry is a person's own
 * verified read of the enrolments; each table and column it names is there
 * and of its kind; values fit their columns; the person and the target are
 * unique together, so a second ask finds the first; a credit's membership is
 * one of the app's, with its own plans table.
 */
export function enrolIssues(entries: readonly EnrolEntryShape[], index: TableIndex, memberPlans: ReadonlyMap<string, string> | undefined, uniqueSets: (table: string) => readonly (readonly string[])[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  entries.forEach((entry, i) => {
    const enrol = entry.enrol;
    if (enrol === undefined) return;
    const at = (...rest: (string | number)[]) => ['publicAccess', i, 'enrol', ...rest];
    const claimed = entry.claimedBy;
    if (claimed === undefined || entry.level !== 'verified') out.push({ path: at(), message: 'a person enrols themself: the entry is their own (claimedBy), read at level "verified"' });
    if (!entry.methods.includes('GET')) out.push({ path: at(), message: 'the door answers the enrolment as the entry shows it: the entry reads (GET)' });
    const column = (table: string, ref: string, path: (string | number)[], ok?: (c: ColumnShape) => boolean, what?: string): ColumnShape | undefined => {
      const found = index.column(table, ref);
      if (found === undefined) out.push({ path: at(...path), message: `"${table}" has no column "${ref}"` });
      else if (ok !== undefined && !ok(found)) out.push({ path: at(...path), message: `"${table}.${ref}" is not ${what ?? 'of the kind it needs'}` });
      return found;
    };
    const where = (table: string, list: readonly EnrolCondition[] | undefined, path: (string | number)[]) => {
      (list ?? []).forEach((condition, c) => {
        const found = column(table, condition.column, [...path, c, 'column']);
        if (found !== undefined && 'in' in condition) {
          condition.in.forEach((value) => {
            if (!valueFits(found, value)) out.push({ path: at(...path, c, 'in'), message: `${JSON.stringify(value)} is not a value of "${table}.${found.ref}"` });
          });
        }
      });
    };
    const values = (list: Readonly<Record<string, unknown>> | undefined, path: (string | number)[]) => {
      for (const [ref, value] of Object.entries(list ?? {})) {
        const found = column(entry.table, ref, [...path, ref]);
        if (found !== undefined && !valueFits(found, value as never)) out.push({ path: at(...path, ref), message: `${JSON.stringify(value)} is not a value of "${entry.table}.${ref}"` });
        if (ref === enrol.target.column || ref === claimed?.column || ref === enrol.at) out.push({ path: at(...path, ref), message: `"${ref}" is written by the door itself` });
      }
    };
    const target = column(entry.table, enrol.target.column, ['target', 'column'], (c) => c.type === 'fk' && c.references !== undefined, 'a link to what is enrolled into');
    const targetTable = target?.references;
    if (targetTable !== undefined) {
      where(targetTable, enrol.target.where, ['target', 'where']);
      if (enrol.free !== undefined) where(targetTable, enrol.free.where, ['free', 'where']);
      if (enrol.credit !== undefined) where(targetTable, enrol.credit.where, ['credit', 'where']);
    }
    if (claimed !== undefined) {
      where(claimed.table, enrol.person, ['person']);
      // One enrolment per person and target: a second ask, or two at once, find the first.
      const sets = uniqueSets(entry.table);
      const pair = [claimed.column, enrol.target.column].sort();
      if (!sets.some((set) => set.length === 2 && [...set].sort().every((ref, k) => ref === pair[k]))) {
        out.push({ path: at('target', 'column'), message: `"${claimed.column}" and "${enrol.target.column}" are unique together on "${entry.table}", so a person is enrolled once` });
      }
    }
    values(enrol.values, ['values']);
    values(enrol.free?.values, ['free', 'values']);
    if (enrol.at !== undefined) column(entry.table, enrol.at, ['at'], (c) => MOMENTS.includes(c.type), 'a moment or a date');
    const credit = enrol.credit;
    if (credit !== undefined) {
      values(credit.values, ['credit', 'values']);
      const plans = memberPlans?.get(credit.membership.table);
      if (memberPlans !== undefined && plans === undefined) out.push({ path: at('credit', 'membership', 'table'), message: `"${credit.membership.table}" is not a member table of the app's memberships` });
      if (plans !== undefined && plans !== credit.plan.table) out.push({ path: at('credit', 'plan', 'table'), message: `"${credit.membership.table}" sells the plans of "${plans}"` });
      column(credit.plan.table, credit.plan.credits, ['credit', 'plan', 'credits'], (c) => c.type === 'int' || c.type === 'bigint', 'a whole number of credits');
      where(credit.plan.table, credit.plan.where, ['credit', 'plan', 'where']);
      const u = credit.unlocks;
      if (index.table(u.table) === undefined) out.push({ path: at('credit', 'unlocks', 'table'), message: `"${u.table}" is not a table of this app` });
      else {
        if (claimed !== undefined) column(u.table, u.by, ['credit', 'unlocks', 'by'], (c) => c.type === 'fk' && c.references === claimed.table, `a link to "${claimed.table}"`);
        if (targetTable !== undefined) column(u.table, u.target, ['credit', 'unlocks', 'target'], (c) => c.type === 'fk' && c.references === targetTable, `a link to "${targetTable}"`);
        column(u.table, u.membership, ['credit', 'unlocks', 'membership'], (c) => c.type === 'fk' && c.references === credit.membership.table, `a link to "${credit.membership.table}"`);
        column(u.table, u.period, ['credit', 'unlocks', 'period'], (c) => c.type === 'text' && (c.maxLength === undefined || c.maxLength >= 7), 'text holding a month (YYYY-MM)');
        where(u.table, u.where, ['credit', 'unlocks', 'where']);
      }
      /*
       * The credit's enrolment opens nothing by itself: the course is opened through the credit row while its
       * membership is current. A gate's source on the enrolments that would open on the credit's enrolment alone
       * keeps the course open after the membership lapses or the school takes the credit back.
       */
      if (claimed !== undefined) {
        const written: Record<string, unknown> = { ...(enrol.values ?? {}), ...(credit.values ?? {}), [claimed.column]: 1, [enrol.target.column]: 1, ...(enrol.at === undefined ? {} : { [enrol.at]: 'now' }) };
        const defaultOf = (column: string) => (index.column(entry.table, column) as { default?: unknown } | undefined)?.default ?? null;
        entries.forEach((other, j) => {
          (other.holds?.rows ?? []).forEach((source, r) => {
            if (source.table !== entry.table || source.by !== claimed.column) return;
            if (opensAlone(source.where, written, defaultOf)) {
              out.push({
                path: ['publicAccess', j, 'holds', 'rows', r, 'where'],
                message: `this source opens on the enrolment the enrol door's credit way writes (${Object.entries(credit.values ?? {}).map(([column, value]) => `${column} ${JSON.stringify(value)}`).join(', ') || 'its values'}) by itself, so the course stays open after the credit's membership lapses: leave the credit's enrolments out of it (a condition the credit way's values do not meet)`,
              });
            }
          });
        });
      }
      if (credit.cover !== undefined) {
        column(credit.cover.table, credit.cover.plan, ['credit', 'cover', 'plan'], (c) => c.type === 'fk' && c.references === credit.plan.table, `a link to "${credit.plan.table}"`);
        if (targetTable !== undefined) column(credit.cover.table, credit.cover.column, ['credit', 'cover', 'column'], (c) => c.type === 'fk' && c.references === targetTable, `a link to "${targetTable}"`);
      }
    }
    const member = enrol.membership;
    if (member !== undefined) {
      if (targetTable !== undefined) where(targetTable, member.where, ['membership', 'where']);
      values(member.values, ['membership', 'values']);
      const plans = memberPlans?.get(member.membership.table);
      if (memberPlans !== undefined && plans === undefined) out.push({ path: at('membership', 'membership', 'table'), message: `"${member.membership.table}" is not a member table of the app's memberships` });
      if (plans !== undefined && plans !== member.plan.table) out.push({ path: at('membership', 'plan', 'table'), message: `"${member.membership.table}" sells the plans of "${plans}"` });
      const tie = member.membership.column;
      column(entry.table, tie, ['membership', 'membership', 'column'], (c) => c.type === 'fk' && c.references === member.membership.table, `a link to "${member.membership.table}"`);
      if (tie === enrol.target.column || tie === claimed?.column || tie === enrol.at) out.push({ path: at('membership', 'membership', 'column'), message: `"${tie}" is written by the door for another purpose` });
      for (const list of [enrol.values, member.values]) {
        if (list !== undefined && Object.prototype.hasOwnProperty.call(list, tie)) out.push({ path: at('membership', 'values', tie), message: `"${tie}" names the membership, which the door writes itself` });
      }
      where(member.plan.table, member.plan.where, ['membership', 'plan', 'where']);
      if (member.everything !== undefined) where(member.plan.table, [{ column: member.everything.column, in: member.everything.in }], ['membership', 'everything']);
      if (member.cover !== undefined) {
        column(member.cover.table, member.cover.plan, ['membership', 'cover', 'plan'], (c) => c.type === 'fk' && c.references === member.plan.table, `a link to "${member.plan.table}"`);
        if (targetTable !== undefined) column(member.cover.table, member.cover.column, ['membership', 'cover', 'column'], (c) => c.type === 'fk' && c.references === targetTable, `a link to "${targetTable}"`);
      }
      /*
       * The membership's enrolment opens a course only while its membership is current: a gate's source that opens
       * on it by its values alone, with no `member` condition on the column that names the membership, keeps the
       * course open for a member who stopped paying.
       */
      if (claimed !== undefined) {
        const written: Record<string, unknown> = { ...(enrol.values ?? {}), ...(member.values ?? {}), [claimed.column]: 1, [enrol.target.column]: 1, [tie]: 1, ...(enrol.at === undefined ? {} : { [enrol.at]: 'now' }) };
        const defaultOf = (one: string) => (index.column(entry.table, one) as { default?: unknown } | undefined)?.default ?? null;
        entries.forEach((other, j) => {
          (other.holds?.rows ?? []).forEach((source, r) => {
            if (source.table !== entry.table || source.by !== claimed.column) return;
            if (opensAlone(source.where, written, defaultOf)) {
              out.push({
                path: ['publicAccess', j, 'holds', 'rows', r, 'where'],
                message: `this source opens on the enrolment the enrol door's membership way writes by itself, so the course stays open after the membership lapses: tie it to the membership ({ "column": "${tie}", "member": { "table": "${member.membership.table}" } }), or leave the membership's enrolments out of it`,
              });
            }
          });
        });
      }
    }
  });
  return out;
}
