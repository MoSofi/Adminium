// SPDX-License-Identifier: AGPL-3.0-only
/**
 * QUIZZES: A STUDENT'S GO AT A QUIZ, KEPT ON THE APP'S OWN ROW, SCORED BY ADMINIUM.
 *
 * Plan 92 (LA4, LA5, D44). A quiz is three things:
 *
 *  - the questions, a form of kind `quiz` in a forms add-on (`forms.ts`): never
 *    served by a forms door, drawn only by the quiz door for an attempt;
 *  - the key, in Adminium's own store (never in the form, an app's table, a
 *    door, an export or a sample row), written by staff who may change the
 *    form; an app's sample quizzes bring theirs in a file of their own,
 *    kept marked sample (`sampleData.addOns.<key>.quizKeys`);
 *  - its rules, on an app row that links the form (the HOST: a lesson's quiz,
 *    with its attempts allowed, its time limit, its window, its reveal rule).
 *
 * Each go is a row of the app's attempts table, made and moved by the quiz
 * door alone (`origin: 'quiz'`). The word sits on that table:
 *
 * ```json
 * "quiz": { "by": { "addOn": "forms" }, "needs": "quizzes",
 *   "host": "assignment_id", "form": "form_id", "person": "person_id",
 *   "number": "n", "state": "state", "started": "started_at", "ends": "ends_at", "handedIn": "handed_in_at",
 *   "score": "score", "scoreOf": "score_of", "copyHash": "copy_hash",
 *   "rules": { "attempts": "attempts", "minutes": "minutes", "opens": "opens_at", "closes": "due_at", "reveal": "reveal" } }
 * ```
 *
 * - `host` is this table's link to the row the rules are on, and `form` that
 *   row's link into the add-on's forms (an `addOnLink`).
 * - `person` is the link the app's own entries claim the attempt by: the
 *   student. An attempt is the person's own row, read through their session.
 * - `number`, `state`, the three moments, the score, its "out of" and the
 *   copy's hash are written by Adminium alone; so are `answers` (the forms
 *   add-on's answer row), `essayWaiting` (a long answer waits for a mark),
 *   `extraTime` (the student's extra time, copied at start), `kept` (the
 *   answers handed in, kept on the app's row, so marked work outlives the
 *   add-on's keeping), `passed` (by the key's pass mark) and every column
 *   `fill` copies from the host at start.
 * - `rules` are columns of the host: `attempts` (how many goes; required),
 *   `minutes` (the time limit), `opens`/`closes` (the window; empty is no
 *   bound), `openedLive` (staff "open now": opens it before `opens`), `draw`
 *   (how many questions an attempt draws from the pool; empty asks every
 *   one), `reveal` (when answers are shown: {@link QUIZ_REVEALS}), `locked`
 *   (stamped yes once the quiz has an attempt).
 * - `extraTimeFrom`: a percentage staff set per student (a class member's
 *   extra time), on a row of `table` whose `person` is the student and whose
 *   value along `via` equals the host's `equals` column; the largest found.
 * - `extension`: a row of `table` naming the student and the host, whose
 *   `until` moves the quiz's close for that student while `while` holds.
 * - `staffMoves`: the states staff may move an attempt to (a teacher voids
 *   one); never one of the quiz door's own ({@link QUIZ_DOOR_STATES}).
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file, so
 * that file may import this one.
 */
import { z } from 'zod';

import { refSchema, scalarSchema, type ReferenceIssue } from './refs.js';

const addOnKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an add-on key');
/** Links then a column: one to three steps. */
const pathSchema = z.array(refSchema).min(1).max(3);

/** The states an attempt's state column holds at least: open, handed in, scored by Adminium, and void. */
export const QUIZ_STATES = ['open', 'handed_in', 'scored', 'void'] as const;
/** The states only the quiz door moves an attempt to. */
export const QUIZ_DOOR_STATES = ['open', 'handed_in', 'scored'] as const;
/** When a quiz's answers (which were right, and the right ones) are shown: once the window closes for all, once handed in, or never. */
export const QUIZ_REVEALS = ['after_close', 'after_hand_in', 'never'] as const;
export type QuizReveal = (typeof QUIZ_REVEALS)[number];
/** The widest a copy's hash is (sha-256, hex). */
export const QUIZ_COPY_HASH_LENGTH = 64;

