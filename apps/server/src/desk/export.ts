// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON'S SUPPORT REQUESTS IN THEIR DOWNLOAD. On every desk of an app in
 * scope, their tickets (`person.ts`) go into the privacy export's zip:
 *
 *   desk-tickets       code, subject, state, how it came in, when
 *   desk-messages      both sides: theirs, and staff's with the writer's name
 *   desk-files         each file on a message, by name, and its bytes under
 *                      `desk-files/` (a file past the size cap is named only)
 *   desk-note-files    each file on a note in the download, likewise
 *   desk-ratings       the score and the comment they gave
 *   desk-chat-lines    the chat copied onto a ticket
 *   desk-notes         staff's internal notes on them, less the ones a person
 *                      held back after reading them (`withhold`)
 *   desk-addresses     the addresses the desk keeps for them
 *   desk-left-out      what a table held past the most one download takes
 *
 * Their words are followed by whose they are (`person.ts`): a mail of theirs
 * let in on somebody else's ticket, and a chat of theirs added to one, are in
 * it (that ticket's code is not); somebody else's mail or chat on their
 * ticket is not. A file's bytes are read only when its stored file is bound
 * to the desk's own row, one at a time as the zip is written: at most
 * {@link DESK_EXPORT_FILES_MAX} bytes of them in one download, the rest
 * named. Each table gives at most {@link DESK_EXPORT_ROWS_MAX} rows.
 *
 * Notes are staff's words about the person: the law may let some be held back
 * (another person's data, a legal claim), so the desk's export screen shows
 * them first (`notesOn`) and the request names the ones to leave out. A note
 * named that is not one of theirs is refused (`notTheirs`), so a request can
 * never be used to learn what is on someone else's ticket.
 */
import { auditEntityKeyPart, filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import type { FileStore } from '../files/store.js';
import { plainValue } from '../privacy/values.js';
import { textOf } from './door-rows.js';
import { createDeskPersonFinder, type DeskPerson, type DeskPersonDeps, type DeskPersonFinder, type DeskPersonInput, type DeskPlace } from './person.js';

/** A row of the download that is no source of the search: as `privacy/export.ts` writes one. */
export interface DeskExportFile {
  id: string;
  rows: Record<string, unknown>[];
}

/** A note to leave out of the download, by its row. */
export interface WithheldNote {
  connectionId: string;
  table: string;
  key: string;
}

/** One note on their tickets, as the review step shows it. */
export interface DeskExportNote {
  id: string;
  code: string | null;
  createdAt: string | null;
  author: string | null;
  /** Its first 200 characters. */
  text: string;
}

/** What the download will hold of them on this desk, counted for the export screen. */
export interface DeskExportFacts {
  addresses: number;
  requests: number;
  messages: number;
  files: number;
  ratings: number;
  /** Their newest request on a privacy topic, and when the answer is due (a calendar month on). */
  asked: { code: string | null; receivedAt: string; dueAt: string } | null;
}

export interface DeskExport {
  finder: DeskPersonFinder;
  /** The download's desk files, and the files on their tickets, read one at a time as the zip is written. */
  filesFor(input: DeskPersonInput, withhold: readonly WithheldNote[]): Promise<{ extra: DeskExportFile[]; attachments: DeskExportAttachment[] }>;
  /** The named rows that are not a note on one of their tickets, on a desk in scope. */
  notTheirs(input: DeskPersonInput, withhold: readonly WithheldNote[]): Promise<WithheldNote[]>;
  notesOn(person: DeskPerson): Promise<DeskExportNote[]>;
  factsOn(person: DeskPerson): Promise<DeskExportFacts>;
}

export interface DeskExportDeps extends DeskPersonDeps {
  meta: MetaDb;
  storage?: Pick<FileStore, 'read'> | undefined;
}

/** A file the download carries: where in the zip, and its bytes, read when the zip comes to it. */
export interface DeskExportAttachment {
  path: string;
  read(): Promise<Uint8Array>;
}

/** The most rows one table gives one download: past it the rest are counted in `desk-left-out`. */
export const DESK_EXPORT_ROWS_MAX = 20_000;

/** A file over this is named in the download, and its bytes left out. */
export const DESK_EXPORT_FILE_MAX = 25 * 1024 * 1024;
/** Past this many bytes of files in one download, the rest are named only. */
export const DESK_EXPORT_FILES_MAX = 200 * 1024 * 1024;
const NOTE_PREVIEW = 200;

/** A moment as ISO text, or null. */
const isoOf = (value: unknown): string | null => {
  const plain = plainValue(value);
  if (plain === null || plain === undefined || plain === '') return null;
  const at = new Date(String(plain));
  return Number.isNaN(at.getTime()) ? String(plain) : at.toISOString();
};

/** One calendar month on, the day held to the month's end (31 January → 28 or 29 February): when a request's answer is due. */
export function monthAfter(iso: string): string {
  const at = new Date(iso);
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 2, 0)).getUTCDate();
  const due = new Date(at);
  due.setUTCDate(1);
  due.setUTCMonth(at.getUTCMonth() + 1);
  due.setUTCDate(Math.min(at.getUTCDate(), last));
  return due.toISOString();
}

const noteKey = (one: WithheldNote): string => `${one.connectionId}\n${one.table}\n${one.key}`;
const safeName = (name: string): string => name.replace(/[^\p{L}\p{N}._ -]+/gu, '_').slice(0, 120) || 'file';

async function bytesOf(stream: AsyncIterable<unknown>): Promise<Uint8Array> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.isBuffer(part) ? part : Buffer.from(part as Uint8Array));
  return new Uint8Array(Buffer.concat(parts));
}

