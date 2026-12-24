// SPDX-License-Identifier: MIT
/**
 * A PIN DOOR AS IT STANDS HERE: the door an installed add-on declares
 * (`pinDoors`, `@adminium/manifest`), with its tables as this database has
 * them and its settings as the owner set them.
 *
 * Read from the installed manifest and the install's own record of its
 * tables, never from anything a tablet sends. There is no door while the
 * add-on is off or gone, while a table of it is gone or closed, or while the
 * owner has the tablets switched off.
 */
import { pinDoorsSchema, pinDoorTables, type PinDoor } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type InstalledManifest, type MetaDb, type PinDoorKey } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { booleanOf } from '../crud/write-values.js';
import { inOwnWords } from '../status/words.js';

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading a PIN door never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading a PIN door never reads a credential');
  },
};

export interface PinDoorsDeps {
  meta: MetaDb;
  viewFor: (connectionId: string, locale?: string) => Promise<SnapshotView | null>;
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase>; dialect: Dialect }>;
}

/** One door, live on this server. */
export interface LivePinDoor {
  installId: string;
  /** The key of the add-on that declares it. */
  owner: string;
  connectionId: string;
  door: PinDoor;
  key: PinDoorKey;
  /** By the add-on's own name for it. */
  table: (ref: string) => ResolvedTable;
  /** The four switches; what the add-on names no column for is on, with four digits. */
  settings: { digits: 4 | 6; names: boolean; here: boolean };
}

function tableIn(view: SnapshotView, real: string): ResolvedTable | null {
  let table: ResolvedTable;
  try {
    table = view.table(real);
  } catch {
    return null;
  }
  const rules = table.table;
  // The manifest was checked for this; a table made private since is closed to a tablet as well.
  return rules.private === true || rules.access !== undefined || rules.readLog !== undefined || table.primaryKey.length !== 1 ? null : table;
}

async function doorsOf(deps: PinDoorsDeps, install: InstalledManifest, options: { locale?: string | undefined; switchedOff?: boolean | undefined }): Promise<LivePinDoor[]> {
  const { id, manifestKey: owner, connectionId, status, kind } = install.row;
  const document = install.document as { pinDoors?: unknown; addOn?: { settingsTable?: string } } | null;
  if (kind !== 'add-on' || connectionId === null || status !== 'installed' || document?.pinDoors === undefined) return [];
  if (install.attachments.length > 0 && install.attachments.every((attachment) => attachment.disabledAt !== null)) return [];
  const read = pinDoorsSchema.safeParse(document.pinDoors);
  const view = read.success ? await deps.viewFor(connectionId, options.locale) : null;
  if (!read.success || view === null) return [];
  const records = (await appTablesRepo(deps.meta).forConnection(connectionId)).filter((record) => record.appKey === owner && record.manifestId === id && ['created', 'adopted', 'shared'].includes(record.state));
  const tableOf = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.ref === ref);
    return record === undefined ? null : tableIn(view, realTableOf(record));
  };
  const settingsRef = document.addOn?.settingsTable;
  const settingsTable = settingsRef === undefined ? null : tableOf(settingsRef);
  let row: Row | undefined;
  if (settingsTable !== null) {
    const { db } = await deps.data(connectionId);
    row = (await db.selectFrom(settingsTable.id).selectAll().orderBy(db.dynamic.ref(settingsTable.primaryKey[0]!)).limit(1).executeTakeFirst()) as Row | undefined;
  }
  const words = options.locale === undefined ? read.data : await inOwnWords(deps.meta, install, read.data, options.locale);
  return words.flatMap((door) => {
    const tables = new Map(pinDoorTables(door).map((ref) => [ref, tableOf(ref)]));
    if ([...tables.values()].some((table) => table === null)) return [];
    const says = (column: string | undefined, otherwise: boolean): boolean => (column === undefined || row === undefined ? otherwise : (booleanOf(row[column]) ?? false));
    if (options.switchedOff !== true && !says(door.settings?.on, true)) return [];
    const digits = door.settings?.digits === undefined || row === undefined ? 4 : Number(row[door.settings.digits]) >= 6 ? 6 : 4;
    return [{ installId: id, owner, connectionId, door, key: { installId: id, door: door.id }, table: (ref) => tables.get(ref)!, settings: { digits, names: says(door.settings?.names, true), here: says(door.settings?.here, true) } }];
  });
}

/** The door a tablet belongs to, or null when there is none now. */
export async function pinDoorFor(deps: PinDoorsDeps, key: PinDoorKey, locale?: string): Promise<LivePinDoor | null> {
  const install = await manifestsRepo(deps.meta, NO_SECRETS).findById(key.installId);
  return install === null ? null : ((await doorsOf(deps, install, { locale })).find((one) => one.door.id === key.door) ?? null);
}

/** The doors of an add-on by its key, on every database it is installed on; those the owner switched off as well. */
export async function pinDoorsNamed(deps: PinDoorsDeps, owner: string, door: string, connectionId?: string): Promise<LivePinDoor[]> {
  const out: LivePinDoor[] = [];
  for (const install of await manifestsRepo(deps.meta, NO_SECRETS).list()) {
    if (install.row.manifestKey !== owner || (connectionId !== undefined && install.row.connectionId !== connectionId)) continue;
    out.push(...(await doorsOf(deps, install, { switchedOff: true })).filter((one) => one.door.id === door));
  }
  return out;
}

/** Every door of every installed add-on: what is tidied. */
export async function allPinDoors(deps: PinDoorsDeps): Promise<LivePinDoor[]> {
  const out: LivePinDoor[] = [];
  for (const install of await manifestsRepo(deps.meta, NO_SECRETS).list()) out.push(...(await doorsOf(deps, install, { switchedOff: true })));
  return out;
}
