// SPDX-License-Identifier: MIT
/**
 * A PASS READ AT THE DOOR: an app's own `lookUp`.
 *
 * ```json
 * "lookUp": {
 *   "table": "bookings", "code": "pass_code",
 *   "person": { "column": "person_id", "name": "name", "email": "email" },
 *   "starts": "starts_at", "ends": "ends_at",
 *   "opens": { "minutes": 60, "setting": { "table": "settings", "column": "pass_minutes" } },
 *   "place": { "column": "location_id", "name": "name" },
 *   "state": { "column": "state", "good": ["booked"], "in": "attended", "at": "came_at" },
 *   "show": ["title", "spot_id"],
 *   "signed": { "table": "rule_signatures", "person": "person_id", "of": "rules_id", "where": [{ "column": "state", "in": ["current"] }] },
 *   "screen": { "key": "kiosk", "show": ["title"], "set": { "came_by": "kiosk" }, "signs": { "name": "typed_name", "set": { "where": "kiosk" } } }
 * }
 * ```
 *
 * Each row (a booking, a ticket) holds a random code only its person is given.
 * At the door the code is read, and Adminium answers whether whoever holds it
 * may come in now, or why not: an unknown code, another place, too early, over,
 * in already. The code itself is in no answer, and no member of staff reads it:
 * a list of codes is a drawer full of keys.
 *
 * Three doors read it. STAFF look one up with their own rights on the table. A
 * SCREEN anyone walks up to (a tablet by the door) lets people in through its
 * own staff-bound key, at the place its staff member belongs to and no other;
 * it greets by a first name and names nobody it turns away. And the PERSON, or
 * a guardian of theirs, is given the code of their own row, near its time.
 */
import { z } from 'zod';

import { refSchema, scalarSchema, settingRefSchema, valueFits, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** The shortest code a pass may have: 16 letters of 32, which is 80 bits. */
export const PASS_CODE_LENGTH = 16;
/** How long before its start a pass may open at most: a day. */
export const PASS_OPENS_MAX = 1440;

export const appLookUpSchema = z
  .object({
    /** The rows a pass is of, and the column holding its code. */
    table: refSchema,
    code: refSchema,
    /** Whose it is: a link to the people who sign in; their name, and the address a person may type instead of a code. */
    person: z.object({ column: refSchema, name: refSchema.optional(), email: refSchema.optional() }).strict(),
    starts: refSchema,
    ends: refSchema,
    /** Good from so many minutes before the start, to the end. A setting may say another number. */
    opens: z.object({ minutes: z.number().int().min(0).max(PASS_OPENS_MAX), setting: settingRefSchema.optional() }).strict(),
    /** Good only there: a link of the row, and the column of that table that names the place. */
    place: z.object({ column: refSchema, name: refSchema }).strict().optional(),
    /** The states a pass is good in, the one letting somebody in moves to, and the moment that says when. */
    state: z.object({ column: refSchema, good: z.array(z.string().min(1).max(64)).min(1).max(8), in: z.string().min(1).max(64), at: refSchema.optional() }).strict(),
    /** What an answer shows of the row. */
    show: z.array(refSchema).max(16).optional(),
    /** A text everybody agrees to once (house rules): the answer says whether this person has. */
    signed: z.object({ table: refSchema, person: refSchema, of: refSchema, where: z.array(z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(16) }).strict()).min(1).max(2) }).strict().optional(),
    /** The screen by the door: its staff-bound key, what it shows, the values it writes on the row, whether an address may be typed there, and where a text agreed to on it is kept (`signs`: the column of the typed name). */
    screen: z.object({ key: z.string().min(1).max(40), show: z.array(refSchema).max(8).optional(), set: z.record(refSchema, scalarSchema).optional(), address: z.literal(true).optional(), signs: z.object({ name: refSchema, set: z.record(refSchema, scalarSchema).optional() }).strict().optional() }).strict().optional(),
  })
  .strict();
export type AppLookUp = z.infer<typeof appLookUpSchema>;

type Column = ColumnShape & { rules?: Readonly<Record<string, unknown>> | undefined };

