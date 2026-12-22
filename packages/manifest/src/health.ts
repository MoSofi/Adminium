// SPDX-License-Identifier: MIT
/**
 * HEALTH — HEALTH QUESTIONS A PERSON MAY ANSWER ABOUT THEMSELF, and who of
 * the staff may read the answers, for how long.
 *
 * The questions are a form of the kind `health` in a forms add-on; the answers
 * are kept there, in a special table of their own (`addOn.forms.health`). This
 * word, on the app, says whose they are and when they go:
 *
 * ```json
 * "health": {
 *   "addOn": "forms",
 *   "consents": {
 *     "table": "health_consents", "person": "person_id", "answer": "answer_id",
 *     "version": "consent_version", "givenBy": "given_by_id", "confirmedAt": "confirmed_at"
 *   },
 *   "age": { "born": "born_on", "own": { "table": "settings", "column": "consent_age" }, "alone": 18 },
 *   "kept": {
 *     "by": [
 *       { "table": "memberships", "person": "person_id", "open": { "column": "status", "in": ["active", "paused"] }, "ended": "ended_at" },
 *       { "table": "order_lines", "person": "person_id", "until": { "via": "order_id", "from": "paid_at", "days": "valid_days" } },
 *       { "table": "bookings", "person": "person_id", "until": "starts_at", "open": { "column": "state", "in": ["booked", "attended"] } }
 *     ],
 *     "days": 30, "months": 12
 *   }
 * }
 * ```
 *
 * `consents` is one of the app's tables, `special`, one row a person: Adminium
 * alone makes it, in the same write as the answers, and takes it away with
 * them. It is what the app's own rows reach a person's answers through: a
 * staff role reads `consents` by its own rows and the answers through `host`.
 *
 * WHO ANSWERS. The person, signed in with a proved mailbox. Under `own` years
 * their guardian alone, through a guardian link that is active now; from `own`
 * to `alone` both, and until the second has agreed nobody on the staff reads
 * them; from `alone` the person alone.
 *
 * WHEN THEY GO. At once when the consent is withdrawn. `days` after the last
 * row of `kept.by` that held them ended (with none, `days` after they were
 * given). `months` after they were last confirmed; a month before that the
 * person, or a child's guardians, are asked once by e-mail whether they are
 * still right. And with the person.
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file, so
 * that file may import this one.
 */
import { z } from 'zod';

