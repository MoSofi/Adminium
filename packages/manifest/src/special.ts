// SPDX-License-Identifier: MIT
/**
 * SPECIAL — A TABLE OF WHAT THE LAW PROTECTS MOST (health, belief, a doctor's
 * note): its rows leave the database through one narrow, logged read and by
 * nothing else.
 *
 * ```json
 * "special": { "subject": "person_id" }
 * ```
 *
 * `subject` is the column naming whose record a row is. The word brings the
 * read log and named access with it (`readLog`, `access`: an author gives
 * neither beside it) and closes what those leave open:
 *
 *  - it is read one row, or one page of rows, at a time, by a signed-in person
 *    a role lets reach the row as THEIR own, or by the owner. Every open is
 *    written down first: who, whose, when. Never what it said;
 *  - it is in no export, search, widget, board, summary, saved view, rule,
 *    mail, bell, document, report, assistant answer, API key's read, public
 *    entry, hook, live frame, saved app or sample;
 *  - nobody writes it by hand: Adminium alone does, through the doors made for
 *    it. A change leaves one audit line that says that it happened, never a
 *    value;
 *  - deleted is deleted: no undo, no removed-row history, and its files are
 *    taken out of the store, never moved to the bin.
 *
 * So whatever would read it for somebody else is refused in the manifest, and
 * the refusals here are written the other way round from everywhere else: they
 * list what a special table MAY say, so a word added to Adminium later is
 * refused on one until somebody has thought about it.
 *
 * `proof`: the table holds one file for one row of another of the app's
 * tables, given by the person that row names, while it is open:
 *
 * ```json
 * "special": {
 *   "subject": "person_id",
 *   "proof": {
 *     "file": "file", "for": "request_id", "person": ["payer_id", "person_id"],
 *     "open": { "column": "state", "in": ["open"] }, "from": "created_at", "days": 30
 *   }
 * }
 * ```
 *
 * `for` is this table's own link; `person`, `open` and `from` are columns of
 * the row it points at. The person is the first of `person` that names
 * somebody. The file and its row are deleted the moment the row is no longer
 * open; after `days` from `from` none is taken any more.
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file, so
 * that file may import this one.
 */
import { z } from 'zod';

import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { grantsOf, opensListing, type ListingStates, type ListingWhile, type RoleShape } from './roles.js';

/** The Adminium release that first keeps a special table, and a health form's answers in one. */
export const SPECIAL_FLOOR = '0.4.9';

/** The longest a proof may be handed in after its row was made, in days. */
export const PROOF_DAYS_MAX = 90;

export const specialProofSchema = z
  .object({
    /** The file column of this table (`rules.file`). */
    file: refSchema,
    /** This table's link to the row the file is for: one file a row. */
    for: refSchema,
    /** The columns of that row naming who may give it: the first that names somebody. */
    person: z.union([refSchema, z.array(refSchema).min(1).max(3)]),
    /** The column of that row, and its values, while a file is taken and kept. */
    open: z.object({ column: refSchema, in: z.array(z.string().min(1).max(64)).min(1).max(8) }).strict(),
    /** When that row was made: a moment. */
    from: refSchema,
    /** For how many days from then a file is taken. */
    days: z.number().int().min(1).max(PROOF_DAYS_MAX),
  })
  .strict();
export type SpecialProof = z.infer<typeof specialProofSchema>;

export const specialSchema = z
  .object({
    /** The column naming whose record a row is: what the read log says beside who opened it. */
    subject: refSchema,
    proof: specialProofSchema.optional(),
  })
  .strict();
export type Special = z.infer<typeof specialSchema>;

/** The columns of the `for` row that may name who gives a proof, in order. */
export const proofPersons = (proof: Pick<SpecialProof, 'person'>): readonly string[] => (typeof proof.person === 'string' ? [proof.person] : proof.person);

/** The words a special table may carry: every other is refused, a later one too until it is listed here. */
const TABLE_WORDS: ReadonlySet<string> = new Set(['ref', 'label', 'labelPlural', 'columns', 'unique', 'indexes', 'module', 'belongs', 'appGrants', 'special']);
/** The rules a column of one may carry. */
const COLUMN_RULES: ReadonlySet<string> = new Set(['addOnLink', 'personal', 'file', 'staff']);
/** What a role may be given of one. */
const ACTIONS: ReadonlySet<string> = new Set(['read', 'read_pii', 'delete']);

