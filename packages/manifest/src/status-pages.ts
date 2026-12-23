// SPDX-License-Identifier: MIT
/**
 * A STATUS PAGE: how far one row has come, for whoever holds its link.
 *
 * "Where is my delivery?", "Is my bike ready?". An app or an add-on names a
 * table, the steps of one of its choice columns, and the few values the page
 * shows. Adminium serves the page (`/x/status`), makes one link a row, and
 * ends it: neither an app nor an add-on ships a screen for it.
 *
 * Whoever holds the link reads the page, with no account and no question
 * asked: a forwarded mail, a shared inbox, a borrowed phone. So:
 *  - only what is listed is shown, and a state with no step shows no step;
 *  - a secret, a code, a staff member, a file, a place on the map and a link
 *    to another row are never shown;
 *  - a column holding personal data is shown only when its entry says so
 *    (`personal: true`), and the install names it to the owner. A name that
 *    reads as personal counts as personal here even where the column says
 *    otherwise (`rules.personal: false`): that mark is for staff's screens;
 *  - a table whose rows are private, read by name, logged or special has no
 *    page at all;
 *  - a link ends: some days after a moment of the row (`until`), and never
 *    later than {@link STATUS_LINK_DAYS_MAX} days after it was made.
 *
 * The page is read only, but for what its `answers` ask (`status-answers.ts`). Pure.
 */
import { z } from 'zod';

import { isCodeColumn, ONLY_WITH, type EmailTemplate, type Outbox, type StatusLinkKind } from './outbox.js';
import { blocksShownFor, placeholdersIn, showWhenOf } from './placeholders.js';
import { hiddenFromStaff, personalColumn } from './public-access.js';
import { labelsSchema, refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { statusAnswerIssues, statusAnswersSchema, statusPaySchema } from './status-answers.js';
import type { TextTemplate } from './text-messages.js';

/** The most status pages one manifest declares. */
export const STATUS_PAGES_MAX = 4;
/** How long a link works after its `until` moment when the page says no other number, in days. */
export const STATUS_LINK_DAYS = 30;
/** The longest a link ever works, from when it was made and from its `until` moment alike, in days. */
export const STATUS_LINK_DAYS_MAX = 365;
/** The most lines a page draws. */
export const STATUS_LINES_MAX = 100;
/** The name a template prints the link under (`outbox.statusLinks`). */
export const STATUS_LINK_VARIABLE = 'status_link';

const stepSchema = z
  .object({
    /** The values of the step column that mean this step. */
    in: z.array(z.string().min(1).max(64)).min(1).max(16),
    label: labelsSchema,
    /** When it was reached: a moment or a day of the row. */
    at: refSchema.optional(),
  })
  .strict();

const stepsSchema = z
  .object({
    column: refSchema,
    /** The way of a row that goes well, in order. */
    path: z.array(stepSchema).min(1).max(10),
    /** Where it ends otherwise: cancelled, not delivered. */
    stopped: z.array(stepSchema).min(1).max(6).optional(),
  })
  .strict();
export type StatusSteps = z.infer<typeof stepsSchema>;

const shownSchema = z
  .object({
    column: refSchema,
    /** The end of a window that starts in `column` (`window_from`, `window_to`). */
    to: refSchema.optional(),
    label: labelsSchema,
    /** The column holds personal data, and whoever holds the link may read it. */
    personal: z.literal(true).optional(),
  })
  .strict();
export type StatusShown = z.infer<typeof shownSchema>;

export const statusPageSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'a page id is kebab-case'),
    /** The table one row of which a link opens. */
    table: refSchema,
    title: labelsSchema,
    /** How far the row is. Left out where its lines say it, each of itself: a visit with three bikes. */
    steps: stepsSchema.optional(),
    show: z.array(shownSchema).min(1).max(16).optional(),
    /** Rows of a child table under it: the parcels, the parts, each with its own `steps` where it has any. */
    lines: z.object({ table: refSchema, via: refSchema, steps: stepsSchema.optional(), show: z.array(shownSchema).min(1).max(5) }).strict().optional(),
    /** What the reader says yes or no to (see `status-answers.ts`). */
    answers: statusAnswersSchema.optional(),
    /** What the row owes, with a button to the pay page: rows of a payable table that link to it. */
    pay: statusPaySchema.optional(),
    /** The column holding the reader's language. */
    language: refSchema.optional(),
    /** Whose row it is: a link of the row. Named, a link stops as soon as the row is somebody else's. */
    person: refSchema.optional(),
    /** The link works until so many days after this moment is filled. While it is empty the link works, up to a year. */
    until: z.object({ after: refSchema, days: z.number().int().min(1).max(STATUS_LINK_DAYS_MAX).optional() }).strict(),
  })
  .strict();
