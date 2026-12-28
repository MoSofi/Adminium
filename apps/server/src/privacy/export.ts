// SPDX-License-Identifier: MIT
/**
 * "DOWNLOAD EVERYTHING": a person's data as a .zip, for their access request.
 *
 * One JSON file and one CSV file per source the search found
 * (`sources.ts`): `people-crm-contacts.json` and `.csv`, `consent.json` and
 * `.csv`, and so on. Nothing else: no file for a source that holds nothing,
 * and nothing of anybody else (each source holds only the rows found for the
 * address).
 *
 * Written by a job (`privacy.export`), as the export of a table is:
 *   - the request keeps the person as the keyed hash of their address
 *     (`adminium_privacy_exports`); the job's payload carries the address
 *     sealed (`consent/keys.ts` `sealAddress`), so neither the queue nor the
 *     row holds it in clear;
 *   - the job asks again whether the person who asked still holds the
 *     privacy action, and writes nothing when they do not; it searches only
 *     as far as that action reaches for them now (`scope.ts`: a shop owner's
 *     own apps), and writes nothing about a staff account's address for one
 *     who does not manage privacy for the whole workspace;
 *   - the file is downloaded by the person who asked, and nobody else, until
 *     `retention.exportsDays` is over, when it is deleted (`sweepPrivacyExports`);
 *   - the audit log is told the counts and the keyed hash, never the address.
 *
 * FILES. The files the search lists come with their bytes (`person-files.ts`):
 * a picture on their row, a paper they sent.
 *
 * TEXTS. The person's text records go too (`sms/export.ts`): their yes and no
 * to texts with the words they were shown, the stop entry, their
 * conversations in clear and the texts sent to them, found by every number on
 * their rows, and by the number they were asked for with when it is theirs.
 *
 * WHO. One person to a file, as they were ticked on the list
 * (`people-list.ts`): the job's payload names them sealed.
 *
 * WHAT IS NOT IN IT is in it by kind and number (`not-in-this-file`): a source
 * with more rows than a file holds, and what stands under the address their
 * letters go to, which they never proved (`kept.ts`).
 *
 * STAFF. A person who has a staff account is asked for by the account
 * (`POST /privacy/staff/exports`, the privacy manager's alone): the job then
 * finds every row that says it is them (`staff-rows.ts`), the rows the law
 * keeps among them, the account itself, what their address finds when they
 * have a real one, and who opened their records (the read log's rows about
 * them, each with when, who and through which door).
 */
import { DAY_MS, READ_LOG_BATCH_MAX, auditRepo, filesRepo, newId, privacyExportsRepo, readLogRepo, settingsRepo, usersRepo, type MetaDb, type PrivacyExport, type ReadLogOpen } from '@adminium/meta';
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { z } from 'zod';

import { addressKeyRing, openAddress, sealText } from '../consent/keys.js';
import { PRIVACY_EXPORT_REF } from '../crud/read-log-door.js';
import { serializeCsvRow, EXPORT_BOM } from '../data-io/csv.js';
import type { FileStore, StoreWriter } from '../files/store.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { TextExport } from '../sms/export.js';
import type { DeskExport } from '../desk/export.js';
import type { DeskPersonRow } from '../desk/person.js';
import { findPersonRows, peopleRefs, textTargets, type PersonRows } from './erase-rows.js';
import { findPersonRowsByUser, STAFF_SUBJECT } from './staff-rows.js';
import { withFiles, type ZipFile } from './person-files.js';
import { privacyScopeOf, refuseStaffAddress, type AppScope } from './scope.js';
import { elsewhere } from './kept.js';
import type { StaysItem } from './what-stays.js';
import type { RowTarget } from './reading.js';
import { erasedNameOf, findPerson, searchAddress, type FoundSource, type PersonFound, type PrivacyFindDeps } from './sources.js';
import { plainValue } from './values.js';
import { personAt, subjectOf, type Person } from './whose.js';

export const PRIVACY_EXPORT_KIND = 'privacy.export';
/** The most notes one download may hold back. */
export const DESK_WITHHOLD_MAX = 2000;

export const privacyExportPayloadSchema = z.object({
  exportId: z.string().min(1),
  /** Owner convention (routes/jobs): the person who asked. */
  userId: z.string().min(1),
  /** The address, sealed under the server's secret. */
  address: z.string().min(1),
  /** A staff person asked for by their account: its id, as kept (the sealed subject is read in lower case). */
  user: z.string().min(1).max(64).optional(),
  /** Who was ticked (`people-list.ts`), sealed ({@link sealPerson}); without it, whoever the address is of. */
  person: z.string().min(1).optional(),
  /** As a server before 0.4.17 named somebody with no address: their one row. */
  row: z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(200) }).strict().optional(),
  /** A support desk's notes on their tickets a person read and held back (`desk/export.ts`). */
  withhold: z.array(z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(64) }).strict()).max(DESK_WITHHOLD_MAX).optional(),
});
export type PrivacyExportPayload = z.infer<typeof privacyExportPayloadSchema>;

