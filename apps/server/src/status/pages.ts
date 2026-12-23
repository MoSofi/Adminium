// SPDX-License-Identifier: MIT
/**
 * A STATUS PAGE AS IT STANDS HERE: the page an installed app or add-on
 * declares (`statusPages`, `@adminium/manifest`), with its tables as this
 * database has them.
 *
 * Read from the installed manifest and the install's own record of its
 * tables, never from anything a browser sends. There is no page while the app
 * or the add-on is switched off or uninstalled, while the part its table
 * belongs to is off, or while a table of it is gone, left out by the owner or
 * closed to all but its people.
 */
import { statusPagesSchema, type StatusPage } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type InstalledManifest, type MetaDb } from '@adminium/meta';

import { listKeyFor } from '../apps/manifest-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { loadAppParts, partIsOn } from '../rbac/app-parts.js';
import { inOwnWords } from './words.js';

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading a status page never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading a status page never reads a credential');
  },
};

export interface StatusPagesDeps {
  meta: MetaDb;
  /** A database's tables as they stand, with labels in one language when it is named. */
  viewFor: (connectionId: string, locale?: string) => Promise<SnapshotView | null>;
}

/** One page, live on this server. */
export interface LiveStatusPage {
  installId: string;
  /** The key of the app or add-on that declares it. */
  owner: string;
  connectionId: string;
  page: StatusPage;
  view: SnapshotView;
  table: ResolvedTable;
  lines: ResolvedTable | null;
  /** The lists its manifest brings, by the key they are stored under: a stored list keeps one language, the manifest all of them. */
  lists: ReadonlyMap<string, readonly ListWord[]>;
}

/** One value of a manifest's list, with its label as the manifest writes it. */
export interface ListWord {
  value: string;
  label?: string | Record<string, string> | undefined;
}

/** A table as this database has it; null when it is gone. */
function tableIn(view: SnapshotView, real: string): ResolvedTable | null {
  try {
    return view.table(real);
  } catch {
    return null;
  }
}

/** A table with one key column that anybody may be shown a row of; null for every other. */
function openTable(view: SnapshotView, real: string): ResolvedTable | null {
  const table = tableIn(view, real);
  if (table === null) return null;
  const rules = table.table;
  const closed = rules.private === true || rules.access !== undefined || rules.readLog !== undefined || rules.formsPart !== undefined;
  return closed || table.primaryKey.length !== 1 ? null : table;
}

/**
 * Every page the installed apps and add-ons declare on a database, a
 * switched-off one's too, with the tables they are on: what a link may ever
 * have been made for. {@link statusPagesOn} says what is live.
 */
export async function declaredStatusPages(deps: StatusPagesDeps, connectionId: string): Promise<Pick<LiveStatusPage, 'installId' | 'page' | 'view' | 'table'>[]> {
  const installs = (await manifestsRepo(deps.meta, NO_SECRETS).listInScope(connectionId)).filter((install) => (install.document as { statusPages?: unknown } | null)?.statusPages !== undefined);
  const view = installs.length === 0 ? null : await deps.viewFor(connectionId);
  if (view === null) return [];
  const records = await appTablesRepo(deps.meta).forConnection(connectionId);
  return installs.flatMap((install) => {
    const read = statusPagesSchema.safeParse((install.document as { statusPages?: unknown }).statusPages);
    if (!read.success) return [];
    return read.data.flatMap((page) => {
      const record = records.find((one) => one.manifestId === install.row.id && one.appKey === install.row.manifestKey && one.ref === page.table);
      const table = record === undefined ? null : tableIn(view, realTableOf(record));
      return table === null || table.primaryKey.length !== 1 ? [] : [{ installId: install.row.id, page, view, table }];
    });
  });
}

/** Every page of one install that is live now. */
async function pagesOf(deps: StatusPagesDeps, install: InstalledManifest, locale?: string): Promise<LiveStatusPage[]> {
  const { id, manifestKey: owner, connectionId, status, kind } = install.row;
  const document = install.document as { statusPages?: unknown; optionLists?: Record<string, { values?: readonly ListWord[] }>; requiredSchema?: { tables?: { ref: string; module?: string }[] } } | null;
  if (connectionId === null || status !== 'installed' || document?.statusPages === undefined) return [];
  // An add-on switched off everywhere it is attached to is off; one that stands on its own is attached to nothing.
  if (kind === 'add-on' && install.attachments.length > 0 && install.attachments.every((attachment) => attachment.disabledAt !== null)) return [];
  const read = statusPagesSchema.safeParse(document.statusPages);
  if (!read.success) return [];
  const view = await deps.viewFor(connectionId, locale);
  if (view === null) return [];
  const records = (await appTablesRepo(deps.meta).forConnection(connectionId)).filter((record) => record.appKey === owner && record.manifestId === id && ['created', 'adopted', 'shared'].includes(record.state));
  const parts = kind === 'app' ? (await loadAppParts(deps.meta, [owner])).get(id) : undefined;
  const tableOf = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.ref === ref);
    if (record === undefined || !partIsOn(parts, document.requiredSchema?.tables?.find((one) => one.ref === ref)?.module)) return null;
    return openTable(view, realTableOf(record));
  };
  const pages = locale === undefined ? read.data : await inOwnWords(deps.meta, install, read.data, locale);
  const lists = new Map(Object.entries(document.optionLists ?? {}).map(([name, list]) => [listKeyFor(owner, name), list.values ?? []]));
  return pages.flatMap((page) => {
    const table = tableOf(page.table);
    if (table === null) return [];
    const lines = page.lines === undefined ? null : tableOf(page.lines.table);
    // A part that is off takes its lines off the page; the page itself stays.
    return [{ installId: id, owner, connectionId, page, view, table, lines, lists }];
  });
}

/** The page of an install, or null when there is none now. */
export async function statusPageFor(deps: StatusPagesDeps, where: { installId: string; page: string }, locale?: string): Promise<LiveStatusPage | null> {
  const install = await manifestsRepo(deps.meta, NO_SECRETS).findById(where.installId);
  if (install === null) return null;
  return (await pagesOf(deps, install, locale)).find((one) => one.page.id === where.page) ?? null;
}

/** The pages that open rows of one table, whoever declares them. */
export async function statusPagesOn(deps: StatusPagesDeps, connectionId: string, tableId: string): Promise<LiveStatusPage[]> {
  const out: LiveStatusPage[] = [];
  for (const install of await manifestsRepo(deps.meta, NO_SECRETS).listInScope(connectionId)) {
    out.push(...(await pagesOf(deps, install)).filter((one) => one.table.id === tableId || one.table.name === tableId));
  }
  return out;
}
