// SPDX-License-Identifier: MIT
/**
 * AN ANSWER GIVEN ON A STATUS PAGE (`statusPages[].answers`): something was
 * sent to the person who holds the link (an estimate, a cost plan, a proof),
 * and they say yes or no to each of its lines there.
 *
 *  - `table`, `via`: what was sent, and its link to the page's row, or to a
 *    line of the page (a visit with three bikes, each with its own estimate).
 *  - `state`: the states in which it waits for an answer, and the one the
 *    answer moves it to. That move is Adminium's: no role, rule or key makes
 *    it, so an answered row always has its record.
 *  - `version`, `seal`: which one was answered. `seal` is a `hashOf` stamp
 *    made as the row is sent, over everything the page shows of it but its
 *    pictures (which the lock holds, and the press's own proof covers); the
 *    answer is refused when the rows no longer add up to it.
 *  - `validUntil`: a day or a moment after which it is no longer answered.
 *  - `while`: the states of the row it hangs from in which it still is.
 *  - `lines`: what is said yes or no to, each with what it costs. The server
 *    adds up the yeses; a page never sends an amount that is believed.
 *  - `before`: what was agreed to earlier on the same row, for "you agreed to
 *    … before, the whole would then cost …".
 *  - `upTo`: a setting; what a link agrees to under one row, all its answers
 *    together, stays within it, and more is agreed in person.
 *  - `terms`: a setting with the address of the business's terms, linked above
 *    the button.
 *  - `button`: the words on the button that makes the contract, one of the
 *    kinds the legal texts know.
 *  - `say`: asking to be called, and asking a question. Neither moves the row.
 *  - `record`: where the answer is kept, two tables of the package that
 *    Adminium alone writes, with columns of fixed names
 *    ({@link ANSWER_RECORD_COLUMNS}, {@link ANSWER_LINE_COLUMNS}).
 *
 * What follows an answer (parts reserved, a mail, the next step) hangs from
 * the record or from the row's new state and is done by Adminium after the
 * answer is saved: nothing an answer sets off is written in a stranger's name.
 * Pure.
 */
import { z } from 'zod';

