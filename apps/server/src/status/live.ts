// SPDX-License-Identifier: MIT
/**
 * THE ROW A STATUS LINK OPENS, READ FOR WHOEVER HOLDS IT.
 *
 * Every reason a link opens nothing (never made, ended, replaced, run out,
 * the row gone or somebody else's, the page switched off) is the same null:
 * the door says one sentence for all of them. Nothing is written of the
 * opening itself, not even that it happened; a link made for nobody is only
 * noted as the person's the row names by then (`links.ts`). What the reader
 * is asked is drawn here too (`cards.ts`); their answer is taken in
 * `answer.ts`.
 */
import { STATUS_LINES_MAX, STATUS_LINK_DAYS_MAX, stepColumns } from '@adminium/manifest';
import { connectionTenantConfig, isHttpsPageUrl, optionListsRepo, statusLinksRepo, type StatusLink } from '@adminium/meta';
import { localeFromTag } from '@adminium/i18n';
import type { Kysely } from 'kysely';

import { oneLabel, storedLabel } from '../apps/manifest-rules.js';
import { resolveColumnOptions } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { settingsColumn } from '../crud/settings-row.js';
import { formLanguageFor } from '../forms/view.js';
import { bcp47 } from '../i18n/bcp47.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { drawClosed, drawOpen, micro, parentsOf, readCards, refOf, stillValid, stillWanted, type CardFacts, type CardScope, type StatusCard } from './cards.js';
import { drawStatus, openColumn, valueOf, type ChoiceWord, type DrawnStatus, type StatusValue } from './draw.js';
import { STATUS_TOKEN, statusLinkStands, statusTokenHash } from './links.js';
import { pictureHandle } from './pictures.js';
import { statusPageFor, type LiveStatusPage, type StatusPagesDeps } from './pages.js';

export interface StatusReadDeps extends StatusPagesDeps {
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase> }>;
  /** What a row owes and may be paid now, when the page offers to pay (`payments/`). Absent, nothing is offered. */
  owed?: ((live: LiveStatusPage, rowKey: string) => Promise<{ label: string; due: string; currency: string; online: boolean } | null>) | undefined;
  now?: (() => number) | undefined;
}

export interface OpenedStatus {
  /** The language it is drawn in, and every language the page is written in. */
  language: string;
  languages: string[];
  /** The time zone its times are told in. */
  zone: string;
  status: DrawnStatus;
  asks: Omit<DrawnAsks, 'unshown'> | null;
  /** What is due, each with a button where it can be paid online. */
  pay: { ref: string; label: string; due: string; currency: string; online: boolean }[];
}

/** What the reader is asked, and what they may say beside it. */
export interface DrawnAsks {
  cards: StatusCard[];
  /** What a call or a question may be about: one entry with no words for the page's own row, else one for each line. */
  about: { ref: string; label: StatusValue | null }[];
  say: ('call' | 'question')[];
  /** How many wait for an answer and cannot be shown: a line without its price, too many lines, amounts of no one currency. */
  unshown: number;
}

/** For whom a page is drawn: the key and the name its proofs and handles are bound to. */
export interface CardReader {
  key: Buffer;
  scope: CardScope;
}

/** The most amounts due one page offers to pay. */
const PAY_MAX = 5;

/** The words of a page's answers in one language, and what is needed to draw them. */
export async function cardFacts(deps: StatusReadDeps, live: LiveStatusPage, db: Kysely<SourceDatabase>, language: string): Promise<{ said: LiveStatusPage; facts: CardFacts; zone: string }> {
  const tenant = await connectionTenantConfig(deps.meta, live.connectionId);
  const locale = localeFromTag(language);
  const said = (bcp47(locale) === language ? await statusPageFor(deps, { installId: live.installId, page: live.page.id }, locale) : null) ?? live;
  const { answers } = said;
  const tables = [said.table, ...(said.lines === null ? [] : [said.lines]), ...(answers === null ? [] : [answers.table, answers.lines])];
  const setting = async (from: { table: ResolvedTable; column: string } | null | undefined) => (from == null ? null : settingsColumn(db, from.table.id, from.column));
  const [upTo, terms] = [micro(await setting(answers?.upTo)), await setting(answers?.terms)];
  return { said, zone: tenant?.timezone ?? 'UTC', facts: { language, currency: tenant?.currency ?? null, choice: await choiceWords(deps, tables, said.lists, locale), upTo, terms: typeof terms === 'string' && isHttpsPageUrl(terms) ? terms : null } };
}

