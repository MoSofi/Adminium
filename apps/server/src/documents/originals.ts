// SPDX-License-Identifier: MIT
/**
 * THE ONE ORIGINAL OF AN ISSUED ROW.
 *
 * A document is drawn from its row whenever somebody asks, so an invoice that
 * was paid, or whose customer moved, is another file each time. An issued
 * invoice may not be: what was sent stays what it is. For a kind whose add-on
 * says so (`originals()`), the engine keeps what the document says at the
 * moment its row is issued, has the add-on draw THE original from that
 * (`dues.ts`), keeps what comes back, and hands that file out from then on. A
 * row it saw no issue of (one of before, or of somebody's own SQL) has none.
 *
 * WHAT A ROW WAS ISSUED AS is read from the shape its table is built on
 * (`books.document`), or, for an app's invoices in a table of its own, from
 * the same words in the app's manifest (`books.invoices`): its number, and the states in which it is issued or
 * void. A credit note is a row of its own (`books.credits`): it is issued as
 * soon as it has its number, and hangs on the row of its invoice. An original belongs to one row, one kind and one number, whatever
 * else of the row changes. A key a database gives twice (SQLite counts on
 * from the last row that is there) is told apart by when the row was made and
 * whose it is ({@link rowMark}): a new row never gets an older one's document.
 *
 * WHO GETS NONE: a row of a table without books, one without a number, and a
 * document that reads anything kept from some reader (`withhold`) — one file
 * for everybody would show it.
 */
import { createHash } from 'node:crypto';

import { BOOKS_DOCUMENT_PART, booksInvoicesSchema, shapeDefinitionSchema, shapeKey, type Outbox, type BooksInvoices, type ShapeBooks } from '@adminium/manifest';
import { ENDED_ROW, appOutboxesRepo, appTablesRepo, entityKeyOf, keptRead, manifestsRepo, paymentSettingsRepo, realTableOf, type AppTableRecord, type CredentialCrypto, type DocumentProfile, type DocumentRow, type MetaDb, type RecordRef } from '@adminium/meta';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import { AppError } from '../errors.js';
import { recordPagePath } from '../pages/record-page.js';
import type { EffectiveColumn } from '../connections/effective-schema.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { outboundKey } from './outbound-key.js';
import type { IssuedState } from './provider.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { EmailLogger } from '../email/send.js';
import { recipientLocale, translatorFor, translatorIn } from '../i18n/server-i18n.js';
import { readInstant } from '../crud/moments.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { defaultSchemaOf, recordIsTable, tableIdIn } from '../installs/table-id.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { usableLanguage } from '../outbox/language.js';
import { rowOf } from '../outbox/linked-row.js';
import { NOTICE_CLAIM_PREFIX } from '../payments/notices.js';
import { withholdRulesOf } from '../public-api/withhold.js';
import { withholdsOn } from '../public-api/withholds-on.js';
import { owners } from '../public-uploads/notices.js';

const NO_SECRETS: CredentialCrypto = {
  encrypt: () => {
    throw new Error('an original reads no licence key');
  },
  decrypt: () => {
    throw new Error('an original reads no licence key');
  },
};

/** The document a credit note is written on. */
export interface CreditedDocument {
  entity: RecordRef;
  /** The number it was issued with, or null: it was not. */
  number: string | null;
  /** Which row it is, beside its key. */
  row: string | null;
  /** The credit note's own column that leads to it. */
  link: string;
}

/** What a row was issued as. */
export interface IssuedAs {
  /** The state the shape calls it, or null: a draft. */
  state: IssuedState | null;
  number: string | null;
  /** The latest moment of which it is known that it was not issued, not voided, or not written as a credit note, before it. */
  notBefore: Readonly<Record<IssuedState, number | null>>;
  /** Of a table of credit notes alone: the document this one is written on; null where it is on none that is there. */
  on?: CreditedDocument | null;
  /** Which row it is, beside its key. */
  row: string | null;
  /** The language its customer is written to in, where the app keeps one. */
  language: string | null;
}