import { giveVias, givingOf, isGiveEffect } from './state-exchange.js';
import { isChangeEffect, type States } from './states.js';
import { refSchema, labelsSchema, settingRefSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** The most lines one answer is given to. */
export const ANSWER_LINES_MAX = 60;
/** The longest question asked on a page. */
export const ANSWER_QUESTION_MAX = 500;
/** The contract buttons an answer may carry (`legal-kit`'s kinds). */
export const ANSWER_BUTTONS = ['orderWork', 'acceptQuote'] as const;

const stateValue = z.string().min(1).max(64);
const inStates = z.array(stateValue).min(1).max(16);

const answerShownSchema = z.object({ column: refSchema, label: labelsSchema, personal: z.literal(true).optional() }).strict();

export const statusAnswersSchema = z
  .object({
    table: refSchema,
    /** Its link to the page's row, or to a row of the page's `lines`. */
    via: refSchema,
    /** What the reader is asked: "Your estimate". */
    title: labelsSchema,
    state: z.object({ column: refSchema, open: z.array(stateValue).min(1).max(4), to: stateValue }).strict(),
    version: refSchema,
    seal: refSchema,
    validUntil: refSchema.optional(),
    /** The states of the row it hangs from in which it is still answered. */
    while: z.object({ column: refSchema, in: inStates }).strict().optional(),
    show: z.array(answerShownSchema).min(1).max(6).optional(),
    lines: z
      .object({
        table: refSchema,
        via: refSchema,
        orderBy: refSchema.optional(),
        title: refSchema,
        note: refSchema.optional(),
        /** Choices shown beside the title, each by its own word: how urgent, a new or a used part. */
        marks: z.array(refSchema).min(1).max(3).optional(),
        /** A picture column. */
        pictures: refSchema.optional(),
        net: refSchema.optional(),
        tax: refSchema.optional(),
        gross: refSchema,
        /** Lines that only say something: shown, with no price and no choice. */
        choose: z.object({ unless: z.object({ column: refSchema, in: inStates }).strict() }).strict().optional(),
      })
      .strict(),
    before: refSchema.optional(),
    button: z.enum(ANSWER_BUTTONS),
    say: z.array(z.enum(['call', 'question'])).min(1).max(2).optional(),
    upTo: settingRefSchema.optional(),
    /** A setting holding the https address of the business's terms: the page links them above its button. */
    terms: settingRefSchema.optional(),
    record: z
      .object({
        table: refSchema,
        /** The record's link to the row the answer hangs from, and to what was answered. */
        row: refSchema,
        of: refSchema,
        lines: z.object({ table: refSchema, via: refSchema, of: refSchema }).strict(),
      })
      .strict(),
  })
  .strict();
export type StatusAnswers = z.infer<typeof statusAnswersSchema>;

/** Something the page's row owes, paid through Adminium's own pay page: the page only links to it. */
export const statusPaySchema = z.object({ table: refSchema, via: refSchema }).strict();
export type StatusPay = z.infer<typeof statusPaySchema>;

interface Want {
  types: readonly string[];
  nullable?: true;
  values?: readonly string[];
  /** The least a text column takes. */
  atLeast?: number;
  unique?: true;
}

/** How an answer came in: through the link, or noted by staff. */
export const ANSWER_CHANNELS = ['link', 'counter', 'phone', 'message'] as const;
export type AnswerChannel = (typeof ANSWER_CHANNELS)[number];

const WHEN = ['timestamptz', 'timestamp', 'datetime'];
const AMOUNT = ['money', 'decimal'];

/** The columns of the record, beside its two links. */
export const ANSWER_RECORD_COLUMNS: Readonly<Record<string, Want>> = {
  kind: { types: ['enum'], values: ['answered', 'call', 'question'] },
  channel: { types: ['enum'], values: ANSWER_CHANNELS },
  said_at: { types: WHEN },
  version: { types: ['text', 'int', 'bigint'], nullable: true },
  seal: { types: ['text'], nullable: true, atLeast: 64 },
  net: { types: AMOUNT, nullable: true },
  tax: { types: AMOUNT, nullable: true },
  gross: { types: AMOUNT, nullable: true },
  /** What the amounts are in: the business's currency may change, what was agreed to does not. */
  currency: { types: ['text'], nullable: true, atLeast: 3 },
  lines_yes: { types: ['int'], nullable: true },
  lines_no: { types: ['int'], nullable: true },
  /** The very words on the button, and the language they were read in. */
  button: { types: ['text'], nullable: true, atLeast: 120 },
  language: { types: ['text'], nullable: true, atLeast: 10 },
  question: { types: ['text'], nullable: true, atLeast: ANSWER_QUESTION_MAX },
  /** The address the link was last sent to, with most of it hidden. */
  sent_to: { types: ['text'], nullable: true, atLeast: 80 },
  /** When staff were last handed the link before the answer, and who. */
  copied_at: { types: WHEN, nullable: true },
  copied_by: { types: ['text'], nullable: true, atLeast: 36 },
  /** Who of the staff noted it, and whose word it was. */
  noted_by: { types: ['text'], nullable: true, atLeast: 36 },
  name: { types: ['text'], nullable: true, atLeast: 120 },
  /** One press, one record: the hash of the press's own key. */
  once: { types: ['text'], atLeast: 64, unique: true },
};

/** The columns of the record's lines, beside their two links. */
export const ANSWER_LINE_COLUMNS: Readonly<Record<string, Want>> = {
  chosen: { types: ['bool'] },
  title: { types: ['text'], atLeast: 200 },
  net: { types: AMOUNT, nullable: true },
  tax: { types: AMOUNT, nullable: true },
  gross: { types: AMOUNT, nullable: true },
};

/** What a kept column may say of itself: how it is shown and who may read it, never what it holds. */
const QUIET_RULES: ReadonlySet<string> = new Set(['personal', 'staff', 'enumLabels', 'options', 'format', 'plainText', 'linkable']);
/** The columns of the record that say something of a person. */
const PERSON_COLUMNS = ['name', 'question', 'sent_to'] as const;

type Column = ColumnShape & { unique?: unknown; rules?: Record<string, unknown> | undefined };

interface AnswersTable {
  ref: string;
  columns: readonly Column[];
  states?: States | undefined;
  postings?: readonly { id: string }[] | undefined;
  capacity?: unknown;
  booking?: unknown;
}

export interface AnswersManifest {
  requiredSchema?: { tables: readonly AnswersTable[] } | undefined;
  roles?: readonly { key: string; cloneFrom?: string | undefined; permissions?: readonly string[] | undefined }[] | undefined;
  publicAccess?: readonly { table: string; methods?: readonly string[] | undefined }[] | undefined;
  issues?: readonly { make: string }[] | undefined;
  statusPages?: readonly AnswerPage[] | undefined;
  payments?: { payables?: readonly { table: string; status?: { column: string; paid: string; refunded?: string | undefined } | undefined }[] | undefined } | undefined;
  outbox?: { producers?: readonly { onSent?: { table: string; set: Readonly<Record<string, unknown>> } | undefined }[] | undefined } | undefined;
  people?: readonly { copies?: readonly { table: string; column: string; addOn?: string | undefined }[] | undefined }[] | undefined;
}

interface HashOf {
  columns: readonly string[];
  children?: readonly { table: string; via: string; columns: readonly string[] }[] | undefined;
}

interface AnswerPage {
  id: string;
  table: string;
  lines?: { table: string; via: string } | undefined;
  answers?: StatusAnswers | undefined;
  pay?: StatusPay | undefined;
}

/** What the caller checks a shown column with: `path`, whether the page marks it personal. */
export type ReadableCheck = (table: string, ref: string, path: (string | number)[], marked: boolean) => void;

const PICTURES: ReadonlySet<string> = new Set(['png', 'jpeg', 'webp', 'gif']);
const WRITES = ['create', 'update', 'delete', 'import'] as const;

/** The part a table has in the answers of a page, for the rule that holds it to that door; null for any other. */
export function answersPartOf(m: { statusPages?: readonly AnswerPage[] | undefined }, ref: string): { part: 'record' } | { part: 'asked'; state: string; open: string[]; to: string } | null {
  for (const { answers } of m.statusPages ?? []) {
    if (answers === undefined) continue;
    if (answers.record.table === ref || answers.record.lines.table === ref) return { part: 'record' };
    if (answers.table === ref) return { part: 'asked', state: answers.state.column, open: [...answers.state.open], to: answers.state.to };
  }
  return null;
}

/** Everything wrong with one page's `answers` and `pay`. */
export function statusAnswerIssues(m: AnswersManifest, page: AnswerPage, index: Pick<TableIndex, 'column'>, readable: ReadableCheck, closed: (ref: string, path: (string | number)[]) => boolean): { path: (string | number)[]; message: string }[] {
  const out: ReferenceIssue[] = [];
  const issue = (path: (string | number)[], message: string) => void out.push({ path, message });
  const tables = new Map((m.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const column = (table: string, ref: string, path: (string | number)[], ok: (c: Column) => boolean, what: string): Column | undefined => {
    const found = index.column(table, ref) as Column | undefined;
    if (found === undefined) issue(path, `"${table}.${ref}" is not a column`);
    else if (!ok(found)) issue(path, `"${table}.${ref}" is not ${what}`);
    return found;
  };
  const states = (table: string, entry: { column: string; in: readonly string[] }, path: (string | number)[]) => {
    const found = column(table, entry.column, [...path, 'column'], (c) => c.type === 'enum', 'a choice');
    for (const value of entry.in) if (found?.type === 'enum' && !(found.enum ?? []).includes(value)) issue([...path, 'in'], `"${value}" is not one of "${entry.column}"'s values`);
  };
  const amount = (c: Column) => AMOUNT.includes(c.type);

  if (page.pay !== undefined && !closed(page.pay.table, ['pay', 'table'])) {
    column(page.pay.table, page.pay.via, ['pay', 'via'], (c) => c.type === 'fk' && c.references === page.table, `a link to "${page.table}"`);
    if (!(m.payments?.payables ?? []).some((one) => one.table === page.pay!.table)) issue(['pay', 'table'], `"${page.pay.table}" is not one of this app's payable tables (payments.payables)`);
  }
  const { answers } = page;
  if (answers === undefined) return out;
  const at = (...rest: (string | number)[]) => ['answers', ...rest];
  const asked = tables.get(answers.table);
  if (closed(answers.table, at('table')) || closed(answers.lines.table, at('lines', 'table')) || asked === undefined) return out;

  // The same thing may be answered on two pages (a job's own, and the visit it came with), in one way.
  const other = (m.statusPages ?? []).find((one) => one.id !== page.id && one.answers?.table === answers.table)?.answers;
  if (other !== undefined && JSON.stringify([other.state, other.record, other.lines]) !== JSON.stringify([answers.state, answers.record, answers.lines])) issue(at('table'), `"${answers.table}" is answered on another page too: say the same state, lines and record on both`);

  // What it hangs from: the page's row, or a line of the page.
  const parents = [page.table, ...(page.lines === undefined ? [] : [page.lines.table])];
  const link = column(answers.table, answers.via, at('via'), (c) => c.type === 'fk' && parents.includes(c.references ?? ''), `a link to ${parents.map((one) => `"${one}"`).join(' or ')}`);
  const parent = link?.references !== undefined && parents.includes(link.references) ? link.references : null;
  if (link?.nullable === true) issue(at('via'), `"${answers.table}.${answers.via}" may be empty: what is answered always belongs to a row of the page`);

  states(answers.table, { column: answers.state.column, in: [...answers.state.open, answers.state.to] }, at('state'));
  if (answers.state.open.includes(answers.state.to)) issue(at('state', 'to'), `"${answers.state.to}" is one of the states it waits in: an answer moves it out of them`);
  const machine = asked.states;
  if (machine === undefined || machine.column !== answers.state.column) {
    issue(at('state', 'column'), `"${answers.table}" has no states on "${answers.state.column}": its moves say what an answer may do`);
  } else {
    for (const open of answers.state.open) {
      if (!(machine.moves[open] ?? []).some((move) => (typeof move === 'string' ? move : move.to) === answers.state.to)) issue(at('state', 'open'), `"${answers.table}" has no move from "${open}" to "${answers.state.to}"`);
    }
    const locked = new Set(machine.lock?.when ?? []);
    const loose = [...answers.state.open, answers.state.to].filter((state) => !locked.has(state));
    if (loose.length > 0) issue(at('state', 'open'), `"${answers.table}" can still be changed while it is ${loose.map((one) => `"${one}"`).join(' or ')}: name the state in states.lock.when, so that what was sent stays what is answered`);
    const below = machine.children?.[answers.lines.table];
    if (below?.lock !== true || below.via !== answers.lines.via) issue(at('lines', 'table'), `"${answers.lines.table}" is not locked with "${answers.table}": say {"via": "${answers.lines.via}", "lock": true} for it in states.children`);
  }

  out.push(...otherWays(m, answers, asked).map((one) => ({ path: at('state', 'to'), message: `"${answers.state.to}" is reached by an answer alone, and ${one}` })));

  // The seal covers what the reader sees, or a price could change under an answer.
  const seal = column(answers.table, answers.seal, at('seal'), (c) => c.type === 'text', 'a text');
  const stamp = seal?.rules?.['stamp'] as { set?: unknown; on?: unknown } | undefined;
  const hash = typeof stamp?.set === 'object' && stamp.set !== null && 'hashOf' in stamp.set ? (stamp.set as { hashOf: HashOf }).hashOf : null;
  if (seal !== undefined && hash === null) issue(at('seal'), `"${answers.table}.${answers.seal}" is no fingerprint: give it a stamp of hashOf over what the page shows`);
  if (hash !== null) {
    const triggers = (Array.isArray(stamp?.on) ? stamp.on : [stamp?.on]) as { column?: string; values?: readonly unknown[] }[];
    const atSending = triggers.every((one) => typeof one === 'object' && one !== null && one.column === answers.state.column && Array.isArray(one.values) && one.values.every((value) => answers.state.open.includes(String(value))));
    if (!atSending) issue(at('seal'), `"${answers.seal}" is made as "${answers.state.column}" becomes one of ${answers.state.open.map((one) => `"${one}"`).join(', ')} and at no other time: it says what was sent`);
    const own = [answers.version, ...(answers.validUntil === undefined ? [] : [answers.validUntil]), ...(answers.show ?? []).map((entry) => entry.column)].filter((ref) => !hash.columns.includes(ref));
    if (own.length > 0) issue(at('seal'), `"${answers.seal}" does not cover ${own.map((one) => `"${one}"`).join(', ')}, which the page shows`);
    if (hash.columns.includes(answers.state.column)) issue(at('seal'), `"${answers.seal}" covers "${answers.state.column}", which the answer moves: leave it out`);
    const l = answers.lines;
    const child = hash.children?.find((one) => one.table === l.table && one.via === l.via);
    const lines = [l.title, l.note, ...(l.marks ?? []), l.net, l.tax, l.gross, l.choose?.unless.column].filter((ref): ref is string => ref !== undefined && child?.columns.includes(ref) !== true);
    if (lines.length > 0) issue(at('seal'), `"${answers.seal}" does not cover ${[...new Set(lines)].map((one) => `"${l.table}.${one}"`).join(', ')}, which the page shows`);
  }

  column(answers.table, answers.version, at('version'), (c) => ['int', 'bigint', 'text'].includes(c.type) && c.nullable !== true, 'a number or a text that is always there');
  if (answers.validUntil !== undefined) column(answers.table, answers.validUntil, at('validUntil'), (c) => c.type === 'date' || WHEN.includes(c.type), 'a day or a moment');
  if (parent !== null) {
    if (answers.while !== undefined) states(parent, answers.while, at('while'));
    if (answers.before !== undefined && column(parent, answers.before, at('before'), amount, 'an amount') !== undefined) readable(parent, answers.before, at('before'), false);
  }
  (answers.show ?? []).forEach((entry, i) => readable(answers.table, entry.column, at('show', i, 'column'), entry.personal === true));

  const l = answers.lines;
  column(l.table, l.via, at('lines', 'via'), (c) => c.type === 'fk' && c.references === answers.table, `a link to "${answers.table}"`);
  if (l.orderBy !== undefined) column(l.table, l.orderBy, at('lines', 'orderBy'), () => true, '');
  for (const key of ['title', 'note'] as const) {
    const ref = l[key];
    if (ref !== undefined && column(l.table, ref, at('lines', key), (c) => c.type === 'text', 'a text') !== undefined) readable(l.table, ref, at('lines', key), false);
  }
  (l.marks ?? []).forEach((ref, i) => {
    if (column(l.table, ref, at('lines', 'marks', i), (c) => c.type === 'enum' || c.type === 'bool', 'a choice') !== undefined) readable(l.table, ref, at('lines', 'marks', i), false);
  });
  for (const key of ['net', 'tax', 'gross'] as const) {
    const ref = l[key];
    if (ref !== undefined && column(l.table, ref, at('lines', key), amount, 'an amount') !== undefined) readable(l.table, ref, at('lines', key), false);
  }
  if ((l.net === undefined) !== (l.tax === undefined)) issue(at('lines', l.net === undefined ? 'net' : 'tax'), 'a line says its net amount and its tax, or neither');
  if (l.pictures !== undefined) {
    const found = column(l.table, l.pictures, at('lines', 'pictures'), (c) => c.rules?.['file'] !== undefined, 'a file column');
    const accept = (found?.rules?.['file'] as { accept?: readonly string[] } | undefined)?.accept;
    if (found !== undefined && found.rules?.['file'] !== undefined && (accept === undefined || accept.some((one) => !PICTURES.has(one)))) issue(at('lines', 'pictures'), `"${l.table}.${l.pictures}" may hold more than pictures: name the picture types in its rules.file.accept`);
  }
  if (l.choose !== undefined) states(l.table, l.choose.unless, at('lines', 'choose', 'unless'));
  if (answers.upTo !== undefined) column(answers.upTo.table, answers.upTo.column, at('upTo'), (c) => amount(c) || c.type === 'int', 'an amount');
  if (answers.terms !== undefined) column(answers.terms.table, answers.terms.column, at('terms'), (c) => c.type === 'text', 'a text');

  out.push(...recordIssues(m, answers, parent, tables, column, at));
  return out;
}

/** What else in the manifest would move a row to the answered state: Adminium makes these itself, so no gate stops them. */
function otherWays(m: AnswersManifest, answers: StatusAnswers, asked: AnswersTable): string[] {
  const out: string[] = [];
  const { to, column } = answers.state;
  const own = asked.states;
  if (own?.initial === to || own?.starts?.includes(to) === true) out.push(`a new "${asked.ref}" row may start in it: name another first state`);
  if (own?.timed?.some((one) => one.to === to) === true) out.push('a timed move ends in it');
  if (own?.supersedes?.to === to) out.push('a newer row moves the earlier ones to it (states.supersedes)');
  for (const [child, rule] of Object.entries(own?.children ?? {})) if (rule.moveOnCreate === to) out.push(`a new "${child}" row moves it there (states.children.moveOnCreate)`);
  for (const table of m.requiredSchema?.tables ?? []) {
    const points = (ref: string) => table.columns.find((one) => one.ref === ref)?.references === asked.ref;
    for (const effect of table.states?.effects ?? []) {
      const sets = isChangeEffect(effect) ? (points(effect.on.change) ? [effect.old?.set, effect.new?.set] : []) : isGiveEffect(effect) ? (giveVias(effect).some(points) ? [givingOf(effect).set] : []) : points(effect.via) ? [effect.set] : [];
      if (sets.some((set) => set?.[column] === to)) out.push(`a move of "${table.ref}" sets it (states.effects)`);
    }
  }
  // These writes do pass the gate, which refuses them: a payment taken whose row then never says so.
  if ((m.payments?.payables ?? []).some((one) => one.table === asked.ref && one.status?.column === column && [one.status.paid, one.status.refunded].includes(to))) out.push('a payment moves it there (payments.payables.status)');
  if ((m.outbox?.producers ?? []).some((one) => one.onSent?.table === asked.ref && one.onSent.set[column] === to)) out.push('a message that has gone sets it (outbox.producers.onSent)');
  return out;
}

/** The record's two tables: their columns, and that nobody but Adminium writes them. */
function recordIssues(m: AnswersManifest, answers: StatusAnswers, parent: string | null, tables: ReadonlyMap<string, AnswersTable>, column: (table: string, ref: string, path: (string | number)[], ok: (c: Column) => boolean, what: string) => Column | undefined, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const issue = (path: (string | number)[], message: string) => void out.push({ path, message });
  const { record } = answers;
  const parts = [
    { ref: record.table, path: at('record', 'table'), columns: ANSWER_RECORD_COLUMNS, links: [record.row, record.of] },
    { ref: record.lines.table, path: at('record', 'lines', 'table'), columns: ANSWER_LINE_COLUMNS, links: [record.lines.via, record.lines.of] },
  ];
  if (new Set([answers.table, answers.lines.table, record.table, record.lines.table]).size !== 4) {
    issue(at('record'), 'what is answered, its lines, the record and its lines are four tables');
    return out;
  }
  column(record.table, record.row, at('record', 'row'), (c) => c.type === 'fk' && (parent === null || c.references === parent), `a link to "${parent ?? ''}"`);
  column(record.table, record.of, at('record', 'of'), (c) => c.type === 'fk' && c.references === answers.table && c.nullable === true, `a link to "${answers.table}" that may be empty: a question is asked of the row alone`);
  column(record.lines.table, record.lines.via, at('record', 'lines', 'via'), (c) => c.type === 'fk' && c.references === record.table, `a link to "${record.table}"`);
  column(record.lines.table, record.lines.of, at('record', 'lines', 'of'), (c) => c.type === 'fk' && c.references === answers.lines.table, `a link to "${answers.lines.table}"`);
  for (const part of parts) {
    const table = tables.get(part.ref);
    if (table === undefined) {
      issue(part.path, `"${part.ref}" is not a table of this manifest`);
      continue;
    }
    for (const [name, want] of Object.entries(part.columns)) {
      const found = table.columns.find((one) => one.ref === name);
      const kind = want.values === undefined ? want.types[0]! : `enum of ${want.values.join(', ')}`;
      if (found === undefined) issue(part.path, `"${part.ref}" keeps answers, so it has a column "${name}" (${kind}${want.nullable === true ? ', may be empty' : ''})`);
      else if (!want.types.includes(found.type)) issue(part.path, `"${part.ref}.${name}" is written by Adminium as ${want.types.join(' or ')}, not ${found.type}`);
      else if (want.values !== undefined && (found.enum?.length !== want.values.length || want.values.some((value) => !found.enum!.includes(value)))) issue(part.path, `"${part.ref}.${name}" takes exactly ${want.values.map((value) => `"${value}"`).join(', ')}`);
      else if (want.nullable === true && found.nullable !== true) issue(part.path, `"${part.ref}.${name}" is written empty where there is nothing to say: make it nullable`);
      else if (want.atLeast !== undefined && found.maxLength !== undefined && found.maxLength < want.atLeast) issue(part.path, `"${part.ref}.${name}" takes up to ${String(want.atLeast)} characters: make maxLength at least that`);
      else if (want.unique === true && found.unique !== true) issue(part.path, `"${part.ref}.${name}" makes a press sent twice one answer: make it unique`);
    }
    // A formula or a copy would write its own value over what was agreed to.
    for (const found of table.columns) {
      if (part.columns[found.ref] === undefined && !part.links.includes(found.ref)) continue;
      const loud = Object.keys(found.rules ?? {}).filter((rule) => !QUIET_RULES.has(rule));
      if (loud.length > 0) issue(part.path, `"${part.ref}.${found.ref}" holds what Adminium writes, as it was given: take ${loud.map((rule) => `"${rule}"`).join(', ')} out of its rules`);
    }
    // Any further column is worked out from these, never waited for.
    for (const found of table.columns) {
      if (part.columns[found.ref] !== undefined || part.links.includes(found.ref) || found.role === 'pk') continue;
      const rules = found.rules ?? {};
      if (found.nullable !== true && (found as { default?: unknown }).default === undefined && ['formula', 'rollup', 'copy', 'stamp', 'sequence'].every((rule) => rules[rule] === undefined)) {
        issue(part.path, `"${part.ref}" is written by Adminium alone, which never fills "${found.ref}": make it nullable, give it a default or have it worked out`);
      }
    }
    // A posting or a limit would run inside the stranger's own save; the rows an answer makes afterwards carry them.
    for (const [key, what] of [['postings', 'hands rows to an add-on'], ['capacity', 'counts against a limit'], ['booking', 'takes a resource for a time']] as const) {
      if (table[key] !== undefined) issue(part.path, `"${part.ref}" ${what}, and an answer is saved in the name of whoever holds the link: make the rows that do so from it with "issues"`);
    }
    const why = `"${part.ref}" is written by Adminium alone, as an answer is given`;
    (m.roles ?? []).forEach((role) => {
      const from = role.cloneFrom === undefined ? undefined : m.roles!.find((other) => other.key === role.cloneFrom);
      const grants = new Set([...(from?.permissions ?? []), ...(role.permissions ?? [])]);
      const may = WRITES.filter((action) => grants.has(`table:@${part.ref}:${action}`) || grants.has(`table:@*:${action}`));
      if (may.length > 0) issue(part.path, `${why}, so the role "${role.key}" may only read it, not ${may.join(' or ')}`);
    });
    if ((m.publicAccess ?? []).some((entry) => entry.table === part.ref && (entry.methods ?? []).some((method) => method !== 'GET'))) issue(part.path, `${why}: a public entry may only read it`);
    if ((m.issues ?? []).some((entry) => entry.make === part.ref)) issue(part.path, `${why}: "issues" may not make its rows`);
  }
  // What somebody wrote, and where the link went, are theirs: marked so, and found when they ask to be forgotten.
  const kept = tables.get(record.table);
  for (const name of PERSON_COLUMNS) {
    const found = kept?.columns.find((one) => one.ref === name);
    if (found === undefined) continue;
    if (found.rules?.['personal'] !== true) issue(at('record', 'table'), `"${record.table}.${name}" says something of a person: mark it "personal": true`);
    if ((m.people ?? []).length > 0 && !m.people!.some((entry) => entry.copies?.some((copy) => copy.addOn === undefined && copy.table === record.table && copy.column === name))) issue(at('record', 'table'), `"${record.table}.${name}" would stay when the person is erased: name it in people.copies`);
  }
  if (tables.get(answers.table)?.postings !== undefined) issue(at('table'), `"${answers.table}" hands rows to an add-on, and the answer would do so in the name of whoever holds the link: make the rows that do so from the record with "issues"`);
  return out;
}
