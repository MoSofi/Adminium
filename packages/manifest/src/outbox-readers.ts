// SPDX-License-Identifier: MIT
/**
 * MAIL THAT HOLDS ONLY WHAT ITS READER MAY READ: the words an outbox and its
 * templates use to be judged as a signed-in person's page is.
 *
 *  - `readsAs` on a producer names a public entry: the message goes only if
 *    its reader may read the row it is about through that entry, asked when
 *    the message goes.
 *  - `from: { entry }` on an `email.rows` block lists the rows that reader
 *    would see on that entry's page, now.
 *  - `except` leaves people out: the writer of the row, and whoever has a row
 *    of the app's own naming both (somebody who hid the writer).
 *  - `onlyWithRows` sends nothing when every such list is empty.
 *
 * Here are their shapes and what is wrong with a manifest that uses them. The
 * server judges with the entry's own read (`outbox/as-reader.ts`).
 */
import { z } from 'zod';

import { placeholderPattern } from './placeholders.js';
import { refSchema, type ReferenceIssue, type TableIndex } from './refs.js';

/** The most lists of a reader's own rows one mail holds: each is a page read for each reader. */
export const READER_LISTS_MOST = 2;

const entryNameSchema = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'the name of a public entry');

/**
 * Who is left out of a message (or of a reader's list): `{ is }` whoever a
 * column of the row names, or everybody with a row of `table` whose `person`
 * is the reader and whose `other` is what that column holds.
 */
const exceptOneSchema = z.union([
  z.object({ is: refSchema }).strict(),
  z.object({ table: refSchema, person: refSchema, other: refSchema, is: refSchema }).strict(),
]);
export type Except = z.infer<typeof exceptOneSchema>;
export const exceptSchema = z.array(exceptOneSchema).min(1).max(4);

/** A page of a public entry as the mail's reader sees it (`email.rows` → `from`). */
export const readerRowsFromSchema = z
  .object({
    entry: entryNameSchema,
    /** Only rows that name the row one of the outbox's links names (the answers to one post): the entry's column that does. */
    under: z.object({ link: z.string().regex(/^[a-z][a-z_]*$/, 'a link name is snake_case'), via: refSchema }).strict().optional(),
    /** Only rows whose moment is within so many days. */
    since: z.object({ column: refSchema, days: z.number().int().min(1).max(60) }).strict().optional(),
    orderBy: z.string().regex(/^[a-z][a-z0-9_]*(?:\.(?:asc|desc))?$/, 'a column, or <column>.desc').optional(),
    limit: z.number().int().min(1).max(50).optional(),
    except: exceptSchema.optional(),
  })
  .strict();
export type ReaderRowsFrom = z.infer<typeof readerRowsFromSchema>;

/** The same as an install keeps it: the table of a link that leaves people out goes by its name in the database (`public.hidden_people`). */
export const storedReaderRowsSchema = readerRowsFromSchema.extend({
  except: z
    .array(z.union([z.object({ is: refSchema }).strict(), z.object({ table: z.string().min(1).max(256), person: refSchema, other: refSchema, is: refSchema }).strict()]))
    .min(1)
    .max(4)
    .optional(),
});

/** The words of a producer that is judged for its reader. */
export const readerProducerWords = {
  /**
   * A public entry, by its `name`: the message goes only if its reader may
   * read the row it is about through that entry, asked when the message goes.
   * Somebody whose membership has ended, or a row hidden since, gets nothing.
   */
  readsAs: entryNameSchema.optional(),
  /** Who gets none: whoever a column of the producing row names, and whoever has a row naming both. */
  except: exceptSchema.optional(),
  /** Not sent when every list of the reader's own rows in it is empty. */
  onlyWithRows: z.literal(true).optional(),
};

