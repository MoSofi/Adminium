// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN APP'S EARLIER LEGAL TEXTS, COPIED INTO ADMINIUM ONCE PER INSTALL
 * (`legal.import`).
 *
 * Before Adminium kept them, apps kept their legal texts themselves: as
 * columns of their settings row (drafts nobody locked), or as a table of
 * numbered, locked versions their orders point at. The version of the app
 * that carries `legal.import` says where; the install or update that brings
 * it copies them into the install's own scope:
 *
 *  - settings columns: one version, number 1, "imported" now (what the
 *    settings held at the update; orders taken before it carry none);
 *  - a versions table: every version with a text, under ITS number, date and
 *    publisher, so the record of what an old order was shown stays what it
 *    was (those orders keep reading the app's own row; nothing is written
 *    into them);
 *  - with `identity`, the business named by columns the earlier version kept,
 *    while Studio names none.
 *
 * What it holds to:
 *  - once: a per-install marker (`adminium_legal_imports`) says done, and a
 *    done import is never run again. A run that found nothing to copy (the
 *    source table empty, or the settings texts blank) is run again by the
 *    next install or update while the scope still holds no version: an
 *    update straight from a version without the table writes its starting
 *    rows only after the run;
 *  - resumable and idempotent: the source is read whole first, then every
 *    version is written in ONE meta transaction with the marker; a number the
 *    scope already holds from an earlier try is not written twice, so a run
 *    again finishes what a failed one left and changes nothing after;
 *  - empty texts are skipped: never an empty locked version;
 *  - the owner's own work wins: a scope that already has a version of its
 *    own (published in Studio before the update) takes the texts as drafts,
 *    and only for kinds the owner has no draft of, so an edit is never
 *    overwritten;
 *  - fail-safe: nothing here ever stops an install or an update. A failure is
 *    logged and kept on the marker (Studio reads it), and the next install or
 *    update tries again. The app keeps reading its own settings texts while
 *    Adminium has none for it.
 */
