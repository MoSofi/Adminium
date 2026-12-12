// SPDX-License-Identifier: AGPL-3.0-only
/**
 * MOVING A LANDING PAGES INSTALL'S STORED PAGES TO THE SITE FORMAT, and back.
 *
 * Run as a stage of an add-on's update, and of an install over tables that
 * were kept, when the install's format is 2 (`format.ts`: a server with sites,
 * a manifest that asks). Per install:
 *
 *  1. every row whose draft or published copy is a valid version 1 page has
 *     both columns copied, as they were stored, into the meta table
 *     `adminium_landing_v1`, and committed;
 *  2. in ONE transaction on the source database, each such column is
 *     rewritten in the site format (`siteFromV1`, the landing profile, the
 *     row's language; the assistant's marks carried onto the sections), as
 *     JSON text (each engine's JSON column reads it as the document), with
 *     `published_at` and `updated_at` never named, so left as they were. The engine's own write: no seal (the copies were
 *     sealed when written), but the pages' cache is dropped and one audit row
 *     says `landing.converted { install, rows, left }`;
 *  3. a second run finds the rows in the site format and skips them; a row
 *     still in version 1 (a stop between 1 and 2, or a restore since) has its
 *     copy written again from what it holds now.
 *
 * Only what parses as version 1 is converted. A column that holds neither
 * format is left untouched, and the row listed in `left`; its state is never
 * changed. Skins are not touched: their stored pages are never rewritten.
 *
 * `restoreLandingV1` writes the kept copies back (`adminium pages restore-v1`):
 * the way back while the install is put on an older Pages version.
 */