/** A text in every language a document is written in, as an add-on hands it over. */
export type SaidInEach = Readonly<Record<string, string>>;

export interface HeldReason {
  code: string;
  about: 'customer' | 'invoice' | 'settings';
  text: SaidInEach;
}

const said = z.record(z.string().max(35), z.string().min(1).max(4000)).refine((text) => typeof text['en-US'] === 'string');
const printed = z.string().min(1).max(60).refine((number) => number === number.trim());
const reason = z.object({ code: z.string().min(1).max(60), about: z.enum(['customer', 'invoice', 'settings']), text: said, hint: z.literal(true).optional() });
const reasons = z.array(reason).max(20);
const opened = z.array(z.string().max(120)).max(60);
const mark = z.object({ format: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/).max(40), profile: z.string().min(1).max(80).nullish() });

/** What an add-on says of a document: read, never trusted to be whole. */
const listed = (value: unknown, hints: boolean): HeldReason[] => (reasons.safeParse(value).data ?? []).filter(({ hint }) => (hint === true) === hints).map(({ code, about, text }) => ({ code, about, text }));
/** What of it holds the document back. */
export const reasonsOf = (value: unknown): HeldReason[] => listed(value, false);
/** What of it is only worth a look before the document is issued. */
export const hintsOf = (value: unknown): HeldReason[] => listed(value, true);

export const saidOf = (value: unknown): SaidInEach | null => said.safeParse(value).data ?? null;

/** The add-on's mark on a drawn document: `none` where there is none, null for one that cannot be read. */
export function markOf(produced: readonly { original?: unknown }[]): { format: string; profile: string | null } | 'none' | null {
  const marked = produced.find((one) => one.original !== undefined && one.original !== null);
  if (marked === undefined) return 'none';
  const read = mark.safeParse(marked.original);
  return read.success ? { format: read.data.format, profile: read.data.profile ?? null } : null;
}

/** The number a drawn document says it prints: undefined where it says none, null for one that cannot be read or differs between its files. */
export function printedNumberOf(produced: readonly { number?: unknown }[]): string | null | undefined {
  const said = produced.map((one) => one.number).filter((number) => number !== undefined && number !== null);
  if (said.length === 0) return undefined;
  const read = printed.safeParse(said[0]);
  return read.success && said.every((number) => number === read.data) ? read.data : null;
}

/** A text in a language, by the language alone where the region is another, else in English. */
export function inLanguage(text: SaidInEach, locale: string): string {
  const tag = locale.replace(/_/g, '-');
  const near = tag.toLowerCase().startsWith('zh') ? (/-(hant|tw|hk|mo)\b/i.test(tag) ? 'zh-TW' : 'zh-CN') : Object.keys(text).find((key) => key.split('-')[0] === tag.split('-')[0]!.toLowerCase());
  return text[tag] ?? (near === undefined ? undefined : text[near]) ?? text['en-US'] ?? '';
}

/** An original as every door shows it, or null. */
export const originalView = (row: Pick<DocumentRow, 'original' | 'renderedAt' | 'createdAt'>): { format: string; profile: string | null; madeAt: number } | null =>
  row.original === null ? null : { format: row.original.format, profile: row.original.profile, madeAt: row.renderedAt ?? row.createdAt };

/** Another record's document has the number: `gone` is the day of it, where that record was deleted. In every language, as an add-on says its own. */
export async function numberTaken(meta: MetaDb, number: string, gone: { at: number; timezone: string } | null): Promise<SaidInEach> {
  const says: Record<string, string> = {};
  for (const id of BUILTIN_LOCALE_IDS) {
    const i18n = await translatorIn(meta, id);
    const tag = id.replaceAll('_', '-');
    says[tag] =
      gone === null
        ? i18n.t('files:originals.taken.other', { defaultValue: 'Another record’s document has the number {number} already.', number })
        : i18n.t('files:originals.taken.deleted', {
            defaultValue: 'The number {number} belongs to a document of {date} whose record was deleted. A number that was issued is never given again.',
            number,
            date: new Intl.DateTimeFormat(tag, { dateStyle: 'long', timeZone: gone.timezone }).format(new Date(gone.at)),
          });
  }
  return says;
}