const rowSchema = z.object({ connectionId: z.string(), table: z.string(), key: z.string(), as: z.string().optional() }).strict();
const personSchema = z
  .object({ address: z.string(), rows: z.array(rowSchema), except: z.array(rowSchema), known: z.string().optional(), phone: z.object({ e164: z.string(), country: z.string().nullable() }).strict().optional() })
  .strict();
export const sealPerson = (secret: string, person: Person): string => sealText(secret, JSON.stringify(personSchema.parse(person)));

/** A cell a spreadsheet would read as a formula starts with a quote instead. */
function safeCell(value: unknown): unknown {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** One source as CSV: the columns every row has, in the order first seen; nested values as JSON. */
export function sourceCsv(rows: readonly Record<string, unknown>[]): string {
  const columns: string[] = [];
  for (const row of rows) for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
  let out = EXPORT_BOM + serializeCsvRow(columns);
  for (const row of rows) out += serializeCsvRow(columns.map((column) => safeCell(row[column] ?? null)));
  return out;
}

/** A file of the download that is no source of the search: the text records, and the rows found by a number. */
export interface ExtraFile {
  id: string;
  rows: Record<string, unknown>[];
}

/**
 * The .zip of a person's data, as it is made: the files of theirs it holds,
 * then a JSON and a CSV file per source with something in it. Each file is
 * read when the zip comes to it and let go once written, so a download of
 * many files holds one of them in memory at a time, never all of them and
 * the zip besides. One that reads as nothing is left out.
 */
export async function* personZip(found: PersonFound, at: number, extra: readonly ExtraFile[], attachments: readonly ZipFile[]): AsyncGenerator<Buffer, void, undefined> {
  const pending: Uint8Array[] = [];
  let failed: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error !== null) failed = error;
    else if (chunk.length > 0) pending.push(chunk);
  });
  const drain = function* (): Generator<Buffer, void, undefined> {
    if (failed !== null) throw failed;
    // A view of the chunk's own bytes: nothing is copied.
    for (let chunk = pending.shift(); chunk !== undefined; chunk = pending.shift()) yield Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  };
  const add = (entry: ZipDeflate | ZipPassThrough, bytes: Uint8Array): Generator<Buffer, void, undefined> => {
    entry.mtime = new Date(at);
    zip.add(entry);
    entry.push(bytes, true);
    return drain();
  };
  for (const one of attachments) {
    const bytes = await one.read();
    if (bytes !== null) yield* add(new ZipPassThrough(one.path), bytes);
  }
  const all: { id: string; rows: Record<string, unknown>[]; csvRows?: Record<string, unknown>[] | undefined }[] = [...found.sources, ...extra];
  for (const source of all) {
    if (source.rows.length === 0) continue;
    yield* add(new ZipDeflate(`${source.id}.json`, { level: 6 }), strToU8(JSON.stringify(source.rows, null, 2)));
    yield* add(new ZipDeflate(`${source.id}.csv`, { level: 6 }), strToU8(sourceCsv(source.csvRows ?? source.rows)));
  }
  zip.end();
  yield* drain();
}

/** The same .zip into a store's writer. */
export async function writePersonZip(found: PersonFound, at: number, extra: readonly ExtraFile[], attachments: readonly ZipFile[], writer: Pick<StoreWriter, 'write'>): Promise<void> {
  for await (const chunk of personZip(found, at, extra, attachments)) await writer.write(chunk);
}

/** Where there was more than the file holds: which source, how many were found and how many are in it. */
export function leftOutOf(found: Pick<PersonFound, 'sources'>): ExtraFile[] {
  const rows = found.sources.filter((source) => source.rows.length > 0 && source.count > source.rows.length).map((source) => ({ file: source.id, found: source.count, inThisFile: source.rows.length, leftOut: source.count - source.rows.length, why: 'more than one file holds' }));
  return rows.length === 0 ? [] : [{ id: 'not-in-this-file', rows }];
}

