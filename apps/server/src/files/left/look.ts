// SPDX-License-Identifier: MIT
/**
 * FILES NOTHING NAMES ANY MORE: which they are.
 *
 * Adminium lists them for a person and never deletes one by itself. A file is
 * on the list only when every place that could name it was read and none does:
 *
 *  - Adminium's own store: settings, pages, mail and its queue, rows kept after
 *    their removal, jobs, everything but {@link KEEPS_TRACK};
 *  - every table of every connected database, read as it stands there: one an
 *    app or an add-on made, switched off or not, and one Adminium was told not
 *    to show;
 *  - the project's own folder;
 *  - a hold on the row the file is attached to, or on whoever uploaded it;
 *  - the row it is attached to, for as long as that row stands: a file may be
 *    a record's with no column naming it, whatever its pages show.
 *
 * WHEN UNSURE, NOTHING. Any row anywhere may name any file, so one database or
 * table that cannot be read empties the whole list, and what is in the way is
 * written down for the page to say. A file attached to a row of a table that
 * is read, but whose rows cannot be asked for, is left out by itself.
 *
 * Never on it: a file younger than {@link LEFT_AFTER_MS}, an upload nothing has
 * taken yet (its own sweep bins it), one in the bin, one of the Files page's
 * library, one of a table kept apart, and the kinds Adminium clears away itself
 * (exports, labels, package copies, a stranger's upload).
 */
import { createReadStream } from 'node:fs';
import { readdir, realpath, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { parseDatabaseModel } from '@adminium/engine';
import { AUDIT_ENTITY_KEY_MAX, LEFT_IN_THE_WAY, META_TABLE_NAMES, auditEntityKeyPart, connectionsRepo, filesRepo, holdsRepo, isRowHeld, overridesRepo, snapshotsRepo, type Connection, type FileKind, type LeftUnread, type MetaDb, type StoredFile } from '@adminium/meta';
import { sql, type Kysely, type TableMetadata } from 'kysely';

import { addOnTablesFor } from '../../apps/add-on-tables.js';
import { decryptSecret, SecretIntegrityError, SecretFormatError } from '../../config/secrets.js';
import { applyOverrides } from '../../connections/effective-schema.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { SnapshotView, type ResolvedTable } from '../../crud/identifiers.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { EMAIL_SEND_JOB_KIND, emailEnvelopeKey } from '../../email/send.js';
import { openText, SMS_SEND_JOB_KIND } from '../../sms/send/job.js';
import { fileIdsOfTable, fileIdsWritten } from './scan.js';

/** A file is left alone this long after it was made. */
export const LEFT_AFTER_MS = 30 * 86_400_000;

/** The kinds a row, a page or a setting keeps by naming them. */
export const LEFT_KINDS: readonly FileKind[] = ['upload', 'mail', 'branding', 'landing', 'document', 'import', 'archive', 'schema'];

/** Tables of Adminium's own that write down what became of a file, and keep none by it. */
export const KEEPS_TRACK: ReadonlySet<string> = new Set([
  'adminium_files',
  'adminium_left_files',
  'adminium_left_looks',
  // What was done, and who read what.
  'adminium_audit_log',
  'adminium_read_log',
  // Which guest sent a file; the row that took it names it.
  'adminium_public_uploads',
]);

export interface LeftFilesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  /** Opens the messages waiting to go out, which are kept sealed. */
  secret: string;
  /** The project's own folder, where there is one. */
  projectRoot?: string | null | undefined;
  /** Where this server keeps its own store and the files themselves: never read as part of the project. */
  dataDir?: string | undefined;
}

export interface LeftFilesFound {
  files: string[];
  /** Something could not be read, so nothing is listed. */
  stopped: boolean;
  unread: LeftUnread[];
}

const PAGE = 500;

