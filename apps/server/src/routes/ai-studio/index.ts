// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ADMINIUM STUDIO, FORWARDED: an add-on page's presets, credits and runs, sent on to Studio on
 * adminium.app as the signed-in person. Mounted under `/api/v1`:
 *
 *   GET  /ai/studio/presets    what Studio offers this server's apps, in the person's language (60 s cache)
 *   GET  /ai/studio/credits    the account's credits left and pay as you go
 *   POST /ai/studio/runs       run a preset on a record and the person's inputs
 *   GET  /ai/studio/runs/:id   a run's state (a long job is polled on the person's request only)
 *
 * Every run started here is kept in `adminium_studio_runs` (0233): whose it is, so a poll by anybody
 * else finds nothing, and the first time a poll finds a long job done, its results as kept here
 * (each picture or file by its file id), answered to every later poll, after a restart too. One
 * poll keeps them (a claim in the database); rows go a week after they were made (the nightly sweep).
 *
 * Studio's prompts, models and pictures run on adminium.app; this server sends what a preset asks for
 * and keeps what comes back. For an add-on's page (the data kit's `studio`), as the signed-in person:
 * a session, never an API key, holding `ai.make`. Studio off (`ADMINIUM_STUDIO_URL` unset) is a 404
 * `STUDIO_OFF` to everyone.
 *
 * WHAT LEAVES THE SERVER ON A RUN, and the order everything is asked in:
 *   1. every file named is one the person may read (the files routes' own rule), a JPEG, PNG or WebP of
 *      at most 5 MiB, at most 8 of them (the preset's own `max_pictures`, 4 unless it says more, once
 *      its description is read); the record is one they may open (the data route's own read,
 *      their grants, row limits and masks), its table named as the database has it or by the preset's
 *      short name (`products`, kept as `ecommerce_shop_products`). A refusal here is answered before
 *      Studio is asked anything (a short name the tables of several apps share here is opened once the
 *      preset says whose it is: after the presets list, still before the run);
 *   2. the preset's description (from the presets list) says which columns it `reads`: of the record,
 *      of a row it links to (`via`), of the last rows that link to it (`of`), of the one row of a
 *      settings table (`single`; an add-on's own when it names one, `addOn`; never a secret or a
 *      personal column). Only those, as the person
 *      reads them, are sent; nothing else of any row;
 *   3. pictures go as the cleaned bytes (`cleanPicture`: no place, no camera, no comment), inline;
 *   4. only the inputs the preset asks for are sent.
 * Studio's pictures come back as bytes; each is kept as the person's own unattached upload (made with
 * AI, cleaned, for the record's database) and answered by its file id. So is a file that is no
 * picture (a print PDF, an MP4 video), where this server takes its kind (`files.allowedTypes`); one
 * it does not take is not kept, and the run's `notes` say so beside Studio's own. Texts, numbers and lists pass
 * through. New rows (`rows`) pass through for the add-on's page to save as the person, in order, when
 * they save: this server writes none of them. A row's table is named as this database has it (an
 * add-on that prefixes its tables keeps Media's `media` as `media_media`), and a picture of the run it
 * takes (`files`: `picture#0`) by the file id the picture was kept under. Each run is audited as
 * `studio.run`: the preset, the credits charged, the run and the file ids, never the words.
 *
 * WHAT A PAGE IS TOLD BESIDE THE PRESETS: `tables`, by each app and add-on installed here (those
 * Studio is told of), its short table names as this database names them (`{ "ecommerce-shop":
 * { "products": "ecommerce_shop_products" } }`), so its record picker and its saves name the real
 * tables. Only the installs' own tables; Studio is never sent them.
 *
 * WHAT STUDIO IS TOLD OF THIS SERVER: its apps and its add-ons, apart (`apps`, `addons`), each as
 * `key@version`, so it offers the presets they fit (a preset that keeps its results in Media needs
 * the Media add-on). The table names a preset uses are its app's own short names: they are found
 * here on the database of the run, never sent from here.
 */
import { Readable } from 'node:stream';

import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { appTablesRepo, filesRepo, realTableOf, settingsRepo, STUDIO_RUN_ID_WIDTH, studioRunsRepo, type FileMade, type MetaDb, type StoredFile } from '@adminium/meta';

import { createStudioClient, type StudioClient, type StudioFetch } from '../../ai-studio/client.js';
import type { StudioConfig } from '../../ai-studio/config.js';
import { audited } from '../../audit/coverage.js';
import { listAsPerson, readAsPerson } from '../../crud/as-person.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import type { FileRecord } from '../../files/read-limited.js';
import { tableIdOf } from '../../files/read-limited.js';
import { fileReadRule } from '../../files/read-rule.js';
import type { SniffTypeKey } from '../../files/sniff.js';
import type { FileStore } from '../../files/store.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { cleanPicture, PictureRefused, readCapped } from '../../public-api/picture.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { studioAnswer, studioPresetsAnswer, studioRunBody, studioRunParams, type StudioRunBody, type StudioTableNames } from './schema.js';

/** How long one list of presets is kept, per language and set of apps. */
export const STUDIO_PRESETS_TTL_MS = 60_000;
/**
 * Pictures a run may send, and the largest (Studio's own limits): a preset's `max_pictures`, 4
 * unless it says more (a slide video's 8), never past {@link STUDIO_MOST_PICTURES}.
 */
export const STUDIO_MAX_PICTURES = 4;
export const STUDIO_MOST_PICTURES = 8;
export const STUDIO_MAX_PICTURE_BYTES = 5 * 1024 * 1024;
const STUDIO_PICTURE_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);
/** The most rows a preset's `of` read sends, whatever it asks. */
const STUDIO_MAX_RELATED_ROWS = 20;
/** A poll keeping a done job's results longer than this died on the way: the next poll takes over. */
export const STUDIO_CLAIM_STALE_MS = 5 * 60_000;
/** What a poll is told while another keeps the job's results. */
const STUDIO_KEEPING_POLL_AFTER_S = 2;

export interface AiStudioRoutesDeps {
  meta: MetaDb;
  storage: FileStore;
  /** Where Studio is and its key; null: Studio is off. */
  config: StudioConfig | null;
  /** Swapped in tests: how Studio is reached, and how long it is waited for. */
  fetch?: StudioFetch;
  readTimeoutMs?: number;
  runTimeoutMs?: number;
  /** A trial's per-file limit (`ADMINIUM_TRIAL_UPLOAD_MAX_MB`): a picture Studio made is no larger. */
  uploadMaxBytes?: number | null | undefined;
  /** The files routes' read rule, as compose gives it to them. */
  hiddenFile?: ((request: FastifyRequest, file: StoredFile) => Promise<boolean>) | undefined;
  reachesRecord?: ((request: FastifyRequest, record: FileRecord, action: 'read' | 'update', opts?: { logged?: boolean }) => Promise<boolean>) | undefined;
  /** A file kept in a secret or personal column is not sent to Studio. */
  privateFile?: ((file: StoredFile) => Promise<'secret' | 'personal' | null>) | undefined;
  now?: () => number;
}

/** A preset as Studio describes it: the parts this server reads. */
interface PresetRead {
  table: string;
  columns: string[];
  as?: string;
  via?: string;
  of?: string;
  last?: number;
  /** The one row of a settings table, linked to nothing; of the add-on `addOn` names, when given. */
  single?: true;
  addOn?: string;
}
interface PresetDescription {
  id: string;
  /** The app (or add-on) whose short table names it uses: `crm` of `crm@1.2.0`; null for a preset for any app (`*`). */
  appKey: string | null;
  inputs: { id: string; kind: string }[];
  reads: PresetRead[];
  /** The most pictures one run of it sends. */
  maxPictures: number;
}

/** A preset's short table name as this database has it. */
type TableNamer = (ref: string) => string;
const asNamed: TableNamer = (ref) => ref;

type Row = Record<string, unknown>;
const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = (value: unknown, max = 200): string | null => (typeof value === 'string' && value !== '' && value.length <= max ? value : null);

/** A preset's description read from Studio's list, or null for one this server cannot read. */
function presetOf(value: unknown): PresetDescription | null {
  if (!isObject(value) || typeof value.id !== 'string') return null;
  const inputs = Array.isArray(value.inputs) ? value.inputs.filter(isObject).flatMap((input) => (typeof input.id === 'string' && typeof input.kind === 'string' ? [{ id: input.id, kind: input.kind }] : [])) : [];
  const reads: PresetRead[] = [];
  for (const read of Array.isArray(value.reads) ? value.reads : []) {
    if (!isObject(read) || typeof read.table !== 'string' || !Array.isArray(read.columns)) return null;
    const columns = read.columns.filter((column): column is string => typeof column === 'string');
    reads.push({
      table: read.table,
      columns,
      ...(typeof read.as === 'string' ? { as: read.as } : {}),
      ...(typeof read.via === 'string' ? { via: read.via } : {}),
      ...(typeof read.of === 'string' ? { of: read.of } : {}),
      ...(typeof read.last === 'number' ? { last: read.last } : {}),
      ...(read.single === true ? { single: true as const } : {}),
      ...(typeof read.addOn === 'string' && read.addOn !== '' ? { addOn: read.addOn } : {}),
    });
  }
  const app = typeof value.app === 'string' ? value.app : '*';
  const appKey = app === '*' ? null : (app.split('@')[0] ?? null);
  const most = typeof value.max_pictures === 'number' && Number.isInteger(value.max_pictures) ? Math.max(1, Math.min(STUDIO_MOST_PICTURES, value.max_pictures)) : STUDIO_MAX_PICTURES;
  return { id: value.id, appKey: appKey === '' ? null : appKey, inputs, reads, maxPictures: most };
}

/** A picture of the run as a new row names it: its output field and its place among that field's pictures. */
const pictureRef = (field: string, index: number): string => `${field}#${String(index)}`;

/**
 * New rows a run hands back (`rows`), as the add-on's page saves them: each row's table as this
 * database names it, and each picture of the run it takes by the file id the picture was kept
 * under. A picture that was not kept is left out of the row (the row is saved without it). Links
 * (`$record`, an earlier row's ref) pass as Studio said them: the page knows both.
 */
function rowsHere(value: unknown, named: TableNamer, kept: ReadonlyMap<string, string>): unknown {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!isObject(row) || typeof row.table !== 'string') return [];
    const files: Row = {};
    for (const [column, ref] of Object.entries(isObject(row.files) ? row.files : {})) {
      const id = typeof ref === 'string' ? kept.get(ref) : undefined;
      if (id !== undefined) files[column] = id;
    }
    return [{ ...row, table: named(row.table), ...(isObject(row.files) ? { files } : {}) }];
  });
}