export interface AppLookUpContext {
  index: TableIndex;
  /** The tables that say whose their rows are. */
  belongs: ReadonlySet<string>;
  /** Why a column of a table is kept from staff (a secret, a code nobody reads), or null. */
  keptFromStaff: (table: string, column: string) => string | null;
  publicKeys?: Readonly<Record<string, { requiresStaff?: { role: string } | undefined }>> | undefined;
  publicAccess: readonly { key?: string | undefined; table: string; claim?: unknown; guardians?: unknown; unlockBy?: unknown; writable?: readonly string[] | undefined; select?: readonly string[] | undefined }[];
}

const MOMENTS = ['timestamptz', 'timestamp', 'datetime'];

/** Everything wrong with an app's look-up. */
export function appLookUpIssues(lookUp: AppLookUp | undefined, ctx: AppLookUpContext): ReferenceIssue[] {
  if (lookUp === undefined) return [];
  const { index } = ctx;
  const out: ReferenceIssue[] = [];
  const at = (...rest: (string | number)[]) => ['lookUp', ...rest];
  const issue = (path: (string | number)[], message: string) => void out.push({ path: at(...path), message });
  if (index.table(lookUp.table) === undefined) {
    issue(['table'], `"${lookUp.table}" is not a table of the app`);
    return out;
  }
  const column = (table: string, ref: string, path: (string | number)[], ok: (c: Column) => boolean, what: string): Column | undefined => {
    const found = index.column(table, ref) as Column | undefined;
    if (found === undefined) issue(path, `"${table}.${ref}" is not a column`);
    else if (!ok(found)) issue(path, `"${table}.${ref}" is not ${what}`);
    return found;
  };
  const code = column(lookUp.table, lookUp.code, ['code'], (c) => c.type === 'text', 'a text');
  if (code !== undefined) {
    const rule = code.rules?.['code'] as { length?: number; hiddenFromStaff?: unknown } | undefined;
    if (rule === undefined || (rule.length ?? 0) < PASS_CODE_LENGTH || rule.hiddenFromStaff !== true || code.rules?.['secret'] !== true) {
      issue(['code'], `"${lookUp.table}.${lookUp.code}" opens a door: a code Adminium makes, of ${String(PASS_CODE_LENGTH)} characters or more, that staff never see and no answer carries (rules.code with hiddenFromStaff, and rules.secret)`);
    }
  }
  const person = column(lookUp.table, lookUp.person.column, ['person', 'column'], (c) => c.type === 'fk', 'a link to the people who sign in');
  const people = person?.references;
  const signsIn = ctx.publicAccess.find((entry) => (entry.key ?? 'customer') === 'customer' && entry.claim !== undefined);
  if (people !== undefined) {
    if (signsIn?.table !== people) issue(['person', 'column'], `"${lookUp.table}.${lookUp.person.column}" links to "${people}", and it is not where people sign in: nobody could be given their pass`);
    if (lookUp.person.name !== undefined) column(people, lookUp.person.name, ['person', 'name'], (c) => c.type === 'text', 'a text');
    if (lookUp.person.email !== undefined) column(people, lookUp.person.email, ['person', 'email'], (c) => c.rules?.['normalize'] === 'email' || (signsIn?.claim as { email?: unknown } | undefined)?.email === lookUp.person.email, 'compared as an address: give it normalize "email"');
  }
  for (const name of ['starts', 'ends'] as const) column(lookUp.table, lookUp[name], [name], (c) => MOMENTS.includes(c.type), 'a moment');
  if (lookUp.opens.setting !== undefined) column(lookUp.opens.setting.table, lookUp.opens.setting.column, ['opens', 'setting'], (c) => c.type === 'int', 'a whole number');
  if (lookUp.place !== undefined) {
    const place = column(lookUp.table, lookUp.place.column, ['place', 'column'], (c) => c.type === 'fk', 'a link to where it is');
    if (place?.references !== undefined) column(place.references, lookUp.place.name, ['place', 'name'], (c) => c.type === 'text', 'a text');
  }
  const { state } = lookUp;
  const states = column(lookUp.table, state.column, ['state', 'column'], (c) => c.type === 'enum', 'a choice of states');
  for (const value of [...state.good, state.in]) if (states?.type === 'enum' && !(states.enum ?? []).includes(value)) issue(['state'], `"${value}" is not one of "${state.column}"'s values`);
  if (state.good.includes(state.in)) issue(['state', 'good'], `somebody in already ("${state.in}") comes in once: it is no state a pass is good in`);
  if (state.at !== undefined) column(lookUp.table, state.at, ['state', 'at'], (c) => MOMENTS.includes(c.type), 'a moment');
  const shown = (refs: readonly string[] | undefined, path: (string | number)[]) =>
    (refs ?? []).forEach((ref, i) => {
      const found = column(lookUp.table, ref, [...path, i], () => true, '');
      const kept = found === undefined ? null : ctx.keptFromStaff(lookUp.table, ref);
      if (kept !== null) issue([...path, i], `"${lookUp.table}.${ref}" is ${kept}: no answer shows it`);
    });
  shown(lookUp.show, ['show']);
  if (lookUp.signed !== undefined) {
    const { signed } = lookUp;
    column(signed.table, signed.person, ['signed', 'person'], (c) => c.type === 'fk' && (people === undefined || c.references === people), `a link to "${people ?? 'the people'}"`);
    const of = column(signed.table, signed.of, ['signed', 'of'], (c) => c.type === 'fk', 'a link to the text');
    signed.where.forEach((one, i) => {
      const found = of?.references === undefined ? undefined : column(of.references, one.column, ['signed', 'where', i], () => true, '');
      if (found !== undefined) for (const value of one.in) if (!valueFits(found, value)) issue(['signed', 'where', i], `${JSON.stringify(value)} is not a value "${one.column}" takes`);
    });
  }
  const { screen } = lookUp;
  if (screen !== undefined) {
    if (ctx.publicKeys?.[screen.key]?.requiresStaff === undefined) issue(['screen', 'key'], `"${screen.key}" is not a key a staff member signs in (publicKeys.${screen.key}.requiresStaff)`);
    // Whose rows they are is what holds a screen to its own place: without it, every screen would let people in everywhere.
    if (!ctx.belongs.has(lookUp.table)) issue(['screen'], `a screen lets people in at the place its staff member belongs to: say whose rows "${lookUp.table}" are (belongs)`);
    shown(screen.show, ['screen', 'show']);
    for (const [ref, value] of Object.entries(screen.set ?? {})) {
      const found = column(lookUp.table, ref, ['screen', 'set', ref], (c) => c.role !== 'pk' && c.type !== 'fk', 'a column of its own');
      if (ref === state.column || ref === lookUp.code || ref === state.at) issue(['screen', 'set', ref], `"${lookUp.table}.${ref}" is Adminium's to write here`);
      else if (found !== undefined && !valueFits(found, value)) issue(['screen', 'set', ref], `${JSON.stringify(value)} is not a value "${lookUp.table}.${ref}" takes`);
    }
    if (screen.signs !== undefined) {
      if (lookUp.signed === undefined) issue(['screen', 'signs'], 'what is agreed to is said by `signed`: name it');
      else {
        const { table } = lookUp.signed;
        column(table, screen.signs.name, ['screen', 'signs', 'name'], (c) => c.type === 'text', 'a text');
        for (const [ref, value] of Object.entries(screen.signs.set ?? {})) {
          const found = column(table, ref, ['screen', 'signs', 'set', ref], (c) => c.role !== 'pk' && c.type !== 'fk', 'a column of its own');
          if (found !== undefined && !valueFits(found, value)) issue(['screen', 'signs', 'set', ref], `${JSON.stringify(value)} is not a value "${table}.${ref}" takes`);
        }
      }
    }
    if (screen.address === true && lookUp.person.email === undefined) issue(['screen', 'address'], 'a typed address is looked for in `person.email`: name it');
  }
  // The code opens a door, never an account: no public entry finds a row or a person by it, shows it or takes it.
  ctx.publicAccess.forEach((entry, i) => {
    const names = (word: unknown): boolean => JSON.stringify(word ?? null).includes(JSON.stringify(lookUp.code));
    if (entry.table === lookUp.table && (names(entry.claim) || (entry.writable ?? []).includes(lookUp.code) || (entry.select ?? []).includes(lookUp.code))) {
      out.push({ path: ['publicAccess', i], message: `"${lookUp.table}.${lookUp.code}" is a pass: no entry shows it, takes it or signs anybody in by it. Its person is given it by Adminium` });
    }
    const unlock = entry.unlockBy as { table?: unknown } | undefined;
    if (unlock !== undefined && names(unlock) && (unlock.table === lookUp.table || (unlock.table === undefined && entry.table === lookUp.table))) {
      out.push({ path: ['publicAccess', i, 'unlockBy'], message: `"${lookUp.table}.${lookUp.code}" is a pass: it unlocks no rows` });
    }
  });
  return out;
}