interface SpecialTable {
  ref: string;
  special?: Special | undefined;
  belongs?: readonly unknown[] | undefined;
  unique?: readonly (readonly string[])[] | undefined;
  appGrants?: { actions: readonly string[] } | undefined;
  columns: readonly (ColumnShape & { unique?: boolean | undefined; rules?: unknown })[];
}

interface SpecialRole {
  key: string;
  permissions?: readonly string[] | undefined;
  limits?: Readonly<Record<string, { rows?: { read?: unknown; delete?: unknown } | undefined } | undefined>> | undefined;
}

const reachesOf = (written: unknown): readonly { reach?: unknown }[] => (written === undefined ? [] : Array.isArray(written) ? (written as { reach?: unknown }[]) : [written as { reach?: unknown }]);

/** Everything wrong with the special tables of a manifest, and with everything else in it that names one. */
export function specialIssues(document: Readonly<Record<string, unknown>>, tables: readonly SpecialTable[], roles: readonly SpecialRole[], index: TableIndex): ReferenceIssue[] {
  const special = new Set(tables.filter((table) => table.special !== undefined).map((table) => table.ref));
  if (special.size === 0) return [];
  const out: ReferenceIssue[] = [];
  const why = (ref: string): string => `"${ref}" is special: its rows are read one at a time by the people a role lets reach them, and by nothing else`;

  tables.forEach((table, t) => {
    const at = (...rest: (string | number)[]): (string | number)[] => ['requiredSchema', 'tables', t, ...rest];
    if (table.special === undefined) {
      // Any other table: nothing of it points at one, reads one or is worked out from one.
      table.columns.forEach((column, c) => {
        if (column.references !== undefined && special.has(column.references)) out.push({ path: at('columns', c, 'references'), message: `${why(column.references)}: no other table links to it, or the link would show what is there` });
      });
      for (const [key, value] of Object.entries(table)) {
        if (key === 'ref' || key === 'columns') continue;
        for (const path of namesOne(value, special)) out.push({ path: at(key, ...path.path), message: `${why(path.ref)}, so "${key}" of "${table.ref}" does not name it` });
      }
      table.columns.forEach((column, c) => {
        for (const path of namesOne(column.rules, special)) out.push({ path: at('columns', c, 'rules', ...path.path), message: `${why(path.ref)}, so no value of "${table.ref}" is taken or counted from it` });
      });
      return;
    }

    for (const key of Object.keys(table)) {
      if (TABLE_WORDS.has(key) || (table as unknown as Record<string, unknown>)[key] === undefined) continue;
      const said =
        key === 'readLog' || key === 'access' || key === 'private'
          ? `"special" brings the read log and named access with it: leave "${key}" out`
          : `${why(table.ref)}: it takes no "${key}"`;
      out.push({ path: at(key), message: said });
    }
    if (index.column(table.ref, table.special.subject) === undefined) out.push({ path: at('special', 'subject'), message: `"${table.special.subject}" is not a column of "${table.ref}": it names whose record a row is` });
    table.columns.forEach((column, c) => {
      for (const key of Object.keys((column.rules ?? {}) as Record<string, unknown>)) {
        if (!COLUMN_RULES.has(key)) out.push({ path: at('columns', c, 'rules', key), message: `a special table is written by Adminium's own doors alone: "${table.ref}.${column.ref}" takes no "${key}"` });
      }
    });
    (table.belongs ?? []).forEach((way, w) => {
      // Followed through another table's own ways, the reach would grow whenever that table's does.
      const loose = typeof way === 'object' && way !== null && ('via' in way || (way as { through?: { via?: unknown } }).through?.via !== undefined);
      if (loose) {
        out.push({
          path: at('belongs', w),
          message: `whoever reads a special row is named outright: a staff column, or a listing's own staff column ("through" with "user"). By "via" it would be everybody the other row is ever given to`,
        });
      }
    });
    if (table.appGrants !== undefined && table.appGrants.actions.some((action) => action !== 'read')) {
      out.push({ path: at('appGrants', 'actions'), message: `${why(table.ref)}: an app's role may only read it` });
    }
    if (table.special.proof !== undefined) out.push(...proofIssues(table, table.special.proof, index, special, (...rest) => at('special', 'proof', ...rest)));
  });

  // The rest of the manifest: whatever block names one is refused, whichever block it is.
  for (const [block, value] of Object.entries(document)) {
    if (BLOCKS_JUDGED.has(block)) continue;
    // The one place of an add-on's own block that may: which of its tables keeps the health answers.
    const read = block === 'addOn' && typeof value === 'object' && value !== null ? withoutHealthPart(value as Record<string, unknown>) : value;
    for (const path of namesOne(read, special)) out.push({ path: [block, ...path.path], message: `${why(path.ref)}, so no ${block} entry names it` });
  }

  roles.forEach((role, r) => {
    const grants = new Set(role.permissions ?? []);
    for (const ref of special) {
      for (const grant of grants) {
        const action = grant.startsWith(`table:@${ref}:`) ? grant.slice(`table:@${ref}:`.length) : null;
        if (action !== null && !ACTIONS.has(action)) out.push({ path: ['roles', r, 'permissions'], message: `"${role.key}" may not ${action === '*' ? 'do everything with' : action} "${ref}": a special table is read, and its rows deleted, and no more (${grant})` });
      }
      for (const action of ['read', 'delete'] as const) {
        if (!grants.has(`table:@${ref}:${action}`)) continue;
        const reaches = reachesOf(role.limits?.[ref]?.rows?.[action]);
        if (reaches.length === 0 || reaches.some((reach) => reach.reach !== 'own')) {
          out.push({ path: ['roles', r, 'limits', ref], message: `"${role.key}" reaches rows of "${ref}" that are not its own: a special table is given as { "rows": { "${action}": { "reach": "own" } } } (the owner reads it without a role)` });
        }
      }
      // Read through a listing that counts while a column says so: whoever reads by it may not set that column themself.
      if (!grantsOf(role as RoleShape, roles as readonly RoleShape[]).has(`table:@${ref}:read`)) continue;
      for (const way of tables.find((table) => table.ref === ref)?.belongs ?? []) {
        const through = (way as { through?: { table: string; while?: ListingWhile | undefined } }).through;
        if (through?.while === undefined) continue;
        const states = (tables.find((table) => table.ref === through.table) as { states?: ListingStates } | undefined)?.states;
        const by = opensListing(role as RoleShape, roles as readonly RoleShape[], through.table, through.while, states);
        if (by !== null) {
          out.push({
            path: ['roles', r, 'limits', through.table],
            message: `"${role.key}" reads "${ref}" while "${through.table}.${through.while.column}" counts, and may itself set it to ${by === 'empty' || by === 'a value' ? by : `"${by}"`} on a row that does not: it would open what was closed to it. Keep the column out of its "writable" there, that value out of its "writableValues", or name the rows it may change ("writableFrom")`,
          });
        }
      }
    }
  });
  return out;
}