/** The row names somebody else than the document of this number was issued to, and what it says of them cannot be taken from there. */
export async function issuedElsewhere(meta: MetaDb, number: string): Promise<SaidInEach> {
  const says: Record<string, string> = {};
  for (const id of BUILTIN_LOCALE_IDS) {
    says[id.replaceAll('_', '-')] = (await translatorIn(meta, id)).t('files:originals.elsewhere.says', {
      defaultValue: 'The document {number} was issued to somebody else than its record names now. Give the record back to them first.',
      number,
    });
  }
  return says;
}

/** A credit note waits for the document it is written on, which is held back itself. */
export async function documentFirst(meta: MetaDb, number: string): Promise<SaidInEach> {
  const says: Record<string, string> = {};
  for (const id of BUILTIN_LOCALE_IDS) {
    says[id.replaceAll('_', '-')] = (await translatorIn(meta, id)).t('files:originals.first.says', { defaultValue: 'The document {number}, which this one is written on, has not been made yet. Put that one right first.', number });
  }
  return says;
}

/** A row is not issued: its document could not be made. In the words of whoever issues it; every language is beside them, for a screen that has its own. */
export async function notIssued(meta: MetaDb, why: readonly HeldReason[], userId: string | null): Promise<AppError> {
  const locale = await recipientLocale(meta, userId);
  const opening = (await translatorFor(meta, userId)).t('files:originals.notIssued', { defaultValue: 'Not issued yet. Put this right first:' });
  return new AppError(422, 'DOCUMENT_HELD_BACK', [opening, ...why.map((one) => inLanguage(one.text, locale))].join(locale.toLowerCase().startsWith('zh') ? '' : ' '), { reasons: [...why] });
}

/** The one reason an add-on answers `check` with for a row whose original is gone. */
const MISSING = 'original-missing';

/** What is said of a row whose original is gone, or null: any other answer, or one of an add-on that does not know the question. */
export const missingOf = (value: unknown): SaidInEach | null => reasonsOf(value).find((one) => one.code === MISSING)?.text ?? null;

/** What the register keeps of a refusal (`subject.held`), or null. */
export function heldOf(subject: Readonly<Record<string, unknown>> | null): { says: SaidInEach; reasons: HeldReason[]; open: string[] } | null {
  const kept = subject?.['held'] as { says?: unknown; reasons?: unknown; open?: unknown } | null | undefined;
  const says = saidOf(kept?.says);
  return says === null ? null : { says, reasons: reasonsOf(kept?.reasons), open: opened.safeParse(kept?.open).data ?? [] };
}

/** Why a document was not drawn, for one reader (null: the server's own language): the add-on's words where it gave some. */
export async function whyNot(meta: MetaDb, outcome: { error: string; held?: { says: SaidInEach } | undefined; waiting?: true | undefined }, userId: string | null): Promise<string> {
  if (outcome.waiting === true) return (await translatorFor(meta, userId)).t('files:originals.waiting', { defaultValue: 'The document is being prepared. Try again in a moment.' });
  return outcome.held === undefined ? `The document could not be drawn: ${outcome.error}` : inLanguage(outcome.held.says, await recipientLocale(meta, userId));
}

/** What the original of a row hangs on, by a digest: one row, one kind and one number. */
export function originalKeyOf(entity: RecordRef, kind: string, number: string): string {
  return createHash('sha256').update(JSON.stringify([entity.connectionId, entity.table, entityKeyOf(entity.pk), kind, number])).digest('hex');
}

/** Whether a column says when its row was made, and never changes. */
const saysMade = (column: EffectiveColumn): boolean =>
  (column.logicalType === 'timestamptz' || column.logicalType === 'timestamp') && (column.name === 'created_at' || (column.stamp?.set === 'now' && (Array.isArray(column.stamp.on) ? column.stamp.on.every((on) => on === 'create') : column.stamp.on === 'create')));

/**
 * Which row this is, by what a row made later under the same key does not
 * share with it: the second it was made in, where its table keeps that, and
 * whose it is. Null where neither is known.
 */