export type StatusPage = z.infer<typeof statusPageSchema>;

export const statusPagesSchema = z.array(statusPageSchema).min(1).max(STATUS_PAGES_MAX);

type Column = ColumnShape & { rules?: Record<string, unknown> | undefined };

interface StatusTable {
  ref: string;
  columns: readonly Column[];
  private?: unknown;
  access?: unknown;
  readLog?: unknown;
  special?: unknown;
}

interface StatusManifest {
  statusPages?: readonly StatusPage[] | undefined;
  outbox?: Outbox | undefined;
  emailTemplates?: readonly Pick<EmailTemplate, 'key' | 'locales'>[] | undefined;
  textTemplates?: readonly Pick<TextTemplate, 'key' | 'locales'>[] | undefined;
  requiredSchema?: { tables: readonly StatusTable[] } | undefined;
}

/** Whether a template's words print the status link. */
const printsStatusLink = (template: unknown): boolean => placeholdersIn(JSON.stringify(template)).some((one) => one.name === STATUS_LINK_VARIABLE);

/** Whether one value of a block needs the link: read bare, or as an address that is not the link whole. */
function readsLink(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((one) => readsLink(one, key));
  if (typeof value === 'object' && value !== null) return Object.entries(value).some(([name, one]) => readsLink(one, name));
  if (typeof value !== 'string') return false;
  const read = placeholdersIn(value).filter((one) => one.name === STATUS_LINK_VARIABLE);
  // An address is never left empty or cut short: only a backup of its own stands in for it.
  if (key === 'url') return read.some((one) => one.whole !== value.trim() || (one.backup ?? '') === '');
  return read.some((one) => one.backup === undefined);
}

/**
 * Whether an email with no `{{status_link}}` would have a hole in it: a
 * sentence cut short, an address of nothing, or no words at all. What is tied
 * to the link (`showWhen`, `onlyWith`) is gone by then, `{{status_link|}}`
 * prints nothing, and a button whose address is the link alone is left out by
 * the renderer. The validator warns of what the sender refuses by this.
 */
export function statusLinkNeeded(email: { subject?: unknown; preheader?: unknown; blocks: readonly unknown[]; footer?: unknown }): boolean {
  const blocks = email.blocks.filter((block) => (block as { data?: Record<string, unknown> } | null)?.data?.[ONLY_WITH] !== STATUS_LINK_VARIABLE).flatMap((block) => (showWhenOf(block)?.var === STATUS_LINK_VARIABLE ? blocksShownFor([block], {}) : [block]));
  const leftOut = (block: unknown): boolean => {
    const { block: kind, data } = block as { block?: unknown; data?: Record<string, unknown> };
    const url = kind === 'email.button' && typeof data?.['url'] === 'string' ? data['url'].trim() : '';
    const [only] = placeholdersIn(url);
    return only !== undefined && only.whole === url && only.name === STATUS_LINK_VARIABLE && (only.backup ?? '') === '';
  };
  const said = blocks.filter((block) => !leftOut(block));
  return said.length === 0 || readsLink([email.subject, email.preheader, said, email.footer], '');
}

const MOMENTS: ReadonlySet<string> = new Set(['timestamptz', 'timestamp', 'datetime', 'date']);
/** The kinds of value a page shows. */
const SHOWN: ReadonlySet<string> = new Set(['text', 'int', 'bigint', 'decimal', 'money', 'float', 'bool', 'enum', 'date', 'timestamptz', 'time']);

/** Whether a text with no `{{status_link}}` would have a hole in it: it prints the link with no backup, or says nothing else. */
export function textNeedsStatusLink(body: string): boolean {
  const read = placeholdersIn(body).filter((one) => one.name === STATUS_LINK_VARIABLE);
  return read.some((one) => one.backup === undefined) || read.reduce((rest, one) => rest.replace(one.whole, one.backup ?? ''), body).trim() === '';
}

