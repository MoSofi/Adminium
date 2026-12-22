// SPDX-License-Identifier: MIT
/**
 * AN APP'S LOOK-UP, WITH ITS TABLES AS THIS DATABASE HAS THEM.
 *
 * The word is read from the app's installed manifest by the app's key and the
 * database, never from anything a browser sends. A table it names that is not
 * here (dropped, or taken out by its owner) leaves no look-up: `null`, and the
 * doors answer as for an app that has none.
 */
import { appLookUpSchema, type AppLookUp } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type InstalledManifest, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { settingsColumn } from '../crud/settings-row.js';
import { installOnConnection } from '../installs/resolve.js';
import { NO_SECRETS } from '../privacy/sources.js';
import type { AgedSpec, MinorSpec } from '../public-api/minors.js';

/** The look-up of one app on one database, ready to be asked. */
export interface PassSetup {
  connectionId: string;
  app: string;
  word: AppLookUp;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  timezone: string;
  /** The rows a pass is of, and whose they are; the column of the people a row's link holds. */
  table: ResolvedTable;
  people: ResolvedTable;
  personKey: string;
  /** Where it is good, and the column of the places a row's link holds. */
  places: { table: ResolvedTable; key: string } | null;
  /** The text everybody agrees to once, and who has. */
  signed: { table: ResolvedTable; texts: ResolvedTable; textKey: string } | null;
  /** How the app tells a minor; null when it does not. */
  minor: MinorSpec | null;
  /** How long before the start a pass opens, in minutes: the setting's, where it says a whole number. */
  opens(): Promise<number>;
  /** A setting of the app's, by the names its manifest uses. */
  setting(table: string, column: string): Promise<unknown>;
}

export interface PassSources {
  meta: MetaDb;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  timezone: string;
}

const documentOf = (install: InstalledManifest | null): Record<string, unknown> | null => {
  const raw = install?.document as unknown;
  const read = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return typeof read === 'object' && read !== null ? (read as Record<string, unknown>) : null;
};

/** How the app's own sign-in tells a minor (`guardians.minor`), by its manifest's names. */
function minorOf(document: Record<string, unknown>): MinorSpec | null {
  const entries = Array.isArray(document['publicAccess']) ? (document['publicAccess'] as Record<string, unknown>[]) : [];
  const signIn = entries.find((entry) => entry['claim'] !== undefined && (entry['key'] ?? 'customer') === 'customer');
  const minor = (signIn?.['guardians'] as { minor?: unknown } | undefined)?.minor;
  if (typeof minor === 'string') return minor;
  return typeof minor === 'object' && minor !== null && typeof (minor as AgedSpec).born === 'string' && typeof (minor as AgedSpec).age === 'number' ? (minor as AgedSpec) : null;
}

/** The app's look-up here, or null: not installed here, no such word, or a table of it is not here. */
export async function passSetupOf(sources: PassSources, appKey: string): Promise<PassSetup | null> {
  const { meta, view, db, dialect } = sources;
  const { connectionId } = view;
  const install = await installOnConnection(manifestsRepo(meta, NO_SECRETS), appKey, connectionId);
  if (install === null || install.row.kind !== 'app' || install.row.status !== 'installed') return null;
  const document = documentOf(install);
  const read = document === null || document['lookUp'] === undefined ? null : appLookUpSchema.safeParse(document['lookUp']);
  if (document === null || read === null || !read.success) return null;
  const word = read.data;
  const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.appKey === appKey && (record.state === 'created' || record.state === 'adopted'));
  const table = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.ref === ref);
    if (record === undefined) return null;
    try {
      return view.table(realTableOf(record));
    } catch {
      return null;
    }
  };
  /** The table a link of `from` points at, and the column of it the link holds. */
  const linked = (from: ResolvedTable, column: string): { table: ResolvedTable; key: string } | null => {
    const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === from.id && one.from.columns.length === 1 && one.from.columns[0] === column && one.to.columns.length === 1);
    if (relation === undefined) return null;
    try {
      return { table: view.table(relation.to.tableId), key: relation.to.columns[0]! };
    } catch {
      return null;
    }
  };
  const rows = table(word.table);
  if (rows === null || rows.primaryKey.length !== 1) return null;
  const people = linked(rows, word.person.column);
  const places = word.place === undefined ? null : linked(rows, word.place.column);
  if (people === null || (word.place !== undefined && places === null)) return null;
  let signed: PassSetup['signed'] = null;
  if (word.signed !== undefined) {
    const kept = table(word.signed.table);
    const texts = kept === null ? null : linked(kept, word.signed.of);
    if (kept === null || texts === null) return null;
    signed = { table: kept, texts: texts.table, textKey: texts.key };
  }
  const setting = async (ref: string, column: string): Promise<unknown> => {
    const from = table(ref);
    return from === null ? undefined : settingsColumn(db as never, from.id, column).catch(() => undefined);
  };
  return {
    connectionId,
    app: appKey,
    word,
    view,
    db,
    dialect,
    timezone: sources.timezone,
    table: rows,
    people: people.table,
    personKey: people.key,
    places,
    signed,
    minor: minorOf(document),
    setting,
    async opens() {
      const said = word.opens.setting === undefined ? undefined : await setting(word.opens.setting.table, word.opens.setting.column);
      const minutes = typeof said === 'string' && /^\d{1,4}$/.test(said.trim()) ? Number(said) : typeof said === 'bigint' ? Number(said) : said;
      return typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : word.opens.minutes;
    },
  };
}