export function rowMark(columns: readonly EffectiveColumn[], row: Readonly<Record<string, unknown>>, person: string | undefined): string | null {
  const column = columns.find(saysMade);
  const made = column === undefined ? null : readInstant(row[column.name]);
  const of = person === undefined ? undefined : row[person];
  const mark = { ...(made === null ? {} : { made: Math.floor(made.getTime() / 1000) }), ...(of === null || of === undefined || of === '' ? {} : { of: String(of).slice(0, 200) }) };
  return Object.keys(mark).length === 0 ? null : JSON.stringify(mark);
}

/** `kept`, of a row whose customer was changed from one to another in a save of ours; null when it does not name the first. */
export function movedMark(kept: string | null, from: unknown, to: unknown): string | null {
  if (kept === null || kept === ENDED_ROW || from === null || from === undefined) return null;
  const { of, ...rest } = JSON.parse(kept) as Record<string, unknown>;
  if (of !== String(from).slice(0, 200)) return null;
  return JSON.stringify({ ...rest, ...(to === null || to === undefined || to === '' ? {} : { of: String(to).slice(0, 200) }) });
}

/**
 * The latest moment of which it is known that the row was not issued (not
 * voided) before it, or null: when it was made, and what the server itself
 * wrote down as it was. The day on the document says nothing of that: a
 * person may write a later one on it.
 */
export function notBefore(columns: readonly EffectiveColumn[], row: Readonly<Record<string, unknown>>, words: ShapeBooks['document'], state: IssuedState): number | null {
  // A credit note is issued as it is made.
  const became = state === 'credited' ? [] : [words.when, ...(state === 'void' && words.void !== undefined ? [words.void] : [])];
  // Only where the state is one value: among several (sent, then paid) a move from one to the next stamps again, and that is no moment of issue.
  const saysWhen = (column: EffectiveColumn): boolean => {
    if (column.stamp?.set !== 'now' || column.stamp.notEarlier === true) return false;
    const triggers = Array.isArray(column.stamp.on) ? column.stamp.on : [column.stamp.on];
    return triggers.every((on) => typeof on === 'object' && 'values' in on && on.values.length === 1 && became.some((of) => of.column === on.column && of.in.length === 1 && String(of.in[0]) === String(on.values[0])));
  };
  const moments = columns.filter((column) => saysMade(column) || saysWhen(column)).map((column) => readInstant(row[column.name])?.getTime()).filter((at) => at !== undefined);
  return moments.length === 0 ? null : Math.max(...moments);
}

/** Whether two marks can be of one row: what both of them say is the same. */
export function sameRow(kept: string | null, now: string | null): boolean {
  if (kept === ENDED_ROW) return false;
  if (kept === null || now === null) return true;
  const [one, other] = [JSON.parse(kept) as Record<string, unknown>, JSON.parse(now) as Record<string, unknown>];
  return Object.keys(one).every((key) => other[key] === undefined || other[key] === one[key]);
}

/**
 * The series a kind with originals counts on, where its rows bring no number
 * of their own: the table's, not the mapping's, so an app installed again
 * goes on where it was and never gives a number twice.
 */
export function originalSeriesOf(profile: Pick<DocumentProfile, 'connectionId' | 'table' | 'kind'>): string {
  return `original:${createHash('sha256').update(JSON.stringify([profile.connectionId, profile.table, profile.kind])).digest('hex')}`;
}

/** Since when the rows of a profile's table are this table's: the app's own table by its install, any other from the start. */
export async function tableSince(meta: MetaDb, profile: DocumentProfile): Promise<number> {
  if (profile.ownerApp === null) return 0;
  const view = await loadSnapshotView(meta, profile.connectionId);
  const table = view.linkTable(profile.table);
  if (table === null) return 0;
  return (await appTablesRepo(meta).forInstall(profile.connectionId, profile.ownerApp)).find((one) => recordIsTable(one, table, view.model.defaultSchema))?.createdAt ?? 0;
}

/** The rows of a table are invoices, or the credit notes written on them. */
export type IssuingPart = 'document' | 'credits';