export const quizSchema = z
  .object({
    by: z.object({ addOn: addOnKey }).strict(),
    /** The word is live only while this feature's add-ons are there. */
    needs: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'a feature id').optional(),
    host: refSchema,
    form: refSchema,
    person: refSchema,
    number: refSchema,
    state: refSchema,
    started: refSchema,
    ends: refSchema,
    handedIn: refSchema,
    score: refSchema,
    scoreOf: refSchema,
    copyHash: refSchema,
    answers: refSchema.optional(),
    essayWaiting: refSchema.optional(),
    extraTime: refSchema.optional(),
    kept: refSchema.optional(),
    passed: refSchema.optional(),
    /** Columns of the attempt copied from the host's at start: the attempt's column → the host's. */
    fill: z.record(refSchema, refSchema).optional(),
    rules: z
      .object({
        attempts: refSchema,
        minutes: refSchema.optional(),
        opens: refSchema.optional(),
        closes: refSchema.optional(),
        openedLive: refSchema.optional(),
        draw: refSchema.optional(),
        reveal: refSchema.optional(),
        locked: refSchema.optional(),
      })
      .strict(),
    extraTimeFrom: z.object({ table: refSchema, person: refSchema, column: refSchema, via: pathSchema, equals: refSchema }).strict().optional(),
    extension: z
      .object({
        table: refSchema,
        person: refSchema,
        host: refSchema,
        until: refSchema,
        while: z.object({ column: refSchema, in: z.array(scalarSchema).min(1).max(16) }).strict().optional(),
      })
      .strict()
      .optional(),
    staffMoves: z.array(z.string().min(1).max(64)).min(1).max(8).optional(),
  })
  .strict();
export type Quiz = z.infer<typeof quizSchema>;

/** The format of an app's file of sample quiz keys (`sampleData.addOns.<key>.quizKeys`). */
export const QUIZ_KEYS_FORMAT = 'adminium.quiz-keys/1';
/**
 * An app's sample quiz keys: each by the `@label` of its form's row in the
 * app's rows for the forms add-on. A key's own shape is the forms add-on's
 * vocabulary (`@adminium/add-on-contracts/forms`), checked when it is kept.
 */
export const quizKeysFileSchema = z
  .object({
    format: z.literal(QUIZ_KEYS_FORMAT),
    keys: z.record(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9:._-]{0,95}$/, 'a row\'s label'), z.unknown()).refine((keys) => Object.keys(keys).length <= 200, 'at most 200 keys'),
  })
  .strict();
export type QuizKeysFile = z.infer<typeof quizKeysFileSchema>;

/** The attempt's columns the word names that Adminium alone writes: every one but the host's rules and the other tables'. */
export function quizDoorColumns(word: Quiz): string[] {
  const named = [word.host, word.person, word.number, word.state, word.started, word.ends, word.handedIn, word.score, word.scoreOf, word.copyHash, word.answers, word.essayWaiting, word.extraTime, word.kept, word.passed, ...Object.keys(word.fill ?? {})];
  return [...new Set(named.filter((column): column is string => column !== undefined))];
}

/** The attempt's columns no public entry reads: the result is the quiz door's to show, by the reveal rule. */
export function quizHiddenColumns(word: Quiz): string[] {
  return [word.score, word.scoreOf, word.copyHash, word.kept, word.passed, word.essayWaiting].filter((column): column is string => column !== undefined);
}

// ── what one manifest can check of the word ─────────────────────────────────

/** What the checks read of a column. */
interface ColumnShape {
  ref: string;
  type: string;
  role?: string | undefined;
  nullable?: boolean | undefined;
  references?: string | undefined;
  enum?: readonly string[] | undefined;
  maxLength?: number | undefined;
  rules?: { addOnLink?: { addOn: string; table: string } | undefined } | undefined;
}

/** What the checks read of a table. */
export interface QuizTableShape {
  ref: string;
  columns: readonly ColumnShape[];
  unique?: readonly (readonly string[])[] | undefined;
}

/** What the checks read of a public entry. */
export interface QuizEntryShape {
  table: string;
  key?: string | undefined;
  methods: readonly string[];
  select?: readonly string[] | undefined;
  writable?: readonly string[] | undefined;
  writableValues?: Readonly<Record<string, unknown>> | undefined;
  defaults?: Readonly<Record<string, unknown>> | undefined;
  claimedBy?: { table: string; column: string } | undefined;
  children?: Readonly<Record<string, { writable: readonly string[]; writableValues?: Readonly<Record<string, unknown>> | undefined; defaults?: Readonly<Record<string, unknown>> | undefined; children?: unknown }>> | undefined;
}