import { refSchema, settingRefSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { returnToSchema } from './saved-parts.js';
import type { Special } from './special.js';

/** The longest health answers are kept with nothing said again, and after the last thing that held them. */
export const HEALTH_MONTHS_MAX = 12;
export const HEALTH_DAYS_MAX = 90;
/** From this age, everywhere, nobody else has a say. */
export const HEALTH_ALONE_MAX = 21;

const keptBySchema = z
  .object({
    table: refSchema,
    /** Its link to the person. */
    person: refSchema,
    /** The row holds the answers while its column is one of these (with `until`: only such a row does, up to its day)… */
    open: z.object({ column: refSchema, in: z.array(z.string().min(1).max(64)).min(1).max(16) }).strict().optional(),
    /** …and ended at this moment, once it is not. */
    ended: refSchema.optional(),
    /** Or: the row holds them up to and including this day, or the day of this moment; or so many days on from a moment of its own or of the row `via` links to. */
    until: z.union([refSchema, z.object({ via: refSchema.optional(), from: refSchema, days: z.union([refSchema, z.number().int().min(0).max(3650)]) }).strict()]).optional(),
  })
  .strict()
  .refine((one) => (one.until === undefined) !== (one.ended === undefined), { message: 'a row holds the answers while a column says so ("open", with "ended"), or up to a day ("until")' })
  .refine((one) => one.ended === undefined || one.open !== undefined, { message: '"ended" is when a row stopped holding them: say while it does ("open")' });

export const healthSchema = z
  .object({
    /** The forms add-on that asks and keeps the answers. */
    addOn: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an add-on key'),
    consents: z.object({ table: refSchema, person: refSchema, answer: refSchema, version: refSchema, givenBy: refSchema, confirmedAt: refSchema }).strict(),
    /** Where on the app's customer side a person looks at their answers: a mail that asks whether they are still right leads there. Its first page when left out. The address is in the mail, so it may not say what it is about. */
    page: returnToSchema.optional(),
    age: z.object({ born: refSchema, own: z.union([z.number().int().min(0).max(18), settingRefSchema]), alone: z.number().int().min(13).max(HEALTH_ALONE_MAX) }).strict(),
    kept: z.object({ by: z.array(keptBySchema).min(1).max(8), days: z.number().int().min(1).max(HEALTH_DAYS_MAX), months: z.number().int().min(1).max(HEALTH_MONTHS_MAX) }).strict(),
  })
  .strict();
export type Health = z.infer<typeof healthSchema>;

/** What a day is read from. */
const DAYS: readonly string[] = ['date', 'timestamptz'];

interface HealthManifest {
  kind?: string | undefined;
  health?: Health | undefined;
  addOns?: { requires?: readonly { key: string }[] | undefined; suggests?: readonly { key: string }[] | undefined } | undefined;
}
type HealthColumn = ColumnShape & { unique?: boolean | undefined; default?: unknown; rules?: { addOnLink?: { addOn: string } | undefined } | undefined };

/** Everything wrong with an app's `health`, against its own tables. */
export function healthIssues(m: HealthManifest, index: TableIndex): ReferenceIssue[] {
  const health = m.health;
  if (health === undefined) return [];
  const out: ReferenceIssue[] = [];
  const at = (...rest: (string | number)[]): (string | number)[] => ['health', ...rest];
  if (![...(m.addOns?.requires ?? []), ...(m.addOns?.suggests ?? [])].some((need) => need.key === health.addOn)) {
    out.push({ path: at('addOn'), message: `"${health.addOn}" is not an add-on this manifest names: add it to addOns.requires or addOns.suggests` });
  }
  if (health.page !== undefined && /health/i.test(health.page)) out.push({ path: at('page'), message: `"${health.page}" is in the mail that asks whether the answers are still right, for anybody who sees it: use an address that does not say it is about health, such as "/me"` });
  const { consents } = health;
  const table = index.table(consents.table) as { columns: readonly HealthColumn[]; special?: Special } | undefined;
  if (table === undefined) {
    out.push({ path: at('consents', 'table'), message: `"${consents.table}" is not a table of this app` });
    return out;
  }
  if (table.special?.subject !== consents.person) out.push({ path: at('consents', 'table'), message: `"${consents.table}" says who answered health questions: make it special, its subject "${consents.person}"` });
  if (table.special?.proof !== undefined) out.push({ path: at('consents', 'table'), message: `"${consents.table}" holds proofs: health consents are a table of their own` });
  const column = (key: Exclude<keyof typeof consents, 'table'>): HealthColumn | undefined => {
    const found = table.columns.find((one) => one.ref === consents[key]);
    if (found === undefined) out.push({ path: at('consents', key), message: `"${consents.table}" has no column "${consents[key]}"` });
    return found;
  };
  const person = column('person');
  if (person !== undefined && (person.type !== 'fk' || person.references === undefined)) out.push({ path: at('consents', 'person'), message: `"${consents.table}.${person.ref}" is not a link to the app's people` });
  if (person !== undefined && person.unique !== true) out.push({ path: at('consents', 'person'), message: `one row a person: make "${consents.table}.${person.ref}" unique` });
  const people = person?.references;
  const answer = column('answer');
  if (answer !== undefined && answer.rules?.addOnLink?.addOn !== health.addOn) out.push({ path: at('consents', 'answer'), message: `"${consents.table}.${answer.ref}" is the link to the answers: rules.addOnLink into "${health.addOn}"` });
  const version = column('version');
  if (version !== undefined && version.type !== 'int') out.push({ path: at('consents', 'version'), message: `"${consents.table}.${version.ref}" is which wording was agreed to: an int column` });
  const givenBy = column('givenBy');
  if (givenBy !== undefined && (givenBy.type !== 'fk' || givenBy.references !== people || givenBy.nullable !== true)) out.push({ path: at('consents', 'givenBy'), message: `"${consents.table}.${givenBy.ref}" is the guardian who answered for them: a nullable link to the same people` });
  const confirmed = column('confirmedAt');
  if (confirmed !== undefined && confirmed.type !== 'timestamptz') out.push({ path: at('consents', 'confirmedAt'), message: `"${consents.table}.${confirmed.ref}" is when the answers were last confirmed: a timestamptz column` });
  const named = new Set<string>(Object.entries(consents).flatMap(([key, ref]) => (key === 'table' ? [] : [ref])));
  for (const one of table.columns) {
    if (named.has(one.ref) || one.role === 'pk' || one.nullable === true || one.default !== undefined) continue;
    out.push({ path: at('consents', 'table'), message: `Adminium alone makes the rows of "${consents.table}", and never fills "${one.ref}": make it nullable or give it a default` });
  }

  if (people !== undefined) {
    const born = index.column(people, health.age.born);
    if (born === undefined || born.type !== 'date') out.push({ path: at('age', 'born'), message: `"${people}.${health.age.born}" is not a date column: how old somebody is says who may answer for them` });
  }
  if (typeof health.age.own !== 'number') {
    const own = index.column(health.age.own.table, health.age.own.column);
    if (own === undefined || own.type !== 'int') out.push({ path: at('age', 'own'), message: `"${health.age.own.table}.${health.age.own.column}" is not a whole-number setting` });
  } else if (health.age.own > health.age.alone) out.push({ path: at('age', 'own'), message: 'the age from which a person has a say is not above the one from which they decide alone' });

  health.kept.by.forEach((one, i) => {
    const here = (...rest: (string | number)[]): (string | number)[] => at('kept', 'by', i, ...rest);
    if (index.table(one.table) === undefined) {
      out.push({ path: here('table'), message: `"${one.table}" is not a table of this app` });
      return;
    }
    if ((index.table(one.table) as { special?: unknown }).special !== undefined) out.push({ path: here('table'), message: `"${one.table}" is special itself: what holds the answers is a membership, a pack or a booking` });
    const link = index.column(one.table, one.person);
    if (link === undefined || link.type !== 'fk' || link.references !== people) out.push({ path: here('person'), message: `"${one.table}.${one.person}" does not link to the people who answer` });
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
  return out;
}
