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
 *  - the row it is attached to, where a page shows such a row's attachments:
 *    there no column names it, and it is shown all the same.
 *
 * WHEN UNSURE, NOT LISTED. What could not be read is written down, and no file
 * it could name is on the list: a database that did not answer keeps every file
 * made for it, and every file made for none.
 *
 * Never on it: a file younger than {@link LEFT_AFTER_MS}, an upload nothing has
 * taken yet (its own sweep bins it), one in the bin, one of the Files page's
 * library, one of a table kept apart, and the kinds Adminium clears away itself
 * (exports, labels, package copies, a stranger's upload).
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

import { parseDatabaseModel } from '@adminium/engine';
import { META_TABLE_NAMES, auditEntityKeyPart, connectionsRepo, filesRepo, holdsRepo, isRowHeld, overridesRepo, snapshotsRepo, type Connection, type FileKind, type LeftUnread, type MetaDb, type StoredFile } from '@adminium/meta';
import { sql, type Kysely, type TableMetadata } from 'kysely';

import { addOnTablesFor } from '../../apps/add-on-tables.js';
import { decryptSecret, SecretIntegrityError, SecretFormatError } from '../../config/secrets.js';
import { applyOverrides } from '../../connections/effective-schema.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { SnapshotView, type ResolvedTable } from '../../crud/identifiers.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { EMAIL_SEND_JOB_KIND, emailEnvelopeKey } from '../../email/send.js';
import { openText, SMS_SEND_JOB_KIND } from '../../sms/send/job.js';
import { tablesShowingAttachments } from '../column-blocks.js';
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
}

export interface LeftFilesFound {
  files: string[];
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
  const done = (): LeftFilesFound => ({ files: [...left.keys()].sort(), unread });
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
      await inFolder(deps.projectRoot, named);
    } catch (error) {
      if (input.signal?.aborted === true) throw error;
      unread.push({ kind: 'folder', database: null, table: null });
      left.clear();
    }
  }

  const connections = await connectionsRepo(meta, NO_SECRETS).list();
  for (const connection of connections) {
    if (left.size === 0) break;
    // Files made for this database, and those made for none.
    const theirs = (): StoredFile[] => [...left.values()].filter((file) => file.entityConnectionId === connection.id || file.entityConnectionId === null);
    const drop = (some: readonly StoredFile[]): void => some.forEach((file) => left.delete(file.id));
    try {
      const missed = await inDatabase(deps, connection, named, input.signal);
      unread.push(...missed);
      if (missed.length > 0) drop(theirs());
      else drop(await stillShown(deps, connection, theirs(), unread));
    } catch (error) {
      if (input.signal?.aborted === true) throw error;
      unread.push({ kind: 'database', database: connection.name, table: null });
      drop(theirs());
    }
  }
  // Made for a database that is no longer connected: it may stand somewhere, and its rows name them.
  const known = new Set(connections.map((connection) => connection.id));
  const away = [...left.values()].filter((file) => file.entityConnectionId !== null && !known.has(file.entityConnectionId));
  if (away.length > 0) unread.push({ kind: 'database', database: null, table: null });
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

/** Folders nobody writes a file's name into by hand, and files that are no text. */
const PASSED_BY: ReadonlySet<string> = new Set(['node_modules', '.git', 'dist', 'build', '.turbo', '.cache']);
const TEXT_FILES: ReadonlySet<string> = new Set(['.json', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.html', '.md', '.mdx', '.txt', '.svg', '.yml', '.yaml', '.toml', '.sql', '.vue', '.svelte', '.astro']);

async function inFolder(root: string, named: (ids: readonly string[]) => void): Promise<void> {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      if (!PASSED_BY.has(entry.name)) await inFolder(path, named);
    } else if (entry.isFile() && TEXT_FILES.has(extname(entry.name).toLowerCase()) && (await stat(path)).size <= 16 * 1_048_576) {
      named(fileIdsWritten(await readFile(path, 'utf8')));
    }
  }
}