/** A long job Studio started: answered with its id and when to ask again, its results to come. */
const isJob = (answer: Row): boolean => typeof answer.job === 'string' && !Array.isArray(answer.results);

/**
 * A run's notes: Studio's (what it changed on the way, a field it trimmed), then this server's (a
 * file it did not keep). Left out when there are none.
 */
function withNotes(answer: Row, ours: readonly string[]): Row {
  const theirs = Array.isArray(answer.notes) ? answer.notes.filter((note): note is string => typeof note === 'string') : [];
  const all = [...theirs, ...ours];
  if (all.length === 0) {
    const { notes: _none, ...rest } = answer;
    return rest;
  }
  return { ...answer, notes: all };
}

/** Only these columns of a row, as the person read them. */
function pick(row: Row | null, columns: readonly string[]): Row {
  const out: Row = {};
  if (row === null) return out;
  for (const column of columns) if (Object.prototype.hasOwnProperty.call(row, column)) out[column] = row[column];
  return out;
}

/** The pictures Studio's results are kept as: their kind in the files' type list, and their extension. */
const PICTURE_KINDS: Record<string, { type: SniffTypeKey; ext: string }> = { 'image/png': { type: 'png', ext: 'png' }, 'image/jpeg': { type: 'jpeg', ext: 'jpg' }, 'image/webp': { type: 'webp', ext: 'webp' } };
/**
 * The files that are no picture: a print PDF, a video. Each is kept only where this server takes its
 * kind (`files.allowedTypes`), so it can be saved into a column that takes it (Media's file column
 * takes PDF, MP4 and WebM).
 */