/** A table whose rows are issued, as the shape it is built on says it, or its app of its own table. */
export interface IssuingTable {
  part: IssuingPart;
  words: ShapeBooks;
  /** Which part of the same invoices another table of the app is, or null: none. */
  partOf: (record: Pick<AppTableRecord, 'ref' | 'builtOn'>) => IssuingPart | null;
  /** The app that made it. */
  appKey: string;
  /** The column that says whose a row is. */
  person: string | null;
}

/** What a shape says of its books, by `<add-on>/<shape>@<version>`; null: nothing. A version of a shape never changes. */
const SHAPES = new Map<string, ShapeBooks | null>();

async function wordsOfShape(meta: MetaDb, built: string): Promise<ShapeBooks | null> {
  const known = SHAPES.get(built);
  if (known !== undefined) return known;
  const addOnKey = built.split('/')[0]!;
  // key-wide: a shape and its version are the same on every copy of the add-on.
  for (const installed of await manifestsRepo(meta, NO_SECRETS).listByKey(addOnKey)) {
    for (const candidate of (installed.document as { addOn?: { shapes?: unknown[] } } | null)?.addOn?.shapes ?? []) {
      const shape = shapeDefinitionSchema.safeParse(candidate);
      if (!shape.success || shapeKey(addOnKey, shape.data) !== built) continue;
      const words = shape.data.books ?? null;
      SHAPES.set(built, words);
      return words;
    }
  }
  return null;
}

/** What an app says of invoices in a table of its own, by its install, for as long as that stays the same one. */
const OWN = new Map<string, { stamp: string; words: BooksInvoices | null }>();

async function wordsOfApp(meta: MetaDb, { manifestId }: Pick<AppTableRecord, 'manifestId'>): Promise<BooksInvoices | null> {
  if (manifestId === null) return null;
  const install = await keptRead(meta, ['adminium_manifests'], `books-of:${manifestId}`, () => meta.db.selectFrom('adminium_manifests').select(['id', 'version', 'updatedAt']).where('id', '=', manifestId).executeTakeFirst());
  if (install === undefined) return null;
  const stamp = `${install.version} ${String(install.updatedAt)}`;
  const known = OWN.get(install.id);
  if (known?.stamp === stamp) return known.words;
  const document = (await manifestsRepo(meta, NO_SECRETS).findById(install.id))?.document as { books?: { invoices?: unknown } } | undefined;
  const words = booksInvoicesSchema.safeParse(document?.books?.invoices).data ?? null;
  OWN.set(install.id, { stamp, words });
  return words;
}

/**
 * THE ONE PLACE THAT SAYS WHETHER A TABLE OF AN APP HOLDS INVOICES, and by
 * which words: the shape's, for a table built on one, and nothing else is
 * asked of it; else the app's own. Null: none.
 */
async function booksOf(meta: MetaDb, record: AppTableRecord): Promise<Pick<IssuingTable, 'part' | 'words' | 'partOf'> | null> {
  if (record.builtOn !== null) {
    // `<add-on>/<shape>@<version>#<part>`
    const [shape, on] = record.builtOn.split('#') as [string, string | undefined];
    const words = on === undefined ? null : await wordsOfShape(meta, shape);
    if (words === null) return null;
    const partOf: IssuingTable['partOf'] = ({ builtOn }) => (builtOn === `${shape}#${BOOKS_DOCUMENT_PART}` ? 'document' : words.credits !== undefined && builtOn === `${shape}#${words.credits.part}` ? 'credits' : null);
    const part = partOf(record);
    return part === null ? null : { part, words, partOf };
  }
  const words = await wordsOfApp(meta, record);
  if (words === null) return null;
  const partOf: IssuingTable['partOf'] = ({ ref, builtOn }) => (builtOn !== null ? null : ref === words.table ? 'document' : ref === words.credits?.part ? 'credits' : null);
  const part = partOf(record);
  return part === null ? null : { part, words, partOf };
}