/** What these checks read of a public entry. */
interface EntryShape {
  table: string;
  name?: string | undefined;
  key?: string | undefined;
  methods: readonly string[];
  kind?: string | undefined;
  level?: string | undefined;
  claim?: unknown;
  claimedBy?: { optional?: unknown } | undefined;
  visibleWith?: unknown;
  holds?: unknown;
  heldBy?: unknown;
  family?: unknown;
  ofStaff?: unknown;
  unlockBy?: unknown;
  select?: readonly string[] | undefined;
  withhold?: { columns?: readonly string[] } | undefined;
}

interface ProducerShape {
  kind: string;
  link: string;
  readsAs?: string | undefined;
  except?: readonly Except[] | undefined;
  onlyWithRows?: true | undefined;
  staff?: unknown;
  recipient?: unknown;
  was?: unknown;
}

interface TemplateShape {
  key: string;
  attach?: unknown;
  locales: Readonly<Record<string, { subject?: string; preheader?: string | undefined; footer?: string | undefined; blocks: readonly { block: string; data?: Record<string, unknown> | undefined }[] }>>;
}

interface BoxShape {
  table: string;
  recipient: { table: string; email?: string | undefined };
  links?: Readonly<Record<string, string>> | undefined;
  kinds: Readonly<Record<string, string>>;
  channels?: Readonly<Record<string, string>> | undefined;
  producers?: readonly ProducerShape[] | undefined;
}

const CUSTOMER = 'customer';
type Path = (string | number)[];

const textsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(textsOf) : typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsOf) : [];

const namesIn = (value: unknown): string[] => textsOf(value).flatMap((text) => [...text.matchAll(placeholderPattern())].map((match) => match[1]!));

/** A block's list of a reader's own rows, or null for any other block. */
export function readerRowsOf(block: { block: string; data?: Record<string, unknown> | undefined }): Record<string, unknown> | null {
  const from = block.block === 'email.rows' ? block.data?.['from'] : undefined;
  return typeof from === 'object' && from !== null && 'entry' in from ? (from as Record<string, unknown>) : null;
}

/**
 * The entry a mail is judged by, or why it cannot be: one read of rows on the
 * customer key, by whoever signed in with an emailed link, whose rows are
 * theirs by a claim, a parent or what they hold, and nothing a mail's reader
 * cannot show (a typed code, a staff member's screen, a family link).
 */
function readerEntry(entries: readonly EntryShape[], name: string, box: BoxShape): { entry: EntryShape } | { why: string } {
  const entry = entries.find((one) => one.name === name && (one.key ?? CUSTOMER) === CUSTOMER);
  if (entry === undefined) return { why: `"${name}" is not the name of a public entry on the customer key` };
  if (!entry.methods.includes('GET') || entry.kind === 'availability') return { why: `the entry "${name}" reads no rows (GET)` };
  if (entry.claim !== undefined || (entry.claimedBy === undefined && entry.visibleWith === undefined && entry.holds === undefined)) {
    return { why: `the entry "${name}" does not ask who reads it (claimedBy, visibleWith or holds), so a mail is not judged by it` };
  }
  if (entry.level !== 'verified') return { why: `the entry "${name}" is not read at level "verified"` };
  for (const word of ['unlockBy', 'ofStaff', 'family', 'heldBy'] as const) {
    if (entry[word] !== undefined) return { why: `the entry "${name}" asks for more than who signed in (${word}), which a mail's reader cannot show` };
  }
  const signsIn = entries.find((one) => {
    const claim = one.claim as { verify?: unknown; email?: unknown } | undefined;
    return (one.key ?? CUSTOMER) === CUSTOMER && claim?.verify === 'email-link';
  });
  if (signsIn === undefined || signsIn.table !== box.recipient.table || (signsIn.claim as { email?: unknown }).email !== box.recipient.email) {
    return { why: `a mail is judged for the person its address signs in: the outbox writes to "${box.recipient.table}.${String(box.recipient.email)}", and the customer key signs in ${signsIn === undefined ? 'nobody by an emailed link' : `"${signsIn.table}.${String((signsIn.claim as { email?: unknown }).email)}"`}` };
  }
  return { entry };
}