/** What a page asks of one reader, as the rows stand. */
export async function readAsks(db: Kysely<SourceDatabase>, live: LiveStatusPage, row: Row, facts: CardFacts, zone: string, reader: CardReader, now: number): Promise<DrawnAsks | null> {
  const { answers } = live;
  if (answers === null) return null;
  const parents = await parentsOf(db, live, row);
  const { open, answered } = await readCards(db, live, parents);
  const cards: StatusCard[] = [];
  let unshown = 0;
  for (const rows of open) {
    if (!stillWanted(answers, rows.parent)) continue;
    if (!stillValid(answers, rows.asked, now, zone)) {
      cards.push(await drawClosed(db, live, rows, 'expired', facts));
      continue;
    }
    const card = drawOpen(live, rows, facts, { ...reader, picture: (line, file) => pictureHandle(reader.key, reader.scope, answers.lines, line, file, now) });
    if (card !== null) cards.push(card);
    else unshown += 1;
  }
  for (const rows of answered) cards.push(await drawClosed(db, live, rows, 'answered', facts));
  const from = answers.from === 'row' ? live.table : live.lines!;
  const first = live.page.lines?.show[0];
  return {
    cards,
    about: parents.map((parent) => ({ ref: refOf(reader.key, reader.scope, from, parent), label: answers.from === 'row' || first === undefined ? null : valueOf(from, parent, first.column, first.personal === true, facts) })),
    say: [...(answers.word.say ?? [])],
    unshown,
  };
}

/** The rows under the page that something is due on, each with the name it has for this reader. */
export async function readOwed(deps: StatusReadDeps, db: Kysely<SourceDatabase>, live: LiveStatusPage, row: Row, reader: CardReader): Promise<(OpenedStatus['pay'][number] & { rowKey: string })[]> {
  const { pay, page, table } = live;
  if (pay === null || page.pay === undefined || deps.owed === undefined) return [];
  const { ref } = db.dynamic;
  const rows = (await db.selectFrom(pay.id).selectAll().where(ref(page.pay.via), '=', row[table.primaryKey[0]!] as never).orderBy(ref(pay.primaryKey[0]!), 'desc').limit(PAY_MAX * 4).execute()) as Row[];
  const out: (OpenedStatus['pay'][number] & { rowKey: string })[] = [];
  for (const one of rows) {
    if (out.length === PAY_MAX) break;
    const rowKey = rowKeyOf(pay, one);
    const owed = await deps.owed(live, rowKey);
    if (owed !== null) out.push({ ref: refOf(reader.key, reader.scope, pay, one), ...owed, rowKey });
  }
  return out;
}

/** The page's row, or null for a link that opens nothing. */
export async function openStatusLink(deps: StatusReadDeps, token: unknown): Promise<{ live: LiveStatusPage; row: Row; db: Kysely<SourceDatabase>; link: StatusLink } | null> {
  if (typeof token !== 'string' || !STATUS_TOKEN.test(token)) return null;
  const now = (deps.now ?? Date.now)();
  const link = await statusLinksRepo(deps.meta).byHash(statusTokenHash(token));
  if (link === null || now >= link.createdAt + STATUS_LINK_DAYS_MAX * 86_400_000) return null;
  const live = await statusPageFor(deps, link);
  if (live === null || live.connectionId !== link.connectionId || live.table.id !== link.tableName) return null;
  const pk = pkOfRowKey(live.table, link.rowKey);
  if (pk === null) return null;
  const { db } = await deps.data(live.connectionId);
  const row = await fetchByPk(db, live.table, pk);
  return row === undefined || !(await statusLinkStands(deps.meta, live, row, link, now)) ? null : { live, row, db, link };
}

