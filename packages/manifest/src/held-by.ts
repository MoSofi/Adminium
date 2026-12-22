// SPDX-License-Identifier: MIT
/**
 * WHAT HOLDS A PERSON, for whatever is kept while something does and goes some
 * days after: health answers (`health.kept.by`), a class of rows about people
 * (`recordClasses.keep.while`). A list of tables of the app's own: a membership
 * while it runs, a pack up to its last day, a class somebody is booked into.
 *
 * A LIST THAT LEAVES ONE OUT DELETES TOO SOON, so what can be known at install
 * is refused there: a value the column does not have, a table that links to
 * other people, and, where the engine keeps the memberships and so knows which
 * of their states still run, a list that leaves one of those out.
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file.
 */
import { z } from 'zod';

import { refSchema, type ReferenceIssue, type TableIndex } from './refs.js';

/** The most sources one list names. */
export const HELD_BY_MAX = 8;

export const heldBySchema = z
  .object({
    table: refSchema,
    /** Its link to the person. */
    person: refSchema,
    /** The row holds them while its column is one of these (with `until`: only such a row does, up to its day)… */
    open: z.object({ column: refSchema, in: z.array(z.string().min(1).max(64)).min(1).max(16) }).strict().optional(),
    /** …and ended at this moment, once it is not. */
    ended: refSchema.optional(),
    /** Or: the row holds them up to and including this day, or the day of this moment; or so many days on from a moment of its own or of the row `via` links to. */
    until: z.union([refSchema, z.object({ via: refSchema.optional(), from: refSchema, days: z.union([refSchema, z.number().int().min(0).max(3650)]) }).strict()]).optional(),
  })
  .strict()
  .refine((one) => (one.until === undefined) !== (one.ended === undefined), { message: 'a row holds them while a column says so ("open", with "ended"), or up to a day ("until")' })
  .refine((one) => one.ended === undefined || one.open !== undefined, { message: '"ended" is when a row stopped holding them: say while it does ("open")' });

export type HeldBy = z.infer<typeof heldBySchema>;

/** What a day is read from. */
const DAYS: readonly string[] = ['date', 'timestamptz'];

/** The states of a membership that still runs, in the engine's words. */
const RUNNING = ['trialing', 'active', 'pastDue', 'paused', 'cancelling', 'scheduled'] as const;

/** What is read of an app's memberships here. */
export interface HoldingMemberships {
  members: string;
  member: { status: { column: string; values: Readonly<Partial<Record<string, string | undefined>>> } };
}

/** Everything wrong with a list of what holds the people of `people`. */
export function heldByIssues(sources: readonly HeldBy[], people: string | undefined, memberships: readonly HoldingMemberships[] | undefined, index: TableIndex, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  sources.forEach((one, i) => {
    const here = (...rest: (string | number)[]): (string | number)[] => at(i, ...rest);
    if (index.table(one.table) === undefined) {
      out.push({ path: here('table'), message: `"${one.table}" is not a table of this app` });
      return;
    }
    if ((index.table(one.table) as { special?: unknown }).special !== undefined) out.push({ path: here('table'), message: `"${one.table}" is special itself: what holds a person is a membership, a pack or a booking` });
    const link = index.column(one.table, one.person);
    if (link === undefined || link.type !== 'fk' || link.references !== people) out.push({ path: here('person'), message: `"${one.table}.${one.person}" does not link to the same people` });
    if (one.open !== undefined) {
      const open = index.column(one.table, one.open.column);
      if (open === undefined || open.type !== 'enum') out.push({ path: here('open', 'column'), message: `"${one.table}.${one.open.column}" is not an enum column` });
      else for (const value of one.open.in) if (!(open.enum ?? []).includes(value)) out.push({ path: here('open', 'in'), message: `"${value}" is not a value of "${one.table}.${one.open.column}"` });
    }
    if (one.ended !== undefined && index.column(one.table, one.ended)?.type !== 'timestamptz') out.push({ path: here('ended'), message: `"${one.table}.${one.ended}" is when it ended: a timestamptz column` });
    if (typeof one.until === 'string') {
      if (!DAYS.includes(index.column(one.table, one.until)?.type ?? '')) out.push({ path: here('until'), message: `"${one.table}.${one.until}" is the last day it holds: a date or timestamptz column` });
    } else if (one.until !== undefined) {
      const { via, from, days } = one.until;
      const at = via === undefined ? one.table : index.column(one.table, via)?.type === 'fk' ? index.column(one.table, via)?.references : undefined;
      if (at === undefined || index.table(at) === undefined) out.push({ path: here('until', 'via'), message: `"${one.table}.${String(via)}" is not a link to one of the app's tables` });
      else if (!DAYS.includes(index.column(at, from)?.type ?? '')) out.push({ path: here('until', 'from'), message: `"${at}.${from}" is not a date or timestamptz column` });
      if (typeof days === 'string' && index.column(one.table, days)?.type !== 'int') out.push({ path: here('until', 'days'), message: `"${one.table}.${days}" is not a whole number of days` });
    }
  });
  for (const one of memberships ?? []) {
    const linked = people !== undefined && index.table(one.members)?.columns.some((column) => column.references === people) === true;
    const named = sources.flatMap((source, i) => (source.table === one.members ? [{ source, i }] : []));
    if (linked && named.length === 0) out.push({ path: at(), message: `"${one.members}" is left out: somebody with a running membership would count as having nothing left` });
    for (const { source, i } of named) {
      const { column, values } = one.member.status;
      if (source.open === undefined || source.open.column !== column) {
        out.push({ path: at(i, 'open'), message: `a membership holds somebody while "${one.members}.${column}" says that it runs: name that column` });
        continue;
      }
      const left = RUNNING.map((state) => values[state]).filter((value): value is string => value !== undefined && !source.open!.in.includes(value));
      if (left.length > 0) out.push({ path: at(i, 'open', 'in'), message: `a membership still runs while it is ${left.map((value) => `"${value}"`).join(', ')}: with ${left.length === 1 ? 'that' : 'those'} left out, somebody who is still a member would count as gone` });
    }
  }
  return out;
}