type Node = { writable?: readonly string[] | undefined; writableValues?: Readonly<Record<string, unknown>> | undefined; defaults?: Readonly<Record<string, unknown>> | undefined; children?: unknown };

/** Every node of the app's entries that writes rows of `table`, with its methods: an entry on the table, or a child of an entry. */
function writersOf(table: string, entries: readonly QuizEntryShape[]): { node: Node; methods: readonly string[] }[] {
  const out: { node: Node; methods: readonly string[] }[] = [];
  const walk = (children: unknown, methods: readonly string[]) => {
    for (const [name, child] of Object.entries((children ?? {}) as Record<string, Node>)) {
      if (name === table) out.push({ node: child, methods });
      walk(child.children, methods);
    }
  };
  for (const entry of entries) {
    if (entry.table === table) out.push({ node: entry, methods: entry.methods });
    walk(entry.children, entry.methods);
  }
  return out.filter((one) => one.methods.some((method) => method !== 'GET'));
}

/** Whether a node writes a column, and the values it may write when it lists them (undefined: any value). */
function writes(node: Node, column: string): { yes: boolean; values: readonly unknown[] | undefined } {
  const own = Object.prototype.hasOwnProperty;
  // Written by the browser: any value, or the ones listed (beside a default it may replace).
  if ((node.writable ?? []).includes(column) || own.call(node.writableValues ?? {}, column)) {
    const listed = (node.writableValues ?? {})[column];
    return { yes: true, values: Array.isArray(listed) ? [...listed, ...(own.call(node.defaults ?? {}, column) ? [node.defaults![column]] : [])] : undefined };
  }
  if (own.call(node.defaults ?? {}, column)) return { yes: true, values: [node.defaults![column]] };
  return { yes: false, values: undefined };
}