/** Whom an app's own mails about a row are written to. */
async function recipientOf(meta: MetaDb, app: string, connectionId: string): Promise<Outbox['recipient'] | null> {
  const stored = await appOutboxesRepo(meta).findOnConnection(app, connectionId);
  return stored === null ? null : ((JSON.parse(stored.definition) as Partial<Outbox>).recipient ?? null);
}

/** What says that a row of this table is issued, or null: no row of it ever is. `app`: only as that app's table. */
export async function issuingTable(meta: MetaDb, connectionId: string, table: { schema: string; name: string }, app?: string): Promise<IssuingTable | null> {
  const records = await appTablesRepo(meta).byTable(connectionId, table.name);
  const named = records.length > 0 ? records : await appTablesRepo(meta).byTable(connectionId, `${table.schema}.${table.name}`);
  let own: Awaited<ReturnType<typeof defaultSchemaOf>> | undefined;
  for (const record of named) {
    if (app !== undefined && record.appKey !== app) continue;
    const books = await booksOf(meta, record);
    if (books === null) continue;
    own ??= await defaultSchemaOf(meta, connectionId);
    if (recordIsTable(record, table, own)) return { ...books, appKey: record.appKey, person: (await recipientOf(meta, record.appKey, connectionId))?.via ?? null };
  }
  return null;
}

/** The table of the documents that the rows of a table of credit notes are written on, by the app's own name of it, and the column that leads there; null where the app has none. */
export async function creditedTable(meta: MetaDb, connectionId: string, view: SnapshotView, table: ResolvedTable, found: Pick<IssuingTable, 'partOf' | 'appKey'>): Promise<{ table: ResolvedTable; ref: string; link: string } | null> {
  for (const record of await appTablesRepo(meta).forInstall(connectionId, found.appKey)) {
    if (found.partOf(record) !== 'document') continue;
    const documents = view.linkTable(tableIdIn(view.model, realTableOf(record)));
    const [key, ...others] = documents?.primaryKey ?? [];
    if (documents === null || key === undefined || others.length > 0) continue;
    const link = [...table.columns.keys()].find((column) => {
      const to = outboundKey(view, table, column);
      return to?.tableId === documents.id && to.column === key;
    });
    if (link !== undefined) return { table: documents, ref: record.ref, link };
  }
  return null;
}

/** The tables whose originals share their numbers with this mapping's: an app's invoices of one kind and the credit notes on them. */
export async function numberedTogether(meta: MetaDb, profile: DocumentProfile): Promise<string[]> {
  if (profile.ownerApp === null) return [];
  const view = await loadSnapshotView(meta, profile.connectionId);
  const table = view.linkTable(profile.table);
  const found = table === null ? null : await issuingTable(meta, profile.connectionId, table, profile.ownerApp);
  if (found === null || found.words.credits === undefined) return [];
  return (await appTablesRepo(meta).forInstall(profile.connectionId, found.appKey)).filter((one) => found.partOf(one) !== null).map((one) => tableIdIn(view.model, realTableOf(one)));
}

/** The columns that say what a row is issued as. */
export function issuedColumns({ part, words }: IssuingTable): string[] {
  if (part === 'credits') return [words.credits!.number];
  const { number, when, void: voided } = words.document;
  return [number, when.column, ...(voided === undefined ? [] : [voided.column])];
}

/** The state and the number a row was issued with, by its table's own words. */
export function issuedStateOf({ part, words }: Pick<IssuingTable, 'part' | 'words'>, row: Readonly<Record<string, unknown>>): Pick<IssuedAs, 'state' | 'number'> {
  const is = (chosen: { column: string; in: readonly unknown[] } | undefined): boolean => chosen !== undefined && chosen.in.some((value) => String(value) === String(row[chosen.column]));
  const number = row[part === 'credits' ? words.credits!.number : words.document.number];
  return {
    state: part === 'credits' ? 'credited' : is(words.document.when) ? 'issued' : is(words.document.void) ? 'void' : null,
    number: number === null || number === undefined || String(number) === '' ? null : String(number),
  };
}