import { parseLandingPage } from '@adminium/add-on-contracts/landing';
import { landingOf, type AddOnManifest } from '@adminium/manifest';
import { auditRepo, newId, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import { jsonOf } from '../forms/catalog.js';
import { claimsSiteFormat, landingFormatOf, landingSiteOf } from './format.js';
import { primaryKeyOf } from './installed.js';

/** What a move or a restore needs. */
export interface MovePagesDeps {
  meta: MetaDb;
  /** What is installed where, read fresh. */
  installs: () => Promise<AddOnInstalls>;
  /** The source database a connection names. */
  data: (connectionId: string) => Promise<{ db: Kysely<never> }>;
  /** The pages table changed: what is kept of its pages is read again. */
  changed?: ((connectionId: string, tableId: string) => void) | undefined;
  now?: () => number;
}

export interface MovedPages {
  /** Rows rewritten now. */
  rows: number;
  /** Rows left untouched: a column holds neither format. Their keys. */
  left: string[];
}

interface PagesTable {
  tableId: string;
  pk: string;
}

/** The install's pages table and its key column, from what is installed; null when it has none. */
function pagesTableOf(installs: AddOnInstalls, connectionId: string, key: string, manifest: AddOnManifest): PagesTable | null {
  const block = landingOf(manifest);
  if (block === null) return null;
  const tableId = installs.tableOf(connectionId, key, block.pages);
  const pk = primaryKeyOf(manifest, block.pages);
  return tableId === null || pk === null ? null : { tableId, pk };
}

/** A stored column as JSON text, as it is kept. */
function storedText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

type Column = 'draft' | 'published';

/** What a column becomes: kept (empty, or the site format already), its site-format text, or left (neither format). */
function movedColumn(value: unknown, language: string): { kind: 'kept' } | { kind: 'moved'; text: string } | { kind: 'left' } {
  if (value === null || value === undefined || claimsSiteFormat(value)) return { kind: 'kept' };
  const v1 = parseLandingPage(jsonOf(value) ?? null);
  return v1.ok ? { kind: 'moved', text: JSON.stringify(landingSiteOf(v1.page, language)) } : { kind: 'left' };
}

/**
 * Move one install's stored pages to the site format (see the header). Does
 * nothing for an install that is not format 2 here. `actor` is who the audit
 * row names (the person who updated the add-on).
 */
export async function moveLandingPages(
  deps: MovePagesDeps,
  install: { id: string; key: string; connectionId: string; manifest: AddOnManifest },
  actor: { id: string | null; label: string; kind?: 'user' | 'system' | undefined },
): Promise<MovedPages> {
  if (landingFormatOf(install.manifest) !== 2) return { rows: 0, left: [] };
  const table = pagesTableOf(await deps.installs(), install.connectionId, install.key, install.manifest);
  if (table === null) return { rows: 0, left: [] };
  const { db } = await deps.data(install.connectionId);
  const source = db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const rows = (await source
    .selectFrom(table.tableId)
    .select([table.pk, 'language', 'draft', 'published'] as never)
    .execute()) as Record<string, unknown>[];

  const plan: { key: string; set: Partial<Record<Column, string>>; was: Record<Column, string | null> }[] = [];
  const left: string[] = [];
  for (const row of rows) {
    const key = String(row[table.pk]);
    const language = typeof row['language'] === 'string' && row['language'] !== '' ? row['language'] : 'en';
    const set: Partial<Record<Column, string>> = {};
    let untouched = false;
    for (const column of ['draft', 'published'] as const) {
      const moved = movedColumn(row[column], language);
      if (moved.kind === 'moved') set[column] = moved.text;
      if (moved.kind === 'left') untouched = true;
    }
    // A row with a column of neither format is left as it is, whole: listed, its state never changed.
    if (untouched) left.push(key);
    else if (Object.keys(set).length > 0) plan.push({ key, set, was: { draft: storedText(row['draft']), published: storedText(row['published']) } });
  }
  if (plan.length === 0) {
    if (left.length > 0) await audit(deps, install, actor, 0, left);
    return { rows: 0, left };
  }

  // 1. The version 1 copies, committed before anything is rewritten. A row still in version 1 is the truth now,
  //    so a copy an earlier move kept (before a restore and new edits) is replaced; one a stopped run kept is the same.
  const now = (deps.now ?? Date.now)();
  const keys = plan.map((one) => one.key);
  for (let at = 0; at < keys.length; at += 100) {
    await deps.meta.db.deleteFrom('adminium_landing_v1').where('installId', '=', install.id).where('rowKey', 'in', keys.slice(at, at + 100)).execute();
  }
  const copies = plan.map((one) => ({ id: newId('lv1'), installId: install.id, rowKey: one.key, draft: one.was.draft, published: one.was.published, copiedAt: now }));
  for (let at = 0; at < copies.length; at += 100) await deps.meta.db.insertInto('adminium_landing_v1').values(copies.slice(at, at + 100)).execute();

  // 2. One transaction on the source: both columns as JSON text; published_at and updated_at untouched.
  await source.transaction().execute(async (tx) => {
    for (const one of plan) {
      await tx
        .updateTable(table.tableId)
        // Only the two copies: the page's dates are never named, so they stay as they were.
        .set(one.set as never)
        .where(table.pk as never, '=', one.key as never)
        .execute();
    }
  });
  deps.changed?.(install.connectionId, table.tableId);
  await audit(deps, install, actor, plan.length, left);
  return { rows: plan.length, left };
}

async function audit(deps: MovePagesDeps, install: { id: string; key: string; connectionId: string }, actor: { id: string | null; label: string; kind?: 'user' | 'system' | undefined }, rows: number, left: string[]): Promise<void> {
  await auditRepo(deps.meta).append({
    actorKind: actor.kind ?? 'user',
    actorId: actor.id,
    actorLabel: actor.label,
    category: 'add-on',
    action: 'landing.converted',
    connectionId: install.connectionId,
    changes: { after: { install: install.id, addOn: install.key, rows, left: left.slice(0, 100) } },
  });
}

/**
 * Write an install's kept version 1 copies back to its pages (the way back,
 * `adminium pages restore-v1`): in one transaction on the source, each row's
 * draft and published copy as they were before the move, `published_at` and
 * `updated_at` untouched. A row no longer there is skipped. The copies stay.
 */
export async function restoreLandingV1(deps: MovePagesDeps, installId: string, actor: { id: string | null; label: string; kind?: 'user' | 'system' | undefined }): Promise<{ rows: number; missing: string[] }> {
  const row = await deps.meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'connectionId']).where('id', '=', installId).where('kind', '=', 'add-on').executeTakeFirst();
  if (row === undefined || row.connectionId === null) throw new Error(`No add-on install ${installId} on this server.`);
  const installs = await deps.installs();
  const installed = installs.installed(row.connectionId, row.manifestKey);
  const table = installed === null ? null : pagesTableOf(installs, row.connectionId, row.manifestKey, installed.manifest);
  if (table === null) throw new Error(`${row.manifestKey} (${installId}) keeps no landing pages here.`);
  const copies = await deps.meta.db.selectFrom('adminium_landing_v1').selectAll().where('installId', '=', installId).orderBy('rowKey').execute();
  const { db } = await deps.data(row.connectionId);
  const source = db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const missing: string[] = [];
  let rows = 0;
  await source.transaction().execute(async (tx) => {
    for (const copy of copies) {
      const done = await tx
        .updateTable(table.tableId)
        .set({ draft: copy.draft, published: copy.published } as never)
        .where(table.pk as never, '=', copy.rowKey as never)
        .executeTakeFirst();
      if (Number(done.numUpdatedRows) === 0) missing.push(copy.rowKey);
      else rows += 1;
    }
  });
  deps.changed?.(row.connectionId, table.tableId);
  await auditRepo(deps.meta).append({
    actorKind: actor.kind ?? 'system',
    actorId: actor.id,
    actorLabel: actor.label,
    category: 'add-on',
    action: 'landing.restored-v1',
    connectionId: row.connectionId,
    changes: { after: { install: installId, addOn: row.manifestKey, rows, missing: missing.slice(0, 100) } },
  });
  return { rows, missing };
}

/** The kept copies of an install go with it (its uninstall, its erase). */
export async function forgetLandingV1(meta: MetaDb, installId: string): Promise<void> {
  await meta.db.deleteFrom('adminium_landing_v1').where('installId', '=', installId).execute();
}