/** The blocks judged on their own: the tables and the roles above, and the app's `health` (`health.ts`). */
const BLOCKS_JUDGED: ReadonlySet<string> = new Set(['requiredSchema', 'roles', 'health']);

const withoutHealthPart = (addOn: Record<string, unknown>): Record<string, unknown> => {
  const forms = addOn['forms'];
  if (typeof forms !== 'object' || forms === null) return addOn;
  return { ...addOn, forms: Object.fromEntries(Object.entries(forms).filter(([part]) => part !== 'health')) };
};

/** Keys that hold words for people, where a text that happens to be a table's ref names no table. */
const PROSE: ReadonlySet<string> = new Set(['label', 'labels', 'labelPlural', 'title', 'titles', 'name', 'names', 'help', 'description', 'descriptions', 'words', 'message', 'text', 'tagline', 'summary', 'en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW']);

/** Where a value names one of the special tables: the bare ref, `@ref` inside a grant or an address, or as a key. */
function namesOne(value: unknown, special: ReadonlySet<string>): { path: (string | number)[]; ref: string }[] {
  const out: { path: (string | number)[]; ref: string }[] = [];
  const walk = (inner: unknown, path: (string | number)[]): void => {
    if (typeof inner === 'string') {
      const marked = /(?:^|:)@([a-z][a-z0-9_]*)(?=$|[:.])/.exec(inner)?.[1];
      if (marked !== undefined && special.has(marked)) out.push({ path, ref: marked });
      else if (special.has(inner)) out.push({ path, ref: inner });
      return;
    }
    if (Array.isArray(inner)) {
      inner.forEach((entry, i) => walk(entry, [...path, i]));
      return;
    }
    if (typeof inner !== 'object' || inner === null) return;
    for (const [name, one] of Object.entries(inner)) {
      if (PROSE.has(name)) continue;
      if (special.has(name)) out.push({ path: [...path, name], ref: name });
      else walk(one, [...path, name]);
    }
  };
  walk(value, []);
  return out;
}