/** The lines of a row, in the order they were made: one more than a page draws, so it can say there are more. */
async function linesOf(live: LiveStatusPage, row: Row, db: Kysely<SourceDatabase>): Promise<Row[]> {
  const { lines, page, table } = live;
  if (lines === null || page.lines === undefined || lines.columns.get(page.lines.via) === undefined) return [];
  const columns = [...new Set([...stepColumns(page.lines.steps), ...page.lines.show.flatMap((entry) => [entry.column, ...(entry.to === undefined ? [] : [entry.to])])])].filter((column) => lines.columns.has(column));
  if (lines.columns.has('currency') && openColumn(lines, 'currency', false)) columns.push('currency');
  if (columns.length === 0) return [];
  return (await db
    .selectFrom(lines.id)
    .select([...new Set(columns)].map((column) => db.dynamic.ref(column)))
    .where(db.dynamic.ref(page.lines.via), '=', row[table.primaryKey[0]!] as never)
    .orderBy(db.dynamic.ref(lines.primaryKey[0]!))
    .limit(STATUS_LINES_MAX + 1)
    .execute()) as Row[];
}

/** The words of the tables' choices, as the view resolved them for one language, and those of the lists they share. */
async function choiceWords(deps: StatusReadDeps, tables: readonly ResolvedTable[], lists: LiveStatusPage['lists'], locale: string): Promise<ChoiceWord> {
  const words = new Map<string, string>();
  for (const table of tables) {
    for (const column of table.table.columns) {
      const { options } = column;
      const items = options === undefined ? [] : 'values' in options ? options.values : await itemsOf(deps, options.list, lists, locale);
      for (const item of items) if (item.label !== undefined && item.label !== '') words.set(JSON.stringify([table.id, column.name, item.value]), item.label);
      for (const [value, label] of Object.entries(column.enumLabels ?? {})) words.set(JSON.stringify([table.id, column.name, value]), label);
    }
  }
  return (tableId, column, value) => words.get(JSON.stringify([tableId, column, value]));
}

/** A shared list's words. It is stored in one language, so a word the owner left as it came is read from the manifest, in the reader's. */
async function itemsOf(deps: StatusReadDeps, list: string, lists: LiveStatusPage['lists'], locale: string): Promise<{ value: string; label?: string | undefined }[]> {
  const stored = await optionListsRepo(deps.meta).findByKey(list);
  if (stored === null) return [];
  const values = stored.items.map((item) => {
    const came = lists.get(list)?.find((one) => one.value === item.value)?.label;
    return came !== undefined && oneLabel(came) === item.label ? { ...item, label: storedLabel(came) } : item;
  });
  const read = resolveColumnOptions({ values }, locale);
  return 'values' in read ? read.values : [];
}

/** The scope a link's proofs, names and handles are bound to. */
export const linkScope = (token: string): CardScope => `link:${statusTokenHash(token)}`;

/** The languages a page is written in, of those this server speaks. */
export const pageLanguages = (live: LiveStatusPage, offered: readonly string[]): string[] => Object.keys(live.page.title).filter((tag) => offered.includes(tag));

/** What a link shows, or null: the one door's whole answer about the row. */
export async function readStatus(deps: StatusReadDeps, token: unknown, reader: { language: string | null; accepts: string | undefined; offered: readonly string[]; key: Buffer }): Promise<OpenedStatus | null> {
  const opened = await openStatusLink(deps, token);
  if (opened === null || typeof token !== 'string') return null;
  const { live, row, db } = opened;
  const languages = pageLanguages(live, reader.offered);
  // The one asked for on the page, then the row's own, then the browser's, then US English.
  const rows = live.page.language === undefined ? null : row[live.page.language];
  const wanted = [typeof rows === 'string' && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(rows) ? rows.replaceAll('_', '-') : null, reader.accepts ?? null];
  const language = formLanguageFor({ languages, defaultLanguage: 'en-US' } as never, reader.language, wanted.filter((one) => one !== null && one !== '').join(','), reader.offered) as string;
  // The same page with its choices' words in the reader's language.
  const { said, facts, zone } = await cardFacts(deps, live, db, language);
  const own: CardReader = { key: reader.key, scope: linkScope(token) };
  return {
    language,
    languages: languages.length === 0 ? ['en-US'] : languages,
    zone,
    status: drawStatus({ page: said.page, table: said.table, row, lines: said.lines === null ? null : { table: said.lines, rows: await linesOf(said, row, db) }, language, currency: facts.currency, choice: facts.choice }),
    asks: await readAsks(db, said, row, facts, zone, own, (deps.now ?? Date.now)()).then((asks) => (asks === null ? null : { cards: asks.cards, about: asks.about, say: asks.say })),
    pay: (await readOwed(deps, db, said, row, own)).map(({ rowKey: _kept, ...entry }) => entry),
  };
}