export function createIssuedAs(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'> }) {
  const { meta } = deps;

  const dbOf = async (profile: DocumentProfile, within: Kysely<SourceDatabase> | undefined): Promise<Kysely<SourceDatabase>> => within ?? ((await deps.manager.data(profile.connectionId)).db as Kysely<SourceDatabase>);

  /** `db`: the save the row was written in, where that is still open. */
  return async function issuedAs(input: { profile: DocumentProfile; row: Readonly<Record<string, unknown>>; tables: readonly string[]; db?: Kysely<SourceDatabase> | undefined }): Promise<IssuedAs | null> {
    const { profile, row } = input;
    if (profile.ownerApp === null) return null;
    const view = await loadSnapshotView(meta, profile.connectionId);
    const table = view.linkTable(profile.table);
    const found = table === null ? null : await issuingTable(meta, profile.connectionId, table, profile.ownerApp);
    if (table === null || found === null) return null;
    const kept = await withholdsOn(meta, profile.connectionId);
    if (input.tables.some((one) => withholdRulesOf(kept, one).length > 0)) return null;
    const recipient = await recipientOf(meta, profile.ownerApp, profile.connectionId);
    const since = (state: IssuedState): number | null => notBefore(table.table.columns, row, found.words.document, state);
    const on = found.part === 'credits' ? await creditedBy(profile, view, table, found, row, recipient, input.db) : undefined;
    return {
      ...issuedStateOf(found, row),
      notBefore: { issued: since('issued'), void: since('void'), credited: since('credited') },
      row: rowMark(table.table.columns, row, recipient?.via),
      language: recipient === null ? null : await languageOf(profile, view, on === undefined ? row : (on?.values ?? {}), recipient, input.db),
      ...(on === undefined ? {} : { on: on === null ? null : on.document }),
    };
  };

  /** The document a credit note is written on, as its row stands now. */
  async function creditedBy(profile: DocumentProfile, view: SnapshotView, table: ResolvedTable, found: IssuingTable, row: Readonly<Record<string, unknown>>, recipient: Outbox['recipient'] | null, within: Kysely<SourceDatabase> | undefined): Promise<{ document: CreditedDocument; values: Readonly<Record<string, unknown>> } | null> {
    const to = await creditedTable(meta, profile.connectionId, view, table, found);
    const values = to === null ? null : await rowOf(await dbOf(profile, within), view, to.table.id, row[to.link]);
    if (to === null || values === null) return null;
    const pk = { [to.table.primaryKey[0]!]: values[to.table.primaryKey[0]!] };
    const { number } = issuedStateOf({ part: 'document', words: found.words }, values);
    return { document: { entity: { connectionId: profile.connectionId, table: to.table.id, pk, label: entityKeyOf(pk) }, number, row: rowMark(to.table.table.columns, values, recipient?.via), link: to.link }, values };
  }

  /** The language the app's own mails to this row's customer are written in: the row's, else the person's it links. */
  async function languageOf(profile: DocumentProfile, view: Awaited<ReturnType<typeof loadSnapshotView>>, row: Readonly<Record<string, unknown>>, recipient: Outbox['recipient'], within: Kysely<SourceDatabase> | undefined): Promise<string | null> {
    if (recipient.language === undefined) return null;
    if (typeof recipient.language === 'object') return usableLanguage(row[recipient.language.column]);
    const person = view.linkTable(recipient.table);
    if (person === null || row[recipient.via] === undefined) return null;
    return usableLanguage((await rowOf(await dbOf(profile, within), view, person.id, row[recipient.via]))?.[recipient.language]);
  }
}

/** The notice's kind (what a person's notification settings switch). */
export const ORIGINAL_NOTICE_KIND = 'documents.held';

const DAY_MS = 86_400_000;
const claimSchema = z.object({ at: z.number() }).strict();

/**
 * An issued row's document was not made, and nobody of the staff was looking:
 * the owners are told, each in their language, once a day for one row and one
 * reason however often a customer presses the button. Never throws.
 */