function proofIssues(table: SpecialTable, proof: SpecialProof, index: TableIndex, special: ReadonlySet<string>, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const file = table.columns.find((column) => column.ref === proof.file);
  if (file === undefined) out.push({ path: at('file'), message: `"${table.ref}" has no column "${proof.file}"` });
  else if ((file.rules as { file?: { multiple?: unknown } } | undefined)?.file === undefined) out.push({ path: at('file'), message: `"${table.ref}.${proof.file}" is no file column (rules.file)` });
  else if ((file.rules as { file: { multiple?: unknown; maxCount?: unknown } }).file.multiple !== undefined || (file.rules as { file: { maxCount?: unknown } }).file.maxCount !== undefined) out.push({ path: at('file'), message: `one file a row: "${table.ref}.${proof.file}" holds several` });
  else if ((file.rules as { file: { upload?: unknown } }).file.upload === undefined) out.push({ path: at('file'), message: `"${table.ref}.${proof.file}" takes no file from outside: say which kinds (rules.file.upload)` });
  const link = table.columns.find((column) => column.ref === proof.for);
  if (link === undefined || link.type !== 'fk' || link.references === undefined || index.table(link.references) === undefined) {
    out.push({ path: at('for'), message: `"${table.ref}.${proof.for}" is not a link to one of the app's tables: a proof is for one row` });
    return out;
  }
  if (link.unique !== true) out.push({ path: at('for'), message: `one file a row: make "${table.ref}.${proof.for}" unique` });
  const target = link.references;
  if (special.has(target)) out.push({ path: at('for'), message: `"${target}" is special itself: a proof is for a row the app may act on` });
  const people = new Set<string>();
  proofPersons(proof).forEach((name) => {
    const column = index.column(target, name);
    if (column === undefined) out.push({ path: at('person'), message: `"${target}" has no column "${name}"` });
    else if (column.type !== 'fk' || column.references === undefined) out.push({ path: at('person'), message: `"${target}.${name}" is not a link to a person: who may give the proof` });
    else people.add(column.references);
  });
  if (people.size > 1) out.push({ path: at('person'), message: 'every column of "person" links to the same table of people' });
  const subject = table.columns.find((column) => column.ref === table.special?.subject);
  if (subject !== undefined && people.size === 1 && subject.references !== [...people][0]) out.push({ path: at('person'), message: `the subject "${table.ref}.${subject.ref}" links to the people a proof is taken from ("${[...people][0]!}")` });
  const open = index.column(target, proof.open.column);
  if (open === undefined) out.push({ path: at('open', 'column'), message: `"${target}" has no column "${proof.open.column}"` });
  else if (open.type !== 'enum') out.push({ path: at('open', 'column'), message: `"${target}.${proof.open.column}" says whether the row is open: an enum column` });
  else for (const value of proof.open.in) if (!(open.enum ?? []).includes(value)) out.push({ path: at('open', 'in'), message: `"${value}" is not a value of "${target}.${proof.open.column}"` });
  if (open?.type === 'enum' && (open.enum ?? []).every((value) => proof.open.in.includes(value))) out.push({ path: at('open', 'in'), message: `every value of "${target}.${proof.open.column}" is open: a file would never be deleted` });
  const from = index.column(target, proof.from);
  if (from === undefined) out.push({ path: at('from'), message: `"${target}" has no column "${proof.from}"` });
  else if (from.type !== 'timestamptz') out.push({ path: at('from'), message: `"${target}.${proof.from}" is when the row was made: a timestamptz column` });
  // Every other column is one Adminium's insert may leave out.
  for (const column of table.columns) {
    if (column.role === 'pk' || column.nullable === true || (column as { default?: unknown }).default !== undefined) continue;
    if (column.ref === proof.file || column.ref === proof.for || column.ref === table.special?.subject) continue;
    out.push({ path: at(), message: `Adminium alone makes the rows of "${table.ref}", and never fills "${column.ref}": make it nullable or give it a default` });
  }
  return out;
}