/** What may be theirs and is not proved to be, as the same file says it. */
const notProved = (items: readonly StaysItem[]): Record<string, unknown>[] => items.map((item) => ({ file: item.source ?? item.kind, app: item.app ?? null, list: item.label ?? null, found: item.count, inThisFile: 0, leftOut: item.count, why: item.kind === 'other-number' ? 'with a number of theirs and no address: it may be somebody else' : 'under the address their letters go to, which they never signed in with' }));

/** The rows found by a staff account, as the download writes them. */
function rowsFoundBy(rows: PersonRows): ExtraFile[] {
  return rows.databases.flatMap((database) =>
    database.sources
      .filter((source) => source.rows.length > 0)
      .map((source) => ({ id: source.id.replace(/[^a-z0-9-]+/gi, '-').toLowerCase(), rows: source.rows.map((row) => Object.fromEntries(Object.entries(row.before).map(([column, value]) => [column, plainValue(value)]))) })),
  );
}

/** Every row the search found, as it was: what a desk reads their tickets from. */
export const foundRowsOf = (rows: PersonRows): DeskPersonRow[] =>
  rows.databases.flatMap((database) => database.sources.flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table.id, key: row.key, before: row.before }))));

/** The rows of read-logged tables among those a staff account was found on: written to the read log before the file exists, as an address's are. */
function loggedRowsBy(rows: PersonRows): PersonFound['loggedRows'] {
  return rows.databases.flatMap((database) =>
    database.sources.flatMap((source) => {
      const subject = source.table.table.readLog?.subject;
      if (subject === undefined) return [];
      return source.rows.map((row) => {
        const whose = row.before[subject];
        return { connectionId: source.connectionId, tableRef: source.table.id, rowKey: row.key, subjectKey: whose === null || whose === undefined ? null : String(whose) };
      });
    }),
  );
}

/**
 * What a staff person's download holds besides the search by their address:
 * their rows by account (those the law keeps among them), the account, and
 * who opened their records.
 */
async function staffDownload(deps: PrivacyExportDeps, userId: string): Promise<{ found: PersonFound; rows: PersonRows; extra: ExtraFile[] }> {
  const { meta } = deps;
  const user = await usersRepo(meta).findById(userId);
  if (user === null) throw new Error('no such account');
  const { rows, subjects } = await findPersonRowsByUser(meta, deps.manager, userId, { withKept: true });
  const email = user.email.trim().toLowerCase();
  const found: PersonFound = email.endsWith('.invalid') ? { address: '', person: null, sources: [], unsure: [], lawLinked: [], classLinked: [], running: [], loggedRows: [], parcelRows: [] } : await findPerson(deps, email, null);
  const logged = [...found.loggedRows, ...loggedRowsBy(rows)];
  const account = { id: user.id, name: user.name, email: user.email, status: user.status, createdAt: new Date(user.createdAt).toISOString(), lastLoginAt: user.lastLoginAt === null ? null : new Date(user.lastLoginAt).toISOString() };
  // Who opened their records: the read log's rows whose subject is their row on the people table.
  const opened: Record<string, unknown>[] = [];
  for (const one of subjects) {
    for (const entry of await readLogRepo(meta).list({ connectionId: one.connectionId, subjectKey: one.key, limit: 5000 })) {
      opened.push({ at: new Date(entry.at).toISOString(), by: entry.actorLabel, door: entry.door, table: entry.tableRef, row: entry.rowKey });
    }
  }
  return { found: { ...found, loggedRows: logged }, rows, extra: [...rowsFoundBy(rows), { id: 'account', rows: [account] }, { id: 'opened-by', rows: opened }] };
}

/** Rows per source, by the source's id: what the request and the audit entry keep. */
export function countsOf(sources: readonly FoundSource[]): Record<string, number> {
  return Object.fromEntries(sources.map((source) => [source.id, source.count]));
}

export interface PrivacyExportDeps extends PrivacyFindDeps {
  storage: FileStore;
  secret: string;
  /** A person's text records (`sms/export.ts`); none are written without it. */
  texts?: TextExport | undefined;
  /** A person's support requests on a desk (`desk/export.ts`); none are written without it. */
  desk?: Pick<DeskExport, 'filesFor'> | undefined;
  /** How many rows are kept apart about them (`special/person.ts`): said, never handed over. */
  special?: { count(rows: readonly { connectionId: string; table: string; key: string }[]): Promise<number> } | undefined;
  /** A person's memberships, by their address (`memberships/privacy.ts`): without service refs or page addresses. */
  memberships?: { exportOf(address: string, apps: AppScope, rows: readonly RowTarget[], who?: Pick<Person, 'rows' | 'except'>): Promise<Record<string, unknown>[]> } | undefined;
  now?: () => number;
}