export async function tellNotMade(deps: TellDeps, input: { entity: RecordRef; number: string; error: string; says: SaidInEach | null; at: number }): Promise<void> {
  const about = createHash('sha256').update(JSON.stringify([input.entity.connectionId, input.entity.table, entityKeyOf(input.entity.pk), input.error])).digest('hex').slice(0, 32);
  await tellOwners(deps, { ...input, about: `document:${about}` }, (i18n) => ({
    title: i18n.t('files:originals.notice.title', { defaultValue: 'The document for {number} was not made', number: input.number }),
    body:
      input.says === null
        ? i18n.t('files:originals.notice.failed', { defaultValue: 'It could not be drawn, so nobody has received it. Open its record to see the reason, then make it again.' })
        : i18n.t('files:originals.notice.held', { defaultValue: '{reason} It has not been handed out. Once that is put right, make it again.', reason: inLanguage(input.says, i18n.language) }),
  }));
}

/**
 * A row should have an original and there is none, nor anything to make it
 * from: this server's own store is older than the row, as after a backup was
 * put back. The owners are told of the first one somebody opens, once a day
 * for the whole app: hundreds of rows may be in the same place.
 */
export async function tellMissing(deps: TellDeps, input: { app: string; entity: RecordRef; number: string; says: SaidInEach; at: number }): Promise<void> {
  const about = createHash('sha256').update(JSON.stringify([input.entity.connectionId, input.app])).digest('hex').slice(0, 32);
  await tellOwners(deps, { ...input, about: `missing:${about}` }, (i18n) => ({
    title: i18n.t('files:originals.notice.missing', { defaultValue: 'An original document is missing' }),
    body: inLanguage(input.says, i18n.language),
  }));
}

/**
 * Somebody asked for the document of a row that names another person or another
 * address than when it was issued, and is drawn none. Only the office can put
 * that right, so the owners are told, once a day for one row.
 */
export async function tellElsewhere(deps: TellDeps, input: { entity: RecordRef; number: string; at: number }): Promise<void> {
  const about = createHash('sha256').update(JSON.stringify([input.entity.connectionId, input.entity.table, entityKeyOf(input.entity.pk)])).digest('hex').slice(0, 32);
  await tellOwners(deps, { ...input, about: `elsewhere:${about}` }, (i18n) => ({
    title: i18n.t('files:originals.elsewhere.title', { defaultValue: '{number} was issued to somebody else, or to another address', number: input.number }),
    body: i18n.t('files:originals.elsewhere.body', {
      defaultValue: 'Its record names somebody else or another address now, or its link belongs to another address or to none, so whoever asked for the document got none. If it is the same person, open the document and send it to them yourself. If not, give the record back to the person it was issued to, or cancel it and issue a new one.',
    }),
  }));
}

interface TellDeps {
  meta: MetaDb;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
}

/** Tells every owner in their language, once a day about one thing. Never throws. */
async function tellOwners(deps: TellDeps, input: { about: string; entity: RecordRef; number: string; at: number }, words: (i18n: Awaited<ReturnType<typeof translatorFor>>) => { title: string; body: string }): Promise<void> {
  try {
    const people = await owners(deps.meta);
    if (people.length === 0) return;
    const claims = paymentSettingsRepo(deps.meta);
    const name = `${NOTICE_CLAIM_PREFIX}${input.about}:${String(Math.floor(input.at / DAY_MS))}`;
    if (!(await claims.claim(name, claimSchema, { at: input.at }, input.at))) return;
    const actionUrl = (await recordPagePath({ meta: deps.meta, source: { connectionId: input.entity.connectionId, table: { id: input.entity.table }, record: { pk: input.entity.pk } } })) ?? '/studio/documents';
    let told = 0;
    for (const userId of people) {
      try {
        await notify(
          deps.meta,
          {
            userId,
            kind: ORIGINAL_NOTICE_KIND,
            ...words(await translatorFor(deps.meta, userId)),
            entity: { ...input.entity, label: input.number },
            actionUrl,
          },
          { at: input.at, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
        );
        told += 1;
      } catch {
        // One person's notice failing never stops the others'.
      }
    }
    if (told === 0) await claims.remove(name).catch(() => undefined);
  } catch (error) {
    deps.logger?.warn({ err: error }, 'the owners could not be told about a document');
  }
}
