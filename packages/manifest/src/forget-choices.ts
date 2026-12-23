// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", WITH A CHOICE (`publicAccess[].forget.choices`): what
 * becomes of the things a person made, by the answer they give as they leave.
 *
 *   "forget": { "columns": ["name", "email"], "stamp": "forgotten_at", "copies": true,
 *     "choices": {
 *       "remove": [ { "table": "posts",    "by": "person_id", "empty": ["title", "body", "pictures"], "set": { "state": "taken_back" } },
 *                   { "table": "comments", "by": "person_id", "empty": ["body"], "set": { "state": "taken_back" } } ],
 *       "keep":   [ { "table": "posts",    "by": "person_id", "empty": ["pictures"] },
 *                   { "table": "comments", "by": "person_id" } ] } }
 *
 * The app words the choices; Adminium knows them by their names, and the
 * delete is refused without one: there is no choice it makes for somebody.
 * So that a page cannot offer less than it does, every choice names the same
 * tables: one that leaves a table's rows as they are says so, by naming the
 * table and nothing to do.
 *
 * The rows are the person's by one link (`by`), or their own row (`self`).
 * They are written past the table's own rules: a state is set and no move is
 * judged, no lock holds, and no message goes. So the tables whose rows decide
 * something else — places, bookings, a ledger, money, a member's periods —
 * take no choice.
 */
import { z } from 'zod';

import { refSchema, type ReferenceIssue } from './refs.js';

export const FORGET_CHOICES_MOST = 4;
/** The most tables one choice says something about. */
export const FORGET_CHOICE_TABLES_MOST = 12;

const choiceTableSchema = z
  .object({
    table: refSchema,
    /** The link that says whose a row is. */
    by: refSchema.optional(),
    /** The person's own row, in place of `by`. */
    self: z.literal(true).optional(),
    /** Columns emptied; a file column lets go of its files, which are deleted. */
    empty: z.array(refSchema).min(1).max(16).optional(),
    /** Columns set to a value: one of an enum's, or a yes or a no. */
    set: z.record(refSchema, z.union([z.string().max(64), z.boolean()])).refine((set) => Object.keys(set).length >= 1 && Object.keys(set).length <= 8, { message: 'set names one to eight columns' }).optional(),
    /** The link itself is emptied too: nothing says any more that the row was theirs. */
    unlink: z.literal(true).optional(),
  })
  .strict();

export type ForgetChoiceTable = z.infer<typeof choiceTableSchema>;

/** A choice's name, as the page sends it. */
const CHOICE_NAME = /^[a-z][a-z0-9_-]{0,31}$/;

export const forgetChoicesSchema = z
  .record(z.string().regex(CHOICE_NAME, 'a choice is named in small letters, digits, - and _'), z.array(choiceTableSchema).min(1).max(FORGET_CHOICE_TABLES_MOST))
  .refine((choices) => Object.keys(choices).length >= 2 && Object.keys(choices).length <= FORGET_CHOICES_MOST, { message: `a person chooses between two and ${String(FORGET_CHOICES_MOST)} answers` });

interface Column {
  ref: string;
  type: string;
  role?: string | undefined;
  nullable?: boolean | undefined;
  references?: string | undefined;
  enum?: readonly string[] | undefined;
  unique?: boolean | undefined;
}
interface Table {
  ref: string;
  columns: readonly Column[];
  states?: { column: string } | undefined;
  keep?: unknown;
}
interface Entry {
  table: string;
  forget?: { columns: readonly string[]; stamp?: string | undefined; choices?: Readonly<Record<string, readonly ForgetChoiceTable[]>> | undefined } | undefined;
}

/** The words of a table whose rows count somewhere else, and what they are called in a refusal. */
const COUNTED: readonly (readonly [word: string, what: string])[] = [
  ['capacity', 'places others can take'],
  ['booking', 'bookings'],
  ['occupies', 'what a booking holds'],
  ['book', 'bookings'],
  ['timetable', 'a timetable'],
  ['leave', 'leave'],
  ['desk', 'a desk\'s own rows'],
  ['connectedAccounts', 'accounts'],
  ['postings', 'postings'],
  ['holders', 'value somebody holds'],
  ['special', 'what the law protects most, which goes with the person in any case'],
];