/** The files nothing names. `among`: only these, whatever their age, in the bin or not. */
export async function filesLeft(deps: LeftFilesDeps, input: { now: number; among?: readonly string[] | undefined; signal?: AbortSignal | undefined }): Promise<LeftFilesFound> {
  const { meta } = deps;
  const left = new Map<string, StoredFile>();
  const files = filesRepo(meta);
  for (let after: string | null = null; ; ) {
    const page: StoredFile[] = await files.listTaken({ kinds: LEFT_KINDS, before: input.now - LEFT_AFTER_MS, afterId: after, limit: PAGE, ...(input.among === undefined ? {} : { among: input.among }) });
    // A key that does not hold the file's id could be named with nothing to know it by.
    for (const file of page) if (file.storageKey.includes(file.id)) left.set(file.id, file);
    if (page.length < PAGE) break;
    after = page.at(-1)!.id;
  }
  const unread: LeftUnread[] = [];
  const done = (): LeftFilesFound => {
    const stopped = unread.some((one) => LEFT_IN_THE_WAY.has(one.kind));
    return { files: stopped ? [] : [...left.keys()].sort(), stopped, unread };
  };
  const named = (ids: readonly string[]): void => {
    for (const id of ids) left.delete(id);
    input.signal?.throwIfAborted();
  };
  if (left.size === 0) return done();

  // Holds first: while they cannot be read this throws, and nothing is listed.
  const held = await holdsRepo(meta).heldKeys();
  for (const file of left.values()) {
    if (isRowHeld(held, file.entityConnectionId, file.entityTable, file.entityId) || (file.uploadedBy !== null && held.users.has(file.uploadedBy))) left.delete(file.id);
  }

  await inOurStore(meta, named);
  await inSealedMessages(deps, named);
  if (deps.projectRoot !== undefined && deps.projectRoot !== null) {
    try {
      await inFolder(deps.projectRoot, deps.dataDir, named);
    } catch (error) {
      if (input.signal?.aborted === true) throw error;
      unread.push({ kind: 'folder', database: null, table: null });
    }
  }

  const connections = await connectionsRepo(meta, NO_SECRETS).list();
  for (const connection of connections) {
    if (left.size === 0) break;
    const theirs = [...left.values()].filter((file) => file.entityConnectionId === connection.id);
    // A schema kept as a file has no rows: none names a file, and none can be asked for.
    if (connection.sourceKind !== 'dsn') {
      for (const file of theirs) left.delete(file.id);
      continue;
    }
    if (connection.disabled) {
      unread.push({ kind: 'paused', database: connection.name, table: null });
      continue;
    }
    try {
      unread.push(...(await inDatabase(deps, connection, named, input.signal)));
      for (const file of await stillAttached(deps, connection, theirs.filter((one) => left.has(one.id)), unread)) left.delete(file.id);
    } catch (error) {
      if (input.signal?.aborted === true) throw error;
      unread.push({ kind: 'database', database: connection.name, table: null });
    }
  }
  // Made for a database that is no longer connected: its rows may stand somewhere, and cannot be asked for.
  const known = new Set(connections.map((connection) => connection.id));
  const away = [...left.values()].filter((file) => file.entityConnectionId !== null && !known.has(file.entityConnectionId));
  if (away.length > 0) unread.push({ kind: 'removed', database: null, table: null });
  for (const file of away) left.delete(file.id);
  return done();
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('looking for files stores no credential');
  },
  decrypt: (): string => {
    throw new Error('looking for files reads no credential');
  },
};

/** What Adminium's own store names. One of its tables that cannot be read fails the look. */
async function inOurStore(meta: MetaDb, named: (ids: readonly string[]) => void): Promise<void> {
  const db = meta.db.withoutPlugins();
  const ours = new Set<string>(META_TABLE_NAMES.filter((name) => !KEEPS_TRACK.has(name)));
  const schema = meta.dialect === 'postgres' ? (await sql<{ s: string }>`select current_schema() as s`.execute(db)).rows[0]!.s : null;
  for (const table of await db.introspection.getTables()) {
    if (table.isView || !ours.has(table.name) || (schema !== null && table.schema !== schema)) continue;
    const key = table.columns.some((column) => column.name === 'id') ? ['id'] : [];
    for await (const ids of fileIdsOfTable(db, meta.dialect, table, key)) named(ids);
  }
}