export function createDeskExport(deps: DeskExportDeps): DeskExport {
  const finder = createDeskPersonFinder(deps);
  const { rowsIn, wordsOf } = finder;
  const stored = filesRepo(deps.meta);

  async function namesOf(place: DeskPlace, ids: readonly (string | null)[]): Promise<Map<string, string | null>> {
    const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
    return new Map((await rowsIn(place, 'agents', 'id', wanted)).map((row) => [String(row['id']), textOf(row['name'])]));
  }

  const ticketIds = (person: DeskPerson): string[] => person.tickets.map((row) => String(row['id']));
  const codes = (person: DeskPerson): Map<string, string | null> => new Map(person.tickets.map((row) => [String(row['id']), textOf(row['code'])]));
  /** Their notes: on their tickets, less another sender's mail let in as one, and a mail of theirs let in as one elsewhere. */
  const notesOf = async (person: DeskPerson, cap?: number): Promise<Row[]> => {
    const noted = await wordsOf(person, 'notes', cap);
    return [...noted.own, ...noted.elsewhere];
  };
  /** Their messages: theirs and staff's on their tickets, and a mail of theirs let in elsewhere. */
  const messagesOf = async (person: DeskPerson, cap?: number): Promise<Row[]> => {
    const said = await wordsOf(person, 'messages', cap);
    return [...said.own, ...said.elsewhere];
  };

  /** The stored file a desk row names, when it is bound to that very row of that table. */
  async function boundFile(place: DeskPlace, name: 'files' | 'noteFiles', row: Row): Promise<StoredFile | null> {
    const fileId = textOf(row['file_id']);
    const table = place.table(name);
    if (fileId === null || table === null) return null;
    const file = await stored.findById(fileId);
    if (file === null || file.deletedAt !== null) return null;
    return file.entityConnectionId === place.target.connectionId && file.entityTable === auditEntityKeyPart(table) && file.entityId === auditEntityKeyPart(String(row['id'])) ? file : null;
  }

  return {
    finder,

    async filesFor(input, withhold) {
      // A desk where they have a ticket or a customer row, or where words of theirs were let in on somebody else's ticket.
      const people: DeskPerson[] = [];
      for (const person of await finder.find(input)) {
        if (person.tickets.length > 0 || person.customers.length > 0) people.push(person);
        else {
          for (const name of ['messages', 'notes', 'chatLines'] as const) {
            if ((await finder.byAddress(person.place, name, person.person.addresses, person.addressKeys)).length === 0) continue;
            people.push(person);
            break;
          }
        }
      }
      const held = new Set(withhold.map(noteKey));
      const extra: DeskExportFile[] = [];
      const attachments: DeskExportAttachment[] = [];
      let bytes = 0;
      for (const [index, person] of people.entries()) {
        const { place } = person;
        const id = (name: string): string => (people.length === 1 ? `desk-${name}` : `desk-${String(index + 1)}-${name}`);
        const code = codes(person);
        const ticket = (row: Row): string | null => code.get(String(row['ticket_id'])) ?? null;
        const leftOut: Record<string, unknown>[] = [];
        /** At most the cap of a table's rows, and a line saying so when there were more. */
        const capped = (what: string, rows: Row[]): Row[] => {
          if (rows.length <= DESK_EXPORT_ROWS_MAX) return rows;
          leftOut.push({ table: what, most: DESK_EXPORT_ROWS_MAX });
          return rows.slice(0, DESK_EXPORT_ROWS_MAX);
        };
        extra.push({
          id: id('tickets'),
          rows: person.tickets.map((row) => ({ code: textOf(row['code']), subject: textOf(row['subject']), state: textOf(row['state']), source: textOf(row['source']), createdAt: isoOf(row['created_at']) })),
        });
        const messages = capped('messages', await messagesOf(person, DESK_EXPORT_ROWS_MAX));
        const notes = capped('notes', await notesOf(person, DESK_EXPORT_ROWS_MAX)).filter((row) => !held.has(noteKey({ connectionId: place.target.connectionId, table: place.table('notes') ?? '', key: String(row['id']) })));
        const authors = await namesOf(place, [...messages, ...notes].map((row) => textOf(row['author_id'])));
        extra.push({
          id: id('messages'),
          rows: messages.map((row) => ({ ticket: ticket(row), side: textOf(row['side']), author: row['side'] === 'customer' ? null : (authors.get(String(row['author_id'])) ?? null), body: textOf(row['body']), createdAt: isoOf(row['created_at']) })),
        });
        extra.push({ id: id('notes'), rows: notes.map((row) => ({ ticket: ticket(row), author: authors.get(String(row['author_id'])) ?? null, body: textOf(row['body']), createdAt: isoOf(row['created_at']) })) });
        /** Each file row of a message or a note in the download, and its bytes while there is room. */
        const listed = async (name: 'files' | 'noteFiles', owner: 'message_id' | 'note_id', owners: readonly Row[], folder: string): Promise<Record<string, unknown>[]> => {
          const out: Record<string, unknown>[] = [];
          for (const row of capped(name, await rowsIn(place, name, owner, owners.map((one) => String(one['id'])), DESK_EXPORT_ROWS_MAX))) {
            const fileName = textOf(row['name']) ?? 'file';
            let path: string | null = null;
            const file = deps.storage === undefined ? null : await boundFile(place, name, row);
            if (file !== null && deps.storage !== undefined && file.sizeBytes <= DESK_EXPORT_FILE_MAX && bytes + file.sizeBytes <= DESK_EXPORT_FILES_MAX) {
              const storage = deps.storage;
              path = `${folder}/${safeName(ticket(row) ?? 'ticket')}/${String(row['id'])}-${safeName(fileName)}`;
              bytes += file.sizeBytes;
              attachments.push({ path, read: async () => bytesOf(await storage.read(file)) });
            }
            out.push({ ticket: ticket(row), name: fileName, type: textOf(row['type']), size: plainValue(row['size']) ?? null, createdAt: isoOf(row['created_at']), file: path });
          }
          return out;
        };
        extra.push({ id: id('files'), rows: await listed('files', 'message_id', messages, id('files')) });
        extra.push({ id: id('note-files'), rows: await listed('noteFiles', 'note_id', notes, id('note-files')) });
        const ratings = await rowsIn(place, 'ratings', 'ticket_id', ticketIds(person));
        extra.push({ id: id('ratings'), rows: ratings.map((row) => ({ ticket: ticket(row), score: textOf(row['score']), comment: textOf(row['comment']), answeredAt: isoOf(row['answered_at']) })) });
        const chatted = await wordsOf(person, 'chatLines', DESK_EXPORT_ROWS_MAX);
        const lines = capped('chatLines', [...chatted.own, ...chatted.elsewhere]);
        extra.push({ id: id('chat-lines'), rows: lines.map((row) => ({ ticket: ticket(row), side: textOf(row['side']), body: textOf(row['body']), at: isoOf(row['at']) })) });
        const addresses = await finder.byAddress(place, 'emails', person.person.addresses, person.addressKeys);
        const ofCustomers = await rowsIn(place, 'emails', 'customer_id', person.customers);
        const seen = new Set<string>();
        extra.push({
          id: id('addresses'),
          rows: [...ofCustomers, ...addresses]
            .filter((row) => !seen.has(String(row['id'])) && seen.add(String(row['id'])) !== undefined)
            .map((row) => ({ address: textOf(row['address']), state: textOf(row['state']), confirmedAt: isoOf(row['confirmed_at']) })),
        });
        if (leftOut.length > 0) extra.push({ id: id('left-out'), rows: leftOut });
      }
      return { extra, attachments };
    },

    async notTheirs(input, withhold) {
      if (withhold.length === 0) return [];
      const theirs = new Set<string>();
      for (const person of await finder.find(input)) {
        const table = person.place.table('notes');
        if (table === null) continue;
        for (const row of await notesOf(person)) theirs.add(noteKey({ connectionId: person.place.target.connectionId, table, key: String(row['id']) }));
      }
      return withhold.filter((one) => !theirs.has(noteKey(one)));
    },

    async notesOn(person) {
      const code = codes(person);
      const notes = await notesOf(person);
      const authors = await namesOf(person.place, notes.map((row) => textOf(row['author_id'])));
      return notes
        .map((row) => ({ id: String(row['id']), code: code.get(String(row['ticket_id'])) ?? null, createdAt: isoOf(row['created_at']), author: authors.get(String(row['author_id'])) ?? null, text: (textOf(row['body']) ?? '').slice(0, NOTE_PREVIEW) }))
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id, 'en', { numeric: true }));
    },

    async factsOn(person) {
      const { place } = person;
      const open = person.tickets.filter((row) => textOf(row['merged_into']) === null);
      const ids = ticketIds(person);
      const messages = await messagesOf(person);
      const [files, ratings] = await Promise.all([rowsIn(place, 'files', 'message_id', messages.map((row) => String(row['id']))), rowsIn(place, 'ratings', 'ticket_id', ids)]);
      const addresses = new Set(person.person.addresses);
      // Their newest request on a privacy topic.
      const topics = await rowsIn(place, 'topics', 'id', [...new Set(open.map((row) => textOf(row['topic_id'])).filter((id): id is string => id !== null))]);
      const privacy = new Set(topics.filter((row) => row['kind'] === 'privacy').map((row) => String(row['id'])));
      const asked = open
        .filter((row) => privacy.has(String(row['topic_id'])) && isoOf(row['created_at']) !== null)
        .sort((a, b) => isoOf(b['created_at'])!.localeCompare(isoOf(a['created_at'])!))[0];
      const receivedAt = asked === undefined ? null : isoOf(asked['created_at'])!;
      return {
        addresses: addresses.size,
        requests: open.length,
        messages: messages.length,
        files: files.length,
        ratings: ratings.length,
        asked: asked === undefined || receivedAt === null ? null : { code: textOf(asked['code']), receivedAt, dueAt: monthAfter(receivedAt) },
      };
    },
  };
}