/** What the choices ask of the app's tables, each in a sentence. `taken`: tables Adminium writes itself (members, periods, payments, messages), by what they hold. */
export function forgetChoicesIssues(
  m: { requiredSchema: { tables: readonly Table[] }; publicAccess?: readonly Entry[] | undefined },
  decided: (table: string) => ReadonlySet<string>,
  taken: ReadonlyMap<string, string>,
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const tables = new Map(m.requiredSchema.tables.map((table) => [table.ref, table]));
  (m.publicAccess ?? []).forEach((entry, e) => {
    const choices = entry.forget?.choices;
    if (choices === undefined) return;
    const said = (step: ForgetChoiceTable): string => `${step.table}.${step.by ?? ''}`;
    const all = new Map<string, ForgetChoiceTable>();
    for (const steps of Object.values(choices)) for (const step of steps) all.set(said(step), step);
    for (const [name, steps] of Object.entries(choices)) {
      const at = (...rest: (string | number)[]) => ['publicAccess', e, 'forget', 'choices', name, ...rest];
      const seen = new Set<string>();
      steps.forEach((step, s) => {
        const here = (...rest: (string | number)[]) => at(s, ...rest);
        const say = (message: string, ...rest: (string | number)[]) => out.push({ path: here(...rest), message });
        if (seen.has(said(step))) say(`"${step.table}" is named twice by the same link`);
        seen.add(said(step));
        const table = tables.get(step.table);
        if (table === undefined) return void say(`"${step.table}" is not a table of this app`, 'table');
        const words = table as unknown as Record<string, unknown>;
        if (table.keep !== undefined) say(`the law keeps the rows of "${step.table}", so no choice changes them`, 'table');
        const counted = COUNTED.find(([word]) => words[word] !== undefined);
        const what = counted?.[1] ?? taken.get(step.table);
        if (what !== undefined) say(`"${step.table}" keeps ${what}: a choice cannot change its rows`, 'table');
        if ((step.by === undefined) === (step.self === undefined)) say('a choice finds the rows by a link to the person (by), or is about their own row (self)');
        const column = (ref: string) => table.columns.find((one) => one.ref === ref);
        const link = step.by === undefined ? undefined : column(step.by);
        if (step.self === true && step.table !== entry.table) say(`the person's own row is one of "${entry.table}"`, 'table');
        if (step.by !== undefined && (link?.type !== 'fk' || link.references !== entry.table)) say(`"${step.table}.${step.by}" does not point at a row of "${entry.table}", the person who leaves`, 'by');
        if (step.unlink === true && (link === undefined || link.nullable !== true)) say(link === undefined ? 'only a row found by a link lets go of it' : `"${step.table}.${step.by!}" may not be empty, so the link cannot go`, 'unlink');
        const theirs = decided(step.table);
        for (const ref of step.empty ?? []) {
          const found = column(ref);
          if (found === undefined) say(`"${step.table}" has no column "${ref}"`, 'empty');
          else if (found.role === 'pk' || found.type === 'fk') say(`"${step.table}.${ref}" is a key or a link: unlink lets go of the link to the person`, 'empty');
          else if (theirs.has(ref) || table.states?.column === ref) say(`"${step.table}.${ref}" is decided by Adminium, so it is not emptied`, 'empty');
          else if (found.nullable !== true && !['text', 'json', 'bool'].includes(found.type)) say(`"${step.table}.${ref}" may not be empty`, 'empty');
          else if (step.self === true && (entry.forget!.columns.includes(ref) || entry.forget!.stamp === ref)) say(`"${ref}" is one of the columns every choice empties or stamps`, 'empty');
        }
        for (const [ref, value] of Object.entries(step.set ?? {})) {
          const found = column(ref);
          if (found === undefined) say(`"${step.table}" has no column "${ref}"`, 'set', ref);
          else if (step.empty?.includes(ref) === true) say(`"${step.table}.${ref}" is emptied and set at once`, 'set', ref);
          else if (theirs.has(ref) && table.states?.column !== ref) say(`"${step.table}.${ref}" is decided by Adminium, so it is not set`, 'set', ref);
          else if (step.self === true && (entry.forget!.columns.includes(ref) || entry.forget!.stamp === ref)) say(`"${ref}" is one of the columns every choice empties or stamps`, 'set', ref);
          else if (found.type === 'bool' ? typeof value !== 'boolean' : found.type !== 'enum' || typeof value !== 'string' || found.enum?.includes(value) !== true) {
            say(found.type === 'bool' ? `"${step.table}.${ref}" is a yes or a no: set it to true or false` : found.type === 'enum' ? `${JSON.stringify(value)} is not a value of "${step.table}.${ref}"` : `"${step.table}.${ref}" is neither a choice nor a yes or a no, so nothing is set in it`, 'set', ref);
          }
        }
      });
      for (const [key, step] of all) {
        if (!seen.has(key)) out.push({ path: at(), message: `another choice says what becomes of "${step.table}"${step.by === undefined ? '' : ` (by "${step.by}")`}, and "${name}" does not: name it here too, with nothing to do where its rows stay as they are` });
      }
    }
  });
  return out;
}