/** What is wrong with an `except`, on rows of `table`. */
function exceptIssues(except: readonly Except[], table: string, box: BoxShape, index: TableIndex, path: Path): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  except.forEach((one, i) => {
    const said = index.column(table, one.is);
    if (said === undefined) {
      out.push({ path: [...path, i, 'is'], message: `"${table}" has no column "${one.is}"` });
      return;
    }
    if (!('table' in one)) {
      if (said.type !== 'fk' || said.references !== box.recipient.table) out.push({ path: [...path, i, 'is'], message: `"${table}.${one.is}" does not name one of "${box.recipient.table}", who the message goes to` });
      return;
    }
    if (index.table(one.table) === undefined) {
      out.push({ path: [...path, i, 'table'], message: `"${one.table}" is not a table of this app` });
      return;
    }
    const person = index.column(one.table, one.person);
    if (person?.type !== 'fk' || person.references !== box.recipient.table) out.push({ path: [...path, i, 'person'], message: `"${one.table}.${one.person}" does not name one of "${box.recipient.table}", who the message goes to` });
    const other = index.column(one.table, one.other);
    if (other === undefined) out.push({ path: [...path, i, 'other'], message: `"${one.table}" has no column "${one.other}"` });
    else if (said.type !== 'fk' || other.type !== 'fk' || other.references !== said.references) {
      out.push({ path: [...path, i, 'other'], message: `"${one.table}.${one.other}" and "${table}.${one.is}" do not name rows of the same table, so the two never agree` });
    }
  });
  return out;
}

/** The most lists of a reader's own rows one language of a template has. */
const listsOf = (template: TemplateShape | undefined): number =>
  Math.max(0, ...Object.values(template?.locales ?? {}).map((content) => content.blocks.filter((block) => readerRowsOf(block) !== null).length));

/** Advice about a mail sent by the clock that lists what its reader may read, and goes all the same when that is nothing. */
export function emptyMailWarnings(box: BoxShape | undefined, templates: readonly TemplateShape[]): ReferenceIssue[] {
  return (box?.producers ?? []).flatMap((producer, p) => {
    if ((producer as { every?: unknown }).every === undefined || producer.readsAs !== undefined || producer.onlyWithRows === true) return [];
    const key = box?.kinds[producer.kind];
    if (listsOf(templates.find((template) => template.key === key)) === 0) return [];
    return [{
      path: ['outbox', 'producers', p, 'every'],
      message: `the email "${String(key)}" lists its reader's own rows, and goes also to somebody who has none, such as a member who left: say onlyWithRows, unless its other words are for them too`,
    }];
  });
}

