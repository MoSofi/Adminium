// SPDX-License-Identifier: MIT
/**
 * THE ROW A STATUS LINK OPENS, READ FOR WHOEVER HOLDS IT.
 *
 * Every reason a link opens nothing (never made, ended, replaced, run out,
 * the row gone or somebody else's, the page switched off) is the same null:
 * the door says one sentence for all of them. Nothing is written of the
 * opening itself, not even that it happened; a link made for nobody is only
 * noted as the person's the row names by then (`links.ts`).
 */
import { STATUS_LINES_MAX, STATUS_LINK_DAYS_MAX, stepColumns } from '@adminium/manifest';
import { connectionTenantConfig, optionListsRepo, statusLinksRepo } from '@adminium/meta';
import { localeFromTag } from '@adminium/i18n';
import type { Kysely } from 'kysely';

import { oneLabel, storedLabel } from '../apps/manifest-rules.js';
import { resolveColumnOptions } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { formLanguageFor } from '../forms/view.js';
import { bcp47 } from '../i18n/bcp47.js';
import { pkOfRowKey } from '../payments/payables.js';
import { drawStatus, openColumn, type ChoiceWord, type DrawnStatus } from './draw.js';
import { STATUS_TOKEN, statusLinkStands, statusTokenHash } from './links.js';
import { statusPageFor, type LiveStatusPage, type StatusPagesDeps } from './pages.js';

export interface StatusReadDeps extends StatusPagesDeps {
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase> }>;
  now?: (() => number) | undefined;
}

export interface OpenedStatus {
  /** The language it is drawn in, and every language the page is written in. */
  language: string;
  languages: string[];
  /** The time zone its times are told in. */
  zone: string;
  status: DrawnStatus;
}

/** The page's row, or null for a link that opens nothing. */
export async function openStatusLink(deps: StatusReadDeps, token: unknown): Promise<{ live: LiveStatusPage; row: Row; db: Kysely<SourceDatabase> } | null> {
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
  return row === undefined || !(await statusLinkStands(deps.meta, live, row, link, now)) ? null : { live, row, db };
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

/** What a link shows, or null: the one door's whole answer about the row. */
export async function readStatus(deps: StatusReadDeps, token: unknown, reader: { language: string | null; accepts: string | undefined; offered: readonly string[] }): Promise<OpenedStatus | null> {
  const opened = await openStatusLink(deps, token);
  if (opened === null) return null;
  const { live, row, db } = opened;
  const languages = Object.keys(live.page.title).filter((tag) => reader.offered.includes(tag));
  // The one asked for on the page, then the row's own, then the browser's, then US English.
  const own = live.page.language === undefined ? null : row[live.page.language];
  const wanted = [typeof own === 'string' && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(own) ? own.replaceAll('_', '-') : null, reader.accepts ?? null];
  const language = formLanguageFor({ languages, defaultLanguage: 'en-US' } as never, reader.language, wanted.filter((one) => one !== null && one !== '').join(','), reader.offered) as string;
  const tenant = await connectionTenantConfig(deps.meta, live.connectionId);
  // The same page with its choices' words in the reader's language.
  const locale = localeFromTag(language);
  const said = (bcp47(locale) === language ? await statusPageFor(deps, { installId: live.installId, page: live.page.id }, locale) : null) ?? live;
  const choice = await choiceWords(deps, [said.table, ...(said.lines === null ? [] : [said.lines])], said.lists, locale);
  return {
    language,
    languages: languages.length === 0 ? ['en-US'] : languages,
    zone: tenant?.timezone ?? 'UTC',
    status: drawStatus({ page: said.page, table: said.table, row, lines: said.lines === null ? null : { table: said.lines, rows: await linesOf(said, row, db) }, language, currency: tenant?.currency ?? null, choice }),
  };
}