/** What a queued mail or text names: its words are sealed, so they are opened here and read as any other value. */
async function inSealedMessages(deps: LeftFilesDeps, named: (ids: readonly string[]) => void): Promise<void> {
  const mailKey = emailEnvelopeKey(deps.secret);
  for (let after = ''; ; ) {
    const rows = await deps.meta.db.selectFrom('adminium_jobs').select(['id', 'kind', 'payload']).where('kind', 'in', [EMAIL_SEND_JOB_KIND, SMS_SEND_JOB_KIND]).where('id', '>', after).orderBy('id').limit(PAGE).execute();
    for (const row of rows) {
      const payload = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as { envelope?: unknown } | null;
      if (typeof payload?.envelope !== 'string') continue;
      try {
        named(fileIdsWritten(row.kind === EMAIL_SEND_JOB_KIND ? decryptSecret(payload.envelope, mailKey) : JSON.stringify(openText(payload.envelope, deps.secret))));
      } catch (error) {
        // One that cannot be opened can never be sent either, and names nothing.
        if (!(error instanceof SecretFormatError || error instanceof SecretIntegrityError)) throw error;
      }
    }
    if (rows.length < PAGE) return;
    after = rows.at(-1)!.id;
  }
}

/** Folders that hold other people's code, and what Git keeps. */
const PASSED_BY: ReadonlySet<string> = new Set(['node_modules', '.git']);
/** Files that are no text: pictures, sound, film, fonts, archives, programs, databases; and logs, which say what was and keep nothing. */
const NO_TEXT_FILE =
  /\.(?:png|jpe?g|gif|webp|avif|heic|bmp|tiff?|ico|icns|psd|mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|m4v|mov|webm|avi|mkv|woff2?|ttf|otf|eot|zip|gz|tgz|bz2|xz|zst|7z|rar|tar|jar|exe|dll|so|dylib|node|wasm|db|sqlite3?|(?:db|sqlite3?)-(?:wal|shm|journal)|log)$/i;
/** Characters of a part that may hold the beginning of an id its end is not in. */
const CARRIED = 64;

/** What the project's folder names: every file of it, of any size, read in parts. */
async function inFolder(root: string, dataDir: string | undefined, named: (ids: readonly string[]) => void): Promise<void> {
  const seen = new Set<string>();
  if (dataDir !== undefined) seen.add(await realpath(dataDir).catch(() => resolve(dataDir)));
  const walk = async (folder: string): Promise<void> => {
    const place = await realpath(folder);
    if (seen.has(place)) return;
    seen.add(place);
    for (const entry of await readdir(folder)) {
      if (PASSED_BY.has(entry)) continue;
      const path = join(folder, entry);
      // A link to nothing, or a file deleted this moment, names nothing.
      const kind = await stat(path).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      });
      if (kind?.isDirectory() === true) await walk(path);
      else if (kind?.isFile() === true && !NO_TEXT_FILE.test(entry)) {
        let carried = '';
        for await (const part of createReadStream(path, { encoding: 'latin1' })) {
          const text = carried + (part as string);
          named(fileIdsWritten(text));
          carried = text.slice(-CARRIED);
        }
      }
    }
  };
  await walk(root);
}

/** Names of tables as a file's row keeps them. */
const partsOf = (table: { id: string; name: string }): string[] => [auditEntityKeyPart(table.id), auditEntityKeyPart(table.name)];