/** Why no status page ever shows a column, marked or not; null when one may. */
export function neverOnStatusPage(column: Pick<Column, 'type' | 'role' | 'rules'>): string | null {
  const rules = column.rules ?? {};
  if (rules['secret'] === true) return 'a secret';
  if (isCodeColumn(column) || hiddenFromStaff(rules)) return 'a code';
  if (rules['staff'] !== undefined) return 'a member of staff';
  if (rules['file'] !== undefined) return 'a file';
  if (column.type === 'fk') return 'a link to another row: show a column of this table that holds its name';
  if (column.role === 'pk' || !SHOWN.has(column.type)) return `kept as ${column.role === 'pk' ? 'a key' : column.type}`;
  return null;
}

/** Whether a status page takes a column for personal data: marked so, or named so, whatever `rules.personal: false` says. */
function personalHere(table: StatusTable, ref: string): boolean {
  const columns = table.columns.map((one) => (one.rules?.['personal'] === false ? { ...one, rules: { ...one.rules, personal: undefined } } : one));
  return personalColumn({ ref: table.ref, columns } as never, ref) !== null;
}

/** The columns a page reads aloud, each with its table: what a member of staff must be able to read to hand the link out. */
export function statusPageColumns(page: StatusPage): { table: string; column: string }[] {
  const shown = (table: string, entries: readonly StatusShown[]) => entries.flatMap((entry) => [entry.column, ...(entry.to === undefined ? [] : [entry.to])].map((column) => ({ table, column })));
  return [
    ...stepColumns(page.steps).map((column) => ({ table: page.table, column })),
    ...shown(page.table, page.show ?? []),
    ...(page.lines === undefined ? [] : [...stepColumns(page.lines.steps).map((column) => ({ table: page.lines!.table, column })), ...shown(page.lines.table, page.lines.show)]),
    ...answerColumns(page),
  ];
}

/** The columns a page's answers show, each with its table. */
function answerColumns(page: StatusPage): { table: string; column: string }[] {
  const { answers } = page;
  if (answers === undefined) return [];
  const { lines } = answers;
  return [
    ...[answers.version, answers.validUntil, ...(answers.show ?? []).map((entry) => entry.column)].flatMap((column) => (column === undefined ? [] : [{ table: answers.table, column }])),
    ...[lines.title, lines.note, ...(lines.marks ?? []), lines.pictures, lines.net, lines.tax, lines.gross].flatMap((column) => (column === undefined ? [] : [{ table: lines.table, column }])),
  ];
}

/** The columns steps are read from: the choice, and when each was reached. */
export function stepColumns(steps: StatusSteps | undefined): string[] {
  return steps === undefined ? [] : [steps.column, ...[...steps.path, ...(steps.stopped ?? [])].flatMap((step) => (step.at === undefined ? [] : [step.at]))];
}

/** The personal columns the pages of a manifest show to whoever holds a link, by page: what the owner is told before an install or an update. */
export function statusPersonal(m: { statusPages?: readonly StatusPage[] | undefined }): { page: string; table: string; column: string }[] {
  const marked = (page: string, table: string, entries: readonly StatusShown[]) =>
    entries.filter((entry) => entry.personal === true).flatMap((entry) => [entry.column, ...(entry.to === undefined ? [] : [entry.to])].map((column) => ({ page, table, column })));
  return (m.statusPages ?? []).flatMap((page) => [...marked(page.id, page.table, page.show ?? []), ...(page.lines === undefined ? [] : marked(page.id, page.lines.table, page.lines.show)), ...(page.answers?.show === undefined ? [] : marked(page.id, page.answers.table, page.answers.show))]);
}