/** Everything wrong with a table's quiz word that this manifest can see. */
export function quizIssues(
  table: QuizTableShape,
  word: Quiz,
  ctx: {
    kind: 'app' | 'add-on';
    tables: ReadonlyMap<string, QuizTableShape>;
    named: ReadonlySet<string>;
    features: ReadonlyMap<string, readonly string[]>;
    entries: readonly QuizEntryShape[];
  },
  at: (...rest: (string | number)[]) => (string | number)[],
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const here = (...rest: (string | number)[]) => at('quiz', ...rest);
  const columnOf = (of: QuizTableShape | undefined, ref: string) => of?.columns.find((candidate) => candidate.ref === ref);

  if (ctx.kind !== 'app') out.push({ path: here(), message: "an app's students take quizzes: an add-on's own tables carry no quiz word" });
  else if (!ctx.named.has(word.by.addOn)) out.push({ path: here('by', 'addOn'), message: `"${word.by.addOn}" is not an add-on this manifest names: add it to addOns.requires or addOns.suggests` });
  if (word.needs !== undefined) {
    const feature = ctx.features.get(word.needs);
    if (feature === undefined) out.push({ path: here('needs'), message: `"${word.needs}" is not one of the app's addOns.features` });
    else if (!feature.includes(word.by.addOn)) out.push({ path: here('needs'), message: `the feature "${word.needs}" does not need "${word.by.addOn}", so it cannot switch this word` });
  }
  if (table.columns.filter((candidate) => candidate.role === 'pk').length !== 1) out.push({ path: here(), message: `an attempt is named by one key column, and "${table.ref}" has ${String(table.columns.filter((candidate) => candidate.role === 'pk').length)}` });

  /** A column of the attempt's table of one of `types`, empty or not as `nullable` says (undefined: either). */
  const own = (key: string, ref: string, types: readonly string[], what: string, nullable?: boolean): ColumnShape | undefined => {
    const found = columnOf(table, ref);
    if (found === undefined) {
      out.push({ path: here(key), message: `"${table.ref}" has no column "${ref}"` });
      return undefined;
    }
    if (!types.includes(found.type)) out.push({ path: here(key), message: `"${table.ref}.${ref}" is ${what}: ${types.join(' or ')}, not ${found.type}` });
    else if (nullable === true && found.nullable !== true) out.push({ path: here(key), message: `"${table.ref}.${ref}" is empty until Adminium fills it: make it nullable` });
    return found;
  };

  // The host, and its link into the add-on's forms.
  const hostLink = own('host', word.host, ['fk'], 'the link to the row the quiz\'s rules are on');
  const host = hostLink?.references === undefined ? undefined : ctx.tables.get(hostLink.references);
  if (hostLink !== undefined && hostLink.type === 'fk' && host === undefined) out.push({ path: here('host'), message: `"${String(hostLink.references)}" is not one of this app's tables` });
  const hostColumn = (key: string, ref: string, types: readonly string[], what: string): ColumnShape | undefined => {
    if (host === undefined) return undefined;
    const found = columnOf(host, ref);
    if (found === undefined) out.push({ path: here(...key.split('.')), message: `"${host.ref}" has no column "${ref}"` });
    else if (!types.includes(found.type)) out.push({ path: here(...key.split('.')), message: `"${host.ref}.${ref}" is ${what}: ${types.join(' or ')}, not ${found.type}` });
    return found;
  };
  const form = hostColumn('form', word.form, ['int', 'bigint', 'text', 'id'], "the link to the quiz's questions");
  if (form !== undefined && form.rules?.addOnLink?.addOn !== word.by.addOn) out.push({ path: here('form'), message: `"${host!.ref}.${word.form}" names the questions: a link into "${word.by.addOn}"'s forms (rules.addOnLink)` });

  // Whose attempt it is: the link the app's own entries claim it by.
  own('person', word.person, ['fk'], 'the student');
  const claimed = ctx.entries.some((entry) => entry.table === table.ref && entry.claimedBy?.column === word.person && entry.key !== 'forms' && entry.key !== 'chat');
  if (!claimed) out.push({ path: here('person'), message: `no entry claims "${table.ref}" by "${word.person}" (claimedBy), so no student could read their attempts` });

  // What Adminium writes.
  own('number', word.number, ['int', 'bigint'], 'the attempt\'s number');
  const state = own('state', word.state, ['enum'], 'the attempt\'s state');
  if (state?.type === 'enum') {
    const values = state.enum ?? [];
    const missing = QUIZ_STATES.filter((value) => !values.includes(value));
    if (missing.length > 0) out.push({ path: here('state'), message: `"${table.ref}.${word.state}" holds at least ${QUIZ_STATES.join(', ')}: add ${missing.join(', ')}` });
    (word.staffMoves ?? []).forEach((move, m) => {
      if ((QUIZ_DOOR_STATES as readonly string[]).includes(move)) out.push({ path: here('staffMoves', m), message: `"${move}" is the quiz door's to move an attempt to, never staff's` });
      else if (!values.includes(move)) out.push({ path: here('staffMoves', m), message: `"${table.ref}.${word.state}" has no value "${move}"` });
    });
  }
  own('started', word.started, ['timestamptz'], 'a moment');
  own('ends', word.ends, ['timestamptz'], 'a moment', true);
  own('handedIn', word.handedIn, ['timestamptz'], 'a moment', true);
  own('score', word.score, ['decimal', 'int', 'bigint'], 'a score', true);
  own('scoreOf', word.scoreOf, ['decimal', 'int', 'bigint'], 'a score', true);
  const hash = own('copyHash', word.copyHash, ['text'], 'the hash of the copy the attempt was drawn from', true);
  if (hash?.type === 'text' && hash.maxLength !== undefined && hash.maxLength < QUIZ_COPY_HASH_LENGTH) out.push({ path: here('copyHash'), message: `"${table.ref}.${word.copyHash}" takes a hash of ${String(QUIZ_COPY_HASH_LENGTH)} characters` });
  if (word.answers !== undefined) {
    const answers = own('answers', word.answers, ['int', 'bigint', 'text', 'id'], "the forms add-on's answer row", true);
    if (answers !== undefined && answers.rules?.addOnLink?.addOn !== word.by.addOn) out.push({ path: here('answers'), message: `"${table.ref}.${word.answers}" names the answer row: a link into "${word.by.addOn}"'s answers (rules.addOnLink)` });
  }
  if (word.essayWaiting !== undefined) own('essayWaiting', word.essayWaiting, ['bool'], 'a yes or a no');
  if (word.extraTime !== undefined) own('extraTime', word.extraTime, ['int'], 'a percentage', true);
  if (word.kept !== undefined) {
    const kept = own('kept', word.kept, ['json', 'text'], 'the answers handed in', true);
    if (kept?.type === 'text' && kept.maxLength !== undefined) out.push({ path: here('kept'), message: `"${table.ref}.${word.kept}" keeps every answer handed in: leave out maxLength` });
  }
  if (word.passed !== undefined) own('passed', word.passed, ['bool'], 'a yes or a no', true);
  for (const [mine, theirs] of Object.entries(word.fill ?? {})) {
    const to = columnOf(table, mine);
    const from = hostColumn(`fill.${mine}`, theirs, [to?.type ?? 'text'], `copied into "${table.ref}.${mine}"`);
    if (to === undefined) out.push({ path: here('fill', mine), message: `"${table.ref}" has no column "${mine}"` });
    else if (from !== undefined && to.type === 'fk' && from.type === 'fk' && to.references !== from.references) out.push({ path: here('fill', mine), message: `"${table.ref}.${mine}" and "${host!.ref}.${theirs}" link different tables` });
  }
  const fixed = new Set([word.host, word.person, word.number]);
  if (!(table.unique ?? []).some((set) => set.length === 3 && set.every((column) => fixed.has(column)))) {
    out.push({ path: here('number'), message: `"${table.ref}" holds one attempt of each number per student and quiz: unique together ${[...fixed].join(', ')}` });
  }

  // The rules, on the host.
  hostColumn('rules.attempts', word.rules.attempts, ['int'], 'how many attempts are allowed');
  if (word.rules.minutes !== undefined) hostColumn('rules.minutes', word.rules.minutes, ['int'], 'the time limit in minutes');
  for (const key of ['opens', 'closes', 'openedLive'] as const) {
    const ref = word.rules[key];
    if (ref !== undefined) hostColumn(`rules.${key}`, ref, ['timestamptz'], 'a moment');
  }
  if (word.rules.draw !== undefined) hostColumn('rules.draw', word.rules.draw, ['int'], 'how many questions an attempt draws');
  if (word.rules.reveal !== undefined) {
    const reveal = hostColumn('rules.reveal', word.rules.reveal, ['enum'], 'when answers are shown');
    if (reveal?.type === 'enum' && (reveal.enum ?? []).some((value) => !(QUIZ_REVEALS as readonly string[]).includes(value))) {
      out.push({ path: here('rules', 'reveal'), message: `"${host!.ref}.${word.rules.reveal}" takes ${QUIZ_REVEALS.join(', ')} and nothing else` });
    }
  }
  if (word.rules.locked !== undefined) hostColumn('rules.locked', word.rules.locked, ['bool'], 'a yes or a no');

  // Extra time and extensions: rows staff write, read for the student.
  const other = (key: string, ref: string): QuizTableShape | undefined => {
    const found = ctx.tables.get(ref);
    if (found === undefined) out.push({ path: here(key, 'table'), message: `"${ref}" is not one of this app's tables` });
    return found;
  };
  const otherColumn = (of: QuizTableShape, key: string, part: string, ref: string, types: readonly string[], what: string): ColumnShape | undefined => {
    const found = columnOf(of, ref);
    if (found === undefined) out.push({ path: here(key, part), message: `"${of.ref}" has no column "${ref}"` });
    else if (!types.includes(found.type)) out.push({ path: here(key, part), message: `"${of.ref}.${ref}" is ${what}: ${types.join(' or ')}, not ${found.type}` });
    return found;
  };
  const studentOf = columnOf(table, word.person)?.references;
  if (word.extraTimeFrom !== undefined) {
    const from = word.extraTimeFrom;
    const of = other('extraTimeFrom', from.table);
    if (of !== undefined) {
      const person = otherColumn(of, 'extraTimeFrom', 'person', from.person, ['fk'], 'the student');
      if (person?.type === 'fk' && person.references !== studentOf) out.push({ path: here('extraTimeFrom', 'person'), message: `"${of.ref}.${from.person}" names a student of "${String(studentOf)}"` });
      otherColumn(of, 'extraTimeFrom', 'column', from.column, ['int'], 'a percentage');
      // Along `via`: links, then a column compared with the host's `equals`.
      let step: QuizTableShape | undefined = of;
      from.via.forEach((ref, v) => {
        if (step === undefined) return;
        const found = columnOf(step, ref);
        if (found === undefined) {
          out.push({ path: here('extraTimeFrom', 'via', v), message: `"${step.ref}" has no column "${ref}"` });
          step = undefined;
          return;
        }
        if (v < from.via.length - 1) {
          step = found.type === 'fk' && found.references !== undefined ? ctx.tables.get(found.references) : undefined;
          if (step === undefined) out.push({ path: here('extraTimeFrom', 'via', v), message: `"${found.ref}" is not a link of this app` });
        }
      });
      hostColumn('extraTimeFrom.equals', from.equals, ['fk', 'int', 'bigint', 'text', 'id'], 'compared with the end of "via"');
    }
  }
  if (word.extension !== undefined) {
    const ext = word.extension;
    const of = other('extension', ext.table);
    if (of !== undefined) {
      const person = otherColumn(of, 'extension', 'person', ext.person, ['fk'], 'the student');
      if (person?.type === 'fk' && person.references !== studentOf) out.push({ path: here('extension', 'person'), message: `"${of.ref}.${ext.person}" names a student of "${String(studentOf)}"` });
      const hostOf = otherColumn(of, 'extension', 'host', ext.host, ['fk'], 'the quiz it extends');
      if (hostOf?.type === 'fk' && host !== undefined && hostOf.references !== host.ref) out.push({ path: here('extension', 'host'), message: `"${of.ref}.${ext.host}" links "${String(hostOf.references)}", not the quiz's "${host.ref}"` });
      otherColumn(of, 'extension', 'until', ext.until, ['timestamptz'], 'a moment');
      if (ext.while !== undefined) otherColumn(of, 'extension', 'while', ext.while.column, ['enum', 'bool', 'text'], 'what the extension holds while');
      // An extension is staff's to grant: a student may ask, never grant one or move its time once asked.
      for (const { node, methods } of writersOf(ext.table, ctx.entries)) {
        if (ext.while !== undefined) {
          const w = writes(node, ext.while.column);
          if (w.yes && (w.values === undefined || w.values.some((value) => ext.while!.in.includes(value as never)))) {
            out.push({ path: here('extension', 'while'), message: `an entry writes "${ext.table}.${ext.while.column}" to a value that grants the extension: staff grant one` });
          }
        } else if (writes(node, ext.until).yes) out.push({ path: here('extension', 'until'), message: `an entry writes "${ext.table}.${ext.until}", and nothing says it was granted: give the extension a "while"` });
        if (methods.some((method) => method === 'PATCH' || method === 'PUT') && [ext.until, ext.person, ext.host].some((column) => writes(node, column).yes)) {
          out.push({ path: here('extension', 'until'), message: `an entry changes "${ext.table}" after it was asked: its time, student and quiz are fixed once asked` });
        }
      }
    }
  }

  // Nobody but the quiz door writes an attempt, or a host's rules; nobody but the door reads a result.
  const door = quizDoorColumns(word);
  for (const { node } of writersOf(table.ref, ctx.entries)) {
    const written = door.filter((column) => writes(node, column).yes);
    out.push({ path: here(), message: `an entry writes "${table.ref}"${written.length === 0 ? '' : ` (${written.join(', ')})`}: Adminium alone makes and moves an attempt, through the quiz door` });
  }
  if (host !== undefined) {
    const rules = [word.form, ...Object.values(word.rules), ...Object.values(word.fill ?? {})].filter((column): column is string => typeof column === 'string');
    for (const { node } of writersOf(host.ref, ctx.entries)) {
      const written = rules.filter((column) => writes(node, column).yes);
      if (written.length > 0) out.push({ path: here('rules'), message: `an entry writes ${written.map((column) => `"${host.ref}.${column}"`).join(', ')}: a quiz's rules and questions are staff's` });
    }
  }
  if (word.extraTimeFrom !== undefined) {
    const from = word.extraTimeFrom;
    for (const { node } of writersOf(from.table, ctx.entries)) {
      if (writes(node, from.column).yes || writes(node, from.person).yes) out.push({ path: here('extraTimeFrom'), message: `an entry writes "${from.table}": a student's extra time is staff's to set` });
    }
  }
  const hidden = quizHiddenColumns(word);
  ctx.entries.forEach((entry, e) => {
    if (entry.table !== table.ref) return;
    if (entry.select === undefined) out.push({ path: ['publicAccess', e, 'select'], message: `an entry on "${table.ref}" names what it shows: never ${hidden.join(', ')}, which the quiz door shows by the reveal rule` });
    else {
      const shown = entry.select.filter((column) => hidden.includes(column));
      if (shown.length > 0) out.push({ path: ['publicAccess', e, 'select'], message: `a student reads ${shown.join(', ')} of an attempt through the quiz door, by its reveal rule: not through an entry` });
    }
  });
  return out;
}