/** What the rows of one database name. Answers the tables that could not be read. */
async function inDatabase(deps: LeftFilesDeps, connection: Connection, named: (ids: readonly string[]) => void, signal: AbortSignal | undefined): Promise<LeftUnread[]> {
  const { db, dialect } = await deps.manager.data(connection.id);
  const source = db as unknown as Kysely<SourceDatabase>;
  // One connected and not read yet has rows all the same.
  const snapshot = await snapshotsRepo(deps.meta).latest(connection.id);
  const model = snapshot === null ? null : parseDatabaseModel(snapshot.schema);
  const missed: LeftUnread[] = [];
  for (const table of await tablesThere(source)) {
    const read = model?.tables.find((one) => one.name === table.name && (dialect !== 'postgres' || (one.schema ?? 'public') === (table.schema ?? 'public')));
    try {
      for await (const ids of fileIdsOfTable(source, dialect, table, read?.primaryKey ?? [])) named(ids);
    } catch {
      signal?.throwIfAborted();
      missed.push({ kind: 'table', database: connection.name, table: dialect === 'postgres' && (table.schema ?? 'public') !== 'public' ? `${table.schema!}.${table.name}` : table.name });
    }
  }
  return missed;
}

/** Whether the row of this key is there. One that cannot be asked for counts as there. */
async function rowStands(db: Kysely<SourceDatabase>, table: ResolvedTable, key: string): Promise<boolean> {
  try {
    return (await fetchByPk(db, table, parseRecordId(table, key))) !== undefined;
  } catch {
    return true;
  }
}

/** The tables that stand in a database now, but for Adminium's own. */
async function tablesThere(db: Kysely<SourceDatabase>): Promise<TableMetadata[]> {
  const ours = new Set<string>(META_TABLE_NAMES);
  return (await db.introspection.getTables()).filter((table) => !table.isView && !ours.has(table.name));
}

/** Of these files, all of one database, those whose row stands or was removed and is kept, or whose row cannot be asked for. */
async function stillAttached(deps: LeftFilesDeps, connection: Connection, files: readonly StoredFile[], unread: LeftUnread[]): Promise<StoredFile[]> {
  if (files.length === 0) return [];
  const { meta } = deps;
  const { db } = await deps.manager.data(connection.id);
  const source = db as unknown as Kysely<SourceDatabase>;
  const snapshot = await snapshotsRepo(meta).latest(connection.id);
  if (snapshot === null) return [...files];
  const model = parseDatabaseModel(snapshot.schema);
  const active = await overridesRepo(meta).listForConnection(connection.id, { status: 'active' });
  const view = new SnapshotView(connection.id, applyOverrides(model, active, { addOnTables: await addOnTablesFor(meta, connection.id, model) }));
  const real = await tablesThere(source);
  const out: StoredFile[] = [];
  const said = new Set<string>();
  const cannotTell = (kind: 'apart' | 'set-aside', table: string): void => {
    if (said.has(`${kind}/${table}`)) return;
    said.add(`${kind}/${table}`);
    unread.push({ kind, database: connection.name, table });
  };
  for (const file of files) {
    // A key too long to be kept whole finds no row, though it may stand.
    if (file.entityTable === null || file.entityId === null || file.entityId.length >= AUDIT_ENTITY_KEY_MAX) {
      out.push(file);
      continue;
    }
    const found = view.model.tables.find((table) => partsOf(table).includes(file.entityTable as string));
    if (found !== undefined && (found.special !== undefined || found.private === true)) {
      cannotTell('apart', found.name);
      out.push(file);
      continue;
    }
    let table: ResolvedTable | null = null;
    try {
      table = found === undefined ? null : view.table(found.id);
    } catch {
      table = null;
    }
    if (table === null) {
      // Dropped with its rows, or there and only not read?
      const bare = file.entityTable.slice(file.entityTable.lastIndexOf('.') + 1);
      const there = real.find((one) => auditEntityKeyPart(one.name) === bare || auditEntityKeyPart(one.name) === file.entityTable);
      if (there === undefined) continue;
      cannotTell('set-aside', there.name);
      out.push(file);
      continue;
    }
    const removed = await meta.db.selectFrom('adminium_removed_rows').select('id').where('connectionId', '=', connection.id).where('entityTable', 'in', partsOf(table)).where('entityId', '=', file.entityId).limit(1).executeTakeFirst();
    if (removed !== undefined || (await rowStands(source, table, file.entityId))) out.push(file);
  }
  return out;
}