/** Everything wrong with the outbox's words for a reader, and with the lists its templates read as one. */
export function readerMailIssues(
  input: { entries: readonly EntryShape[]; box: BoxShape; templates: readonly TemplateShape[]; index: TableIndex; unlisted: (table: string, column: string) => string | null },
): ReferenceIssue[] {
  const { entries, box, templates, index } = input;
  const out: ReferenceIssue[] = [];
  const links = box.links ?? {};
  const templateOf = (kind: string) => templates.find((template) => template.key === box.kinds[kind]);

  (box.producers ?? []).forEach((producer, p) => {
    const at = (...rest: Path): Path => ['outbox', 'producers', p, ...rest];
    const template = templateOf(producer.kind);
    const judged = producer.readsAs !== undefined ? 'readsAs' : producer.except !== undefined ? 'except' : producer.onlyWithRows !== undefined ? 'onlyWithRows' : listsOf(template) > 0 ? 'link' : null;
    if (judged === null) return;
    const what = judged === 'link' ? `the email "${String(template?.key)}" lists rows as its reader sees them, so it` : `a message with ${judged}`;
    if (box.channels?.[producer.kind] === 'sms') out.push({ path: at(judged), message: `${what} is an email, not a text message` });
    for (const other of ['staff', 'recipient'] as const) {
      if (producer[other] !== undefined) out.push({ path: at(judged), message: `${what} goes to the person on file who signs in with that address, never to ${other === 'staff' ? 'staff' : 'an address named here'}` });
    }
    if ('onDelete' in producer) out.push({ path: at(judged), message: `${what} is judged by a row that is there: a removed one can be read by nobody` });

    const source = (['onCreate', 'onChange', 'before', 'every'] as const).map((word) => (producer as unknown as Record<string, { table: string; via?: string } | undefined>)[word]).find((one) => one !== undefined);
    if (producer.except !== undefined && source !== undefined) out.push(...exceptIssues(producer.except, source.table, box, index, at('except')));
    if (producer.onlyWithRows === true && listsOf(template) === 0) {
      out.push({ path: at('onlyWithRows'), message: `the email "${String(box.kinds[producer.kind])}" lists no rows of its reader's (an email.rows block with from.entry)` });
    }

    if (producer.readsAs === undefined) return;
    const found = readerEntry(entries, producer.readsAs, box);
    if ('why' in found) {
      out.push({ path: at('readsAs'), message: found.why });
      return;
    }
    const linked = index.column(box.table, producer.link)?.references;
    if (linked !== undefined && linked !== found.entry.table) {
      out.push({ path: at('readsAs'), message: `the entry "${producer.readsAs}" reads "${found.entry.table}", and the message is about a row of "${linked}"` });
      return;
    }
    if (producer.was !== undefined) out.push({ path: at('was'), message: 'a message judged for its reader (readsAs) keeps nothing of what the row was: that is read past the entry' });
    if (template === undefined) return;
    const t = templates.indexOf(template);
    if (template.attach !== undefined) out.push({ path: ['emailTemplates', t, 'attach'], message: `the email of "${producer.kind}" is judged for its reader (readsAs), so it carries no document: a document is drawn past the entry` });
    for (const [locale, content] of Object.entries(template.locales)) {
      content.blocks.forEach((block, b) => {
        if (block.block === 'email.rows' && readerRowsOf(block) === null) {
          out.push({ path: ['emailTemplates', t, 'locales', locale, 'blocks', b, 'data', 'from'], message: `the email of "${producer.kind}" is judged for its reader (readsAs), so its lists are their own rows: from: { "entry", "under" }` });
        }
      });
    }
    // What it prints of that row is what the entry shows of it.
    const shown = new Set(found.entry.select ?? []);
    const named = Object.entries(links).filter(([, column]) => column === producer.link).map(([name]) => name);
    // Rows the mail could print past the entry: another link's, and what a linked row points at, under its own name.
    const reached = new Set(Object.keys(links).filter((name) => !named.includes(name)));
    for (const column of Object.values(links)) {
      const table = index.column(box.table, column)?.references;
      for (const one of table === undefined ? [] : (index.table(table)?.columns ?? [])) if (one.type === 'fk' && one.ref.endsWith('_id') && links[one.ref.slice(0, -3)] === undefined) reached.add(one.ref.slice(0, -3));
    }
    for (const [locale, content] of Object.entries(template.locales)) {
      const said = new Set(
        namesIn([content.subject, content.preheader, content.footer, content.blocks]).flatMap((name) => {
          const [head, column, next] = name.split('.');
          const hop = named.includes(head!) && column !== undefined && next !== undefined && !index.has(linked!, column) && index.column(linked!, `${column}_id`)?.type === 'fk';
          if (hop || (reached.has(head!) && column !== undefined)) {
            out.push({ path: ['emailTemplates', t, 'locales', locale], message: `the email of "${producer.kind}" is judged for its reader (readsAs), so it prints the row it is about and nothing of another: "${name}" is read past the entry` });
            return [];
          }
          if (!named.includes(head!) || column === undefined) return [];
          if (column === 'time_range') return ['starts_at', 'ends_at'].filter((one) => index.has(linked!, one));
          return index.has(linked!, column) ? [column] : [];
        }),
      );
      for (const column of said) {
        if (!shown.has(column)) out.push({ path: ['emailTemplates', t, 'locales', locale], message: `the email of "${producer.kind}" is judged for its reader by the entry "${producer.readsAs}", which does not show "${column}": it prints only what the entry's select lists` });
      }
    }
  });

  templates.forEach((template, t) => {
    if (listsOf(template) > READER_LISTS_MOST) out.push({ path: ['emailTemplates', t, 'locales'], message: `an email lists at most ${String(READER_LISTS_MOST)} pages of its reader's rows` });
    for (const [locale, content] of Object.entries(template.locales)) {
      content.blocks.forEach((block, b) => {
        const raw = readerRowsOf(block);
        if (raw === null) return;
        const at = (...rest: Path): Path => ['emailTemplates', t, 'locales', locale, 'blocks', b, 'data', ...rest];
        const parsed = readerRowsFromSchema.safeParse(raw);
        if (!parsed.success) return; // said by the block's own shape
        const from = parsed.data;
        const found = readerEntry(entries, from.entry, box);
        if ('why' in found) {
          out.push({ path: at('from', 'entry'), message: found.why });
          return;
        }
        const { entry } = found;
        const withheld = new Set(entry.withhold?.columns ?? []);
        const shown = new Set((entry.select ?? []).filter((column) => input.unlisted(entry.table, column) === null));
        const mustShow = (column: string, path: Path, why: string): boolean => {
          if (index.column(entry.table, column) === undefined) out.push({ path, message: `"${entry.table}" has no column "${column}"` });
          else if (!shown.has(column)) out.push({ path, message: `the entry "${from.entry}" does not show "${column}", so ${why}` });
          else if (withheld.has(column)) out.push({ path, message: `the entry "${from.entry}" withholds "${column}", so ${why}` });
          else return true;
          return false;
        };
        if (from.since !== undefined && mustShow(from.since.column, at('from', 'since', 'column'), 'no list is bounded by it') && !['timestamptz', 'date'].includes(index.column(entry.table, from.since.column)!.type)) {
          out.push({ path: at('from', 'since', 'column'), message: `"${entry.table}.${from.since.column}" is no date` });
        }
        if (from.orderBy !== undefined) mustShow(from.orderBy.split('.')[0]!, at('from', 'orderBy'), 'no list is ordered by it');
        if (from.under !== undefined) {
          const column = links[from.under.link];
          const target = column === undefined ? undefined : index.column(box.table, column)?.references;
          const via = index.column(entry.table, from.under.via);
          if (column === undefined) out.push({ path: at('from', 'under', 'link'), message: `"${from.under.link}" is not one of the outbox's links` });
          else if (via?.type !== 'fk' || (target !== undefined && via.references !== target)) out.push({ path: at('from', 'under', 'via'), message: `"${entry.table}.${from.under.via}" does not point at the row "${from.under.link}" names` });
        }
        if (from.except !== undefined) out.push(...exceptIssues(from.except, entry.table, box, index, at('from', 'except')));
        if (block.data?.['joins'] !== undefined) out.push({ path: at('joins'), message: 'a list of the reader\'s own rows joins no other list: it is read through its entry alone' });
        for (const name of new Set(namesIn([block.data?.['row'], block.data?.['empty']]))) {
          if (!name.startsWith('row.')) continue;
          const column = name.split('.')[1]!;
          if (index.column(entry.table, column) === undefined) out.push({ path: at('row'), message: `{{${name}}}: "${entry.table}" has no column "${column}": a list of the reader's own rows prints the entry's columns, never another row's` });
          else mustShow(column, at('row'), `{{${name}}} is never filled`);
        }
      });
    }
  });
  return out;
}