/** Names of tables as a file's row keeps them. */
const partsOf = (table: { id: string; name: string }): string[] => [auditEntityKeyPart(table.id), auditEntityKeyPart(table.name)];

/** What the rows of one database name. Answers the tables that could not be read. */
async function inDatabase(deps: LeftFilesDeps, connection: Connection, named: (ids: readonly string[]) => void, signal: AbortSignal | undefined): Promise<LeftUnread[]> {
  const { db, dialect } = await deps.manager.data(connection.id);
  const source = db as unknown as Kysely<SourceDatabase>;
  const snapshot = await snapshotsRepo(deps.meta).latest(connection.id);
  if (snapshot === null) throw new Error('This database was never read.');
  const model = parseDatabaseModel(snapshot.schema);
  const schemas = new Set(model.tables.map((table) => table.schema ?? 'public'));
  const missed: LeftUnread[] = [];
  for (const table of await tablesThere(source)) {
    const read = model.tables.find((one) => one.name === table.name && (dialect !== 'postgres' || (one.schema ?? 'public') === (table.schema ?? 'public')));
    try {
      for await (const ids of fileIdsOfTable(source, dialect, table, read?.primaryKey ?? [])) named(ids);
    } catch {
      signal?.throwIfAborted();
      // Another program's schema, closed to this account: nothing of Adminium's was ever written there.
      if (dialect === 'postgres' && read === undefined && !schemas.has(table.schema ?? 'public')) continue;
      missed.push({ kind: 'table', database: connection.name, table: table.name });
    }
  }
  return missed;
}

/** The tables that stand in a database now, but for Adminium's own. */
async function tablesThere(db: Kysely<SourceDatabase>): Promise<TableMetadata[]> {
  const ours = new Set<string>(META_TABLE_NAMES);
  return (await db.introspection.getTables()).filter((table) => !table.isView && !ours.has(table.name));
}

/** Of these files, attached to rows, those that a page still shows or a removed row would bring back, or that nothing can be told of. */
async function stillShown(deps: LeftFilesDeps, connection: Connection, files: readonly StoredFile[], unread: LeftUnread[]): Promise<StoredFile[]> {
  const attached = files.filter((file) => file.entityConnectionId === connection.id && file.entityTable !== null && file.entityId !== null);
  if (attached.length === 0) return [];
  const { meta } = deps;
  const { db } = await deps.manager.data(connection.id);
  const source = db as unknown as Kysely<SourceDatabase>;
  const model = parseDatabaseModel((await snapshotsRepo(meta).latest(connection.id))!.schema);
  const active = await overridesRepo(meta).listForConnection(connection.id, { status: 'active' });
  const view = new SnapshotView(connection.id, applyOverrides(model, active, { addOnTables: await addOnTablesFor(meta, connection.id, model) }));
  const real = await tablesThere(source);
  const showing = await tablesShowingAttachments(meta, connection.id);
  const out: StoredFile[] = [];
  const said = new Set<string>();
  const cannotTell = (kind: 'apart' | 'set-aside', table: string): void => {
    if (said.has(`${kind}/${table}`)) return;
    said.add(`${kind}/${table}`);
    unread.push({ kind, database: connection.name, table });
  };
  for (const file of attached) {
    const found = view.model.tables.find((table) => partsOf(table).includes(file.entityTable!));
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
      const bare = file.entityTable!.slice(file.entityTable!.lastIndexOf('.') + 1);
      const there = real.find((one) => auditEntityKeyPart(one.name) === bare || auditEntityKeyPart(one.name) === file.entityTable);
      if (there === undefined) continue;
      cannotTell('set-aside', there.name);
      out.push(file);
      continue;
    }
    const removed = await meta.db.selectFrom('adminium_removed_rows').select('id').where('connectionId', '=', connection.id).where('entityTable', 'in', partsOf(table)).where('entityId', '=', file.entityId!).limit(1).executeTakeFirst();
    if (removed !== undefined || (showing.has(table.id) && (await fetchByPk(source, table, parseRecordId(table, file.entityId!))) !== undefined)) out.push(file);
  }
  return out;
}