/** Everything wrong with the status pages of a manifest. */
export function statusPageIssues(m: StatusManifest, index: TableIndex): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const tables = new Map((m.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const seen = new Set<string>();
  (m.statusPages ?? []).forEach((page, p) => {
    const at = (...rest: (string | number)[]) => ['statusPages', p, ...rest];
    const issue = (path: (string | number)[], message: string) => void out.push({ path: at(...path), message });
    if (seen.has(page.id)) issue(['id'], `"${page.id}" is declared twice`);
    seen.add(page.id);

    const closed = (ref: string, path: (string | number)[]): boolean => {
      const table = tables.get(ref);
      if (table === undefined) {
        issue(path, `"${ref}" is not a table of this manifest`);
        return true;
      }
      const why = table.private === true ? 'private' : table.access !== undefined ? 'read by the people it names' : table.readLog !== undefined ? 'read-logged' : table.special !== undefined ? 'special' : null;
      if (why !== null) issue(path, `"${ref}" is ${why}: nobody reads it through a link`);
      return why !== null;
    };
    const column = (table: string, ref: string, path: (string | number)[], ok: (c: Column) => boolean, what: string): Column | undefined => {
      const found = index.column(table, ref) as Column | undefined;
      if (found === undefined) issue(path, `"${table}.${ref}" is not a column`);
      else if (!ok(found)) issue(path, `"${table}.${ref}" is not ${what}`);
      return found;
    };
    const moment = (c: Column) => MOMENTS.has(c.type);
    /** A column whoever holds the link reads: never one that is kept, and a personal one only when the page says so. */
    const readable = (table: string, ref: string, path: (string | number)[], marked: boolean) => {
      const found = index.column(table, ref) as Column | undefined;
      if (found === undefined) return issue(path, `"${table}.${ref}" is not a column`);
      const never = neverOnStatusPage(found);
      if (never !== null) return issue(path, `"${table}.${ref}" is ${never}, and a status page never shows one`);
      if (!marked && personalHere(tables.get(table)!, ref)) {
        issue(path, `"${table}.${ref}" holds personal data, and whoever holds the link reads the page: leave it out, or say "personal": true and the owner is told at install`);
      }
    };
    const shown = (table: string, entries: readonly StatusShown[], path: (string | number)[]) =>
      entries.forEach((entry, i) => {
        readable(table, entry.column, [...path, i, 'column'], entry.personal === true);
        if (entry.to === undefined) return;
        readable(table, entry.to, [...path, i, 'to'], entry.personal === true);
        const [from, to] = [index.column(table, entry.column), index.column(table, entry.to)];
        const window = (type: string) => type === 'time' || MOMENTS.has(type);
        if (from !== undefined && to !== undefined && (from.type !== to.type || !window(from.type))) issue([...path, i, 'to'], `a window runs between two times, two days or two moments: "${entry.column}" is ${from.type} and "${entry.to}" is ${to.type}`);
      });

    const stepped = (table: string, steps: StatusSteps, path: (string | number)[]) => {
      const choice = column(table, steps.column, [...path, 'column'], (c) => c.type === 'enum', 'a choice of states');
      if (choice !== undefined && personalHere(tables.get(table)!, steps.column)) issue([...path, 'column'], `"${table}.${steps.column}" holds personal data: it is no step of a page anyone with the link reads`);
      const taken = new Set<string>();
      for (const part of ['path', 'stopped'] as const) {
        (steps[part] ?? []).forEach((step, s) => {
          for (const value of step.in) {
            if (choice?.type === 'enum' && !(choice.enum ?? []).includes(value)) issue([...path, part, s, 'in'], `"${value}" is not one of "${steps.column}"'s values`);
            if (taken.has(value)) issue([...path, part, s, 'in'], `"${value}" is a step already`);
            taken.add(value);
          }
          if (step.at !== undefined && column(table, step.at, [...path, part, s, 'at'], moment, 'a day or a moment') !== undefined) readable(table, step.at, [...path, part, s, 'at'], false);
        });
      }
    };

    if (closed(page.table, ['table'])) return;
    if (page.steps !== undefined) stepped(page.table, page.steps, ['steps']);
    else if (page.lines?.steps === undefined) issue(['steps'], 'a status page says how far something is: give the row "steps", or its lines');
    shown(page.table, page.show ?? [], ['show']);
    if (page.lines !== undefined && !closed(page.lines.table, ['lines', 'table'])) {
      column(page.lines.table, page.lines.via, ['lines', 'via'], (c) => c.type === 'fk' && c.references === page.table, `a link to "${page.table}"`);
      if (page.lines.steps !== undefined) stepped(page.lines.table, page.lines.steps, ['lines', 'steps']);
      shown(page.lines.table, page.lines.show, ['lines', 'show']);
    }
    out.push(...statusAnswerIssues(m as never, page, index, readable, closed).map((one) => ({ ...one, path: at(...one.path) })));
    if (page.language !== undefined) column(page.table, page.language, ['language'], (c) => c.type === 'text' || c.type === 'enum', 'a text or a choice');
    if (page.person !== undefined) column(page.table, page.person, ['person'], (c) => c.type === 'fk', 'a link to whose row it is');
    column(page.table, page.until.after, ['until', 'after'], (c) => moment(c) && c.nullable === true, 'a day or a moment that may be empty: a link works on while it is');
  });
  out.push(...statusLinkIssues(m, index));
  return out;
}

/** The outbox column naming the row a kind's link opens, or why it cannot be told. */
export function statusLinkColumn(m: Pick<StatusManifest, 'statusPages' | 'outbox'>, entry: StatusLinkKind, index: Pick<TableIndex, 'column'>): { column: string } | { why: string } {
  const page = (m.statusPages ?? []).find((one) => one.id === entry.page);
  if (page === undefined || m.outbox === undefined) return { why: `"${entry.page}" is not one of the statusPages` };
  const outbox = m.outbox;
  const links = Object.entries(outbox.links ?? {}).filter(([, column]) => index.column(outbox.table, column)?.references === page.table);
  if (entry.link !== undefined) {
    const named = links.find(([name]) => name === entry.link);
    return named === undefined ? { why: `"${entry.link}" is not a link of the outbox to "${page.table}"` } : { column: named[1] };
  }
  if (links.length === 0) return { why: `the outbox has no link to "${page.table}", so a message could not say which row its status link opens` };
  if (links.length > 1) return { why: `the outbox has several links to "${page.table}" (${links.map(([name]) => name).join(', ')}): name the one with "link"` };
  return { column: links[0]![1] };
}

/**
 * Whoever holds the link reads the page, so a message carries it only to an
 * address the page's row holds or one of its people does. What can be told
 * from the manifest is refused here; the rest as the message goes.
 */
function addressIssues(m: StatusManifest, entry: StatusLinkKind, index: Pick<TableIndex, 'column'>): { of: 'kind' | 'page'; message: string }[] {
  const box = m.outbox!;
  const page = m.statusPages!.find((one) => one.id === entry.page)!;
  const columns = m.requiredSchema?.tables.find((table) => table.ref === page.table)?.columns ?? [];
  // Where the page names its person, their row and the page's own are the only ones: another row it links (a supplier) is somebody else's.
  const person = page.person === undefined ? undefined : columns.find((column) => column.ref === page.person)?.references;
  const ofRow = (table: string | undefined) =>
    table !== undefined && (table === page.table || (page.person === undefined ? columns.some((column) => column.type === 'fk' && column.references === table) : person === table));
  const linked = (table: string | undefined) => page.person !== undefined && columns.some((column) => column.type === 'fk' && column.references === table);
  const others = (table: string) => `"${entry.kind}" goes to an address of "${table}", and "${page.id}" is about its "person" ("${page.person!}"): a status link goes only to that person, or to an address on the row itself`;
  const out: { of: 'kind' | 'page'; message: string }[] = [];
  const producers = (box.producers ?? []).filter((producer) => producer.kind === entry.kind);
  let toPerson = producers.length === 0;
  for (const producer of producers) {
    if (producer.staff !== undefined || (producer.recipient !== undefined && 'setting' in producer.recipient)) {
      out.push({ of: 'kind', message: `"${entry.kind}" goes to ${producer.staff !== undefined ? 'staff' : 'an address a setting holds'}, and a status link goes only to the person its row is about` });
    } else if (producer.recipient !== undefined) {
      const holds = index.column(box.table, producer.link)?.references;
      if (!ofRow(holds)) out.push({ of: 'page', message: linked(holds) ? others(holds!) : `"${entry.kind}" goes to an address of "${holds ?? producer.link}", which "${page.table}" does not link to: its status link would go to somebody the page is not about` });
    } else toPerson = true;
  }
  if (!toPerson) return out;
  const { recipient } = box;
  const back = recipient.fallback === undefined ? undefined : index.column(box.table, recipient.fallback.via)?.references;
  if (!ofRow(recipient.table) && !ofRow(back)) {
    out.push({ of: 'page', message: linked(recipient.table) ? others(recipient.table) : `"${page.table}" does not link to "${recipient.table}", where the outbox reads the address: the status link of "${entry.kind}" would go to somebody the page is not about` });
  } else if (recipient.table !== page.table && ofRow(recipient.table) && page.person === undefined) {
    out.push({ of: 'page', message: `"${page.id}" says no "person": name the link of "${page.table}" to "${recipient.table}", so that a link stops when the row is given to somebody else` });
  }
  return out;
}

/** Advice about a kind that may go without its link (`orWithout`), and would not: its words need the link, or its log cannot say so. */
export function statusLinkWarnings(m: Pick<StatusManifest, 'outbox' | 'emailTemplates' | 'textTemplates'>): ReferenceIssue[] {
  const box = m.outbox;
  const out: ReferenceIssue[] = [];
  (box?.statusLinks ?? []).forEach((entry, i) => {
    if (entry.orWithout !== true) return;
    const path = ['outbox', 'statusLinks', i, 'orWithout'];
    if (box!.columns.error === undefined) out.push({ path, message: `"${entry.kind}" may go without its status link, and the outbox names no "error" column: nobody could read that it did, and why` });
    const text = box!.channels?.[entry.kind] === 'sms';
    const key = box!.kinds[entry.kind];
    const template = (text ? m.textTemplates : m.emailTemplates)?.find((one) => one.key === key);
    const needed = Object.entries(template?.locales ?? {}).filter(([, content]) => ('body' in content ? textNeedsStatusLink(content.body) : statusLinkNeeded(content))).map(([locale]) => locale);
    if (needed.length === 0) return;
    const how = text ? `write {{${STATUS_LINK_VARIABLE}|}}, which then prints nothing, beside words that hold without it` : `put what needs it in a block of its own with showWhen or onlyWith "${STATUS_LINK_VARIABLE}", or write {{${STATUS_LINK_VARIABLE}|}} where it may print nothing`;
    out.push({ path, message: `"${String(key)}" (${needed.join(', ')}) cannot do without {{${STATUS_LINK_VARIABLE}}}, so "${entry.kind}" is not sent where nobody could open the link: ${how}` });
  });
  return out;
}

function statusLinkIssues(m: StatusManifest, index: TableIndex): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const box = m.outbox;
  const seen = new Set<string>();
  (box?.statusLinks ?? []).forEach((entry, i) => {
    const issue = (key: string, message: string) => void out.push({ path: ['outbox', 'statusLinks', i, key], message });
    if (seen.has(entry.kind)) issue('kind', `"${entry.kind}" is named twice: a message carries one status link`);
    seen.add(entry.kind);
    if (box!.kinds[entry.kind] === undefined) issue('kind', `"${entry.kind}" is not one of the outbox's kinds`);
    const found = statusLinkColumn(m, entry, index);
    if ('why' in found) issue(entry.link === undefined ? 'page' : 'link', found.why);
    else for (const why of addressIssues(m, entry, index)) issue(why.of, why.message);
    // A text is read on a locked screen and kept by the carrier, and its number may be somebody else's by now.
    const personal = box!.channels?.[entry.kind] === 'sms' ? statusPersonal({ statusPages: (m.statusPages ?? []).filter((page) => page.id === entry.page) }) : [];
    if (personal.length > 0) {
      issue('page', `"${entry.kind}" is a text, and "${entry.page}" shows personal data (${personal.map((one) => `${one.table}.${one.column}`).join(', ')}): a text is not private, so it links only to a page that shows none`);
    }
  });
  // The link is filled for the kinds named and for no other: a template that prints it for another would be sent with a hole.
  const named = new Set((box?.statusLinks ?? []).map((entry) => entry.kind));
  const kinds = Object.entries(box?.kinds ?? {});
  for (const block of ['emailTemplates', 'textTemplates'] as const) {
    (m[block] ?? []).forEach((template, t) => {
      const sent = kinds.filter(([kind, key]) => key === template.key && (box!.channels?.[kind] === 'sms') === (block === 'textTemplates')).map(([kind]) => kind);
      const prints = printsStatusLink(template);
      const missing = prints ? sent.filter((kind) => !named.has(kind)) : [];
      if (missing.length > 0 || (prints && sent.length === 0)) out.push({ path: [block, t], message: `"${template.key}" prints {{${STATUS_LINK_VARIABLE}}}, which is filled only for a kind the outbox names in statusLinks${missing.length > 0 ? `: name "${missing.join('", "')}" there` : ''}` });
      for (const kind of prints ? [] : sent.filter((one) => named.has(one))) {
        out.push({ path: ['outbox', 'statusLinks', box!.statusLinks!.findIndex((entry) => entry.kind === kind), 'kind'], message: `"${kind}" is sent with "${template.key}", which prints no {{${STATUS_LINK_VARIABLE}}}` });
      }
    });
  }
  return out;
}
