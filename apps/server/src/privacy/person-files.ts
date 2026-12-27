// SPDX-License-Identifier: MIT
/**
 * THE FILES IN A PERSON'S DOWNLOAD: the pictures and papers themselves, not
 * only their names.
 *
 * Which files are theirs is the search's to say (its `files` source): this
 * adds none, but for a staff person, whose rows are found by their account
 * and not by the search. The files given with a form's answers are in a store
 * of their own, and stay a list of names. Each listed
 * file says where it stands in the .zip (`file`), or that it is not in it
 * and why. Read one at a time, as the .zip is written; one whose bytes are
 * gone leaves a line that says so, never a download that fails. A picture AI
 * made leaves with its mark, as through every other door.
 */
import { filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';

import { carriesMadeMark, readMarked } from '../files/made-mark.js';
import type { FileStore } from '../files/store.js';
import { rowFileIds, type PersonRowRef } from './erase-meta.js';
import type { FoundSource, PersonFound } from './sources.js';
import { plainValue } from './values.js';

/** A file the download carries: where in the .zip, and its bytes, read when the .zip comes to it. Null: it could not be read, and is left out. */
export interface ZipFile {
  path: string;
  read(): Promise<Uint8Array | null>;
}

/** A file over this is named in the download, and its bytes left out. */
export const PERSON_FILE_MAX = 25 * 1024 * 1024;
/** Past this many bytes of files in one download, the rest are named only. */
export const PERSON_FILES_MAX = 200 * 1024 * 1024;

const TOO_LARGE = 'larger than one file in a download may be';
const NO_ROOM = 'more than one download holds';
const UNREADABLE = 'the file could not be read';
const NOT_GIVEN = 'ask for it: only files you gave yourself are in this download';

const safeName = (name: string): string => name.replace(/[^\p{L}\p{N}._ -]+/gu, '_').slice(-120) || 'file';

/** A file a visitor of a public page gave, still in use: what they may be handed back with nobody looking at it first. */
export const givenByVisitor = (file: StoredFile): boolean => file.kind === 'upload' && file.uploadedBy === null && file.deletedAt === null && !carriesMadeMark(file);

async function bytesOf(stream: AsyncIterable<unknown>): Promise<Uint8Array> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.isBuffer(part) ? part : Buffer.from(part as Uint8Array));
  return new Uint8Array(Buffer.concat(parts));
}

export interface PersonFilesInput {
  meta: MetaDb;
  storage: Pick<FileStore, 'open' | 'read'>;
  /** Which of the listed files may be handed over; all of them without it. `key` is the row's key in its source. */
  may?: ((file: StoredFile, source: FoundSource, key: string) => boolean) | undefined;
  /** Rows of theirs the search did not find (a staff person's): the files attached to them are listed too. */
  rows?: readonly PersonRowRef[] | undefined;
}

/** What the search found with each listed file's place in the .zip on its line, and the files to write there. */
export async function withFiles(found: PersonFound, input: PersonFilesInput): Promise<{ found: PersonFound; files: ZipFile[] }> {
  const { meta, storage } = input;
  const stored = filesRepo(meta);
  const files: ZipFile[] = [];
  const placed = new Map<string, Record<string, unknown>>();
  let bytes = 0;
  /** What a file's line says of it, and the file put in the .zip where there is room. */
  const place = (file: StoredFile | null, allowed: boolean): Record<string, unknown> => {
    if (file === null) return { file: null, whyNot: UNREADABLE };
    const before = placed.get(file.id);
    if (before !== undefined) return before;
    if (!allowed) return { file: null, whyNot: NOT_GIVEN };
    if (file.sizeBytes > PERSON_FILE_MAX) return { file: null, whyNot: TOO_LARGE };
    if (bytes + file.sizeBytes > PERSON_FILES_MAX) return { file: null, whyNot: NO_ROOM };
    bytes += file.sizeBytes;
    const path = `files/${file.id}-${safeName(file.filename)}`;
    const said: Record<string, unknown> = { file: path };
    placed.set(file.id, said);
    files.push({
      path,
      read: async () => {
        try {
          return (await readMarked(storage, file, { warn: () => undefined })) ?? (await bytesOf(await storage.read(file)));
        } catch {
          // The lists are written after the files, so the line says it.
          Object.assign(said, { file: null, whyNot: UNREADABLE });
          return null;
        }
      },
    });
    return said;
  };
  /** A line that reads its file's place when it is written, not now. */
  const line = (row: Record<string, unknown>, said: Record<string, unknown>): Record<string, unknown> =>
    Object.defineProperties({ ...row }, { file: { enumerable: true, get: () => said['file'] }, whyNot: { enumerable: true, get: () => said['whyNot'] ?? null } });

  const sources: FoundSource[] = [];
  for (const source of found.sources) {
    if (source.kind === 'files') {
      const rows: Record<string, unknown>[] = [];
      for (const [at, row] of source.rows.entries()) {
        const file = await stored.findById(String(row['id']));
        rows.push(line(row, place(file, file !== null && (input.may?.(file, source, source.keys[at] ?? '') ?? true))));
      }
      sources.push({ ...source, rows });
    } else sources.push(source);
  }

  const listed = new Set(sources.filter((source) => source.kind === 'files').flatMap((source) => source.keys));
  const more: { id: string; row: Record<string, unknown> }[] = [];
  for (const id of input.rows === undefined ? [] : await rowFileIds(meta, input.rows)) {
    const file = listed.has(id) ? null : await stored.findById(id);
    if (file === null) continue;
    const row = { id, filename: file.filename, mime: file.mime, sizeBytes: file.sizeBytes, kind: file.kind, table: file.entityTable, row: file.entityId, createdAt: file.createdAt, deletedAt: file.deletedAt };
    more.push({ id, row: line(Object.fromEntries(Object.entries(row).map(([name, value]) => [name, plainValue(value)])), place(file, true)) });
  }
  if (more.length > 0) {
    const at = sources.findIndex((source) => source.kind === 'files');
    const held: FoundSource = at === -1 ? { id: 'files', kind: 'files', group: 'gave', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 0, keys: [], rows: [] } : sources[at]!;
    const joined: FoundSource = { ...held, count: held.count + more.length, keys: [...held.keys, ...more.map((one) => one.id)], rows: [...held.rows, ...more.map((one) => one.row)] };
    if (at === -1) sources.push(joined);
    else sources[at] = joined;
  }
  return { found: { ...found, sources }, files };
}