const FILE_KINDS: Record<string, { type: SniffTypeKey; ext: string }> = { 'application/pdf': { type: 'pdf', ext: 'pdf' }, 'video/mp4': { type: 'mp4', ext: 'mp4' }, 'video/webm': { type: 'webm', ext: 'webm' } };

/** A file's name as Studio gave it, without its extension and anything a name should not hold; null for none. */
function fileStem(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const stem = value.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 80);
  return stem === '' ? null : stem;
}

export function aiStudioRoutes(deps: AiStudioRoutesDeps) {
  const { meta, storage, config } = deps;
  const now = deps.now ?? Date.now;
  const client: StudioClient | null =
    config === null
      ? null
      : createStudioClient({
          config,
          ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }),
          ...(deps.readTimeoutMs === undefined ? {} : { readTimeoutMs: deps.readTimeoutMs }),
          ...(deps.runTimeoutMs === undefined ? {} : { runTimeoutMs: deps.runTimeoutMs }),
        });
  const files = filesRepo(meta);
  const { canRead } = fileReadRule(deps);
  /** Studio's presets, by language and apps: one list a minute for the whole install. */
  const presetsCache = new Map<string, { at: number; answer: Row }>();
  /** Runs started here: whose they are, and once a poll found them done, what came back, kept (0233). */
  const studioRuns = studioRunsRepo(meta);

  /** The person behind a request, holding `ai.make`, on a server with Studio on: their id and Studio. */
  async function person(request: FastifyRequest): Promise<{ userId: string; studio: StudioClient }> {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('Adminium Studio is used by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
    const userId = request.user?.id;
    if (userId === undefined) throw new UnauthorizedError();
    if (client === null) throw new AppError(404, 'STUDIO_OFF', 'Adminium Studio is not switched on for this server.', { reason: 'studio-off' });
    if (!(await request.can(PERMISSIONS.aiMake))) throw new ForbiddenError('You do not have permission to make content with AI.', 'FORBIDDEN', { permission: PERMISSIONS.aiMake });
    return { userId, studio: client };
  }

  /** The apps and the add-ons installed here, apart, each as `key@version`: what Studio fits its presets to. */
  async function installed(): Promise<{ apps: string[]; addons: string[] }> {
    const rows = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'version', 'kind']).where('status', 'in', ['installed', 'updating']).execute();
    const of = (kind: string): string[] => [...new Set(rows.filter((row) => row.kind === kind).map((row) => `${row.manifestKey}@${row.version}`))].sort();
    return { apps: of('app'), addons: of('add-on') };
  }

  /**
   * How a preset's short table names read on one database: the table the install of its app made
   * there (`lessons` → `learning_platform_lessons` for an app that prefixes its tables), else an
   * add-on's (`media` → `media_media`), else another app's; a name no install records is the
   * table's own. The preset's own app is looked in first, so another app's table of the same short
   * name is never taken for its own.
   */
  async function tableNamer(connectionId: string | undefined, appKey: string | null): Promise<TableNamer> {
    if (connectionId === undefined) return asNamed;
    const addOnKeys = new Set((await meta.db.selectFrom('adminium_manifests').select('manifestKey').where('kind', '=', 'add-on').execute()).map((row) => row.manifestKey));
    const rank = (key: string): number => (key === appKey ? 0 : addOnKeys.has(key) ? 1 : 2);
    const live = (await liveTables(connectionId)).sort((a, b) => rank(a.appKey) - rank(b.appKey));
    const names = new Map<string, string>();
    for (const record of live) if (!names.has(record.ref)) names.set(record.ref, realTableOf(record));
    return (ref) => names.get(ref) ?? ref;
  }

  /** The tables the installs made or took on one database, as their app knows them (`ref`) and as they are named there. */
  async function liveTables(connectionId: string) {
    return (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.role === 'app' && (record.state === 'created' || record.state === 'adopted' || record.state === 'shared'));
  }

  /**
   * A run's record's table as the database names it: the name sent, when the database has that
   * table, else the one table an install made there under that short name (an add-on page sends the
   * preset's `products`, kept as `ecommerce_shop_products`). `many` when the installs of several apps
   * did: the preset's own app says which, once its description is read. Null for none.
   */
  async function recordTableOf(connectionId: string, table: string): Promise<string | 'many' | null> {
    if ((await tableIdOf(meta, connectionId, table)) !== null) return table;
    const named = new Set((await liveTables(connectionId)).filter((record) => record.ref === table).map((record) => realTableOf(record)));
    if (named.size > 1) return 'many';
    return [...named][0] ?? null;
  }

  /**
   * The table names an add-on page needs for its record picker and its saves, by each app and
   * add-on Studio is told of (`installed()`): each short name its install made or took (`products`)
   * to the table as the database names it (`ecommerce_shop_products`). Only the tables of the
   * installs; a package with none has an empty map. A key installed on several databases is named
   * as its first install's database has it.
   */
  async function tableNames(): Promise<StudioTableNames> {
    const rows = await meta.db
      .selectFrom('adminium_manifests')
      .select(['id', 'manifestKey', 'connectionId'])
      .where('status', 'in', ['installed', 'updating'])
      .where('kind', 'in', ['app', 'add-on'])
      .orderBy('id')
      .execute();
    const out: StudioTableNames = {};
    for (const row of rows) out[row.manifestKey] ??= {};
    const keyOf = new Map(rows.map((row) => [row.id, row.manifestKey]));
    const connections = [...new Set(rows.flatMap((row) => (row.connectionId === null ? [] : [row.connectionId])))];
    // A plain add-on kept once per server keeps its tables on a database its row does not name.
    for (const one of await meta.db.selectFrom('adminium_app_tables').select('connectionId').distinct().orderBy('connectionId').execute()) {
      if (!connections.includes(one.connectionId)) connections.push(one.connectionId);
    }
    for (const connectionId of connections) {
      for (const record of await liveTables(connectionId)) {
        const key = record.manifestId === null ? undefined : keyOf.get(record.manifestId);
        if (key === undefined || key !== record.appKey) continue;
        const names = (out[key] ??= {});
        names[record.ref] ??= realTableOf(record);
      }
    }
    return out;
  }

  async function presetsFor(studio: StudioClient, lang: string): Promise<Row> {
    const { apps, addons } = await installed();
    const key = `${lang}|${apps.join(',')}|${addons.join(',')}`;
    const kept = presetsCache.get(key);
    if (kept !== undefined && now() - kept.at < STUDIO_PRESETS_TTL_MS) return kept.answer;
    const answer = await studio.presets({ apps, addons, lang });
    if (presetsCache.size > 50) presetsCache.clear();
    presetsCache.set(key, { at: now(), answer });
    return answer;
  }

  /** A file named as an input, when the person may send it: else the answer a missing file gets. */
  async function inputFile(request: FastifyRequest, userId: string, fileId: string): Promise<StoredFile> {
    const missing = (): NotFoundError => new NotFoundError(`File ${fileId} not found.`);
    const file = await files.findById(fileId);
    if (file === null || file.kind !== 'upload' || file.deletedAt !== null) throw missing();
    if (!(await canRead(request, file))) throw missing();
    // An upload no record took yet is its uploader's alone.
    if (file.attachedAt === null && file.uploadedBy !== userId) throw missing();
    // A file a record keeps in a secret or personal column is somebody's data: it does not leave the server.
    const kept = (await deps.privateFile?.(file)) ?? null;
    if (kept !== null) throw missing();
    if (!STUDIO_PICTURE_TYPES.has(file.mime)) throw new AppError(422, 'STUDIO_INPUT_REFUSED', 'Adminium Studio takes a JPEG, PNG or WebP picture.', { fileId, mime: file.mime });
    if (file.sizeBytes > STUDIO_MAX_PICTURE_BYTES) throw new AppError(422, 'STUDIO_INPUT_REFUSED', 'Adminium Studio takes pictures of at most 5 MiB.', { fileId, maxBytes: STUDIO_MAX_PICTURE_BYTES });
    return file;
  }

  /** A picture's cleaned bytes, as base64: what a camera wrote beside it stays here. */
  async function cleanedPicture(file: StoredFile): Promise<{ mime: string; data: string }> {
    try {
      const opened = await storage.open(file);
      const bytes = await readCapped(opened.stream, STUDIO_MAX_PICTURE_BYTES);
      const clean = cleanPicture(bytes, file.mime);
      return { mime: clean.mime, data: clean.bytes.toString('base64') };
    } catch (error) {
      if (error instanceof PictureRefused) throw new AppError(422, 'STUDIO_INPUT_REFUSED', 'This picture could not be read as one.', { fileId: file.id });
      throw error;
    }
  }

  /** A table an install made on this database for `appKey` (an add-on's own `settings`), by its short name; null when it made none. */
  async function installTable(connectionId: string, appKey: string, ref: string): Promise<string | null> {
    const live = (await appTablesRepo(meta).forConnection(connectionId)).find(
      (one) => one.appKey === appKey && one.ref === ref && one.role === 'app' && (one.state === 'created' || one.state === 'adopted' || one.state === 'shared'),
    );
    return live === undefined ? null : realTableOf(live);
  }

  /**
   * The one row of a settings table a preset reads (`single`): its first row by its key, as the
   * person reads it, and of it only the columns the preset names that are neither secret nor
   * personal. Null when the table is not there, the person may not read it, or it has no row. An
   * add-on's table (`addOn`) is looked up as that add-on's install made it, never as an app's table
   * of the same short name.
   */
  async function settingsRow(app: FastifyInstance, request: FastifyRequest, connectionId: string, read: PresetRead & { as: string }, named: TableNamer): Promise<Row | null> {
    const name = read.addOn !== undefined ? await installTable(connectionId, read.addOn, read.table) : named(read.table);
    if (name === null) return null;
    const target = await tableIdOf(meta, connectionId, name);
    if (target === null) return null;
    const table = (await loadSnapshotView(meta, connectionId)).linkTable(target);
    if (table === null) return null;
    // A secret column, or one that holds somebody's personal data, never leaves the server.
    const columns = read.columns.filter((column) => {
      const known = table.columns.get(column);
      return known !== undefined && known.secret !== true && known.masked !== true;
    });
    if (columns.length === 0) return null;
    const order = table.primaryKey.length === 1 ? `${table.primaryKey[0]!}.asc` : undefined;
    // A table the person may not read lists nothing: it is sent as nothing, as a column they may not read is.
    const first = (await listAsPerson(app, request, connectionId, target, { ...(order === undefined ? {} : { order }), limit: 1 }))[0];
    return first === undefined ? null : pick(first, columns);
  }

  /**
   * The record's values the preset reads, as the person reads them, and nothing else. The record
   * was opened before (`opened`); a row it links to and the rows that link to it are read as the
   * person too, so a row or a column they may not read is not sent.
   */
  async function recordValues(app: FastifyInstance, request: FastifyRequest, record: NonNullable<StudioRunBody['record']>, own: { id: string; name: string; primaryKey: string[] }, opened: Row, reads: readonly PresetRead[], named: TableNamer): Promise<Row> {
    const [first, ...related] = reads;
    if (first === undefined) return {};
    const values = pick(opened, first.columns);
    for (const read of related) {
      if (read.as === undefined) continue;
      if (read.single === true) {
        const row = await settingsRow(app, request, record.connectionId, { ...read, as: read.as }, named);
        if (row !== null) values[read.as] = row;
        continue;
      }
      const target = await tableIdOf(meta, record.connectionId, named(read.table));
      if (target === null) continue;
      if (read.via !== undefined) {
        const link = opened[read.via];
        if (link === null || link === undefined || typeof link === 'object') continue;
        values[read.as] = pick(await readAsPerson(app, request, record.connectionId, target, String(link)), read.columns);
      } else if (read.of !== undefined && own.primaryKey.length === 1) {
        const key = opened[own.primaryKey[0]!] ?? record.id;
        const view = await loadSnapshotView(meta, record.connectionId);
        const targetTable = view.linkTable(target);
        const order = targetTable !== null && targetTable.primaryKey.length === 1 ? `${targetTable.primaryKey[0]!}.desc` : undefined;
        const limit = Math.max(1, Math.min(STUDIO_MAX_RELATED_ROWS, Math.floor(read.last ?? 1)));
        const rows = await listAsPerson(app, request, record.connectionId, target, { where: { column: read.of, op: 'eq', value: key }, ...(order === undefined ? {} : { order }), limit });
        values[read.as] = rows.map((row) => pick(row, read.columns));
      }
    }
    return values;
  }

  /**
   * A run's answer as the person is given it: each picture and file kept as their own unattached
   * upload, answered by its file id; new rows with their tables as this database names them and the
   * pictures and files they take by those file ids; everything else (texts, numbers, lists) as
   * Studio said it. A file this server does not take (its type off `files.allowedTypes`, or past the
   * upload limit) is not kept: the run's `notes` say so, and a row that named it is saved without it.
   */
  async function keptResults(userId: string, connectionId: string | undefined, results: unknown[], named: TableNamer): Promise<{ results: unknown[]; fileIds: string[]; notes: string[] }> {
    const settings = settingsRepo(meta);
    const configured = await settings.get('files.maxBytes');
    const maxBytes = deps.uploadMaxBytes == null ? configured : Math.min(configured, deps.uploadMaxBytes);
    const taken = new Set(await settings.get('files.allowedTypes'));
    const out: unknown[] = [];
    const fileIds: string[] = [];
    const notes: string[] = [];
    /** `<field>#<n>` (the n-th picture or file of that field, from 0) → the file it was kept as. */
    const kept = new Map<string, string>();
    const seen = new Map<string, number>();
    let n = 0;
    for (const result of results) {
      if (!isObject(result) || (result.kind !== 'picture' && result.kind !== 'file')) {
        out.push(result);
        continue;
      }
      const picture = result.kind === 'picture';
      const ref = pictureRef(String(result.field), seen.get(String(result.field)) ?? 0);
      seen.set(String(result.field), (seen.get(String(result.field)) ?? 0) + 1);
      if (typeof result.bytes !== 'string') continue;
      n += 1;
      const given = isObject(result.made) ? result.made : {};
      const at = typeof given.at === 'string' && !Number.isNaN(Date.parse(given.at)) ? given.at : new Date(now()).toISOString();
      const preset = words(given.preset);
      const made: FileMade = {
        by: 'ai',
        service: words(given.service) ?? 'adminium-studio',
        model: words(given.model) ?? 'unknown',
        at,
        ...(preset === null ? {} : { preset }),
      };
      const field = typeof result.field === 'string' ? result.field.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) : '';
      const mime = typeof result.mime === 'string' ? result.mime : '';
      const kind = picture ? PICTURE_KINDS[mime] : FILE_KINDS[mime];
      if (kind === undefined || (!picture && !taken.has(kind.type))) {
        notes.push(`${field || 'file'}: not kept, ${kind === undefined ? `a ${mime || 'file of no type'} is not one Studio's results are kept as` : `this server takes no ${kind.type.toUpperCase()} files (files.allowedTypes)`}.`);
        continue;
      }
      const stem = (preset ?? 'studio').split('/').pop()!.replace(/[^A-Za-z0-9_-]/g, '') || 'studio';
      const own = picture ? null : fileStem(result.name);
      const filename = own === null ? `${stem}${field === '' ? '' : `-${field}`}-${String(n)}.${kind.ext}` : `${own}.${kind.ext}`;
      let stored: Awaited<ReturnType<FileStore['putUpload']>>;
      try {
        stored = await storage.putUpload({
          kind: 'upload',
          filename,
          claimedMime: mime,
          source: Readable.from([Buffer.from(result.bytes, 'base64')]),
          maxBytes,
          allowedTypes: picture ? ['png', 'jpeg', 'webp'] : [kind.type],
          uploadedBy: userId,
          // Kept without what a picture maker wrote beside it, as a picture for an app's own column is.
          clean: picture,
          made,
          // Unclaimed: the save that puts it into a column claims it, or the sweep takes it (`files.unattachedHours`).
          claimed: false,
          ...(connectionId === undefined ? {} : { entityConnectionId: connectionId }),
        });
      } catch (error) {
        // A file past the upload limit, or bytes that are not what Studio said: the rest of the run is kept.
        if (!(error instanceof AppError)) throw error;
        notes.push(`${field || 'file'}: not kept, ${error.message}`);
        continue;
      }
      fileIds.push(stored.file.id);
      kept.set(ref, stored.file.id);
      out.push({
        field: result.field,
        kind: result.kind,
        fileId: stored.file.id,
        mime: stored.file.mime,
        ...(picture ? {} : { name: stored.file.filename, sizeBytes: stored.file.sizeBytes }),
        contentPath: `/api/v1/files/${stored.file.id}/content`,
        made: { service: made.service, model: made.model },
      });
    }
    // New rows after every file is kept: a row names a picture or file of the run, wherever it came in the list.
    return { results: out.map((result) => (isObject(result) && result.kind === 'rows' ? { ...result, value: rowsHere(result.value, named, kept) } : result)), fileIds, notes };
  }

  return async (app: FastifyInstance): Promise<void> => {
    // For the instance's own people, not the public (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    const api = app.withTypeProvider<ZodTypeProvider>();

    api.get('/ai/studio/presets', { schema: { response: { 200: studioPresetsAnswer } } }, async (request) => {
      const { userId, studio } = await person(request);
      const answer = await presetsFor(studio, bcp47(await recipientLocale(meta, userId)));
      // Beside Studio's list: each app's and add-on's short table names as this database names them.
      return { ...answer, tables: await tableNames() };
    });

    api.get('/ai/studio/credits', { schema: { response: { 200: studioAnswer } } }, async (request) => {
      const { studio } = await person(request);
      return await studio.credits();
    });

    api.post(
      '/ai/studio/runs',
      {
        config: { rateLimitBucket: 'studio', audit: audited('rbac') },
        schema: { body: studioRunBody, response: { 200: studioAnswer, 202: studioAnswer } },
      },
      async (request, response) => {
        const { userId, studio } = await person(request);
        const body = request.body;

        // 1. Every file named, and the record: the person's to send, before Studio is asked anything.
        const named = Object.entries(body.inputs).flatMap(([id, value]) => (isObject(value) && typeof value.fileId === 'string' ? [[id, value.fileId] as const] : []));
        if (named.length > STUDIO_MOST_PICTURES) throw new ValidationFailedError(`At most ${String(STUDIO_MOST_PICTURES)} pictures.`, { inputs: 'too-many-pictures' });
        const pictures = new Map<string, StoredFile>();
        for (const [id, fileId] of named) pictures.set(id, await inputFile(request, userId, fileId));

        let own: { id: string; name: string; primaryKey: string[] } | null = null;
        let opened: Row | null = null;
        const record = body.record;
        // The record's table by the name sent, or by the preset's short name as an install made it here.
        const recordTable = record === undefined ? null : await recordTableOf(record.connectionId, record.table);
        const openRecord = async (name: string | null): Promise<{ own: { id: string; name: string; primaryKey: string[] }; opened: Row } | null> => {
          if (record === undefined) return null;
          const missing = (): NotFoundError => new NotFoundError('That record was not found.', { connectionId: record.connectionId, table: record.table });
          const tableId = name === null ? null : await tableIdOf(meta, record.connectionId, name);
          if (tableId === null) throw missing();
          const table = (await loadSnapshotView(meta, record.connectionId).catch(() => null))?.linkTable(tableId) ?? null;
          if (table === null) throw missing();
          const row = await readAsPerson(app, request, record.connectionId, table.id, String(record.id));
          if (row === null) throw missing();
          return { own: { id: table.id, name: table.name, primaryKey: table.primaryKey }, opened: row };
        };
        if (recordTable !== 'many') ({ own, opened } = (await openRecord(recordTable)) ?? { own: null, opened: null });
        const keepFor = record?.connectionId ?? body.connectionId;
        if (record === undefined && body.connectionId !== undefined && (await meta.db.selectFrom('adminium_connections').select('id').where('id', '=', body.connectionId).executeTakeFirst()) === undefined) {
          throw new NotFoundError('That database was not found.', { connectionId: body.connectionId });
        }

        // 2. The preset's description: which inputs it asks for, and which columns it reads.
        const language = bcp47(await recipientLocale(meta, userId));
        const list = await presetsFor(studio, language);
        const preset = (Array.isArray(list.presets) ? list.presets : []).map(presetOf).find((one) => one?.id === body.preset) ?? null;
        if (preset === null) throw new AppError(404, 'STUDIO_UNKNOWN_PRESET', 'That preset isn’t offered for the apps on this server.', { preset: body.preset });
        if (named.length > preset.maxPictures) throw new ValidationFailedError(`This preset takes at most ${String(preset.maxPictures)} pictures.`, { inputs: 'too-many-pictures' });

        // 3. Only what the preset asks for: its inputs, the picture bytes cleaned, the columns it reads.
        const inputs: Row = {};
        for (const input of preset.inputs) {
          const value = body.inputs[input.id];
          if (value === undefined || value === null) continue;
          if (input.kind === 'picture') {
            const file = pictures.get(input.id);
            if (file === undefined) throw new ValidationFailedError(`${input.id} is a picture: name one of your files.`, { [input.id]: 'not-a-file' });
            inputs[input.id] = await cleanedPicture(file);
          } else {
            if (isObject(value)) throw new ValidationFailedError(`${input.id} is words, not a file.`, { [input.id]: 'not-a-value' });
            inputs[input.id] = String(value);
          }
        }
        // The preset's short table names, as the database of the run has them (Studio is sent the short ones).
        const tablesHere = await tableNamer(keepFor, preset.appKey);
        // A short name several apps' tables have here: the preset's own app's.
        if (record !== undefined && recordTable === 'many') ({ own, opened } = (await openRecord(tablesHere(record.table))) ?? { own: null, opened: null });
        let wireRecord: { table: string; values: Row } | undefined;
        if (record !== undefined && own !== null && opened !== null && preset.reads.length > 0) {
          const first = preset.reads[0]!;
          if ((await tableIdOf(meta, record.connectionId, tablesHere(first.table))) !== own.id) throw new ValidationFailedError(`This preset reads a row of ${first.table}.`, { record: 'wrong-table' });
          wireRecord = { table: first.table, values: await recordValues(app, request, record, own, opened, preset.reads, tablesHere) };
        }

        // 4. The run.
        const { apps, addons } = await installed();
        const answer = await studio.run({ preset: preset.id, apps, addons, language, inputs, ...(wireRecord === undefined ? {} : { record: wireRecord }) });
        const runId = typeof answer.id === 'string' ? answer.id : typeof answer.job === 'string' ? answer.job : null;
        let fileIds: string[] = [];
        let ourNotes: string[] = [];
        let reply: Row = answer;
        if (Array.isArray(answer.results)) {
          const kept = await keptResults(userId, keepFor, answer.results, tablesHere);
          fileIds = kept.fileIds;
          ourNotes = kept.notes;
          reply = withNotes({ ...answer, results: kept.results }, kept.notes);
        }
        if (runId !== null && runId.length <= STUDIO_RUN_ID_WIDTH) {
          const done = Array.isArray(reply.results);
          const state = done ? 'done' : answer.state === 'failed' || answer.state === 'refused' ? answer.state : 'running';
          await studioRuns.record({ id: runId, userId, preset: preset.id, appKey: preset.appKey, connectionId: keepFor ?? null, state, results: done ? (reply.results as unknown[]) : null, fileIds, notes: ourNotes }, now());
        }
        await app.rbac.audit(request, {
          category: 'app',
          action: 'studio.run',
          ...(record === undefined ? {} : { connectionId: record.connectionId }),
          changes: {
            after: {
              preset: preset.id,
              run: runId,
              state: typeof answer.state === 'string' ? answer.state : null,
              credits: typeof answer.charged === 'number' ? answer.charged : typeof answer.credits === 'number' ? answer.credits : null,
              files: fileIds,
              ...(record === undefined || own === null ? {} : { table: own.id, recordId: String(record.id) }),
            },
          },
        });
        // A long job is answered as Studio answered it: 202, its id, and when to ask again.
        if (isJob(answer)) void response.code(202);
        return reply;
      },
    );

    api.get(
      '/ai/studio/runs/:id',
      {
        // Audited when a long job's pictures are kept, the first time it is seen done.
        config: { audit: audited('rbac') },
        schema: { params: studioRunParams, response: { 200: studioAnswer } },
      },
      async (request) => {
        const { userId, studio } = await person(request);
        const id = request.params.id;
        const known = await studioRuns.find(id);
        // A run of somebody else's, or one this server did not start (or swept, a week on), is not there.
        if (known === null || known.userId !== userId) throw new NotFoundError('No such run.');
        const answer = await studio.runState(id);
        // Kept once, the first time a poll found it done: every later poll answers those.
        if (known.state === 'done' && known.results !== null) return withNotes({ ...answer, results: known.results }, known.notes);
        if (!Array.isArray(answer.results)) {
          if (known.state === 'running' && (answer.state === 'failed' || answer.state === 'refused')) await studioRuns.finish(id, { state: answer.state }, now());
          // Done, but Studio no longer keeps what it made, and no poll here saw it in time.
          else if (known.state === 'running' && answer.state === 'done' && answer.expired === true) await studioRuns.finish(id, { state: 'expired' }, now());
          return answer;
        }
        // One poll keeps the results; another at the same time is told to ask again in a moment.
        if (!(await studioRuns.claim(id, now(), now() - STUDIO_CLAIM_STALE_MS))) {
          const { results: _later, ...rest } = answer;
          return { ...rest, state: 'running', poll_after: STUDIO_KEEPING_POLL_AFTER_S };
        }
        let kept: Awaited<ReturnType<typeof keptResults>>;
        try {
          kept = await keptResults(userId, known.connectionId ?? undefined, answer.results, await tableNamer(known.connectionId ?? undefined, known.appKey));
        } catch (error) {
          await studioRuns.release(id);
          throw error;
        }
        await studioRuns.finish(id, { state: 'done', results: kept.results, fileIds: kept.fileIds, notes: kept.notes }, now());
        await app.rbac.audit(request, {
          category: 'app',
          action: 'studio.run.done',
          ...(known.connectionId === null ? {} : { connectionId: known.connectionId }),
          changes: { after: { preset: known.preset, run: id, credits: typeof answer.charged === 'number' ? answer.charged : null, files: kept.fileIds } },
        });
        return withNotes({ ...answer, results: kept.results }, kept.notes);
      },
    );
  };
}