import { legalImportSource, type Legal, type LegalImport, type Manifest } from '@adminium/manifest';
import { legalTextsRepo, type LegalImportMarker, type LegalImportVersion, type LegalKind, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { slotInstant } from '../crud/capacity-guard.js';
import { settingsRow } from '../crud/settings-row.js';
import { installTableOf, liveIdentityOf, named } from './identity.js';
import { kindsOf, scopeOf, legalWordOf, type LegalInstall } from './store.js';

export interface LegalImportDeps {
  meta: MetaDb;
  /** The install's own database. */
  data: (connectionId: string) => Promise<Kysely<SourceDatabase>>;
  log?: { info: (fields: object, message: string) => void; warn: (fields: object, message: string) => void } | undefined;
  now?: (() => number) | undefined;
}

/** What one try did. */
export type LegalImportOutcome =
  | { state: 'done'; outcome: NonNullable<LegalImportMarker['outcome']>; versions: number; made: number; identity: boolean }
  | { state: 'already' }
  | { state: 'failed'; error: string };

const filled = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** The install as its legal texts know it, with the manifest the install or update is bringing. */
export function importingInstall(row: { id: string; manifestKey: string; instanceSlug: string; connectionId: string | null }, manifest: Manifest, address: string): LegalInstall {
  return { id: row.id, key: row.manifestKey, slug: row.instanceSlug, address, connectionId: row.connectionId, legal: legalWordOf(manifest), name: manifest.name };
}

/** The texts of one source row, of the kinds the app shows, empty ones left out. */
function textsOf(row: Record<string, unknown>, columns: ReturnType<typeof legalImportSource>['columns'], kinds: readonly LegalKind[]): LegalImportVersion['texts'] {
  return kinds.flatMap((kind) => {
    const column = columns[kind];
    const body = column === undefined ? undefined : row[column];
    return filled(body) ? [{ kind, body }] : [];
  });
}

/** Read the whole source: the versions to copy, newest last. */
async function readSource(deps: LegalImportDeps, install: LegalInstall, legalImport: LegalImport, table: string, at: number): Promise<LegalImportVersion[]> {
  const db = await deps.data(install.connectionId!);
  const source = legalImportSource(legalImport);
  const kinds = kindsOf(install);
  const columns = Object.values(source.columns).filter((column): column is string => column !== undefined);
  if ('settings' in legalImport) {
    const row = await settingsRow(db, table, [...new Set(columns)]);
    const texts = row === undefined ? [] : textsOf(row, source.columns, kinds);
    return texts.length === 0 ? [] : [{ number: 1, publishedAt: at, publishedByName: null, texts }];
  }
  const { number, publishedAt, publishedBy } = legalImport.versions;
  const wanted = [...new Set([number, publishedAt, ...(publishedBy === undefined ? [] : [publishedBy]), ...columns])];
  const rows = (await db.selectFrom(table as never).select(wanted as never).execute()) as Record<string, unknown>[];
  const out: LegalImportVersion[] = [];
  for (const row of rows) {
    const n = Number(row[number]);
    if (!Number.isSafeInteger(n) || n < 1) continue;
    const texts = textsOf(row, source.columns, kinds);
    // A version with no text at all (a new install's empty first one) is no record of anything shown.
    if (texts.length === 0) continue;
    const when = slotInstant(row[publishedAt])?.getTime() ?? at;
    const by = publishedBy === undefined ? null : row[publishedBy];
    out.push({ number: n, publishedAt: when, publishedByName: filled(by) ? by.trim() : null, texts });
  }
  return out.sort((a, b) => a.number - b.number);
}

/**
 * Copy an install's earlier texts in, once. Never throws: a failure is
 * logged, kept on the marker, and tried again by the next install or update.
 * `names`: the app's tables by ref, as the install or update knows them now.
 */
export async function importLegalTexts(deps: LegalImportDeps, install: LegalInstall, names?: Readonly<Record<string, string>>): Promise<LegalImportOutcome | null> {
  const legal: Legal | null = install.legal;
  const legalImport = legal?.import;
  if (legalImport === undefined || install.connectionId === null) return null;
  const repo = legalTextsRepo(deps.meta);
  const source = legalImportSource(legalImport);
  const at = deps.now?.() ?? Date.now();
  try {
    const marker = await repo.importMarker(install.id);
    const scope = (await scopeOf(deps.meta, install, at)).scope;
    // Done is done, except a run that found nothing to copy while the scope holds no version: the source may have been filled since.
    if (marker?.state === 'done' && (marker.outcome !== 'nothing' || (await repo.latest(scope)) !== null)) return { state: 'already' };
    // Such a later try never publishes over what the owner is writing in Studio meanwhile: beside a draft, the texts become drafts.
    const retry = marker?.state === 'done' && marker.outcome === 'nothing';
    const table = (await installTableOf(deps.meta, install, source.table)) ?? names?.[source.table] ?? null;
    if (table === null) throw new Error(`the app's table "${source.table}" is not there to copy from`);

    // The business, first: a run that stops after it and before the versions does it again harmlessly.
    let identity = false;
    if (legalImport.identity !== undefined && !named((await repo.sourceOfInstall(install.id))?.identity)) {
      const found = await liveIdentityOf({ meta: deps.meta, dataFor: deps.data }, install, legalImport.identity);
      if (found !== null) {
        await repo.setIdentity(scope, found, null, at);
        identity = true;
      }
    }

    const versions = await readSource(deps, install, legalImport, table, at);
    if (versions.length === 0) {
      await repo.markImport(install.id, { source: source.kind, state: 'done', outcome: 'nothing', versions: 0, error: null }, at);
      deps.log?.info({ install: install.id, app: install.key }, 'legal texts import: nothing to copy');
      return { state: 'done', outcome: 'nothing', versions: 0, made: 0, identity };
    }
    const written = await repo.importVersions(scope, install.id, source.kind, versions, at, { besideDrafts: retry });
    if ('made' in written) {
      deps.log?.info({ install: install.id, app: install.key, made: written.made, versions: versions.length }, 'legal texts import: versions copied');
      return { state: 'done', outcome: 'published', versions: versions.length, made: written.made, identity };
    }
    // The owner published in Studio first (or, on a later try, is drafting there): the newest earlier texts become drafts, never over a draft of theirs.
    const newest = versions.at(-1)!;
    let made = 0;
    for (const text of newest.texts) {
      if ((await repo.draft(scope, text.kind)) !== null) continue;
      await repo.saveDraft(scope, text.kind, { body: text.body }, { id: null, name: null }, at);
      made += 1;
    }
    await repo.markImport(install.id, { source: source.kind, state: 'done', outcome: 'drafts', versions: 0, error: null }, at);
    deps.log?.info({ install: install.id, app: install.key, drafts: made }, 'legal texts import: the install had versions or drafts of its own, so the earlier texts became drafts');
    return { state: 'done', outcome: 'drafts', versions: 0, made, identity };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    deps.log?.warn({ install: install.id, app: install.key, err: error }, 'legal texts import failed: it is tried again on the next install or update');
    try {
      await repo.markImport(install.id, { source: source.kind, state: 'failed', outcome: null, versions: 0, error: message }, at);
    } catch {
      // The marker could not be written either: with no done marker, the next update tries again all the same.
    }
    return { state: 'failed', error: message };
  }
}