export async function runPrivacyExport(payload: PrivacyExportPayload, deps: PrivacyExportDeps): Promise<'ready' | 'failed' | 'skipped'> {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const repo = privacyExportsRepo(meta);
  const row = await repo.findById(payload.exportId);
  if (row === null || row.status !== 'processing') return 'skipped';
  const address = { hash: row.address.hash, version: row.address.version };
  const audit = (action: string, after: Record<string, unknown>) =>
    auditRepo(meta).append({ actorKind: 'user', actorId: payload.userId, actorLabel: payload.userId, category: 'export', action, changes: { after: { exportId: row.id, address, ...after } } }, now());

  // Whether, and how far, the person who asked may still use the privacy action.
  const scope = row.requestedBy === payload.userId ? await privacyScopeOf(meta, payload.userId) : null;
  const refuse = async (reason = 'not-allowed'): Promise<'failed'> => {
    await repo.markFailed(row.id, reason, now());
    await audit('privacy.export.failed', { reason });
    return 'failed';
  };
  if (scope === null) return refuse();
  try {
    const subject = openAddress(deps.secret, payload.address);
    const staffId = subject.startsWith(STAFF_SUBJECT) ? (payload.user ?? null) : null;
    if (subject.startsWith(STAFF_SUBJECT) && (staffId === null || subject.toLowerCase() !== `${STAFF_SUBJECT}${staffId}`.toLowerCase())) return await refuse();
    // A staff person is the privacy manager's alone to download.
    if (staffId !== null && !scope.manage) return await refuse();
    // Who it is: the one ticked, or the person whose address it is. Nobody, for a staff account.
    let person: Person = { address: '', rows: [], except: [] };
    if (staffId === null) {
      if (payload.person !== undefined) person = personSchema.parse(JSON.parse(openAddress(deps.secret, payload.person)));
      else if (payload.row !== undefined) person = { address: '', rows: [payload.row], except: [] };
      else person = await personAt(deps, searchAddress(subject), scope.apps);
      if (subjectOf(person).toLowerCase() !== subject.toLowerCase()) return await refuse();
      // A staff account's address, for one who holds `privacy.people` alone: nothing is written.
      for (const one of [person.address, person.known ?? '']) if (one !== '' && !(await refuseStaffAddress(meta, scope, one).then(() => true, () => false))) return await refuse();
    }
    const theirs = async () => findPersonRows({ meta, manager: deps.manager, erasedName: await erasedNameOf(meta), now }, person, scope.apps);
    const country = deps.texts === undefined ? null : await deps.texts.country();
    const extra: ExtraFile[] = [];
    let found: PersonFound;
    let rows: PersonRows | null = null;
    if (staffId !== null) {
      const staff = await staffDownload(deps, staffId);
      found = staff.found;
      rows = staff.rows;
      extra.push(...staff.extra);
    } else {
      found = await findPerson(deps, person, scope.apps);
    }
    // The pictures and papers the search lists, and those on a staff person's own rows.
    const theirFiles = await withFiles(found, { meta, storage: deps.storage, ...(staffId === null || rows === null ? {} : { rows: peopleRefs(rows) }) });
    found = theirFiles.found;
    // Their support requests: found by their rows and their address, less the notes held back.
    const attachments: ZipFile[] = [...theirFiles.files];
    if (deps.desk !== undefined && staffId === null) {
      rows ??= await theirs();
      const desk = await deps.desk.filesFor({ address: person.address, byAddress: person.address !== '', apps: scope.apps, rows: foundRowsOf(rows), others: rows.others }, payload.withhold ?? []);
      extra.push(...desk.extra);
      attachments.push(...desk.attachments);
    }
    if (deps.memberships !== undefined && staffId === null) {
      rows ??= await theirs();
      const memberships = await deps.memberships.exportOf(person.address, scope.apps, foundRowsOf(rows), person);
      if (memberships.length > 0) extra.push({ id: 'memberships', rows: memberships });
    }
    if (deps.special !== undefined) {
      rows ??= await theirs();
      // Never in the file: it says that there is some, and where the person reads it (`special/person.ts`).
      const apart = await deps.special.count(foundRowsOf(rows));
      if (apart > 0) extra.push({ id: 'kept-apart', rows: [{ records: apart, where: 'Not in this file. The person reads them in their own account; the owner opens them one at a time.' }] });
    }
    if (deps.texts !== undefined) {
      rows ??= await theirs();
      const targets = [...(person.phone === undefined ? [] : [{ phone: person.phone.e164, person: null }]), ...textTargets(rows)];
      extra.push(...(await deps.texts.recordsFor({ targets, country, apps: scope.apps })));
    }
    // What is not in it, and why, by kind and number.
    const missing = [...(leftOutOf(found)[0]?.rows ?? []), ...(staffId === null ? notProved(await elsewhere({ ...deps, texts: undefined }, person, scope.apps)) : [])];
    if (missing.length > 0) extra.push({ id: 'not-in-this-file', rows: missing });
    const at = now();
    // Logged before the file exists: a log that cannot be written fails the job, and there is no file.
    if (found.loggedRows.length > 0) {
      const label = (await usersRepo(meta).findById(payload.userId))?.name ?? payload.userId;
      const opens: ReadLogOpen[] = [
        ...found.loggedRows.map((one) => ({ ...one, actorId: payload.userId, actorLabel: label, door: 'privacy' as const })),
        { connectionId: found.loggedRows[0]!.connectionId, tableRef: PRIVACY_EXPORT_REF, rowKey: row.id, subjectKey: null, actorId: payload.userId, actorLabel: label, door: 'privacy' },
      ];
      for (let from = 0; from < opens.length; from += READ_LOG_BATCH_MAX) await readLogRepo(meta).record(opens.slice(from, from + READ_LOG_BATCH_MAX), at);
    }
    const fileId = newId('file');
    const filename = `person-data-${new Date(at).toISOString().slice(0, 10)}.zip`;
    // Written as it is made: the files it holds are read one at a time (`writePersonZip`).
    const writer = await deps.storage.openWriter({ id: fileId, kind: 'export', filename, mime: 'application/zip' });
    let stored: Awaited<ReturnType<typeof writer.close>>;
    try {
      await writePersonZip(found, at, extra, attachments, writer);
      stored = await writer.close();
    } catch (error) {
      await writer.abort();
      throw error;
    }
    await filesRepo(meta).create({ id: fileId, filename, mime: 'application/zip', sizeBytes: stored.sizeBytes, sha256: stored.sha256, kind: 'export', uploadedBy: payload.userId, storageKey: stored.storageKey, destinationId: stored.destinationId, storage: stored.storage }, at);
    const days = await settingsRepo(meta).get('retention.exportsDays');
    const counts = { ...countsOf(found.sources), ...Object.fromEntries(extra.filter((file) => file.rows.length > 0).map((file) => [file.id, file.rows.length])) };
    await repo.markReady(row.id, { fileId, counts, expiresAt: at + days * DAY_MS }, at);
    await audit('privacy.export.complete', { counts });
    return 'ready';
  } catch (error) {
    // The reason kept is the error's kind, never its message: a message may quote what was searched for.
    const reason = error instanceof Error ? error.name : 'Error';
    await repo.markFailed(row.id, reason, now());
    await audit('privacy.export.failed', { reason });
    return 'failed';
  }
}

export function registerPrivacyExportHandler(registry: JobRegistry, deps: PrivacyExportDeps): void {
  registry.registerJobHandler(
    PRIVACY_EXPORT_KIND,
    privacyExportPayloadSchema,
    async (payload) => ({ exportId: payload.exportId, state: await runPrivacyExport(payload, deps) }),
    // Queued only by `POST /privacy/exports`, never the generic `POST /jobs`: its payload names a person.
    { internal: true },
  );
}

/** The keyed hash a request keeps for an address (made under the newest key; the first is made when there is none). */
export async function personHash(meta: MetaDb, secret: string, address: string) {
  return addressKeyRing(meta, secret).hashForWrite(address);
}

/** Every hash an address has under the keys there are (to find a person's own downloads). */
export async function personHashes(meta: MetaDb, secret: string, address: string) {
  return addressKeyRing(meta, secret).hashesOf(address);
}

/** Deletes the files of downloads whose time is up, and marks them expired. */
export async function sweepPrivacyExports(meta: MetaDb, storage: FileStore, at: number = Date.now(), keep?: (row: PrivacyExport) => boolean): Promise<number> {
  const repo = privacyExportsRepo(meta);
  const files = filesRepo(meta);
  let swept = 0;
  // What is kept stays first in the order, so the next page starts past it.
  let kept = 0;
  for (;;) {
    const due = await repo.expiredBefore(at, 100, kept);
    if (due.length === 0) break;
    for (const one of due) {
      if (keep?.(one) === true) {
        kept += 1;
        continue;
      }
      if (one.fileId !== null) {
        const file = await files.findById(one.fileId);
        if (file !== null) {
          await storage.remove(file);
          await files.purge(file.id);
        }
      }
      await repo.markExpired(one.id);
      swept += 1;
    }
    if (due.length < 100) break;
  }
  return swept;
}
